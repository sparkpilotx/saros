# ADR 0002: Defer a Commit Agent Skill and Rely on Deterministic Gates

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

The repository enforces Conventional Commits via [AGENTS.md](../../AGENTS.md) and runs unified repository validation via `mise run repo:check`. We evaluated whether to create a dedicated agent Skill to standardize commit creation.

At the current stage of the repository, the commit workflow is simple (run `mise run repo:check`, inspect `git status`, and commit with a Conventional Commit message), and multi-project build/test routing or multi-commit splitting is not yet needed.

## Decision

- Do not create a dedicated commit Skill at this stage.
- Keep commit conventions in [AGENTS.md](../../AGENTS.md) and enforce deterministic pre-commit and merge requirements through Layer 3 and Layer 4 mechanisms (`mise run repo:check`, future Git hooks, and redesigned CI gates) rather than agent prompt instructions.
- Follow [ADR 0001](0001-docs-vs-skills-for-agent-knowledge.md) by reserving Skills for high-frequency, multi-step workflows that require semantic orchestration beyond deterministic checks.

## Consequences

### Positive

- Avoids redundant Skill metadata overhead for a simple, standard workflow.
- Keeps enforcement in deterministic tooling (Layers 3–4) rather than relying on prompt compliance (Layer 5).

### Trade-Offs

- Commit hygiene steps that require semantic judgment (such as splitting mixed working-tree changes into atomic commits or confirming staged files before committing) remain ad hoc until a Skill is introduced.

## Revisit Conditions

Create a dedicated commit Skill once the monorepo grows to require two or more of the following regularly:

- Splitting mixed changes into multiple atomic commits with per-commit validation.
- Routing targeted checks by affected project/language (`projects/*` across TypeScript, Python, and C++).
- Enforcing interactive staging reviews, strict scope/trailer templates, or sensitive-file guardrails beyond Git hooks.
