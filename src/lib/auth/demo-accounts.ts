import type { Role } from "@/lib/domain/permissions";

/** `role` is null for the newcomer, who belongs to no org until they create or join one. */
export type DemoAccount = {
  readonly id: string;
  readonly name: string;
  readonly role: Role | null;
};

/**
 * The one-click demo accounts: one per role, plus a newcomer for trying "create an organization"
 * and invite links (#20). Ids and names match src/lib/repositories/seed-users.ts.
 */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { id: "user-admin", name: "Avery Admin", role: "ORG_ADMIN" },
  { id: "user-organizer", name: "Olivia Organizer", role: "ORGANIZER" },
  { id: "vol-ana", name: "Ana", role: "VOLUNTEER" },
  { id: "user-newcomer", name: "Nora Newcomer", role: null },
];

/** Boundary check for demo sign-in: returns the id only when it is one of the demo accounts. */
export function parseDemoUserId(input: unknown): string | null {
  return DEMO_ACCOUNTS.find((account) => account.id === input)?.id ?? null;
}
