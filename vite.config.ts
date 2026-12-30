// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Where the app finds its plugins, and the file of each it looks for there:
 *  the two globs of src/plugins/registry.ts and src/core/workerPlugins.ts. */
const PLUGIN_GLOBS: Record<string, string> = {
  'src/plugins/registry.ts': 'plugin.ts',
  'src/core/workerPlugins.ts': 'worker.ts',
}

/**
 * A build with some of the plugins in plugins/ and not the rest: the two
 * globs narrowed to the ids given, so the others are neither installed nor
 * bundled. For a build that is one workspace as a tool of its own (see
 * src/app/focus.ts and scripts/build-embeds.mjs). The workers are bundled
 * apart from the page, so it goes in `worker.plugins` as well as `plugins`.
 */
export function onlyPlugins(ids: readonly string[]): Plugin {
  const which = ids.length === 1 ? ids[0] : `{${ids.join(',')}}`
  return {
    name: 'scanruler:only-plugins',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0].replace(/\\/g, '/')
      const registry = Object.keys(PLUGIN_GLOBS).find((path) => file.endsWith(`/${path}`))
      if (!registry) return null
      const glob = `'/plugins/*/${PLUGIN_GLOBS[registry]}'`
      // Narrowing nothing would build every plugin in, silently.
      if (!code.includes(glob)) this.error(`${registry} no longer finds its plugins by ${glob}; onlyPlugins() in vite.config.ts narrows that glob.`)
      return { code: code.replace(glob, `'/plugins/${which}/${PLUGIN_GLOBS[registry]}'`), map: null }
    },
  }
}

// The version the app reports is the one package.json carries, read here and
// substituted at build time — so bumping that one field is the whole of a
// release, and no source file has a number to forget.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

// The kernel's version is the one the installed occt-wasm package carries, for
// the same reason: the string the imprint and the log report cannot go stale
// when the package is bumped.
const { version: occtWasmVersion } = JSON.parse(
  readFileSync(new URL('./node_modules/occt-wasm/package.json', import.meta.url), 'utf8'),
) as { version: string }

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __OCCT_WASM_VERSION__: JSON.stringify(occtWasmVersion),
  },
  build: {
    chunkSizeWarningLimit: 1500,
    // The libraries change far less often than the app, so each gets a chunk
    // of its own that a browser keeps cached across releases, and the app's
    // own chunk is the only large one a new version makes it fetch again.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules[\\/](three|three-mesh-bvh)[\\/]/.test(id)) return 'three'
          if (/node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/.test(id)) return 'react'
          return undefined
        },
      },
    },
  },
  // The workers are module workers already (`type: 'module'` everywhere they
  // are made), and a worker may load a large package with a dynamic import
  // so that it is fetched only when it is needed — which needs a worker
  // bundle that can split.
  worker: {
    format: 'es',
  },
  // The dev server's dependency scan starts from index.html and does not
  // follow `new Worker(new URL(…))`, so a package only a worker imports was
  // found the first time that worker ran — pre-bundled then, and the page
  // reloaded under the user. Every worker module is named *Worker.ts; the
  // scan starts from those too.
  optimizeDeps: {
    entries: ['index.html', '**/*Worker.ts'],
  },
  test: {
    environment: 'node',
    // Each plugin keeps its tests beside it.
    include: ['tests/**/*.test.ts', 'plugins/*/tests/**/*.test.ts'],
    // Long enough for any test that is not slow by nature, short enough that a
    // hang is found quickly. The files whose tests build solids in the kernel
    // or fit real scans raise it for themselves.
    testTimeout: 20_000,
  },
})
