# Saros Agent Instructions

## Commit Messages

- Always use Conventional Commits format (e.g., `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`) for commit messages.

## Backward Compatibility

- Preserve legacy protocols, persisted formats, or migration paths only when the user explicitly asks. If a change affects access to existing data, explain the impact in the handoff.

## Rule Overrides

- If the user's instructions conflict with any rule in any in-scope `AGENTS.md`, ask for explicit confirmation before overriding it. Only then proceed.
