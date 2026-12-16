// SPDX-License-Identifier: AGPL-3.0-only
// Point-to-plane ICP: a thinned sample of the scan pulled onto a reference
// surface a pass at a time, each pass pairing every sample with its closest
// point and solving for the small rigid step that most reduces the distance
// across the surface. Every best fit of a scan to a reference ends here, and
// so does the mirror registration a symmetry plane is found by. Poses are
// compared on a capped mean over every sample, not over the survivors of the
// outlier cut, so a fit cannot score better by letting go of the part.

import { solveLinear, symmetricEigenN } from '../fit/linalg'
import { mulberry32 } from '../fit/ransac'
import {
  cloneRigid,
  reorthonormalize,
  rigidApply,
  rigidCompose,
  rigidFromTwist,
  rigidRotate,
  type Rigid,
} from './rigid'
import { runSteps, type Steps } from './steps'
import { emptyHit, NominalSurface, type ClosestHit, type ClosestSurface } from './surface'

/** A thinned copy of the scan, in the scan's own frame, that ICP iterates on.
 *  Every iteration is one closest-point query per sample, so this is the knob
 *  that decides whether an alignment takes a moment or a minute — and past a
 *  few thousand well-spread points the transform stops improving. */
export interface ScanSamples {
  xyz: Float64Array
  normals: Float64Array | null
  count: number
}

export interface IcpOptions {
  maxIterations?: number
  /** Drop a pair whose point-to-surface distance exceeds this multiple of the
   *  current iteration's median. Adaptive, so it is loose while the part is
   *  still far away and tightens by itself as the fit closes in. */
  rejectMedianFactor?: number
  /** Widen that cut until every freedom of the fit has pairs within it (see
   *  heldScale) — the default. false keeps the cut at the median alone: a
   *  layer laid beside its target, not on it, then stays where it overlaps
   *  rather than sliding along a face the far pairs pull it down. */
  holdEveryFreedom?: boolean
  /** Drop a pair whose scan normal disagrees with the nominal's by more than
   *  `acos(minNormalDot)` — stops a surface from latching onto the far wall. */
  minNormalDot?: number
  /** Apply that facing test *inside* the closest-point search rather than
   *  after it: a sample is paired with the nearest reference surface that
   *  faces the same way it does, instead of with the nearest surface full
   *  stop — which across a thin wall or inside a bore is the one facing back,
   *  so the sample would be rejected and contribute nothing at all. Needs a
   *  finite `maxPairDistance` to search within, and scan normals to search
   *  with; without either it falls back to the plain query and the test after
   *  it. */
  facingSearch?: boolean
  /** Hard ceiling on how far a sample may reach for reference surface, in mm.
   *  Unlike the median cut-off this one does not adapt: it is the user's
   *  statement that nothing further away is the same feature, which is what
   *  keeps a fine fit from walking the part onto the neighbouring boss. */
  maxPairDistance?: number
  /** Distance at which a sample stops counting for more in the pose score, in
   *  mm. Defaults to 5 % of the nominal's bounding-box diagonal. */
  scoreCap?: number
  /** Stop once a step moves the part less than this many millimetres. */
  tolerance?: number
  onIteration?: (iteration: number, meanDistance: number, transform: Rigid) => void
  /** Helper workers that pair the samples a pass at a time (icpPool.ts). */
  pool?: IcpPool
  /** Carry far pairs from pass to pass (see FarPairs): a sample with no
   *  reference point within `near` mm keeps what a full search last found
   *  for it until it has moved `slack` mm from where that search was made.
   *  Takes effect with `near` under maxPairDistance, and never with helpers. */
  reuseFar?: { near: number; slack: number }
}

export interface IcpResult {
  transform: Rigid
  iterations: number
  /** RMS of the accepted point-to-plane residuals, in mm. */
  rms: number
  /** Mean absolute point-to-surface distance over accepted pairs, in mm. */
  meanDistance: number
  /** The quantity actually minimised when choosing between poses: the mean
   *  over every sample of its distance to the surface, capped. Lower is a
   *  better placement of the *whole* scan, not of a convenient subset. */
  score: number
  matched: number
  sampled: number
  converged: boolean
}

