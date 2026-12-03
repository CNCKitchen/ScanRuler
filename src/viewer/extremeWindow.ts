// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pin window: a rectangle dragged over a map with Shift or the platform's
 * modifier (Ctrl, ⌘ on a Mac) held, which pins the highest reading it
 * encloses (Shift) or the lowest (Ctrl / ⌘) — where a part is furthest out,
 * found without hunting for it pixel by pixel under the hover reading.
 *
 * This module owns only the gesture and its rubber band: which press starts
 * one, the outline while it is dragged, and the outline handed over on
 * release. What lies inside it, and which of that is the extreme, is the
 * owner's — see SceneManager.pinWindow.
 */
import type { ViewTheme } from './viewThemes'
import { modHeld } from '../ui/platform'

/** Which end of the map a window pins. */
export type WindowExtreme = 'max' | 'min'

export interface ExtremeWindowContext {
  container: HTMLDivElement
  /** Whether a press is a camera gesture under the scheme in force: a chord
   *  the scheme navigates with stays the camera's. */
  navigates(e: PointerEvent): boolean
  /** The window let go of: its four corners in the container's pixels. */
  onWindow(outline: { x: number; y: number }[], extreme: WindowExtreme): void
}

/** Smaller than this either way is a click with a modifier held, not a window. */
const MIN_SIDE_PX = 4

/** Which end a press asks for: Shift the highest, the platform's modifier the
 *  lowest; both, or neither, is no window. */
export function windowExtreme(e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): WindowExtreme | null {
  if (e.altKey) return null
  const shift = e.shiftKey
  const mod = modHeld(e)
  return shift === mod ? null : shift ? 'max' : 'min'
}

export class ExtremeWindow {
  private enabled = false
  private drag: { extreme: WindowExtreme; origin: { left: number; top: number }; a: { x: number; y: number }; b: { x: number; y: number } } | null = null
  private svg: SVGSVGElement
  private shape: SVGPolygonElement
  private label: SVGTextElement

  constructor(private ctx: ExtremeWindowContext) {
    const NS = 'http://www.w3.org/2000/svg'
    this.svg = document.createElementNS(NS, 'svg')
    this.svg.setAttribute('class', 'marquee pinwindow')
    this.svg.setAttribute('data-test', 'pin-window')
    this.shape = document.createElementNS(NS, 'polygon')
    this.label = document.createElementNS(NS, 'text')
    this.svg.append(this.shape, this.label)
    this.svg.style.display = 'none'
    ctx.container.appendChild(this.svg)
    document.addEventListener('pointermove', this.onMove)
    document.addEventListener('pointerup', this.onUp)
    document.addEventListener('pointercancel', this.onCancel)
  }

  /** Whether a press with a modifier may start a window — while a map is on
   *  the stage to be read, and nothing else wants those presses. */
  setEnabled(on: boolean): void {
    this.enabled = on
    if (!on) this.end()
  }

  /** A pointerdown on the stage: taken, and a window begun, when it is a
   *  left press with Shift or the platform's modifier that the camera does
   *  not use. */
  handlePointerDown(e: PointerEvent): boolean {
    if (!this.enabled || e.button !== 0 || e.pointerType === 'touch') return false
    const extreme = windowExtreme(e)
    if (!extreme) return false
    // The schemes bind Shift and Ctrl, never ⌘: a ⌘ press only matches the
    // plain left-drag by ignoring the key, so it is the window's on a Mac.
    if ((e.shiftKey || e.ctrlKey) && this.ctx.navigates(e)) return false
    const box = this.ctx.container.getBoundingClientRect()
    const origin = { left: box.left, top: box.top }
    const at = { x: e.clientX - origin.left, y: e.clientY - origin.top }
    this.drag = { extreme, origin, a: at, b: at }
    this.label.textContent = extreme === 'max' ? 'MAX' : 'MIN'
    this.draw()
    this.svg.style.display = ''
    return true
  }

  /** Whether a window is being dragged. */
  active(): boolean {
    return this.drag !== null
  }

  setTheme(theme: ViewTheme): void {
    const s = this.svg.style
    s.setProperty('--marquee-stroke', theme.accents.marqueeStroke)
    s.setProperty('--marquee-fill', theme.accents.marqueeFill)
  }

  dispose(): void {
    document.removeEventListener('pointermove', this.onMove)
    document.removeEventListener('pointerup', this.onUp)
    document.removeEventListener('pointercancel', this.onCancel)
    this.svg.remove()
  }

  private corners(): { x: number; y: number }[] {
    const { a, b } = this.drag!
    return [
      { x: a.x, y: a.y },
      { x: b.x, y: a.y },
      { x: b.x, y: b.y },
      { x: a.x, y: b.y },
    ]
  }

  private draw(): void {
    if (!this.drag) return
    this.shape.setAttribute('points', this.corners().map((p) => `${p.x},${p.y}`).join(' '))
    // The end it pins, at the corner under the cursor, just outside the box.
    const { a, b } = this.drag
    this.label.setAttribute('x', String(b.x + (b.x >= a.x ? 6 : -6)))
    this.label.setAttribute('y', String(b.y + (b.y >= a.y ? 14 : -6)))
    this.label.setAttribute('text-anchor', b.x >= a.x ? 'start' : 'end')
  }

  private onMove = (e: PointerEvent): void => {
    const d = this.drag
    if (!d) return
    d.b = { x: e.clientX - d.origin.left, y: e.clientY - d.origin.top }
    this.draw()
  }

  private onUp = (e: PointerEvent): void => {
    const d = this.drag
    if (!d || e.button !== 0) return
    const outline = this.corners()
    const big = Math.abs(d.b.x - d.a.x) >= MIN_SIDE_PX && Math.abs(d.b.y - d.a.y) >= MIN_SIDE_PX
    this.end()
    if (big) this.ctx.onWindow(outline, d.extreme)
  }

  private onCancel = (): void => this.end()

  private end(): void {
    this.drag = null
    this.svg.style.display = 'none'
  }
}
