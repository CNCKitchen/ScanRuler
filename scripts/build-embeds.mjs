// SPDX-License-Identifier: AGPL-3.0-only
// Build the tools this tree carries beside the app: a plugin that is also
// offered as a tool of its own, on another page, keeps a second build of the
// app in plugins/<id>/embed/ — one workspace and nothing else (see
// src/app/focus.ts). Its vite.config.ts says where under dist/ it goes; this
// builds each one found, after the app, and adds the embed's own `_headers`
// rules to the app's, since Cloudflare reads only the one at the top of
// dist/. A tree with no such folder builds nothing here.
//
//   npm run build            (the app, then this)
//   node scripts/build-embeds.mjs
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = join(root, 'dist')
const pluginsDir = join(root, 'plugins')

const embeds = existsSync(pluginsDir)
  ? readdirSync(pluginsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(pluginsDir, d.name, 'embed', 'vite.config.ts')))
      .map((d) => join(pluginsDir, d.name, 'embed'))
  : []

if (embeds.length > 0 && !existsSync(join(dist, 'index.html'))) {
  console.error('build-embeds: no dist/index.html — build the app first (npm run build).')
  process.exit(2)
}

for (const dir of embeds) {
  await build({ root, configFile: join(dir, 'vite.config.ts'), logLevel: 'warn' })
  const headers = join(dir, '_headers')
  if (existsSync(headers)) appendFileSync(join(dist, '_headers'), `\n${readFileSync(headers, 'utf8')}`)
  console.log(`Built the embed in ${dir.slice(root.length)}`)
}