/** Evenly thinned sample of a scan's vertices. A deterministic stride with a
 *  random phase beats a random draw here: the mesh vertices already tile the
 *  surface uniformly, so a stride inherits that spread, and repeat runs on the
 *  same scan give the same answer. */
export function sampleScan(
  positions: Float32Array,
  normals: Float32Array | null,
  wanted: number,
  seed = 0x5eed,
): ScanSamples {
  const total = positions.length / 3
  const count = Math.min(wanted, total)
  if (count <= 0) return { xyz: new Float64Array(0), normals: null, count: 0 }

  const stride = total / count
  const rand = mulberry32(seed)
  const phase = rand()
  const xyz = new Float64Array(count * 3)
  const nrm = normals ? new Float64Array(count * 3) : null
  for (let i = 0; i < count; i++) {
    const v = Math.min(total - 1, Math.floor((i + phase) * stride))
    xyz[i * 3] = positions[v * 3]
    xyz[i * 3 + 1] = positions[v * 3 + 1]
    xyz[i * 3 + 2] = positions[v * 3 + 2]
    if (nrm && normals) {
      nrm[i * 3] = normals[v * 3]
      nrm[i * 3 + 1] = normals[v * 3 + 1]
      nrm[i * 3 + 2] = normals[v * 3 + 2]
    }
  }
  return { xyz, normals: nrm, count }
}

/** What pairing a sample with the reference reads besides the sample itself. */
export interface PairParams {
  maxPairDistance: number
  facingSearch: boolean
  minNormalDot: number
  scoreCap: number
}

/** Where a pass writes what it found, one slot a sample: the pair, the distance,
 *  whether it counts, and what it adds to the pose's score. Shared memory when
 *  helpers fill them, so no reading is ever copied. */
export interface PairArrays {
  /** The sample in the nominal frame. */
  q: Float64Array
  /** Its closest point, and the pseudonormal there. */
  cp: Float64Array
  cn: Float64Array
  dist: Float64Array
  /** What the sample adds to the pose score: its capped distance, or the cap. */
  score: Float64Array
  /** Has a usable correspondence, so it may drive the step. */
  ok: Uint8Array
}

export function newPairArrays(n: number, shared = false): PairArrays {
  const mk = (bytes: number): ArrayBufferLike => (shared ? new SharedArrayBuffer(bytes) : new ArrayBuffer(bytes))
  return {
    q: new Float64Array(mk(n * 24)),
    cp: new Float64Array(mk(n * 24)),
    cn: new Float64Array(mk(n * 24)),
    dist: new Float64Array(mk(n * 8)),
    score: new Float64Array(mk(n * 8)),
    ok: new Uint8Array(mk(n)),
  }
}

/** A set of samples whose passes helpers can take (see icpPool.ts). */
export interface PairingSession {
  arrays: PairArrays
  /** Whether helpers are up and can take a pass now. */
  ready(): boolean
  /** Whether the last `pair` filled every sample; when it did not, the caller pairs them itself. */
  complete: boolean
  /** Pair every sample under `transform`. Always resolves. */
  pair(transform: Rigid, params: PairParams): Promise<void>
}

export interface IcpPool {
  session(samples: ScanSamples): PairingSession | null
}

/** Samples a helper takes at a time: neighbours in the scan are neighbours here, so
 *  dealing the blocks out in turn spreads a slow stretch (a thin wall) over all of them. */
export const PAIR_CHUNK = 128

