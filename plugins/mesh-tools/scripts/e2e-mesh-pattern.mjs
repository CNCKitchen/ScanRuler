// SPDX-License-Identifier: AGPL-3.0-only
// End-to-end test for Magic extend: drives the real app in headless Chrome on
// a generated scan — a block 52 long in X with a row of four pockets 10
// apart — opens Magic extend, watches the bar while the part is searched,
// reads "Repeats along X every 10.00 mm", checks the units are tinted on the
// part, steps two units in — one with the + on the stage, one with the
// panel's — and checks the part is drawn longer and the readout says the
// new length, drags an arrow on the cut past where a cut may go and sees it
// snap back, puts it back with Reset and steps that back with Ctrl+Z,
// extends — the tool put down — reads the list of edits, steps the edit
// back — the units back in the panel with it — and takes one unit out.
//
// Prereqs: dev server running (npm run dev), Chrome installed.
//   node plugins/mesh-tools/scripts/e2e-mesh-pattern.mjs
// Env: CHROME (chrome.exe path), APP_URL, SHOT_DIR.
import { mkdirSync } from 'node:fs'
import { canvasRect, check, finish, launchApp, loadScan, OUT_DIR, pixelDiff, shotPath, sleep } from '../../../scripts/e2e-lib.mjs'
import { pocketRowScan } from '../../../scripts/e2e-fixtures.mjs'

mkdirSync(OUT_DIR, { recursive: true })
const SCAN = pocketRowScan()

const { browser, page, consoleErrors } = await launchApp({ width: 1600, height: 1000, protocolTimeout: 600_000 })
const text = (sel) => page.$eval(sel, (el) => el.textContent.replace(/\s+/g, ' ').trim())
/** Where the cut is, as the panel says it: "Cut at X 26.00 mm". */
const cutAt = () => page.$eval('[data-test=pattern-cut] b', (el) => Number(el.textContent.replace(/[^0-9.-]/g, '')))
const pendingTexts = () => page.$$eval('[data-test=pending-edit]', (els) => els.map((el) => el.textContent.replace(/\s+/g, ' ').trim()))
/** Wait for `sel` to read `re` — failing with what it read instead. */
const textIs = async (sel, re, timeout = 120_000) => {
  const ok = await page
    .waitForFunction((s, src) => new RegExp(src).test(document.querySelector(s)?.textContent.replace(/\s+/g, ' ') ?? ''), { timeout }, sel, re.source)
    .then(() => true, () => false)
  if (!ok) check(false, `${sel} reads ${re} — it reads "${await page.$eval(sel, (el) => el.textContent.replace(/\s+/g, ' ')).catch(() => '(nothing)')}"`)
}
const editsReach = async (n) => {
  await page.waitForFunction((k) => document.querySelectorAll('[data-test=pending-edit]').length === k, { timeout: 300_000 }, n)
  await page.waitForFunction(() => !document.querySelector('.busyoverlay'), { timeout: 300_000 })
  await sleep(800)
}
const undo = async () => {
  await page.keyboard.down('Control')
  await page.keyboard.press('z')
  await page.keyboard.up('Control')
}
/** The stage, saved as `name` and handed back as base64 to compare. */
const stage = async (name) => {
  const r = await canvasRect(page, '.viewslot canvas')
  const clip = { x: r.x, y: r.y, width: r.w - 190, height: r.h }
  await page.screenshot({ clip, path: shotPath(`mesh-pattern-${name}`) })
  return page.screenshot({ clip, encoding: 'base64' })
}
const cursor = () => page.$eval('.viewslot canvas', (e) => e.style.cursor)

/** The coordinate planes' labels in view ("X = 0"…). */
const planeLabels = () =>
  page.$$eval('.stage-label', (els) => els.filter((el) => el.style.display !== 'none' && el.offsetParent !== null).length)

