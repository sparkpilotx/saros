import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const historicalRoot = "0703c3e6bb22572fc8d4682c8ddf7bd87454791a35b9b5a013224e807b92f739";
const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const config = fileURLToPath(new URL("../commitlint.config.ts", import.meta.url));
const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" };

function git(args: string[], input?: string): string {
  return execFileSync("git", args, { encoding: "utf8", env, input });
}

function lintMessage(message: string, location: string): void {
  if (message.trim() === "") {
    throw new Error(`Empty commit message: ${location}`);
  }

  const result = spawnSync(
    "pnpm",
    ["--dir", repoRoot, "exec", "commitlint", "--config", config, "--strict"],
    { env, input: message, stdio: ["pipe", "inherit", "inherit"] },
  );
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`Commitlint failed for ${location} (exit ${result.status ?? result.signal}).`);
  }
}

function audit(headRef: string): void {
  if (git(["rev-parse", "--is-shallow-repository"]).trim() !== "false") {
    throw new Error("Commit lint requires complete Git history.");
  }

  const root = git(["rev-parse", "--verify", `${historicalRoot}^{commit}`]).trim();
  if (root !== historicalRoot || git(["rev-list", "--parents", "-n", "1", root]).trim() !== root) {
    throw new Error("Invalid historical root commit.");
  }

  const head = git(["rev-parse", "--verify", "--end-of-options", `${headRef}^{commit}`]).trim();
  git(["merge-base", "--is-ancestor", root, head]);
  const commits = git(["rev-list", `${root}..${head}`])
    .trim()
    .split("\n")
    .filter(Boolean);
  for (const commit of commits) {
    const message = git([
      "show",
      "--no-patch",
      "--no-notes",
      "--no-show-signature",
      "--format=%B",
      commit,
      "--",
    ]);
    lintMessage(message, commit);
  }
  console.log(`Checked ${commits.length} commit messages.`);
}

function editMessage(path: string): string {
  const lines = readFileSync(path, "utf8").split("\n");
  const scissors = lines.findIndex(
    (line) =>
      line.endsWith(" ------------------------ >8 ------------------------") &&
      git(["stripspace", "--strip-comments"], line) === "",
  );
  return git(
    ["stripspace", "--strip-comments"],
    lines.slice(0, scissors === -1 ? lines.length : scissors).join("\n"),
  );
}

const [flag, value, extra] = process.argv.slice(2);
try {
  if (flag === undefined) {
    audit("HEAD");
  } else if (flag === "--head" && value && extra === undefined) {
    audit(value);
  } else if (flag === "--edit" && value && extra === undefined) {
    lintMessage(editMessage(value), value);
  } else {
    throw new Error("Usage: commit-lint.ts [--head <commit> | --edit <message-file>]");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
