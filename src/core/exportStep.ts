// SPDX-License-Identifier: AGPL-3.0-only
// STEP (ISO 10303-21, AP214) export of the measured elements as analytic
// geometry, in either of two forms.
//
// *Solids and faces* is what CAD wants: a plane comes over as a bounded planar
// face with real edges, a cylinder and a sphere as closed solid bodies with
// lids. Faces can be sketched on, offset and referenced; bodies can be cut
// with and put in an assembly. Each element is a shape representation of its
// own, carrying its name, tied to the part's shape the way the bodies of a
// multi-body file are — see core/stepBrep for the topology itself.
//
// *Construction surfaces* is the older form and still the honest one for
// handing over datums: every element is a trimmed analytic surface or curve in
// a single GEOMETRIC_SET, the way metrology packages pass measured geometry
// along. No topology, nothing to reject, and unmistakably reference geometry
// rather than a part.
//
// All coordinates are millimetres, angles radians.

import type { FitData, Vec3 } from './types'
import { hasStepForm } from './elements/kinds'
import { orthoBasis } from './fit/linalg'
import { isFullTurn, type ArcGeometry, type SplineGeometry } from './section/lift'
import { addScaled } from './vec'
import { esc, num, placement, StepWriter, vec } from './stepWriter'
import { type PrismInput, writeConeSolid, writeCylinderSolid, writePlaneShell, writePrismSolid, writeSphereSolid, writeTorusSolid } from './stepBrep'

/** What an element can be written as: the 3D workspace's fits, and the arc
 *  and the spline a section's sheet measures — see core/section/lift. */
export type StepGeometry = FitData | ArcGeometry | SplineGeometry

export interface StepElement {
  name: string
  fit: StepGeometry
}

/** A section and what was measured on its sheet, stood up in the part. Goes
 *  out as a wireframe group of its own, named after the section, so the
 *  elements arrive in the CAD tree under the cut they were taken from. */
export interface StepSection {
  name: string
  elements: StepElement[]
  /** The section's outline extruded into blocks — one per outer loop —
   *  written as solids, each named after the section, in the solids-and-
   *  faces form; the construction-surfaces form leaves them out. */
  prisms?: PrismInput[]
}

/** Which of the two forms above the file is written in. */
export type StepStyle = 'solids' | 'surfaces'

const TWO_PI = 2 * Math.PI
const HALF_PI = Math.PI / 2

