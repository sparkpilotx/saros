# Temporary Exceptions

This document records approved temporary deviations from [AGENTS.md](../AGENTS.md) so reviewers and agents do not re-flag or re-implement deferred work prematurely.

## Deferred GitHub Workflows

- **Scope:** `.github/workflows/` is intentionally absent.
- **Deviation:** Automated CI gates (including `mise install --locked`, commit linting, and repository checks) are not yet enforced in GitHub Actions.
- **Rationale:** The GitHub Actions workflow architecture is pending a full redesign.
- **Removal condition:** Remove this exception once the redesigned GitHub Actions workflows are added and active.

## Deferred Repository Scripts

- **Scope:** `scripts/` contains only `scripts/placeholder.ts` (`export {};`) and no custom check or automation scripts.
- **Deviation:** Custom repository-level scripts (such as custom Mise policy checks) are not yet implemented; `scripts/placeholder.ts` keeps `scripts/` non-empty for root TypeScript typechecking.
- **Rationale:** Repository-level scripts are pending a full redesign.
- **Removal condition:** Remove this exception and `scripts/placeholder.ts` once the redesigned scripts are added under `scripts/`.
