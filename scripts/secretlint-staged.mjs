// Pre-commit secret scan: runs secretlint on the staged content of this commit.
// Called by .githooks/pre-commit. secretlint is a devDependency, so `npm install` is all the setup needed.
//
// It scans what git will actually commit (the index), not the working tree: the staged files are
// copied into a temp folder with `git checkout-index`, and secretlint runs there. Otherwise a file
// staged with a secret and then edited on disk would pass the scan and still commit the secret.
// secretlint runs through node directly (no npx, no shell), so its exit code reaches git on every OS.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Lists the paths staged for commit (added, copied, modified or renamed).
 * @param {string} repoDir
 * @returns {string[]}
 */
export function listStagedFiles(repoDir) {
  return execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"], {
    cwd: repoDir,
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
}

/**
 * Scans the staged content of the given repo with secretlint.
 * @param {{ repoDir: string, cliPath?: string, log?: (message: string) => void }} options
 * @returns {number} 0 when clean or nothing is staged, 1 when a secret is found or the scan can't run
 */
export function scanStaged({
  repoDir,
  cliPath = path.join(repoDir, "node_modules", "secretlint", "bin", "secretlint.js"),
  log = (message) => console.error(message),
}) {
  const staged = listStagedFiles(repoDir);
  if (staged.length === 0) return 0;

  if (!existsSync(cliPath)) {
    log("pre-commit: secretlint is not installed, so the commit was blocked. Run `npm install`.");
    return 1;
  }

  const snapshot = mkdtempSync(path.join(tmpdir(), "secretlint-staged-"));
  try {
    // Write the index version of each staged file into the snapshot folder, keeping its path.
    execFileSync("git", ["checkout-index", `--prefix=${snapshot}${path.sep}`, "-z", "--stdin"], {
      cwd: repoDir,
      input: staged.join("\0"),
    });

    const args = [cliPath, "--maskSecrets"];
    const rc = path.join(repoDir, ".secretlintrc.json");
    if (existsSync(rc)) args.push("--secretlintrc", rc);
    const ignore = path.join(repoDir, ".secretlintignore");
    if (existsSync(ignore)) args.push("--secretlintignore", ignore);

    const result = spawnSync(process.execPath, [...args, ...staged], {
      cwd: snapshot,
      stdio: "inherit",
    });
    if (result.status !== 0) {
      log(
        "\npre-commit: secretlint found a possible secret in the staged changes (or could not run), " +
          "so the commit was blocked.\nRemove the secret and use an environment variable instead.",
      );
      return 1;
    }
    return 0;
  } finally {
    rmSync(snapshot, { recursive: true, force: true });
  }
}

/* v8 ignore start -- stdin/stdout entry point, run as a process by the hook tests and by hand */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(scanStaged({ repoDir: process.cwd() }));
}
/* v8 ignore stop */
