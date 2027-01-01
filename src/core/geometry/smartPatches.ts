// SPDX-License-Identifier: AGPL-3.0-only
// The smart patches of a mesh, the same from every triangle of each. One
// triangle asked on its own (smartPatch.ts) says what it can see from there,
// and on a torus, a freeform face or a worn edge the next one sees something
// else: under a moving cursor the patch jumped about. So a few more are asked
// over the patch it named, the answer most of them give is taken, and it is
// kept: every triangle in it has it from then on. Only a freeform patch, which
// is what is left between the plain surfaces, still gives up one the cursor
// comes upon in it.

import { plainAt, smartPatch, type SmartMesh, type SmartOptions, type SmartPatch } from './smartPatch'

/** How many triangles of a patch are asked beside the first. */
const VOTERS = 8
/** What may be spent past which no more are asked (SmartMesh.spent, a tenth of
 *  a second or two): what is known by then decides, or a patch of a large scan
 *  would keep the cursor waiting. */
const VOTE_WORK = 3e6
/** Two answers are the same patch where they share this much of what the two
 *  of them cover. */
const SAME = 0.85

/** How many are asked over a plain surface found in a freeform patch, and the
 *  share of them that must say the same for it to be one of its own. */
const CHECKERS = 4
const SURE = 0.75
const ROUNDS = 3

interface Answer {
  patch: SmartPatch
  votes: number
}

/** Of the answers with the triangle in them, the one most gave. */
const mostOf = (answers: Answer[], seed: number): SmartPatch =>
  answers.filter((a) => a.patch.triangles.includes(seed)).reduce((a, b) => (b.votes > a.votes ? b : a)).patch

export class SmartPatches {
  /** Each triangle's patch among `kept`, −1 where none is known yet. */
  private readonly of: Int32Array
  private readonly kept: SmartPatch[] = []
  /** Triangles asked themselves. */
  private readonly asked: Uint8Array

  constructor(
    private readonly mesh: SmartMesh,
    private readonly options: SmartOptions = {},
  ) {
    this.of = new Int32Array(mesh.areas.length).fill(-1)
    this.asked = new Uint8Array(mesh.areas.length)
  }

  /** The patch the triangle is part of; null for a triangle that is none. */
  at(seed: number): SmartPatch | null {
    const { mesh } = this
    const until = mesh.spent + VOTE_WORK
    const known = this.of[seed]
    if (known >= 0 && (this.kept[known].kind !== 'freeform' || this.asked[seed] === 1)) return this.kept[known]
    this.asked[seed] = 1
    if (known >= 0) {
      const own = plainAt(mesh, seed, this.options.skip)
      return own && this.agreed(own, seed, until) ? this.cutOut(own, known) : this.kept[known]
    }
    let first = smartPatch(mesh, seed, this.options)
    if (!first) return null
    let answers = this.vote(first, seed, until)
    // A freeform patch is what is left over: the plain surfaces found in it
    // are patches of their own, where they say the same of themselves, and it
    // is asked for again without them.
    for (let round = 0; round < ROUNDS && mostOf(answers, seed).kind === 'freeform'; round++) {
      let cut = false
      for (const { patch } of answers) {
        if (patch.kind === 'freeform' || patch.triangles.includes(seed) || mesh.spent >= until) continue
        if (!this.agreed(patch, patch.triangles[0], until)) continue
        this.keep(patch)
        cut = true
      }
      if (!cut) break
      const again = smartPatch(mesh, seed, { skip: (t) => this.of[t] >= 0 || !!this.options.skip?.(t) })
      if (!again) break
      first = again
      answers = this.vote(first, seed, until)
    }
    return this.keep(mostOf(answers, seed))
  }

  /** Whether a plain surface's own triangles say the same of it. */
  private agreed(patch: SmartPatch, seed: number, until: number): boolean {
    const own = this.vote(patch, seed, until, CHECKERS)
    return own[0].votes >= SURE * own.reduce((n, a) => n + a.votes, 0)
  }

  /** A plain surface the cursor came upon in a freeform patch, out of it. */
  private cutOut(patch: SmartPatch, from: number): SmartPatch {
    const { of, kept } = this
    for (const t of patch.triangles) if (of[t] === from) of[t] = -1
    kept[from] = { ...kept[from], triangles: kept[from].triangles.filter((t) => of[t] === from) }
    return this.keep(patch)
  }

  /** The answers of triangles spread over a patch, the patch first. */
  private vote(first: SmartPatch, seed: number, until: number, many = VOTERS): Answer[] {
    const { mesh, of } = this
    const answers: Answer[] = [{ patch: first, votes: 1 }]
    const over = first.triangles
    for (let i = 0; i < many && mesh.spent < until; i++) {
      const t = over[Math.floor(((i + 0.5) * over.length) / many)]
      if (t === seed || (of[t] >= 0 && this.kept[of[t]].kind !== 'freeform')) continue
      const p = smartPatch(mesh, t, this.options)
      if (!p) continue
      const same = answers.find((a) => this.alike(a.patch, p))
      if (same) same.votes++
      else answers.push({ patch: p, votes: 1 })
    }
    return answers
  }

  /** Kept for every triangle of it that is in no patch yet. */
  private keep(best: SmartPatch): SmartPatch {
    const { of } = this
    const own = best.triangles.filter((t) => of[t] < 0)
    const patch = own.length === best.triangles.length ? best : { ...best, triangles: own }
    for (const t of own) of[t] = this.kept.length
    this.kept.push(patch)
    return patch
  }

  private alike(a: SmartPatch, b: SmartPatch): boolean {
    const { areas } = this.mesh
    const has = new Set(a.triangles)
    let both = 0, all = 0
    for (const t of a.triangles) all += areas[t]
    for (const t of b.triangles) {
      if (has.has(t)) both += areas[t]
      else all += areas[t]
    }
    return both >= SAME * all
  }
}
