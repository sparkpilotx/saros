# ADR 0001: Keep Versioned Technical Facts in Docs and Defer Agent Skills Until Workflows Stabilize

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

When evaluating how to retain repository knowledge about Oxlint custom rules (`oxlint@1.99.0` `jsPlugins`, Node 26 native `.ts` plugin support, and `parserServices` limitations), two options were considered:

1. Keep a versioned reference document under `docs/` (such as [docs/oxlint-custom-rules.md](../oxlint-custom-rules.md)).
2. Create a dedicated agent Skill for authoring custom Oxlint rules.

At the time of this decision, the repository has no implemented custom Oxlint rules, no established plugin directory or test harness, and `oxlint` `jsPlugins` remains marked alpha.

## Decision

- Store versioned factual references, capability boundaries, and known limitations as repository documentation under `docs/` (starting with [docs/oxlint-custom-rules.md](../oxlint-custom-rules.md)).
- Defer creating an agent Skill until the repository has repeatable, empirically validated workflows backed by real implementations.
- Separate concerns when a Skill is eventually introduced: `docs/` owns versioned facts and constraints ("what is supported"), while a Skill owns the repeatable operational procedure ("how to implement, test, and verify").

## Consequences

### Positive

- Avoids speculative procedural abstractions before real usage exists (aligned with Layer 5 _Require empirical evidence_ in [AGENTS.md](../../AGENTS.md)).
- Keeps always-loaded Skill metadata small and avoids per-turn context overhead for low-frequency topics.
- Makes version-pinned facts accessible to both human contributors and any coding agent, evolving in Git alongside the codebase.

### Trade-Offs

- Agents will not auto-trigger a Skill for this topic; discoverability relies on `docs/` browsing or concise pointers in relevant `AGENTS.md` files.

## Revisit Conditions

Promote this topic to a dedicated Skill once the repository implements at least one or two custom Oxlint rules and establishes a stable plugin layout, test workflow, and `oxlint` upgrade verification checklist.
