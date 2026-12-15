import { planInvitations, type RemovalNotice, type ShiftInvitation } from "@/lib/domain/invitation";
import type { DraftRunRepository } from "@/lib/repositories/draft-run-repository";
import type { EventRepository } from "@/lib/repositories/event-repository";
import type { InMemoryOptions } from "@/lib/repositories/in-memory-shift-repository";
import type { InvitationRepository } from "@/lib/repositories/invitation-repository";
import type { ShiftRepository } from "@/lib/repositories/shift-repository";

const newestFirst = <T extends { createdAt: string }>(list: T[]) =>
  [...list].reverse().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

/**
 * Invitations and notices in memory, writing assignments through the in-memory shift repository.
 * Good enough for tests and no-database demos; the Prisma version does each write in a transaction.
 */
export function createInMemoryInvitationRepository(
  deps: {
    shifts: ShiftRepository;
    events: Pick<EventRepository, "publish">;
    drafts: Pick<DraftRunRepository, "markPublished">;
  },
  { newId = () => crypto.randomUUID() }: InMemoryOptions = {},
): InvitationRepository {
  let invitations: ShiftInvitation[] = [];
  const notices: RemovalNotice[] = [];

  function answer(id: string, status: ShiftInvitation["status"], respondedAt: string | null) {
    invitations = invitations.map((i) => (i.id === id ? { ...i, status, respondedAt } : i));
  }

  return {
    async listPending() {
      return invitations.filter((i) => i.status === "pending");
    },
    async listForVolunteer(volunteerId) {
      return newestFirst(invitations.filter((i) => i.volunteerId === volunteerId));
    },
    async listNotices(volunteerId) {
      return newestFirst(notices.filter((n) => n.volunteerId === volunteerId)).map((n) => ({
        ...n,
      }));
    },
    async send(request) {
      // Claim the run first: markPublished checks and sets in one call, so a second publish stops here.
      if (request.publish) {
        const claimed = await deps.drafts.markPublished(request.publish.draftRunId, request.now);
        if (!claimed) return { sent: [], rejected: [], alreadyPublished: true };
      }
      const shifts = await deps.shifts.listAll();
      const { accepted, rejected } = planInvitations({ ...request, shifts, invitations });
      const sent: ShiftInvitation[] = accepted.map((p) => ({
        id: newId(),
        shiftId: p.shiftId,
        volunteerId: p.volunteerId,
        invitedById: request.invitedById,
        status: "pending",
        createdAt: request.now,
        respondedAt: null,
      }));
      invitations = [...invitations, ...sent];
      if (request.publish) await deps.events.publish(request.eventId);
      return { sent, rejected, alreadyPublished: false };
    },
    async accept(id, volunteerId, now) {
      const invitation = invitations.find((i) => i.id === id) ?? null;
      if (!invitation || invitation.volunteerId !== volunteerId) {
        return { allowed: false, reason: "not-found" };
      }
      if (invitation.status !== "pending") return { allowed: false, reason: "not-pending" };
      // Answered before the await, so a second accept can't slip in; undone if sign-up fails.
      answer(id, "accepted", now);
      const check = await deps.shifts.signUp(invitation.shiftId, volunteerId, now);
      if (!check.allowed) answer(id, "pending", null);
      return check;
    },
    async decline(id, volunteerId, now) {
      const invitation = invitations.find((i) => i.id === id);
      if (!invitation || invitation.volunteerId !== volunteerId) {
        return { allowed: false, reason: "not-found" };
      }
      if (invitation.status !== "pending") return { allowed: false, reason: "not-pending" };
      answer(id, "declined", now);
      return { allowed: true };
    },
    async removeVolunteer(shiftId, volunteerId, removedById, now) {
      const check = await deps.shifts.withdraw(shiftId, volunteerId, now);
      if (check.allowed) {
        notices.push({
          id: newId(),
          volunteerId,
          shiftId,
          removedById,
          createdAt: now,
          read: false,
        });
      }
      return check;
    },
    async markNoticesRead(volunteerId) {
      for (const [i, n] of notices.entries()) {
        if (n.volunteerId === volunteerId) notices[i] = { ...n, read: true };
      }
    },
  };
}
