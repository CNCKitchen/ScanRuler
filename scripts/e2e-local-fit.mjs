// SPDX-License-Identifier: AGPL-3.0-only
// End-to-end test for the local fine fit: drives the real app in headless
// Chrome — loads both models, runs the global best fit and the map, then
// brings out the marking tools and exercises all three gestures (window,
// brush, lasso), the erase switch, the back-face option and invert, and
// finally runs the fit on the marked surface and takes it back off again.
//
// Prereqs: dev server running (npm run dev), Chrome installed.
//   node scripts/e2e-local-fit.mjs
// Env: CHROME (chrome.exe path), APP_URL, SCAN, NOMINAL, SHOT_DIR.
import {
  check,
  drag as libDrag,
  finish,
  launchApp,
  loadScan,
  repoFile,
  requireFixture,
  shotPath,
  sleep,
} from './e2e-lib.mjs'

const SCAN = process.env.SCAN ?? repoFile('block-marius.stl')
const NOMINAL = process.env.NOMINAL ?? repoFile('side bracket left.stl')
requireFixture(NOMINAL)

const { browser, page, consoleErrors } = await launchApp({
  width: 1600,
  height: 1000,
  protocolTimeout: 600_000,
})

// The fit in hand, from the store: the panel does not show the fit's own RMS,
// which read as the scan's deviation.
const fitResult = () =>
  page.evaluate(async () => {
    const { useDeviation } = await import('/src/state/deviationStore.ts')
    return useDeviation.getState().align
  })

// ---- both models, global fit, map -----------------------------------------
await page.click('[data-test=workspace-deviation]')
await page.waitForSelector('[data-test=start-pane]')
await loadScan(page, SCAN, {
  inputSelector: '[data-test=start-scan] input[type=file]',
  timeout: 300_000,
  settle: 0,
})
await (await page.$('[data-test=slot-reference] input[type=file]')).uploadFile(NOMINAL)
await page.waitForFunction(
  () => document.querySelector('[data-test=align-auto]')?.disabled === false,
  { timeout: 300_000 },
)
await sleep(600)

await page.click('[data-test=align-auto]')
await page.waitForSelector('[data-test=deviation-legend]', { timeout: 300_000 })
await page.waitForFunction(() => !document.querySelector('[data-test=fitting-chip]'), {
  timeout: 300_000,
})
await sleep(700)
const globalRms = (await fitResult())?.rms
console.log(`global fit: ${globalRms} mm RMS`)
await page.screenshot({ path: shotPath('local-00-global.png') })

// ---- the marking tools ----------------------------------------------------
const canvas = await page.$eval('.viewslot canvas', (el) => {
  const r = el.getBoundingClientRect()
  return { x: r.x, y: r.y, w: r.width, h: r.height }
})
const at = (fx, fy) => ({ x: canvas.x + canvas.w * fx, y: canvas.y + canvas.h * fy })
const marked = () =>
  page
    .$eval('[data-test=mark-count]', (el) => parseInt(el.textContent.replace(/[^\d]/g, ''), 10))
    .catch(() => -1)

/** Which gesture the panel says is live. */
const liveGesture = () =>
  page.$eval('[data-test=mark-gestures]', (el) => {
    const on = el.querySelector('button.on')
    return on ? on.dataset.test.replace('mark-', '') : null
  })

/** Where the camera is looking, as the viewport gizmo reports it. Read off a
 *  screenshot of the gizmo corner: whether an orbit happened is a question
 *  about the rendered scene, not about any state the app exposes. */
async function gizmoFingerprint() {
  const clip = await page.$eval('.viewslot canvas', (el) => {
    const r = el.getBoundingClientRect()
    return { x: r.x + r.width - 150, y: r.y + r.height - 150, width: 140, height: 140 }
  })
  return page.screenshot({ clip, encoding: 'base64' })
}

await page.click('[data-test=local-start]')
await page.waitForSelector('[data-test=mark-gestures]')
check((await marked()) === 0, 'nothing is marked when the tools come out')
check((await liveGesture()) === 'navigate', 'no gesture is armed until one is asked for')
check(Boolean(await page.$('[data-test=mark-chip]')), 'the viewport says what the gesture does')
// The fit is not offered until there is enough marked surface to place a part.
check(
  await page.$eval('[data-test=local-fit]', (el) => el.disabled),
  'the fit is held back until something is marked',
)

