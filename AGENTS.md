# Saros Agent Instructions

## Rule Overrides

- If the user's instructions conflict with any rule in any in-scope `AGENTS.md`, ask for explicit confirmation before overriding it. Only then proceed.

## Backward Compatibility

- Preserve legacy protocols, persisted formats, or migration paths only when the user explicitly asks. If a change affects access to existing data, explain the impact in the handoff.

## Commit Messages

- Always use Conventional Commits format (e.g., `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`) for commit messages.

## Mise

- Declare all `[tools]` in `mise.toml` (root or project-level), not in platform overlay files (`mise.linux-x64.toml`, `mise.linux-arm64.toml`, `mise.macos-arm64.toml`); use `os = ["linux"]`, `os = ["linux/x64"]`, `os = ["linux/arm64"]`, or `os = ["macos/arm64"]` for platform-specific tools.
- Pin tool versions to a major, minor, or exact version rather than `"latest"`, and run `mise lock` after adding or changing tools.
- Name tasks with `:` namespaces (for example, `toml:check`).
- Keep task `shell` values cross-platform (omit `shell` for default `sh`, or use `bash -c`) so tasks validate on both macOS and Linux.
- Avoid `${#...}` in inline task `run` scripts because Mise parses `{#` as a Tera comment (use a file task or `{% raw %}...{% endraw %}` if needed).

## Code Style

- For comments and documentation prose, do not split a line mid-sentence and do not hard-wrap lines to a fixed column width.
- Code comments:
  - Keep comments concise (usually 1-2 lines), and add them only where the code is not self-explanatory.
  - Write code first, then add comments only where needed. Writing comments first leads to redundant comments.
  - Use ASD-STE100 Simplified Technical English with clear, simple wording.
  - Do not add comments to code copied from elsewhere if its context is already clear.
  - Do not reference the user's task or conversation; comments must make sense to any future reader.
  - Note: Re-check these comment rules regularly, as they are often forgotten after context compactions.

### Examples

```cpp
// GOOD (code is self-explanatory, no comment needed)

n_ctx = read_metadata("context_length", 1024);


// BAD (too verbose, restates what the code already says)

// Populate the n_ctx from metadata key name "context_length", default to 1024 if the key doesn't exist
n_ctx = read_metadata("context_length", 1024);
```

```cpp
// GOOD (explains a non-obvious invariant)

accept();
bool has_client = listen(idle_interval);
if (!has_client) {
  task_queue->on_idle(); // This call also signals child disconnection.
}


// BAD (too verbose, restates what the code already says)

// Instead of blocking indefinitely on accept(), the server polls the listening socket with idle_interval as a timeout. If no new client connects within that interval, it fires task_queue->on_idle() and loops back
```

```cpp
// GOOD (generic, useful to any future reader)

// Reset n_tokens here because the code releases the slot below.
n_tokens = 0;
// ... (a lot of code)
release();


// BAD (addresses the user's task, meaningless out of context)

// Reset n_tokens to 0 before releasing the slot. This fixes the problem you mentioned where "phantom" content gets preserved across multiple requests.
n_tokens = 0;
```

```cpp
// GOOD (code is copied from another place; context is already clear, no comment added)

ggml_tensor * inp_pos = build_inp_pos();

// BAD (code copied from elsewhere - do not add comments that weren't there originally)

// inp_pos - contains the positions
ggml_tensor * inp_pos = build_inp_pos();
```

```cpp
// GOOD (comment is kept concise and useful)

// Run one decode step of code_predictor at step_idx g:
// - Read the code from out_code_cache[g] and embed it with codebook table g-1.
// - Write the new KV entry to cache row g+1 and sample with lm_head[g].
// - Write the result to out_code_cache[g+1].


// BAD (comment is long and is forced to fit into a fixed column size, it is very annoying to read as a reviewer)

// one autoregressive decode step of the 5-layer code_predictor. See the
// comment in models.h for the cache/tensor conventions this relies on.
//
// index mapping (derived from the reference pipeline-tts.cpp driver):
// at step_idx g, the input code is out_code_cache[g] (embedded via this
// step's private codebook table, index g-1), the new cache row / RoPE
// position is g+1, and the output codebook is lm_head[g] (writing the
// sampled result into out_code_cache[g+1]).
```
