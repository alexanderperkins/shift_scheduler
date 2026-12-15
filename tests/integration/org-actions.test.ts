import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
const getSessionUserId = vi.fn<() => Promise<string | null>>();
vi.mock("@/lib/auth/session", () => ({ getSessionUserId }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

const { changeRoleAction, createInviteAction, createOrgAction, joinOrgAction, removeMemberAction } =
  await import("@/app/orgs/actions");
const { getUserRepository } = await import("@/lib/repositories");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

async function rolesOf(userId: string) {
  return (await getUserRepository().findCurrentUser(userId))?.memberships;
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "");
  revalidatePath.mockClear();
  getSessionUserId.mockResolvedValue("user-admin");
});
afterEach(() => vi.unstubAllEnvs());

describe("createOrgAction", () => {
  it("creates the org, makes the creator its admin and opens its admin page", async () => {
    getSessionUserId.mockResolvedValue("vol-eli");

    const error = await createOrgAction({}, form({ name: "Eli's Garden Club" })).catch(
      (e: Error) => e,
    );

    expect(String(error)).toMatch(/NEXT_REDIRECT \/orgs\/org-\d+$/);
    const memberships = await rolesOf("vol-eli");
    expect(memberships).toContainEqual({
      orgId: expect.stringMatching(/^org-\d+$/),
      role: "ORG_ADMIN",
    });
  });

  it("returns field errors for an invalid name", async () => {
    expect(await createOrgAction({}, form({ name: "" }))).toEqual({
      errors: { name: "Organization name is required." },
    });
  });

  it("asks a signed-out visitor to sign in", async () => {
    getSessionUserId.mockResolvedValue(null);
    expect(await createOrgAction({}, form({ name: "X" }))).toEqual({
      message: "Sign in to create an organization.",
    });
  });
});

describe("invites", () => {
  it("lets the demo admin create a link that a volunteer then uses to join as organizer", async () => {
    const created = await createInviteAction({}, form({ orgId: "org-demo", role: "ORGANIZER" }));
    expect(created).toMatchObject({ role: "ORGANIZER" });
    expect(created.path).toMatch(/^\/orgs\/org-demo\/join\/[A-Za-z0-9_-]{43}$/);
    expect(revalidatePath).toHaveBeenCalledWith("/orgs/org-demo");

    // A fresh org, so the volunteer isn't already a member of it.
    getSessionUserId.mockResolvedValue("user-organizer");
    const org = String(
      await createOrgAction({}, form({ name: "Second Org" })).catch((e: Error) => e),
    ).replace("Error: NEXT_REDIRECT /orgs/", "");
    const invite = await createInviteAction({}, form({ orgId: org, role: "ORGANIZER" }));
    const token = invite.path?.split("/").pop() ?? "";

    getSessionUserId.mockResolvedValue("vol-ben");
    await expect(joinOrgAction(form({ orgId: org, token }))).rejects.toThrow("NEXT_REDIRECT /");
    expect(await rolesOf("vol-ben")).toContainEqual({ orgId: org, role: "ORGANIZER" });

    // Single use: a second user is sent back to the link, which now explains it was used.
    getSessionUserId.mockResolvedValue("vol-cho");
    await expect(joinOrgAction(form({ orgId: org, token }))).rejects.toThrow(
      `NEXT_REDIRECT /orgs/${org}/join/${token}`,
    );
    expect(await rolesOf("vol-cho")).not.toContainEqual(expect.objectContaining({ orgId: org }));
  });

  it("refuses an organizer who tries to create an invite", async () => {
    getSessionUserId.mockResolvedValue("user-organizer");
    expect(await createInviteAction({}, form({ orgId: "org-demo", role: "ORG_ADMIN" }))).toEqual({
      message: "Only org admins can create invite links.",
    });
  });

  it("explains an unknown role", async () => {
    expect(await createInviteAction({}, form({ orgId: "org-demo", role: "OWNER" }))).toEqual({
      message: "Choose a role.",
    });
  });
});

describe("member management", () => {
  it("promotes a volunteer and reports the result on the admin page", async () => {
    await expect(
      changeRoleAction(form({ orgId: "org-demo", userId: "vol-dev", role: "ORGANIZER" })),
    ).rejects.toThrow("NEXT_REDIRECT /orgs/org-demo?notice=saved");
    expect(await rolesOf("vol-dev")).toEqual([{ orgId: "org-demo", role: "ORGANIZER" }]);
    expect(revalidatePath).toHaveBeenCalledWith("/orgs/org-demo");
  });

  it("won't demote the last admin", async () => {
    await expect(
      changeRoleAction(form({ orgId: "org-demo", userId: "user-admin", role: "VOLUNTEER" })),
    ).rejects.toThrow("NEXT_REDIRECT /orgs/org-demo?notice=last-admin");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("removes a member", async () => {
    await expect(
      removeMemberAction(form({ orgId: "org-demo", userId: "vol-dev" })),
    ).rejects.toThrow("NEXT_REDIRECT /orgs/org-demo?notice=saved");
    expect(await rolesOf("vol-dev")).toEqual([]);
  });

  it("refuses an organizer", async () => {
    getSessionUserId.mockResolvedValue("user-organizer");
    await expect(
      removeMemberAction(form({ orgId: "org-demo", userId: "vol-ana" })),
    ).rejects.toThrow("NEXT_REDIRECT /orgs/org-demo?notice=forbidden");
    expect(await rolesOf("vol-ana")).toEqual([
      { orgId: "org-demo", role: "VOLUNTEER" },
      { orgId: "org-draft-test", role: "VOLUNTEER" },
    ]);
  });
});
