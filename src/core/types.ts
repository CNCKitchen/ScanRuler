// SPDX-License-Identifier: AGPL-3.0-only
// The measuring core's vocabulary: a parsed file and the mesh graph built
// from it, the fit settings, and every element kind — its geometry as fitted,
// picked or constructed, and the recipe it is rebuilt from. Plain data
// throughout, tuples and typed arrays, so a fit made in the worker crosses
// to the main thread as it is.

import type { FitGuide } from './fit/guide'

export type Vec3 = [number, number, number]

/** Output of a file parser. STL produces a triangle soup (9 floats per
 *  triangle); PLY/OBJ are already indexed. */
export interface ParsedMesh {
  kind: 'soup' | 'indexed'
  positions: Float32Array
  indices?: Uint32Array
  /** The file says its triangles face the way they are meant to (see
   *  parsers/ply), so the winding is kept as written instead of guessed. */
  keepWinding?: boolean
  /** The part's own colour at each vertex, three sRGB bytes per vertex —
   *  read off a textured OBJ's image (see parsers/objTexture). */
  colors?: Uint8Array
  /** What became of a texture the file names, when it names one. */
  texture?: TextureNote
}

/** What became of the texture a file names: put on the part from the
 *  images given, or not, for want of the files named. */
export type TextureNote =
  | { kind: 'applied'; images: string[] }
  | { kind: 'missing'; files: string[] }

/** Indexed mesh plus everything the fitting pipeline needs: per-vertex
 *  normals and a CSR vertex-adjacency graph for region growing. */
export interface MeshGraph {
  positions: Float32Array
  indices: Uint32Array
  normals: Float32Array
  adjOffsets: Uint32Array
  adjList: Uint32Array
  vertexCount: number
  triangleCount: number
  bboxDiag: number
}

/** 0 = use all points, otherwise the k in "discard residuals beyond k·sigma". */
export type SigmaPreset = 0 | 1 | 2 | 3

/** v1 ships Gaussian best-fit; Chebyshev / min-circumscribed / max-inscribed
 *  slot in here later. */
export type FitMethodId = 'gaussian'

export interface FitSettings {
  method: FitMethodId
  sigma: SigmaPreset
  /** A sphere's or a cylinder's diameter as it is known to be, mm — a gauge
   *  ball's, a ballbar's, a gauge pin's — held by the fit, which then places
   *  the centre or the axis alone. An element's own, never the default a new
   *  one starts on. */
  knownDiameter?: number
}

/** The span a cylinder's best fit is confined to, as millimetres past each
 *  end of the surface it was measured on — the same two numbers the element
 *  is drawn with (see core/elements/extend). Only a negative side leaves
 *  anything out: it pulls that end of the window in, and the surface beyond
 *  it — a badly captured rim at the mouth of a bore, say — stays out of the
 *  fit. A positive side reaches past the surface, where there is nothing more
 *  to take in. */
export interface AxialWindow {
  start: number
  end: number
}

export type ElementKind = 'point' | 'line' | 'plane' | 'sphere' | 'cylinder' | 'cone' | 'circle' | 'torus' | 'paraboloid'

/** The kinds that are measured by fitting to the scan surface. Points are
 *  picked, lines only constructed; these six run the worker pipeline. */
export type FittedElementKind = 'sphere' | 'cylinder' | 'cone' | 'plane' | 'torus' | 'paraboloid'

export interface Sphere {
  cx: number
  cy: number
  cz: number
  r: number
}

/** Plane as n·p = d with |n| = 1. */
export interface Plane {
  nx: number
  ny: number
  nz: number
  d: number
}

/** Infinite cylinder: a point on the axis, a unit axis direction, a radius. */
export interface Cylinder {
  px: number
  py: number
  pz: number
  ax: number
  ay: number
  az: number
  r: number
}

/** Infinite cone: a point on the axis, a unit axis direction, the surface
 *  radius at that point, and the half-angle in radians. Anchored at a point on
 *  the axis rather than at the apex, so the parametrisation stays tame as the
 *  half-angle approaches zero and the shape becomes a cylinder. The radius
 *  grows along +axis, so the half-angle is never negative. */
export interface Cone {
  px: number
  py: number
  pz: number
  ax: number
  ay: number
  az: number
  r: number
  phi: number
}

/** A torus: a tube of radius r round the circle of radius R about the axis
 *  through c — the shape of a fillet's round or a bend. */
