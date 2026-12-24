import { execFileSync, spawnSync } from "node:child_process";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import { parse } from "smol-toml";

type Table = Record<string, unknown>;

const platformStacks = {
  "macos-arm64": "unix,macos,macos-arm64",
  "linux-x64": "unix,linux,linux-x64",
  "linux-arm64": "unix,linux,linux-arm64",
} as const;
type Platform = keyof typeof platformStacks;

const supportedToolPlatforms = new Set(["linux", "linux/x64", "linux/arm64", "macos/arm64"]);
const versionPin =
  /^(?:[a-z][\da-z]*-)*v?\d+(?:\.\d+)*(?:(?:a|b|rc)\d+|-[\da-z]+(?:[.-][\da-z]+)*)?(?:\+[\da-z]+(?:[.-][\da-z]+)*)?$/i;
const rawBlock = /\{%-?\s*raw\s*-?%\}[\s\S]*?\{%-?\s*endraw\s*-?%\}/g;
const scopedTask = /^\/\/([^:]*):(.+)$/;

function isTable(value: unknown): value is Table {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isPlatform(value: unknown): value is Platform {
  return typeof value === "string" && Object.hasOwn(platformStacks, value);
}

function isMiseConfig(file: string): boolean {
  const name = basename(file);
  const parent = dirname(file);
  return (
    name === ".miserc.toml" ||
    /^\.?mise(?:\..+)?\.toml$/.test(name) ||
    (/^config(?:\..+)?\.toml$/.test(name) && [".mise", "mise"].includes(basename(parent))) ||
    (name.endsWith(".toml") && /(?:^|\/)(?:\.mise|mise)\/conf\.d$/.test(parent))
  );
}

function checkTools(tools: unknown, file: string, key: string, errors: string[]): void {
  if (tools === undefined) {
    return;
  }
  if (basename(file) !== "mise.toml" || basename(dirname(file)) === ".config") {
    errors.push(`${file} ${key}: declare tools in the root or project mise.toml.`);
  }
  if (!isTable(tools)) {
    errors.push(`${file} ${key}: expected a table of tool requests.`);
    return;
  }
  for (const [tool, requests] of Object.entries(tools)) {
    const values: readonly unknown[] = Array.isArray(requests) ? requests : [requests];
    for (const request of values) {
      const options = isTable(request) ? request : undefined;
      const version = options ? options["version"] : request;
      const os = options?.["os"];
      const location = `${file} ${key}.${tool}`;
      if (typeof version !== "string" || !versionPin.test(version)) {
        errors.push(`${location}: pin a major, minor, or exact tool version.`);
      }
      if (
        os !== undefined &&
        (!Array.isArray(os) ||
          os.length === 0 ||
          os.some((item: unknown) => typeof item !== "string" || !supportedToolPlatforms.has(item)))
      ) {
        errors.push(`${location}.os: use linux, linux/x64, linux/arm64, or macos/arm64.`);
      }
    }
  }
}

function checkTaskName(name: string, location: string, errors: string[]): void {
  if (!/^[^:\s]+(?::[^:\s]+)+$/.test(name)) {
    errors.push(`${location}: task "${name}" needs a ':' namespace.`);
  }
}

function checkShell(shell: unknown, location: string, errors: string[]): void {
  if (shell != null && shell !== "sh -c" && shell !== "bash -c") {
    errors.push(`${location}: omit shell or use 'sh -c' or 'bash -c'.`);
  }
}

function hasInlineLengthExpansion(run: unknown): boolean {
  if (typeof run === "string") {
    return run.replace(rawBlock, "").includes("${#");
  }
  if (Array.isArray(run)) {
    return run.some(hasInlineLengthExpansion);
  }
  return isTable(run) && hasInlineLengthExpansion(run["run"]);
}

function checkConfig(config: Table, file: string, errors: string[]): void {
  checkTools(config["tools"], file, "tools", errors);
  const settings = basename(file) === ".miserc.toml" ? config : config["settings"];
  if (isTable(settings)) {
    if (settings["locked"] === true) {
      errors.push(`${file} settings.locked: use 'mise install --locked' in CI.`);
    }
    if (Object.hasOwn(settings, "locked_scopes")) {
      errors.push(`${file} settings.locked_scopes: set this in global or system config.`);
    }
  }
  const defaults = config["task_config"];
  if (isTable(defaults)) {
    checkShell(defaults["shell"], `${file} task_config.shell`, errors);
  }
  if (isTable(config["tasks"])) {
    checkInlineTasks(config["tasks"], file, errors);
  }
}

function checkInlineTasks(tasks: Table, file: string, errors: string[]): void {
  for (const [name, task] of Object.entries(tasks)) {
    const key = `tasks."${name}"`;
    const location = `${file} ${key}`;
    checkTaskName(name, location, errors);
    if (isTable(task)) {
      checkTools(task["tools"], file, `${key}.tools`, errors);
      checkShell(task["shell"], `${location}.shell`, errors);
    }
    if (hasInlineLengthExpansion(isTable(task) ? task["run"] : task)) {
      errors.push(
        `${location}.run: put shell length expansions in a file task or a Tera raw block.`,
      );
    }
  }
}

function checkProfile(
  root: string,
  files: ReadonlySet<string>,
  checkedTaskFiles: Set<string>,
  platform: Platform,
  errors: string[],
): void {
  const stack = platformStacks[platform];
  const env = { ...process.env, MISE_AUTO_ENV: "0", MISE_ENV: stack };
  const options = { cwd: root, env, encoding: "utf8" as const };
  const prefix = `MISE_ENV=${stack}`;
  const tasks: unknown = JSON.parse(
    execFileSync("mise", ["tasks", "ls", "--all", "--hidden", "--no-global", "--json"], options),
  );
  if (!Array.isArray(tasks)) {
    throw new Error(`${prefix}: expected a Mise task list.`);
  }

  const namesByScope = new Map<string, string[]>();
  for (const task of tasks as unknown[]) {
    if (!isTable(task) || typeof task["name"] !== "string" || typeof task["source"] !== "string") {
      throw new Error(`${prefix}: invalid Mise task entry.`);
    }
    const source = relative(root, task["source"]).split(sep).join("/");
    if (isAbsolute(source) || !files.has(source)) {
      continue;
    }

    const match = scopedTask.exec(task["name"]);
    const scope = match?.[1] ?? "";
    const name = match?.[2] ?? task["name"];
    const names = namesByScope.get(scope) ?? [];
    names.push(task["name"]);
    namesByScope.set(scope, names);
    const file = task["file"];
    if (typeof file === "string") {
      const path = relative(root, file);
      const location = `${path} (${prefix})`;
      checkTaskName(name, location, errors);
      checkShell(task["shell"], location, errors);
      if (isTable(task["tools"]) && Object.keys(task["tools"]).length > 0) {
        checkTools(task["tools"], path, "tools", errors);
      }
    } else if (source.endsWith(".toml") && !isMiseConfig(source) && !checkedTaskFiles.has(source)) {
      checkedTaskFiles.add(source);
      checkInlineTasks(parse(readFileSync(join(root, source), "utf8")), source, errors);
    }
  }
  let count = 0;
  const errorCount = errors.length;
  for (const [scope, names] of namesByScope) {
    const result = spawnSync("mise", ["tasks", "validate", ...names], {
      ...options,
      cwd: join(root, scope),
    });
    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      errors.push(`${prefix} ${scope || "."}: ${[result.stdout, result.stderr].join("\n").trim()}`);
    }
    count += names.length;
  }
  if (errors.length === errorCount) {
    console.log(`${prefix}: validated ${count} repository tasks.`);
  }
}

