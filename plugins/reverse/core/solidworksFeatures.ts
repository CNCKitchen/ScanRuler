// SPDX-License-Identifier: AGPL-3.0-only
// The feature list as a SolidWorks macro: each sketch drawn again on the
// plane it lies on, with the relations and dimensions SolidWorks can hold,
// and the extrudes, revolves, rounds, chamfers, holes and mirrors made from
// them as SolidWorks' own features — so the part arrives with its tree and
// not as a dumb solid. What cannot be said in SolidWorks' terms stops the
// translation there: the macro opens the exported STEP bodies instead and
// says from which feature on.
//
// Where a sketch's own frame lands in SolidWorks is not ours to choose: the
// sketch's X on a plane is SolidWorks' pick, and a plane through three
// points faces whichever way SolidWorks makes it. So nothing here assumes
// it. Every point is given in the part's frame (turned Y up when asked, in
// metres), and the macro carries it into the open sketch through the
// sketch's own ModelToSketchTransform; the side an extrude goes and the
// axis a horizontal relation is read on are decided there too, from the
// same transform. A point that does not land on the sketch plane stops the
// step rather than drawing a profile somewhere else.
//
// Relations and dimensions are added only where they hold already: the
// sketch is solved, so each one should change nothing. A dimension is read
// back before it is kept — one SolidWorks places as another kind (a
// horizontal where the line is aligned, a radius where a diameter was
// meant) measures something else, and is taken out again rather than
// driving the sketch to it. One that cannot be added is counted, never
// forced: a sketch with its geometry right and a relation short is a sketch
// to finish in SolidWorks; a sketch moved by a relation is a wrong part.

import { strToU8, zipSync } from 'fflate'
import { featureName, lit, useSketchPointSelection, m, macroBytes, type MacroStep, pt, rad, SolidWorksMacro, str, toSolidWorks } from '../../../src/core/solidworks'
import type { Vec2 } from '../../../src/core/flat/types'
import type { SectionFrame } from '../../../src/core/section/frame'
import type { Vec3 } from '../../../src/core/types'
import { addScaled, cross, dot, normalize, sub } from '../../../src/core/vec'
import type { BuildStep, PlaneGeometry, ResolveContext } from './buildSteps'
import type { FeatureResult } from './buildTypes'
import { type ExtrudeFeature, type Feature, FULL_TURN_DEG, type RevolveFeature, type SketchFeature } from './features'
import { liftPoint } from './profiles'
import { loopGeometry, matchRegions, mergeRegions, pointInPolygon, type ProfilePiece2, type Region, regionsByPick } from './regions'
import { resolveFeatures } from './resolve'
import { anchorPoint, type Anchor, arcPoint, type Constraint, isDimension, type Sketch, type SketchEntity } from './sketch'

/** Vertices this close are one: the region graph's own snap (regions.ts). */
const SNAP_MM = 2e-3

/** How far apart the three points a reference plane is laid through are. */
const PLANE_POINTS_MM = 10

/** What the translation did with one feature. */
export interface SolidWorksRow {
  feature: string
  kind: Feature['kind']
  /** What it became in SolidWorks, for a feature translated. */
  as?: string
  /** Why not, for one that was not. */
  why?: string
}

export interface SolidWorksInput {
  /** The features the build runs, in order. */
  features: readonly Feature[]
  ctx: ResolveContext
  regionsOf: (sketch: SketchFeature) => Region[]
  /** What the last build said of each feature: one that failed is left
   *  out, as the build left it out; a round's and a chamfer's edges are
   *  read from it. */
  results?: Readonly<Record<number, FeatureResult>>
  upY: boolean
  /** The STEP file of the bodies the macro opens where it stops, written
   *  beside it. */
  stepName: string
  /** The bodies' volume, mm³ — what the macro holds the part against. */
  volume: number | null
  /** The volume of the solid bodies written to the STEP file, mm³, where
   *  that is not all of them (hidden ones left out): what the bodies the
   *  macro opens on a fallback are held against. Absent: `volume`. */
  stepVolume?: number | null
  title?: string
}

export interface SolidWorksTranslation {
  macro: string
  translated: SolidWorksRow[]
  untranslated: SolidWorksRow[]
  /** The first feature not translated, where the macro opens the STEP
   *  bodies in its place; null when every feature came over. */
  fallbackAt: string | null
  macroSteps: number
}

/** A feature that cannot be translated, and why. */
class Untranslatable extends Error {}
function refuse(why: string): never {
  throw new Untranslatable(why)
}

/** A plane as the macro selects it: one of SolidWorks' three, or a
 *  reference plane the macro made, by its variable. */
type PlaneHandle = { std: 0 | 1 | 2 } | { ref: string }

/** A sketch drawn in the macro: its feature's variable, its transform's,
 *  and its pieces' array. */
interface DrawnSketch {
  feature: string
  xf: string
  entities: string
  frame: SectionFrame
  /** Whether a feature has taken it as its profile already. */
  used: boolean
}

/** One piece of a sketch as the macro draws it, in sheet millimetres. */
type Piece =
  | { kind: 'line'; id: number; a: Vec2; b: Vec2; construction?: boolean; centerline?: boolean }
  | { kind: 'arc'; id: number; a: Vec2; m: Vec2; b: Vec2; construction?: boolean }
  | { kind: 'circle'; id: number; c: Vec2; r: number; construction?: boolean }
  | { kind: 'point'; id: number; p: Vec2; construction?: boolean }

/**
 * The macro and what came over. Features are taken in order; a suppressed
 * one is skipped as the build skips it, and one the build failed on is
 * left out as the build left it out. The first that cannot be translated
 * ends the translation: the macro opens the STEP bodies, and that feature
 * and every one after it are listed with why.
 */
export function solidWorksFeatures(input: SolidWorksInput): SolidWorksTranslation {
  const w = new Writer(input)
  return w.run()
}

class Writer {
  private readonly macro: SolidWorksMacro
  readonly upY: boolean
  /** The steps written so far — the macro's once the translation ends, so
   *  a feature found untranslatable half way takes its own back. */
  private readonly steps: MacroStep[] = []
  /** The planes made, each with the step it was made in. */
  private readonly planes = new Map<string, { handle: PlaneHandle; at: number }>()
  private readonly sketches = new Map<number, DrawnSketch>()
  private readonly translated: SolidWorksRow[] = []
  private readonly untranslated: SolidWorksRow[] = []
  /** The features that made a solid body so far: a feature that works on
   *  one body is SolidWorks' alike only while there is one. */
  private readonly makers = new Set<number>()
  private serial = 0

  constructor(private readonly input: SolidWorksInput) {
    this.upY = input.upY
    this.macro = new SolidWorksMacro(input.title ?? 'ScanRuler - the Reverse engineer feature tree')
    // CRLF inside each helper too, as the rest of the file.
    for (const [name, code] of HELPERS) this.macro.helper(name, code.replace(/\r?\n/g, '\r\n'))
    useSketchPointSelection(this.macro)
    this.macro.note('Every length is in metres and every angle in radians, as the SolidWorks API takes them.')
    this.macro.note(`Coordinates are ScanRuler's${this.upY ? ', turned Y up (ScanRuler Z is SolidWorks Y)' : ', not turned (ScanRuler Z is SolidWorks Z)'}.`)
  }

  run(): SolidWorksTranslation {
    const { features, ctx, regionsOf, results } = this.input
    const steps = new Map<number, BuildStep>()
    for (const s of resolveFeatures(features, ctx, regionsOf)) steps.set(s.id, s)
    this.prepare()
    let fallbackAt: string | null = null
    for (const f of features) {
      if (f.suppressed) continue
      if (fallbackAt !== null) {
        this.untranslated.push({ feature: f.name, kind: f.kind, why: `after ${fallbackAt}, which the STEP bodies stand in for` })
        continue
      }
      const step = steps.get(f.id)
      if (f.kind !== 'sketch' && (step?.kind === 'failed' || results?.[f.id]?.status === 'failed')) {
        this.untranslated.push({ feature: f.name, kind: f.kind, why: 'it did not build in ScanRuler, so the bodies are without it too' })
        continue
      }
      const mark = this.steps.length
      try {
        const as = this.feature(f, step)
        this.translated.push({ feature: f.name, kind: f.kind, as })
      } catch (e) {
        // Anything else a feature throws — a degenerate direction, a region
        // gone missing — is no reason to lose the export: the STEP bodies
        // stand in for it as they do for a feature that is not written.
        const why = e instanceof Untranslatable ? e.message : `it could not be written (${e instanceof Error ? e.message : String(e)})`
        this.drop(mark)
        this.untranslated.push({ feature: f.name, kind: f.kind, why })
        // A sketch that cannot be drawn changes no body: what is made from
        // it stops the translation, if anything is.
        if (f.kind !== 'sketch') fallbackAt = f.name
      }
    }
    // Before the fallback: opening the STEP makes it the active document,
    // and the sketches to hide are in this part.
    this.hideLoose()
    if (fallbackAt !== null) this.fallback(fallbackAt)
    this.check(fallbackAt)
    for (const s of this.steps) this.macro.step(s.label, s.lines, s.housekeeping)
    return {
      macro: this.macro.text(),
      translated: this.translated,
      untranslated: this.untranslated,
      fallbackAt,
      macroSteps: this.macro.stepCount,
    }
  }

