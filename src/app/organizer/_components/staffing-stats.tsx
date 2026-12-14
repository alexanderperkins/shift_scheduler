import type { StaffingSummary } from "@/lib/domain/staffing-summary";

const STATS = [
  { key: "understaffed", label: "Understaffed", alarm: true },
  { key: "openSpots", label: "Open spots", alarm: true },
  { key: "covered", label: "Covered", alarm: false },
  { key: "overstaffed", label: "Overstaffed", alarm: false },
] as const;

type StaffingStatsProps = {
  summary: Pick<StaffingSummary, (typeof STATS)[number]["key"]>;
};

/** The stats row above the event page's shift table. Gaps (understaffed, open spots) turn red when non-zero. */
export function StaffingStats({ summary }: StaffingStatsProps) {
  return (
    <dl className="mb-3.5 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-ops-line bg-ops-line sm:grid-cols-4">
      {STATS.map(({ key, label, alarm }) => {
        const value = summary[key];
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
