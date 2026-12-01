// SPDX-License-Identifier: AGPL-3.0-only
// Meshes for the guided fits: a hollow cup, a plate with a hole.
import { mulberry32 } from '../src/core/fit/ransac'
import { gaussian } from './helpers'

type P3 = [number, number, number]

/** A grid of points as a triangle soup, each quad split in two; `flip`
 *  reverses the winding. */
function gridSoup(out: number[], grid: P3[][], wrap: boolean, flip: boolean): void {
  for (let i = 0; i + 1 < grid.length; i++) {
    const n = grid[i].length
    for (let j = 0; j < (wrap ? n : n - 1); j++) {
      const j2 = (j + 1) % n
      const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j2], d = grid[i][j2]
      if (flip) out.push(...a, ...c, ...b, ...a, ...d, ...c)
      else out.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  }
}

/** A hollow hemispherical cup, open at the top: outside R `outer`, inside R
 *  `inner`, a flat rim at z = 0 between them. */
export function cupMesh(inner: number, outer: number, noise = 0.004): Float32Array {
  const rand = mulberry32(5)
  const PHI = 72
  const TH = 28
  const jitter = (r: number, rim: boolean) => (rim ? r : r + gaussian(rand) * noise)
  const shell = (R: number): P3[][] => {
    const rows: P3[][] = []
    for (let i = 0; i <= TH; i++) {
      const th = (i / TH) * (Math.PI / 2)
      const row: P3[] = []
      for (let j = 0; j < PHI; j++) {
        const ph = (j / PHI) * 2 * Math.PI
        const r = jitter(R, i === TH)
        row.push([r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph), i === TH ? 0 : -r * Math.cos(th)])
      }
      rows.push(row)
    }
    return rows
  }
  const tris: number[] = []
  gridSoup(tris, shell(outer), true, true)
  gridSoup(tris, shell(inner), true, false)
  const rim: P3[][] = []
  for (let i = 0; i <= 6; i++) {
    const rho = inner + ((outer - inner) * i) / 6
    rim.push(Array.from({ length: PHI }, (_, j): P3 => [rho * Math.cos((j / PHI) * 2 * Math.PI), rho * Math.sin((j / PHI) * 2 * Math.PI), 0]))
  }
  gridSoup(tris, rim, true, false)
  return Float32Array.from(tris)
}

/** A square plate, side `side`, `t` thick about z = 0, with a round hole of
 *  radius `r` through its middle along z. */
export function platedHole(r: number, side: number, t: number, noise = 0.004): Float32Array {
  const rand = mulberry32(9)
  const PHI = 64
  const RINGS = 10
  const half = side / 2
  const edge = (ph: number) => half / Math.max(Math.abs(Math.cos(ph)), Math.abs(Math.sin(ph)))
  const face = (z: number): P3[][] => {
    const rows: P3[][] = []
    for (let i = 0; i <= RINGS; i++) {
      rows.push(
        Array.from({ length: PHI }, (_, j): P3 => {
          const ph = (j / PHI) * 2 * Math.PI
          const rho = r + ((edge(ph) - r) * i) / RINGS
          return [rho * Math.cos(ph), rho * Math.sin(ph), z]
        }),
      )
    }
    return rows
  }
  const wall = (rad: (ph: number) => number, wobble: boolean): P3[][] => {
    const rows: P3[][] = []
    const STEPS = 8
    for (let i = 0; i <= STEPS; i++) {
      const z = -t / 2 + (t * i) / STEPS
      const end = i === 0 || i === STEPS
      rows.push(
        Array.from({ length: PHI }, (_, j): P3 => {
          const ph = (j / PHI) * 2 * Math.PI
          const rho = rad(ph) + (wobble && !end ? gaussian(rand) * noise : 0)
          return [rho * Math.cos(ph), rho * Math.sin(ph), z]
        }),
      )
    }
    return rows
  }
  const tris: number[] = []
  gridSoup(tris, face(t / 2), true, false)
  gridSoup(tris, face(-t / 2), true, true)
  gridSoup(tris, wall(() => r, true), true, false)
  gridSoup(tris, wall(edge, false), true, true)
  return Float32Array.from(tris)
}

/** A block `side` square with a bore down z from its top face at z = 0:
 *  radius `r1` for `l1`, then radius `r2` for `l2` — a bore stepping wider
 *  below a flange, `offset` moving the wider one's axis along x. With
 *  `plug`, a solid that thick closes the bore at the step instead, capped
 *  flat on both sides, as a wrapped scan leaves a hole it did not see
 *  through. `taper` runs the step as a cone that long down the bore rather
 *  than a flat shoulder — a cast step's draft, which a region grows into.
 *  Radial noise on the bore walls. */
