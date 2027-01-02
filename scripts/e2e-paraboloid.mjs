// SPDX-License-Identifier: AGPL-3.0-only
// The paraboloid element end to end: a generated paraboloid with a flat
// skirt round its rim is loaded as the scan, Paraboloid is fitted from one click on
// its surface in Measure, and the element reads its focal length. Needs no scan
// file.
//
//   npm run dev &  node scripts/e2e-paraboloid.mjs
import { check, click, finish, launchApp, loadScan, previewReady, shotPath, sleep } from './e2e-lib.mjs'
import { paraboloidScan, fitParaboloid } from './e2e-fixtures.mjs'

const f = 30, radius = 40
const scanPath = paraboloidScan({ f, radius })

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000, protocolTimeout: 600_000 })
await loadScan(page, scanPath, { inputSelector: '[data-test=start-scan] input[type=file]' })
await page.evaluate(() => document.querySelector('[data-test=support-card] button')?.click())

// ---- Paraboloid from one click on its surface ------------------------------------------------
check((await page.$('[data-test=fit-paraboloid]')) !== null, 'Paraboloid is offered among the element kinds')
check(await fitParaboloid(page, { f }, { click, previewReady, sleep }), 'a click on the surface fits a paraboloid')
const rowText = await page.$eval('[data-test=element-row]', (el) => el.textContent)
console.log('row:', rowText)
// The row's unit follows the display setting, so read the number only.
check(Math.abs(parseFloat((/f\s+([\d.]+)/.exec(rowText) ?? [])[1]) - f) < 0.5, `the paraboloid row reads the focal length (${rowText})`)
const fit = await page.evaluate(() => window.__scanruler.measure.getState().elements[0]?.fit ?? null)
console.log('fit:', JSON.stringify(fit && { f: fit.focalLength, vertex: fit.center, axis: fit.axis, d: fit.diameter, depth: fit.depth, sigma: fit.sigma }))
check(fit && Math.abs(fit.focalLength - f) < 0.1 && Math.hypot(...fit.center) < 0.1 && fit.axis[2] > 0.999, 'with the paraboloid’s focal length, vertex and axis')
check(fit && fit.diameter > 2 * radius - 4 && fit.diameter < 2 * radius + 1, 'over the paraboloid and not the skirt')
await page.screenshot({ path: shotPath('paraboloid-element.png') })

await finish(browser, consoleErrors)
