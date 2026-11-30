// SPDX-License-Identifier: AGPL-3.0-only
// The clip range takes in the coordinate planes at zero as well as the part,
// while they are shown: a part framed away from the origin would otherwise
// have them sliced by the near and far planes.
import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OrthoNavigator, type ClipSphere } from '../src/viewer/orthoNav'

function navigator(clip: ClipSphere): { nav: OrthoNavigator; camera: THREE.OrthographicCamera } {
  vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {} })
  const canvas = {
    addEventListener: () => {},
    removeEventListener: () => {},
    clientHeight: 600,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
  } as unknown as HTMLCanvasElement
  const camera = new THREE.OrthographicCamera(-4 / 3, 4 / 3, 1, -1, 0.01, 100)
  // Looking down -Z at a part centred 200 mm along it, away from the origin.
  camera.position.set(0, 0, 300)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const nav = new OrthoNavigator(camera, { target: new THREE.Vector3(0, 0, 200), update: () => {} } as unknown as OrbitControls, canvas, () => [], clip)
  return { nav, camera }
}

describe('the clip range with the coordinate planes at zero', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('brackets the part alone with none shown', () => {
    const { nav, camera } = navigator({ center: new THREE.Vector3(0, 0, 200), radius: 10 })
    nav.updateClipPlanes()
    // The origin, 300 mm in front of the camera, lies past the far plane.
    expect(camera.far).toBeLessThan(300)
  })

  it('reaches the origin and the planes around it while they are shown', () => {
    const { nav, camera } = navigator({ center: new THREE.Vector3(0, 0, 200), radius: 10, aboutOrigin: 40 })
    nav.updateClipPlanes()
    expect(camera.far).toBeGreaterThanOrEqual(340)
    // And still the part in front.
    expect(camera.near).toBeLessThanOrEqual(85)
  })
})
