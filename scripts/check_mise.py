from pathlib import Path
import os
import re
import subprocess
import sys
import tomllib

_EXCLUDED_DIRS: frozenset[str] = frozenset({
    ".git",
    ".next",
    ".venv",
    "build",
    "dist",
    "node_modules",
    "out",
})
_CROSS_PLATFORM_SHELL_RE: re.Pattern[str] = re.compile(
    r"^(sh|bash)(?: -[A-Za-z]+)*(?: -c)?$"
)
_TERA_RAW_RE: re.Pattern[str] = re.compile(
    r"\{%-?\s*raw\s*-?%\}.*?\{%-?\s*endraw\s*-?%\}",
    re.DOTALL,
)


def _iter_mise_configs(repo_root: Path) -> list[Path]:
    configs: list[Path] = []
    for path in sorted(repo_root.rglob("*.toml")):
        rel_parts = path.relative_to(repo_root).parts
        if any(part in _EXCLUDED_DIRS for part in rel_parts):
            continue
        name = path.name
        if name.endswith(".local.toml"):
            continue
        parent_name = path.parent.name
        is_mise_file = (
            name in {"mise.toml", ".mise.toml"}
            or (name.startswith(("mise.", ".mise.")) and name.endswith(".toml"))
            or (
                parent_name == ".mise"
                and (name == "config.toml" or name.startswith("config."))
            )
        )
        if is_mise_file:
            configs.append(path)
    return configs


def _is_overlay_config(path: Path) -> bool:
    name = path.name
    if name in {"mise.toml", ".mise.toml"}:
        return False
    if path.parent.name == ".mise" and name == "config.toml":
        return False
    return True


def _has_latest_version(spec: object) -> bool:
    if isinstance(spec, str):
        return spec.strip() == "latest"
    if isinstance(spec, dict):
        version = spec.get("version")
        return isinstance(version, str) and version.strip() == "latest"
    if isinstance(spec, list):
        return any(_has_latest_version(item) for item in spec)
    return False


def _iter_inline_runs(run_value: object) -> list[str]:
    if isinstance(run_value, str):
        return [run_value]
    if isinstance(run_value, list):
        runs: list[str] = []
        for item in run_value:
            if isinstance(item, str):
                runs.append(item)
            elif isinstance(item, dict) and isinstance(item.get("run"), str):
                runs.append(item["run"])
        return runs
    return []


def _check_config(path: Path, repo_root: Path) -> list[str]:
    errors: list[str] = []
    rel = path.relative_to(repo_root).as_posix()
    data = tomllib.loads(path.read_text(encoding="utf-8"))

    tools = data.get("tools")
    if _is_overlay_config(path) and tools is not None:
        errors.append(
            f"{rel}: [tools] must be declared in mise.toml, not in overlay files"
        )

    if isinstance(tools, dict):
        for tool_name, spec in tools.items():
            if _has_latest_version(spec):
                errors.append(
                    f"{rel}: tool '{tool_name}' must pin a version instead of 'latest'"
                )

    settings = data.get("settings")
    if isinstance(settings, dict) and settings.get("locked") is True:
        errors.append(
            f"{rel}: do not set settings.locked = true in project mise config"
        )

    tasks = data.get("tasks")
    if isinstance(tasks, dict):
        for task_name, task_def in tasks.items():
            if ":" not in task_name:
                errors.append(
                    f"{rel}: task '{task_name}' must use a ':' namespace"
                )
            if not isinstance(task_def, dict):
                continue

            shell = task_def.get("shell")
            if isinstance(shell, str) and not _CROSS_PLATFORM_SHELL_RE.match(
                shell.strip()
            ):
                errors.append(
                    f"{rel}: task '{task_name}' shell '{shell}' must be cross-platform (default sh or bash -c)"
                )

            for script in _iter_inline_runs(task_def.get("run")):
                stripped = _TERA_RAW_RE.sub("", script)
                if "${#" in stripped:
                    errors.append(
                        f"{rel}: task '{task_name}' inline run contains '${{#' (use a file task or Tera raw block)"
                    )

    return errors


def _check_file_tasks(repo_root: Path) -> list[str]:
    errors: list[str] = []
    for task_dir_name in ("mise-tasks", ".mise/tasks"):
        task_dir = repo_root / task_dir_name
        if not task_dir.is_dir():
            continue
        for entry in sorted(task_dir.iterdir()):
            if entry.is_file() and ":" not in entry.name:
                rel = entry.relative_to(repo_root).as_posix()
                errors.append(f"{rel}: file task must use a ':' namespace")
    return errors


def _run_mise_validations(repo_root: Path) -> list[str]:
    errors: list[str] = []
    mise_bin = os.environ.get("MISE_BIN") or "mise"

    lock_proc = subprocess.run(
        [mise_bin, "lock", "--check"],
        cwd=repo_root,
        text=True,
        capture_output=True,
        check=False,
    )
    if lock_proc.returncode != 0:
        details = (lock_proc.stderr or lock_proc.stdout).strip()
        errors.append(f"mise lock --check failed:\n{details}")

    root_data = tomllib.loads((repo_root / "mise.toml").read_text(encoding="utf-8"))
    platforms = root_data.get("settings", {}).get("lockfile_platforms", [])
    if not isinstance(platforms, list) or not platforms:
        errors.append("mise.toml: settings.lockfile_platforms must be a non-empty list")
        return errors

    for platform in platforms:
        env = os.environ.copy()
        # Disable auto_env so MISE_ENV validates the requested target platform on any host OS.
        env["MISE_AUTO_ENV"] = "0"
        env["MISE_ENV"] = str(platform)
        proc = subprocess.run(
            [mise_bin, "tasks", "validate"],
            cwd=repo_root,
            env=env,
            text=True,
            capture_output=True,
            check=False,
        )
        if proc.returncode != 0:
            details = (proc.stderr or proc.stdout).strip()
            errors.append(
                f"MISE_AUTO_ENV=0 MISE_ENV={platform} mise tasks validate failed:\n{details}"
            )

    return errors


def main() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    errors: list[str] = []

    for config_path in _iter_mise_configs(repo_root):
        errors.extend(_check_config(config_path, repo_root))

    errors.extend(_check_file_tasks(repo_root))
    errors.extend(_run_mise_validations(repo_root))

    if errors:
        for err in errors:
            print(f"ERROR: {err}", file=sys.stderr)
        return 1

    print("Mise config, lockfile, and policy checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