export interface Torus {
  cx: number
  cy: number
  cz: number
  ax: number
  ay: number
  az: number
  /** The spine circle's radius. */
  R: number
  /** The tube's radius. */
  r: number
}

/** A paraboloid of revolution, for example an antenna reflector or a mirror:
 *  the points p with h = ρ²/4f, h their height above the vertex along the
 *  axis and ρ their distance off it. The axis is a unit vector pointing the
 *  way the paraboloid opens, towards its focus at v + f·a. */
export interface Paraboloid {
  vx: number
  vy: number
  vz: number
  ax: number
  ay: number
  az: number
  /** Focal length, > 0. */
  f: number
}

/** What every fit reports regardless of geometry: the RMS form deviation and
 *  how many points went into it. Picked and constructed elements have no
 *  residuals — they carry zeros here. */
export interface FitBase {
  sigma: number
  usedPoints: number
  regionSize: number
  /** Peak-to-peak form deviation over the used points — max minus min
   *  residual, the number GD&T calls flatness / circularity / cylindricity /
   *  sphericity. Absent on picked and constructed geometry, which has no
   *  residuals to span. */
  formError?: number
  /** The signed residual extremes `formError` is the difference of — how far
   *  the measured surface reaches below and above the fit, in the fit's own
   *  convention: along the outward normal for a plane, radially outward for
   *  a cylinder, sphere, cone or circle. On their own they say where the
   *  surface actually lies, which is what a min / max diameter and a
   *  caliper-style distance range are read from. Absent with `formError`. */
  residualMin?: number
  residualMax?: number
  /** The minimum-zone width of the used points (see fit/minZone), for a fit
   *  that keeps no points to read it from later: a circle through picked
   *  points, or one lifted off a section's sheet. Absent where the points are
   *  kept — a fitted surface's are read off the scan — and where there are
   *  no residuals. */
  zoneWidth?: number
}

/** A reference point: picked on the scan surface or constructed. */
export interface PointFit extends FitBase {
  kind: 'point'
  center: Vec3
}

/** A reference line (an axis). Always constructed — from two points, a
 *  cylinder axis, or a plane–plane intersection. */
export interface LineFit extends FitBase {
  kind: 'line'
  /** Midpoint of the drawn segment. */
  center: Vec3
  dir: Vec3
  /** Extent to draw and to sanity-check measurements against; the line the
   *  math uses is still infinite. */
  length: number
}

export interface SphereFit extends FitBase {
  kind: 'sphere'
  center: Vec3
  radius: number
  /** Set when the fit held a known diameter (FitSettings.knownDiameter) —
   *  `radius` is then half of it, and the residuals are against it. The
   *  same points fitted with the radius free: their diameter, against the
   *  known one, says how far the scan sits off the ball; `shift` is how far
   *  holding it moved the centre, mm. */
  held?: { freeDiameter: number; shift: number }
}

export interface CylinderFit extends FitBase {
  kind: 'cylinder'
  /** Point on the axis at the middle of the fitted surface. */
  center: Vec3
  axis: Vec3
  radius: number
  /** Axial extent of the fitted surface. */
  length: number
  /** Degrees of arc the fitted surface wraps around the axis — under ~90° the
   *  axis position is only weakly determined, which the UI shows. */
  coverage: number
  /** Set when the fit held a known diameter, as a sphere's `held`: the
   *  diameter the same points fit freely, and how far holding it moved the
   *  axis at the middle of the fitted surface, mm. */
  held?: { freeDiameter: number; shift: number }
}

export interface ConeFit extends FitBase {
  kind: 'cone'
  /** Point on the axis at the middle of the fitted surface. */
  center: Vec3
  /** Unit axis, pointing the way the radius grows. */
  axis: Vec3
  /** Half of the apex angle, in degrees — like `coverage`, a number the UI
   *  shows as-is. */
  halfAngle: number
  /** Surface radius at `center`. */
  radius: number
  /** Radii at the small and the large end of the fitted surface. */
  radius1: number
  radius2: number
  /** Axial extent of the fitted surface. */
  length: number
  /** Degrees of arc the fitted surface wraps around the axis — under ~90° the
   *  axis position is only weakly determined, which the UI shows. */
  coverage: number
}

