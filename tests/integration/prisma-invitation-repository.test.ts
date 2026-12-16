import { describe, expect, it } from "vitest";
import {
  createPrismaInvitationRepository,
  type InvitationRow,
  type InvitationRowSource,
  type InvitationTx,
  type NotificationRow,
} from "@/lib/repositories/prisma-invitation-repository";
import type { ShiftRow } from "@/lib/repositories/prisma-shift-repository";

const BEFORE = new Date("2026-12-01T00:00:00.000Z");
const at = (hhmm: string) => new Date(`2026-12-05T${hhmm}:00.000Z`);

function shiftRow(id: string, start: string, end: string, userIds: string[] = []): ShiftRow {
  return {
    id,
    eventId: "evt-1",
    start: at(start),
    end: at(end),
    minStaff: 1,
    maxStaff: 2,
    cancelled: false,
    assignments: userIds.map((userId) => ({ userId })),
  };
}

function invitationRow(id: string, shiftId: string, volunteerId: string): InvitationRow {
  return {
    id,
    shiftId,
    volunteerId,
    invitedById: "user-organizer",
    status: "PENDING",
    createdAt: BEFORE,
    respondedAt: null,
  };
}

type Db = {
  shifts: ShiftRow[];
  invitations: InvitationRow[];
  notifications: NotificationRow[];
  published: string[];
  draftRuns: { id: string; publishedAt: Date | null }[];
  locks: string[];
  /** `${volunteerId}@${shiftId}` for each attendance record. */
  checkedIn: string[];
};

/** A tiny fake database: just enough of Prisma's behavior for these queries. */
function fakeSource(start: Partial<Db> = {}): { source: InvitationRowSource; db: Db } {
  const db: Db = {
    shifts: [],
    invitations: [],
    notifications: [],
    published: [],
    draftRuns: [],
    locks: [],
    checkedIn: [],
    ...start,
  };
  let n = 0;
  const findInvitation = (id: string) => db.invitations.find((i) => i.id === id) ?? null;
  const tx: InvitationTx = {
    async $queryRaw(strings, ...values) {
      const table = /FROM "(\w+)"/.exec(strings.join("?"))?.[1];
      db.locks.push(`${table}:${String(values[0])}`);
      return [{ id: values[0] }];
    },
    shift: {
      async findMany(args) {
        const where = args.where;
        return db.shifts.filter((s) => {
          if (!where) return true;
          if ("id" in where) return s.id === where.id;
          return s.assignments.some((a) => a.userId === where.assignments.some.userId);
        });
      },
    },
    shiftInvitation: {
      async findMany() {
        return db.invitations.filter((i) => i.status === "PENDING");
      },
      async findUnique(args) {
        return findInvitation(args.where.id);
      },
      async create(args) {
        const row: InvitationRow = {
          id: `inv-${++n}`,
          status: "PENDING",
          respondedAt: null,
          ...args.data,
        };
        db.invitations.push(row);
        return row;
      },
      async update(args) {
        const row = findInvitation(args.where.id);
        if (row) Object.assign(row, args.data);
        return row;
      },
    },
    shiftAssignment: {
      async create(args) {
        db.shifts
          .find((s) => s.id === args.data.shiftId)
          ?.assignments.push({ userId: args.data.userId });
        return {};
      },
      async delete(args) {
        const { shiftId, userId } = args.where.shiftId_userId;
        const shift = db.shifts.find((s) => s.id === shiftId);
        if (shift) shift.assignments = shift.assignments.filter((a) => a.userId !== userId);
        return {};
      },
    },
    notification: {
      async create(args) {
        db.notifications.push({ id: `note-${++n}`, read: false, ...args.data });
        return {};
      },
    },
    attendance: {
      async findUnique(args) {
        const { volunteerId, shiftId } = args.where.volunteerId_shiftId;
        return db.checkedIn.includes(`${volunteerId}@${shiftId}`) ? { id: "att-1" } : null;
      },
    },
    event: {
      async update(args) {
        db.published.push(args.where.id);
        return {};
      },
    },
    draftRun: {
      async updateMany(args) {
        const run = db.draftRuns.find(
          (r) => r.id === args.where.id && r.publishedAt === args.where.publishedAt,
        );
        if (run) run.publishedAt = args.data.publishedAt;
        return { count: run ? 1 : 0 };
      },
    },
  };
  const source: InvitationRowSource = {
    $transaction: (fn) => fn(tx),
    shiftInvitation: {
      async findMany(args) {
        const where = args.where;
        const rows = db.invitations.filter((i) =>
          "status" in where ? i.status === where.status : i.volunteerId === where.volunteerId,
        );
        return [...rows].sort((a, b) =>
          args.orderBy[0].createdAt === "desc"
            ? b.createdAt.getTime() - a.createdAt.getTime()
            : a.createdAt.getTime() - b.createdAt.getTime(),
        );
      },
      async findUnique(args) {
        return findInvitation(args.where.id);
      },
      async updateMany(args) {
        const row = findInvitation(args.where.id);
        if (!row || row.volunteerId !== args.where.volunteerId || row.status !== "PENDING") {
          return { count: 0 };
        }
        Object.assign(row, args.data);
        return { count: 1 };
      },
    },
    notification: {
      async findMany(args) {
        return db.notifications.filter((x) => x.userId === args.where.userId);
      },
      async updateMany(args) {
        for (const x of db.notifications) if (x.userId === args.where.userId) x.read = true;
        return { count: 0 };
      },
    },
  };
  return { source, db };
}

