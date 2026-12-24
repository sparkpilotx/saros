import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parse as parseToml } from "smol-toml";

const EXCLUDED_DIRS: ReadonlySet<string> = new Set([
  ".git",
  ".next",
  ".venv",
  "build",
  "dist",
  "node_modules",
  "out",
]);

const TASK_DIR_NAMES: readonly string[] = [
  "mise-tasks",
  path.join(".mise", "tasks"),
  path.join("mise", "tasks"),
  path.join(".config", "mise", "tasks"),
];

const TERA_RAW_RE = /\{%-?\s*raw\s*-?%\}[\s\S]*?\{%-?\s*endraw\s*-?%\}/g;
const OPTION_NAME_RE = /^[A-Za-z0-9_-]+$/;
const SHORT_FLAGS_RE = /^-[A-Za-z]+$/;

type TomlObject = Record<string, unknown>;

function isRecord(value: unknown): value is TomlObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toPosixRelative(repoRoot: string, filePath: string): string {
  return path.relative(repoRoot, filePath).split(path.sep).join("/");
}

function isMiseConfigFile(filePath: string): boolean {
  const name = path.basename(filePath);
  if (!name.endsWith(".toml") || name.endsWith(".local.toml")) {
    return false;
  }

  const parentDir = path.dirname(filePath);
  const parentName = path.basename(parentDir);
  const grandParentName = path.basename(path.dirname(parentDir));

  if (name === "mise.toml" || name === ".mise.toml") {
    return true;
  }
  if (name.startsWith("mise.") || name.startsWith(".mise.")) {
    return true;
  }
  if (
    (parentName === ".mise" || parentName === "mise") &&
    (name === "config.toml" || name.startsWith("config."))
  ) {
    return true;
  }
  if (parentName === ".config" && (name === "mise.toml" || name.startsWith("mise."))) {
    return true;
  }
  if (
    grandParentName === ".config" &&
    parentName === "mise" &&
    (name === "config.toml" || name.startsWith("config."))
  ) {
    return true;
  }
  if (parentName === "conf.d" && (grandParentName === ".mise" || grandParentName === "mise")) {
    return true;
  }

  return false;
}

function isOverlayConfig(filePath: string): boolean {
  const name = path.basename(filePath);
  const parentDir = path.dirname(filePath);
  const parentName = path.basename(parentDir);
  const grandParentName = path.basename(path.dirname(parentDir));

  if (name === "mise.toml" || name === ".mise.toml") {
    return false;
  }
  if ((parentName === ".mise" || parentName === "mise") && name === "config.toml") {
    return false;
  }
  if (parentName === ".config" && name === "mise.toml") {
    return false;
  }
  if (grandParentName === ".config" && parentName === "mise" && name === "config.toml") {
    return false;
  }
  if (parentName === "conf.d" && (grandParentName === ".mise" || grandParentName === "mise")) {
    return false;
  }

  return true;
}

function iterMiseConfigs(repoRoot: string): string[] {
  const configs: string[] = [];

  function walk(dirPath: string): void {
    const entries = readdirSync(dirPath, { withFileTypes: true }).toSorted((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        if (!EXCLUDED_DIRS.has(entry.name)) {
          walk(fullPath);
        }
        continue;
      }
      if (entry.isFile() && isMiseConfigFile(fullPath)) {
        configs.push(fullPath);
      }
    }
  }

  walk(repoRoot);
  return configs;
}

function hasLatestVersion(spec: unknown): boolean {
  if (typeof spec === "string") {
    return spec.trim().toLowerCase() === "latest";
  }
  if (Array.isArray(spec)) {
    return spec.some((item) => hasLatestVersion(item));
  }
  if (isRecord(spec)) {
    const version = spec["version"];
    return typeof version === "string" && version.trim().toLowerCase() === "latest";
  }
  return false;
}

function isTruthyEnvFlag(value: unknown): boolean {
  if (value === true) {
    return true;
  }
  if (typeof value === "number") {
    return value !== 0;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "1" || normalized === "true" || normalized === "yes";
  }
  return false;
}

function isValidTaskName(taskName: string): boolean {
  const segments = taskName.split(":");
  return (
    segments.length >= 2 && segments.every((segment) => segment.length > 0 && !/\s/.test(segment))
  );
}