  // ---- the macro's frame ---------------------------------------------------

  /** Steps a feature wrote before it was found untranslatable are taken
   *  back, and the planes made in them: the macro builds nothing of a
   *  feature it does not finish. */
  private drop(count: number): void {
    this.steps.length = count
    for (const [key, p] of this.planes) if (p.at >= count) this.planes.delete(key)
  }

  private step(label: string, lines: string[], housekeeping = false): void {
    this.steps.push(housekeeping ? { label, lines, housekeeping } : { label, lines })
  }

  private prepare(): void {
    this.step('Prepare', [
      'Dim miss As Long, junk As Long',
      'Dim notes As String',
      'Dim flip As Boolean',
      'Dim d1 As Double, d2 As Double, v As Double',
      'Dim q0 As Object, q1 As Object, q2 As Object',
      'Dim fb As Object',
      'Dim fbErr As Long',
      'Dim dimPref As Boolean',
      'notes = ""',
      'Set fb = Nothing',
      // A dimension added while this is on opens SolidWorks' Modify box and
      // waits for a click; the setting is put back in Finish.
      'dimPref = swApp.GetUserPreferenceToggle(10) \' 10 = swInputDimValOnCreate',
      'swApp.SetUserPreferenceToggle 10, False',
    ], true)
  }

  /** A point of a sketch, sheet millimetres, as three metre literals in
   *  SolidWorks' frame. */
  at(frame: SectionFrame, p: Vec2): string {
    return pt(liftPoint(frame, p), this.upY)
  }

  /** A direction in SolidWorks' frame, three plain literals. */
  dir(d: Vec3): string {
    const q = toSolidWorks(d, this.upY)
    return `${lit(q[0])}, ${lit(q[1])}, ${lit(q[2])}`
  }

  private name(n: string): string {
    return str(featureName(n))
  }
  // ---- planes --------------------------------------------------------------

  /** The plane a frame lies on, made in the macro when it is not one of
   *  SolidWorks' three. A frame square to a coordinate axis at zero is
   *  that plane (Front, Top or Right, whichever it is once turned); any
   *  other is a reference plane through three points of its own, kept in
   *  a hidden 3D sketch. Planes alike are made once. */
  private plane(frame: Pick<SectionFrame, 'origin' | 'normal'> & Partial<Pick<SectionFrame, 'basisU' | 'basisV'>>, label: string): PlaneHandle {
    const n0 = normalize(frame.normal)
    if (!n0) refuse('its plane has no direction')
    const n = toSolidWorks(n0!, this.upY)
    const o = toSolidWorks(frame.origin, this.upY)
    // SolidWorks' Front, Top and Right planes stand on its Z, Y and X.
    const std: [0 | 1 | 2, number][] = [
      [0, 2],
      [1, 1],
      [2, 0],
    ]
    for (const [index, k] of std) {
      if (Math.abs(Math.abs(n[k]) - 1) < 1e-12 && Math.abs(o[k]) < 1e-9) return { std: index }
    }
    // One plane however its normal points: the sign made the same.
    let big = 0
    for (let k = 1; k < 3; k++) if (Math.abs(n[k]) > Math.abs(n[big])) big = k
    const s = n[big] < 0 ? -1 : 1
    const key = [...n.map((x) => x * s), dot(o, n) * s].map((x) => x.toFixed(9)).join(',')
    const known = this.planes.get(key)
    if (known) return known.handle
    const u = frame.basisU ?? anyPerpendicular(n0!)
    const v = frame.basisV ?? cross(n0!, u)
    const p0 = frame.origin
    const p1 = addScaled(frame.origin, u, PLANE_POINTS_MM)
    const p2 = addScaled(frame.origin, v, PLANE_POINTS_MM)
    const ref = `pl${++this.serial}`
    const at = this.steps.length
    this.step(`Plane for ${label}`, [
      'EndSketch',
      `Dim ${ref} As Object`,
      'Part.SketchManager.Insert3DSketch True',
      'Part.SketchManager.AddToDB = True',
      `Set q0 = Part.SketchManager.CreatePoint(${pt(p0, this.upY)})`,
      `Set q1 = Part.SketchManager.CreatePoint(${pt(p1, this.upY)})`,
      `Set q2 = Part.SketchManager.CreatePoint(${pt(p2, this.upY)})`,
      'Part.SketchManager.AddToDB = False',
      'Part.SketchManager.Insert3DSketch True',
      'Set feat = Part.FeatureByPositionReverse(0)',
      `NameAs feat, ${this.name(`Points of ${label}`)}`,
      'Part.ClearSelection2 True',
      // The points as the closed sketch holds them, not as they were made:
      // those may no longer select once the sketch is shut.
      'Need SelectSketchPoints(feat), "the points of the plane were not selected"',
      `Need Not Part.FeatureManager.InsertRefPlane(4, 0, 4, 0, 4, 0) Is Nothing, "the plane was not made" ' 4 = swRefPlaneReferenceConstraint_Coincident, for each point`,
      // InsertRefPlane answers a RefPlane, which has no Select2 or Name: the
      // feature is what later steps select and name.
      `Set ${ref} = Part.FeatureByPositionReverse(0)`,
      `NameAs ${ref}, ${this.name(`Plane of ${label}`)}`,
      'HideFeature feat',
      `Set feat = ${ref}`,
    ])
    const handle = { ref }
    this.planes.set(key, { handle, at })
    return handle
  }

  /** The expression that selects a plane, with a selection mark. */
  private selectPlane(p: PlaneHandle, append: boolean, mark: number): string {
    return 'std' in p ? `StdPlane(${p.std}).Select2(${append ? 'True' : 'False'}, ${mark})` : `${p.ref}.Select2(${append ? 'True' : 'False'}, ${mark})`
  }

  // ---- sketches ------------------------------------------------------------

  /**
   * A sketch drawn on its plane: the pieces, then the relations and
   * dimensions given, then closed and named. `merges` are the ends drawn
   * apart that are one point — merged so the profile is closed. Returns
   * what the features on it select it by.
   */
  private sketch(label: string, frame: SectionFrame, pieces: readonly Piece[], extra: (d: DrawnSketch) => string[] = () => [], joined: readonly Join[] = []): DrawnSketch {
    const plane = this.plane(frame, label)
    const k = ++this.serial
    const d: DrawnSketch = { feature: `sk${k}`, xf: `xf${k}`, entities: `e${k}`, frame, used: false }
    const top = Math.max(0, ...pieces.map((p) => p.id))
    const lines = [
      'EndSketch',
      `Dim ${d.feature} As Object, ${d.xf} As Object`,
      `Dim ${d.entities}() As Object`,
      `ReDim ${d.entities}(${top})`,
      'Part.ClearSelection2 True',
      `Need ${this.selectPlane(plane, false, 0)}, "the sketch plane was not selected"`,
      'Part.SketchManager.InsertSketch True',
      'Need Not Part.SketchManager.ActiveSketch Is Nothing, "no sketch was opened"',
      `Set ${d.xf} = Part.SketchManager.ActiveSketch.ModelToSketchTransform`,
      // Drawn straight into the sketch: no snapping to what is near, and no
      // relation SolidWorks would guess on its own.
      'Part.SketchManager.AddToDB = True',
    ]
    const e = (id: number) => `${d.entities}(${id})`
    for (const p of pieces) {
      switch (p.kind) {
        case 'line':
          lines.push(p.centerline ? `Set ${e(p.id)} = SkCenterLine(${d.xf}, ${this.at(frame, p.a)}, ${this.at(frame, p.b)})` : `Set ${e(p.id)} = SkLine(${d.xf}, ${this.at(frame, p.a)}, ${this.at(frame, p.b)})`)
          break
        case 'arc':
          lines.push(`Set ${e(p.id)} = SkArc(${d.xf}, ${this.at(frame, p.a)}, ${this.at(frame, p.b)}, ${this.at(frame, p.m)})`)
          break
        case 'circle':
          lines.push(`Set ${e(p.id)} = SkCircle(${d.xf}, ${this.at(frame, p.c)}, ${m(p.r)})`)
          break
        case 'point':
          lines.push(`Set ${e(p.id)} = SkPoint(${d.xf}, ${this.at(frame, p.p)})`)
          break
      }
      if (p.construction && !(p.kind === 'line' && p.centerline)) lines.push(`${e(p.id)}.ConstructionGeometry = True`)
    }
    lines.push('Part.SketchManager.AddToDB = False')
    // Ends that are one point, merged: a profile closes on its ends.
    for (const [a, b] of endMerges(pieces).filter(([a, b]) => !isJoined(joined, a, b))) lines.push(`junk = RelOn("sgMERGEPOINTS", EndOf(${e(a.id)}, ${d.xf}, ${this.at(frame, a.p)}), EndOf(${e(b.id)}, ${d.xf}, ${this.at(frame, b.p)}), Nothing)`)
    lines.push(
      ...extra(d),
      'Part.ClearSelection2 True',
      'Part.SketchManager.InsertSketch True',
      `Set ${d.feature} = Part.FeatureByPositionReverse(0)`,
      `Need ${d.feature}.GetTypeName2 = "ProfileFeature", "the sketch was not closed"`,
      `NameAs ${d.feature}, ${this.name(label)}`,
      `Set feat = ${d.feature}`,
    )
    this.step(`Sketch ${label}`, lines)
    return d
  }