export interface TorusFit extends FitBase {
  kind: 'torus'
  /** The centre of the spine circle. */
  center: Vec3
  axis: Vec3
  /** The spine circle's radius and the tube's. */
  majorRadius: number
  minorRadius: number
  /** Degrees of the tube's cross section the fitted surface wraps, and of
   *  the spine it reaches round — a fillet is a quarter of the one over
   *  a stretch of the other. */
  tubeCoverage: number
  spineCoverage: number
}

export interface ParaboloidFit extends FitBase {
  kind: 'paraboloid'
  /** The vertex: where the axis meets the surface. */
  center: Vec3
  /** Unit axis, pointing the way the paraboloid opens. */
  axis: Vec3
  focalLength: number
  /** Across the region's widest reach off the axis, and the depth of the
   *  paraboloid out to there (ρ²/4f). */
  diameter: number
  depth: number
}

export interface PlaneFit extends FitBase {
  kind: 'plane'
  /** Middle of the fitted patch (lies in the plane). */
  center: Vec3
  normal: Vec3
  /** In-plane principal axes and half-extents of the patch, for drawing it. */
  basisU: Vec3
  basisV: Vec3
  extentU: number
  extentV: number
}

/** A circle: a center, the unit normal of the plane it lies in, a radius.
 *  Fitted through picked points, or constructed — a plane–cylinder or
 *  plane–sphere intersection, or typed-in coordinates. */
export interface CircleFit extends FitBase {
  kind: 'circle'
  center: Vec3
  normal: Vec3
  radius: number
}

/** The geometry of one element — everything except the (large) list of mesh
 *  vertices a fitted one was measured on. */
export type FitData = SphereFit | CylinderFit | ConeFit | PlaneFit | PointFit | LineFit | CircleFit | TorusFit | ParaboloidFit

/** How an element came to be, and what is needed to rebuild it: fitted
 *  elements re-fit from their seeds with their own fit settings, picked
 *  points are fixed coordinates, constructions re-evaluate from their source
 *  elements. */
export type ElementSource =
  /** Fitted to the scan. `seeds` are the clicked vertices of an auto-fit;
   *  `selection` is the surface a user painted by hand, which replaces the
   *  search entirely — an element has one or the other, never both.
   *  `settings` is the method and outlier cut-off the fit was made with: a
   *  property of this element, not of the session, because a clean bore and
   *  a noisy cast face want different cut-offs on the same part. `guide`
   *  is what a fit from seeds was told about the surface it is after
   *  (element.fit's side, radius, axis, within), in the current frame: a
   *  small bore beside a large curved face may grow onto the wrong surface
   *  from its seeds alone, so the guide is part of the recipe too. */
  | { type: 'fitted'; seeds: number[]; selection?: Uint32Array; settings: FitSettings; guide?: FitGuide }
  | { type: 'picked' }
  /** `selection` is the surface a construction that searches the scan — a
   *  centroid, a symmetry plane — was confined to by hand, kept so the
   *  element re-opens with its marking and searches the same surface
   *  again. Absent when the whole scan was searched. */
  | {
      type: 'constructed'
      method: string
      refs: number[]
      params: number[]
      selection?: Uint32Array
    }

interface WithRegion {
  region: Uint32Array
  /** What the fit has to say beyond its numbers, for the answer that reports
   *  it; like the region, never kept with the fit. */
  told?: FitTold
}

/** What a fit from a click did that its numbers do not show. */
export interface FitTold {
  /** In a sentence: a cylinder whose first region took in two surfaces,
   *  fitted again on the one the seed is on. */
  note: string
  /** The other surface that region took in — a bore's wider step: its
   *  radius, where it lies along the fit's axis from the fit's centre (mm)
   *  and its share of that region. */
  second?: { radius: number; band: [number, number]; share: number }
  /** Set when the surface fitted whole was too scattered and the fit stands
   *  on the part that slices square to the axis agreed on. */
  from?: 'slices'
  /** Those slices: where each lies along the fit's axis from its centre
   *  (mm), its circle's radius and σ, and whether it was kept. */
  levels?: { t: number; radius: number; rms: number; kept: boolean }[]
}

/** Fit result plus the mesh region it was measured on. Picked points carry an
 *  empty region — there is no surface patch to tint for them. */
export type FitOutput = FitData & WithRegion

export type SphereFitOutput = SphereFit & WithRegion
export type TorusFitOutput = TorusFit & WithRegion
export type ParaboloidFitOutput = ParaboloidFit & WithRegion
