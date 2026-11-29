// SPDX-License-Identifier: AGPL-3.0-only
// The keyboard in a modal dialog (src/ui/modalFocus): focus goes in when it
// opens, Tab and Shift+Tab go round inside it, Escape closes only the dialog on
// top, and the focus goes back where it was when one closes. The tests run
// without a browser, so the page is a small stand-in: elements in a tree that
// take the focus, and a window that hands keys and focus events to listeners
// the way the browser does, with Tab moving on through the whole page unless a
// listener prevents it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { behindModal, openModal as open, topModal, wrapTab } from '../src/ui/modalFocus'

type Listener = (e: never) => void

class Page {
  activeElement: Elem | null = null
  readonly body: Elem
  private listeners: { type: string; fn: Listener }[] = []
  constructor() {
    this.body = new Elem(this, 'body')
    this.activeElement = this.body
  }
  addEventListener(type: string, fn: Listener) {
    this.listeners.push({ type, fn })
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners = this.listeners.filter((l) => l.type !== type || l.fn !== fn)
  }
  listening(type: string) {
    return this.listeners.filter((l) => l.type === type).length
  }
  dispatch(type: string, event: object) {
    for (const l of [...this.listeners]) if (l.type === type) l.fn(event as never)
  }
  /** A key as the browser gives it: to the listeners, then — unless one
   *  prevented it — Tab's own step to the next stop on the page. */
  press(key: string, { shift = false } = {}) {
    const e = {
      key,
      shiftKey: shift,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      target: this.activeElement,
      defaultPrevented: false,
      stopped: false,
      preventDefault() {
        this.defaultPrevented = true
      },
      stopPropagation() {
        this.stopped = true
      },
    }
    this.dispatch('keydown', e)
    if (key === 'Tab' && !e.defaultPrevented) {
      const stops = this.body.descendants().filter((el) => el.tabbable)
      const at = stops.indexOf(this.activeElement!)
      const next = shift ? (at <= 0 ? null : stops[at - 1]) : stops[at + 1] ?? null
      // Past either end the browser leaves the page for its own toolbar.
      if (next) next.focus()
      else this.body.focus()
    }
    return e
  }
}

class Elem {
  readonly nodeType = 1
  children: Elem[] = []
  parent: Elem | null = null
  tabIndex: number
  disabled = false
  autofocus = false
  constructor(
    private page: Page,
    readonly name: string,
    readonly tabbable = false,
  ) {
    this.tabIndex = tabbable ? 0 : -1
  }
  add(...children: Elem[]): this {
    for (const c of children) {
      c.parent = this
      this.children.push(c)
    }
    return this
  }
  get isConnected(): boolean {
    for (let n: Elem | null = this; n; n = n.parent) if (n === this.page.body) return true
    return false
  }
  descendants(): Elem[] {
    return this.children.flatMap((c) => [c, ...c.descendants()])
  }
  contains(other: unknown): boolean {
    for (let n = other as Elem | null; n; n = n.parent) if (n === this) return true
    return false
  }
  // What modalFocus asks for: the tab stops, and where the focus is to start.
  querySelectorAll() {
    return this.descendants().filter((el) => el.tabbable)
  }
  querySelector(sel: string) {
    return sel === '[data-autofocus]' ? (this.descendants().find((el) => el.autofocus) ?? null) : null
  }
  closest() {
    return null
  }
  remove() {
    if (!this.parent) return
    this.parent.children = this.parent.children.filter((c) => c !== this)
    this.parent = null
  }
  focus() {
    this.page.activeElement = this
    this.page.dispatch('focusin', { target: this })
  }
  blur() {
    if (this.page.activeElement === this) this.page.activeElement = this.page.body
  }
}

let page: Page
/** Every dialog a test opened, closed after it whatever it left open: the
 *  stack of open dialogs is the module's own. */
let opened: (() => void)[] = []
function openModal(root: never, close: () => void): () => void {
  const done = open(root, close)
  opened.push(done)
  return done
}
const el = (name: string, tabbable = false) => new Elem(page, name, tabbable)
const focused = () => page.activeElement?.name

/** The workspace behind: a button that opens Settings, the canvas, a menu. */
function workspace() {
  const settingsButton = el('settings-button', true)
  const canvas = el('canvas', true)
  const menu = el('menu').add(el('menu-item', true))
  page.body.add(el('workspace').add(settingsButton, canvas, menu))
  return { settingsButton, canvas, menu }
}

/** A dialog laid over the page, as a `.modalback` with the dialog in it. */
function dialog(name: string, controls: string[], { autofocus }: { autofocus?: string } = {}): { root: Elem } & Record<string, Elem> {
  const root = el(name)
  const byName: Record<string, Elem> = {}
  for (const c of controls) {
    byName[c] = el(c, true)
    byName[c].autofocus = c === autofocus
    root.add(byName[c])
  }
  // Not a stop itself: the dialog's own element takes the focus by script only.
  page.body.add(el(`${name}-back`).add(root))
  return { root, ...byName }
}

beforeEach(() => {
  page = new Page()
  vi.stubGlobal('document', page)
  vi.stubGlobal('window', page)
})
afterEach(() => {
  for (const done of opened.reverse()) done()
  opened = []
  vi.unstubAllGlobals()
})