  /** A ScanRuler sketch drawn as it is, with its relations and dimensions. */
  private userSketch(f: SketchFeature): string {
    const spline = f.sketch.entities.find((e) => e.kind === 'spline' && !e.construction)
    if (spline) refuse('it has a spline: the curve SolidWorks draws through the same points is not this one')
    const pieces = f.sketch.entities.flatMap((e) => piecesOf(e))
    if (pieces.length === 0) refuse('it has nothing SolidWorks draws')
    const drawn = new Map(f.sketch.entities.filter((e) => e.kind !== 'spline').map((e) => [e.id, e]))
    let total = 0
    // The ends a coincidence joins are merged by it, not twice — by the
    // corner it holds, not by the pair of pieces: a line and an arc that
    // meet at both ends with a coincidence on one corner still have the
    // other corner merged, or the profile stays open in SolidWorks.
    const joined: Join[] = f.sketch.constraints.flatMap((c) => {
      if (c.kind !== 'coincident') return []
      const ep = drawn.get(c.p.entity)
      return ep ? [{ ids: [c.p.entity, c.q.entity] as [number, number], p: anchorPoint(ep, c.p.at) }] : []
    })
    const d = this.sketch(f.name, f.frame, pieces, (d) => {
      const out = relationLines(this, f.sketch, drawn, d)
      total = out.total
      return [
        'miss = 0',
        ...out.lines,
        `If miss > 0 Then notes = notes & Chr(10) & "- " & ${this.name(f.name)} & ": " & miss & " of ${out.total} relations and dimensions not added"`,
      ]
    }, joined)
    this.sketches.set(f.id, d)
    return total > 0 ? `a sketch with ${total} relation${total === 1 ? '' : 's'} and dimension${total === 1 ? '' : 's'}` : 'a sketch'
  }