await loadScan(page, SCAN)
await sleep(500)
check((await planeLabels()) > 0, 'the coordinate planes stand in the Measure workspace')
await page.click('[data-test=workspace-mesh]')
await page.waitForSelector('[data-test=mesh-tool-pattern]')
await sleep(300)
check((await planeLabels()) === 0, 'in Mesh Tools the coordinate planes are down')
// Seen from above and in front, at an angle: lit from the front, the tint
// on the faces shows — square on from the top, the light washes them out.
await page.keyboard.press('0')
await sleep(800)
const bare = await stage('0-bare.png')

// The bar is watched for from before the tool is taken up: on a part this
// small the search can be over in a moment.
await page.evaluate(() => {
  window.__sawPatternBar = false
  new MutationObserver(() => {
    if (document.querySelector('[data-test=pattern-progress]')) window.__sawPatternBar = true
  }).observe(document.body, { childList: true, subtree: true })
})
await page.click('[data-test=mesh-tool-pattern]')
await page.waitForSelector('[data-test=pattern-tool]')
await textIs('[data-test=pattern-found]', /Repeats along X every 10\.00 mm — about 4 units/)
check(await page.evaluate(() => window.__sawPatternBar), 'a progress bar shows while the part is searched')
console.log(`found: ${await text('[data-test=pattern-found]')}`)
check(!(await page.$('[data-test=pattern-also]')), 'no other direction is offered: one row of pockets repeats along X alone')
check(/52\.00 mm → 52\.00 mm/.test(await text('[data-test=pattern-reach]')), 'the part reaches 52 along X, and nothing is put in yet')
check(await page.$eval('[data-test=pattern-extend]', (b) => b.disabled), 'nothing to extend until a unit is counted')
const cut0 = await cutAt()
console.log(`the cut starts at X ${cut0}`)
check(cut0 >= 4 && cut0 <= 38, 'the cut starts where the part repeats')
await sleep(600)
const rest = await stage('1-rest.png')
const tinted = await pixelDiff(page, rest, bare)
console.log(`the tint changes ${tinted.toFixed(1)} % of the stage`)
check(tinted > 1, 'the units are tinted on the part')

// The + and − beside the arrows on the cut, on the stage.
check(!!(await page.$('[data-test=pattern-stage-more]')) && !!(await page.$('[data-test=pattern-stage-less]')), '+ and − stand beside the arrows on the stage')
const [plusAt, minusAt] = await Promise.all(
  ['more', 'less'].map((k) => page.$eval(`[data-test=pattern-stage-${k}]`, (b) => b.getBoundingClientRect().y)),
)
check(plusAt < minusAt, `+ stands above − (${Math.round(plusAt)} against ${Math.round(minusAt)})`)
await page.click('[data-test=pattern-stage-more]')
check((await text('[data-test=pattern-count]')) === '+1', 'the + on the stage counts a unit in')
await page.click('[data-test=pattern-more]')
check((await text('[data-test=pattern-count]')) === '+2', 'two units counted')
await textIs('[data-test=pattern-reach]', /52\.00 mm → 72\.00 mm/)
await page.waitForFunction(() => !document.querySelector('[data-test=pattern-units] .spinner'), { timeout: 120_000 })
await sleep(800)
const longer = await stage('2-preview.png')
const grew = await pixelDiff(page, longer, rest)
console.log(`the preview changes ${grew.toFixed(1)} % of the stage`)
check(grew > 3, 'the part is drawn as the edit will leave it, two units longer')

