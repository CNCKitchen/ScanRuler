// SPDX-License-Identifier: AGPL-3.0-only
// The surface patch a click would take, lit on the part before it is made:
// its triangles under a thin film of colour with a line round them. What the
// Smart marking gesture shows under the cursor.

import * as THREE from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'

const OUTLINE_PX = 2.5
/** The film lets through what is marked already. */
const FILM = 0.42

export class PatchPreview {
  private film: THREE.Mesh
  private filmMaterial: THREE.MeshBasicMaterial
  private outline: LineSegments2
  private outlineMaterial: LineMaterial

  constructor(private parent: THREE.Object3D) {
    // Both in front of the surface they lie on, by the depth buffer's own
    // measure: moved out along the normals, they would come off a small part.
    const nearer = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }
    this.filmMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: FILM, depthWrite: false, side: THREE.DoubleSide, ...nearer })
    this.film = new THREE.Mesh(new THREE.BufferGeometry(), this.filmMaterial)
    this.film.renderOrder = 3
    this.outlineMaterial = new LineMaterial({ linewidth: OUTLINE_PX, worldUnits: false, ...nearer, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
    this.outline = new LineSegments2(new LineSegmentsGeometry(), this.outlineMaterial)
    this.outline.renderOrder = 4
    for (const o of [this.film, this.outline]) {
      o.visible = false
      o.raycast = () => {}
      parent.add(o)
    }
  }

  setColor(color: THREE.ColorRepresentation): void {
    this.filmMaterial.color.set(color)
    this.outlineMaterial.color.set(color)
  }

  /** Light the triangles: `across` as triangleAdjacency has it, `has` which
   *  triangles are of the patch, `planes` what cuts the part open. */
  show(positions: ArrayLike<number>, indices: ArrayLike<number>, across: Int32Array, triangles: ArrayLike<number>, has: (t: number) => boolean, planes: THREE.Plane[]): void {
    const film = new Float32Array(9 * triangles.length)
    const lines: number[] = []
    for (let i = 0; i < triangles.length; i++) {
      const t = triangles[i]
      for (let k = 0; k < 3; k++) {
        const a = 3 * indices[3 * t + k]
        for (let j = 0; j < 3; j++) film[9 * i + 3 * k + j] = positions[a + j]
        const o = across[3 * t + k]
        if (o >= 0 && has(Math.floor(o / 3))) continue
        const b = 3 * indices[3 * t + ((k + 1) % 3)]
        lines.push(positions[a], positions[a + 1], positions[a + 2], positions[b], positions[b + 1], positions[b + 2])
      }
    }
    this.film.geometry.dispose()
    this.film.geometry = new THREE.BufferGeometry()
    this.film.geometry.setAttribute('position', new THREE.BufferAttribute(film, 3))
    this.film.visible = true
    this.outline.geometry.dispose()
    this.outline.visible = lines.length > 0
    this.outline.geometry = new LineSegmentsGeometry()
    if (lines.length > 0) this.outline.geometry.setPositions(lines)
    const cut = planes.length > 0 ? planes : null
    for (const m of [this.filmMaterial, this.outlineMaterial]) {
      if ((m.clippingPlanes?.length ?? 0) !== planes.length) m.needsUpdate = true
      m.clippingPlanes = cut
    }
  }

  hide(): void {
    this.film.visible = false
    this.outline.visible = false
  }

  dispose(): void {
    for (const o of [this.film, this.outline]) {
      this.parent.remove(o)
      o.geometry.dispose()
    }
    this.filmMaterial.dispose()
    this.outlineMaterial.dispose()
  }
}
