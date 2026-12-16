import type { Prisma } from "@/generated/prisma/client";
import {
  checkAccept,
  planInvitations,
  type InvitationStatus,
  type RemovalNotice,
  type ShiftInvitation,
} from "@/lib/domain/invitation";
import { checkWithdraw } from "@/lib/domain/withdraw";
import type { InvitationRepository } from "@/lib/repositories/invitation-repository";
import {
  hasCheckedIn,
  include,
  lockVolunteerAndShift,
  order,
  toShift,
  type AttendanceLookup,
  type ShiftRow,
} from "@/lib/repositories/prisma-shift-repository";

type StatusColumn = "PENDING" | "ACCEPTED" | "DECLINED";

/** A `ShiftInvitation` row. */
export type InvitationRow = {
  id: string;
  shiftId: string;
  volunteerId: string;
  invitedById: string;
  status: StatusColumn;
  createdAt: Date;
  respondedAt: Date | null;
};

/** A `Notification` row. */
export type NotificationRow = {
  id: string;
  userId: string;
  kind: "SHIFT_REMOVED";
  shiftId: string;
  actorId: string;
  read: boolean;
  createdAt: Date;
};

const oldestFirst = [
  { createdAt: "asc" },
  { id: "asc" },
] satisfies Prisma.ShiftInvitationOrderByWithRelationInput[];
const newestFirst = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.ShiftInvitationOrderByWithRelationInput[];

/** The slice of a Prisma interactive-transaction client the writes use. */
export interface InvitationTx {
  /** Tagged-template raw query: values are sent as parameters, never spliced into the SQL. */
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
  shift: {
    findMany(args: {
      where?: { id: string } | { assignments: { some: { userId: string } } };
      orderBy: typeof order;
      include: typeof include;
    }): Promise<ShiftRow[]>;
  };
  shiftInvitation: {
    findMany(args: { where: { status: "PENDING" } }): Promise<InvitationRow[]>;
    findUnique(args: { where: { id: string } }): Promise<InvitationRow | null>;
    create(args: {
      data: Pick<InvitationRow, "shiftId" | "volunteerId" | "invitedById" | "createdAt">;
    }): Promise<InvitationRow>;
    update(args: {
      where: { id: string };
      data: { status: "ACCEPTED"; respondedAt: Date };
    }): Promise<unknown>;
  };
  shiftAssignment: {
    create(args: { data: { shiftId: string; userId: string } }): Promise<unknown>;
    delete(args: {
      where: { shiftId_userId: { shiftId: string; userId: string } };
    }): Promise<unknown>;
  };
  attendance: AttendanceLookup;
  notification: {
    create(args: { data: Omit<NotificationRow, "id" | "read"> }): Promise<unknown>;
  };
  event: {
    update(args: { where: { id: string }; data: { status: "PUBLISHED" } }): Promise<unknown>;
  };
  draftRun: {
    updateMany(args: {
      where: { id: string; publishedAt: null };
      data: { publishedAt: Date };
    }): Promise<{ count: number }>;
  };
}

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface InvitationRowSource {
  $transaction<T>(fn: (tx: InvitationTx) => Promise<T>): Promise<T>;
  shiftInvitation: {
    findMany(args: {
      where: { status: "PENDING" } | { volunteerId: string };
      orderBy: typeof oldestFirst | typeof newestFirst;
    }): Promise<InvitationRow[]>;
    findUnique(args: { where: { id: string } }): Promise<InvitationRow | null>;
    updateMany(args: {
      where: { id: string; volunteerId: string; status: "PENDING" };
      data: { status: "DECLINED"; respondedAt: Date };
    }): Promise<{ count: number }>;
  };
  notification: {
    findMany(args: {
      where: { userId: string };
      orderBy: typeof newestFirst;
    }): Promise<NotificationRow[]>;
    updateMany(args: {
      where: { userId: string; read: false };
      data: { read: true };
    }): Promise<{ count: number }>;
  };
}

const STATUS: Readonly<Record<StatusColumn, InvitationStatus>> = {
  PENDING: "pending",
  ACCEPTED: "accepted",
  DECLINED: "declined",
};

function toInvitation(row: InvitationRow): ShiftInvitation {
  return {
    id: row.id,
    shiftId: row.shiftId,
    volunteerId: row.volunteerId,
    invitedById: row.invitedById,
    status: STATUS[row.status],
    createdAt: row.createdAt.toISOString(),
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
  };
}

function toNotice(row: NotificationRow): RemovalNotice {
  return {
    id: row.id,
    volunteerId: row.userId,
    shiftId: row.shiftId,
    removedById: row.actorId,
    createdAt: row.createdAt.toISOString(),
    read: row.read,
  };
}

/** The target shift plus the volunteer's other shifts: all checkSignup needs. */
async function shiftsFor(tx: InvitationTx, shiftId: string, volunteerId: string) {
  const [target, theirs] = await Promise.all([
    tx.shift.findMany({ where: { id: shiftId }, orderBy: order, include }),
    tx.shift.findMany({
      where: { assignments: { some: { userId: volunteerId } } },
      orderBy: order,
      include,
    }),
  ]);
  return [...target, ...theirs.filter((row) => row.id !== shiftId)].map(toShift);
}