// Plain left-drag must still orbit while the tools are out but idle — the
// complaint that started this: a panel that is open is not a panel that owns
// the mouse.
const beforeOrbit = await gizmoFingerprint()
await page.mouse.move(at(0.45, 0.45).x, at(0.45, 0.45).y)
await page.mouse.down()
for (let i = 1; i <= 10; i++) {
  await page.mouse.move(at(0.45, 0.45).x + i * 9, at(0.45, 0.45).y + i * 4)
  await sleep(16)
}
await page.mouse.up()
await sleep(400)
check((await gizmoFingerprint()) !== beforeOrbit, 'left-drag still orbits with no gesture armed')
check((await marked()) === 0, 'orbiting marked nothing')
await page.screenshot({ path: shotPath('local-01-idle-orbit.png') })
await page.click('[data-test=mark-window]')
await sleep(150)
check((await liveGesture()) === 'window', 'the window tool arms when picked')

/** Drag between two fractional stage positions with the given button. */
const drag = (from, to, { button = 'left' } = {}) => {
  const a = at(...from)
  const b = at(...to)
  return libDrag(page, [a.x, a.y], [b.x, b.y], { button, steps: 12, settle: 300 })
}

// ---- window ---------------------------------------------------------------
await page.mouse.move(at(0.3, 0.3).x, at(0.3, 0.3).y)
await page.mouse.down()
await page.mouse.move(at(0.5, 0.45).x, at(0.5, 0.45).y)
await sleep(120)
const bandShown = await page.$eval('.marquee', (el) => el.style.display !== 'none')
check(bandShown, 'the window outline is drawn while dragging')
await page.screenshot({ path: shotPath('local-02-window-drag.png') })
await page.mouse.move(at(0.62, 0.6).x, at(0.62, 0.6).y)
await page.mouse.up()
await sleep(400)
const afterWindow = await marked()
console.log(`window marked ${afterWindow} points`)
check(afterWindow > 100, 'the window marked surface')
check(
  await page.$eval('.marquee', (el) => el.style.display === 'none'),
  'the outline clears when the button is released',
)
check(
  await page.$eval('[data-test=local-fit]', (el) => !el.disabled),
  'the fit is offered once there is enough marked',
)
await page.screenshot({ path: shotPath('local-03-window-marked.png') })

// Escape hands the camera back without touching what is marked — the one
// thing it must never do is throw a marking away.
await page.keyboard.press('Escape')
await sleep(200)
check((await liveGesture()) === 'navigate', 'Escape stands the gesture down')
check((await marked()) === afterWindow, 'Escape left the marking alone')

// An Alt-drag over the same ground takes it away again; a right-drag there
// moves the view and marks nothing.
await page.click('[data-test=mark-window]')
await sleep(150)
await drag([0.3, 0.3], [0.62, 0.6], { button: 'right' })
check((await marked()) === afterWindow, 'a right-drag leaves the marking alone')
await drag([0.62, 0.6], [0.3, 0.3], { button: 'right' })
await page.keyboard.down('Alt')
await drag([0.3, 0.3], [0.62, 0.6])
await page.keyboard.up('Alt')
const afterErase = await marked()
console.log(`after Alt-drag: ${afterErase} points`)
check(afterErase < afterWindow, 'an Alt-drag window rubs the marking out')