/**
 * What pairing remembers of the samples far from the reference, so that a
 * pass need not search for them again. With a wide pair bound the samples
 * that have nothing near cost the most: on a layer that half overlaps its
 * target, the search for each of them runs out towards the bound every pass,
 * several times dearer than a near hit. They cannot simply be dropped — they
 * count in the median the outlier cut is read from and in the pose score,
 * and against a cloud a far point whose tangent plane passes close to the
 * sample pairs with it. So a sample with no reference point within `near` is
 * searched in full once, and what that found (the plane, or nothing) is used
 * again, at where the sample is now, until the sample has moved `slack` from
 * where the search was made. Against a cloud the plane is what the search
 * would give while the nearest point stays the same one; all that can change
 * unseen is which point that is, and `slack` keeps it to a neighbour.
 */
export interface FarPairs {
  near: number
  slack: number
  /** Where each sample was last searched in full. */
  at: Float64Array
  /** What that search found: a point on the plane and its normal, 6 a sample. */
  plane: Float64Array
  /** 0 not searched, 1 a plane, 2 nothing within the bound. */
  state: Uint8Array
}

export function newFarPairs(n: number, near: number, slack: number): FarPairs {
  return { near, slack, at: new Float64Array(3 * n), plane: new Float64Array(6 * n), state: new Uint8Array(n) }
}

/** Sample i, at p with normal sn, beyond `far.near` of the reference: its
 *  remembered plane or miss while it has not moved `far.slack`, else a full
 *  search, remembered. */
function farPair(
  surface: ClosestSurface,
  far: FarPairs,
  i: number,
  p: Float64Array,
  sn: Float64Array,
  params: PairParams,
  hit: ClosestHit,
): boolean {
  const { at, plane, state } = far
  const k = 3 * i, m = 6 * i
  const dx = p[0] - at[k], dy = p[1] - at[k + 1], dz = p[2] - at[k + 2]
  if (state[i] !== 0 && dx * dx + dy * dy + dz * dz < far.slack * far.slack) {
    if (state[i] === 2) return false
    const nx = plane[m + 3], ny = plane[m + 4], nz = plane[m + 5]
    const side = (p[0] - plane[m]) * nx + (p[1] - plane[m + 1]) * ny + (p[2] - plane[m + 2]) * nz
    hit.distance = Math.abs(side)
    hit.signed = side
    hit.px = p[0] - side * nx; hit.py = p[1] - side * ny; hit.pz = p[2] - side * nz
    hit.nx = nx; hit.ny = ny; hit.nz = nz
    hit.faceIndex = -1
    return true
  }
  const { maxPairDistance, facingSearch, minNormalDot } = params
  let paired = surface.closest(p[0], p[1], p[2], hit, maxPairDistance)
  if (paired && facingSearch && sn[0] * hit.nx + sn[1] * hit.ny + sn[2] * hit.nz < minNormalDot) {
    paired = surface.closestFacing(p[0], p[1], p[2], sn[0], sn[1], sn[2], minNormalDot, hit, maxPairDistance)
  }
  at[k] = p[0]; at[k + 1] = p[1]; at[k + 2] = p[2]
  state[i] = paired ? 1 : 2
  if (paired) {
    plane[m] = hit.px; plane[m + 1] = hit.py; plane[m + 2] = hit.pz
    plane[m + 3] = hit.nx; plane[m + 4] = hit.ny; plane[m + 5] = hit.nz
  }
  return paired
}

/**
 * Pair samples `from`..`to` with the reference, under `transform`: the one body of
 * arithmetic, run here for a pass without helpers and by each helper for its
 * blocks, so the pairs are identical either way. With `far`, samples beyond
 * `far.near` of the reference are paired as FarPairs says.
 */
