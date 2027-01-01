// SPDX-License-Identifier: AGPL-3.0-only
// The two ways of seeing a part other than plain shaded — see-through, and
// with its mesh drawn on — as the pieces every viewport that shows a part
// shares. Like the back-face flag, both are statements about a *part*, set
// on its own key of the view bar: the reference takes its settings in the
// main viewport and standing beside the scan in the split view alike, or the
// same part would answer differently on the two sides of the screen.
//
// See-through is a material setting. The mesh is a piece of shader, and that
// is the whole point of it: the triangle edges of a million-triangle scan
// drawn as lines would be a second index buffer three times the size of the
// first and a second pass over the whole part every frame, and at any
// distance where the triangles are smaller than a pixel, a solid block of
// line colour. Here each fragment works out how far it is from the nearest
// edge of its own triangle and darkens itself there, in the same pass that
// shades it: no second draw call, no line buffers, one byte per vertex of
// extra geometry (see core/geometry/wireSlots.ts), and lines that run
// together into an even shade on their own where the triangles get too
// small to show them.

import * as THREE from 'three'

/** How see-through a part is in the see-through mode. Light enough that two
 *  layers of scan still leave what is behind them readable, dense enough
 *  that the surface is still a surface. */
export const SEE_THROUGH_OPACITY = 0.4

/**
 * Dress a material solid or see-through. A see-through surface writes no
 * depth: it would otherwise punch holes in everything behind it, which reads
 * as missing scan data rather than as a translucent part. Flipping
 * `transparent` changes the program, so the material is marked for a rebuild
 * — a one-time cost per state, cached by three.js after that.
 */
export function setSurfaceOpacity(material: THREE.MeshStandardMaterial, opacity: number): void {
  const seeThrough = opacity < 1
  material.transparent = seeThrough
  material.opacity = opacity
  material.depthWrite = !seeThrough
  material.needsUpdate = true
}

export interface WireUniforms {
  uWire: { value: number }
}

/** A flag rather than two materials: switching the mesh on is a uniform
 *  write, not a shader recompile mid-session. */
export function wireUniforms(): WireUniforms {
  return { uWire: { value: 0 } }
}

/** How many of the canvas's pixels a pixel of the page spans, for every
 *  material that draws the mesh: the shader measures in the former, and a
 *  line is meant to be as wide on a dense display as on a plain one. One
 *  object for all of them — each viewport writes its own ratio before it
 *  draws (see setWirePixelRatio). */
const wirePixelRatio = { value: typeof window === 'undefined' ? 1 : Math.min(window.devicePixelRatio || 1, 2) }

/** Tell the mesh lines the pixel ratio of the canvas about to be drawn. */
export function setWirePixelRatio(ratio: number): void {
  wirePixelRatio.value = ratio
}

/** Vertex side: the corner slot comes in as one byte and goes out as its
 *  one-hot form in two vec4s, which the rasteriser then interpolates into the
 *  fragment's barycentric weights. */
const WIRE_GLSL_VERTEX = 'attribute float wireSlot;\nvarying vec4 vWireA;\nvarying vec4 vWireB;\n'
const WIRE_GLSL_VERTEX_BODY = `vWireA = step( abs( vec4( wireSlot ) - vec4( 0.0, 1.0, 2.0, 3.0 ) ), vec4( 0.5 ) );
	vWireB = step( abs( vec4( wireSlot ) - vec4( 4.0, 5.0, 6.0, 7.0 ) ), vec4( 0.5 ) );`

/** Half the width of a mesh line, in pixels of the page: an edge is drawn
 *  from the triangles on both sides of it, so a line is twice this wide. */
export const WIRE_HALF_WIDTH = 0.25
/** The narrowest half a line is drawn at, in pixels of the canvas, before
 *  it is drawn fainter instead: a line one pixel of the display wide. That
 *  is the finest there is — narrower and it is grey however dark it is
 *  drawn — and it keeps the mesh well under the edges a workspace draws over
 *  it (a pixel and a half of the page and up), so with both on those edges
 *  still stand out. */
export const WIRE_HALF_WIDTH_MIN = 0.5
/** The most of a dense mesh's surface its lines may take, and what is left
 *  of that once the triangles are smaller than a pixel — see wireEdge. */
export const WIRE_COVER = 0.5
export const WIRE_COVER_FAR = 0.3

