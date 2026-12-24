# TypeScript Configuration Agent Instructions

`@saros/tsconfig` exports shared compiler profiles for the repository and projects under `projects/`.

- Keep shared strictness in `base.json`. Extend it for runtime-specific libraries, ambient types, module resolution, and JSX (for example, `node.json` for Node 26 native TypeScript).
- Export new profiles in `package.json` only when a consumer uses them. Keep source paths, generated files, and project references in the consuming project's `tsconfig.json`.
- `base.json` sets `noEmit: true` for typecheck-only and native-execution setups. If a publishable library or project needs `tsc` to emit `.js` or `.d.ts` files, override `noEmit: false` (or `emitDeclarationOnly: true`) in that project's `tsconfig.json`. If an emitting Node project keeps `.ts` relative import specifiers, use `rewriteRelativeImportExtensions: true` instead of `allowImportingTsExtensions: true`.
- Keep `node.json` `lib` entries aligned with APIs verified in the repository's Node 26 runtime (do not switch to full `ES2026` until missing APIs such as `Math.sumPrecise` in `ES2026.Math` are supported).
