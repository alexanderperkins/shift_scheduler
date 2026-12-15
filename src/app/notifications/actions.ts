"use server";

import { revalidatePath } from "next/cache";
import { respondMessage } from "@/lib/organizer/publish-messages";
import { inboxDeps } from "@/lib/volunteer/inbox-deps";
import { respondToInvitation } from "@/lib/volunteer/inbox-service";

export type RespondState = { readonly ok: boolean; readonly message: string } | null;

/**
 * Accepts or declines one of the current user's invitations (issue #17). Only the invitation id and
 * the answer come from the browser; inbox-service checks they are the invited volunteer.
 */
export async function respondToInvitationAction(
  _previous: RespondState,
  formData: FormData,
): Promise<RespondState> {
  const result = await respondToInvitation(
    await inboxDeps(),
    formData.get("id"),
    formData.get("answer"),
  );
  const ok = result.status === "accepted" || result.status === "declined";
  if (ok) {
    revalidatePath("/notifications");
    revalidatePath("/volunteer", "layout");
    revalidatePath("/organizer", "layout");
    revalidatePath("/availability");
    revalidatePath("/");
  }
  return { ok, message: respondMessage(result) };
}
