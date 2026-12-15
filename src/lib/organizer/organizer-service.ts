import type { OrgEvent } from "@/lib/domain/event";
import {
  validateEventInput,
  type EventInputErrors,
  type EventInputRaw,
} from "@/lib/domain/event-input";
import { ForbiddenError, requireRole } from "@/lib/auth/require-role";
import { canManageEvents, EVENT_MANAGER_ROLES, type CurrentUser } from "@/lib/domain/permissions";
import {
  validateShiftInput,
  type ShiftInputErrors,
  type ShiftInputRaw,
} from "@/lib/domain/shift-input";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

/** Everything the organizer mutations need, injected so tests can pass in-memory repositories. */
export type OrganizerDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
};

/** The outcome of an organizer mutation. Anything but "saved" means nothing was written. */
export type MutationResult<E> =
  | { readonly status: "saved"; readonly id: string }
  | { readonly status: "invalid"; readonly errors: E }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

export type EventMutationResult = MutationResult<EventInputErrors>;
export type ShiftMutationResult = MutationResult<ShiftInputErrors>;

type Denied = { readonly status: "forbidden" } | { readonly status: "not-found" };

const FORBIDDEN = { status: "forbidden" } as const;
const NOT_FOUND = { status: "not-found" } as const;

/**
 * Loads an event and checks, against the org stored on it, that the user may manage it.
 * requireRole runs on the injected user; its ForbiddenError becomes a "forbidden" result here, so
 * Server Actions return it to the form instead of throwing to the client.
 */
async function authorizeEvent(deps: OrganizerDeps, eventId: unknown): Promise<OrgEvent | Denied> {
  if (typeof eventId !== "string") return NOT_FOUND;
  const event = await deps.events.get(eventId);
  if (!event) return NOT_FOUND;
  try {
    await requireRole(event.orgId, EVENT_MANAGER_ROLES, async () => deps.user);
  } catch (error) {
    if (error instanceof ForbiddenError) return FORBIDDEN;
    throw error;
  }
  return event;
}

/** Matches only the two denial results: an OrgEvent has its own `status` (DRAFT or PUBLISHED). */
function isDenied<T extends object>(value: T | Denied): value is Denied {
  return value === FORBIDDEN || value === NOT_FOUND;
}

/** Creates an event in `orgId`. The role is checked before the input, so outsiders see no field errors. */
export async function createEvent(
  deps: OrganizerDeps,
  orgId: unknown,
  raw: EventInputRaw,
): Promise<EventMutationResult> {
  if (typeof orgId !== "string" || !canManageEvents(deps.user, orgId)) return FORBIDDEN;
  const input = validateEventInput(raw);
  if (!input.ok) return { status: "invalid", errors: input.errors };
  const event = await deps.events.create(orgId, input.value);
  return { status: "saved", id: event.id };
}

export async function updateEvent(
  deps: OrganizerDeps,
  eventId: unknown,
  raw: EventInputRaw,
): Promise<EventMutationResult> {
  const event = await authorizeEvent(deps, eventId);
  if (isDenied(event)) return event;
  const input = validateEventInput(raw);
  if (!input.ok) return { status: "invalid", errors: input.errors };
  await deps.events.update(event.id, input.value);
  return { status: "saved", id: event.id };
}

export async function createShift(
  deps: OrganizerDeps,
  eventId: unknown,
  raw: ShiftInputRaw,
): Promise<ShiftMutationResult> {
  const event = await authorizeEvent(deps, eventId);
  if (isDenied(event)) return event;
  const input = validateShiftInput(raw);
  if (!input.ok) return { status: "invalid", errors: input.errors };
  const shift = await deps.shifts.create(event.id, input.value);
  return { status: "saved", id: shift.id };
}

/** Loads a shift and checks, through its event's org, that the user may manage it. */
async function authorizeShift(
  deps: OrganizerDeps,
  shiftId: unknown,
): Promise<{ id: string } | Denied> {
  if (typeof shiftId !== "string") return NOT_FOUND;
  const shift = await deps.shifts.get(shiftId);
  if (!shift) return NOT_FOUND;
  const event = await authorizeEvent(deps, shift.eventId);
  return isDenied(event) ? event : { id: shift.id };
}

export async function updateShift(
  deps: OrganizerDeps,
  shiftId: unknown,
  raw: ShiftInputRaw,
): Promise<ShiftMutationResult> {
  const shift = await authorizeShift(deps, shiftId);
  if (isDenied(shift)) return shift;
  const input = validateShiftInput(raw);
  if (!input.ok) return { status: "invalid", errors: input.errors };
  await deps.shifts.update(shift.id, input.value);
  return { status: "saved", id: shift.id };
}

/** Cancels (true) or restores (false) a shift. It is never deleted. */
export async function setShiftCancelled(
  deps: OrganizerDeps,
  shiftId: unknown,
  cancelled: boolean,
): Promise<ShiftMutationResult> {
  const shift = await authorizeShift(deps, shiftId);
  if (isDenied(shift)) return shift;
  await deps.shifts.setCancelled(shift.id, cancelled);
  return { status: "saved", id: shift.id };
}