  /** A sketch of the regions a feature picked, alone: where the sketch
   *  itself would give SolidWorks other regions, or is taken already. On
   *  the sketch's plane, or moved along its normal by `shift`. */
  private profileSketch(f: { name: string }, sketch: SketchFeature, regions: readonly Region[], shift = 0, axis?: { a: Vec2; b: Vec2 }): DrawnSketch {
    const loops = mergeRegions(regions, sketch.sketch).flatMap((r) => [r.outer, ...r.holes])
    const pieces: Piece[] = []
    const vertices: Vec2[][] = []
    for (const loop of loops) {
      const own: Vec2[] = []
      for (const g of loopGeometry(loop, sketch.sketch)) {
        const p = pieceOfProfile(g, pieces.length + 1)
        pieces.push(p)
        if (p.kind === 'line' || p.kind === 'arc') own.push(p.a, p.b)
      }
      vertices.push(own)
    }
    // Two loops touching at a point make a profile SolidWorks reads as one
    // crossing itself.
    for (let i = 0; i < vertices.length; i++)
      for (let j = i + 1; j < vertices.length; j++)
        if (vertices[i].some((p) => vertices[j].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= SNAP_MM))) refuse('its profiles touch at a corner')
    if (axis) pieces.push({ kind: 'line', id: pieces.length + 1, a: axis.a, b: axis.b, construction: true, centerline: true })
    const frame = shift ? { ...sketch.frame, origin: addScaled(sketch.frame.origin, sketch.frame.normal, shift) } : sketch.frame
    return this.sketch(`${f.name} profile`, frame, pieces)
  }

  // ---- features ------------------------------------------------------------

  private feature(f: Feature, step: BuildStep | undefined): string {
    switch (f.kind) {
      case 'sketch':
        return this.userSketch(f)
      case 'extrude':
        return this.extrude(f, step)
      case 'revolve':
        return this.revolve(f, step)
      case 'fillet':
        return this.round(f, step)
      case 'chamfer':
        return this.round(f, step)
      case 'hole':
        return this.hole(f, step)
      case 'mirror':
        return this.mirror(f, step)
      default:
        return refuse(WHY_NOT[f.kind] ?? `SolidWorks has no feature this ${f.kind} is written as yet`)
    }
  }

  /** The regions a feature picked, as the build takes them. */
  private picked(f: ExtrudeFeature | RevolveFeature, sketch: SketchFeature): Region[] {
    const regions = this.input.regionsOf(sketch)
    const given = f.regionPick && f.regionPick.keys.length === f.regions.length && f.regionPick.keys.every((k) => f.regions.includes(k)) ? regionsByPick(f.regionPick.given, regions) : null
    const picked = given ?? matchRegions(f.regions, regions)
    if (picked.length === 0) refuse('its profile is not found in the sketch')
    return picked
  }

  /** The sketch a feature's profile is drawn in: the ScanRuler sketch
   *  itself where SolidWorks takes the same regions from it untold and no
   *  feature has taken it yet, else a sketch of the picked regions alone. */
  private profile(f: ExtrudeFeature, sketch: SketchFeature, shift: number): DrawnSketch {
    const regions = this.picked(f, sketch)
    const drawn = this.sketches.get(sketch.id)
    if (!drawn) refuse(`its sketch, ${sketch.name}, is not in the macro`)
    if (shift === 0 && !drawn!.used) {
      const whole = defaultRegions(sketch.sketch, this.input.regionsOf(sketch))
      if (whole && whole.size === regions.length && regions.every((r) => whole.has(r.key))) {
        drawn!.used = true
        return drawn!
      }
    }
    const own = this.profileSketch(f, sketch, regions, shift)
    own.used = true
    return own
  }

  /** Whether a feature that works on one body works on the one SolidWorks
   *  part body there is — a cut there cuts every body, a selection takes
   *  the body there is. */
  private oneBody(): void {
    // The bodies made so far, not the finished part's: a mirror that makes
    // a body of its own, or a later feature that adds one, does not make
    // an earlier hole or mirror one on several. The macro checks the count
    // again in SolidWorks where it selects the body.
    if (this.makers.size > 1) refuse('it works on one body of several, and SolidWorks would work on all of them')
  }

  private extrude(f: ExtrudeFeature, step: BuildStep | undefined): string {
    if (!step || step.kind !== 'extrude') return refuse('it did not resolve')
    if (step.faceProfile) refuse('it pulls a face of a body, not a sketch')
    if (step.along) refuse('it is swept askew of its sketch plane')
    if (Math.abs(step.draftDeg) > 1e-9) refuse('it has a taper')
    const sketch = this.input.features.find((x): x is SketchFeature => x.kind === 'sketch' && x.id === f.sketchId)
    if (!sketch) refuse('its sketch is gone')
    const n = normalize(step.dir)!
    const along = (p: number | PlaneGeometry): number => {
      if (typeof p === 'number') return p
      const pn = normalize(p.normal)
      if (!pn || Math.abs(Math.abs(dot(pn, n)) - 1) > 1e-9) refuse('it ends on a plane at an angle to its sketch')
      return dot(sub(p.origin, step.origin), n)
    }
    const cut = step.op === 'cut'
    let lo: number
    let hi: number
    let through: 'one' | null = null
    let sense = 1
    const until = step.until
    if (until) {
      if (until.kind !== 'last') refuse('it ends on what it meets on the part, which SolidWorks would find another way')
      if (!cut) refuse('it runs to the far end of a body, which SolidWorks has for a cut only')
      if (until.against !== 'all') this.oneBody()
      lo = hi = zeroed(along(step.from))
      through = 'one'
      sense = until.reverse ? -1 : 1
    } else {
      const a = along(step.from)
      const b = along(step.to)
      // A typed zero is the sketch plane itself.
      lo = zeroed(Math.min(a, b))
      hi = zeroed(Math.max(a, b))
      if (!(hi - lo > 1e-9)) refuse('it has no length')
    }
    if (step.target !== undefined && step.op !== 'new') this.oneBody()
    // The profile at the sketch plane, or moved to where the extrusion
    // starts when it starts off the plane: a blind length from there.
    const shift = through ? lo : lo > 0 ? lo : hi < 0 ? hi : 0
    const d = this.profile(f, sketch!, shift)
    const nn = this.dir(n)
    const merge = step.op === 'join' ? 'True' : 'False'
    const lines = ['EndSketch', 'Part.ClearSelection2 True', `Need ${d.feature}.Select2(False, 0), "the sketch was not selected"`]
    const call = (sd: boolean, dirExpr: string, t1: number, t2: number, d1: string, d2: string) =>
      cut
        ? `Set feat = Part.FeatureManager.FeatureCut4(${sd ? 'True' : 'False'}, False, ${dirExpr}, ${t1}, ${t2}, ${d1}, ${d2}, False, False, False, False, 0, 0, False, False, False, False, False, True, True, True, True, False, 0, 0, False, False)`
        : `Set feat = Part.FeatureManager.FeatureExtrusion3(${sd ? 'True' : 'False'}, False, ${dirExpr}, ${t1}, ${t2}, ${d1}, ${d2}, False, False, False, False, 0, 0, False, False, False, False, ${merge}, True, True, 0, 0, False)`
    let as: string
    if (through) {
      lines.push(`flip = SkDir(${d.xf}, ${nn}) * ${sense} < 0`, call(true, 'flip', 1, 0, '0', '0'), "' 1 = swEndCondThroughAll")
      as = 'a cut through all'
    } else if (shift !== 0 || lo === 0 || hi === 0) {
      // One way from the plane: along the normal from lo, against it to hi.
      const length = hi - lo
      const way = lo >= 0 ? 1 : -1
      lines.push(`flip = SkDir(${d.xf}, ${nn}) * ${way} < 0`, call(true, 'flip', 0, 0, m(length), '0'), "' 0 = swEndCondBlind")
      as = `${cut ? 'a cut' : 'an extrude'}, blind`
    } else if (Math.abs(hi + lo) < 1e-9) {
      lines.push(call(true, 'False', 6, 0, m(hi - lo), '0'), "' 6 = swEndCondMidPlane")
      as = `${cut ? 'a cut' : 'an extrude'}, mid plane`
    } else {
      // Both ways, unequal: direction 1 is the sketch's own normal, which
      // may face either way of ScanRuler's.
      lines.push(`If SkDir(${d.xf}, ${nn}) > 0 Then`, `    d1 = ${m(hi)}: d2 = ${m(-lo)}`, 'Else', `    d1 = ${m(-lo)}: d2 = ${m(hi)}`, 'End If', call(false, 'False', 0, 0, 'd1', 'd2'), "' 0, 0 = swEndCondBlind both ways")
      as = `${cut ? 'a cut' : 'an extrude'}, both ways`
    }
    lines.push(`Need Not feat Is Nothing, "SolidWorks did not make it"`, `NameAs feat, ${this.name(f.name)}`)
    this.step(f.name, lines)
    this.made(f.id, step.op)
    return as
  }

  private made(id: number, op: 'new' | 'join' | 'cut'): void {
    if (op === 'new' || (op === 'join' && this.makers.size === 0)) this.makers.add(id)
  }

  private revolve(f: RevolveFeature, step: BuildStep | undefined): string {
    if (!step || step.kind !== 'revolve') return refuse('it did not resolve')
    if (step.pitch !== 0) refuse('it climbs along its axis (a coil)')
    if (Math.abs((step.angleRad * 180) / Math.PI - FULL_TURN_DEG) > 1e-6) refuse('it turns less than a full turn, and the way SolidWorks turns it is not told in the macro')
    if (step.target !== undefined && step.op !== 'new') this.oneBody()
    const sketch = this.input.features.find((x): x is SketchFeature => x.kind === 'sketch' && x.id === f.sketchId)
    if (!sketch) return refuse('its sketch is gone')
    if (!this.sketches.has(sketch.id)) refuse(`its sketch, ${sketch.name}, is not in the macro`)
    const frame = sketch.frame
    const dir = normalize(step.dir)!
    // The axis is a centre line of the profile's sketch: it has to lie in
    // the sketch plane.
    if (Math.abs(dot(dir, frame.normal)) > 1e-9 || Math.abs(dot(sub(step.origin, frame.origin), frame.normal)) > 1e-6) refuse('its axis does not lie in its sketch plane')
    const regions = this.picked(f, sketch)
    const sheet = (p: Vec3): Vec2 => [dot(sub(p, frame.origin), frame.basisU), dot(sub(p, frame.origin), frame.basisV)]
    const o = sheet(step.origin)
    const d2: Vec2 = [dot(dir, frame.basisU), dot(dir, frame.basisV)]
    let t0 = Infinity
    let t1 = -Infinity
    for (const r of regions)
      for (const p of r.outer.polygon) {
        const t = (p[0] - o[0]) * d2[0] + (p[1] - o[1]) * d2[1]
        t0 = Math.min(t0, t)
        t1 = Math.max(t1, t)
      }
    const pad = Math.max(1, 0.1 * (t1 - t0))
    const axis = { a: [o[0] + d2[0] * (t0 - pad), o[1] + d2[1] * (t0 - pad)] as Vec2, b: [o[0] + d2[0] * (t1 + pad), o[1] + d2[1] * (t1 + pad)] as Vec2 }
    const d = this.profileSketch(f, sketch, regions, 0, axis)
    const cut = step.op === 'cut'
    const merge = step.op === 'new' ? 'False' : 'True'
    this.step(f.name, [
      'EndSketch',
      'Part.ClearSelection2 True',
      `Need ${d.feature}.Select2(False, 0), "the sketch was not selected"`,
      // The sketch's one centre line is the axis.
      `Set feat = Part.FeatureManager.FeatureRevolve2(True, True, False, ${cut ? 'True' : 'False'}, False, False, 0, 0, ${rad(360)}, 0, False, False, 0, 0, 0, 0, 0, ${merge}, True, True)`,
      "' SingleDir, IsSolid, IsThin, IsCut, ReverseDir, BothDirectionUpToSameEntity, Dir1Type 0 = swEndCondBlind, Dir2Type, Dir1Angle, Dir2Angle, OffsetReverse1, OffsetReverse2, OffsetDistance1, OffsetDistance2, ThinType, ThinThickness1, ThinThickness2, Merge, UseFeatScope, UseAutoSelect",
      'Need Not feat Is Nothing, "SolidWorks did not make it"',
      `NameAs feat, ${this.name(f.name)}`,
    ])
    this.made(f.id, step.op)
    return cut ? 'a revolved cut, a full turn' : 'a revolve, a full turn'
  }

  /** A fillet or a chamfer: its edges selected where the build found them,
   *  each the edge through its middle. */
  private round(f: Extract<Feature, { kind: 'fillet' | 'chamfer' }>, step: BuildStep | undefined): string {
    if (!step || step.kind !== f.kind) return refuse('it did not resolve')
    const result = this.input.results?.[f.id]
    const edges = result?.edges
    if (!edges || edges.length === 0) refuse('the edges it rounds are not known from the last build — build again')
    if (result?.note) refuse(`it left edges out in ScanRuler (${result.note})`)
    if (step.kind === 'fillet') {
      if (step.variable?.length) refuse('it rounds at a varying radius')
      if (step.edges.length === 0) refuse('it has no edge at one radius')
    }
    if (step.kind === 'chamfer' && step.mode) refuse('its two sides are cut back unequally, and which face is the first is not told to SolidWorks')
    const select = edges!.map((e, i) => `Need SelEdge(${pt(e.mid, this.upY)}, ${i === 0 ? 'False' : 'True'}), "an edge was not found where ScanRuler had it"`)
    const lines = ['EndSketch', 'Part.ClearSelection2 True', ...select]
    if (step.kind === 'fillet') {
      lines.push(
        'Dim r' + f.id + '0 As Variant, r' + f.id + '1 As Variant, r' + f.id + '2 As Variant, r' + f.id + '3 As Variant, r' + f.id + '4 As Variant, r' + f.id + '5 As Variant, r' + f.id + '6 As Variant',
        `Set feat = Part.FeatureManager.FeatureFillet3(195, ${m(step.radius)}, 0, 0, 0, 0, 0, r${f.id}0, r${f.id}1, r${f.id}2, r${f.id}3, r${f.id}4, r${f.id}5, r${f.id}6)`,
        "' Options 195 = swFeatureFilletPropagate 1 + swFeatureFilletUniformRadius 2 + swFeatureFilletAttachEdges 64 + swFeatureFilletKeepFeatures 128; R1; Rad2; Rho; Ftyp 0 = simple; OverflowType 0 = default; ConicRhoType 0; then the per-edge arrays, left empty",
      )
    } else {
      lines.push(
        `Set feat = Part.FeatureManager.InsertFeatureChamfer(0, 2, ${m(step.distance)}, 0, ${m(step.distance)}, 0, 0, 0)`,
        "' Options 0; ChamferType 2 = swChamferDistanceDistance, the same distance on both faces; Width; Angle; OtherDist; VertexChamDist1 to 3",
      )
    }
    lines.push('Need Not feat Is Nothing, "SolidWorks did not make it"', `NameAs feat, ${this.name(f.name)}`)
    this.step(f.name, lines)
    return `${f.kind === 'fillet' ? 'a fillet' : 'a chamfer'} on ${edges!.length} edge${edges!.length === 1 ? '' : 's'}`
  }

  private hole(f: Extract<Feature, { kind: 'hole' }>, step: BuildStep | undefined): string {
    if (!step || step.kind !== 'hole') return refuse('it did not resolve')
    this.oneBody()
    const n = normalize(step.dir)
    if (!n) return refuse('its axis has no direction')
    const u = anyPerpendicular(n)
    const frame: SectionFrame = { origin: step.origin, normal: n, basisU: u, basisV: cross(n, u) }
    const d = this.sketch(`${f.name} profile`, frame, [{ kind: 'circle', id: 1, c: [0, 0], r: step.radius }])
    const nn = this.dir(n)
    const lines = ['EndSketch', 'Part.ClearSelection2 True', `Need ${d.feature}.Select2(False, 0), "the sketch was not selected"`]
    const cut = (sd: boolean, flip: string, t1: number, t2: number, d1: string) =>
      `Set feat = Part.FeatureManager.FeatureCut4(${sd ? 'True' : 'False'}, False, ${flip}, ${t1}, ${t2}, ${d1}, 0, False, False, False, False, 0, 0, False, False, False, False, False, True, True, True, True, False, 0, 0, False, False)`
    let as: string
    if (step.oneWay) {
      lines.push(`flip = SkDir(${d.xf}, ${nn}) < 0`, step.depth === null ? cut(true, 'flip', 1, 0, '0') : cut(true, 'flip', 0, 0, m(step.depth)), step.depth === null ? "' 1 = swEndCondThroughAll" : "' 0 = swEndCondBlind")
      as = step.depth === null ? 'a cut through all' : 'a blind cut'
    } else if (step.depth === null) {
      lines.push(cut(false, 'False', 1, 1, '0'), "' 1, 1 = swEndCondThroughAll both ways")
      as = 'a cut through all both ways'
    } else {
      lines.push(cut(true, 'False', 6, 0, m(2 * step.depth)), "' 6 = swEndCondMidPlane")
      as = 'a cut, mid plane'
    }
    lines.push('Need Not feat Is Nothing, "SolidWorks did not make it"', `NameAs feat, ${this.name(f.name)}`)
    this.step(f.name, lines)
    return as
  }

  private mirror(f: Extract<Feature, { kind: 'mirror' }>, step: BuildStep | undefined): string {
    if (!step || step.kind !== 'mirror') return refuse('it did not resolve')
    const about = step.plane
    if ('face' in about) refuse('it mirrors about a face of the body')
    this.oneBody()
    const plane = this.plane(about, f.name)
    this.step(f.name, [
      'EndSketch',
      'Part.ClearSelection2 True',
      'Need SelOnlyBody(256), "the part does not have exactly one body to mirror"',
      `Need ${this.selectPlane(plane, true, 2)}, "the mirror plane was not selected"`,
      `Set feat = Part.FeatureManager.InsertMirrorFeature2(True, False, ${f.join ? 'True' : 'False'}, False, 0)`,
      "' BodyMirror, GeometryPattern, Merge, Knit, ScopeOptions; marks: 2 the plane, 256 the bodies",
      'Need Not feat Is Nothing, "SolidWorks did not make it"',
      `NameAs feat, ${this.name(f.name)}`,
    ])
    if (!f.join) this.makers.add(f.id)
    return f.join ? 'a mirror of the body, joined' : 'a mirror of the body, a body of its own'
  }

  // ---- the end -------------------------------------------------------------

  private fallback(at: string): void {
    const file = str(this.input.stepName)
    this.macro.note(`From ${at} on, the features are not translated: the macro opens the bodies from ${this.input.stepName}, which has to lie beside it.`)
    this.step(`Open the bodies from ${this.input.stepName} (from ${at} on)`, [
      'EndSketch',
      `Set fb = swApp.LoadFile4(Beside(${file}), "r", swApp.GetImportFileData(Beside(${file})), fbErr)`,
      `Need Not fb Is Nothing, "it did not open: put the STEP file beside the macro (error " & fbErr & ")"`,
      `notes = notes & Chr(10) & "- From " & ${str(at)} & " on, the part could not be built here: the finished bodies are opened from " & ${file} & " as a part of their own."`,
    ])
  }

  /** The ScanRuler sketches no feature took as its profile — drawn for
   *  their relations and dimensions — out of sight, as SolidWorks hides a
   *  sketch a feature took. */
  private hideLoose(): void {
    const loose = [...this.sketches.values()].filter((d) => !d.used)
    if (loose.length === 0) return
    this.step('Hide the sketches no feature took', ['EndSketch', ...loose.map((d) => `If Not ${d.feature} Is Nothing Then HideFeature ${d.feature}`)], true)
  }

  private check(fallbackAt: string | null): void {
    // The part rebuilt is every body; the file opened on a fallback holds
    // only the bodies exported, so each is held against its own figure.
    const want = fallbackAt === null ? this.input.volume : (this.input.stepVolume ?? this.input.volume)
    // units-ok: the macro's report, read in SolidWorks, gives the volume in the file's own unit
    const unit = 'cubic mm'
    const lines = ['EndSketch', 'swApp.SetUserPreferenceToggle 10, dimPref \' 10 = swInputDimValOnCreate, as it was']
    if (want !== null && want > 0) {
      const of = fallbackAt === null ? 'Part' : 'fb'
      const what = fallbackAt === null ? 'The part' : 'The bodies opened'
      lines.push(
        `If Not ${of} Is Nothing Then`,
        `    v = VolumeOf(${of})`,
        '    If v < 0 Then',
        `        notes = notes & Chr(10) & "- ${what}: no solid body to measure, against ${lit(Math.round(want * 1000) / 1000)} ${unit} in ScanRuler."`,
        '    Else',
        '        v = v * 1000000000',
        `        notes = notes & Chr(10) & "- ${what}: " & Format(v, "0.000") & " ${unit}, in ScanRuler ${lit(Math.round(want * 1000) / 1000)}: " & Format(Abs(v - ${lit(want)}) / ${lit(want)} * 100, "0.0000") & " % apart."`,
        '    End If',
        'End If',
      )
    }
    this.step('Finish and check the volume', lines, true)
    // A step of its own: whatever went wrong in the check, the notes
    // gathered on the way — relations not added, the fallback — are shown.
    this.step('Show the notes', ['If notes <> "" Then MsgBox "ScanRuler:" & notes'], true)
  }
}

