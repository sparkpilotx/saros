# Oxlint Custom Rules Reference

Knowledge reference for writing and loading custom lint rules in this repository.

## Verified Versions

- `oxlint`: `1.99.0` (`node_modules/oxlint/configuration_schema.json`, verified `2026-12-24`)
- `oxlint-tsgolint`: `7.1.2000`
- `oxfmt`: `0.84.0`
- `node`: `26.15.1`

## Support Status

- **Oxlint (`1.99.0`)** supports custom rules and existing ESLint plugins via `jsPlugins`.
- **Stability (`oxlint@1.99.0`):** `jsPlugins` is marked **alpha** in `oxlint`'s configuration schema and is not covered by semver. Re-test custom plugins when upgrading `oxlint`.
- **TypeScript plugin files (`oxlint@1.99.0`):** Local `.ts` plugin files are natively supported on Node.js `>= 22.18.0` (via built-in type stripping), Deno, and Bun. This repository runs `node@26.15.1`, so local `.ts` plugins work without a build step.
- **Oxfmt (`0.84.0`):** Formatter only; it does not support custom lint rules.

## Configuration

Register local or package plugins in `.oxlintrc.json` using `jsPlugins` and enable rules under `rules`:

```json
{
  "jsPlugins": ["./tooling/oxlint/custom-plugin.ts"],
  "rules": {
    "saros/rule-name": "error"
  }
}
```

To use a JS plugin alongside a built-in Rust plugin with the same name (`oxlint@1.99.0`), assign an alias object:

```json
{
  "plugins": ["import"],
  "jsPlugins": [{ "name": "import-js", "specifier": "eslint-plugin-import" }]
}
```

`oxlint.config.ts` with `defineConfig` is also supported as an alternative to `.oxlintrc.json`.

## Plugin Authoring APIs (`oxlint@1.99.0`)

### Standard ESLint-Compatible API

```ts
const rule = {
  create(context) {
    return {
      ImportDeclaration(node) {
        // Inspect AST nodes and report violations with context.report(...)
      },
    };
  },
};

export default {
  meta: { name: "saros" },
  rules: { "rule-name": rule },
};
```

### Optimized Oxlint API (`@oxlint/plugins`)

`eslintCompatPlugin` from `@oxlint/plugins` supports `createOnce(context)` with `before()` and `after()` per-file lifecycle hooks to reuse visitors across files while staying compatible with ESLint.

## Supported Capabilities (`oxlint@1.99.0`)

- AST traversal (`node.parent`, `context.sourceCode.getAncestors`)
- `SourceCode` and token APIs (`context.sourceCode.getText(node)`)
- Scope analysis and control flow analysis
- Rule options, auto-fixes, and suggestions
- Inline disable directives (`// oxlint-disable`) and IDE / Language Server diagnostics

## Known Limitations (`oxlint@1.99.0` / `oxlint-tsgolint@7.1.2000`)

- **No type-aware `jsPlugins`:** `sourceCode.parserServices` is always an empty object (`{}`) inside `jsPlugins`. Custom JS/TS rules that depend on TypeScript's `Program`, `TypeChecker`, or `esTreeNodeToTSNodeMap` do not work and will silently no-op.
- **Built-in type-aware scope:** `options.typeAware: true` (backed by `oxlint-tsgolint@7.1.2000`) applies only to Oxlint's built-in type-aware rules, not to `jsPlugins`.

## Recommended Use in Saros

- Use `oxlint` `jsPlugins` for Layer 3 structural and AST-level checks (for example, module import boundary enforcement, forbidden syntax/call patterns, or export conventions).
- Use the TypeScript compiler or dedicated scripts for custom checks that require cross-file type information.
