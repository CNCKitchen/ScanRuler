// SPDX-License-Identifier: AGPL-3.0-only
// End-to-end test for Smart scale: drives the real app in headless Chrome on
// a generated part — a hollow 40 mm cube with 1.2 mm walls, a model drawn at
// 1:10 — takes it to 1:40 by typing the size it is to have along X, the
// factor and the other two sizes following, scales it with the
// walls kept to 0.8 mm on their hidden side, reads the status line and the
// list of edits, checks the part is still closed and as large outside as a
// plain quarter-scale, and steps back to the cube as it was opened.
//
// Prereqs: dev server running (npm run dev), Chrome installed.
//   node plugins/mesh-tools/scripts/e2e-mesh-scale.mjs
// Env: CHROME (chrome.exe path), APP_URL, SHOT_DIR.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, fieldSetter, finish, launchApp, loadScan, OUT_DIR, setViewTheme, shotPath, sleep } from '../../../scripts/e2e-lib.mjs'

// ---- the part: a hollow cube, its cavity wound inward ------------------------------

/** A binary STL of boxes from `lo` to `hi`, each wound outward or inward. */
function boxesStl(list) {
  const tris = []
  for (const { lo, hi, inward } of list) {
    const p = []
    for (let k = 0; k < 8; k++) p.push([k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]])
    for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) {
      for (const t of [[a, b, c], [a, c, d]]) tris.push(inward ? [p[t[0]], p[t[2]], p[t[1]]] : t.map((i) => p[i]))
    }
  }
  const buf = Buffer.alloc(84 + 50 * tris.length)
  buf.writeUInt32LE(tris.length, 80)
  tris.forEach((t, i) => t.forEach((v, k) => v.forEach((x, j) => buf.writeFloatLE(x, 84 + 50 * i + 12 + k * 12 + j * 4))))
  return { bytes: buf, triangles: tris.length }
}

mkdirSync(OUT_DIR, { recursive: true })
const fixture = boxesStl([
  { lo: [-20, -20, 0], hi: [20, 20, 40] },
  { lo: [-18.8, -18.8, 1.2], hi: [18.8, 18.8, 38.8], inward: true },
])
const SCAN = join(OUT_DIR, 'mesh-scale-cube.stl')
writeFileSync(SCAN, fixture.bytes)

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000, protocolTimeout: 600_000 })
const count = (text) => Number(String(text).replace(/[^\d]/g, ''))
const text = (sel) => page.$eval(sel, (el) => el.textContent.replace(/\s+/g, ' ').trim())
const value = (sel) => page.$eval(sel, (el) => Number(el.value))
const scanCount = async () => count((await page.$eval('.file-info span', (el) => el.textContent)).split('·')[0])
const editTexts = async () => (await page.$$eval('[data-test=pending-edit]', (els) => els.map((el) => el.textContent))).join(' | ')
const setField = fieldSetter(page)

await setViewTheme(page, 'studio')
await page.click('[data-test=support-card] .sc-x').catch(() => {})
await page.click('[data-test=workspace-mesh]')
await page.waitForSelector('[data-test=start-pane]')
await loadScan(page, SCAN, { inputSelector: '[data-test=start-scan] input[type=file]', timeout: 120_000, settle: 600 })
const opened = await scanCount()
check(opened === fixture.triangles, `the cube opens with its ${fixture.triangles} triangles`)
check(Boolean(await page.$('[data-test=mesh-tool-scale]')), 'Smart scale has a key')

// ---- 1:10 to 1:40: the cube 10 mm across ---------------------------------------------------
await page.click('[data-test=mesh-tool-scale]')
await page.waitForSelector('[data-test=scale-tool]')
check((await value('[data-test=scale-factor]')) === 0.5, 'it starts at a factor of 0.5')
await page.waitForFunction(() => Number(document.querySelector('[data-test=scale-size-x]')?.value) > 0, { timeout: 60_000 })
const sizes = async () => Promise.all(['x', 'y', 'z'].map((a) => value(`[data-test=scale-size-${a}]`)))
check((await sizes()).every((x) => x === 20), 'which makes the 40 mm cube 20 mm along X, Y and Z')
await setField('[data-test=scale-size-x]', 10)
check((await value('[data-test=scale-factor]')) === 0.25, '10 mm along X is a factor of 0.25')
check((await sizes()).every((x) => x === 10), 'and Y and Z follow')
await setField('[data-test=scale-factor]', 0.5)
check((await value('[data-test=scale-size-z]')) === 20, 'a factor typed sizes it again')
await setField('[data-test=scale-factor]', 0.25)
check(/Scale ×0\.25/.test(await text('[data-test=scale-run]')), 'the button says the factor')
check(Boolean(await page.$('[data-test=scale-grow-hidden][aria-checked=true]')), 'the outside is kept to start')
check((await value('[data-test=scale-min-wall]')) === 0.8 && (await value('[data-test=scale-min-top-bottom]')) === 0.6, 'the limits start at 0.8 and 0.6 mm')
await page.screenshot({ path: shotPath('mesh-scale-panel.png') })

await page.click('[data-test=scale-run]')
await page.waitForFunction(() => document.querySelectorAll('[data-test=pending-edit]').length === 1, { timeout: 300_000 })
await page.waitForFunction(() => !document.querySelector('.busyoverlay'), { timeout: 300_000 })
await sleep(500)
const scaled = await text('.strip .msg')
console.log('scaled:', scaled)
check(/Scaled the part ×0\.25/.test(scaled), 'the status line says the scale')
check(/thickened back to at least 0\.8 mm/.test(scaled), 'and that walls were thickened to the limit')
check(/Scaled ×0\.25, walls kept to 0\.8 mm/.test(await editTexts()), 'the edit is listed on the copy')
check((await scanCount()) === opened, 'the scan in use is left as it was')
await page.screenshot({ path: shotPath('mesh-scale-done.png') })

// The outside is a plain quarter-scale — the walls grew inside: the copy's
// bounds, from the worker the development build leaves within reach.
const bounds = await page.evaluate(async () => {
  const client = window.__scanruler?.client()
  return client ? (await client.pluginCall('mesh-tools', 'describe', {})).bounds : null
})
check(bounds !== null, 'the worker is within reach')
const size = bounds.max.map((x, k) => x - bounds.min[k])
console.log('bounds:', JSON.stringify(bounds))
check(size.every((x) => Math.abs(x - 10) < 0.02), `the copy is 10 mm across outside, a quarter of the cube (${size.map((x) => x.toFixed(3)).join(' × ')})`)

// Closed: Fill holes finds none.
await page.click('[data-test=mesh-tool-holes]')
await page.waitForSelector('[data-test=holes-closed], [data-test=holes-rims]', { timeout: 60_000 })
check(Boolean(await page.$('[data-test=holes-closed]')), 'the scaled part is closed')

// ---- back to the cube as it was opened ------------------------------------------------
await page.keyboard.down('Control')
await page.keyboard.press('KeyZ')
await page.keyboard.up('Control')
await page.waitForFunction(() => !document.querySelector('[data-test=edited-copy]'), { timeout: 60_000 })
check((await scanCount()) === opened, 'one step back is the cube as it was opened')

await finish(browser, consoleErrors)
