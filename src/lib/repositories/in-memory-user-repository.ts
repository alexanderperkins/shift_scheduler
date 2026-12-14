import type { UserRecord } from "@/lib/domain/permissions";
import type { UserRepository } from "@/lib/repositories/user-repository";

export function createInMemoryUserRepository(seed: readonly UserRecord[]): UserRepository {
  void seed;
  throw new Error("not implemented");
}