// The arrows on the cut, found by the cursor they put up about the middle
// of the stage, and one dragged far to the right — past the last place a
// cut may go. Let go, the cut snaps back onto one.
const r = await canvasRect(page, '.viewslot canvas')
const mid = [r.x + (r.w - 190) / 2, r.y + r.h / 2]
let grip = null
for (let rad = 0; rad <= 260 && !grip; rad += 6) {
  for (let a = 0; a < 360; a += rad === 0 ? 360 : 15) {
    const x = mid[0] + rad * Math.cos((a * Math.PI) / 180)
    const y = mid[1] + rad * Math.sin((a * Math.PI) / 180)
    await page.mouse.move(x, y)
    await sleep(25)
    if ((await cursor()) === 'grab') {
      grip = [x, y]
      break
    }
  }
}
check(grip !== null, grip ? `an arrow on the cut lights up at ${grip.map(Math.round)}` : 'no arrow on the cut')
if (grip) {
  const before = await cutAt()
  await page.mouse.down()
  for (let i = 1; i <= 16; i++) {
    await page.mouse.move(grip[0] + i * 40, grip[1])
    await sleep(30)
  }
  await page.mouse.up()
  await sleep(800)
  const after = await cutAt()
  console.log(`dragged: cut ${before} → ${after}`)
  check(after !== before, 'dragging an arrow moves the cut')
  check(after >= 4 && after <= 38.2, 'let go past the last place a cut may go, the cut snaps back onto it')
  check((await text('[data-test=pattern-count]')) === '+2', 'the drag leaves the count as it was')
  // Reset puts the cut back where the search placed it — one step of the
  // history too.
  await page.click('[data-test=pattern-cut-reset]')
  await textIs('[data-test=pattern-cut]', new RegExp(`${cut0.toFixed(2)}`))
  check(await page.$eval('[data-test=pattern-cut-reset]', (b) => b.disabled), 'back where the search placed it, Reset has nothing to do')
  await undo()
  const dragged = await page
    .waitForFunction((v) => Number(document.querySelector('[data-test=pattern-cut] b')?.textContent.replace(/[^0-9.-]/g, '')) === v, { timeout: 30_000 }, after)
    .then(() => true, () => false)
  check(dragged, 'Ctrl+Z takes the reset back')
  await undo()
  const back = await page
    .waitForFunction((b) => Number(document.querySelector('[data-test=pattern-cut] b')?.textContent.replace(/[^0-9.-]/g, '')) === b, { timeout: 30_000 }, before)
    .then(() => true, () => false)
  check(back, 'the drag is one step of the history, and Ctrl+Z puts it back')
}

await textIs('[data-test=pattern-reach]', /→ 72\.00 mm/)
await page.click('[data-test=pattern-extend]')
await editsReach(1)
check(!(await page.$('[data-test=pattern-tool]')), 'the units in, the tool is put down')
const listed = (await pendingTexts())[0] ?? ''
check(listed.startsWith('+2 units along X (10 mm pitch)'), `the list says so: ${listed}`)
// Taken up again, it searches the part afresh: longer by two units.
await page.click('[data-test=mesh-tool-pattern]')
await textIs('[data-test=pattern-found]', /about 6 units/)
check((await text('[data-test=pattern-count]')) === '0', 'the count goes back to none once the units are in')
await textIs('[data-test=pattern-reach]', /72\.00 mm → 72\.00 mm/)
await stage('3-extended.png')

await undo()
await editsReach(0)
await textIs('[data-test=pattern-found]', /about 4 units/)
await textIs('[data-test=pattern-reach]', /52\.00 mm → 72\.00 mm/)
check((await text('[data-test=pattern-count]')) === '+2', 'Ctrl+Z brings the units back to the panel with the mesh')

// One unit taken out — the last step with the − on the stage.
for (let i = 0; i < 2; i++) await page.click('[data-test=pattern-less]')
await page.click('[data-test=pattern-stage-less]')
check((await text('[data-test=pattern-count]')) === '−1', 'stepped down past none, one unit to take out')
await textIs('[data-test=pattern-reach]', /52\.00 mm → 42\.00 mm/)
check((await text('[data-test=pattern-extend]')) === 'Remove', 'taking units out, the button says Remove')
await page.click('[data-test=pattern-extend]')
await editsReach(1)
check(((await pendingTexts())[0] ?? '').startsWith('−1 unit along X (10 mm pitch)'), `the list says so: ${(await pendingTexts())[0]}`)
check(!(await page.$('[data-test=pattern-tool]')), 'the unit out, the tool is put down')
await page.click('[data-test=mesh-tool-pattern]')
await textIs('[data-test=pattern-found]', /about 3 units/)
await stage('4-removed.png')

await finish(browser, consoleErrors)
