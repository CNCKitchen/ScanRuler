// SPDX-License-Identifier: AGPL-3.0-only
// End-to-end check of the Smart marking gesture: with an element marked by
// hand, the patch under the cursor lights without marking anything, a click
// marks it and the next adds another, a right-click rubs one out, a right-drag
// pans whichever tool is in hand, and Escape hands the drags back to the camera.
//
// Prereqs: dev server running (npm run dev), Chrome installed.
//   node scripts/e2e-smart.mjs
// Env: CHROME, APP_URL, SHOT_DIR; STL — any mesh out of CAD, by default a
// boss rounded into a plate, made here.
import { canvasRect, check, click, drag, finish, launchApp, loadScan, MOD, pixelDiff, roundedBoss, shotPath, sleep } from './e2e-lib.mjs'

const { browser, page, consoleErrors } = await launchApp()
await loadScan(page, process.env.STL ?? roundedBoss())
const rect = await canvasRect(page)
const marked = () => page.$eval('[data-test="paint-count"]', (e) => parseInt(e.textContent.replace(/[^\d]/g, ''), 10) || 0).catch(() => 0)
const shot = () => page.screenshot({ encoding: 'base64' })

await click(page, '[data-test="fit-cylinder"]')
await page.waitForSelector('[data-test="draft-select-mode"]')
await page.select('[data-test="draft-select-mode"]', 'paint')
await click(page, '[data-test="mark-smart"]')

const spot = (fx, fy) => ({ x: rect.x + fx * rect.w, y: rect.y + fy * rect.h })
const [a, b] = [spot(0.5, 0.5), spot(0.42, 0.42)]
const off = spot(0.02, 0.5)
await page.mouse.move(off.x, off.y)
await sleep(300)
const bare = await shot()
await page.mouse.move(a.x, a.y)
await sleep(500)
const lit = await shot()
const change = await pixelDiff(page, bare, lit)
check(change > 0.5, `resting on the part lights a patch (the picture changes by ${change.toFixed(2)})`)
check((await marked()) === 0, 'and marks nothing')
await page.screenshot({ path: shotPath('mark-smart-lit.png') })

await page.mouse.click(a.x, a.y)
await sleep(400)
const one = await marked()
check(one > 2, `a click marks it (${one} points)`)
await page.mouse.move(b.x, b.y)
await sleep(400)
await page.screenshot({ path: shotPath('mark-smart-next.png') })
await page.keyboard.down(MOD)
await page.mouse.click(b.x, b.y)
await page.keyboard.up(MOD)
await sleep(400)
const two = await marked()
check(two > one, `the next click adds another, with ${MOD} held as well (${two} points)`)
await page.mouse.click(b.x, b.y, { button: 'right' })
await sleep(400)
const back = await marked()
check(back < two, `the right button rubs one out (${back} points)`)
await page.mouse.move(off.x, off.y)
await sleep(300)
await page.screenshot({ path: shotPath('mark-smart-marked.png') })

// A right-drag is the camera's, whatever marks: it pans, and takes nothing.
const xy = (p) => [p.x, p.y]
const pansOver = async (tool) => {
  const before = await shot()
  const count = await marked()
  await drag(page, xy(b), xy(spot(0.52, 0.42)), { button: 'right' })
  await page.mouse.move(off.x, off.y)
  await sleep(300)
  const change = await pixelDiff(page, before, await shot())
  check(change > 1, `a right-drag pans with ${tool} in hand (the picture changes by ${change.toFixed(2)})`)
  check((await marked()) === count, 'and leaves the marking alone')
  await drag(page, xy(spot(0.52, 0.42)), xy(b), { button: 'right' })
}
await pansOver('Smart')
await click(page, '[data-test="mark-brush"]')
await pansOver('the brush')
await click(page, '[data-test="mark-window"]')
await pansOver('the window')
await drag(page, xy(spot(0.3, 0.3)), xy(spot(0.7, 0.7)))
const windowed = await marked()
check(windowed > back, `the window marks with the left button (${windowed} points)`)
await page.keyboard.down('Alt')
await drag(page, xy(spot(0.3, 0.3)), xy(spot(0.7, 0.7)))
await page.keyboard.up('Alt')
const altered = await marked()
check(altered < windowed, `and with Alt rubs out (${altered} points)`)
await drag(page, xy(spot(0.3, 0.3)), xy(spot(0.7, 0.7)))
const kept = await marked()

await page.keyboard.press('Escape')
await sleep(200)
check(await page.$eval('[data-test="mark-navigate"]', (e) => e.classList.contains('on')), 'Escape goes back to Navigate')
check((await marked()) === kept, 'and what is marked stays marked')
await finish(browser, consoleErrors)
