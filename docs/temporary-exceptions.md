# Temporary Exceptions

This document records approved temporary deviations from [AGENTS.md](../AGENTS.md) so reviewers and agents do not re-flag or re-implement deferred work prematurely.

## Deferred GitHub Workflows

- **Scope:** Repository-wide checks outside the commit lint workflow.
- **Deviation:** `mise run repo:check` is not yet enforced in GitHub Actions.
- **Rationale:** The repository-wide GitHub Actions workflow architecture is pending a redesign.
- **Removal condition:** Remove this exception once the redesigned repository checks are active.

## Deferred Repository Scripts

- **Scope:** Repository automation outside commit lint.
- **Deviation:** Custom Mise policy checks and other deferred repository scripts are not yet implemented.
- **Rationale:** The repository-wide automation architecture is pending a redesign.
- **Removal condition:** Remove this exception once the redesigned repository scripts are active.
