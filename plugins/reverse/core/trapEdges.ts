// SPDX-License-Identifier: AGPL-3.0-only
// Where a round or a chamfer the kernel crashed on was: its edges read
// before the kernel is asked — a kernel that trapped is asked nothing more —
// and told in the step's failure, so the edge set to change is named, not a
// WebAssembly message alone. Told to the page too as the step begins
// (reEvents.ts), with the earlier rounds its edges run into: a round that
// never finishes is let go by the page, and the worker can say nothing then.

import type { Vec3 } from '../../../src/core/types'
import type { EdgeInfo } from './buildTypes'

/** The edges a round or a chamfer handed the kernel. */
export interface TrapEdges {
  verb: 'round' | 'bevel'
  count: number
  /** The middles of the first few of them. */
  mids: Vec3[]
  /** The features that made the faces either side of them, each pair once
   *  — the older first — with how many of the edges lie between such
   *  faces, the most first. */
  sides: { madeBy: number[]; count: number }[]
  /** The edges handed over that were not picked — the tangent chain run
   *  on from the picked ones — how many, and the features that made their
   *  faces where those are not the picked edges' own (all of them where
   *  every one is). Absent when every edge was picked. */
  runOn?: { count: number; madeBy: number[] }
  /** The size asked: a round's radius, a chamfer's distance. */
  size?: number
  /** The rounds and chamfers made before it whose faces its edges meet —
   *  either side of an edge, or at its end — and how many of its edges do.
   *  Absent where none do. */
  rounds?: { edges: number; by: RoundMet[] }
}

/** A round or a chamfer made before, whose faces the edges of another meet:
 *  where that one has to be run into this one's faces. */
export interface RoundMet {
  madeBy: number
  chamfer?: true
  /** How many of the edges meet its faces. */
  edges: number
  /** The least area of its faces they meet, mm². */
  least: number
}

/** A face beside a round or a chamfer under this many times the size
 *  squared is too small to carry it — named as the likely reason it failed
 *  (diagnose.ts), and before it is tried where an earlier round made it. */
export const SMALL_FACE_SIZES = 4

/** What edgesAsked reads the rounds met by: the rounds and chamfers made
 *  before the step (`chamfers` of them chamfers), the faces' areas by hash,
 *  and the size asked. */
export interface RoundsAround {
  rounds: ReadonlySet<number>
  chamfers?: ReadonlySet<number>
  areas: ReadonlyMap<number, number>
  size: number
}

/** Two ends of edges this close are one vertex, mm. */
const VERTEX_MM = 1e-3

const vertexKey = (p: Vec3) => p.map((v) => Math.round(v / VERTEX_MM)).join(',')

/** How many middles a crash names. */
const MIDS = 6

/** The edges of a round or a chamfer, by hash among the body's edges, with
 *  the makers of their faces (`origins`, by face hash). With `picked`, the
 *  edges of them that were picked: the others ran on from them. */
export function edgesAsked(verb: TrapEdges['verb'], hashes: readonly number[], all: readonly EdgeInfo[], origins: ReadonlyMap<number, number>, picked?: readonly number[], around?: RoundsAround): TrapEdges {
  const byHash = new Map(all.map((e) => [e.hash, e]))
  const pairs = new Map<string, { madeBy: number[]; count: number }>()
  const mids: Vec3[] = []
  const seen = new Set<number>()
  const chosen = picked ? new Set(picked) : null
  const ownMakers = new Set<number>()
  const runOnMakers = new Set<number>()
  let runOn = 0
  for (const h of hashes) {
    if (seen.has(h)) continue
    seen.add(h)
    const e = byHash.get(h)
    if (!e) continue
    if (mids.length < MIDS) mids.push(e.fingerprint.mid)
    const madeBy = [...new Set(e.faces)].map((f) => origins.get(f) ?? -1).sort((a, b) => a - b)
    const key = madeBy.join(',')
    const pair = pairs.get(key)
    if (pair) pair.count++
    else pairs.set(key, { madeBy, count: 1 })
    if (chosen === null) continue
    if (chosen.has(h)) for (const m of madeBy) ownMakers.add(m)
    else {
      runOn++
      for (const m of madeBy) runOnMakers.add(m)
    }
  }
  const out: TrapEdges = { verb, count: seen.size, mids, sides: [...pairs.values()].sort((a, b) => b.count - a.count) }
  if (runOn > 0) {
    const fresh = [...runOnMakers].filter((m) => !ownMakers.has(m))
    out.runOn = { count: runOn, madeBy: (fresh.length > 0 ? fresh : [...runOnMakers]).sort((a, b) => a - b) }
  }
  if (around) {
    out.size = around.size
    const rounds = roundsMet(seen, byHash, all, origins, around)
    if (rounds) out.rounds = rounds
  }
  return out
}

/** The rounds and chamfers made before whose faces the edges meet: those
 *  either side of an edge, and those at its ends — a face of another edge
 *  that ends where it does. */