export function createPrismaInvitationRepository(db: InvitationRowSource): InvitationRepository {
  return {
    async listPending() {
      const rows = await db.shiftInvitation.findMany({
        where: { status: "PENDING" },
        orderBy: oldestFirst,
      });
      return rows.map(toInvitation);
    },
    async listForVolunteer(volunteerId) {
      const rows = await db.shiftInvitation.findMany({
        where: { volunteerId },
        orderBy: newestFirst,
      });
      return rows.map(toInvitation);
    },
    async listNotices(volunteerId) {
      const rows = await db.notification.findMany({
        where: { userId: volunteerId },
        orderBy: newestFirst,
      });
      return rows.map(toNotice);
    },
    async send(request) {
      return db.$transaction(async (tx) => {
        // Same order as sign-up (users, then shifts) so the two can't deadlock. Users are locked in
        // id order so two publishes can't either.
        const volunteerIds = [...new Set(request.proposed.map((p) => p.volunteerId))].sort();
        for (const id of volunteerIds) {
          await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id} FOR UPDATE`;
        }
        await tx.$queryRaw`SELECT "id" FROM "Shift" WHERE "eventId" = ${request.eventId} ORDER BY "id" FOR UPDATE`;
        if (request.publish) {
          // Claims the run: a second publish waits on this row, then matches nothing and stops.
          const { count } = await tx.draftRun.updateMany({
            where: { id: request.publish.draftRunId, publishedAt: null },
            data: { publishedAt: new Date(request.now) },
          });
          if (count === 0) return { sent: [], rejected: [], alreadyPublished: true };
        }
        const [shiftRows, pendingRows] = await Promise.all([
          tx.shift.findMany({ orderBy: order, include }),
          tx.shiftInvitation.findMany({ where: { status: "PENDING" } }),
        ]);
        const { accepted, rejected } = planInvitations({
          ...request,
          shifts: shiftRows.map(toShift),
          invitations: pendingRows.map(toInvitation),
        });
        const sent: ShiftInvitation[] = [];
        for (const p of accepted) {
          const row = await tx.shiftInvitation.create({
            data: {
              shiftId: p.shiftId,
              volunteerId: p.volunteerId,
              invitedById: request.invitedById,
              createdAt: new Date(request.now),
            },
          });
          sent.push(toInvitation(row));
        }
        if (request.publish) {
          await tx.event.update({ where: { id: request.eventId }, data: { status: "PUBLISHED" } });
        }
        return { sent, rejected, alreadyPublished: false };
      });
    },
    async accept(id, volunteerId, now) {
      return db.$transaction(async (tx) => {
        const first = await tx.shiftInvitation.findUnique({ where: { id } });
        if (!first || first.volunteerId !== volunteerId) {
          return { allowed: false, reason: "not-found" } as const;
        }
        await lockVolunteerAndShift(tx, volunteerId, first.shiftId);
        // Read again under the locks: a parallel answer may have landed in between.
        const invitation = await tx.shiftInvitation.findUnique({ where: { id } });
        const shifts = await shiftsFor(tx, first.shiftId, volunteerId);
        const check = checkAccept(
          shifts,
          invitation ? toInvitation(invitation) : null,
          volunteerId,
          now,
        );
        if (check.allowed) {
          await tx.shiftAssignment.create({
            data: { shiftId: first.shiftId, userId: volunteerId },
          });
          await tx.shiftInvitation.update({
            where: { id },
            data: { status: "ACCEPTED", respondedAt: new Date(now) },
          });
        }
        return check;
      });
    },
    async decline(id, volunteerId, now) {
      // One conditional update: it only matches the volunteer's own pending invitation.
      const { count } = await db.shiftInvitation.updateMany({
        where: { id, volunteerId, status: "PENDING" },
        data: { status: "DECLINED", respondedAt: new Date(now) },
      });
      if (count > 0) return { allowed: true };
      const row = await db.shiftInvitation.findUnique({ where: { id } });
      return row && row.volunteerId === volunteerId
        ? { allowed: false, reason: "not-pending" }
        : { allowed: false, reason: "not-found" };
    },
    async removeVolunteer(shiftId, volunteerId, removedById, now) {
      return db.$transaction(async (tx) => {
        if (!(await lockVolunteerAndShift(tx, volunteerId, shiftId))) {
          return { allowed: false, reason: "unknown-shift" } as const;
        }
        const [row] = await tx.shift.findMany({ where: { id: shiftId }, orderBy: order, include });
        const checkedIn = await hasCheckedIn(tx, volunteerId, shiftId);
        const check = checkWithdraw(row ? toShift(row) : null, volunteerId, now, checkedIn);
        if (check.allowed) {
          await tx.shiftAssignment.delete({
            where: { shiftId_userId: { shiftId, userId: volunteerId } },
          });
          await tx.notification.create({
            data: {
              userId: volunteerId,
              kind: "SHIFT_REMOVED",
              shiftId,
              actorId: removedById,
              createdAt: new Date(now),
            },
          });
        }
        return check;
      });
    },
    async markNoticesRead(volunteerId) {
      await db.notification.updateMany({
        where: { userId: volunteerId, read: false },
        data: { read: true },
      });
    },
  };
}
