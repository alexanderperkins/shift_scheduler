import { ActionForm } from "@/app/_components/action-form";
import { editDraftAction, publishDraftAction } from "@/app/organizer/actions";
import { DraftScheduleButton } from "@/app/organizer/_components/draft-schedule-button";
import { LocalTime } from "@/app/organizer/_components/local-time";
import {
  STATUS_PILL,
  card,
  cardTitle,
  input,
  pill,
  primaryButton,
  smallButton,
  smallDangerButton,
} from "@/app/organizer/_components/styles";
import type { ProposedAssignment } from "@/lib/domain/draft";
import type { DraftRun } from "@/lib/domain/draft-run";
import type { DraftStaffing } from "@/lib/domain/invitation";
import type { Shift } from "@/lib/domain/shift";
import { REJECTION_LABEL } from "@/lib/organizer/draft-messages";

type DraftPanelProps = {
  eventId: string;
  run: DraftRun | null;
  /** The event's shifts, to show each proposal's time. */
  shifts: readonly Shift[];
  /** Volunteer id → display name, for this event's org. */
  names: ReadonlyMap<string, string>;
  /** The org's volunteers, offered as replacements (#17). */
  volunteers?: readonly { readonly id: string; readonly name: string }[];
  /** Each shift's staffing if the draft and pending invitations were all accepted (#17). */
  staffing?: ReadonlyMap<string, DraftStaffing>;
};

/** "2/1–3 Covered" for a proposal's shift after the draft. */
function StaffingAfter({ staffing }: { staffing: DraftStaffing | undefined }) {
  if (!staffing) return null;
  const status = STATUS_PILL[staffing.status];
  return (
    <span className="ml-2 text-xs text-ops-muted">
      {`after draft ${staffing.count}/${staffing.minStaff}–${staffing.maxStaff} `}
      <span className={`${pill} ${status.className}`}>{status.label}</span>
    </span>
  );
}

/** Remove and Replace for one proposal of an unpublished draft; the server re-runs the checks. */
function EditControls({ props, item }: { props: DraftPanelProps; item: ProposedAssignment }) {
  const hidden = { eventId: props.eventId, shiftId: item.shiftId, volunteerId: item.volunteerId };
  const others = (props.volunteers ?? []).filter((v) => v.id !== item.volunteerId);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ActionForm
        action={editDraftAction}
        hidden={hidden}
        submitLabel="Remove"
        buttonClassName={smallDangerButton}
      />
      {others.length > 0 && (
        <ActionForm
          action={editDraftAction}
          hidden={hidden}
          submitLabel="Replace"
          buttonClassName={smallButton}
        >
          <select
            name="replaceWith"
            aria-label="Replace with"
            className={`${input} h-[30px] w-auto py-0 text-xs`}
            defaultValue={others[0].id}
          >
            {others.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </ActionForm>
      )}
    </div>
  );
}

function ShiftTime({ shifts, shiftId }: { shifts: readonly Shift[]; shiftId: string }) {
  const shift = shifts.find((s) => s.id === shiftId);
  if (!shift) return <span className="text-ops-muted">Unknown shift</span>;
  return (
    <>
      <LocalTime start={shift.start} end={shift.end} show="day" />{" "}
      <LocalTime start={shift.start} end={shift.end} show="time" />
    </>
  );
}

function Row({
  props,
  item,
  note,
  editable = false,
}: {
  props: DraftPanelProps;
  item: ProposedAssignment;
  note?: string;
  editable?: boolean;
}) {
  return (
    <li className="grid gap-0.5 border-t border-ops-line py-2 first:border-t-0">
      <p className="m-0 text-sm">
        <span className="font-semibold">
          {props.names.get(item.volunteerId) ?? "Unknown volunteer"}
        </span>
        {" → "}
        <ShiftTime shifts={props.shifts} shiftId={item.shiftId} />
        {note && <span className={`${pill} ml-2 bg-ops-gry text-ops-gry-ink`}>{note}</span>}
        {!note && <StaffingAfter staffing={props.staffing?.get(item.shiftId)} />}
      </p>
      <p className="m-0 text-xs text-ops-muted">{item.reason}</p>
      {editable && <EditControls props={props} item={item} />}
    </li>
  );
}

/**
 * The event's newest schedule draft (issue #16): what was proposed, with reasons, and what the
 * server's checks rejected. Organizers only; nothing here reaches volunteers until publish (#17).
 */
export function DraftPanel(props: DraftPanelProps) {
  const { run } = props;
  return (
    <section className={card} aria-labelledby="h-draft">
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <h2 id="h-draft" className={cardTitle}>
          Schedule draft
        </h2>
        <p className="m-0 flex-1 text-xs text-ops-muted">
          Only adds people to open spots. Volunteers see nothing until you publish; then each gets
          an invitation to accept or decline.
        </p>
      </div>
      <DraftScheduleButton eventId={props.eventId} />
      {run && (
        <div className="mt-4 grid gap-3">
          <p className="m-0 text-xs text-ops-muted">
            {`Latest run by ${run.model === "rule-based" ? "the rule-based drafter" : run.model}`}
            {run.model !== "rule-based" &&
              ` · ${run.inputTokens.toLocaleString("en-US")} input / ${run.outputTokens.toLocaleString("en-US")} output tokens`}
          </p>
          <div>
            <h3 className="m-0 mb-1 text-[13px] font-semibold">
              {`Proposed (${run.accepted.length})`}
            </h3>
            {run.accepted.length === 0 ? (
              <p className="m-0 text-xs text-ops-muted">No one fits the open spots right now.</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {run.accepted.map((item) => (
                  <Row
                    key={`${item.shiftId}:${item.volunteerId}`}
                    props={props}
                    item={item}
                    editable={!run.publishedAt}
                  />
                ))}
              </ul>
            )}
            {run.publishedAt ? (
              <p className="m-0 mt-2 text-xs font-semibold text-ops-grn-ink">
                {`Published ${run.publishedAt.slice(0, 16).replace("T", " ")} UTC. Invitations sent.`}
              </p>
            ) : (
              run.accepted.length > 0 && (
                <ActionForm
                  action={publishDraftAction}
                  hidden={{ eventId: props.eventId }}
                  submitLabel="Publish and send invitations"
                  buttonClassName={primaryButton}
                  className="mt-3 flex flex-wrap items-center gap-2"
                />
              )
            )}
          </div>
          {run.rejected.length > 0 && (
            <div>
              <h3 className="m-0 mb-1 text-[13px] font-semibold">
                {`Rejected by the checks (${run.rejected.length})`}
              </h3>
              <ul className="m-0 list-none p-0">
                {run.rejected.map((item, i) => (
                  <Row
                    key={`${i}:${item.shiftId}:${item.volunteerId}`}
                    props={props}
                    item={item}
                    note={REJECTION_LABEL[item.rejection] ?? item.rejection}
                  />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