function roundsMet(hashes: ReadonlySet<number>, byHash: ReadonlyMap<number, EdgeInfo>, all: readonly EdgeInfo[], origins: ReadonlyMap<number, number>, around: RoundsAround): TrapEdges['rounds'] {
  if (around.rounds.size === 0) return undefined
  // The faces at each vertex.
  const atVertex = new Map<string, Set<number>>()
  for (const e of all) {
    for (const p of e.ends) {
      const key = vertexKey(p)
      const faces = atVertex.get(key) ?? new Set<number>()
      for (const f of e.faces) faces.add(f)
      atVertex.set(key, faces)
    }
  }
  const by = new Map<number, RoundMet>()
  let edges = 0
  for (const h of hashes) {
    const e = byHash.get(h)
    if (!e) continue
    const faces = new Set(e.faces)
    for (const p of e.ends) for (const f of atVertex.get(vertexKey(p)) ?? []) faces.add(f)
    const counted = new Set<number>()
    for (const f of faces) {
      const o = origins.get(f)
      if (o === undefined || !around.rounds.has(o)) continue
      const area = around.areas.get(f) ?? Infinity
      const met = by.get(o) ?? { madeBy: o, ...(around.chamfers?.has(o) ? { chamfer: true as const } : {}), edges: 0, least: Infinity }
      met.least = Math.min(met.least, area)
      if (!counted.has(o)) met.edges++
      counted.add(o)
      by.set(o, met)
    }
    if (counted.size > 0) edges++
  }
  if (by.size === 0) return undefined
  return { edges, by: [...by.values()].sort((a, b) => b.edges - a.edges || a.madeBy - b.madeBy) }
}

/** The edges said in words: how many, between the faces of which features,
 *  and where the first of them lie — and how many of them were not picked
 *  but ran on tangent from those that were. */
export function trapEdgesText(t: TrapEdges, nameOf: (id: number) => string | undefined): string {
  const name = (id: number) => (id < 0 ? 'nothing known' : (nameOf(id) ?? `feature ${id}`))
  const sides = t.sides.map((s) => `${s.madeBy.length === 1 ? `${name(s.madeBy[0])} alone` : `${name(s.madeBy[0])} and ${name(s.madeBy[1])}`} (${s.count})`)
  const at = t.mids.map((p) => `(${p.map((v) => v.toFixed(2)).join(', ')})`)
  const run = t.runOn
  const ranOn = run ? ` ${run.count} of them, not picked, ${run.count === 1 ? 'runs' : 'run'} on tangent into faces made by ${run.madeBy.map(name).join(', ')}.` : ''
  const met = roundsMetText(t, nameOf)
  return `It was to ${t.verb} ${t.count} edge${t.count === 1 ? '' : 's'} between faces made by ${sides.join(', ')}, at ${at.join(', ')}${t.count > t.mids.length ? ' …' : ''}.${ranOn}${met ? ` ${met}` : ''}`
}

/** How many rounds met a sentence names one by one. */
const ROUNDS_NAMED = 4

/** An area as a sentence gives it, mm²: two decimals, or two figures below
 *  a hundredth. */
const area = (v: number) => (v < 0.01 ? v.toPrecision(2) : `${Math.round(v * 100) / 100}`)

/** A size as a sentence gives it: two decimals at most. */
// units-ok: a build message, also the agent's answer, in millimetres always.
const mm = (v: number) => `${Math.round(v * 100) / 100} mm`

/** The rounds and chamfers made before a round or a chamfer whose faces
 *  its edges meet, in words: which, on how many of its edges, and where
 *  one's faces there are too small for the size asked; then the ways round
 *  it. Empty where its edges meet none. */
export function roundsMetText(t: TrapEdges, nameOf: (id: number) => string | undefined): string {
  const met = t.rounds
  if (!met || met.by.length === 0) return ''
  const name = (id: number) => nameOf(id) ?? `feature ${id}`
  const own = t.verb === 'round' ? 'round' : 'chamfer'
  const kinds = met.by.some((r) => r.chamfer) ? (met.by.every((r) => r.chamfer) ? 'chamfers' : 'rounds and chamfers') : 'rounds'
  const one = met.by.length === 1
  const small = (r: RoundMet) => t.size !== undefined && r.least < SMALL_FACE_SIZES * t.size * t.size
  // units-ok: a build message, also the agent's answer, in millimetres always.
  const each = met.by.slice(0, ROUNDS_NAMED).map((r) => `${name(r.madeBy)} (${r.edges} edge${r.edges === 1 ? '' : 's'}${small(r) ? `; its faces there as small as ${area(r.least)} mm², too small for a ${own} of ${mm(t.size!)}` : ''})`)
  const more = met.by.length > ROUNDS_NAMED ? ` and ${met.by.length - ROUNDS_NAMED} more` : ''
  const all = met.edges === t.count ? (t.count === 1 ? 'Its edge meets' : `All ${t.count} of its edges meet`) : `${met.edges} of its ${t.count} edges meet`
  const them = one ? name(met.by[0].madeBy) : 'them'
  return `${all} the faces of ${one ? `a ${kinds.replace(/s$/, '')}` : `${met.by.length} ${kinds}`} made before it: ${each.join(', ')}${more} — where one ${own} runs into another the kernel has to blend the two, and that is where ${own}s most often hang or fail. Leave those edges out of this ${own}, ${own} them in ${one ? 'that feature' : 'those features'} instead, or move ${them} below this ${own} (reverse.feature.move), so that this one is made first.`
}
