// SPDX-License-Identifier: AGPL-3.0-only
// A pinned reading as a callout: the value in a box set off to one side of
// the spot it was read at, and a pointer from the box to the spot. A label
// laid over its own spot hides the very place it is about — the extreme a pin
// window found, the patch a click pinned — so the box stands clear and points.
//
// Where the box stands is worked out again on every frame the labels are
// drawn (placeCallouts): one of eight places around the spot, the first in
// order that covers no other box, no other pin's spot and stays on the stage,
// further out where all eight are taken. A box keeps the place it had for as
// long as that place stays free, so turning the part does not set the boxes
// hopping from side to side.

import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { sizeOf } from './labelSpread'

const NS = 'http://www.w3.org/2000/svg'

/** Pixels between the spot and the near side of the box, the first time
 *  round; a ring further out adds as much again. */
const LEAD = 20
const RINGS = 3
/** Half the width of the pointer where it meets the box, in pixels. */
const TAIL = 5
/** How near another pin's spot a box may come, in pixels. */
const SPOT_CLEARANCE = 6
/** Pixels kept free between two boxes. */
const GAP = 3

/** The places around the spot, in the order they are tried: above and to
 *  the right first, as a callout is usually drawn, then round the clock. */
const PLACES: readonly (readonly [number, number])[] = [
  [1, -1],
  [0, -1],
  [-1, -1],
  [1, 0],
  [-1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
]

/** The pin's label: the value alone — the map it was read off is the one on
 *  screen — inside one outline that is the box and its pointer together (see
 *  calloutPath), drawn behind the value. */
export function calloutLabel(value: string, kind = ''): CSS2DObject {
  const div = document.createElement('div')
  div.className = `viewport-label callout ${kind}`.trim()
  const v = document.createElement('div')
  v.className = 'label-value'
  v.textContent = value
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('class', 'callout-shape')
  svg.setAttribute('aria-hidden', 'true')
  svg.append(document.createElementNS(NS, 'path'))
  div.append(svg, v)
  return new CSS2DObject(div)
}

export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** The place each callout stood last, by its index in PLACES and ring. */
const lastPlace = new WeakMap<HTMLElement, number>()

const TRANSLATE = /translate\((-?[\d.e+-]+)px,\s*(-?[\d.e+-]+)px\)\s*$/

/** Where a label's spot is on the stage: the renderer's last translate. */
function spotOf(el: HTMLElement): { x: number; y: number } | null {
  const m = TRANSLATE.exec(el.style.transform)
  return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null
}

function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)
  return w > 0 && h > 0 ? w * h : 0
}

/** The box `w` × `h` standing at a place around the spot, `lead` pixels off
 *  it — diagonally, that far along the diagonal. */
function boxAt(x: number, y: number, w: number, h: number, [dx, dy]: readonly [number, number], lead: number): Box {
  const l = dx !== 0 && dy !== 0 ? lead * Math.SQRT1_2 : lead
  const cx = dx === 0 ? x : x + dx * (l + w / 2)
  const cy = dy === 0 ? y : y + dy * (l + h / 2)
  return { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 }
}

/** Set every callout on the stage clear of the others and of every pin's
 *  spot, and point it at its own. Runs after each label render; `width` and
 *  `height` are the stage's, in pixels. */
export function placeCallouts(labelDom: HTMLElement, width: number, height: number): void {
  if (labelDom.closest?.('.nolabels')) return
  const all = Array.from(labelDom.querySelectorAll<HTMLElement>('.viewport-label')).filter(
    (el) => el.style.display !== 'none' && !el.classList.contains('cut-away'),
  )
  const pins: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = []
  // Every other label stays where it is, and the boxes keep off it.
  const placed: Box[] = []
  for (const el of all) {
    const spot = spotOf(el)
    if (!spot) continue
    const { w, h } = sizeOf(el)
    if (el.classList.contains('callout')) {
      if (w > 0 && h > 0) pins.push({ el, ...spot, w, h })
      continue
    }
    const dy = parseFloat(el.style.top) || 0
    placed.push({ x0: spot.x - w / 2, y0: spot.y - h / 2 + dy, x1: spot.x + w / 2, y1: spot.y + h / 2 + dy })
  }
  if (pins.length === 0) return
  const boxes = layoutCallouts(
    pins.map((p) => ({ ...p, before: lastPlace.get(p.el) })),
    placed,
    width,
    height,
  )
  pins.forEach((p, i) => {
    const { box, place } = boxes[i]
    lastPlace.set(p.el, place)
    const cx = (box.x0 + box.x1) / 2
    const cy = (box.y0 + box.y1) / 2
    p.el.style.left = `${cx - p.x}px`
    p.el.style.top = `${cy - p.y}px`
    const d = calloutPath(p.x - box.x0, p.y - box.y0, p.w, p.h, pointerSide(place))
    p.el.querySelector('.callout-shape path')?.setAttribute('d', d)
  })
}

/** A callout to place: its spot on the stage, its size, and the place it
 *  stood last (an index into the places round the rings), if it stood. */
export interface CalloutSpot {
  x: number
  y: number
  w: number
  h: number
  before?: number
}

/** Where each callout stands, in the order given: the cheapest of the places
 *  round its spot, against the `obstacles` and the boxes placed before it,
 *  every pin's spot, and the edge of a stage `width` × `height`. */