function isCrossPlatformShell(shell: string): boolean {
  const trimmed = shell.trim();
  if (trimmed.length === 0 || /["'`$\\;|<>]/.test(trimmed)) {
    return false;
  }

  const tokens = trimmed.split(/\s+/);
  const executable = tokens[0];
  if (executable !== "sh" && executable !== "bash") {
    return false;
  }

  let hasDashC = false;
  let index = 1;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token === undefined) {
      return false;
    }

    if (token === "-o") {
      const optionName = tokens[index + 1];
      if (optionName === undefined || !OPTION_NAME_RE.test(optionName)) {
        return false;
      }
      index += 2;
      continue;
    }

    if (!SHORT_FLAGS_RE.test(token)) {
      return false;
    }

    const flags = token.slice(1);
    if (flags.includes("o")) {
      if (!flags.endsWith("o")) {
        return false;
      }
      const optionName = tokens[index + 1];
      if (optionName === undefined || !OPTION_NAME_RE.test(optionName)) {
        return false;
      }
      index += 2;
      continue;
    }

    if (flags.includes("c")) {
      if (!flags.endsWith("c")) {
        return false;
      }
      hasDashC = true;
    }

    index += 1;
  }

  return hasDashC;
}

function iterInlineRuns(runValue: unknown): string[] {
  if (typeof runValue === "string") {
    return [runValue];
  }
  if (Array.isArray(runValue)) {
    const runs: string[] = [];
    for (const item of runValue) {
      if (typeof item === "string") {
        runs.push(item);
      } else if (Array.isArray(item)) {
        runs.push(...iterInlineRuns(item));
      } else if (isRecord(item) && typeof item["run"] === "string") {
        runs.push(item["run"]);
      }
    }
    return runs;
  }
  return [];
}

function checkToolsTable(
  tools: TomlObject,
  rel: string,
  isOverlay: boolean,
  scopeLabel: string,
  errors: string[],
): void {
  if (isOverlay) {
    errors.push(`${rel}: ${scopeLabel} must be declared in mise.toml, not in overlay files`);
  }
  for (const [toolName, spec] of Object.entries(tools)) {
    if (hasLatestVersion(spec)) {
      errors.push(
        `${rel}: tool '${toolName}' in ${scopeLabel} must pin a version instead of 'latest'`,
      );
    }
  }
}

