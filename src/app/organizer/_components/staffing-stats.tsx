import type { StaffingSummary } from "@/lib/domain/staffing-summary";

const STATS = [
  { key: "understaffed", label: "Understaffed", alarm: true },
  { key: "openSpots", label: "Open spots", alarm: true },
  { key: "covered", label: "Covered", alarm: false },
  { key: "overstaffed", label: "Overstaffed", alarm: false },
] as const;

type StaffingStatsProps = {
  summary: Pick<StaffingSummary, (typeof STATS)[number]["key"]>;
  /** When given, adds a "Double-bookings" stat after the gaps (the dashboard shows it; the event page doesn't). */
  conflictCount?: number;
};

/** The stats row above a shift table. Gaps (understaffed, open spots, double-bookings) turn red when non-zero. */
export function StaffingStats({ summary, conflictCount }: StaffingStatsProps) {
  const stats = [
    ...STATS.slice(0, 2).map((s) => ({ ...s, value: summary[s.key] })),
    ...(conflictCount === undefined
      ? []
      : [{ key: "conflicts", label: "Double-bookings", alarm: true, value: conflictCount }]),
    ...STATS.slice(2).map((s) => ({ ...s, value: summary[s.key] })),
  ];
  return (
    <dl
      className={`mb-3.5 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-ops-line bg-ops-line ${stats.length === 5 ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}
    >
      {stats.map(({ key, label, alarm, value }) => {
        return (
          <div key={key} data-stat={key} className="flex flex-col-reverse bg-ops-card px-3 py-2.5">
            <dt className="text-xs text-ops-muted">{label}</dt>
            <dd
              className={`m-0 text-2xl leading-tight font-semibold ${alarm && value > 0 ? "text-alarm" : ""}`}
            >
              {value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
