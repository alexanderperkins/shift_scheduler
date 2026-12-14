"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import type { FieldErrors } from "@/lib/domain/field-parsing";
import type { Role } from "@/lib/domain/permissions";
import { newInviteToken } from "@/lib/orgs/invite-token";
import {
  changeMemberRole,
  createInvite,
  createOrg,
  redeemInvite,
  removeMember,
  type MemberChangeResult,
  type OrgDeps,
} from "@/lib/orgs/org-service";
import { getOrgRepository } from "@/lib/repositories";
import { HOME_PATH, orgAdminPath, orgJoinPath } from "@/lib/routes";

// Thin wrappers: the role checks and validation live in org-service.ts. Every form field comes
// from the browser, so each one is treated as untrusted.

async function deps(): Promise<OrgDeps> {
  return {
    user: await getCurrentUser(),
    orgs: getOrgRepository(),
    now: () => new Date(),
    newToken: newInviteToken,
  };
}

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export type CreateOrgState = {
  readonly errors?: FieldErrors<"name">;
  readonly message?: string;
};

/** Creates an org with the signed-in user as its admin, then opens its admin page. */
export async function createOrgAction(
  _previous: CreateOrgState,
  form: FormData,
): Promise<CreateOrgState> {
  const result = await createOrg(await deps(), { name: form.get("name") });
  if (result.status === "forbidden") return { message: "Sign in to create an organization." };
  if (result.status === "invalid") return { errors: result.errors };
  revalidatePath(HOME_PATH);
  redirect(orgAdminPath(result.id));
}

export type InviteState = {
  /** The link's path, shown to the admin once. The page adds the site's origin. */
  readonly path?: string;
  readonly role?: Role;
  readonly expiresAt?: string;
  readonly message?: string;
};

/** Creates a single-use invite link. Org admins only. */
export async function createInviteAction(
  _previous: InviteState,
  form: FormData,
): Promise<InviteState> {
  const orgId = field(form, "orgId");
  const result = await createInvite(await deps(), orgId, form.get("role"));
  if (result.status === "forbidden") return { message: "Only org admins can create invite links." };
  if (result.status === "invalid") return { message: result.errors.role };
  revalidatePath(orgAdminPath(orgId));
  return {
    path: orgJoinPath(orgId, result.token),
    role: result.role,
    expiresAt: result.expiresAt,
  };
}

/** Returns to the admin page with a notice naming the outcome; the page maps it to fixed text. */
function backToAdminPage(orgId: string, result: MemberChangeResult): never {
  if (result.status === "saved") revalidatePath(orgAdminPath(orgId));
  redirect(`${orgAdminPath(orgId)}?notice=${result.status}`);
}

/** Promotes or demotes a member from a plain form post, so it works before JavaScript loads. */
export async function changeRoleAction(form: FormData): Promise<void> {
  const orgId = field(form, "orgId");
  const result = await changeMemberRole(
    await deps(),
    orgId,
    field(form, "userId"),
    form.get("role"),
  );
  backToAdminPage(orgId, result);
}

/** Removes a member from a plain form post. */
export async function removeMemberAction(form: FormData): Promise<void> {
  const orgId = field(form, "orgId");
  backToAdminPage(orgId, await removeMember(await deps(), orgId, field(form, "userId")));
}

/** Joins the org through an invite link, then goes home. On failure it returns to the link, which explains why. */
export async function joinOrgAction(form: FormData): Promise<void> {
  const orgId = field(form, "orgId");
  const token = field(form, "token");
  const result = await redeemInvite(await deps(), orgId, token);
  if (result.status === "joined") {
    revalidatePath(HOME_PATH);
    redirect(HOME_PATH);
  }
  redirect(orgJoinPath(orgId, token));
}
