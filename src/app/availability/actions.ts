"use server";

import type { AddAvailabilityResult } from "@/lib/volunteer/availability-service";

/** Adds a window for the signed-in volunteer. */
export async function addAvailabilityAction(_raw: unknown): Promise<AddAvailabilityResult> {
  throw new Error("not implemented");
}

/** Removes one of the signed-in volunteer's windows from a plain form post. */
export async function removeAvailabilityAction(_formData: FormData): Promise<void> {
  throw new Error("not implemented");
}