/** Why the kinds SolidWorks has no plain equal for are not written. */
const WHY_NOT: Partial<Record<Feature['kind'], string>> = {
  surface: 'a surface fitted to the scan has no SolidWorks feature',
  network: 'a patch network has no SolidWorks feature',
  trim: 'a trim by a fitted surface has no SolidWorks feature',
  split: 'a split by the scan has no SolidWorks feature',
  loft: 'a loft over fitted profiles is not written yet',
  sweep: 'a sweep is not written yet',
  moveFace: 'a moved face is not written yet',
  deleteFace: 'a deleted face is not written yet',
  shell: 'a shell needs its faces picked on the part, which the macro does not do yet',
  pattern: 'a pattern needs its bodies and axis picked on the part, which the macro does not do yet',
  thread: 'a modelled thread is not written yet',
  import: 'an imported STEP body comes over with the bodies',
  moveBody: 'a moved body is not written yet',
  extract: 'a body taken from a measured element is not written yet',
  sheet: 'a sheet is not written yet',
  thicken: 'a thickened sheet is not written yet',
  boolean: 'a boolean between bodies needs them picked on the part, which the macro does not do yet',
  cutPlane: 'a cut by a plane is not written yet',
  draft: 'a draft needs its faces picked on the part, which the macro does not do yet',
  offsetBody: 'an offset body is not written yet',
}

const zeroed = (x: number): number => (Math.abs(x) < 1e-9 ? 0 : x)

/** A unit vector square to `n`. */
function anyPerpendicular(n: Vec3): Vec3 {
  const a: Vec3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  return normalize(cross(n, a)) ?? [1, 0, 0]
}

/** The pieces a sketch entity is drawn as — none for a construction
 *  spline, which a SolidWorks profile does not need. */
function piecesOf(e: SketchEntity): Piece[] {
  const construction = e.construction ? { construction: true } : {}
  switch (e.kind) {
    case 'line':
      return [{ kind: 'line', id: e.id, a: e.a, b: e.b, ...construction }]
    case 'arc':
      return [{ kind: 'arc', id: e.id, a: arcPoint(e, e.start), m: arcPoint(e, e.start + e.sweep / 2), b: arcPoint(e, e.start + e.sweep), ...construction }]
    case 'circle':
      return [{ kind: 'circle', id: e.id, c: e.c, r: e.r, ...construction }]
    case 'point':
      return [{ kind: 'point', id: e.id, p: e.p, ...construction }]
    case 'spline':
      return []
  }
}

