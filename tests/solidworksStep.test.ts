// SPDX-License-Identifier: AGPL-3.0-only
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { buildStepFile, type StepElement, type StepSection } from '../src/core/exportStep'
import type { ArcGeometry, SplineGeometry } from '../src/core/section/lift'
import type { ConeFit, CircleFit, CylinderFit, LineFit, PlaneFit, PointFit, SphereFit, TorusFit } from '../src/core/types'
import type { ShadowPiece } from '../src/core/section/shadow'
import { parseSTEP } from '../src/core/parsers/step'
import { toSolidWorks } from '../src/core/solidworks'
import type { Vec3 } from '../src/core/types'
import { openEdgeCount } from './helpers'
import { stepBuffer } from './stepFixtures'

const NO_STATS = { sigma: 0, usedPoints: 0, regionSize: 0 }
const STAMP = '2026-12-04T12:00:00'

const plane: PlaneFit = {
  kind: 'plane',
  center: [5, -8, 2],
  normal: [0, -1, 0],
  basisU: [1, 0, 0],
  basisV: [0, 0, 1],
  extentU: 7,
  extentV: 3,
  ...NO_STATS,
}
const cylinder: CylinderFit = { kind: 'cylinder', center: [0, 0, 10], axis: [0, 0, 1], radius: 4, length: 20, coverage: 360, ...NO_STATS }
const cone: ConeFit = {
  kind: 'cone',
  center: [20, 0, 5],
  axis: [0, 0, 1],
  halfAngle: 10,
  radius: 5,
  radius1: 4,
  radius2: 6,
  length: 10,
  coverage: 360,
  ...NO_STATS,
}
const sphere: SphereFit = { kind: 'sphere', center: [1, 2, 3], radius: 12.5, ...NO_STATS }
const torus: TorusFit = {
  kind: 'torus',
  center: [0, 40, 0],
  axis: [0, 1, 0],
  majorRadius: 20,
  minorRadius: 3,
  tubeCoverage: 90,
  spineCoverage: 360,
  ...NO_STATS,
}
const line: LineFit = { kind: 'line', center: [0, 0, 7], dir: [0, 1, 0], length: 30, ...NO_STATS }
const point: PointFit = { kind: 'point', center: [-1.5, 4, 2], ...NO_STATS }
const circle: CircleFit = { kind: 'circle', center: [10, 1, 7], normal: [0, 0, 1], radius: 4, ...NO_STATS }

const ELEMENTS: StepElement[] = [
  { name: 'Plane 1', fit: plane },
  { name: 'Cylinder 1', fit: cylinder },
  { name: 'Cone 1', fit: cone },
  { name: 'Sphere 1', fit: sphere },
  { name: 'Torus 1', fit: torus },
  { name: 'Line 1', fit: line },
  { name: 'Point 1', fit: point },
  { name: 'Circle 1', fit: circle },
]

const arc: ArcGeometry = {
  kind: 'arc',
  center: [10, 0, 5],
  normal: [1, 0, 0],
  basisU: [0, 1, 0],
  radius: 2,
  start: 0,
  sweep: Math.PI / 2,
  ...NO_STATS,
}
const spline: SplineGeometry = {
  kind: 'spline',
  poles: [
    [10, 0, 5],
    [10, 1, 5],
    [10, 3, 5],
    [10, 4, 5],
  ],
  knots: [0, 4],
  closed: false,
  ...NO_STATS,
}
const square: ShadowPiece[] = [
  { kind: 'line', from: [-5, -5], to: [5, -5] },
  { kind: 'line', from: [5, -5], to: [5, 5] },
  { kind: 'line', from: [5, 5], to: [-5, 5] },
  { kind: 'line', from: [-5, 5], to: [-5, -5] },
]
const SECTIONS: StepSection[] = [
  {
    name: 'Section 1',
    elements: [
      { name: 'Arc 1', fit: arc },
      { name: 'Spline 1', fit: spline },
    ],
    prisms: [
      {
        frame: { origin: [0, 0, 30], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] },
        outer: square,
        holes: [[{ kind: 'circle', center: [0, 0], radius: 2 }]],
        from: -1,
        to: 1,
      },
    ],
  },
]

const sha = (text: string) => createHash('sha256').update(text).digest('hex')

describe('STEP in ScanRuler’s own frame', () => {
  // The files as they were written before the SolidWorks turn existed: left
  // alone, the export must not move by a byte.
  it('is byte for byte what it was', () => {
    expect(sha(buildStepFile(ELEMENTS, 'scan.stl', STAMP, 'solids', SECTIONS))).toBe('ad05a5ed2d1fd627fb16c38365c36026ddc04d05b2ff6ef76ed1a483616004fe')
    expect(sha(buildStepFile(ELEMENTS, 'scan.stl', STAMP, 'surfaces', SECTIONS))).toBe('a1eb00cdc0d3ade952e70852a68e554b753cb8cb72204f034cdcb6e5fe2a2871')
  })
})

