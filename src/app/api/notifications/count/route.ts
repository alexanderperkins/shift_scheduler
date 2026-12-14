import { countUnread } from "@/lib/volunteer/inbox-service";
import { inboxDeps } from "@/lib/volunteer/inbox-deps";

export const dynamic = "force-dynamic";

/** The bell's number for the signed-in user (0 when signed out). Never cached. */
export async function GET(): Promise<Response> {
  const count = await countUnread(await inboxDeps());
  return Response.json({ count }, { headers: { "Cache-Control": "no-store" } });
}
