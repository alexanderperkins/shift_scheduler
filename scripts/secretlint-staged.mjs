// Pre-commit secret scan: runs secretlint on the files staged for this commit.
// Called by .githooks/pre-commit. secretlint is a devDependency, so `npm install` is all the setup needed.
// secretlint's CLI is run with node directly (no npx, no shell) so its exit code reaches git on every OS.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const staged = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"], {
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean);

if (staged.length === 0) process.exit(0);

const cli = path.join(process.cwd(), "node_modules", "secretlint", "bin", "secretlint.js");
if (!existsSync(cli)) {
  console.error("pre-commit: secretlint is not installed, so the commit was blocked. Run `npm install`.");
  process.exit(1);
}

const result = spawnSync(process.execPath, [cli, "--maskSecrets", ...staged], { stdio: "inherit" });

if (result.status !== 0) {
  console.error(
    "\npre-commit: secretlint found a possible secret (or could not run), so the commit was blocked.\n" +
      "Remove the secret and use an environment variable instead.",
  );
  process.exit(1);
}
