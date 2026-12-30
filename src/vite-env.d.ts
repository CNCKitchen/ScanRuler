// SPDX-License-Identifier: AGPL-3.0-only
/// <reference types="vite/client" />

/** `version` from package.json, substituted at build time by vite.config.ts.
 *  Read it through src/version.ts rather than here. */
declare const __APP_VERSION__: string

/** `version` of the installed occt-wasm package, substituted at build time by
 *  vite.config.ts. Read it through plugins/reverse/core/kernel.ts. */
declare const __OCCT_WASM_VERSION__: string
