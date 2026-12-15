import type { Prisma } from "@/generated/prisma/client";
import type { EventCategory, EventStatus, OrgEvent } from "@/lib/domain/event";
import type { EventInput } from "@/lib/domain/event-input";
import type { EventRepository } from "@/lib/repositories/event-repository";

/** The columns this repository reads from the `Event` table: only what the organizer UI needs. */
export type EventRow = {
  id: string;
  orgId: string;
  name: string;
  category: EventCategory;
  address: string | null;
  description: string | null;
  link: string | null;
  status: EventStatus;
};

const select = {
  id: true,
  orgId: true,
  name: true,
  category: true,
  address: true,
  description: true,
  link: true,
  status: true,
} satisfies Prisma.EventSelect;

const order = [{ name: "asc" }, { id: "asc" }] satisfies Prisma.EventOrderByWithRelationInput[];

/** The filter Browse events (#21) sends; keys are left out when that filter is off. */
export type PublishedEventWhere = {
  orgId: { in: string[] };
  status: "PUBLISHED";
  category?: { in: EventCategory[] };
  name?: { contains: string; mode: "insensitive" };
};

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface EventRowSource {
  event: {
    findMany(args: {
      where: { orgId: string } | PublishedEventWhere;
      orderBy: typeof order;
      select: typeof select;
    }): Promise<EventRow[]>;
    findUnique(args: { where: { id: string }; select: typeof select }): Promise<EventRow | null>;
    create(args: {
      data: EventInput & { orgId: string };
      select: typeof select;
    }): Promise<EventRow>;
    update(args: {
      where: { id: string };
      data: EventInput;
      select: typeof select;
    }): Promise<EventRow>;
    updateMany(args: {
      where: { id: string };
      data: { status: "PUBLISHED" };
    }): Promise<{ count: number }>;
  };
}

function toEvent(row: EventRow): OrgEvent {
  return {
    id: row.id,
    orgId: row.orgId,
    name: row.name,
    category: row.category,
    address: row.address,
    description: row.description,
    link: row.link,
    status: row.status,
  };
}

export function createPrismaEventRepository(db: EventRowSource): EventRepository {
  return {
    async listByOrg(orgId) {
      const rows = await db.event.findMany({ where: { orgId }, orderBy: order, select });
      return rows.map(toEvent);
    },
    async listPublished({ orgIds, categories, name }) {
      if (orgIds.length === 0) return [];
      const where: PublishedEventWhere = { orgId: { in: [...orgIds] }, status: "PUBLISHED" };
      if (categories.length > 0) where.category = { in: [...categories] };
      // Prisma sends this as a bound parameter (ILIKE); the text never becomes SQL.
      if (name !== "") where.name = { contains: name, mode: "insensitive" };
      const rows = await db.event.findMany({ where, orderBy: order, select });
      return rows.map(toEvent);
    },
    async get(id) {
      const row = await db.event.findUnique({ where: { id }, select });
      return row ? toEvent(row) : null;
    },
    async create(orgId, input) {
      return toEvent(await db.event.create({ data: { orgId, ...input }, select }));
    },
    async update(id, input) {
      return toEvent(await db.event.update({ where: { id }, data: input, select }));
    },
    async publish(id) {
      await db.event.updateMany({ where: { id }, data: { status: "PUBLISHED" } });
    },
  };
}