/** The DATA section's entities by id. */
const entities = (text: string) =>
  new Map(
    [...text.matchAll(/^#(\d+)=(.*);$/gm)].map((m) => [Number(m[1]), m[2]] as const),
  )

const coords = (entity: string): Vec3 => {
  const inner = entity.match(/\(([^()]*)\)\)$/)![1]
  return inner.split(',').map(Number) as Vec3
}

describe('STEP turned Y up for SolidWorks', () => {
  for (const style of ['solids', 'surfaces'] as const) {
    it(`is the same file with every point and direction turned (${style})`, () => {
      const flat = entities(buildStepFile(ELEMENTS, 'scan.stl', STAMP, style, SECTIONS))
      const upright = entities(buildStepFile(ELEMENTS, 'scan.stl', STAMP, style, SECTIONS, true))
      expect([...upright.keys()]).toEqual([...flat.keys()])
      let turned = 0
      for (const [id, was] of flat) {
        const now = upright.get(id)!
        if (/^(CARTESIAN_POINT|DIRECTION)\(/.test(was) && !isRootAxis(flat, id)) {
          expect(now.slice(0, now.indexOf('('))).toBe(was.slice(0, was.indexOf('(')))
          const want = toSolidWorks(coords(was), true)
          coords(now).forEach((c, k) => expect(c).toBeCloseTo(want[k], 9))
          turned++
        } else {
          // Radii, trim parameters, angles, names and the topology are a
          // rotation's to keep.
          expect(now).toBe(was)
        }
      }
      expect(turned).toBeGreaterThan(20)
    })
  }

  it('stands a plane, a cylinder and a section’s curves up', () => {
    const text = buildStepFile(ELEMENTS, 'scan.stl', STAMP, 'surfaces', SECTIONS, true)
    expect(text).toContain("FILE_DESCRIPTION(('Measured elements exported from ScanRuler','Turned Y up for SolidWorks'),'2;1');")
    const all = entities(text)
    const placementOf = (surface: RegExp) => {
      const [, entity] = [...all].find(([, e]) => surface.test(e))!
      const pl = all.get(Number(entity.match(/#(\d+)/)![1]))!
      return pl.match(/#\d+/g)!.map((r) => all.get(Number(r.slice(1)))!)
    }
    // The plane faced the front (−Y); in SolidWorks the front looks from +Z.
    const [, normal] = placementOf(/^PLANE\('',#\d+\)$/)
    expect(normal).toBe("DIRECTION('',(0.,0.,1.))")
    // The cylinder stood along Z; now along Y, its foot at the same height.
    const [foot, axis] = placementOf(/^CYLINDRICAL_SURFACE\(/)
    expect(axis).toBe("DIRECTION('',(0.,1.,0.))")
    expect(foot).toBe("CARTESIAN_POINT('',(0.,0.,0.))")
    // The section's arc lay in the plane x = 10 at height 5: the same plane,
    // height 5 now along Y.
    const [centre] = placementOf(/^CIRCLE\('',#\d+,2\.\)$/)
    expect(centre).toBe("CARTESIAN_POINT('',(10.,5.,0.))")
    expect(text).toContain("CARTESIAN_POINT('Point 1',(-1.5,2.,-4.))")
    // The representation's own axes stay the file's.
    expect(text).not.toContain("CARTESIAN_POINT('',(-0.")
  })

  it('reads back as the same closed body, standing along Y', () => {
    const { mesh, info } = parseSTEP(
      stepBuffer(buildStepFile([{ name: 'Cylinder 1', fit: cylinder }], 'scan.stl', STAMP, 'solids', [], true)),
    )
    expect(info.warning).toBeNull()
    expect(info.unsound).toBe(false)
    expect(openEdgeCount(mesh.indices!)).toBe(0)
    const lo = [Infinity, Infinity, Infinity]
    const hi = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < mesh.positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], mesh.positions[i + k])
        hi[k] = Math.max(hi[k], mesh.positions[i + k])
      }
    }
    expect(lo[1]).toBeCloseTo(0, 5)
    expect(hi[1]).toBeCloseTo(20, 5)
    for (const k of [0, 2]) expect(hi[k]).toBeLessThanOrEqual(4 + 1e-6)
  })
})

/** Whether a point or direction is one of the root representation's axes,
 *  which are the file's frame and stay put. */
function isRootAxis(all: Map<number, string>, id: number): boolean {
  const root = [...all.values()].find((e) => e.startsWith("SHAPE_REPRESENTATION('elements'"))
  if (!root) return false
  const pl = all.get(Number(root.match(/#(\d+)/)![1]))!
  return pl.match(/#\d+/g)!.some((r) => Number(r.slice(1)) === id)
}
