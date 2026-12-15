"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { pickManagedOrgId } from "@/lib/domain/permissions";
import {
  createEvent,
  createShift,
  setShiftCancelled,
  updateEvent,
  updateShift,
  type EventMutationResult,
  type OrganizerDeps,
  type ShiftMutationResult,
} from "@/lib/organizer/organizer-service";
import { getDraftAgent } from "@/lib/ai/get-draft-agent";
import { draftResultMessage } from "@/lib/organizer/draft-messages";
import { draftSchedule } from "@/lib/organizer/draft-service";
import {
  editDraftMessage,
  inviteMessage,
  publishMessage,
  removeMessage,
} from "@/lib/organizer/publish-messages";
import {
  editDraft,
  inviteVolunteer,
  publishDraft,
  removeVolunteer,
  type PublishDeps,
} from "@/lib/organizer/publish-service";
import { confirmAttendance } from "@/lib/organizer/attendance-service";
import { attendanceMessage } from "@/lib/volunteer/attendance-messages";
import {
  getAttendanceRepository,
  getAvailabilityRepository,
  getDraftCooldownRepository,
  getDraftRunRepository,
  getEventRepository,
  getInvitationRepository,
  getOrgRepository,
  getShiftRepository,
  getUserRepository,
} from "@/lib/repositories";

// Thin wrappers: the role check and validation live in organizer-service.ts. Every argument
// comes from the browser, so each one is treated as untrusted.

async function deps(): Promise<OrganizerDeps> {
  return {
    user: await getCurrentUser(),
    events: getEventRepository(),
    shifts: getShiftRepository(),
  };
}

/** Keeps only plain-object payloads; anything else is treated as empty input. */
function asFields(raw: unknown): Readonly<Record<string, unknown>> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function refreshOn<T extends { status: string }>(result: T): T {
  if (result.status === "saved") revalidatePath("/organizer", "layout");
  return result;
}

/**
 * Creates an event (eventId null) in `orgId`, the org the form was opened for, or updates one.
 * createEvent checks that the user manages `orgId`; without one, their first managed org is used.
 */
export async function saveEventAction(
  eventId: string | null,
  raw: unknown,
  orgId?: unknown,
): Promise<EventMutationResult> {
  const d = await deps();
  const fields = asFields(raw);
  const result =
    eventId === null
      ? await createEvent(d, pickManagedOrgId(d.user, orgId), fields)
      : await updateEvent(d, eventId, fields);
  return refreshOn(result);
}

/** Adds a shift to an event (shiftId null), or updates one. */
export async function saveShiftAction(
  eventId: string,
  shiftId: string | null,
  raw: unknown,
): Promise<ShiftMutationResult> {
  const d = await deps();
  const fields = asFields(raw);
  const result =
    shiftId === null
      ? await createShift(d, eventId, fields)
      : await updateShift(d, shiftId, fields);
  return refreshOn(result);
}

/** Cancels or restores a shift from a plain form post, so it works before JavaScript loads. */
export async function setShiftCancelledAction(formData: FormData): Promise<void> {
  const cancelled = formData.get("cancelled");
  if (cancelled !== "true" && cancelled !== "false") return;
  refreshOn(await setShiftCancelled(await deps(), formData.get("shiftId"), cancelled === "true"));
}

/** What the Draft schedule button shows after a run. */
export type DraftActionState = { readonly ok: boolean; readonly message: string } | null;

/**
 * Drafts a schedule for an event (issue #16). The role check, the drafter and validateDraft run in
 * draft-service.ts; only the event id comes from the browser. Nothing is shown to volunteers.
 */
export async function draftScheduleAction(
  _previous: DraftActionState,
  formData: FormData,
): Promise<DraftActionState> {
  const result = await draftSchedule(
    {
      user: await getCurrentUser(),
      events: getEventRepository(),
      shifts: getShiftRepository(),
      users: getUserRepository(),
      orgs: getOrgRepository(),
      availability: getAvailabilityRepository(),
      drafts: getDraftRunRepository(),
      cooldowns: getDraftCooldownRepository(),
      agent: getDraftAgent(),
      invitations: getInvitationRepository(),
      now: () => new Date(),
    },
    formData.get("eventId"),
  );
  if (result.status === "saved") revalidatePath("/organizer", "layout");
  return { ok: result.status === "saved", message: draftResultMessage(result) };
}

/** What a review, publish, invite or remove form shows after it runs (issue #17). */
export type ActionState = DraftActionState;

async function publishDeps(): Promise<PublishDeps> {
  return {
    user: await getCurrentUser(),
    events: getEventRepository(),
    shifts: getShiftRepository(),
    users: getUserRepository(),
    availability: getAvailabilityRepository(),
    drafts: getDraftRunRepository(),
    invitations: getInvitationRepository(),
    now: () => new Date(),
  };
}

/** Pages that show assignments, invitations or the bell, refreshed after a successful change. */
function refreshAssignments(): void {
  revalidatePath("/organizer", "layout");
  revalidatePath("/volunteer", "layout");
  revalidatePath("/notifications");
  revalidatePath("/availability");
  revalidatePath("/");
}

function stateFor(ok: boolean, message: string): ActionState {
  if (ok) refreshAssignments();
  return { ok, message };
}

/** Removes a proposal from the event's draft, or replaces its volunteer (`replaceWith`). */
export async function editDraftAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await editDraft(await publishDeps(), {
    eventId: formData.get("eventId"),
    shiftId: formData.get("shiftId"),
    volunteerId: formData.get("volunteerId"),
    replaceWith: formData.get("replaceWith"),
  });
  return stateFor(result.status === "saved", editDraftMessage(result));
}

/** Publishes the event's draft as invitations and sets the event to PUBLISHED. */
export async function publishDraftAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await publishDraft(await publishDeps(), formData.get("eventId"));
  return stateFor(result.status === "published", publishMessage(result));
}

/** Invites one volunteer to a shift by hand. */
export async function inviteVolunteerAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await inviteVolunteer(await publishDeps(), {
    shiftId: formData.get("shiftId"),
    volunteerId: formData.get("volunteerId"),
  });
  return stateFor(result.status === "invited", inviteMessage(result));
}

/** Takes a volunteer off a shift; they get a notice. */
export async function removeVolunteerAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await removeVolunteer(await publishDeps(), {
    shiftId: formData.get("shiftId"),
    volunteerId: formData.get("volunteerId"),
  });
  return stateFor(result.status === "removed", removeMessage(result));
}

/** Confirms a volunteer's checked-out hours (issue #18); the role check lives in attendance-service.ts. */
export async function confirmAttendanceAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await confirmAttendance(
    {
      user: await getCurrentUser(),
      events: getEventRepository(),
      shifts: getShiftRepository(),
      attendance: getAttendanceRepository(),
      now: () => new Date(),
    },
    formData.get("recordId"),
  );
  const { ok, message } = attendanceMessage(result);
  return stateFor(ok, message);
}