function pieceOfProfile(g: ProfilePiece2, id: number): Piece {
  switch (g.kind) {
    case 'line':
      return { kind: 'line', id, a: g.a, b: g.b }
    case 'arc':
      return { kind: 'arc', id, a: g.a, m: g.m, b: g.b }
    case 'circle':
      return { kind: 'circle', id, c: g.c, r: g.r }
    case 'spline':
      return refuse('its profile has a spline, which is not written yet')
  }
}

/** Two pieces held together by a coincidence, at the point it holds. */
interface Join {
  ids: [number, number]
  p: Vec2
}

/** Whether a coincidence already joins these two ends, there. */
function isJoined(joined: readonly Join[], a: { id: number; p: Vec2 }, b: { id: number; p: Vec2 }): boolean {
  return joined.some(
    (j) =>
      ((j.ids[0] === a.id && j.ids[1] === b.id) || (j.ids[0] === b.id && j.ids[1] === a.id)) &&
      Math.hypot(j.p[0] - a.p[0], j.p[1] - a.p[1]) <= SNAP_MM,
  )
}

/** The pairs of ends, of two different pieces, that are one point: each
 *  end joined to the first of the ends at its place. */
export function endMerges(pieces: readonly Piece[]): [{ id: number; p: Vec2 }, { id: number; p: Vec2 }][] {
  const ends: { id: number; p: Vec2 }[] = []
  for (const p of pieces) if ((p.kind === 'line' || p.kind === 'arc') && !p.construction) ends.push({ id: p.id, p: p.a }, { id: p.id, p: p.b })
  const out: [{ id: number; p: Vec2 }, { id: number; p: Vec2 }][] = []
  const first: { id: number; p: Vec2 }[] = []
  for (const e of ends) {
    const at = first.find((f) => Math.hypot(f.p[0] - e.p[0], f.p[1] - e.p[1]) <= SNAP_MM)
    if (!at) first.push(e)
    else if (at.id !== e.id) out.push([at, e])
  }
  return out
}

/**
 * The regions SolidWorks extrudes from a sketch when none is picked —
 * every closed loop, the inner ones holes, the ones inside those solid
 * again — by key; or null where the sketch is not one SolidWorks reads
 * that way: a piece running on past a corner, two loops sharing a piece
 * or a point, a piece in no loop.
 */
export function defaultRegions(sketch: Sketch, regions: readonly Region[]): Set<string> | null {
  const profile = sketch.entities.filter((e) => !e.construction && e.kind !== 'point')
  if (profile.some((e) => e.kind === 'spline')) return null
  const byId = new Map(profile.map((e) => [e.id, e]))
  const covered = new Map<number, number>()
  const loops: Vec2[][] = []
  for (const r of regions) {
    const own: Vec2[] = []
    for (const p of r.outer.pieces) {
      const e = byId.get(p.entity)
      if (!e) return null
      covered.set(e.id, (covered.get(e.id) ?? 0) + Math.abs(p.t1 - p.t0))
      own.push(p.p0, p.p1)
    }
    loops.push(own)
  }
  for (const e of profile) {
    const whole = e.kind === 'line' ? 1 : e.kind === 'arc' ? Math.abs(e.sweep) : 2 * Math.PI
    if (Math.abs((covered.get(e.id) ?? 0) - whole) > 1e-6 * Math.max(1, whole)) return null
  }
  for (let i = 0; i < loops.length; i++)
    for (let j = i + 1; j < loops.length; j++) if (loops[i].some((p) => loops[j].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= SNAP_MM))) return null
  const out = new Set<string>()
  for (const r of regions) {
    const around = regions.filter((o) => pointInPolygon(r.inside, o.outer.polygon)).length
    if (around % 2 === 1) out.add(r.key)
  }
  return out
}

/** A sketch's relations and dimensions as macro lines, each through a
 *  helper that counts it in `miss` where it cannot be added — and how many
 *  were tried. */
function relationLines(w: Writer, sketch: Sketch, drawn: ReadonlyMap<number, SketchEntity>, d: DrawnSketch): { lines: string[]; total: number } {
  const at = (p: Vec2) => w.at(d.frame, p)
  const dirOf = (v: Vec3) => w.dir(v)
  const seg = (id: number): string | null => (drawn.has(id) ? `${d.entities}(${id})` : null)
  const point = (a: Anchor): string | null => {
    const e = drawn.get(a.entity)
    if (!e) return null
    if (e.kind === 'point') return seg(e.id)
    if ((e.kind === 'arc' || e.kind === 'circle') && a.at === 'center') return `CenterOf(${seg(e.id)})`
    if ((e.kind === 'line' || e.kind === 'arc') && (a.at === 'a' || a.at === 'b')) return `EndOf(${seg(e.id)}, ${d.xf}, ${at(anchorPoint(e, a.at))})`
    return null
  }
  const lift = (p: Vec2): Vec3 => liftPoint(d.frame, p)
  const fixedish = (id: number) => {
    const e = drawn.get(id)
    return Boolean(e && (e.fixed || e.projected))
  }
  const lines: string[] = []
  let total = 0
  const rel = (kind: string, ...items: (string | null)[]) => {
    total++
    if (items.some((x) => x === null)) lines.push('miss = miss + 1')
    else lines.push(`miss = miss + RelOn(${str(kind)}, ${items[0]}, ${items[1] ?? 'Nothing'}, ${items[2] ?? 'Nothing'})`)
  }
  const dim = (a: string | null, b: string | null, place: Vec2, want: string) => {
    total++
    if (a === null || b === null) lines.push('miss = miss + 1')
    else lines.push(`miss = miss + DimOn(${a}, ${b}, ${at(place)}, ${want})`)
  }
  for (const e of drawn.values()) if ((e.fixed || e.projected) && e.kind !== 'spline') rel('sgFIXED', seg(e.id))
  for (const c of sketch.constraints) {
    const kindOf = (id: number) => drawn.get(id)?.kind
    switch (c.kind) {
      case 'coincident':
        rel('sgMERGEPOINTS', point(c.p), point(c.q))
        break
      case 'horizontal':
      case 'vertical': {
        const e = drawn.get(c.entity)
        total++
        if (e?.kind !== 'line') lines.push('miss = miss + 1')
        else lines.push(`miss = miss + HVOn(${seg(e.id)}, ${d.xf}, ${dirOf(normalize(sub(lift(e.b), lift(e.a))) ?? d.frame.basisU)})`)
        break
      }
      case 'parallel':
      case 'perpendicular':
        rel(c.kind === 'parallel' ? 'sgPARALLEL' : 'sgPERPENDICULAR', kindOf(c.a) === 'line' ? seg(c.a) : null, kindOf(c.b) === 'line' ? seg(c.b) : null)
        break
      case 'tangent':
        rel('sgTANGENT', seg(c.a), seg(c.b))
        break
      case 'concentric':
        rel('sgCONCENTRIC', seg(c.a), seg(c.b))
        break
      case 'equal':
        rel('sgSAMELENGTH', seg(c.a), seg(c.b))
        break
      case 'collinear':
        rel('sgCOLINEAR', seg(c.line), 'line' in c.on ? seg(c.on.line) : null)
        break
      case 'pointOn':
        rel('sgCOINCIDENT', point(c.p), 'line' in c.on ? seg(c.on.line) : 'curve' in c.on ? seg(c.on.curve) : null)
        break
      case 'symmetric':
        rel('sgSYMMETRIC', point(c.p), point(c.q), typeof c.about === 'object' && 'line' in c.about ? seg(c.about.line) : null)
        break
      default:
        if (isDimension(c)) dimensionLine(c)
    }
  }
  function dimensionLine(c: Extract<Constraint, { value: number }>): void {
    const ids = c.kind === 'distance' ? [c.p.entity, ...('entity' in c.q ? [c.q.entity] : 'line' in c.q ? [c.q.line] : [])] : c.kind === 'angle' ? [c.a, c.b] : [c.entity]
    // A dimension on a piece held where it is would over-define the sketch.
    if (ids.some(fixedish)) {
      total++
      lines.push('miss = miss + 1')
      return
    }
    switch (c.kind) {
      case 'length': {
        const e = drawn.get(c.entity)
        if (e?.kind !== 'line') return dim(null, null, [0, 0], '0')
        const along = [e.b[0] - e.a[0], e.b[1] - e.a[1]]
        const l = Math.hypot(along[0], along[1]) || 1
        const off = 0.15 * l + 2
        return dim(seg(e.id), 'Nothing', [(e.a[0] + e.b[0]) / 2 - (along[1] / l) * off, (e.a[1] + e.b[1]) / 2 + (along[0] / l) * off], m(c.value))
      }
      case 'radius':
      case 'diameter': {
        const e = drawn.get(c.entity)
        if (e?.kind !== 'arc' && e?.kind !== 'circle') return dim(null, null, [0, 0], '0')
        const angle = e.kind === 'arc' ? e.start + e.sweep / 2 : Math.PI / 4
        return dim(seg(e.id), 'Nothing', arcPoint({ c: e.c, r: e.r * 1.3 + 1 }, angle), m(c.value))
      }
      case 'distance': {
        const p = point(c.p)
        const pe = drawn.get(c.p.entity)
        if (!pe || 'datum' in c.q) return dim(null, null, [0, 0], '0')
        const pp = anchorPoint(pe, c.p.at)
        if ('line' in c.q) {
          const le = drawn.get(c.q.line)
          if (le?.kind !== 'line') return dim(null, null, [0, 0], '0')
          return dim(p, seg(le.id), [(pp[0] + (le.a[0] + le.b[0]) / 2) / 2, (pp[1] + (le.a[1] + le.b[1]) / 2) / 2], m(c.value))
        }
        const qe = drawn.get(c.q.entity)
        if (!qe || c.axis) return dim(null, null, [0, 0], '0')
        const qq = anchorPoint(qe, c.q.at)
        const along = [qq[0] - pp[0], qq[1] - pp[1]]
        const l = Math.hypot(along[0], along[1]) || 1
        const off = 0.15 * l + 2
        return dim(p, point(c.q), [(pp[0] + qq[0]) / 2 - (along[1] / l) * off, (pp[1] + qq[1]) / 2 + (along[0] / l) * off], m(c.value))
      }
      case 'angle': {
        const a = drawn.get(c.a)
        const b = drawn.get(c.b)
        if (a?.kind !== 'line' || b?.kind !== 'line') return dim(null, null, [0, 0], '0')
        const da: Vec2 = [a.b[0] - a.a[0], a.b[1] - a.a[1]]
        const db: Vec2 = [b.b[0] - b.a[0], b.b[1] - b.a[1]]
        const den = da[0] * db[1] - da[1] * db[0]
        if (Math.abs(den) < 1e-9) return dim(null, null, [0, 0], '0')
        // Placed between the two directions as ScanRuler reads them, near
        // where the lines cross: SolidWorks measures the angle the text
        // stands in.
        const t = ((b.a[0] - a.a[0]) * db[1] - (b.a[1] - a.a[1]) * db[0]) / den
        const x: Vec2 = [a.a[0] + da[0] * t, a.a[1] + da[1] * t]
        const la = Math.hypot(da[0], da[1])
        const lb = Math.hypot(db[0], db[1])
        const bis: Vec2 = [da[0] / la + db[0] / lb, da[1] / la + db[1] / lb]
        const lbis = Math.hypot(bis[0], bis[1]) || 1
        const r = Math.min(la, lb) * 0.4 + 2
        return dim(seg(a.id), seg(b.id), [x[0] + (bis[0] / lbis) * r, x[1] + (bis[1] / lbis) * r], rad(c.value))
      }
    }
  }
  return { lines, total }
}

