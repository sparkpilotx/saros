import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./check-mise-policy.ts", import.meta.url));
const settings = '[settings]\nlockfile_platforms = ["macos-arm64", "linux-x64", "linux-arm64"]\n';
const defaultConfig = `${settings}\n[tasks."ci:check"]\nrun = "true"\n`;

function runPolicy(files: Readonly<Record<string, string>>, executable: readonly string[] = []) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "saros-mise-policy-")));
  try {
    execFileSync("git", ["init", "--quiet"], { cwd: root });
    for (const [name, content] of Object.entries({ "mise.toml": defaultConfig, ...files })) {
      const path = join(root, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content, { mode: executable.includes(name) ? 0o755 : 0o644 });
    }
    const result = spawnSync(process.execPath, [script], {
      cwd: root,
      env: { ...process.env, MISE_TRUSTED_CONFIG_PATHS: root, MISE_ENV: "unrelated" },
      encoding: "utf8",
    });
    assert.ifError(result.error);
    return { status: result.status, output: result.stdout + result.stderr };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

void test("validates the three profiles and nested monorepo file tasks", () => {
  const file = "projects/demo/.mise-tasks/ci/verify";
  const result = runPolicy(
    {
      "mise.toml": `monorepo_root = true\n\n[monorepo]\nconfig_roots = ["projects/*"]\n\n${defaultConfig}`,
      "mise.macos.toml": '[tasks."ci:macos"]\nrun = "true"\n',
      "mise.linux.toml": '[tasks."ci:linux"]\nrun = "true"\n',
      "mise.linux-arm64.toml": '[tasks."ci:arm"]\nrun = "true"\n',
      "projects/demo/mise.toml": '[tools]\njava = "temurin-21.0.8+9"\n',
      [file]: '#!/bin/sh\nvalue=example\nprintf "%s\\n" "${#value}"\n',
    },
    [file],
  );
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /unix,macos,macos-arm64: validated 3 repository tasks/);
  assert.match(result.output, /unix,linux,linux-x64: validated 3 repository tasks/);
  assert.match(result.output, /unix,linux,linux-arm64: validated 4 repository tasks/);
});

void test("rejects tools in an overlay even when it is inactive", () => {
  const result = runPolicy({
    "mise.windows.toml": '[tools]\nnode = "26"\n',
    "mise.linux.toml": '[tasks."ci:linux".tools]\nnode = "26"\n',
  });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /mise\.windows\.toml tools: declare tools/);
  assert.match(result.output, /mise\.linux\.toml tasks\."ci:linux"\.tools: declare tools/);
});

void test("checks every tool request in version lists and checks allowed os values", () => {
  const result = runPolicy({
    "mise.toml": `${defaultConfig}
[tools]
node = ["26", "latest"]
python = { version = "3.15", os = ["linux", "darwin"] }
[tasks."ci:extra".tools]
node = { version = "lts", os = ["linux/x64"] }
`,
  });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /tools\.node: pin a major, minor, or exact tool version/);
  assert.match(result.output, /tools\.python\.os: use linux/);
  assert.match(result.output, /tasks\."ci:extra"\.tools\.node: pin/);
});

void test("rejects project lock settings and an absolute task shell", () => {
  const result = runPolicy({
    "mise.toml": `${settings}
locked = true
locked_scopes = ["project"]

[tasks.check]
shell = "/bin/bash -c"
run = "true"
`,
  });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /settings\.locked: use 'mise install --locked'/);
  assert.match(result.output, /settings\.locked_scopes: set this in global or system config/);
  assert.match(result.output, /task "check" needs a ':' namespace/);
  assert.match(result.output, /tasks\."check"\.shell: omit shell/);
});

void test("honors Tera raw blocks in inline task strings and arrays", () => {
  const valid =
    '[tasks."ci:check"]\nshell = "bash -c"\nrun = [\'echo {% raw %}${#VALUE}{% endraw %}\']\n';
  const pass = runPolicy({ "mise.toml": `${settings}\n${valid}` });
  assert.equal(pass.status, 0, pass.output);

  const fail = runPolicy({
    "mise.toml": `${settings}\n${valid.replace("{% raw %}${#VALUE}{% endraw %}", "${#VALUE}")}`,
  });
  assert.equal(fail.status, 1, fail.output);
  assert.match(fail.output, /tasks\."ci:check"\.run: put shell length expansions/);
});

void test("rejects an unnamespaced file task discovered by Mise", () => {
  const file = ".mise-tasks/verify";
  const result = runPolicy({ [file]: "#!/bin/sh\nexit 0\n" }, [file]);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /\.mise-tasks\/verify .*task "verify" needs a ':' namespace/);
});

void test("rejects tool requests in file task metadata", () => {
  const file = "mise-tasks/ci/verify";
  const result = runPolicy({ [file]: '#!/bin/sh\n#MISE tools = { node = "latest" }\nexit 0\n' }, [
    file,
  ]);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /mise-tasks\/ci\/verify tools: declare tools/);
  assert.match(result.output, /tools\.node: pin a major, minor, or exact tool version/);
});

void test("checks included TOML tasks by their source definitions", () => {
  const result = runPolicy({
    "mise.toml": `${defaultConfig}\n[task_config]\nincludes = ["tasks.toml"]\n`,
    "tasks.toml": '[verify]\nshell = "/bin/bash -c"\nrun = \'echo "${#VALUE}"\'\n',
  });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /tasks\.toml tasks\."verify": task "verify" needs a ':' namespace/);
  assert.match(result.output, /tasks\.toml tasks\."verify"\.shell: omit shell/);
  assert.match(result.output, /tasks\.toml tasks\."verify"\.run: put shell length expansions/);
});

void test("reports a native dependency error in the matching platform stack", () => {
  const result = runPolicy({
    "mise.linux-arm64.toml": '[tasks."ci:arm"]\nrun = "true"\ndepends = ["ci:missing"]\n',
  });
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /MISE_ENV=unix,linux,linux-arm64 \.:/);
  assert.match(result.output, /ci:missing/);
});