export function steppedBore(o: { r1: number; l1: number; r2: number; l2: number; noise?: number; offset?: number; plug?: number; taper?: number; side?: number }): Float32Array {
  const rand = mulberry32(13)
  const PHI = 144
  const RINGS = 12
  const noise = o.noise ?? 0.004
  const off = o.offset ?? 0
  const plug = o.plug ?? 0
  const half = (o.side ?? 30) / 2
  const z1 = -o.l1
  const z2 = z1 - (plug || (o.taper ?? 0))
  const z3 = z2 - o.l2
  const ang = (j: number) => (j / PHI) * 2 * Math.PI
  const edge = (j: number): [number, number] => {
    const ph = ang(j)
    const rho = half / Math.max(Math.abs(Math.cos(ph)), Math.abs(Math.sin(ph)))
    return [rho * Math.cos(ph), rho * Math.sin(ph)]
  }
  const circle = (cx: number, r: number) => (j: number): [number, number] => [cx + r * Math.cos(ang(j)), r * Math.sin(ang(j))]
  /** Rings from one loop to another at one height. */
  const between = (from: (j: number) => [number, number], to: (j: number) => [number, number], z: number, rings: number): P3[][] =>
    Array.from({ length: rings + 1 }, (_, i) =>
      Array.from({ length: PHI }, (_, j): P3 => {
        const a = from(j), b = to(j)
        return [a[0] + ((b[0] - a[0]) * i) / rings, a[1] + ((b[1] - a[1]) * i) / rings, z]
      }),
    )
  /** A wall down a loop from one height to another, rows `dz` apart. */
  const wall = (loop: (j: number) => [number, number], cx: number, top: number, bottom: number, wobble: boolean): P3[][] => {
    const rows = Math.max(1, Math.round((top - bottom) / 0.25))
    return Array.from({ length: rows + 1 }, (_, i) => {
      const z = top + ((bottom - top) * i) / rows
      const end = i === 0 || i === rows
      return Array.from({ length: PHI }, (_, j): P3 => {
        const [x, y] = loop(j)
        const k = wobble && !end ? 1 + (gaussian(rand) * noise) / Math.hypot(x - cx, y) : 1
        return [cx + (x - cx) * k, y * k, z]
      })
    })
  }
  const upper = circle(0, o.r1)
  const lower = circle(off, o.r2)
  const centre = (cx: number) => () => [cx, 0] as [number, number]
  const tris: number[] = []
  gridSoup(tris, between(upper, edge, 0, RINGS), true, false)
  gridSoup(tris, wall(upper, 0, 0, z1, true), true, false)
  if (plug > 0) {
    gridSoup(tris, between(upper, centre(0), z1, 8), true, true)
    gridSoup(tris, between(lower, centre(off), z2, 8), true, false)
  } else if (o.taper) {
    // Down the cone, the loop moving from the narrow one to the wide one.
    const rows = Math.max(2, Math.round(o.taper / 0.25))
    gridSoup(
      tris,
      Array.from({ length: rows + 1 }, (_, i) =>
        Array.from({ length: PHI }, (_, j): P3 => {
          const a = upper(j), b = lower(j)
          const f = i / rows
          const end = i === 0 || i === rows
          const [x, y] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
          const cx = off * f
          const k = end ? 1 : 1 + (gaussian(rand) * noise) / Math.hypot(x - cx, y)
          return [cx + (x - cx) * k, y * k, z1 + (z2 - z1) * f]
        }),
      ),
      true,
      false,
    )
  } else {
    gridSoup(tris, between(upper, lower, z1, 2), true, true)
  }
  gridSoup(tris, wall(lower, off, z2, z3, true), true, false)
  gridSoup(tris, between(lower, edge, z3, RINGS), true, true)
  gridSoup(tris, wall(edge, 0, 0, z3, false), true, true)
  return Float32Array.from(tris)
}

/** A boss standing on a dome, as a fitting is welded onto a tank's end: a
 *  sphere of radius `domeR` round (0, 0, −domeR), and on it, where its
 *  normal leans `footDeg` off z toward +x, a boss `height` tall along an
 *  axis tilted `tiltDeg` off z (toward +x and a little +y), capped flat. Its
 *  section is a circle of radius `r`, or with `flats` a polygon of that many
 *  sides `r` from the axis to each flat's middle, its corners rounded to
 *  `cornerR`. A `flare` widens the boss toward its foot, by `rise` at the
 *  dome and nothing `over` up it — a weld's toe. Noise on every vertex, `noise` along each coordinate, the
 *  same for a position wherever it repeats so the seams weld. Returns the
 *  soup with the boss's axis and the point where it meets the dome. */
