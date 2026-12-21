// SPDX-License-Identifier: AGPL-3.0-only
// The keyboard in the modal dialogs — Settings, the agent warning, the units
// question, the imprint and the support card: focus goes into the dialog when
// it opens, Tab and Shift+Tab never leave it, Escape closes only the dialog
// on top (the agent warning over Settings), and the focus goes back where it
// was when one closes.
//
// Prereqs: dev server running (npm run dev), Chrome installed.
//   node scripts/e2e-modal-focus.mjs
// Env: APP_URL, CHROME.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, click, finish, launchApp, OUT_DIR, sleep } from './e2e-lib.mjs'

const { browser, page, consoleErrors } = await launchApp({ agentDataOk: false })

const SETTINGS = '[data-test="settings-modal"]'
const WARNING = '[data-test="agent-data-warning"]'
const IMPRINT = '[data-test="imprint-modal"]'
const UNITS = '[data-test="units-modal"]'
const SUPPORT = '[data-test="support-ask"]'

/** What has the focus: its data-test, or its tag and text. */
const focusName = () =>
  page.evaluate(() => {
    const a = document.activeElement
    if (!a || a === document.body) return 'body'
    return a.dataset?.test ?? `${a.tagName.toLowerCase()}:${(a.textContent ?? '').trim().slice(0, 20)}`
  })
const focusIn = (sel) => page.evaluate((s) => Boolean(document.querySelector(s)?.contains(document.activeElement)), sel)
const shown = (sel) => page.$(sel).then(Boolean)

/** Tab `n` times one way; whether the focus stayed in `sel` the whole way,
 *  and the stops it visited. */
async function tabAround(sel, n, shift = false) {
  const visited = new Set()
  let inside = true
  for (let i = 0; i < n; i++) {
    if (shift) await page.keyboard.down('Shift')
    await page.keyboard.press('Tab')
    if (shift) await page.keyboard.up('Shift')
    if (!(await focusIn(sel))) inside = false
    // Told apart by where they stand, not by what they say: two notices may
    // each link to the same project under the same words.
    visited.add(await page.evaluate(() => [...document.querySelectorAll('*')].indexOf(document.activeElement)))
  }
  return { inside, visited: visited.size }
}

/** The dialog's stops, as Tab would visit them. */
const stopCount = (sel) =>
  page.$eval(sel, (root) =>
    [...root.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')].filter(
      (el) => el.tabIndex >= 0 && !el.disabled && el.checkVisibility(),
    ).length,
  )

/** Open, check, Tab both ways round, close with Escape, check where the
 *  focus went back to. */
async function cycle(name, sel, { expectFocus, backTo }) {
  check(await focusIn(sel), `${name}: the focus is in the dialog when it opens (${await focusName()})`)
  if (expectFocus) check((await focusName()) === expectFocus, `${name}: it starts on ${expectFocus}`)
  const stops = await stopCount(sel)
  const forward = await tabAround(sel, stops + 3)
  check(forward.inside && forward.visited === stops, `${name}: Tab goes round its ${stops} stops and never leaves it (${forward.visited} seen)`)
  const backward = await tabAround(sel, stops + 3, true)
  check(backward.inside && backward.visited === stops, `${name}: Shift+Tab goes round too (${backward.visited} seen)`)
  await page.keyboard.press('Escape')
  await page.waitForSelector(sel, { hidden: true, timeout: 3000 })
  check(true, `${name}: Escape closes it`)
  if (backTo) check((await focusName()) === backTo, `${name}: the focus goes back to ${backTo} (${await focusName()})`)
}

// ---- Settings, opened from its button -----------------------------------------
await page.focus('[data-test="open-settings"]')
await page.keyboard.press('Enter')
await page.waitForSelector(SETTINGS, { timeout: 3000 })
await cycle('Settings', SETTINGS, { expectFocus: 'settings-modal', backTo: 'open-settings' })

// ---- the agent warning over Settings ------------------------------------------
await click(page, '[data-test="open-settings"]')
await page.waitForSelector(SETTINGS)
await page.focus('[data-test="toggle-agent-link"]')
await page.keyboard.press('Space')
await page.waitForSelector(WARNING, { timeout: 3000 })
check(await focusIn(WARNING), `the warning over Settings takes the focus (${await focusName()})`)
const inWarning = await tabAround(WARNING, 8)
check(inWarning.inside, 'Tab stays in the warning, not in Settings under it')
await page.keyboard.press('Escape')
await page.waitForSelector(WARNING, { hidden: true, timeout: 3000 })
check(await shown(SETTINGS), 'Escape closes the warning only: Settings stays open')
check((await focusName()) === 'toggle-agent-link', `the focus goes back to the switch that asked (${await focusName()})`)
await page.keyboard.press('Escape')
await page.waitForSelector(SETTINGS, { hidden: true, timeout: 3000 })
check((await focusName()) === 'open-settings', `a second Escape closes Settings, the focus back on its button (${await focusName()})`)

// ---- the imprint ----------------------------------------------------------------
await page.focus('.stripimprint')
await page.keyboard.press('Enter')
await page.waitForSelector(IMPRINT, { timeout: 3000 })
const imprintBack = await page.evaluate(() => document.activeElement?.classList.contains('stripimprint') ?? false)
check(!imprintBack, 'the imprint takes the focus off its button')
await cycle('Imprint', IMPRINT, {})
check(await page.evaluate(() => document.activeElement?.classList.contains('stripimprint') ?? false), 'the focus goes back to the imprint button')

// ---- the support card -------------------------------------------------------------
await page.focus('[data-test="open-settings"]')
await page.evaluate(async () => {
  const { useSupportAsk } = await import('/src/state/supportAskStore.ts')
  useSupportAsk.setState({ open: true })
})
await page.waitForSelector(SUPPORT, { timeout: 3000 })
await cycle('Support card', SUPPORT, { expectFocus: 'support-ask-close', backTo: 'open-settings' })

// ---- the units question ---------------------------------------------------------
// Off in every check (e2e-lib); on again here through Settings, as a person would.
await click(page, '[data-test="open-settings"]')
await page.waitForSelector(SETTINGS)
if (!(await page.$eval('[data-test="toggle-ask-stl-units"]', (e) => e.checked))) await click(page, '[data-test="toggle-ask-stl-units"]')
await click(page, '[data-test="settings-close"]')
await page.waitForSelector(SETTINGS, { hidden: true })
const tri = Buffer.alloc(84 + 50)
tri.writeUInt32LE(1, 80)
for (const [i, v] of [0, 0, 0, 10, 0, 0, 0, 10, 0].entries()) tri.writeFloatLE(v, 84 + 12 + i * 4)
const stl = join(OUT_DIR, 'modal-focus.stl')
writeFileSync(stl, tri)
const input = await page.$('input[type=file]')
await input.uploadFile(stl)
await page.waitForSelector(UNITS, { timeout: 5000 })
await cycle('Units question', UNITS, { expectFocus: 'units-open' })
check(!/modal-focus\.stl/.test(await page.$eval('.panel', (e) => e.textContent)), 'Escape left the file unopened')
// Enter still opens it, from the button that has the focus.
await input.uploadFile(stl)
await page.waitForSelector(UNITS, { timeout: 5000 })
await page.keyboard.press('Enter')
await page.waitForSelector(UNITS, { hidden: true, timeout: 3000 })
await sleep(500)
check(/1 triangles?/.test(await page.$eval('.file-info', (e) => e.textContent).catch(() => '')), 'Enter opens the file')

await finish(browser, consoleErrors)