describe('a modal dialog', () => {
  it('takes the focus when it opens: the dialog itself, or where it asks', () => {
    const { settingsButton } = workspace()
    settingsButton.focus()
    const settings = dialog('settings', ['close', 'units-mm', 'units-in'])
    const done = openModal(settings.root as never, () => {})
    expect(focused()).toBe('settings')
    done()

    const units = dialog('units', ['cancel-x', 'mm', 'in', 'cancel', 'open'], { autofocus: 'open' })
    openModal(units.root as never, () => {})
    expect(focused()).toBe('open')
  })

  it('keeps Tab and Shift+Tab inside it, all the way round', () => {
    const { settingsButton } = workspace()
    settingsButton.focus()
    const d = dialog('settings', ['close', 'a', 'b', 'done'])
    openModal(d.root as never, () => {})
    const seen: string[] = []
    for (let i = 0; i < 9; i++) {
      page.press('Tab')
      seen.push(focused()!)
    }
    expect(seen).toEqual(['close', 'a', 'b', 'done', 'close', 'a', 'b', 'done', 'close'])
    // From the first control back to the last, and on backwards.
    const back: string[] = []
    for (let i = 0; i < 5; i++) {
      page.press('Tab', { shift: true })
      back.push(focused()!)
    }
    expect(back).toEqual(['done', 'b', 'a', 'close', 'done'])
  })

  it('sends Shift+Tab from the dialog itself to its last control', () => {
    workspace()
    const d = dialog('imprint', ['close', 'mail', 'odr'])
    openModal(d.root as never, () => {})
    expect(focused()).toBe('imprint')
    page.press('Tab', { shift: true })
    expect(focused()).toBe('odr')
  })

  it('takes the focus back when something behind grabs it', () => {
    const { canvas } = workspace()
    const d = dialog('settings', ['close', 'a'])
    openModal(d.root as never, () => {})
    canvas.focus()
    expect(focused()).toBe('settings')
  })

  it('closes on Escape, and the key goes no further', () => {
    workspace()
    const d = dialog('imprint', ['close'])
    const close = vi.fn()
    openModal(d.root as never, close)
    const e = page.press('Escape')
    expect(close).toHaveBeenCalledTimes(1)
    expect(e.stopped).toBe(true)
  })

  it('gives the focus back to what had it when it closes', () => {
    const { settingsButton } = workspace()
    settingsButton.focus()
    const d = dialog('settings', ['close', 'a'])
    const done = openModal(d.root as never, () => {})
    page.press('Tab')
    d.root.parent!.remove()
    done()
    expect(focused()).toBe('settings-button')
    // And with nothing open the page has its keys back.
    expect(page.listening('keydown')).toBe(0)
    expect(page.listening('focusin')).toBe(0)
  })
})

describe('a modal dialog over another', () => {
  function settingsWithWarning() {
    const ws = workspace()
    ws.settingsButton.focus()
    const settings = dialog('settings', ['close', 'agent-switch', 'done'])
    const closeSettings = vi.fn()
    const doneSettings = openModal(settings.root as never, closeSettings)
    // The switch asks first: the warning comes up over Settings.
    settings['agent-switch'].focus()
    const warning = dialog('warning', ['warning-x', 'cancel', 'connect'])
    const closeWarning = vi.fn()
    const doneWarning = openModal(warning.root as never, closeWarning)
    return { ...ws, settings, warning, closeSettings, closeWarning, doneSettings, doneWarning }
  }

  it('gives Escape to the one on top only', () => {
    const s = settingsWithWarning()
    expect(topModal()).toBe(s.warning.root)
    page.press('Escape')
    expect(s.closeWarning).toHaveBeenCalledTimes(1)
    expect(s.closeSettings).not.toHaveBeenCalled()
  })

  it('keeps Tab in the one on top', () => {
    settingsWithWarning()
    expect(focused()).toBe('warning')
    const seen = new Set<string>()
    for (let i = 0; i < 7; i++) {
      page.press('Tab')
      seen.add(focused()!)
    }
    expect([...seen].sort()).toEqual(['cancel', 'connect', 'warning-x'])
  })

  it('gives the focus back down the stack: to the switch, then to the button that opened Settings', () => {
    const s = settingsWithWarning()
    s.warning.root.parent!.remove()
    s.doneWarning()
    expect(focused()).toBe('agent-switch')
    expect(topModal()).toBe(s.settings.root)
    // Escape now closes Settings.
    page.press('Escape')
    expect(s.closeSettings).toHaveBeenCalledTimes(1)
    s.settings.root.parent!.remove()
    s.doneSettings()
    expect(focused()).toBe('settings-button')
    expect(topModal()).toBe(null)
  })

  it('leaves the focus in the one on top when the one under it goes', () => {
    const s = settingsWithWarning()
    s.warning.cancel.focus()
    s.doneSettings()
    expect(focused()).toBe('cancel')
    expect(topModal()).toBe(s.warning.root)
  })
})

describe('what is behind a modal dialog', () => {
  it('is everything outside the one on top, and nothing with none open', () => {
    const { menu } = workspace()
    expect(behindModal(menu as never)).toBe(false)
    const d = dialog('settings', ['close'])
    const done = openModal(d.root as never, () => {})
    expect(behindModal(menu as never)).toBe(true)
    expect(behindModal(d.close as never)).toBe(false)
    done()
    expect(behindModal(menu as never)).toBe(false)
  })
})

describe('Tab at the ends of a dialog', () => {
  it('is left to the browser in the middle, and sent round at either end', () => {
    page = new Page()
    vi.stubGlobal('document', page)
    const d = dialog('d', ['a', 'b', 'c'])
    expect(wrapTab(d.root as never, d.b as never, false)).toBe(null)
    expect(wrapTab(d.root as never, d.c as never, false)).toBe(d.a)
    expect(wrapTab(d.root as never, d.a as never, true)).toBe(d.c)
    expect(wrapTab(d.root as never, d.root as never, false)).toBe(d.a)
    // A dialog with nothing to stop at keeps the focus on itself.
    const empty = dialog('empty', [])
    expect(wrapTab(empty.root as never, empty.root as never, false)).toBe(empty.root)
  })
})
