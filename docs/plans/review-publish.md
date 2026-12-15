# Plan: review and publish a schedule draft (issue #17)

Stacked on PR 38 (#16). Merge order: #16, then this.

## Design

Every way an organizer puts someone on a shift, publishing a draft or inviting by hand, creates an
**invitation**. The volunteer is only on the shift (a `ShiftAssignment` row) once they accept.

- **Pending invitations hold a spot.** For staffing and overlap checks, a pending invitee counts as
  if assigned (`withPendingInvitations`), so a shift can't be over-invited and a volunteer can't be
  invited to two overlapping shifts. A new draft sees them too.
- **One check for every invite** (`planInvitations`, pure): `validateDraft` over the shifts with
  pending invitations counted, plus "already-invited". Publish, replace and manual invite all use it.
- **Accept** re-runs `checkSignup` on the real assignments and writes the assignment and the answer
  together. **Decline** frees the spot. Only the invited volunteer can answer; anyone else gets
  "not found", so an invitation id reveals nothing.
- **Remove**: an organizer takes a volunteer off a shift (same rules as withdraw: on the shift, not
  started). The volunteer gets a read-only "You were removed" notice.
- **Bell**: the site nav shows the number of open invitations (pending, shift not cancelled or
  started) plus unread notices, and links to `/notifications`. Opening that page marks notices read.

## Data (new tables only; no column change on shared models)

- `ShiftInvitation(id, shiftId, volunteerId, invitedById, status PENDING|ACCEPTED|DECLINED, createdAt, respondedAt)`
- `Notification(id, userId, kind SHIFT_REMOVED, shiftId, actorId, read, createdAt)`
- `DraftRun.publishedAt` (our own table from #16).
- Ids of users and shifts are plain ids, like `DraftRun.createdById`, so `User` and `Shift` stay unchanged.
- `Event.status` already exists; publishing sets it to `PUBLISHED`.

**Needs Alex's OK before merge** (new tables and migration).

## Steps (TDD)

1. Domain `src/lib/domain/invitation.ts`: types, `withPendingInvitations`, `planInvitations`,
   `checkAccept`, `inboxSummary`; draft edits `removeProposal`, `replaceProposal`.
2. Repositories: `InvitationRepository` (in-memory over the shift and event repositories; Prisma
   with row locks), `EventRepository.publish`, `DraftRunRepository.saveAccepted` / `markPublished`.
3. Services: `src/lib/organizer/publish-service.ts` (edit draft, publish, invite, remove; role on
   the event's org) and `src/lib/volunteer/inbox-service.ts` (inbox, accept, decline, count).
4. UI: draft panel edits + Publish, event page "Volunteers" card (invite, remove), bell in the
   site nav, `/notifications` page.
5. Docs: CLAUDE.md.

Playwright E2E is out of scope here: Playwright is not installed and adding it needs a separate OK.