const allDay = ["vol-a", "vol-b"].map((volunteerId) => ({
  volunteerId,
  start: at("00:00").toISOString(),
  end: at("23:59").toISOString(),
}));

function sendRequest(proposed: { shiftId: string; volunteerId: string }[], publish = false) {
  return {
    eventId: "evt-1",
    proposed: proposed.map((p) => ({ ...p, reason: "fits" })),
    invitedById: "user-organizer",
    now: BEFORE.toISOString(),
    availability: allDay,
    volunteerIds: ["vol-a", "vol-b"],
    publish: publish ? { draftRunId: "run-1" } : null,
  };
}

describe("Prisma InvitationRepository", () => {
  it("locks the volunteers, then the event's shifts, and creates only invitations that pass", async () => {
    const { source, db } = fakeSource({
      shifts: [shiftRow("s1", "09:00", "11:00"), shiftRow("s2", "10:00", "12:00")],
      draftRuns: [{ id: "run-1", publishedAt: null }],
    });

    const result = await createPrismaInvitationRepository(source).send(
      sendRequest(
        [
          { shiftId: "s1", volunteerId: "vol-b" },
          { shiftId: "s2", volunteerId: "vol-b" },
          { shiftId: "s2", volunteerId: "vol-a" },
        ],
        true,
      ),
    );

    expect(db.locks).toEqual(["User:vol-a", "User:vol-b", "Shift:evt-1"]);
    expect(result.sent.map((i) => `${i.shiftId}:${i.volunteerId}:${i.status}`)).toEqual([
      "s1:vol-b:pending",
      "s2:vol-a:pending",
    ]);
    expect(result.rejected.map((r) => r.rejection)).toEqual(["overlap"]);
    expect(db.published).toEqual(["evt-1"]);
    expect(db.draftRuns).toEqual([{ id: "run-1", publishedAt: BEFORE }]);
    expect(result.alreadyPublished).toBe(false);
  });

  it("sends nothing and leaves the event alone when the draft run was already published", async () => {
    const earlier = new Date("2026-11-30T00:00:00.000Z");
    const { source, db } = fakeSource({
      shifts: [shiftRow("s1", "09:00", "11:00")],
      draftRuns: [{ id: "run-1", publishedAt: earlier }],
    });

    const result = await createPrismaInvitationRepository(source).send(
      sendRequest([{ shiftId: "s1", volunteerId: "vol-a" }], true),
    );

    expect(result).toEqual({ sent: [], rejected: [], alreadyPublished: true });
    expect(db.invitations).toEqual([]);
    expect(db.published).toEqual([]);
    expect(db.draftRuns).toEqual([{ id: "run-1", publishedAt: earlier }]);
  });

  it("does not publish unless asked", async () => {
    const { source, db } = fakeSource({ shifts: [shiftRow("s1", "09:00", "11:00")] });

    await createPrismaInvitationRepository(source).send(
      sendRequest([{ shiftId: "s1", volunteerId: "vol-a" }]),
    );

    expect(db.published).toEqual([]);
  });

  it("accepting writes the assignment and the answer after locking the volunteer and shift", async () => {
    const { source, db } = fakeSource({
      shifts: [shiftRow("s1", "09:00", "11:00")],
      invitations: [invitationRow("i1", "s1", "vol-a")],
    });

    const check = await createPrismaInvitationRepository(source).accept(
      "i1",
      "vol-a",
      at("08:00").toISOString(),
    );

    expect(check).toEqual({ allowed: true });
    expect(db.locks).toEqual(["User:vol-a", "Shift:s1"]);
    expect(db.shifts[0].assignments).toEqual([{ userId: "vol-a" }]);
    expect(db.invitations[0]).toMatchObject({ status: "ACCEPTED", respondedAt: at("08:00") });
  });

  it("hides another volunteer's invitation and changes nothing", async () => {
    const { source, db } = fakeSource({
      shifts: [shiftRow("s1", "09:00", "11:00")],
      invitations: [invitationRow("i1", "s1", "vol-a")],
    });
    const repo = createPrismaInvitationRepository(source);

    expect(await repo.accept("i1", "vol-b", BEFORE.toISOString())).toEqual({
      allowed: false,
      reason: "not-found",
    });
    expect(await repo.decline("i1", "vol-b", BEFORE.toISOString())).toEqual({
      allowed: false,
      reason: "not-found",
    });
    expect(db.locks).toEqual([]);
    expect(db.invitations[0].status).toBe("PENDING");
  });

  it("keeps the invitation open when the volunteer has since taken an overlapping shift", async () => {
    const { source, db } = fakeSource({
      shifts: [shiftRow("s1", "09:00", "11:00"), shiftRow("s2", "10:00", "12:00", ["vol-a"])],
      invitations: [invitationRow("i1", "s1", "vol-a")],
    });

    const check = await createPrismaInvitationRepository(source).accept(
      "i1",
      "vol-a",
      BEFORE.toISOString(),
    );

    expect(check).toMatchObject({ allowed: false, reason: "overlap" });
    expect(db.invitations[0].status).toBe("PENDING");
    expect(db.shifts[0].assignments).toEqual([]);
  });

  it("declines once, then reports the invitation as answered", async () => {
    const { source, db } = fakeSource({ invitations: [invitationRow("i1", "s1", "vol-a")] });
    const repo = createPrismaInvitationRepository(source);

    expect(await repo.decline("i1", "vol-a", BEFORE.toISOString())).toEqual({ allowed: true });
    expect(db.invitations[0]).toMatchObject({ status: "DECLINED", respondedAt: BEFORE });
    expect(await repo.decline("i1", "vol-a", BEFORE.toISOString())).toEqual({
      allowed: false,
      reason: "not-pending",
    });
  });

  it("removes a volunteer and leaves a notice, in one transaction", async () => {
    const { source, db } = fakeSource({ shifts: [shiftRow("s1", "09:00", "11:00", ["vol-a"])] });

    const check = await createPrismaInvitationRepository(source).removeVolunteer(
      "s1",
      "vol-a",
      "user-organizer",
      BEFORE.toISOString(),
    );

    expect(check).toEqual({ allowed: true });
    expect(db.locks).toEqual(["User:vol-a", "Shift:s1"]);
    expect(db.shifts[0].assignments).toEqual([]);
    expect(db.notifications).toEqual([
      {
        id: "note-1",
        read: false,
        userId: "vol-a",
        kind: "SHIFT_REMOVED",
        shiftId: "s1",
        actorId: "user-organizer",
        createdAt: BEFORE,
      },
    ]);
  });

  it("does not remove a volunteer who has checked in", async () => {
    const { source, db } = fakeSource({
      shifts: [shiftRow("s1", "09:00", "11:00", ["vol-a"])],
      checkedIn: ["vol-a@s1"],
    });

    expect(
      await createPrismaInvitationRepository(source).removeVolunteer(
        "s1",
        "vol-a",
        "user-organizer",
        BEFORE.toISOString(),
      ),
    ).toEqual({ allowed: false, reason: "checked-in" });
    expect(db.shifts[0].assignments).toEqual([{ userId: "vol-a" }]);
    expect(db.notifications).toEqual([]);
  });

  it("leaves no notice when the volunteer was not on the shift", async () => {
    const { source, db } = fakeSource({ shifts: [shiftRow("s1", "09:00", "11:00")] });

    expect(
      await createPrismaInvitationRepository(source).removeVolunteer(
        "s1",
        "vol-a",
        "user-organizer",
        BEFORE.toISOString(),
      ),
    ).toEqual({ allowed: false, reason: "not-assigned" });
    expect(db.notifications).toEqual([]);
  });

  it("reads invitations and notices as domain values, and marks notices read", async () => {
    const { source } = fakeSource({
      invitations: [invitationRow("i1", "s1", "vol-a")],
      notifications: [
        {
          id: "note-1",
          userId: "vol-a",
          kind: "SHIFT_REMOVED",
          shiftId: "s1",
          actorId: "user-organizer",
          read: false,
          createdAt: BEFORE,
        },
      ],
    });
    const repo = createPrismaInvitationRepository(source);
    const invitation = {
      id: "i1",
      shiftId: "s1",
      volunteerId: "vol-a",
      invitedById: "user-organizer",
      status: "pending",
      createdAt: BEFORE.toISOString(),
      respondedAt: null,
    };

    expect(await repo.listPending()).toEqual([invitation]);
    expect(await repo.listForVolunteer("vol-a")).toEqual([invitation]);
    await repo.markNoticesRead("vol-a");
    expect(await repo.listNotices("vol-a")).toEqual([
      {
        id: "note-1",
        volunteerId: "vol-a",
        shiftId: "s1",
        removedById: "user-organizer",
        createdAt: BEFORE.toISOString(),
        read: true,
      },
    ]);
  });
});