function checkConfig(filePath: string, repoRoot: string): string[] {
  const errors: string[] = [];
  const rel = toPosixRelative(repoRoot, filePath);

  let parsed: unknown;
  try {
    parsed = parseToml(readFileSync(filePath, "utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push(`${rel}: failed to parse TOML: ${message}`);
    return errors;
  }

  if (!isRecord(parsed)) {
    return errors;
  }

  const overlay = isOverlayConfig(filePath);

  const tools = parsed["tools"];
  if (tools !== undefined) {
    if (isRecord(tools)) {
      checkToolsTable(tools, rel, overlay, "[tools]", errors);
    } else if (overlay) {
      errors.push(`${rel}: [tools] must be declared in mise.toml, not in overlay files`);
    }
  }

  const settings = parsed["settings"];
  if (isRecord(settings) && settings["locked"] === true) {
    errors.push(`${rel}: do not set settings.locked = true in project mise config`);
  }

  const envTable = parsed["env"];
  if (isRecord(envTable) && isTruthyEnvFlag(envTable["MISE_LOCKED"])) {
    errors.push(`${rel}: do not enable env.MISE_LOCKED in project mise config`);
  }

  const tasks = parsed["tasks"];
  if (isRecord(tasks)) {
    for (const [taskName, taskDef] of Object.entries(tasks)) {
      if (!isValidTaskName(taskName)) {
        errors.push(`${rel}: task '${taskName}' must use a non-empty ':' namespace`);
      }

      if (isRecord(taskDef)) {
        const taskTools = taskDef["tools"];
        if (isRecord(taskTools)) {
          checkToolsTable(taskTools, rel, overlay, `[tasks."${taskName}"].tools`, errors);
        }

        const shell = taskDef["shell"];
        if (typeof shell === "string" && !isCrossPlatformShell(shell)) {
          errors.push(
            `${rel}: task '${taskName}' shell '${shell}' must be cross-platform (omit shell or use sh/bash with -c)`,
          );
        }

        for (const script of iterInlineRuns(taskDef["run"])) {
          const stripped = script.replace(TERA_RAW_RE, "");
          if (stripped.includes("${#")) {
            errors.push(
              `${rel}: task '${taskName}' inline run contains '\${#' (use a file task or Tera raw block)`,
            );
          }
        }
      } else {
        for (const script of iterInlineRuns(taskDef)) {
          const stripped = script.replace(TERA_RAW_RE, "");
          if (stripped.includes("${#")) {
            errors.push(
              `${rel}: task '${taskName}' inline run contains '\${#' (use a file task or Tera raw block)`,
            );
          }
        }
      }
    }
  }

  return errors;
}

function resolveProjectRoots(repoRoot: string, configRoots: readonly string[]): string[] {
  const roots: string[] = [repoRoot];

  for (const pattern of configRoots) {
    if (pattern.endsWith("/*")) {
      const baseDir = path.join(repoRoot, pattern.slice(0, -2));
      try {
        for (const entry of readdirSync(baseDir, { withFileTypes: true })) {
          if (entry.isDirectory() && !EXCLUDED_DIRS.has(entry.name)) {
            roots.push(path.join(baseDir, entry.name));
          }
        }
      } catch {
        continue;
      }
    } else {
      const candidate = path.join(repoRoot, pattern);
      try {
        if (statSync(candidate).isDirectory()) {
          roots.push(candidate);
        }
      } catch {
        continue;
      }
    }
  }

  return roots;
}

function checkFileTasks(repoRoot: string, configRoots: readonly string[]): string[] {
  const errors: string[] = [];

  for (const projectRoot of resolveProjectRoots(repoRoot, configRoots)) {
    for (const taskDirName of TASK_DIR_NAMES) {
      const taskDir = path.join(projectRoot, taskDirName);
      let entries;
      try {
        entries = readdirSync(taskDir, { withFileTypes: true });
      } catch {
        continue;
      }

      for (const entry of entries.toSorted((a, b) => a.name.localeCompare(b.name))) {
        if (!entry.isFile() || entry.name.startsWith(".")) {
          continue;
        }
        const fullPath = path.join(taskDir, entry.name);
        const mode = statSync(fullPath).mode;
        if ((mode & 0o111) === 0) {
          continue;
        }
        if (!isValidTaskName(entry.name)) {
          const rel = toPosixRelative(repoRoot, fullPath);
          errors.push(
            `${rel}: file task must use a ':' namespace (place it under <task-dir>/<namespace>/<task>)`,
          );
        }
      }
    }
  }

  return errors;
}

function expandPlatformEnv(platform: string): string {
  const osName = platform.split("-")[0];
  if (osName === "linux" || osName === "macos") {
    return `unix,${osName},${platform}`;
  }
  if (osName === "windows") {
    return `windows,${platform}`;
  }
  return platform;
}

function formatSubprocessOutput(stdout: string, stderr: string): string {
  return [stdout.trim(), stderr.trim()].filter(Boolean).join("\n");
}

function runMiseValidations(repoRoot: string, platforms: readonly string[]): string[] {
  const errors: string[] = [];
  const miseBin = process.env["MISE_BIN"] || "mise";

  const baseEnv: NodeJS.ProcessEnv = { ...process.env, MISE_AUTO_ENV: "0" };
  delete baseEnv["MISE_ENV"];

  const lockProc = spawnSync(miseBin, ["lock", "--check", "--platform", platforms.join(",")], {
    cwd: repoRoot,
    env: baseEnv,
    encoding: "utf8",
  });
  if (lockProc.status !== 0) {
    const details = formatSubprocessOutput(lockProc.stdout ?? "", lockProc.stderr ?? "");
    errors.push(`mise lock --check failed:\n${details}`);
  }

  for (const platform of platforms) {
    // Expand to the full auto_env stack so unix and OS overlays also validate under MISE_AUTO_ENV=0.
    const envStack = expandPlatformEnv(platform);
    const proc = spawnSync(miseBin, ["tasks", "validate"], {
      cwd: repoRoot,
      env: { ...baseEnv, MISE_ENV: envStack },
      encoding: "utf8",
    });
    if (proc.status !== 0) {
      const details = formatSubprocessOutput(proc.stdout ?? "", proc.stderr ?? "");
      errors.push(`MISE_AUTO_ENV=0 MISE_ENV=${envStack} mise tasks validate failed:\n${details}`);
    }
  }

  return errors;
}

function main(): number {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, "..");
  const errors: string[] = [];

  for (const configPath of iterMiseConfigs(repoRoot)) {
    errors.push(...checkConfig(configPath, repoRoot));
  }

  let rootData: TomlObject | undefined;
  try {
    const parsed = parseToml(readFileSync(path.join(repoRoot, "mise.toml"), "utf8"));
    if (isRecord(parsed)) {
      rootData = parsed;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push(`mise.toml: failed to parse root config: ${message}`);
  }

  const monorepo = rootData?.["monorepo"];
  const rawConfigRoots = isRecord(monorepo) ? monorepo["config_roots"] : [];
  const configRoots = Array.isArray(rawConfigRoots)
    ? rawConfigRoots.filter((item): item is string => typeof item === "string")
    : [];

  errors.push(...checkFileTasks(repoRoot, configRoots));

  const settings = rootData?.["settings"];
  const rawPlatforms = isRecord(settings) ? settings["lockfile_platforms"] : undefined;
  const platforms = Array.isArray(rawPlatforms)
    ? rawPlatforms.filter((item): item is string => typeof item === "string")
    : [];

  if (platforms.length === 0) {
    errors.push("mise.toml: settings.lockfile_platforms must be non-empty");
  } else {
    errors.push(...runMiseValidations(repoRoot, platforms));
  }

  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`ERROR: ${err}`);
    }
    return 1;
  }

  console.log("Mise config, lockfile, and policy checks passed.");
  return 0;
}

process.exitCode = main();
