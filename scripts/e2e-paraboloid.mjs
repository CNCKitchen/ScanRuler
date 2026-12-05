// SPDX-License-Identifier: AGPL-3.0-only
// The paraboloid element end to end: a generated dish with a flat flange
// round its rim is loaded as the scan, Paraboloid is fitted from one click on
// the bowl in Measure, and the element reads its focal length. Needs no scan
// file.
//
//   npm run dev &  node scripts/e2e-paraboloid.mjs
import { check, click, finish, launchApp, loadScan, previewReady, shotPath, sleep } from './e2e-lib.mjs'
import { dishScan, fitDish } from './e2e-fixtures.mjs'

const f = 30, radius = 40
const scanPath = dishScan({ f, radius })

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000, protocolTimeout: 600_000 })
await loadScan(page, scanPath, { inputSelector: '[data-test=start-scan] input[type=file]' })
await page.evaluate(() => document.querySelector('[data-test=support-card] button')?.click())

// ---- Paraboloid from one click on the bowl ------------------------------------------------
check((await page.$('[data-test=fit-paraboloid]')) !== null, 'Paraboloid is offered among the element kinds')
check(await fitDish(page, { f }, { click, previewReady, sleep }), 'a click on the bowl fits a paraboloid')
const rowText = await page.$eval('[data-test=element-row]', (el) => el.textContent)
console.log('row:', rowText)
check(/f 30\.\d+ mm/.test(rowText), `the paraboloid row reads the focal length (${rowText})`)
const fit = await page.evaluate(() => window.__scanruler.measure.getState().elements[0]?.fit ?? null)
console.log('fit:', JSON.stringify(fit && { f: fit.focalLength, vertex: fit.center, axis: fit.axis, d: fit.diameter, depth: fit.depth, sigma: fit.sigma }))
check(fit && Math.abs(fit.focalLength - f) < 0.1 && Math.hypot(...fit.center) < 0.1 && fit.axis[2] > 0.999, 'with the dish’s focal length, vertex and axis')
check(fit && fit.diameter > 2 * radius - 4 && fit.diameter < 2 * radius + 1, 'over the bowl and not the flange')
await page.screenshot({ path: shotPath('paraboloid-element.png') })

await finish(browser, consoleErrors)