/**
 * Fragment side. A corner's weight falls to zero along the edge opposite it,
 * and the length of its screen-space gradient says how many pixels one unit
 * of it spans — so weight over gradient is the distance to that edge in
 * pixels, and the least of them over the three corners is the distance to
 * the nearest edge. The length of the gradient, not fwidth: fwidth adds the
 * two axes' rates and overstates a slanted edge's by up to √2, which drew a
 * diagonal line that much thinner than one along an axis. The slots this
 * triangle does not use are zero everywhere with no gradient at all, and are
 * pushed out of the running.
 *
 * The same gradients give the triangle's size on screen: each is one over a
 * height of the triangle in pixels. Its size is read off the largest height
 * (the least gradient) — a third of it is the radius of the circle inside an
 * even triangle — so a long thin triangle out of CAD counts as long, not as
 * thin. A band of half the line's width along all three edges covers about
 * twice that half width over that radius of the triangle. Where the lines
 * would cover more of the face than WIRE_COVER they are drawn narrower, down
 * to WIRE_HALF_WIDTH_MIN, and dark all the way: a faint line reads as a
 * grey wash over the part, not as an edge. Only past that are they drawn
 * fainter, so the part darkens no further however small the triangles get:
 * from further off the lines run together into an even shade —
 * WIRE_COVER_FAR once a triangle is under a pixel — and neither vanish nor
 * turn a dense scan black.
 */
const WIRE_GLSL_PREAMBLE = `uniform float uWire;
uniform float uWirePixelRatio;
varying vec4 vWireA;
varying vec4 vWireB;
vec4 wireRate( vec4 w ) {
	vec4 x = dFdx( w );
	vec4 y = dFdy( w );
	return sqrt( x * x + y * y );
}
vec4 wirePixels( vec4 w, vec4 d ) {
	return mix( vec4( 1.0e4 ), w / max( d, 1.0e-7 ), step( 1.0e-7, d ) );
}
float wireEdge() {
	vec4 dA = wireRate( vWireA );
	vec4 dB = wireRate( vWireB );
	vec4 pA = wirePixels( vWireA, dA );
	vec4 pB = wirePixels( vWireB, dB );
	float px = min( min( min( pA.x, pA.y ), min( pA.z, pA.w ) ), min( min( pB.x, pB.y ), min( pB.z, pB.w ) ) );
	vec4 rA = mix( vec4( 1.0e4 ), dA, step( 1.0e-7, dA ) );
	vec4 rB = mix( vec4( 1.0e4 ), dB, step( 1.0e-7, dB ) );
	float radius = 1.0 / ( 3.0 * max( min( min( min( rA.x, rA.y ), min( rA.z, rA.w ) ), min( min( rB.x, rB.y ), min( rB.z, rB.w ) ) ), 1.0e-7 ) );
	float most = mix( ${WIRE_COVER.toFixed(2)}, ${WIRE_COVER_FAR.toFixed(2)}, smoothstep( 1.0, 3.0, 1.0 / radius ) );
	float fits = 0.5 * most * radius;
	float thinnest = ${WIRE_HALF_WIDTH_MIN.toFixed(2)};
	float halfWidth = clamp( fits, thinnest, max( ${WIRE_HALF_WIDTH.toFixed(2)} * uWirePixelRatio, thinnest ) );
	float line = 1.0 - smoothstep( halfWidth - 0.5, halfWidth + 0.5, px );
	return line * min( 1.0, fits / halfWidth );
}
`

/** Spliced in after the lit colour is written: the edge darkens whatever the
 *  surface came out as — bare part, element tint, deviation map — so it reads
 *  in both colour schemes and over every map. In the see-through mode the
 *  edges stay denser than the faces, which is what keeps a translucent part
 *  looking like a mesh rather than fog. */
const WIRE_GLSL_FRAGMENT = `if ( uWire > 0.5 ) {
		float wireEdge = wireEdge();
		gl_FragColor.rgb *= mix( 1.0, 0.12, wireEdge );
		gl_FragColor.a = max( gl_FragColor.a, wireEdge * 0.85 );
	}`

/** The shader object three.js hands to onBeforeCompile, as much of it as the
 *  splices need. */
export interface ShaderPatch {
  uniforms: { [name: string]: THREE.IUniform }
  vertexShader: string
  fragmentShader: string
}

/** Fold the mesh mode into a shader that other splices may already have
 *  amended. The include lines it hangs off are left in place, so the order
 *  of the splices does not matter. */
export function spliceWireframe(shader: ShaderPatch, uniforms: WireUniforms): void {
  shader.uniforms.uWire = uniforms.uWire
  shader.uniforms.uWirePixelRatio = wirePixelRatio
  shader.vertexShader =
    WIRE_GLSL_VERTEX +
    shader.vertexShader.replace(
      '#include <color_vertex>',
      `#include <color_vertex>\n\t${WIRE_GLSL_VERTEX_BODY}`,
    )
  shader.fragmentShader =
    WIRE_GLSL_PREAMBLE +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>\n\t${WIRE_GLSL_FRAGMENT}`,
    )
}

/** Patch a material that wants the mesh mode and nothing else. */
export function patchWireframe(material: THREE.Material, uniforms: WireUniforms): void {
  material.onBeforeCompile = (shader) => spliceWireframe(shader, uniforms)
}