/** The geometric-set item for one element, returning its entity id. */
function writeElement(w: StepWriter, name: string, fit: StepGeometry): number {
  const label = esc(name)
  switch (fit.kind) {
    case 'point':
      return w.add(`CARTESIAN_POINT('${label}',(${vec(fit.center)}))`)

    case 'line': {
      const p = w.add(`CARTESIAN_POINT('',(${vec(fit.center)}))`)
      const d = w.add(`DIRECTION('',(${vec(fit.dir)}))`)
      const v = w.add(`VECTOR('',#${d},1.)`)
      const line = w.add(`LINE('',#${p},#${v})`)
      const h = Math.max(fit.length / 2, 1e-6)
      return w.add(
        `TRIMMED_CURVE('${label}',#${line},(PARAMETER_VALUE(${num(-h)})),(PARAMETER_VALUE(${num(h)})),.T.,.PARAMETER.)`,
      )
    }

    case 'plane': {
      const pl = placement(w, fit.center, fit.normal, fit.basisU)
      const surf = w.add(`PLANE('',#${pl})`)
      const eu = Math.max(fit.extentU, 1e-6)
      const ev = Math.max(fit.extentV, 1e-6)
      return w.add(
        `RECTANGULAR_TRIMMED_SURFACE('${label}',#${surf},${num(-eu)},${num(eu)},${num(-ev)},${num(ev)},.T.,.T.)`,
      )
    }

    case 'cylinder': {
      const length = Math.max(fit.length, 1e-6)
      const bottom = addScaled(fit.center, fit.axis, -length / 2)
      const pl = placement(w, bottom, fit.axis, orthoBasis(fit.axis)[0])
      const surf = w.add(`CYLINDRICAL_SURFACE('',#${pl},${num(Math.max(fit.radius, 1e-6))})`)
      return w.add(
        `RECTANGULAR_TRIMMED_SURFACE('${label}',#${surf},0.,${num(TWO_PI)},0.,${num(length)},.T.,.T.)`,
      )
    }

    case 'cone': {
      const length = Math.max(fit.length, 1e-6)
      const bottom = addScaled(fit.center, fit.axis, -length / 2)
      const pl = placement(w, bottom, fit.axis, orthoBasis(fit.axis)[0])
      const semi = (fit.halfAngle * Math.PI) / 180
      const surf = w.add(
        `CONICAL_SURFACE('',#${pl},${num(Math.max(fit.radius1, 1e-6))},${num(semi)})`,
      )
      return w.add(
        `RECTANGULAR_TRIMMED_SURFACE('${label}',#${surf},0.,${num(TWO_PI)},0.,${num(length)},.T.,.T.)`,
      )
    }

    case 'sphere': {
      const pl = placement(w, fit.center, [0, 0, 1], [1, 0, 0])
      const surf = w.add(`SPHERICAL_SURFACE('',#${pl},${num(Math.max(fit.radius, 1e-6))})`)
      return w.add(
        `RECTANGULAR_TRIMMED_SURFACE('${label}',#${surf},0.,${num(TWO_PI)},${num(-HALF_PI)},${num(HALF_PI)},.T.,.T.)`,
      )
    }

    // The whole ring as a surface: the round that was measured is a stretch
    // of it, and which stretch is the trim's business.
    case 'torus': {
      const pl = placement(w, fit.center, fit.axis, orthoBasis(fit.axis)[0])
      const surf = w.add(`TOROIDAL_SURFACE('',#${pl},${num(Math.max(fit.majorRadius, 1e-6))},${num(Math.max(fit.minorRadius, 1e-6))})`)
      return w.add(`RECTANGULAR_TRIMMED_SURFACE('${label}',#${surf},0.,${num(TWO_PI)},0.,${num(TWO_PI)},.T.,.T.)`)
    }

    // STEP has no paraboloid surface. A surface of revolution sweeping a
    // PARABOLA would do, but the surface is trimmed by the parabola's
    // parameter, which ISO 10303-42 and Open CASCADE's reader scale
    // differently (2·f·t against ρ), so the paraboloid would arrive at one size
    // here and another there; and as a body it reads back invalid. The
    // buildStepFile leaves paraboloids out.
    case 'paraboloid':
      throw new Error('A paraboloid has no STEP form.')

    // A circle is a curve in either form, the way a line is: reference
    // geometry to sketch against, not a body.
    case 'circle': {
      const pl = placement(w, fit.center, fit.normal, orthoBasis(fit.normal)[0])
      return w.add(`CIRCLE('${label}',#${pl},${num(Math.max(fit.radius, 1e-6))})`)
    }

    // An arc is its circle trimmed by angle. The parameters are radians from
    // the placement's reference direction, which is the sheet's +U, so the
    // sheet's angles are the file's. One that has come all the way round is
    // written as the circle it is.
    case 'arc': {
      const pl = placement(w, fit.center, fit.normal, fit.basisU)
      const r = num(Math.max(fit.radius, 1e-6))
      if (isFullTurn(fit.sweep)) return w.add(`CIRCLE('${label}',#${pl},${r})`)
      const circle = w.add(`CIRCLE('',#${pl},${r})`)
      return w.add(
        `TRIMMED_CURVE('${label}',#${circle},(PARAMETER_VALUE(${num(fit.start)})),(PARAMETER_VALUE(${num(fit.start + fit.sweep)})),.T.,.PARAMETER.)`,
      )
    }

    // A spline is a cubic B-spline in Bézier form: its poles as the control
    // points, every interior knot of multiplicity three and the ends of four,
    // so the poles are exactly the sheet's Béziers and CAD reads the curve
    // back to the bit. The knots are the sheet's chord-length parameter.
    case 'spline': {
      const poles = fit.poles.map((p) => w.add(`CARTESIAN_POINT('',(${vec(p)}))`))
      const segments = (fit.poles.length - 1) / 3
      const mults = [4, ...new Array<number>(Math.max(segments - 1, 0)).fill(3), 4]
      return w.add(
        `B_SPLINE_CURVE_WITH_KNOTS('${label}',3,(${poles.map((i) => `#${i}`).join(',')}),.UNSPECIFIED.,${
          fit.closed ? '.T.' : '.F.'
        },.U.,(${mults.join(',')}),(${fit.knots.map(num).join(',')}),.UNSPECIFIED.)`,
      )
    }
  }
}

/** Everything that is the same in both forms: the product, its definition and
 *  the unit-carrying geometric context every coordinate is read in. */
function writeContext(w: StepWriter, sourceName: string): { shape: number; geomCtx: number } {
  const appCtx = w.add(`APPLICATION_CONTEXT('automotive design')`)
  w.add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2010,#${appCtx})`)
  const prodCtx = w.add(`PRODUCT_CONTEXT('',#${appCtx},'mechanical')`)
  const product = w.add(
    `PRODUCT('Measured elements','Measured elements - ${esc(sourceName)}','',(#${prodCtx}))`,
  )
  w.add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part','',(#${product}))`)
  const formation = w.add(`PRODUCT_DEFINITION_FORMATION('','',#${product})`)
  const defCtx = w.add(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appCtx},'design')`)
  const definition = w.add(`PRODUCT_DEFINITION('design','',#${formation},#${defCtx})`)
  const shape = w.add(`PRODUCT_DEFINITION_SHAPE('','',#${definition})`)

  const lengthUnit = w.add(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))`)
  const angleUnit = w.add(`(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))`)
  const solidUnit = w.add(`(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())`)
  const uncertainty = w.add(
    `UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-3),#${lengthUnit},'distance_accuracy_value','')`,
  )
  const geomCtx = w.add(
    `(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncertainty}))GLOBAL_UNIT_ASSIGNED_CONTEXT((#${lengthUnit},#${angleUnit},#${solidUnit}))REPRESENTATION_CONTEXT('','3D'))`,
  )
  return { shape, geomCtx }
}

