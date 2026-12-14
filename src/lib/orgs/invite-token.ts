import { createHash, randomBytes } from "node:crypto";

/** The longest token a link may carry. Real tokens are 43 characters; anything longer is rejected unhashed. */
export const INVITE_TOKEN_MAX_LENGTH = 100;

/** A new unguessable invite token: 32 random bytes, base64url (URL-safe). */
export function newInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

/** The SHA-256 hex digest stored in place of the token, so a database leak exposes no usable links. */
export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