export function layoutCallouts(spots: CalloutSpot[], obstacles: Box[], width: number, height: number): { box: Box; place: number }[] {
  const placed = [...obstacles]
  const out: { box: Box; place: number }[] = new Array(spots.length)
  // Top to bottom, then left to right: the same order every frame, so a pair
  // of pins does not trade places with each other as the view moves.
  const order = spots.map((_, i) => i).sort((a, b) => spots[a].y - spots[b].y || spots[a].x - spots[b].x)
  for (const k of order) {
    const p = spots[k]
    const area = p.w * p.h
    let best: { box: Box; place: number; cost: number } | null = null
    for (let ring = 0; ring < RINGS; ring++) {
      for (let i = 0; i < PLACES.length; i++) {
        const place = ring * PLACES.length + i
        const box = boxAt(p.x, p.y, p.w, p.h, PLACES[i], LEAD * (1 + ring))
        // The order of preference, and a nudge to stay put.
        let cost = ring * 4 + i * 0.4 - (place === p.before ? 3 : 0)
        const padded = { x0: box.x0 - GAP, y0: box.y0 - GAP, x1: box.x1 + GAP, y1: box.y1 + GAP }
        for (const q of placed) cost += (100 * overlap(padded, q)) / area
        for (const o of spots) {
          if (o === p) continue
          if (o.x > box.x0 - SPOT_CLEARANCE && o.x < box.x1 + SPOT_CLEARANCE && o.y > box.y0 - SPOT_CLEARANCE && o.y < box.y1 + SPOT_CLEARANCE) cost += 60
        }
        const inside = overlap(box, { x0: 0, y0: 0, x1: width, y1: height })
        cost += (40 * (area - inside)) / area
        if (!best || cost < best.cost) best = { box, place, cost }
      }
    }
    out[k] = { box: best!.box, place: best!.place }
    placed.push(best!.box)
  }
  return out
}

/** Corner radius of the box, pixels. */
const RADIUS = 2

/** The side of the box the pointer leaves from. */
export type PointerSide = 'top' | 'bottom' | 'left' | 'right'

/** The side the pointer leaves from for a box at this place round its spot:
 *  the bottom of a box above the spot, the top of one below — a box off a
 *  diagonal too — and the near side of one level with it. Fixed by the place
 *  rather than read off where the spot is this frame: a box off a diagonal
 *  is as far to the side of its spot as above it, and read afresh the
 *  pointer would flick between two sides as the part turned. */
export function pointerSide(place: number): PointerSide {
  const [dx, dy] = PLACES[place % PLACES.length]
  return dy < 0 ? 'bottom' : dy > 0 ? 'top' : dx > 0 ? 'left' : 'right'
}

/** How far in from the box's corner the pointer meets it, at the least, so
 *  a pointer toward a spot off the corner leaves the side cleanly rather
 *  than from the corner's curve. Pixels from the corner to the pointer's
 *  near edge. */
const CORNER_INSET = 6

/**
 * The callout's outline as one closed path: the box `w` × `h` in its own
 * pixels, with the pointer to the spot at (`x`, `y`) let into `side` — by
 * default the side that faces the spot most. One path, filled and stroked
 * once, so the box and its pointer have no seam between them. Inset half a
 * pixel, so the one-pixel stroke lies on whole pixels.
 */
export function calloutPath(x: number, y: number, w: number, h: number, side?: PointerSide): string {
  const x0 = 0.5, y0 = 0.5, x1 = w - 0.5, y1 = h - 0.5
  const r = RADIUS
  const outX = x < x0 ? x0 - x : x > x1 ? x - x1 : 0
  const outY = y < y0 ? y0 - y : y > y1 ? y - y1 : 0
  const on = side ?? (outY >= outX ? (y < y0 ? 'top' : 'bottom') : x > x1 ? 'right' : 'left')
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  const f = (v: number) => Number(v.toFixed(2))
  const apex = `L${f(x)},${f(y)}`
  // Where the pointer meets the side, from the lesser coordinate to the
  // greater, on the one side it is let into.
  let top = '', right = '', bottom = '', left = ''
  if (on === 'top' || on === 'bottom') {
    const half = Math.min(TAIL, (x1 - x0) / 2 - r - 1)
    const inset = Math.min(r + CORNER_INSET, (x1 - x0) / 2 - half)
    const c = clamp(x, x0 + inset + half, x1 - inset - half)
    if (on === 'top') top = `L${f(c - half)},${y0}${apex}L${f(c + half)},${y0}`
    else bottom = `L${f(c + half)},${y1}${apex}L${f(c - half)},${y1}`
  } else {
    // A box is short: the pointer takes the middle of its side.
    const half = Math.min(TAIL, (y1 - y0) / 2 - r - 1)
    const c = clamp(y, y0 + r + half + 1, y1 - r - half - 1)
    if (on === 'right') right = `L${x1},${f(c - half)}${apex}L${x1},${f(c + half)}`
    else left = `L${x0},${f(c + half)}${apex}L${x0},${f(c - half)}`
  }
  return (
    `M${x0 + r},${y0}${top}L${x1 - r},${y0}Q${x1},${y0} ${x1},${y0 + r}` +
    `${right}L${x1},${y1 - r}Q${x1},${y1} ${x1 - r},${y1}` +
    `${bottom}L${x0 + r},${y1}Q${x0},${y1} ${x0},${y1 - r}` +
    `${left}L${x0},${y0 + r}Q${x0},${y0} ${x0 + r},${y0}Z`
  )
}
