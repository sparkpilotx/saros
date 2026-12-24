# Research Documentation Agent Instructions

`docs/research/` holds exploratory, point-in-time research notes evaluating candidate tools, workflows, or technical options before adoption.

- Treat files in this directory as non-normative exploratory input, not as active repository policy, committed roadmaps, or authorization to implement listed proposals.
- Record provenance metadata at the top of each document: status, date, analyzed repository commit hash (when evaluating repository state), and exact versions of any external tools or specifications verified.
- Keep separation from other documentation under `docs/`: place standing architectural rulings in `docs/adr/`, active deviations in [docs/temporary-exceptions.md](../temporary-exceptions.md), and version-pinned technical references for installed repository tools in top-level `docs/` (see [ADR 0001](../adr/0001-docs-vs-skills-for-agent-knowledge.md)).
- Focus on durable architectural fit, trade-offs, boundaries, and empirical evidence rather than volatile CLI flags, preview pricing, or speculative implementation designs.
- Define explicit revisit and archival conditions in every research document. When a topic is decided, promote concrete rulings into an ADR or verified reference doc and update or delete the exploratory note to prevent stale documentation.