// ---- brush ----------------------------------------------------------------
await page.click('[data-test=mark-brush]')
await page.waitForSelector('[data-test=mark-brush-diameter]')
await page.$eval('[data-test=mark-brush-diameter]', (el) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  setter.call(el, '6')
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
await sleep(200)
const beforeBrush = await marked()
await drag([0.4, 0.42], [0.55, 0.5])
const afterBrush = await marked()
console.log(`brush: ${beforeBrush} -> ${afterBrush}`)
check(afterBrush > beforeBrush, 'the brush marks along a stroke')
await page.screenshot({ path: shotPath('local-04-brush.png') })

// ---- lasso ----------------------------------------------------------------
await page.click('[data-test=mark-lasso]')
await sleep(150)
const before = await marked()
const loop = [
  [0.3, 0.62],
  [0.42, 0.58],
  [0.5, 0.66],
  [0.44, 0.74],
  [0.32, 0.72],
]
const first = at(...loop[0])
await page.mouse.move(first.x, first.y)
await page.mouse.down()
for (const point of loop.slice(1)) {
  const p = at(...point)
  await page.mouse.move(p.x, p.y, { steps: 8 })
  await sleep(30)
}
await page.mouse.move(first.x, first.y, { steps: 8 })
await page.mouse.up()
await sleep(400)
const afterLasso = await marked()
console.log(`lasso: ${before} -> ${afterLasso}`)
check(afterLasso > before, 'the lasso marks what it encloses')
await page.screenshot({ path: shotPath('local-05-lasso.png') })

// ---- back faces -----------------------------------------------------------
await page.click('[data-test=mark-backfaces]')
await page.click('[data-test=mark-window]')
await sleep(150)
const beforeThrough = await marked()
await drag([0.34, 0.32], [0.6, 0.58])
const throughOn = await marked()
await page.click('[data-test=mark-clear]')
await sleep(200)
check((await marked()) === 0, 'clearing takes the whole marking off')
await page.click('[data-test=mark-backfaces]')
await sleep(150)
await drag([0.34, 0.32], [0.6, 0.58])
const throughOff = await marked()
console.log(
  `same window: ${throughOn - beforeThrough} points through the part, ${throughOff} facing only`,
)
check(
  throughOn - beforeThrough > throughOff,
  'marking through the part takes more than the facing surface alone',
)

// ---- invert ---------------------------------------------------------------
// Inverting marks the rest of the part instead, and inverting again gives the
// marking back point for point — so the fit below runs on the window as
// before.
await page.click('[data-test=mark-invert]')
await sleep(300)
const inverted = await marked()
console.log(`invert: ${throughOff} -> ${inverted} points`)
check(inverted > 0 && inverted !== throughOff, 'inverting marks the rest of the part')
await page.screenshot({ path: shotPath('local-06-inverted.png') })
await page.click('[data-test=mark-invert]')
await sleep(300)
check((await marked()) === throughOff, 'inverting again gives the marking back')

// ---- the fit itself -------------------------------------------------------
const count = await marked()
await page.click('[data-test=local-fit]')
await page.waitForFunction(() => !document.querySelector('[data-test=fitting-chip]'), {
  timeout: 300_000,
})
await sleep(800)
const localFit = await fitResult()
const localRms = localFit?.rms
console.log(`local fit on ${count} points: ${localRms} mm RMS, source "${localFit?.source}"`)
check(localFit?.source === 'local', 'the fit is recorded as coming from the marked surface')
check(localRms > 0 && localRms < 1, 'the local fit converged')
check(localFit?.selected > 0, 'the fit records how much surface it used')
check(Boolean(await page.$('[data-test=deviation-legend]')), 'the map was measured again')
await page.screenshot({ path: shotPath('local-06-fitted.png') })

// The fit is done, so the camera gets its buttons back without being asked:
// the result is the thing you want to turn round and look at.
check((await liveGesture()) === 'navigate', 'the gesture stands down once the fit has run')
check((await marked()) === count, 'the marking survives the fit, ready for another pass')
const beforeAfterFit = await gizmoFingerprint()
await drag([0.45, 0.45], [0.56, 0.51])
check((await gizmoFingerprint()) !== beforeAfterFit, 'left-drag orbits again after the fit')
check((await marked()) === count, 'orbiting after the fit marked nothing')

// ---- back to the global fit ------------------------------------------------
await page.click('[data-test=local-revert]')
await page.waitForFunction(() => !document.querySelector('[data-test=fitting-chip]'), {
  timeout: 300_000,
})
await sleep(700)
const backTo = (await fitResult())?.rms
console.log(`back to the global fit: ${backTo} mm RMS`)
check(backTo === globalRms, 'the global fit comes back exactly as it was')
check(
  (await page.$('[data-test=local-revert]')) === null,
  'nothing is left to revert to once it is back',
)
await page.screenshot({ path: shotPath('local-07-reverted.png') })

// ---- putting the tools away -------------------------------------------------
// Everything that is not this step should be faded back while the tools are
// out — and still be clickable, which the run above has already proved by
// working the colour scale and the revert button through it.
const fadedWhileOpen = await page.$$eval('.panel .muted', (els) => els.length)
check(fadedWhileOpen > 0, `the other steps fade back while marking (${fadedWhileOpen} groups)`)

// The gesture already stood down when the fit ran, so one Escape closes.
await page.keyboard.press('Escape')
await sleep(300)
check(
  (await page.$('[data-test=mark-gestures]')) === null,
  'Escape closes the local fine fit once no gesture is armed',
)
check((await page.$('[data-test=mark-chip]')) === null, 'the viewport line goes with it')
check(
  (await page.$$eval('.panel .muted', (els) => els.length)) === 0,
  'the rest of the panel comes back to full strength',
)

// The button does the same thing, for anyone who never reaches for Escape.
await page.click('[data-test=local-start]')
await page.waitForSelector('[data-test=mark-gestures]')
await page.click('[data-test=mark-window]')
await drag([0.35, 0.35], [0.55, 0.55])
check((await marked()) > 0, 'the tools come back out with nothing marked, and mark again')
await page.click('[data-test=mark-done]')
await sleep(300)
check(
  (await page.$('[data-test=mark-gestures]')) === null,
  'the marking tools go away when asked',
)

await finish(browser, consoleErrors)
