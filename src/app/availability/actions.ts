"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getAvailabilityRepository } from "@/lib/repositories";
import {
  addAvailability,
  removeAvailability,
  type AddAvailabilityResult,
  type AvailabilityDeps,
} from "@/lib/volunteer/availability-service";

// Thin wrappers: the role check, ownership and validation live in availability-service.ts.
// Every argument comes from the browser, so each one is treated as untrusted.

async function deps(): Promise<AvailabilityDeps> {
  return { user: await getCurrentUser(), availability: getAvailabilityRepository() };
}

/** Keeps only plain-object payloads; anything else is treated as empty input. */
function asFields(raw: unknown): Readonly<Record<string, unknown>> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

/** Adds a window for the signed-in volunteer, merged with any of theirs it overlaps or touches. */
export async function addAvailabilityAction(raw: unknown): Promise<AddAvailabilityResult> {
  const { start, end } = asFields(raw);
  const result = await addAvailability(await deps(), { start, end });
  if (result.status === "saved") revalidatePath("/availability");
  return result;
}

/** Removes one of the signed-in volunteer's windows from a plain form post, so it works before JavaScript loads. */
export async function removeAvailabilityAction(formData: FormData): Promise<void> {
  const result = await removeAvailability(await deps(), formData.get("id"));
  if (result.status === "removed") revalidatePath("/availability");
}
