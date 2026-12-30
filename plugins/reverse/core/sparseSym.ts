// SPDX-License-Identifier: AGPL-3.0-only
// Symmetric sparse matrices for the sketch solver: the normal equations of a
// sketch couple a piece only to the pieces its relations name, so an outline
// of a thousand pieces is a band once its unknowns are put in order round the
// outline — and a band factors in time linear in its length. The dense solve
// it stands in for was cubic: 1732 pieces of a shadow took a minute.
//
// Reverse Cuthill–McKee orders the unknowns so that coupled ones sit close;
// the matrix is then held as a skyline (each row from its first non-zero to
// the diagonal), which a Cholesky or LDLᵀ factor fills no further.

/** The pattern and values of a symmetric matrix, its lower triangle held as
 *  a skyline in the order `perm` puts the unknowns. */
export interface Skyline {
  n: number
  /** perm[k] is the unknown at position k; inv[i] the position of unknown i. */
  perm: Int32Array
  inv: Int32Array
  /** The first column held in each row (position order). */
  first: Int32Array
  /** Where each row's run starts in `val`; the row's diagonal is at
   *  start[i] + (i − first[i]). */
  start: Int32Array
  val: Float64Array
}

/** Neighbours of each unknown: those it shares a block with. */
export type Adjacency = readonly (readonly number[])[]

/** Reverse Cuthill–McKee: a breadth-first walk from a far corner of each
 *  connected part, the fewest neighbours first, read backwards. */
export function rcmOrder(n: number, adj: Adjacency): Int32Array {
  const order: number[] = []
  const seen = new Uint8Array(n)
  const degree = (i: number) => adj[i].length
  // A start of low degree at the far end of its part: walk out twice from
  // any node, taking the last one reached, as the pseudo-peripheral search
  // does — enough on an outline, which is a loop or a chain.
  const far = (from: number): number => {
    const dist = new Int32Array(n).fill(-1)
    const queue = [from]
    dist[from] = 0
    let last = from
    for (let h = 0; h < queue.length; h++) {
      const v = queue[h]
      if (dist[v] > dist[last] || (dist[v] === dist[last] && degree(v) < degree(last))) last = v
      for (const w of adj[v]) if (dist[w] < 0) {
        dist[w] = dist[v] + 1
        queue.push(w)
      }
    }
    return last
  }
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue
    const root = far(far(s))
    const queue = [root]
    seen[root] = 1
    for (let h = 0; h < queue.length; h++) {
      const v = queue[h]
      order.push(v)
      const next = adj[v].filter((w) => !seen[w]).sort((a, b) => degree(a) - degree(b))
      for (const w of next) {
        seen[w] = 1
        queue.push(w)
      }
    }
  }
  order.reverse()
  return Int32Array.from(order)
}

/** The skyline for this pattern: where each row begins, how much room it
 *  takes. Its values start at zero. `limit` is the most entries held; past
 *  it the answer is null — the pattern does not band. */
export function skylineOf(n: number, adj: Adjacency, limit: number): Skyline | null {
  const perm = rcmOrder(n, adj)
  const inv = new Int32Array(n)
  for (let k = 0; k < n; k++) inv[perm[k]] = k
  const first = new Int32Array(n)
  for (let k = 0; k < n; k++) {
    let f = k
    for (const w of adj[perm[k]]) f = Math.min(f, inv[w])
    first[k] = f
  }
  const start = new Int32Array(n + 1)
  for (let k = 0; k < n; k++) {
    start[k + 1] = start[k] + (k - first[k] + 1)
    if (start[k + 1] > limit) return null
  }
  return { n, perm, inv, first, start, val: new Float64Array(start[n]) }
}

/** The index of entry (i, j) — positions, i ≥ j ≥ first[i] — in `val`. */
export function slot(s: Skyline, i: number, j: number): number {
  return s.start[i] + (j - s.first[i])
}

/** Cholesky in place over the skyline: A = L Lᵀ. False when a pivot is not
 *  positive — the matrix is short of definite. */
export function skylineCholesky(s: Skyline): boolean {
  const { n, first, start, val } = s
  for (let i = 0; i < n; i++) {
    const fi = first[i]
    const si = start[i] - fi
    for (let j = fi; j < i; j++) {
      const fj = first[j]
      const sj = start[j] - fj
      let sum = val[si + j]
      for (let k = Math.max(fi, fj); k < j; k++) sum -= val[si + k] * val[sj + k]
      val[si + j] = sum / val[sj + j]
    }
    let d = val[si + i]
    for (let k = fi; k < i; k++) d -= val[si + k] * val[si + k]
    if (!(d > 0) || !Number.isFinite(d)) return false
    val[si + i] = Math.sqrt(d)
  }
  return true
}

/** Solves L Lᵀ y = b after skylineCholesky, b and the answer in the
 *  unknowns' own order. */
export function skylineSolve(s: Skyline, b: ArrayLike<number>): Float64Array {
  const { n, perm, first, start, val } = s
  const y = new Float64Array(n)
  for (let k = 0; k < n; k++) y[k] = b[perm[k]]
  for (let i = 0; i < n; i++) {
    const si = start[i] - first[i]
    let sum = y[i]
    for (let k = first[i]; k < i; k++) sum -= val[si + k] * y[k]
    y[i] = sum / val[si + i]
  }
  for (let i = n - 1; i >= 0; i--) {
    const si = start[i] - first[i]
    y[i] /= val[si + i]
    const yi = y[i]
    for (let k = first[i]; k < i; k++) y[k] -= val[si + k] * yi
  }
  const out = new Float64Array(n)
  for (let k = 0; k < n; k++) out[perm[k]] = y[k]
  return out
}

/** How many pivots of an LDLᵀ factor in place come out under `tol` — taken
 *  as zero and their rows and columns let go, so each counts one equation
 *  that says nothing the others do not. The rank deficiency of a symmetric
 *  positive semi-definite matrix, as its zero eigenvalues count it. */
export function skylineZeroPivots(s: Skyline, tol: number): number {
  const { n, first, start, val } = s
  const d = new Float64Array(n)
  const zero = new Uint8Array(n)
  let count = 0
  for (let i = 0; i < n; i++) {
    const fi = first[i]
    const si = start[i] - fi
    // val holds L below the diagonal (unit diagonal) once a row is done.
    for (let j = fi; j < i; j++) {
      if (zero[j]) {
        val[si + j] = 0
        continue
      }
      const fj = first[j]
      const sj = start[j] - fj
      let sum = val[si + j]
      for (let k = Math.max(fi, fj); k < j; k++) sum -= val[si + k] * d[k] * val[sj + k]
      val[si + j] = sum / d[j]
    }
    let di = val[si + i]
    for (let k = fi; k < i; k++) di -= val[si + k] * val[si + k] * d[k]
    if (!(di > tol)) {
      zero[i] = 1
      d[i] = 0
      count++
    } else d[i] = di
  }
  return count
}
