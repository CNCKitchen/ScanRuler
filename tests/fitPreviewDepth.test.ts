// SPDX-License-Identifier: AGPL-3.0-only
// The ghost of a pending fit lies exactly on the surface it was fitted to — a
// plane on a flat scan is coplanar with it — and drawn at the same depth the
// two fight for each pixel and stripe in dark bands. The committed shell has
// always been pulled forward in the depth test for this; the ghost must be too,
// without its vertices moving or its depth test going.
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import type { FitData } from '../src/core/types'
import { Overlays } from '../src/viewer/overlays'

vi.mock('../src/viewer/pinLabel', async (original) => ({
  ...(await original<typeof import('../src/viewer/pinLabel')>()),
  pinLabel: () => Object.assign(new THREE.Object3D(), { element: { remove() {} } }),
}))

const plane: FitData = {
  kind: 'plane',
  center: [1, 2, 3],
  normal: [0, 0, 1],
  basisU: [1, 0, 0],
  basisV: [0, 1, 0],
  extentU: 5,
  extentV: 4,
  sigma: 0.01,
  usedPoints: 100,
  regionSize: 100,
}

function makeOverlays() {
  const partGroup = new THREE.Group()
  const camera = new THREE.PerspectiveCamera()
  const overlays = new Overlays({
    partGroup,
    modelRadius: () => 10,
    invalidate: () => {},
    camera: () => camera,
    raycaster: new THREE.Raycaster(),
    occluder: () => null,
  })
  return { overlays, partGroup }
}

function meshesUnder(root: THREE.Object3D): Set<THREE.Mesh> {
  const found = new Set<THREE.Mesh>()
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) found.add(o as THREE.Mesh)
  })
  return found
}

/** The filled mesh setPreview adds, told apart by being new. */
function previewOf(overlays: Overlays, partGroup: THREE.Group, fit: FitData): THREE.Mesh {
  const before = meshesUnder(partGroup)
  overlays.setPreview(fit)
  const added = [...meshesUnder(partGroup)].filter((m) => !before.has(m) && m.material instanceof THREE.MeshStandardMaterial)
  expect(added).toHaveLength(1)
  return added[0]
}

/** The committed shell of the same fit, as an element. */
function shellOf(overlays: Overlays, partGroup: THREE.Group, fit: FitData): THREE.Mesh {
  overlays.updateOverlays([{ id: 1, name: 'E1', color: '#3366cc', fit, style: 'shell' }], [], [], [], true)
  const shell = [...meshesUnder(partGroup)].find((m) => m.userData.elementId === 1)
  expect(shell).toBeDefined()
  return shell!
}

function worldPositions(mesh: THREE.Mesh): number[] {
  mesh.updateWorldMatrix(true, false)
  const pos = mesh.geometry.getAttribute('position')
  const v = new THREE.Vector3()
  const out: number[] = []
  for (let i = 0; i < pos.count; i++) out.push(...v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).toArray())
  return out
}

describe('the ghost of a pending fit', () => {
  it('is pulled forward in the depth test as the committed shell is, so it does not stripe on its surface', () => {
    const { overlays, partGroup } = makeOverlays()
    const ghost = previewOf(overlays, partGroup, plane).material as THREE.MeshStandardMaterial
    const shell = shellOf(overlays, partGroup, plane).material as THREE.MeshStandardMaterial
    expect(shell.polygonOffset).toBe(true)
    expect(ghost.polygonOffset).toBe(true)
    expect(ghost.polygonOffsetFactor).toBe(shell.polygonOffsetFactor)
    expect(ghost.polygonOffsetUnits).toBe(shell.polygonOffsetUnits)
    // Toward the camera, not away from it.
    expect(ghost.polygonOffsetFactor).toBeLessThan(0)
    expect(ghost.polygonOffsetUnits).toBeLessThan(0)
  })

  it('keeps its depth test, writes no depth, and lies where the fit is', () => {
    const { overlays, partGroup } = makeOverlays()
    const ghostMesh = previewOf(overlays, partGroup, plane)
    const ghost = ghostMesh.material as THREE.MeshStandardMaterial
    expect(ghost.depthTest).toBe(true)
    expect(ghost.depthWrite).toBe(false)
    const shellMesh = shellOf(overlays, partGroup, plane)
    const at = worldPositions(ghostMesh)
    expect(at.length).toBeGreaterThan(0)
    // Every vertex on the fitted plane z = 3, and the same as the shell's.
    for (let i = 2; i < at.length; i += 3) expect(at[i]).toBeCloseTo(3, 9)
    expect(at).toEqual(worldPositions(shellMesh))
  })
})