/** A bare root representation for the part's shape: what the bodies and the
 *  section groups hang off, and all a file with nothing but sections has at
 *  the top. */
function writeRoot(w: StepWriter, shape: number, geomCtx: number): number {
  const origin = placement(w, [0, 0, 0] as Vec3, [0, 0, 1] as Vec3, [1, 0, 0] as Vec3)
  const root = w.add(`SHAPE_REPRESENTATION('elements',(#${origin}),#${geomCtx})`)
  w.add(`SHAPE_DEFINITION_REPRESENTATION(#${shape},#${root})`)
  return root
}

/** Trimmed surfaces and curves, all in one geometric set. Returns the root
 *  representation the section groups hang off. */
function writeSurfaceBody(w: StepWriter, elements: StepElement[], shape: number, geomCtx: number): number {
  // A set must hold something: with nothing measured in 3D the file is its
  // sections alone, under a bare root.
  if (elements.length === 0) return writeRoot(w, shape, geomCtx)
  const items = elements.map((el) => writeElement(w, el.name, el.fit))
  const hasSurface = elements.some((el) =>
    ['plane', 'cylinder', 'cone', 'sphere', 'torus'].includes(el.fit.kind),
  )
  const set = w.add(
    `${hasSurface ? 'GEOMETRIC_SET' : 'GEOMETRIC_CURVE_SET'}('elements',(${items.map((i) => `#${i}`).join(',')}))`,
  )
  const rep = w.add(
    `${
      hasSurface
        ? 'GEOMETRICALLY_BOUNDED_SURFACE_SHAPE_REPRESENTATION'
        : 'GEOMETRICALLY_BOUNDED_WIREFRAME_SHAPE_REPRESENTATION'
    }('elements',(#${set}),#${geomCtx})`,
  )
  w.add(`SHAPE_DEFINITION_REPRESENTATION(#${shape},#${rep})`)
  return rep
}

/**
 * Solid bodies, sheet faces and — for the points and lines, which are neither
 * — one wireframe set.
 *
 * Each goes in a representation of its own, because the three kinds may not
 * share one: a representation of solids is an ADVANCED_BREP_SHAPE_
 * REPRESENTATION and nothing else may be in it. They hang off a plain root
 * representation through SHAPE_REPRESENTATION_RELATIONSHIP, which is how a
 * multi-body part is assembled in any file a CAD system writes, and it puts
 * each element in the tree under its own name.
 */
