import { ActionForm } from "@/app/_components/action-form";
import { inviteVolunteerAction, removeVolunteerAction } from "@/app/organizer/actions";
import { LocalTime } from "@/app/organizer/_components/local-time";
import {
  card,
  cardTitle,
  input,
  pill,
  smallButton,
  smallDangerButton,
} from "@/app/organizer/_components/styles";
import type { ShiftInvitation } from "@/lib/domain/invitation";
import type { Shift } from "@/lib/domain/shift";

type VolunteersPanelProps = {
  shifts: readonly Shift[];
  /** Pending invitations to this event's shifts. */
  invitations: readonly ShiftInvitation[];
  /** Member id → display name, for this event's org. */
  names: ReadonlyMap<string, string>;
  /** The org's volunteers, offered in the invite list. */
  volunteers: readonly { readonly id: string; readonly name: string }[];
};

/**
 * Who is on each shift and who is invited (issue #17). Organizers invite a volunteer by hand (an
 * invitation, with the same checks as publish) or remove someone (who then gets a notice).
 */
export function VolunteersPanel({ shifts, invitations, names, volunteers }: VolunteersPanelProps) {
  const active = shifts.filter((s) => !s.cancelled);
  const name = (id: string) => names.get(id) ?? "Unknown volunteer";
  return (
    <section className={card} aria-labelledby="h-volunteers">
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <h2 id="h-volunteers" className={cardTitle}>
          Volunteers
        </h2>
        <p className="m-0 flex-1 text-xs text-ops-muted">
          Invited volunteers are only on a shift once they accept.
        </p>
      </div>
      {active.length === 0 ? (
        <p className="m-0 text-xs text-ops-muted">No active shifts yet.</p>
      ) : (
        <ul className="m-0 grid list-none gap-0 p-0">
          {active.map((shift) => {
            const invited = invitations.filter((i) => i.shiftId === shift.id);
            const taken = new Set([
              ...shift.assignedVolunteerIds,
              ...invited.map((i) => i.volunteerId),
            ]);
            const free = volunteers.filter((v) => !taken.has(v.id));
            return (
              <li
                key={shift.id}
                className="grid gap-2 border-t border-ops-line py-3 first:border-t-0"
              >
                <p className="m-0 text-sm font-semibold">
                  <LocalTime start={shift.start} end={shift.end} show="day" />{" "}
                  <LocalTime start={shift.start} end={shift.end} show="time" />
                </p>
                <ul className="m-0 grid list-none gap-1.5 p-0">
                  {shift.assignedVolunteerIds.map((id) => (
                    <li key={id} className="flex flex-wrap items-center gap-2 text-sm">
                      <span>{name(id)}</span>
                      <ActionForm
                        action={removeVolunteerAction}
                        hidden={{ shiftId: shift.id, volunteerId: id }}
                        submitLabel="Remove"
                        buttonClassName={smallDangerButton}
                      />
                    </li>
                  ))}
                  {invited.map((i) => (
                    <li key={i.id} className="flex items-center gap-2 text-sm">
                      <span>{name(i.volunteerId)}</span>
                      <span className={`${pill} bg-ops-amb text-ops-amb-ink`}>Invited</span>
                    </li>
                  ))}
                </ul>
                {free.length > 0 && (
                  <ActionForm
                    action={inviteVolunteerAction}
                    hidden={{ shiftId: shift.id }}
                    submitLabel="Invite"
                    buttonClassName={smallButton}
                  >
                    <select
                      name="volunteerId"
                      aria-label="Volunteer to invite"
                      className={`${input} h-[30px] w-auto py-0 text-xs`}
                      defaultValue={free[0].id}
                    >
                      {free.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  </ActionForm>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
