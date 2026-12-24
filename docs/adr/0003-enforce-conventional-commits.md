# ADR 0003: Enforce Conventional Commits

- **Status:** Accepted

## Decision

- Use the full `@commitlint/config-conventional` preset with warnings treated as failures and built-in message ignores disabled.
- Exclude only the original SHA-256 root commit `0703c3e6bb22572fc8d4682c8ddf7bd87454791a35b9b5a013224e807b92f739`. This commit predates enforcement. Keep the boundary fixed.
- Use the optional `commit-msg` hook for local feedback and audit all commits reachable from the selected head after the root. Reject shallow history, unrelated heads, and empty messages.
- Require pull requests to `main`, an up-to-date head, and the `Commit Lint` status from the dedicated GitHub App. Allow only rebase merges. Keep branch deletion, force pushes, and bypasses disabled.
- Enable the required status only after the workflow on `main` has published a successful result and a pull request has received that result on its current head.

## CI trust

- The `pull_request_target` workflow checks out only the base commit and runs that version of the checker against the fetched pull request commit objects.
- The repository Actions event policy allows `pull_request_target` for `.github/workflows/commit-lint.yml` alongside its other triggers.
- A `pull_request` run tests the proposed checker with read-only permissions. Only the base workflow and the `main` push workflow publish the trusted status.
- Install the GitHub App only on Saros, with read access to repository metadata and write access to commit statuses. Store `COMMIT_LINT_APP_CLIENT_ID` and `COMMIT_LINT_APP_PRIVATE_KEY` in the `commit-lint` Actions environment. Set the deployment branch policy to allow only the branch `main` before adding the key. The publishing job runs on a fresh runner with only the status publisher and its credentials.

## Consequences

- GitHub recreates commits during rebase merges. Their original signatures do not carry over to the new commits.
- A push to `main` audits the resulting history after the merge.
- A rule change must pass against the retained history before merge. Keep the historical root exception fixed when updating the preset.