/** What an export for SolidWorks says on the status line: how many
 *  features came over as SolidWorks features, and where it fell back. */
export function solidWorksWords(file: string, t: Pick<SolidWorksTranslation, 'translated' | 'untranslated' | 'fallbackAt'>): string {
  const n = t.translated.length
  const all = n + t.untranslated.length
  const came = `${n} of ${all} feature${all === 1 ? '' : 's'} as SolidWorks features`
  if (t.fallbackAt) return `Exported ${file}: ${came}; from ${t.fallbackAt} on, the macro opens the STEP bodies (${t.untranslated.length} not translated — see the text file in it).`
  if (t.untranslated.length > 0) return `Exported ${file}: ${came}; not translated: ${t.untranslated.map((r) => r.feature).join(', ')}.`
  return `Exported ${file}: ${came} — run the macro in SolidWorks in an empty part.`
}

/** The names an export for SolidWorks writes under one stem. */
export function solidWorksNames(stem: string): { zip: string; step: string; macro: string; report: string } {
  return { zip: `${stem}-solidworks.zip`, step: `${stem}-bodies.step`, macro: `${stem}-features.swb`, report: `${stem}-solidworks.txt` }
}

/** The ZIP an export for SolidWorks is: the bodies' STEP, the macro and a
 *  short report of what came over, under one stem — the macro opens the
 *  STEP from beside itself where it stops translating. */
export function solidWorksZip(stem: string, stepText: string, t: Pick<SolidWorksTranslation, 'macro' | 'translated' | 'untranslated' | 'fallbackAt'>): Uint8Array {
  const n = solidWorksNames(stem)
  return zipSync({
    [n.step]: strToU8(stepText),
    [n.macro]: macroBytes(t.macro),
    [n.report]: macroBytes(solidWorksReport(t, n.step, n.macro)),
  })
}

/** What came over and what did not, as the text file beside the macro. */
export function solidWorksReport(t: Pick<SolidWorksTranslation, 'translated' | 'untranslated' | 'fallbackAt'>, stepName: string, macroName: string): string {
  const out = [
    'ScanRuler - export for SolidWorks',
    '',
    `Open a new part in SolidWorks and run ${macroName} with Tools > Macro > Run. Keep ${stepName} beside it.`,
    '',
    `Translated into SolidWorks features (${t.translated.length}):`,
    ...t.translated.map((r) => `- ${r.feature} (${r.kind}): ${r.as}`),
  ]
  if (t.untranslated.length > 0) out.push('', `Not translated (${t.untranslated.length}):`, ...t.untranslated.map((r) => `- ${r.feature} (${r.kind}): ${r.why}`))
  if (t.fallbackAt) out.push('', `From ${t.fallbackAt} on, the macro opens the finished bodies from ${stepName} as a part of their own.`)
  return out.join('\r\n') + '\r\n'
}

// ---- the macro's helpers ---------------------------------------------------

/** The functions the steps call, written once each after main. Every
 *  coordinate they take is a point in the part's frame, metres. */
