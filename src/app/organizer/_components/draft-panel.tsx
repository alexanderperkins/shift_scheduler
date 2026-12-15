import { DraftScheduleButton } from "@/app/organizer/_components/draft-schedule-button";
import { LocalTime } from "@/app/organizer/_components/local-time";
import { card, cardTitle, pill } from "@/app/organizer/_components/styles";
import type { ProposedAssignment } from "@/lib/domain/draft";
import type { DraftRun } from "@/lib/domain/draft-run";
import type { Shift } from "@/lib/domain/shift";
import { REJECTION_LABEL } from "@/lib/organizer/draft-messages";

type DraftPanelProps = {
  eventId: string;
  run: DraftRun | null;
  /** The event's shifts, to show each proposal's time. */
  shifts: readonly Shift[];
  /** Volunteer id → display name, for this event's org. */
  names: ReadonlyMap<string, string>;
};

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
}: {
  props: DraftPanelProps;
  item: ProposedAssignment;
  note?: string;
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
      </p>
      <p className="m-0 text-xs text-ops-muted">{item.reason}</p>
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
          Only adds people to open spots. Volunteers see nothing until you publish.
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
                  <Row key={`${item.shiftId}:${item.volunteerId}`} props={props} item={item} />
                ))}
              </ul>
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
