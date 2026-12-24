# Exploratory Research: Potential `gemini-api` Use Cases in Saros

- **Status:** Exploratory (Not Implemented)
- **Date:** 2026-12-24
- **Analyzed Commit:** `1657a9e538ffd4ced51ff67252f09f4add060c15646acef2513bbb72b9388a13` (`1657a9e`)
- **Tool Version:** `gemini-api` `0.8.0` (built `2026-12-17T22:43:12Z`, default API version `v1beta`)

## Scope and Non-Normative Notice

This document records a point-in-time evaluation of how the `gemini-api` CLI could support development workflows in Saros. At the analyzed commit, `gemini-api` is not declared in [mise.toml](../../mise.toml), and none of the workflows below are implemented. Treat this document as exploratory input for future design decisions, not as repository policy or a committed roadmap.

## Architectural Alignment

Any future use of `gemini-api` in Saros must preserve the five-layer enforcement hierarchy in [AGENTS.md](../../AGENTS.md):

- **Layers 1–4 remain strictly deterministic:** Compiler checks, module boundaries, Oxlint/Oxfmt, Tombi, Mise lockfile validation, C/C++ tooling, and required CI merge gates must stay deterministic.
- **`gemini-api` belongs in Layer 5 and advisory automation:** Use it only for semantic judgment, isolated review, empirical pre-research, and non-blocking diagnostics that static tools cannot verify.
- **Promote repeated findings upward:** When an advisory `gemini-api` check surfaces the same defect pattern more than once, convert that check into a deterministic Layer 1–3 rule (for example, an Oxlint `jsPlugin` as described in [docs/oxlint-custom-rules.md](../oxlint-custom-rules.md)) instead of relying on an LLM indefinitely.

## Candidate Use Cases by Repository Stage

### Stage 1: Immediate Ad Hoc Workflows (Current Foundational Stage)

These workflows require no repository integration and can be evaluated manually from a local workstation.

- **Cold adversarial review (Layer 5):** Run stateless, zero-history reviews of `git diff` via `gemini-api generate` with `"store": false` and frontier reasoning models (`gemini-4-carbon` or `gemini-4-neon`). Attach [AGENTS.md](../../AGENTS.md), [docs/temporary-exceptions.md](../temporary-exceptions.md), and relevant `docs/adr/*.md` files with `-i` so the reviewer respects standing rulings and outputs severity-ranked findings without confirmation bias from the authoring session.
- **Empirical pre-research for ADRs and versioned docs:** Use background Deep Research (`deep-research-preview-04-2026` or `deep-research-max-preview-04-2026`) and grounded search/URL tools before writing ADRs or redesigning infrastructure (such as `.github/workflows/` and `scripts/`). This collects primary sources, changelogs, and benchmarks to satisfy Layer 5's empirical evidence requirement.
- **Low-cost semantic pre-flight triage (`gemini-api decide`):** Evaluate diffs against a rubric of non-deterministic checks using `gemini-decision-2` (single forward pass, zero output tokens, calibrated probability scores for `noul`, `choice`, and `score` questions). High-fit checks include:
  - Code comment compliance (redundant restatements, references to conversation context, or overly verbose prose).
  - Potential data-access or format-compatibility impact requiring handoff notes.
  - Cross-boundary blast radius, ADR-worthiness, or mixed unrelated changes in one diff.
  - Best used as a two-stage filter: deterministic checks first, `decide` triage second, and deep review only when violation probabilities exceed a calibrated threshold.

### Stage 2: CI and `scripts/` Redesign

Re-evaluate these candidates when removing the deferred workflow and script exceptions in [docs/temporary-exceptions.md](../temporary-exceptions.md).

