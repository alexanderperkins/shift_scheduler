import type { DraftAgent } from "@/lib/ai/draft-agent";
import type { DraftRun } from "@/lib/domain/draft-run";
import type { CurrentUser } from "@/lib/domain/permissions";
import type { AvailabilityRepository } from "@/lib/repositories/availability-repository";
import type { DraftRunRepository } from "@/lib/repositories/draft-run-repository";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { OrgRepository } from "@/lib/repositories/org-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";
import type { UserRepository } from "@/lib/repositories/user-repository";

export type DraftDeps = {
  readonly user: CurrentUser | null;
  readonly events: EventRepository;
  readonly shifts: ShiftRepository;
  readonly users: Pick<UserRepository, "listVolunteerIds">;
  readonly orgs: Pick<OrgRepository, "listMembers">;
  readonly availability: AvailabilityRepository;
  readonly drafts: DraftRunRepository;
  readonly agent: DraftAgent;
  readonly now: () => Date;
};

export type DraftScheduleResult =
  | { readonly status: "saved"; readonly run: DraftRun }
  | { readonly status: "failed"; readonly message: string }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

export type LatestDraftResult =
  | { readonly status: "ok"; readonly run: DraftRun | null }
  | { readonly status: "forbidden" }
  | { readonly status: "not-found" };

export async function draftSchedule(
  _deps: DraftDeps,
  _eventId: unknown,
): Promise<DraftScheduleResult> {
  throw new Error("not implemented");
}

export async function loadLatestDraft(
  _deps: DraftDeps,
  _eventId: unknown,
): Promise<LatestDraftResult> {
  throw new Error("not implemented");
}
