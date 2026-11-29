// SPDX-License-Identifier: AGPL-3.0-only
// The keyboard in a modal dialog: Settings, the units question, the agent
// warning, the imprint and the support card. While one is open the keyboard
// is its own. Focus goes into it when it opens, Tab and Shift+Tab go round
// inside it, Escape closes it — only the one on top when one is open over
// another, as the agent warning is over Settings — and on closing, focus goes
// back to where it was before, the button that opened it as a rule.
//
// That the workspace behind does not act on the keys meanwhile (Enter, the
// view keys, a middle click) is useGlobalShortcuts' own: it stands back while
// a `.modalback` is up. A tool window that is not modal, as the Reverse
// engineer's fit options, keeps the keyboard shared and takes none of this.

import { useLayoutEffect, useRef, type RefObject } from 'react'

interface Modal {
  root: HTMLElement
  close: () => void
  /** What had the focus when it opened, to be given it back. */
  back: Element | null
}

/** The open modals, the one on top last. */
const stack: Modal[] = []

const TABBABLE =
  'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable]:not([contenteditable="false"])'

/** The places in `root` Tab stops at, in document order. */
export function tabStops(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (el) =>
      el.tabIndex >= 0 &&
      !(el as HTMLButtonElement).disabled &&
      !el.closest('[inert], [hidden]') &&
      (typeof el.checkVisibility !== 'function' || el.checkVisibility()),
  )
}

/** Where Tab (or Shift+Tab) from `active` must be sent so it stays in
 *  `root`, or null where the browser's own step already does: from the
 *  last stop to the first and back, and from the dialog itself, or from
 *  anything outside it, in. */
export function wrapTab(root: HTMLElement, active: Element | null, shift: boolean): HTMLElement | null {
  const stops = tabStops(root)
  if (stops.length === 0) return root
  const first = stops[0]
  const last = stops[stops.length - 1]
  const inside = active !== null && active !== root && root.contains(active)
  if (!inside) return shift ? last : first
  if (shift && active === first) return last
  if (!shift && active === last) return first
  return null
}

/** The modal on top, if one is open. */
export const topModal = (): HTMLElement | null => stack[stack.length - 1]?.root ?? null

/** Whether something is behind the modal on top: `el` outside it, with one
 *  open. A menu or tool window behind leaves Escape to the dialog. */
export function behindModal(el: Element | null): boolean {
  const top = topModal()
  return top !== null && !(el !== null && top.contains(el))
}

const focusQuietly = (el: Element | null): void => (el as HTMLElement | null)?.focus?.({ preventScroll: true })

/** Into a dialog: where it asks the focus to start (`data-autofocus`), or the
 *  dialog itself — so Enter means what it meant before it had the focus,
 *  and the first Tab goes to its first control. */
function focusInto(root: HTMLElement): void {
  focusQuietly(root.querySelector('[data-autofocus]') ?? root)
}

function onKey(e: KeyboardEvent): void {
  const top = stack[stack.length - 1]
  if (!top) return
  if (e.key === 'Escape') {
    // Caught on the way down: the workspace's Escape would discard the draft
    // behind, and a dialog under this one is not this one.
    e.stopPropagation()
    top.close()
  } else if (e.key === 'Tab' && !e.altKey && !e.ctrlKey && !e.metaKey) {
    const to = wrapTab(top.root, document.activeElement, e.shiftKey)
    if (to) {
      e.preventDefault()
      focusQuietly(to)
    }
  }
}

/** Focus that got out of the dialog on top all the same — a script that
 *  focuses the canvas, a click through — is put back in. */
function onFocusIn(e: FocusEvent): void {
  const top = stack[stack.length - 1]
  // The window has no nodeType: focus coming back to the tab is no escape.
  const target = e.target as Node | null
  if (!top || !target?.nodeType || target === document || top.root.contains(target)) return
  focusInto(top.root)
}

/** Open `root` as a modal: it takes the focus and the keys until the
 *  returned function is called, which gives the focus back. */
export function openModal(root: HTMLElement, close: () => void): () => void {
  const modal: Modal = { root, close, back: document.activeElement }
  stack.push(modal)
  if (stack.length === 1) {
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('focusin', onFocusIn, true)
  }
  if (!root.contains(document.activeElement)) focusInto(root)
  return () => {
    const at = stack.indexOf(modal)
    if (at < 0) return
    const wasTop = at === stack.length - 1
    stack.splice(at, 1)
    if (stack.length === 0) {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('focusin', onFocusIn, true)
    }
    // A dialog under another that goes leaves the focus where it is, in the
    // one on top.
    if (!wasTop) return
    const below = topModal()
    const back = modal.back
    if (back && back.isConnected && back !== document.body && (!below || below.contains(back))) focusQuietly(back)
    else if (below) focusInto(below)
    else if (root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur?.()
  }
}

/** A modal dialog's keyboard, while `open`: ref the dialog's element with
 *  what this returns, and give it `tabIndex={-1}`. `onClose` is what
 *  Escape does, and may change between renders. */
export function useModal<T extends HTMLElement = HTMLDivElement>(open: boolean, onClose: () => void): RefObject<T | null> {
  const ref = useRef<T>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  // Layout, not passive: the focus is in the dialog before it is painted and
  // before a key can reach what was behind it.
  useLayoutEffect(() => {
    if (!open || !ref.current) return
    return openModal(ref.current, () => closeRef.current())
  }, [open])
  return ref
}
