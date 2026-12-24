import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./commit-lint.ts", import.meta.url));
const source = fileURLToPath(new URL("../", import.meta.url));
const fixture = mkdtempSync(join(tmpdir(), "saros-commit-lint-"));
const env = {
  ...process.env,
  GIT_AUTHOR_NAME: "Saros Test",
  GIT_AUTHOR_EMAIL: "saros-test@example.invalid",
  GIT_COMMITTER_NAME: "Saros Test",
  GIT_COMMITTER_EMAIL: "saros-test@example.invalid",
};

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
}

function run(cwd: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd, env, encoding: "utf8" });
  assert.ifError(result.error);
  return { status: result.status, output: result.stdout + result.stderr };
}

let root: string;
let tree: string;

function commit(message: string, ...parents: string[]): string {
  return git(
    fixture,
    "-c",
    "commit.gpgsign=false",
    "commit-tree",
    tree,
    ...parents.flatMap((parent) => ["-p", parent]),
    "-m",
    message,
  );
}

before(() => {
  root = git(source, "rev-list", "--max-parents=0", "HEAD");
  git(fixture, "init", "--quiet", "--object-format=sha256");
  git(fixture, "-c", "protocol.file.allow=always", "fetch", "--quiet", source, root);
  git(fixture, "update-ref", "HEAD", root);
  tree = git(fixture, "rev-parse", `${root}^{tree}`);
});

after(() => rmSync(fixture, { recursive: true, force: true }));

void test("accepts the historical root as an empty range", () => {
  const result = run(fixture);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /Checked 0 commit messages/);
});

void test("accepts official scoped and breaking-change messages on an explicit head", () => {
  const first = commit("feat(api): add endpoint", root);
  const second = commit("feat!: remove deprecated endpoint", first);
  const result = run(fixture, "--head", second);
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /Checked 2 commit messages/);
});

void test("rejects empty history messages and a new Initial commit", () => {
  for (const [message, diagnostic] of [
    ["", /Empty commit message/],
    ["Initial commit", /type-empty/],
    ["invalid: change endpoint", /type-enum/],
    ["fix: correct response\nbody without a separator", /body-leading-blank/],
  ] as const) {
    const result = run(fixture, "--head", commit(message, root));
    assert.equal(result.status, 1, result.output);
    assert.match(result.output, diagnostic);
  }
});

void test("checks commits from both parents", () => {
  const first = commit("feat: add endpoint", root);
  const second = commit("Bad side-branch message", root);
  const merge = commit("chore: bring branches together", first, second);
  const result = run(fixture, "--head", merge);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /type-empty/);
  assert.match(result.output, new RegExp(second));
});

void test("rejects a history without its original root", () => {
  const result = run(fixture, "--head", commit("feat: start a new history"));
  assert.equal(result.status, 1, result.output);
});

void test("rejects shallow history", () => {
  const shallow = join(fixture, "shallow");
  git(fixture, "clone", "--quiet", "--depth=1", `file://${source}`, shallow);
  const result = run(shallow);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /requires complete Git history/);
});

void test("rejects a missing historical root", () => {
  const other = join(fixture, "other");
  git(fixture, "init", "--quiet", "--object-format=sha256", other);
  const result = run(other);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /Needed a single revision/);
});

void test("checks edit files after removing Git comments", () => {
  const file = join(fixture, "commit message");
  for (const message of ["", " \t\n", "# template only\n"]) {
    writeFileSync(file, message);
    const result = run(fixture, "--edit", file);
    assert.equal(result.status, 1, result.output);
    assert.match(result.output, /Empty commit message/);
  }
  writeFileSync(file, "fix: correct the response\n\n# git template\n");
  const result = run(fixture, "--edit", file);
  assert.equal(result.status, 0, result.output);
});

void test("ignores the verbose diff below Git's scissors line", () => {
  const file = join(fixture, "verbose commit message");
  const diff = "# ------------------------ >8 ------------------------\ndiff --git a/file b/file\n";
  writeFileSync(file, diff);
  const empty = run(fixture, "--edit", file);
  assert.equal(empty.status, 1, empty.output);
  assert.match(empty.output, /Empty commit message/);

  writeFileSync(file, `fix: correct the response\n${diff}`);
  const valid = run(fixture, "--edit", file);
  assert.equal(valid.status, 0, valid.output);
});