- **Advisory docs-to-code drift checks:** When tooling or configuration files change (`mise.toml`, `.oxlintrc.json`, `tooling/tsconfig/*.json`), run `decide` or schema-constrained `generate` to flag stale statements in [README.md](../../README.md), [AGENTS.md](../../AGENTS.md), and `docs/*.md`.
- **Polyglot CI failure summarization:** Pipe verbose Node/TypeScript, Python, or C++/CMake build and lint logs into `gemini-api generate --stdin` with a strict JSON Schema `response_format` (using a fast model such as `gemini-helium` or `gemini-3.5-flash-lite`) to extract deduplicated root causes and exact file/line targets.
- **Defect-promotion mining (Layer 5 to Layers 1–3):** Periodically analyze past `fix:` commits and review notes to cluster recurring defects and propose concrete Oxlint rules, compiler settings, or `scripts/` checks.
- **Assumption and exception freshness audits:** Periodically check whether removal or revisit conditions in [docs/temporary-exceptions.md](../temporary-exceptions.md), `docs/adr/*.md`, [tooling/tsconfig/AGENTS.md](../../tooling/tsconfig/AGENTS.md), and [docs/oxlint-custom-rules.md](../oxlint-custom-rules.md) have been satisfied by upstream runtime or tool releases.

### Stage 3: Multi-Project Growth (`projects/*`)

These scenarios become relevant once real tools, libraries, and experiments live under `projects/`.

- **Isolated Linux sandbox experiments:** Use managed agents (`antigravity-preview-09-2026`) with remote `environments` to run Linux micro-benchmarks, dependency upgrade trials, or cross-platform checks without polluting local workstations, downloading result artifacts back into the repo as needed.
- **Multimodal technical digestion:** Use `gemini-api analyze` and `gemini-api transcribe` (`gemini-transcribe-1`, with custom technical vocabulary) to turn external PDFs, conference talks, profiling screenshots, or architecture voice notes into structured Markdown references or ADR drafts.
- **Visual assets and synthetic media test fixtures:** Use `gemini-api image` (`gemini-nano-banana-3`, including transparent PNGs and editable layered SVGs via `--task svg_layering`) for project documentation graphics, or generate reproducible audio/image/video fixtures (`image`, `tts`, `video`, `music`) for media-processing projects.

## Boundaries, Guardrails, and Anti-Patterns

- **Never replace deterministic gates:** Keep `gemini-api` outputs advisory in CI rather than hard merge blockers, to avoid probabilistic flakiness.
- **Avoid premature packaging ([ADR 0001](../adr/0001-docs-vs-skills-for-agent-knowledge.md), [ADR 0002](../adr/0002-defer-commit-skill-prefer-deterministic-gates.md)):** Do not add `gemini-api` to [mise.toml](../../mise.toml), build wrapper scripts, or create a repository Skill until manual usage proves recurring value.
- **Pin tool versions if adopted:** If `gemini-api` is later added to [mise.toml](../../mise.toml), pin an exact version rather than `"latest"` and update `mise.lock` via `mise lock`.
- **Separate CLI and SDK responsibilities:** Use the `gemini-api` CLI for shell work, scripts, and CI pipelines. If future applications inside `projects/*` call Gemini APIs directly, use the official SDKs (`@google/genai` or `google-genai`) and isolate them behind a dedicated owning module per Layer 2.
- **Protect private code and logs (`store: false`):** `gemini-api generate` stores interactions server-side by default (`store: true`). Pass `"store": false` in `--body` whenever sending private diffs or internal logs (`analyze` and `decide` are unstored by default).
- **Isolate experimental surfaces:** As of `gemini-api` `0.8.0`, `agent create`, `environments`, `triggers`, and `credentials` are marked experimental on `v1beta`. Treat them as optional productivity aids rather than critical-path CI dependencies.

## Revisit and Archival Conditions

Revisit this document when any of the following occurs:

- The `.github/workflows/` and `scripts/` redesign begins (resolving [docs/temporary-exceptions.md](../temporary-exceptions.md)).
- Ad hoc trials of cold adversarial review, Deep Research, or `decide` semantic triage accumulate empirical evidence supporting standardization.
- A major `gemini-api` release (`>= 1.0`) or API revision materially changes the capabilities or stability boundaries noted for `0.8.0`.

At revisit time, either promote concrete adoption or deferral decisions into an ADR and remove stale exploratory sections, or delete this document if no workflow demonstrates recurring value.