const HELPERS: [string, string][] = [
  [
    'Need',
    `
Sub Need(cond As Boolean, what As String)
    If Not cond Then Err.Raise 1001, , what
End Sub`,
  ],
  [
    'NameAs',
    `
Sub NameAs(f As Object, name As String)
    On Error Resume Next
    If Not f Is Nothing Then f.Name = name
End Sub`,
  ],
  [
    'EndSketch',
    `
Sub EndSketch()
    Part.SketchManager.AddToDB = False
    If Part.SketchManager.ActiveSketch Is Nothing Then Exit Sub
    ' A plane's points are a 3D sketch, closed by its own toggle.
    If Part.SketchManager.ActiveSketch.Is3D Then
        Part.SketchManager.Insert3DSketch True
    Else
        Part.SketchManager.InsertSketch True
    End If
End Sub`,
  ],
  [
    'HideFeature',
    `
Sub HideFeature(f As Object)
    On Error Resume Next
    Part.ClearSelection2 True
    If f.Select2(False, 0) Then Part.BlankSketch
    Part.ClearSelection2 True
End Sub`,
  ],
  [
    'SelMark',
    `
Function SelMark(o As Object, mark As Long, append As Boolean) As Boolean
    Dim sd As Object
    Set sd = Part.SelectionManager.CreateSelectData
    sd.Mark = mark
    SelMark = o.Select4(append, sd)
End Function`,
  ],
  [
    'SkPt',
    `
Function SkPt(xf As Object, ByVal x As Double, ByVal y As Double, ByVal z As Double) As Variant
    ' A point of the part, metres, in the open sketch's own coordinates;
    ' one off the sketch plane stops the step.
    Dim d(2) As Double
    Dim p As Object
    Dim r As Variant
    d(0) = x: d(1) = y: d(2) = z
    Set p = swApp.GetMathUtility.CreatePoint(d)
    Set p = p.MultiplyTransform(xf)
    r = p.ArrayData
    If Abs(r(2)) > 0.000001 Then Err.Raise 1002, , "a point lies off the sketch plane"
    SkPt = r
End Function`,
  ],
  [
    'SkDir',
    `
Function SkDir(xf As Object, ByVal x As Double, ByVal y As Double, ByVal z As Double) As Double
    ' How far a direction of the part runs along the open sketch's normal,
    ' the way its features go: above 0 the same way.
    Dim d(2) As Double
    Dim p As Object
    Dim r As Variant
    d(0) = x: d(1) = y: d(2) = z
    Set p = swApp.GetMathUtility.CreateVector(d)
    Set p = p.MultiplyTransform(xf)
    r = p.ArrayData
    SkDir = r(2)
End Function`,
  ],
  [
    'SkLine',
    `
Function SkLine(xf As Object, ByVal x1 As Double, ByVal y1 As Double, ByVal z1 As Double, ByVal x2 As Double, ByVal y2 As Double, ByVal z2 As Double) As Object
    Dim a As Variant, b As Variant
    a = SkPt(xf, x1, y1, z1)
    b = SkPt(xf, x2, y2, z2)
    Set SkLine = Part.SketchManager.CreateLine(a(0), a(1), 0, b(0), b(1), 0)
    If SkLine Is Nothing Then Err.Raise 1003, , "a line was not drawn"
End Function`,
  ],
  [
    'SkCenterLine',
    `
Function SkCenterLine(xf As Object, ByVal x1 As Double, ByVal y1 As Double, ByVal z1 As Double, ByVal x2 As Double, ByVal y2 As Double, ByVal z2 As Double) As Object
    Dim a As Variant, b As Variant
    a = SkPt(xf, x1, y1, z1)
    b = SkPt(xf, x2, y2, z2)
    Set SkCenterLine = Part.SketchManager.CreateCenterLine(a(0), a(1), 0, b(0), b(1), 0)
    If SkCenterLine Is Nothing Then Err.Raise 1003, , "the axis was not drawn"
End Function`,
  ],
  [
    'SkArc',
    `
Function SkArc(xf As Object, ByVal x1 As Double, ByVal y1 As Double, ByVal z1 As Double, ByVal x2 As Double, ByVal y2 As Double, ByVal z2 As Double, ByVal x3 As Double, ByVal y3 As Double, ByVal z3 As Double) As Object
    ' Start, end, and a point on the arc between: the one description of
    ' an arc that does not depend on which way the sketch faces.
    Dim a As Variant, b As Variant, c As Variant
    a = SkPt(xf, x1, y1, z1)
    b = SkPt(xf, x2, y2, z2)
    c = SkPt(xf, x3, y3, z3)
    Set SkArc = Part.SketchManager.Create3PointArc(a(0), a(1), 0, b(0), b(1), 0, c(0), c(1), 0)
    If SkArc Is Nothing Then Err.Raise 1003, , "an arc was not drawn"
End Function`,
  ],
  [
    'SkCircle',
    `
Function SkCircle(xf As Object, ByVal x As Double, ByVal y As Double, ByVal z As Double, ByVal r As Double) As Object
    Dim c As Variant
    c = SkPt(xf, x, y, z)
    Set SkCircle = Part.SketchManager.CreateCircleByRadius(c(0), c(1), 0, r)
    If SkCircle Is Nothing Then Err.Raise 1003, , "a circle was not drawn"
End Function`,
  ],
  [
    'SkPoint',
    `
Function SkPoint(xf As Object, ByVal x As Double, ByVal y As Double, ByVal z As Double) As Object
    Dim c As Variant
    c = SkPt(xf, x, y, z)
    Set SkPoint = Part.SketchManager.CreatePoint(c(0), c(1), 0)
    If SkPoint Is Nothing Then Err.Raise 1003, , "a point was not drawn"
End Function`,
  ],
  [
    'EndOf',
    `
Function EndOf(seg As Object, xf As Object, ByVal x As Double, ByVal y As Double, ByVal z As Double) As Object
    ' The end of a line or an arc nearest a point: SolidWorks may run an arc
    ' the other way round, so its start is not ScanRuler's.
    Dim c As Variant, s As Object, e As Object
    On Error GoTo None
    Set EndOf = Nothing
    c = SkPt(xf, x, y, z)
    Set s = seg.GetStartPoint2
    Set e = seg.GetEndPoint2
    If (s.X - c(0)) ^ 2 + (s.Y - c(1)) ^ 2 <= (e.X - c(0)) ^ 2 + (e.Y - c(1)) ^ 2 Then Set EndOf = s Else Set EndOf = e
    Exit Function
None:
    Set EndOf = Nothing
End Function`,
  ],
  [
    'CenterOf',
    `
Function CenterOf(seg As Object) As Object
    On Error GoTo None
    Set CenterOf = seg.GetCenterPoint2
    Exit Function
None:
    Set CenterOf = Nothing
End Function`,
  ],
  [
    'RelOn',
    `
Function RelOn(kind As String, a As Object, b As Object, c As Object) As Long
    ' A relation on up to three pieces or points: 0 when added, 1 when not.
    On Error GoTo Miss
    RelOn = 1
    If a Is Nothing Then Exit Function
    Part.ClearSelection2 True
    If Not a.Select4(False, Nothing) Then Exit Function
    If Not b Is Nothing Then
        If Not b.Select4(True, Nothing) Then Exit Function
    End If
    If Not c Is Nothing Then
        If Not c.Select4(True, Nothing) Then Exit Function
    End If
    Part.SketchAddConstraints kind
    Part.ClearSelection2 True
    RelOn = 0
    Exit Function
Miss:
    Part.ClearSelection2 True
    RelOn = 1
End Function`,
  ],
  [
    'HVOn',
    `
Function HVOn(seg As Object, xf As Object, ByVal x As Double, ByVal y As Double, ByVal z As Double) As Long
    ' ScanRuler's level and upright are along its sheet; SolidWorks' along
    ' the sketch's own X and Y, which may lie another way. The relation the
    ' line has in SolidWorks' sketch, or none.
    Dim d(2) As Double
    Dim p As Object
    Dim r As Variant
    Dim l As Double
    On Error GoTo Miss
    HVOn = 1
    d(0) = x: d(1) = y: d(2) = z
    Set p = swApp.GetMathUtility.CreateVector(d)
    Set p = p.MultiplyTransform(xf)
    r = p.ArrayData
    l = Sqr(r(0) ^ 2 + r(1) ^ 2)
    If l <= 0 Then Exit Function
    If Abs(r(1)) / l < 0.000000001 Then
        HVOn = RelOn("sgHORIZONTAL2D", seg, Nothing, Nothing)
    ElseIf Abs(r(0)) / l < 0.000000001 Then
        HVOn = RelOn("sgVERTICAL2D", seg, Nothing, Nothing)
    End If
    Exit Function
Miss:
    HVOn = 1
End Function`,
  ],
  [
    'DimOn',
    `
Function DimOn(a As Object, b As Object, ByVal x As Double, ByVal y As Double, ByVal z As Double, ByVal want As Double) As Long
    ' A dimension on one piece or between two, its text at a point of the
    ' part: kept, and set exactly, only when it measures what ScanRuler's
    ' does; taken out again otherwise. 0 when kept, 1 when not.
    Dim dd As Object, dm As Object
    On Error GoTo Miss
    DimOn = 1
    If a Is Nothing Then Exit Function
    Part.ClearSelection2 True
    If Not a.Select4(False, Nothing) Then Exit Function
    If Not b Is Nothing Then
        If Not b.Select4(True, Nothing) Then Exit Function
    End If
    Set dd = Part.AddDimension2(x, y, z)
    Part.ClearSelection2 True
    If dd Is Nothing Then Exit Function
    Set dm = dd.GetDimension2(0)
    If Abs(dm.SystemValue - want) > 0.0000005 Then
        dd.GetAnnotation.Select3 False, Nothing
        Part.EditDelete
        Part.ClearSelection2 True
        Exit Function
    End If
    dm.SystemValue = want
    DimOn = 0
    Exit Function
Miss:
    Part.ClearSelection2 True
    DimOn = 1
End Function`,
  ],
  [
    'SelEdge',
    `
Function SelEdge(ByVal x As Double, ByVal y As Double, ByVal z As Double, append As Boolean) As Boolean
    ' The edge through a point, selected for a fillet or a chamfer (mark 1),
    ' and only that: an edge that merely passes near is not taken.
    Dim n As Long
    Dim e As Object
    Dim c As Variant
    SelEdge = False
    If Not Part.Extension.SelectByID2("", "EDGE", x, y, z, append, 1, Nothing, 0) Then Exit Function
    n = Part.SelectionManager.GetSelectedObjectCount2(-1)
    Set e = Part.SelectionManager.GetSelectedObject6(n, -1)
    If e Is Nothing Then Exit Function
    c = e.GetClosestPointOn(x, y, z)
    SelEdge = (c(0) - x) ^ 2 + (c(1) - y) ^ 2 + (c(2) - z) ^ 2 < 0.000001 ^ 2
End Function`,
  ],
  [
    'SelOnlyBody',
    `
Function SelOnlyBody(mark As Long) As Boolean
    ' The part's one solid body, selected; False where it has several.
    Dim bodies As Variant
    Dim sd As Object
    SelOnlyBody = False
    bodies = Part.GetBodies2(0, True) ' 0 = swSolidBody
    If IsEmpty(bodies) Then Exit Function
    If UBound(bodies) <> 0 Then Exit Function
    Set sd = Part.SelectionManager.CreateSelectData
    sd.Mark = mark
    SelOnlyBody = bodies(0).Select2(True, sd)
End Function`,
  ],
  [
    'VolumeOf',
    `
Function VolumeOf(doc As Object) As Double
    ' -1 where there is nothing to measure — no solid body, the first
    ' feature having failed — so the notes are still shown.
    Dim mp As Object
    VolumeOf = -1
    On Error Resume Next
    Set mp = doc.Extension.CreateMassProperty
    If mp Is Nothing Then Exit Function
    VolumeOf = mp.Volume
End Function`,
  ],
  [
    'Beside',
    `
Function Beside(name As String) As String
    ' A file in the folder the macro runs from.
    Dim p As String
    Dim i As Integer
    p = swApp.GetCurrentMacroPathName
    i = Len(p)
    Do While i > 0
        If Mid(p, i, 1) = "\\" Then Exit Do
        i = i - 1
    Loop
    Beside = Left(p, i) & name
End Function`,
  ],
]