export function domeBoss(o: { r: number; tiltDeg: number; footDeg: number; domeR: number; height: number; noise: number; flats?: number; cornerR?: number; flare?: { rise: number; over: number } }): { soup: Float32Array; axis: P3; foot: P3 } {
  const rad = Math.PI / 180
  const S: P3 = [0, 0, -o.domeR]
  const foot: P3 = [o.domeR * Math.sin(o.footDeg * rad), 0, -o.domeR + o.domeR * Math.cos(o.footDeg * rad)]
  const tilt = o.tiltDeg * rad
  const toward = 30 * rad
  const a: P3 = [Math.sin(tilt) * Math.cos(toward), Math.sin(tilt) * Math.sin(toward), Math.cos(tilt)]
  const ul = Math.hypot(a[2], a[0])
  const u: P3 = [a[2] / ul, 0, -a[0] / ul]
  const v: P3 = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]]
  const PHI = 240
  const ang = (j: number) => (j / PHI) * 2 * Math.PI
  /** The section's distance from the axis at an angle: the circle, or the
   *  rounded polygon found along the ray by bisection. */
  const section = (th: number): number => {
    const k = o.flats
    if (!k) return o.r
    const rc = o.cornerR ?? 0
    const inner = o.r - rc
    const corner = inner / Math.cos(Math.PI / k)
    // Distance from the inner polygon, outside it: to the nearest of its sides.
    const off = (x: number, y: number) => {
      let best = Infinity
      for (let i = 0; i < k; i++) {
        const p0 = [corner * Math.cos(((2 * i - 1) * Math.PI) / k), corner * Math.sin(((2 * i - 1) * Math.PI) / k)]
        const p1 = [corner * Math.cos(((2 * i + 1) * Math.PI) / k), corner * Math.sin(((2 * i + 1) * Math.PI) / k)]
        const ex = p1[0] - p0[0], ey = p1[1] - p0[1]
        const s = Math.max(0, Math.min(1, ((x - p0[0]) * ex + (y - p0[1]) * ey) / (ex * ex + ey * ey)))
        best = Math.min(best, Math.hypot(x - p0[0] - s * ex, y - p0[1] - s * ey))
      }
      return best
    }
    let lo = inner, hi = corner + rc + 1
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2
      if (off(m * Math.cos(th), m * Math.sin(th)) < rc) lo = m
      else hi = m
    }
    return (lo + hi) / 2
  }
  const at = (rho: number, th: number, t: number): P3 =>
    [0, 1, 2].map((k) => foot[k] + rho * (Math.cos(th) * u[k] + Math.sin(th) * v[k]) + t * a[k]) as P3
  /** Along the axis from the foot to the dome, at a distance from the axis. */
  const onDome = (rho: number, th: number) => {
    const q = at(rho, th, 0)
    const w = [q[0] - S[0], q[1] - S[1], q[2] - S[2]]
    const b = w[0] * a[0] + w[1] * a[1] + w[2] * a[2]
    const c = w[0] ** 2 + w[1] ** 2 + w[2] ** 2 - o.domeR ** 2
    return -b + Math.sqrt(b * b - c)
  }
  const rows = Math.round(o.height / 0.25)
  const rise = o.flare?.rise ?? 0
  const over = o.flare?.over ?? 1
  const wall: P3[][] = Array.from({ length: rows + 1 }, (_, i) =>
    Array.from({ length: PHI }, (_, j) => {
      const foot = section(ang(j)) + rise
      const t0 = onDome(foot, ang(j))
      const t = i === rows ? o.height : t0 + ((o.height - t0) * i) / rows
      const rho = i === 0 ? foot : section(ang(j)) + rise * Math.max(0, 1 - (t - t0) / over) ** 2
      return at(rho, ang(j), t)
    }),
  )
  const RINGS = 32
  const cap: P3[][] = Array.from({ length: RINGS + 1 }, (_, k) => Array.from({ length: PHI }, (_, j) => at(section(ang(j)) * (1 - k / RINGS), ang(j), o.height)))
  const DOME = 50
  const dome: P3[][] = Array.from({ length: DOME + 1 }, (_, k) =>
    Array.from({ length: PHI }, (_, j) => {
      const rho = section(ang(j)) + rise + k * 0.3
      return at(rho, ang(j), onDome(rho, ang(j)))
    }),
  )
  const tris: number[] = []
  gridSoup(tris, wall, true, false)
  gridSoup(tris, cap, true, false)
  gridSoup(tris, dome, true, true)
  const soup = Float32Array.from(tris)
  for (let i = 0; i < soup.length; i += 3) {
    const h = Math.abs(Math.sin(soup[i] * 12.9898 + soup[i + 1] * 78.233 + soup[i + 2] * 37.719) * 43758.5453)
    const rand = mulberry32(Math.floor((h - Math.floor(h)) * 2 ** 31))
    for (let k = 0; k < 3; k++) soup[i + k] += gaussian(rand) * o.noise
  }
  return { soup, axis: a, foot }
}
