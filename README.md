# Saros

Personal monorepo for long-term tools, libraries, and experiments.

## Why "Saros"?

In astronomy, a **Saros** is an eclipse cycle of approximately 18 years, 11 days, and 8 hours (223 synodic months), after which the Sun, Earth, and Moon return to nearly the same relative geometry.

This repository is named after that cycle to reflect its core intent: long-horizon engineering, deliberate iteration, and compounding software assets across multi-year horizons rather than short-lived prototypes.

## Prerequisites

- **Supported platforms:** macOS (`macos-arm64`) and Linux (`linux-x64`, `linux-arm64`).
- **Git**
- **[Mise](https://mise.jdx.dev/) `>= 2026.12.14`** (activated in your shell with `mise activate`, or invoked directly via `mise run` / `mise exec`).

Mise manages all repository runtimes and CLI tools defined in [mise.toml](mise.toml), [package.json](package.json), and [mise.lock](mise.lock). You do not need to install them separately.

## Bootstrap

1. Clone the repository:

   ```sh
   git clone https://github.com/sparkpilotx/saros.git
   cd saros
   ```

2. Trust the Mise configs and install the locked toolchain:

   ```sh
   mise trust --all
   mise install --locked
   ```

3. Install workspace JavaScript and TypeScript dependencies:

   ```sh
   pnpm install --frozen-lockfile
   ```

4. Verify your environment:

   ```sh
   mise run repo:check
   ```

   This runs the repository validation checks (formatting, linting, typechecking, and Mise config/lockfile checks). Run `mise tasks` to list all available tasks.

### Tombi schema downloads

If Tombi reports `schema host is not trusted` because your local DNS returns a non-public address for a schema host, add the following setting to the Git-ignored `mise.local.toml`. If the file already has an `[env]` table, add the variable to that table.

```toml
[env]
TOMBI_SCHEMA_TRUSTED_HOSTS = "www.schemastore.org,mise.jdx.dev"
```

Run `mise run repo:check` again.

## Commit messages

Use Conventional Commits and run `mise run commit:lint` to check the current history. This task requires a full clone. Run `mise run commit:lint:test` to test enforcement.

To get feedback when committing, check the current hook path first:

```sh
git config --show-origin --get core.hooksPath
```

If you use custom hooks, integrate `.githooks/commit-msg` with them. If you have no custom hooks, enable the repository hooks after bootstrap:

```sh
git config --local core.hooksPath .githooks
```

See [ADR 0003](docs/adr/0003-enforce-conventional-commits.md) for the checks required before merging.
