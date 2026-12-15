import { getCurrentUser } from "@/lib/auth/current-user";
import {
  getAttendanceRepository,
  getEventRepository,
  getShiftRepository,
} from "@/lib/repositories";
import { myHoursCsv } from "@/lib/volunteer/attendance-service";

// Read on every request: the file is the signed-in user's own confirmed hours right now.
export const dynamic = "force-dynamic";

/** Downloads the signed-in user's own confirmed service hours as CSV (issue #18). */
export async function GET(): Promise<Response> {
  const result = await myHoursCsv({
    user: await getCurrentUser(),
    events: getEventRepository(),
    shifts: getShiftRepository(),
    attendance: getAttendanceRepository(),
    now: () => new Date(),
  });
  if (result.status === "forbidden")
    return new Response("Sign in to download your hours.", { status: 401 });
  return new Response(result.csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${result.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