export function pairRange(
  surface: ClosestSurface,
  samples: { xyz: Float64Array; normals: Float64Array | null },
  transform: Rigid,
  params: PairParams,
  out: PairArrays,
  from: number,
  to: number,
  far?: FarPairs,
): void {
  const { maxPairDistance, facingSearch, minNormalDot, scoreCap } = params
  const { q, cp, cn, dist, ok, score } = out
  const hit = emptyHit()
  const p = new Float64Array(3)
  const sn = new Float64Array(3)
  for (let i = from; i < to; i++) {
    ok[i] = 0
    rigidApply(transform, samples.xyz[i * 3], samples.xyz[i * 3 + 1], samples.xyz[i * 3 + 2], p)
    q[i * 3] = p[0]; q[i * 3 + 1] = p[1]; q[i * 3 + 2] = p[2]
    // The sample's own normal, carried into the nominal's frame. Rotated
    // before the query rather than after it, because with a facing-aware
    // search the query needs it too.
    let facing = false
    if (samples.normals) {
      rigidRotate(
        transform,
        samples.normals[i * 3], samples.normals[i * 3 + 1], samples.normals[i * 3 + 2],
        sn,
      )
      facing = true
    }
    // Nearest surface first, whatever it faces: for all but a handful of
    // samples that is the answer, and the BVH's own bounded query is several
    // times cheaper than a filtered traversal. Only a sample whose nearest
    // surface faces back at it — across a thin wall, inside a bore, in the
    // gap between a boss and its pocket — pays for the second, facing-aware
    // search. Which is exactly the sample a plain rejection would have
    // thrown away, so the cost lands where the answer changes.
    let paired: boolean
    if (far && !surface.closest(p[0], p[1], p[2], hit, far.near)) {
      paired = farPair(surface, far, i, p, sn, params, hit)
    } else {
      // Within far.near, the nearest point is the nearest within the bound.
      paired = far ? true : surface.closest(p[0], p[1], p[2], hit, maxPairDistance)
      if (
        paired &&
        facingSearch &&
        sn[0] * hit.nx + sn[1] * hit.ny + sn[2] * hit.nz < minNormalDot
      ) {
        paired = surface.closestFacing(
          p[0], p[1], p[2],
          sn[0], sn[1], sn[2],
          minNormalDot,
          hit,
          maxPairDistance,
        )
      }
    }
    if (!paired) {
      score[i] = scoreCap
      continue
    }
    // Out of reach counts against the pose exactly as a miss does — a fit
    // that solves by sliding until only a handful of points still answer
    // must not be rewarded for the ones it abandoned.
    if (hit.distance > maxPairDistance) {
      score[i] = scoreCap
      continue
    }
    // A pair whose two normals still disagree is dropped. The facing search
    // filters on the face's own normal, and the pseudonormal of a seam it
    // hands back is the average of the faces meeting there, so this test can
    // still fire after it — and where the search was not used, it is the
    // only thing standing between a marked wall and the far side of it.
    if (facing && sn[0] * hit.nx + sn[1] * hit.ny + sn[2] * hit.nz < minNormalDot) {
      score[i] = scoreCap
      continue
    }
    cp[i * 3] = hit.px; cp[i * 3 + 1] = hit.py; cp[i * 3 + 2] = hit.pz
    cn[i * 3] = hit.nx; cn[i * 3 + 1] = hit.ny; cn[i * 3 + 2] = hit.nz
    dist[i] = hit.distance
    score[i] = hit.distance < scoreCap ? hit.distance : scoreCap
    ok[i] = 1
  }
}

/** Of the pairs that hold a freedom of the fit, this share at least lies
 *  within the scale the outlier cut is taken from — see heldScale. */
const HELD_SHARE = 0.1
/** A freedom held by less than this share of what holds the firmest one is
 *  not held at all: a plate's slide in its own plane, scanned without its rim. */
const HELD_AT_ALL = 1e-3

