import { ActionForm } from "@/app/_components/action-form";
import { confirmAttendanceAction } from "@/app/organizer/actions";
import { LocalTime } from "@/app/organizer/_components/local-time";
import { card, cardTitle, pill, smallButton } from "@/app/organizer/_components/styles";
import type { AttendanceRecord } from "@/lib/domain/attendance";
import type { Shift } from "@/lib/domain/shift";

type AttendancePanelProps = {
  shifts: readonly Shift[];
  /** Attendance records on this event's shifts, loaded with the organizer role check. */
  records: readonly AttendanceRecord[];
  /** Member id → display name, for this event's org. */
  names: ReadonlyMap<string, string>;
};

function status(record: AttendanceRecord): string {
  if (record.confirmed) return "Confirmed";
  return record.checkOut === null ? "Checked in" : "Checked out";
}

/**
 * Who checked in and out of each shift (issue #18). Organizers confirm a checked-out record, after
 * which its hours count. The Confirm button is a convenience: the server checks the role and rules again.
 */
export function AttendancePanel({ shifts, records, names }: AttendancePanelProps) {
  const byShift = new Map(shifts.map((shift) => [shift.id, shift]));
  return (
    <section className={card} aria-labelledby="h-attendance" data-section="attendance">
      <h2 id="h-attendance" className={`${cardTitle} mb-3`}>
        Attendance
      </h2>
      {records.length === 0 ? (
        <p className="m-0 text-xs text-ops-muted">Nobody has checked in to this event yet.</p>
      ) : (
        <ul className="m-0 grid list-none gap-2 p-0">
          {records.map((record) => {
            const shift = byShift.get(record.shiftId);
            return (
              <li
                key={record.id}
                data-attendance-id={record.id}
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <span className="font-medium">
                  {names.get(record.volunteerId) ?? "Unknown volunteer"}
                </span>
                {shift && (
                  <span className="text-xs text-ops-muted">
                    <LocalTime start={shift.start} end={shift.end} show="time" />
                  </span>
                )}
                <span className="text-xs text-ops-muted">
                  {record.checkOut ? (
                    <>
                      {"Checked in–out "}
                      <LocalTime start={record.checkIn} end={record.checkOut} show="time" />
                    </>
                  ) : (
                    "Not checked out yet"
                  )}
                </span>
                <span className={pill}>{status(record)}</span>
                {record.checkOut !== null && !record.confirmed && (
                  <ActionForm
                    action={confirmAttendanceAction}
                    hidden={{ recordId: record.id }}
                    submitLabel="Confirm hours"
                    buttonClassName={smallButton}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
