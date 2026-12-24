# TypeScript Configuration Agent Instructions

`@saros/tsconfig` exports shared compiler profiles for the repository and projects under `projects/`.

- Keep shared strictness in `base.json`. Extend it for runtime-specific libraries, ambient types, module resolution, and JSX (for example, `node.json` for Node 26 native TypeScript).
- Export new profiles in `package.json` only when a consumer uses them. Keep source paths, generated files, and project references in the consuming project's `tsconfig.json`.