/**
 * The scale of the outlier cut, widened until every freedom of the fit has
 * pairs within it.
 *
 * The cut is a multiple of the median distance, and the median is a scale of
 * the pairs as a whole — but the fit's six freedoms are not held by the pairs
 * as a whole. A plate's two faces are most of its surface and hold three of
 * them: the height and the two tilts. Its rim, a few percent, holds the other
 * three. Point-to-plane seats the faces in a pass or two, the median drops to
 * what the faces read, and the rim — still a millimetre out — falls outside
 * the cut to the last pair. What is left says nothing about sliding in the
 * plane, so the fit stops there and reports a residual of nothing. Against a
 * scan's noise the cut stays wide enough for the rim to creep back in over
 * tens of passes; CAD against CAD it closes to the floor and the fit stalls
 * for good.
 *
 * So the scale is asked of every direction the pose can move in — any mix
 * of the three turns and three shifts, turns scaled by the pairs' radius to
 * stand beside shifts. A pair holds a direction by the square of its row of
 * the normal equations along it. Where the pairs within `scale` hold less
 * than HELD_SHARE of what all the pairs hold of some direction, the scale is
 * raised to the distance the nearest HELD_SHARE of that direction's hold lies
 * within. The direction held least is found, not assumed: on a plate the
 * slide along its length and the slide across it are held about alike, and
 * looked at one principal direction at a time a rim seated across the plate
 * hides one still out along it.
 *
 * Pairs that hold a direction no differently from the rest have half of it
 * within the median, so on a part whose surface faces every way this changes
 * nothing.
 */
function heldScale(pairs: PairArrays, n: number, scale: number): number {
  const { q, cn, dist, ok } = pairs
  let cx = 0, cy = 0, cz = 0
  let paired = 0
  let beyond = 0
  for (let i = 0; i < n; i++) {
    if (!ok[i]) continue
    cx += q[i * 3]; cy += q[i * 3 + 1]; cz += q[i * 3 + 2]
    paired++
    if (dist[i] > scale) beyond++
  }
  if (beyond === 0 || paired < 6) return scale
  cx /= paired; cy /= paired; cz /= paired
  let radius = 0
  for (let i = 0; i < n; i++) {
    if (!ok[i]) continue
    const x = q[i * 3] - cx, y = q[i * 3 + 1] - cy, z = q[i * 3 + 2] - cz
    radius += x * x + y * y + z * z
  }
  radius = Math.sqrt(radius / paired)
  if (!(radius > 0)) return scale

  const row = new Float64Array(6)
  const rowOf = (i: number): void => {
    const x = (q[i * 3] - cx) / radius, y = (q[i * 3 + 1] - cy) / radius, z = (q[i * 3 + 2] - cz) / radius
    const nx = cn[i * 3], ny = cn[i * 3 + 1], nz = cn[i * 3 + 2]
    row[0] = y * nz - z * ny
    row[1] = z * nx - x * nz
    row[2] = x * ny - y * nx
    row[3] = nx
    row[4] = ny
    row[5] = nz
  }
  // The hold of the pairs within the scale, and of the ones beyond it.
  const within = new Float64Array(36)
  const all = new Float64Array(36)
  for (let i = 0; i < n; i++) {
    if (!ok[i]) continue
    rowOf(i)
    const into = dist[i] > scale ? all : within
    for (let a = 0; a < 6; a++) for (let b = a; b < 6; b++) into[a * 6 + b] += row[a] * row[b]
  }
  for (let a = 0; a < 6; a++) {
    for (let b = a; b < 6; b++) {
      all[a * 6 + b] += within[a * 6 + b]
      all[b * 6 + a] = all[a * 6 + b]
      within[b * 6 + a] = within[a * 6 + b]
    }
  }

  // The freedoms that are held at all, each scaled so that every pair
  // together holds it by exactly one: in these coordinates the hold of the
  // pairs within the scale is a share, whichever way one looks.
  const { values, vectors } = symmetricEigenN(6, all)
  const basis: number[][] = []
  for (let j = 0; j < 6; j++) {
    if (!(values[j] > HELD_AT_ALL * values[5])) continue
    const s = 1 / Math.sqrt(values[j])
    basis.push(vectors[j].map((x) => x * s))
  }
  const k = basis.length
  if (k === 0) return scale

  let order: Uint32Array | null = null
  let taken = 0
  // Widening for one direction can leave another short, so it is asked again
  // — a few times at most, each one taking pairs in.
  for (let round = 0; round < 6; round++) {
    const share = new Float64Array(k * k)
    for (let a = 0; a < k; a++) {
      for (let b = a; b < k; b++) {
        let s = 0
        for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) s += basis[a][i] * within[i * 6 + j] * basis[b][j]
        share[a * k + b] = s
        share[b * k + a] = s
      }
    }
    // The directions the pairs within the scale hold least, and by how much.
    const least = symmetricEigenN(k, share)
    const starved: { along: Float64Array; short: number }[] = []
    for (let j = 0; j < k && least.values[j] < HELD_SHARE; j++) {
      const along = new Float64Array(6)
      for (let a = 0; a < k; a++) for (let i = 0; i < 6; i++) along[i] += least.vectors[j][a] * basis[a][i]
      starved.push({ along, short: HELD_SHARE - least.values[j] })
    }
    if (starved.length === 0) break

    // The pairs beyond the scale, the nearest first, taken in until each
    // starved direction has its share.
    if (!order) {
      order = new Uint32Array(beyond)
      let o = 0
      for (let i = 0; i < n; i++) if (ok[i] && dist[i] > scale) order[o++] = i
      order.sort((a, b) => dist[a] - dist[b])
    }
    if (taken >= order.length) break
    for (const { along, short } of starved) {
      let sum = 0
      for (let o = taken; o < order.length && sum < short; o++) {
        const i = order[o]
        rowOf(i)
        const c = row[0] * along[0] + row[1] * along[1] + row[2] * along[2] + row[3] * along[3] + row[4] * along[4] + row[5] * along[5]
        sum += c * c
        if (dist[i] > scale) scale = dist[i]
      }
    }
    for (; taken < order.length && dist[order[taken]] <= scale; taken++) {
      rowOf(order[taken])
      for (let a = 0; a < 6; a++) {
        for (let b = a; b < 6; b++) {
          within[a * 6 + b] += row[a] * row[b]
          within[b * 6 + a] = within[a * 6 + b]
        }
      }
    }
  }
  return scale
}

