import type { Dashboard } from "@/lib/domain/dashboard";
import type { FormatOptions } from "@/lib/format/shift-time";

type DashboardViewProps = {
  dashboard: Dashboard;
  includePast?: boolean;
  formatOptions?: FormatOptions;
};

/** The organizer dashboard: stats, then every listed shift with its status and any double-bookings. */
export function DashboardView(_props: DashboardViewProps): never {
  throw new Error("not implemented");
}