function writeSolidBody(w: StepWriter, elements: StepElement[], shape: number, geomCtx: number): number {
  const root = writeRoot(w, shape, geomCtx)
  const relate = (rep: number) => w.add(`SHAPE_REPRESENTATION_RELATIONSHIP('','',#${root},#${rep})`)
  const curves: number[] = []

  for (const el of elements) {
    const label = esc(el.name)
    switch (el.fit.kind) {
      case 'plane':
        relate(
          w.add(
            `MANIFOLD_SURFACE_SHAPE_REPRESENTATION('${label}',(#${writePlaneShell(w, el.name, el.fit)}),#${geomCtx})`,
          ),
        )
        break
      case 'cylinder':
        relate(
          w.add(
            `ADVANCED_BREP_SHAPE_REPRESENTATION('${label}',(#${writeCylinderSolid(w, el.name, el.fit)}),#${geomCtx})`,
          ),
        )
        break
      case 'cone':
        relate(
          w.add(
            `ADVANCED_BREP_SHAPE_REPRESENTATION('${label}',(#${writeConeSolid(w, el.name, el.fit)}),#${geomCtx})`,
          ),
        )
        break
      case 'sphere':
        relate(
          w.add(
            `ADVANCED_BREP_SHAPE_REPRESENTATION('${label}',(#${writeSphereSolid(w, el.name, el.fit)}),#${geomCtx})`,
          ),
        )
        break
      case 'torus':
        relate(
          w.add(
            `ADVANCED_BREP_SHAPE_REPRESENTATION('${label}',(#${writeTorusSolid(w, el.name, el.fit)}),#${geomCtx})`,
          ),
        )
        break
      default:
        // A point is a point and a line is a line in either form — there is no
        // body to make of them.
        curves.push(writeElement(w, el.name, el.fit))
    }
  }

  if (curves.length > 0) {
    const set = w.add(`GEOMETRIC_CURVE_SET('elements',(${curves.map((i) => `#${i}`).join(',')}))`)
    relate(
      w.add(`GEOMETRICALLY_BOUNDED_WIREFRAME_SHAPE_REPRESENTATION('elements',(#${set}),#${geomCtx})`),
    )
  }
  return root
}

/**
 * The sections, each as a wireframe representation of its own named after
 * the section and hung off the root the way a body is — so a section arrives
 * in the CAD tree as a group, with the points, lines, circles and arcs
 * measured on its sheet inside it, all lying in the plane it was cut in. The
 * same in both forms: curves are curves, and a group of them has no
 * topology to reject. A section nothing was measured on writes nothing.
 * An extruded outline goes before its group, a solid per block, in the
 * solids-and-faces form only.
 */
function writeSections(w: StepWriter, sections: StepSection[], root: number, geomCtx: number, style: StepStyle): void {
  for (const sec of sections) {
    const prisms = style === 'solids' ? (sec.prisms ?? []) : []
    prisms.forEach((prism, k) => {
      const name = prisms.length === 1 ? sec.name : `${sec.name} (${k + 1})`
      const rep = w.add(
        `ADVANCED_BREP_SHAPE_REPRESENTATION('${esc(name)}',(#${writePrismSolid(w, name, prism)}),#${geomCtx})`,
      )
      w.add(`SHAPE_REPRESENTATION_RELATIONSHIP('','',#${root},#${rep})`)
    })
    if (sec.elements.length === 0) continue
    const label = esc(sec.name)
    const items = sec.elements.map((el) => writeElement(w, el.name, el.fit))
    const set = w.add(`GEOMETRIC_CURVE_SET('${label}',(${items.map((i) => `#${i}`).join(',')}))`)
    const rep = w.add(
      `GEOMETRICALLY_BOUNDED_WIREFRAME_SHAPE_REPRESENTATION('${label}',(#${set}),#${geomCtx})`,
    )
    w.add(`SHAPE_REPRESENTATION_RELATIONSHIP('','',#${root},#${rep})`)
  }
}

/**
 * The complete STEP file for the given elements.
 *
 * `sourceName` is the scan the elements were measured on (recorded in the
 * product name), `timestamp` an ISO date-time for the header, `style` which of
 * the two forms above to write, `sections` the sections with what was
 * measured on their sheets — a group per section, after the elements.
 */
export function buildStepFile(
  elements: StepElement[],
  sourceName: string,
  timestamp: string,
  style: StepStyle = 'solids',
  sections: StepSection[] = [],
): string {
  elements = elements.filter((e) => hasStepForm(e.fit.kind))
  const w = new StepWriter()
  const { shape, geomCtx } = writeContext(w, sourceName)
  const root =
    style === 'solids'
      ? writeSolidBody(w, elements, shape, geomCtx)
      : writeSurfaceBody(w, elements, shape, geomCtx)
  writeSections(w, sections, root, geomCtx, style)

  return [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('Measured elements exported from ScanRuler'),'2;1');`,
    `FILE_NAME('${esc(sourceName)}','${esc(timestamp)}',(''),(''),'ScanRuler','ScanRuler','');`,
    `FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));`,
    'ENDSEC;',
    'DATA;',
    ...w.lines,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n')
}