/**
 * Point-to-plane ICP fitting `samples` (scan frame) onto `surface` (nominal
 * frame), starting from `initial`.
 *
 * Point-to-plane rather than point-to-point because a scan slides freely along
 * the surface it is being matched to: penalising only the distance *across*
 * the surface lets the part shear into place in a handful of iterations where
 * point-to-point would crawl, and it is what makes a flat, feature-poor face
 * contribute nothing spurious to the rotation.
 *
 * The incremental rotation is taken about the centroid of the correspondences,
 * not the origin. With a part sitting 100 mm out, an origin-centred increment
 * couples rotation and translation so tightly that the 6×6 system is nearly
 * singular; centring it decouples them and the solve stays well conditioned.
 */
export function icp(
  surface: ClosestSurface,
  samples: ScanSamples,
  initial: Rigid,
  options: IcpOptions = {},
): IcpResult {
  return runSteps(icpSteps(surface, samples, initial, options))
}

/** The same fit, handed back a pass at a time — see steps.ts. The seam is at
 *  the top of the iteration, which is the only place the state is a plain
 *  transform and nothing is half-computed. */
export function* icpSteps(
  surface: ClosestSurface,
  samples: ScanSamples,
  initial: Rigid,
  options: IcpOptions = {},
): Steps<IcpResult> {
  const maxIterations = options.maxIterations ?? 60
  const rejectMedianFactor = options.rejectMedianFactor ?? 3
  const minNormalDot = options.minNormalDot ?? 0
  const maxPairDistance = options.maxPairDistance ?? Infinity
  const facingSearch =
    options.facingSearch === true &&
    samples.normals !== null &&
    minNormalDot > 0 &&
    Number.isFinite(maxPairDistance)
  const tolerance = options.tolerance ?? surface.bboxDiagonal * 1e-7
  const scoreCap = options.scoreCap ?? surface.bboxDiagonal * 0.05

  let transform = cloneRigid(initial)
  let best = cloneRigid(initial)
  let bestScore = Infinity
  let bestRms = Infinity
  let bestMean = Infinity
  let bestMatched = 0
  let iterations = 0
  let converged = false

  const n = samples.count
  // Helpers rebuild the reference from its triangles, so only a mesh goes to
  // them; a cloud is paired here.
  const session = surface instanceof NominalSurface ? (options.pool?.session(samples) ?? null) : null
  const arrays = session?.arrays ?? newPairArrays(n)
  // `ok` also says which pairs survived the outlier cut, so they drive the step.
  const { q, cp, cn, dist, ok, score: pairScore } = arrays
  const sorted = new Float64Array(n)
  const params: PairParams = { maxPairDistance, facingSearch, minNormalDot, scoreCap }
  const reuse = options.reuseFar
  const far = !session && reuse && reuse.near < maxPairDistance && reuse.slack > 0 ? newFarPairs(n, reuse.near, reuse.slack) : undefined

  // Normal equations for [ω, τ]: 6×6 and its right-hand side.
  const ata = new Float64Array(36)
  const atb = new Float64Array(6)
  const row = new Float64Array(6)

  for (let iter = 0; iter < maxIterations; iter++) {
    yield
    iterations = iter + 1

    // Every sample paired, here or by the helpers.
    if (session?.ready()) {
      yield session.pair(transform, params)
      if (!session.complete) pairRange(surface, samples, transform, params, arrays, 0, n)
    } else {
      pairRange(surface, samples, transform, params, arrays, 0, n, far)
    }
    let found = 0
    // Truncated mean distance over *every* sample, not just the ones that
    // survive the cut. Scoring the survivors alone is worse than useless: the
    // cut is a multiple of the median, so a pose that slides until only a
    // well-fitting patch still corresponds gets a *better* average from fewer
    // pairs, and the fit walks off the part chasing it. Capping the far ones
    // keeps outliers from dominating while still charging for every sample the
    // pose failed to place. Summed here in sample order, so the score does not
    // depend on how many helpers paired them.
    let scoreSum = 0
    for (let i = 0; i < n; i++) {
      scoreSum += pairScore[i]
      if (ok[i]) sorted[found++] = dist[i]
    }
    const score = scoreSum / n
    if (found < 3) break

    // Median-based cut-off, with a floor so a fit that has genuinely converged
    // to near-zero residual does not start rejecting its own good pairs.
    const head = sorted.subarray(0, found)
    head.sort()
    const median = head[found >> 1]
    const floor = surface.bboxDiagonal * 1e-5
    // The median, unless a freedom of the fit has too few of its pairs within
    // it — see heldScale. With the cut switched off there is nothing to widen.
    const typical = Number.isFinite(rejectMedianFactor) && options.holdEveryFreedom !== false
      ? heldScale(arrays, n, Math.max(median, floor / rejectMedianFactor))
      : median
    const cutoff = Math.max(typical * rejectMedianFactor, floor)

    let cx = 0, cy = 0, cz = 0
    let matched = 0
    let sumAbs = 0
    for (let i = 0; i < n; i++) {
      if (!ok[i]) continue
      if (dist[i] > cutoff) {
        ok[i] = 0
        continue
      }
      cx += q[i * 3]; cy += q[i * 3 + 1]; cz += q[i * 3 + 2]
      sumAbs += dist[i]
      matched++
    }
    if (matched < 6) break
    cx /= matched; cy /= matched; cz /= matched

    ata.fill(0)
    atb.fill(0)
    let sumSq = 0
    for (let i = 0; i < n; i++) {
      if (!ok[i]) continue
      const qx = q[i * 3] - cx, qy = q[i * 3 + 1] - cy, qz = q[i * 3 + 2] - cz
      const nx = cn[i * 3], ny = cn[i * 3 + 1], nz = cn[i * 3 + 2]
      // Signed distance across the surface — the quantity being driven to zero.
      const r =
        (q[i * 3] - cp[i * 3]) * nx +
        (q[i * 3 + 1] - cp[i * 3 + 1]) * ny +
        (q[i * 3 + 2] - cp[i * 3 + 2]) * nz
      sumSq += r * r
      // ∂r/∂ω = q × n, ∂r/∂τ = n
      row[0] = qy * nz - qz * ny
      row[1] = qz * nx - qx * nz
      row[2] = qx * ny - qy * nx
      row[3] = nx
      row[4] = ny
      row[5] = nz
      for (let a = 0; a < 6; a++) {
        atb[a] -= row[a] * r
        for (let b = a; b < 6; b++) ata[a * 6 + b] += row[a] * row[b]
      }
    }
    for (let a = 0; a < 6; a++) for (let b = 0; b < a; b++) ata[a * 6 + b] = ata[b * 6 + a]

    const meanDistance = sumAbs / matched
    const rms = Math.sqrt(sumSq / matched)
    options.onIteration?.(iterations, meanDistance, transform)

    // Score the pose just measured, not the one about to be made: this
    // is the only place a transform is evaluated, so keeping the best-scoring
    // one means a final bad step can never be what gets returned.
    if (score < bestScore) {
      bestScore = score
      bestRms = rms
      bestMean = meanDistance
      bestMatched = matched
      best = cloneRigid(transform)
    }

    // A touch of Levenberg damping on the diagonal. Point-to-plane goes
    // singular on a part with an unconstrained direction — a plate free to
    // slide in its own plane — and without this the solve would answer with an
    // arbitrarily large slide along it.
    let trace = 0
    for (let a = 0; a < 6; a++) trace += ata[a * 6 + a]
    const lambda = (trace / 6) * 1e-9 + 1e-12
    for (let a = 0; a < 6; a++) ata[a * 6 + a] += lambda

    const step = solveLinear(6, ata, atb)
    if (!step) break

    let omega: [number, number, number] = [step[0], step[1], step[2]]
    let tau: [number, number, number] = [step[3], step[4], step[5]]

    // Clamp a wild step rather than take it. Early iterations from a bad pose
    // can solve for half a turn, which lands somewhere unrelated.
    const angle = Math.hypot(omega[0], omega[1], omega[2])
    const shift = Math.hypot(tau[0], tau[1], tau[2])
    const maxAngle = 0.35
    const maxShift = surface.bboxDiagonal * 0.5
    const scale = Math.min(
      1,
      angle > maxAngle ? maxAngle / angle : 1,
      shift > maxShift ? maxShift / shift : 1,
    )
    if (scale < 1) {
      omega = [omega[0] * scale, omega[1] * scale, omega[2] * scale]
      tau = [tau[0] * scale, tau[1] * scale, tau[2] * scale]
    }

    // The increment is about the correspondence centroid, so lift it back to
    // the origin before composing: Δ = T(c) · Δ_local · T(−c).
    const local = rigidFromTwist(omega, tau)
    const rc = new Float64Array(3)
    rigidRotate(local, cx, cy, cz, rc)
    const delta: Rigid = {
      r: local.r,
      t: Float64Array.from([
        cx + local.t[0] - rc[0],
        cy + local.t[1] - rc[1],
        cz + local.t[2] - rc[2],
      ]),
    }
    transform = reorthonormalize(rigidCompose(delta, transform))

    // How far the step actually moved the part: the rotation swung about the
    // centroid over the part's radius, plus the translation.
    const moved =
      Math.hypot(omega[0], omega[1], omega[2]) * surface.bboxDiagonal * 0.5 +
      Math.hypot(tau[0], tau[1], tau[2])
    if (moved < tolerance) {
      converged = true
      break
    }
  }

  return {
    transform: best,
    iterations,
    rms: Number.isFinite(bestRms) ? bestRms : 0,
    meanDistance: Number.isFinite(bestMean) ? bestMean : 0,
    score: Number.isFinite(bestScore) ? bestScore : Infinity,
    matched: bestMatched,
    sampled: n,
    converged,
  }
}