function main(): void {
  const root = realpathSync(
    execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim(),
  );
  const files = new Set(
    execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
      cwd: root,
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean),
  );
  const errors: string[] = [];
  let platforms: readonly Platform[] = [];

  for (const file of [...files].filter(isMiseConfig).toSorted()) {
    const path = join(root, file);
    const entry = lstatSync(path, { throwIfNoEntry: false });
    if (!entry) {
      continue;
    }
    if (!entry.isFile()) {
      errors.push(`${file}: Mise configuration must be a regular file.`);
      continue;
    }
    try {
      const config = parse(readFileSync(path, "utf8"));
      checkConfig(config, file, errors);
      if (file === "mise.toml") {
        const settings: unknown = config["settings"];
        const configured = isTable(settings) ? settings["lockfile_platforms"] : undefined;
        if (Array.isArray(configured) && configured.length > 0 && configured.every(isPlatform)) {
          platforms = [...new Set(configured)];
        }
      }
    } catch (error) {
      errors.push(`${file}: ${String(error)}`);
    }
  }
  if (platforms.length === 0) {
    errors.push("mise.toml settings.lockfile_platforms: declare the supported lockfile platforms.");
  }
  if (errors.length === 0) {
    const checkedTaskFiles = new Set<string>();
    for (const platform of platforms) {
      try {
        checkProfile(root, files, checkedTaskFiles, platform, errors);
      } catch (error) {
        errors.push(`MISE_ENV=${platformStacks[platform]}: ${String(error)}`);
      }
    }
  }
  if (errors.length > 0) {
    throw new Error(errors.join("\n"));
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
