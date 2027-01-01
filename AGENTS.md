# AGENTS.md

Notes for coding agents working in this repository. The longer versions are
[CONTRIBUTING.md](CONTRIBUTING.md), [docs/development.md](docs/development.md)
and [plugins/README.md](plugins/README.md); when they disagree with this file,
they win.

## What this is

ScanRuler is a browser app (React 19, Vite 6, TypeScript, Three.js) for
measuring 3D scans against CAD. It deploys as static assets on Cloudflare
(`wrangler.jsonc`, output in `dist/`). Heavy work runs in module Web Workers,
some of it in WebAssembly (`manifold-3d`, `occt-wasm`). `mcp/` is a separate
Node package: the MCP server that lets an agent drive a running app.

## Setup

Node 22 or newer.

```bash
npm ci
npm --prefix mcp ci
```

## Verify before you hand work back

These are what CI runs (`.github/workflows/ci.yml`), in order:

```bash
node scripts/check-plugin-boundary.mjs   # nothing outside plugins/ imports from it
node scripts/check-units.mjs             # on-screen lengths go through the display units
node scripts/check-i18n.mjs              # no English written into a file that has been translated
npm test                                 # vitest, unit + acceptance
npm --prefix mcp test                    # the MCP server's own tests
npm run build                            # tsc --noEmit, then vite build
npm run e2e:ci                           # headless-Chrome checks; needs Chrome and a build
```

Acceptance tests that need the large real scans (`ballbar.stl`, the
`side bracket left.stl` / `block-marius.stl` pair and others) are not in the
repo and report as skipped without them. That is expected; do not treat the
skips as failures, and do not loosen a tolerance to make a test pass.

`npm run dev` plus `node scripts/e2e-<name>.mjs` runs a single browser check
against the dev server; see docs/development.md for which ones need no scan.

## Rules the checks enforce

- **Plugin boundary.** Workspaces such as Reverse engineer and Mesh Tools live
  in `plugins/<id>/` and talk to the app only through its extension points
  (`src/plugins/api.ts`, see plugins/README.md). Nothing outside `plugins/`
  (`src/`, `tests/`, `scripts/`) may import from it, not even dynamically;
  only the registries (`src/plugins/registry.ts`, `src/core/workerPlugins.ts`)
  name it, by glob. When the app needs to call into a plugin, add an
  extension point instead of naming the plugin. A build must stand with any
  plugin or none.
- **Display units.** Lengths shown to the user go through `src/core/units.ts`
  (millimetres or inches). Do not write `mm` in UI text. A deliberate `mm`
  (an id, a stored field name) carries a `units-ok` comment saying why.
  The agent command API always answers in millimetres.
- **Words on screen.** Text the user reads is an entry in `src/locales/en/`
  and in every other language there, added in the same change: `t()` from
  `useT()` in a component, `msg()` anywhere else (`src/i18n/`, see
  docs/translating.md). Never build a sentence from translated pieces. What
  an agent reads stays English (`english()`), and so do reports copied out
  or written to a file. A plugin keeps its words in
  `plugins/<id>/locales/` (`msg` from its `words.ts`, `useT` from its
  `useT.ts`). The Reverse engineer is not moved over yet; the check lists
  the app's files it holds to this and reads every other plugin whole.
- **Dependency licenses.** Only permissive licenses (list in CONTRIBUTING.md
  section 2 and `.github/workflows/license-check.yml`). Never GPL, LGPL, or
  AGPL code we do not own; do not transcribe algorithms from such projects.
  The two exceptions (our own `meshstep`, and Open CASCADE loaded as a
  separate WebAssembly file) are explained there; they are not precedents.
  Ask before adding any dependency.

## Style

- New source files start with the SPDX line the files beside them carry:
  `// SPDX-License-Identifier: AGPL-3.0-only` (`#` in YAML, `<!-- -->` in
  Markdown and HTML).
- Numerical code belongs in `src/core/` or a plugin's `core/` and must run
  without a browser: no DOM and no Three.js scene objects in fitting or
  deviation maths.
- Comments explain why a non-obvious approach was chosen, not what a line does.
  Match the surrounding code.
- User-visible changes, Reverse engineer and Mesh Tools included, get an
  entry under `## Unreleased` in `CHANGELOG.md`, in the style of the ones
  there; the release notes are made from it. Thank people by plain name, no
  `@`.
- The version lives only in `package.json`. When it changes, regenerate the
  MCP command list:
  `UPDATE_MCP_COMMANDS=1 npx vitest run tests/mcpCommands.test.ts`.
