// Pre-commit secret scan: runs secretlint on the files staged for this commit.
// Called by .githooks/pre-commit. secretlint is a devDependency, so `npm install` is all the setup needed.
import { execFileSync, spawnSync } from "node:child_process";

const staged = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"], {
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean);

if (staged.length === 0) process.exit(0);

const result = spawnSync("npx", ["--no-install", "secretlint", "--maskSecrets", ...staged], {
  stdio: "inherit",
  shell: process.platform === "win32",
});

if (result.status !== 0) {
  console.error(
    "\npre-commit: secretlint found a possible secret (or could not run), so the commit was blocked.\n" +
      "Remove the secret and use an environment variable instead. Run `npm install` if secretlint is missing.",
  );
  process.exit(1);
}
