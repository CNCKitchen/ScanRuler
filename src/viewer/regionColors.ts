// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The vertex-colour compositor: who owns each vertex of the scan, and what
 * colour that leaves it.
 *
 * Pure bookkeeping over typed arrays — no three.js, no GPU. The layers, from
 * the bottom up: bare scan, element tints (owned regions, minus the hidden
 * ones), a measured field map when one is showing, and the preview region of a
 * pending auto-fit. The caller owns the actual colour buffer (it is the mesh's
 * colour attribute) and is responsible for flagging it dirty after any call
 * that touched it — every mutator returns whether it did.
 *
 * The hand-painted marking sits above all of that, but not in the colour
 * buffer: vertex colours are interpolated across every triangle, which blurs
 * the marking's border over a whole triangle ring. It lives in its own
 * one-byte-per-vertex mask (also the caller's, it is the mesh's paint
 * attribute), and the scan's shader thresholds it so that exactly the fully
 * marked triangles wear the tint — a border as sharp as the mesh itself. This
 * module only keeps the mask and its count; no colour ever moves for it.
 *
 * The element tints and the preview get the same border by the same trick,
 * with a second mask beside the colours (the mesh's tint attribute): one where
 * a vertex wears a colour of its own — an element's tint, the preview, a
 * measured map — and zero on bare scan. The shader thresholds it the same way
 * and shows the bare surface colour wherever a triangle is not tinted at all
 * three corners, so a region's border falls on triangle edges instead of
 * fading across the ring around it. A measured map sets it everywhere, which
 * is what leaves the map interpolated as a map should be. The mask moves with
 * the colours: whenever a call reports the colour buffer changed, the mask
 * needs uploading with it.
 */

export type Rgb = readonly [number, number, number]

/** Every field a compositor's state lives in — what exchange trades. */
const REGION_STATE = [
  'colors',
  'owner',
  'elementColors',
  'hiddenRegions',
  'fieldColors',
  'previewRegion',
  'previewRgb',
  'sparse',
  'fieldPainted',
  'paintMask',
  'count',
  'refs',
  'version',
  'copyOf',
  'tintMask',
  'scanVertices',
  'baseColor',
] as const

export class RegionColors {
  /** The mesh's own colour buffer, three bytes per vertex — written in place. */
  private colors: Uint8Array | null = null
  private owner: Int32Array | null = null
  /** Colour each element paints its region with, so a preview can be lifted
   *  off again without repainting the whole mesh. */
  private elementColors = new Map<number, Rgb>()
  /** Elements whose surface tint is switched off. Ownership stays recorded,
   *  so showing one again is a repaint, not a re-fit. */
  private hiddenRegions = new Set<number>()
  /** When set, the scan wears the deviation map and element painting is held
   *  in reserve — the owner/colour bookkeeping stays live underneath, so
   *  switching back restores the measured elements without re-fitting. */
  private fieldColors: Uint8Array | null = null
  private previewRegion: Uint32Array | null = null
  private previewRgb: Rgb = [255, 255, 255]
  /** A reading at some vertices only — a live map of the scan against a
   *  model: those vertices wear the map's
   *  colours, every other vertex is left as the layers below leave it. A
   *  layer above the element tints and below the preview region, put back
   *  on top by every repaint underneath it. */
  private sparse: { subset: Uint32Array; rgb: Uint8Array } | null = null
  /** Whether the colour buffer holds what `setFieldColors` last made of
   *  `fieldColors` and nothing has touched the layers since — so asking for
   *  the same field again would write the same bytes over themselves. Every
   *  call that records or paints a change to the layers puts it down. */
  private fieldPainted = false
  /** Hand-painted surface selection: one byte per drawn vertex — the scan's
   *  own and the copies sharp edges were split into, each for itself. The
   *  mesh's paint attribute, written in place and thresholded per triangle by
   *  the scan's shader: a triangle is marked when its three corners as drawn
   *  are. A copy is the same point on the other side of an edge, so the faces
   *  either side of a sharp edge are marked apart — a pocket's wall without
   *  the face it is sunk into, though they share every point of its rim. What
   *  is handed out of here is by the scan's own vertices again. */
  private paintMask: Uint8Array | null = null
  /** How many of the scan's own vertices the marking covers, or −1 while a
   *  gesture has moved the mask since they were counted. */
  private count = 0
  /** With shading copies: how many of each scan vertex's drawn vertices are
   *  marked — what lets a stroke keep the count as it lays corners down, one
   *  at a time, without going over the scan again. Null until the count is
   *  next taken over the whole mask; good whenever the count is. */
  private refs: Uint16Array | null = null
  /** Counts up whenever the mask changes — for a gesture to see whether it
   *  took anything. */
  private version = 0
  /** The scan vertex each drawn vertex past the scan's own is a copy of. */
  private copyOf: Uint32Array | null = null
  /** Which vertices wear a colour of their own rather than bare scan: one byte
   *  per vertex, the mesh's tint attribute — written in place alongside the
   *  colours, thresholded per triangle by the scan's shader. */
  private tintMask: Uint8Array | null = null
  /** How many of the buffers' entries are the scan's own vertices; the
   *  rest are shading copies, which nothing here is keyed by. */
  private scanVertices = 0

  constructor(private baseColor: Rgb) {}

  /** Repaint bare surface in a new colour — the viewport's colour scheme has
   *  been switched. Only the unowned, unmeasured vertices move: an element's
   *  tint and a measured map are readings, and a reading does not change colour
   *  because the stage did. Returns whether the colour buffer changed. */
  setBaseColor(rgb: Rgb): boolean {
    if (rgb.every((c, i) => c === this.baseColor[i])) return false
    this.baseColor = rgb
    this.fieldPainted = false
    if (!this.colors || this.fieldColors) return false
    this.repaintFromElements()
    return true
  }

  /** Whether a scan's buffers are attached — mirrors the life of the mesh. */
  get ready(): boolean {
    return this.owner !== null
  }

  /** Whether the scan wears a measured map: 'painted'; 'unfit' when one was
   *  handed over whose readings are not one a scan vertex, and the surface
   *  was left as the elements paint it; null with none. */
  get fieldState(): 'painted' | 'unfit' | null {
    if (!this.fieldColors) return null
    return this.colors && this.fieldColors.length === this.scanVertices * 3 ? 'painted' : 'unfit'
  }

  /** How many of the scan's vertices the marking currently covers: a point
   *  marked on either side of a sharp edge is one. */
  get paintCount(): number {
    if (this.count < 0) this.tally()
    return this.count
  }

  /** Count the marked points over the whole mask. */
  private tally(): void {
    const mask = this.paintMask
    const n = this.scanVertices
    let count = 0
    if (!mask) {
      this.refs = null
    } else if (!this.copyOf) {
      this.refs = null
      for (let v = 0; v < n && v < mask.length; v++) count += mask[v]
    } else {
      const refs = this.refs?.length === n ? this.refs.fill(0) : (this.refs = new Uint16Array(n))
      const last = Math.min(mask.length, n + this.copyOf.length)
      for (let v = 0; v < last; v++) if (mask[v] && refs[this.own(v)]++ === 0) count++
    }
    this.count = count
  }

  /** Moves whenever the marking does. */
  get paintVersion(): number {
    return this.version
  }

  /** The scan's own vertex behind a drawn one. */
  private own(v: number): number {
    return v < this.scanVertices ? v : this.copyOf![v - this.scanVertices]
  }

  /** Which of the scan's own vertices are marked, as drawn on any side of
   *  an edge, and how many. */
  private markedPoints(): { marked: Uint8Array; count: number } | null {
    const mask = this.paintMask
    if (!mask) return null
    const n = this.scanVertices
    const marked = mask.slice(0, n)
    const c = this.copyOf
    if (c) for (let k = 0; k < c.length && n + k < mask.length; k++) if (mask[n + k]) marked[c[k]] = 1
    let count = 0
    for (let v = 0; v < n; v++) count += marked[v]
    return { marked, count }
  }

  /** The marking has been moved: counted again when next asked. */
  private paintMoved(): void {
    this.count = -1
    this.version++
  }

  /** Adopt a new scan's colour, tint and paint buffers. Ownership, tints and
   *  marking all start empty — nothing measured on the old scan means anything
   *  on this one. */
  attach(colors: Uint8Array, paint: Uint8Array, tint: Uint8Array, scanVertices = colors.length / 3, copyOf: Uint32Array | null = null): void {
    this.colors = colors
    this.scanVertices = scanVertices
    this.copyOf = copyOf && copyOf.length > 0 ? copyOf : null
    this.owner = new Int32Array(colors.length / 3)
    this.elementColors.clear()
    this.hiddenRegions.clear()
    this.fieldColors = null
    this.fieldPainted = false
    this.previewRegion = null
    this.sparse = null
    this.paintMask = paint
    this.paintMask.fill(0)
    this.count = 0
    this.refs = null
    this.version++
    this.tintMask = tint
    this.tintMask.fill(0)
  }

  /** The same scan's buffers, laid out afresh — its shading copies changed
   *  (see core/geometry/crease.ts) and the arrays were remade around them.
   *  Ownership, tints and the marking all stand: they are keyed by the
   *  scan's own vertices, which the new arrays carry in the same order. The
   *  caller has already copied what the old arrays held for those. The
   *  marking is laid on the new copies by its points: every point marked on
   *  any side of an edge is marked on all of them, the copies being others. */
  rebind(colors: Uint8Array, paint: Uint8Array, tint: Uint8Array, scanVertices = colors.length / 3, copyOf: Uint32Array | null = null): void {
    const marked = this.markedPoints()
    this.colors = colors
    this.scanVertices = scanVertices
    this.copyOf = copyOf && copyOf.length > 0 ? copyOf : null
    this.paintMask = paint
    if (marked) {
      const n = Math.min(marked.marked.length, scanVertices)
      paint.fill(0)
      paint.set(marked.marked.subarray(0, n))
      this.levelPaint()
      this.paintMoved()
    }
    this.tintMask = tint
    // The arrays are new: whatever they hold was copied, not painted.
    this.fieldPainted = false
  }

  /** Trade everything with another compositor: its buffers, its ownership,
   *  its layers, its marking. The viewport shows the edited copy of the scan
   *  in the scan's place this way — see SceneManager.showEdited — without
   *  the marking tools, which hold this compositor, having to be told. */
  exchange(other: RegionColors): void {
    const a = this as unknown as Record<string, unknown>
    const b = other as unknown as Record<string, unknown>
    for (const key of REGION_STATE) {
      const t = a[key]
      a[key] = b[key]
      b[key] = t
    }
  }

  /** Drop everything with the mesh it belonged to. */
  detach(): void {
    this.colors = null
    this.owner = null
    this.elementColors.clear()
    this.hiddenRegions.clear()
    this.fieldColors = null
    this.fieldPainted = false
    this.previewRegion = null
    this.sparse = null
    this.paintMask = null
    this.copyOf = null
    this.count = 0
    this.refs = null
    this.version++
    this.tintMask = null
  }

  /** What a vertex should be coloured when no overlay sits on it: the measured
   *  map where one is showing, otherwise its element's tint, otherwise bare
   *  scan — what lifting a preview hands the surface back to. */
  baseColorOf(v: number): Rgb {
    const field = this.fieldColors
    if (field) return [field[v * 3], field[v * 3 + 1], field[v * 3 + 2]]
    const id = this.owner ? this.owner[v] : 0
    if (id > 0 && !this.hiddenRegions.has(id))
      return this.elementColors.get(id) ?? this.baseColor
    return this.baseColor
  }

  /** Give an element its region, tinted in its colour. Replaces whatever the
   *  element owned before. Returns whether the colour buffer changed. */
  applyRegion(elementId: number, rgb: Rgb, region: Uint32Array): boolean {
    if (!this.colors || !this.owner) return false
    this.fieldPainted = false
    const cleared = this.clearElement(elementId)
    this.elementColors.set(elementId, rgb)
    for (let i = 0; i < region.length; i++) this.owner[region[i]] = elementId
    // While a deviation map is on the surface it owns every vertex colour; the
    // ownership recorded above is enough to repaint on the way back. The same
    // goes for an element that is currently hidden.
    if (this.fieldColors || this.hiddenRegions.has(elementId)) return cleared
    const arr = this.colors
    const tint = this.tintMask!
    for (let i = 0; i < region.length; i++) {
      const v = region[i]
      arr[v * 3] = rgb[0]
      arr[v * 3 + 1] = rgb[1]
      arr[v * 3 + 2] = rgb[2]
      tint[v] = 1
    }
    this.paintOverlays()
    return true
  }

  /** Take an element's region away and hand the surface back to bare scan. */
  clearElement(elementId: number): boolean {
    if (!this.colors || !this.owner) return false
    this.fieldPainted = false
    this.elementColors.delete(elementId)
    this.hiddenRegions.delete(elementId)
    const arr = this.colors
    const tint = this.tintMask!
    const paint = this.fieldColors === null
    for (let v = 0; v < this.owner.length; v++) {
      if (this.owner[v] !== elementId) continue
      this.owner[v] = 0
      if (!paint) continue
      arr[v * 3] = this.baseColor[0]
      arr[v * 3 + 1] = this.baseColor[1]
      arr[v * 3 + 2] = this.baseColor[2]
      tint[v] = 0
    }
    if (!paint) return false
    this.paintOverlays()
    return true
  }

  clearAllRegions(): boolean {
    if (!this.colors || !this.owner) return false
    this.fieldPainted = false
    this.owner.fill(0)
    this.elementColors.clear()
    this.hiddenRegions.clear()
    this.previewRegion = null
    if (this.fieldColors) return false
    const arr = this.colors
    for (let v = 0; v < this.owner.length; v++) {
      arr[v * 3] = this.baseColor[0]
      arr[v * 3 + 1] = this.baseColor[1]
      arr[v * 3 + 2] = this.baseColor[2]
    }
    this.tintMask!.fill(0)
    return true
  }

  /** Tint the surfaces a pending fit is using, in the colour the element will
   *  get once it is created. Unlike applyRegion this takes no ownership, so
   *  lifting the preview restores whatever was underneath. */
  setPreviewRegion(region: Uint32Array | null, rgb?: Rgb): boolean {
    if (!this.colors || !this.owner || this.fieldColors) return false
    this.fieldPainted = false
    if (rgb) this.previewRgb = rgb
    const arr = this.colors
    const tint = this.tintMask!
    if (this.previewRegion) {
      for (let i = 0; i < this.previewRegion.length; i++) {
        const v = this.previewRegion[i]
        const c = this.baseColorOf(v)
        arr[v * 3] = c[0]
        arr[v * 3 + 1] = c[1]
        arr[v * 3 + 2] = c[2]
        tint[v] = this.visibleOwnerAt(v) === null ? 0 : 1
      }
    }
    this.previewRegion = region
    this.paintOverlays()
    return true
  }

  /** Paint the scan from a measured map — deviation, wall thickness — or pass
   *  null to hand the surface back to the element colours. Returns whether the
   *  colour buffer was there to paint. A map is a reading at every vertex, so
   *  it tints every vertex: no triangle falls under the shader's threshold and
   *  the map stays the smooth interpolation it is meant to be.
   *
   *  The same field asked for again, with the layers untouched since, is
   *  already what the buffer holds: nothing is written and false comes back,
   *  so the caller uploads nothing. A field whose colours were repainted into
   *  the same array since — `repainted` — is a different field that happens to
   *  share it, and is laid on again. */
  setFieldColors(field: Uint8Array | null, repainted = false): boolean {
    if (!repainted && this.fieldPainted && field === this.fieldColors) return false
    this.fieldColors = field
    this.fieldPainted = false
    if (!this.colors) return false
    // A map is a reading per vertex of the scan, and the buffer may run on
    // past those with the copies sharp edges were split into for shading
    // (core/geometry/crease.ts) — which the scene brings level with their
    // vertices by itself. Held to the buffer's whole length, a map on a
    // part exported from CAD was taken for another scan's and never drawn.
    if (field && field.length === this.scanVertices * 3) {
      this.colors.set(field)
      this.tintMask!.fill(1)
      this.paintOverlays()
    } else this.repaintFromElements()
    this.fieldPainted = true
    return true
  }

  /** Lay a reading on some vertices only — `rgb` three bytes per entry of
   *  `subset` — or pass null to lift it. The vertices not in the subset
   *  keep their colour; the ones that were in the last subset and are not
   *  in this one get theirs back. Returns whether the colour buffer
   *  changed. Under a full map the layer is recorded and waits, as the
   *  element tints do. */
  setSparseField(subset: Uint32Array | null, rgb: Uint8Array | null): boolean {
    const next = subset && rgb && rgb.length === subset.length * 3 ? { subset, rgb } : null
    if (!next && !this.sparse) return false
    this.sparse = next
    this.fieldPainted = false
    if (!this.colors || this.fieldColors) return false
    this.repaintFromElements()
    return true
  }

  /** Switch the surface tint of the given elements off (and everyone else's
   *  back on). Cheap enough to run on every visibility toggle. Returns whether
   *  the colour buffer changed — false includes "recorded, but a map owns the
   *  surface right now". */
  setHiddenRegions(ids: readonly number[]): boolean {
    const next = new Set(ids)
    if (next.size === this.hiddenRegions.size && ids.every((id) => this.hiddenRegions.has(id)))
      return false
    this.hiddenRegions = next
    this.fieldPainted = false
    if (!this.colors || this.fieldColors) return false
    this.repaintFromElements()
    return true
  }

  /** Rebuild every vertex's colour (and whether it is a tint) from the
   *  ownership records, then put the overlays back on top. */
  repaintFromElements(): void {
    if (!this.colors || !this.owner) return
    this.fieldPainted = false
    const arr = this.colors
    const tint = this.tintMask!
    for (let v = 0; v < this.owner.length; v++) {
      const id = this.owner[v]
      const own = (!this.hiddenRegions.has(id) && this.elementColors.get(id)) || null
      const c = own ?? this.baseColor
      arr[v * 3] = c[0]
      arr[v * 3 + 1] = c[1]
      arr[v * 3 + 2] = c[2]
      tint[v] = own ? 1 : 0
    }
    this.paintOverlays()
  }

  /** The element a vertex belongs to as far as picking is concerned: hidden
   *  elements and stale owners without a colour do not count. */
  visibleOwnerAt(v: number): number | null {
    const id = this.owner ? this.owner[v] : 0
    return id > 0 && !this.hiddenRegions.has(id) && this.elementColors.has(id) ? id : null
  }

  /** The layers that sit above the element tints: the sparse map, then the
   *  preview region of a pending auto-fit. (The marking sits above these
   *  too, but in its own mask — a repaint underneath cannot rub it out.) */
  private paintOverlays(): void {
    const arr = this.colors
    if (!arr) return
    const tint = this.tintMask!
    if (this.sparse) {
      const { subset, rgb } = this.sparse
      for (let i = 0; i < subset.length; i++) {
        const v = subset[i]
        if (v * 3 + 2 >= arr.length) continue
        arr[v * 3] = rgb[i * 3]
        arr[v * 3 + 1] = rgb[i * 3 + 1]
        arr[v * 3 + 2] = rgb[i * 3 + 2]
        tint[v] = 1
      }
    }
    if (!this.previewRegion) return
    for (let i = 0; i < this.previewRegion.length; i++) {
      const v = this.previewRegion[i]
      arr[v * 3] = this.previewRgb[0]
      arr[v * 3 + 1] = this.previewRgb[1]
      arr[v * 3 + 2] = this.previewRgb[2]
      tint[v] = 1
    }
  }

  // ---- the marking layer ---------------------------------------------------

  /** Lay the marking on one vertex as drawn — a corner of a triangle, by
   *  the index the triangle names it with — or take it off. Every gesture
   *  goes through here, a triangle's three corners at a time. The colour
   *  buffer is never touched: the tint is the shader's, so rubbing out has
   *  nothing to restore. */
  markVertex(v: number, erase: boolean): void {
    const mask = this.paintMask
    if (!mask || mask[v] === (erase ? 0 : 1)) return
    mask[v] = erase ? 0 : 1
    this.version++
    if (this.count < 0) return
    if (!this.copyOf) {
      this.count += erase ? -1 : 1
      return
    }
    // The point is counted once, on however many sides of its edges.
    const refs = this.refs
    const o = v < this.scanVertices ? v : this.copyOf[v - this.scanVertices]
    if (!refs || o === undefined) this.count = -1
    else if (erase) {
      if (--refs[o] === 0) this.count--
    } else if (refs[o]++ === 0) this.count++
  }

  /** Every copy as its vertex is: a marking handed in by the scan's own
   *  vertices is on every side of every edge. */
  private levelPaint(): void {
    const mask = this.paintMask
    const c = this.copyOf
    if (!mask || !c) return
    const n = this.scanVertices
    for (let k = 0; k < c.length && n + k < mask.length; k++) mask[n + k] = mask[c[k]]
  }

  /** The vertices marked so far, as the fitter wants them: the scan's own,
   *  each once, marked on whichever side of an edge. */
  paintedVertices(): Uint32Array {
    const points = this.markedPoints()
    if (!points || points.count === 0) return new Uint32Array(0)
    const out = new Uint32Array(points.count)
    let w = 0
    for (let v = 0; v < points.marked.length; v++) if (points.marked[v]) out[w++] = v
    return out
  }

  /** The triangles marked whole — all three corners as drawn — exactly what
   *  shows marked: three of the scan's own vertices each, wound as drawn.
   *  For what takes triangles and not points: by its points alone a
   *  triangle of the face beside a sharp edge would count as marked once
   *  all its corners lay on that edge. By corners and not by number: the
   *  index drawn is not in the scan's order once a tree was built over it.
   *  `triangles` is the render index. */
  paintedTriangles(triangles: ArrayLike<number>): Uint32Array {
    const mask = this.paintMask
    if (!mask) return new Uint32Array(0)
    let n = 0
    for (let i = 0; i + 2 < triangles.length; i += 3) {
      if (mask[triangles[i]] && mask[triangles[i + 1]] && mask[triangles[i + 2]]) n++
    }
    const out = new Uint32Array(n * 3)
    let w = 0
    for (let i = 0; i + 2 < triangles.length; i += 3) {
      const a = triangles[i], b = triangles[i + 1], c = triangles[i + 2]
      if (!mask[a] || !mask[b] || !mask[c]) continue
      out[w++] = this.own(a)
      out[w++] = this.own(b)
      out[w++] = this.own(c)
    }
    return out
  }

  /** Put a marking back on the part wholesale, by the scan's own vertices —
   *  the surface an element was measured on, when that element is re-opened
   *  for editing. On every side of every edge: a list of points does not
   *  say which. */
  setPaintedVertices(vertices: Uint32Array): boolean {
    const mask = this.paintMask
    if (!mask) return false
    mask.fill(0)
    let marked = 0
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i]
      if (v >= this.scanVertices || mask[v]) continue
      mask[v] = 1
      marked++
    }
    this.levelPaint()
    this.count = this.copyOf ? -1 : marked
    this.version++
    return true
  }

  /**
   * Turn the marking inside out: every corner of the surface that was bare
   * is marked, and every one that was marked is bare.
   *
   * Corner by corner, so inverting twice is exactly where it started. A
   * triangle shows as marked only with all three corners marked, so the row
   * along the border — some corners in, some out — shows bare both ways, and
   * that is the side to err on: what is marked after never overlaps what was
   * marked before. A piece marked to keep comes away whole once the rest is
   * inverted and deleted; a fixture marked and inverted to fit on the rest is
   * not fitted even at its edge. (Taking the corners of every bare triangle
   * instead would close the row up, but hands the far side of it — the
   * marked triangles whose corners all lie on the border — to the new
   * marking as well.)
   *
   * Only points on a triangle are marked: a loose point is not surface, and
   * the fit would take it. `triangles` is the render index.
   * Returns whether there was a mask to turn — what tells the caller the
   * paint attribute needs an upload.
   */
  invertPaint(triangles: ArrayLike<number>): boolean {
    const mask = this.paintMask
    if (!mask) return false
    const next = new Uint8Array(mask.length)
    for (let i = 0; i < triangles.length; i++) {
      const r = triangles[i]
      next[r] = mask[r] ? 0 : 1
    }
    mask.set(next)
    this.paintMoved()
    return true
  }

  /**
   * Take the marking one row of triangles further out, or (`by` −1) one row
   * back in.
   *
   * Out: every triangle that shares a point with a triangle marked whole is
   * marked whole. In: every marked triangle that shares a point with one
   * not marked whole is rubbed out. A point is the scan's own vertex, the
   * same on every side of a sharp edge, so a row goes round an edge: from
   * the floor of a pocket out to its walls, and from there to the face it is
   * sunk into. What is marked is the corners as drawn, on the row's side of
   * the edge only — so the walls come without that face, and a step back in
   * leaves the floor.
   *
   * Within one smooth face the marking is still its corners: a triangle
   * whose three come to be marked is marked, whether the row reached it or
   * not. `triangles` is the render index. Returns whether the marking
   * changed.
   */
  growPaint(triangles: ArrayLike<number>, by: 1 | -1): boolean {
    const mask = this.paintMask
    if (!mask) return false
    const out = by > 0
    // Out: the points of the triangles marked whole. In: those of the
    // triangles that are not.
    const points = new Uint8Array(this.scanVertices)
    let whole = 0
    for (let i = 0; i + 2 < triangles.length; i += 3) {
      const a = triangles[i], b = triangles[i + 1], c = triangles[i + 2]
      const marked = mask[a] && mask[b] && mask[c]
      if (marked) whole++
      if (out ? marked : !marked) points[this.own(a)] = points[this.own(b)] = points[this.own(c)] = 1
    }
    let changed = false
    if (out) {
      if (whole === 0) return false
      for (let i = 0; i + 2 < triangles.length; i += 3) {
        const a = triangles[i], b = triangles[i + 1], c = triangles[i + 2]
        if (!points[this.own(a)] && !points[this.own(b)] && !points[this.own(c)]) continue
        if (mask[a] && mask[b] && mask[c]) continue
        mask[a] = mask[b] = mask[c] = 1
        changed = true
      }
    } else {
      for (let i = 0; i < triangles.length; i++) {
        const r = triangles[i]
        if (!mask[r] || !points[this.own(r)]) continue
        mask[r] = 0
        changed = true
      }
    }
    if (changed) this.paintMoved()
    return changed
  }

  /** Rub out the whole marking. Returns whether there was one to rub out —
   *  what tells the caller the paint attribute needs an upload. */
  clearPaint(): boolean {
    const had = this.paintCount > 0
    this.paintMask?.fill(0)
    this.count = 0
    this.refs?.fill(0)
    if (had) this.version++
    return had
  }
}
