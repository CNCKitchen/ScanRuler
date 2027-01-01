// SPDX-License-Identifier: AGPL-3.0-only
// Wall thickness: its panel, map and pins.

export default {
  // ---- The model ----------------------------------------------------------
  'thickness.model': 'Model',
  'thickness.model.info.title': 'The scan',
  'thickness.model.info.part': 'The part as scanned — an <b>STL</b>, <b>PLY</b> or <b>OBJ</b> in millimetres. Nothing else is needed here: wall thickness is a property of the part itself, so there is no reference model and no alignment step.',
  'thickness.model.info.drop': 'Drop it anywhere in the window. Nothing is uploaded.',

  // ---- What the search looks for ------------------------------------------
  'thickness.measurement': 'Measurement',
  'thickness.method': 'Method',
  'thickness.method.info.title': 'How thickness is measured',
  'thickness.method.info.ray': '<b>Ray along the normal</b> fires a ray straight into the material at each point and takes how far it travels before it comes out the far side. Simple, and it is what most tools mean by wall thickness.',
  'thickness.method.info.sphere': '<b>Sphere across the wall</b> places a sphere halfway along that ray and grows it until it touches. It can never read longer than the ray and usually reads shorter, because it is not tied to the ray\'s direction: it finds a wedge square across, and the width of a block rather than the diagonal its corner points down.',
  'thickness.method.info.neither': 'Neither is wrong — the ray answers “how far through here”, the sphere answers “how much material is actually there”.',
  'thickness.method.ray': 'Ray along the normal',
  'thickness.method.sphere': 'Sphere across the wall',
  'thickness.max': 'Max. thickness',
  'thickness.max.hint.stop': 'Where the search stops. Nothing thicker than this is measured.',
  'thickness.max.hint.unmeasured': 'A point with nothing behind it inside this distance is left unmeasured rather than reported, which is what keeps a ray escaping through an open rim from coming back as a wall the length of the part.',
  'thickness.rays': 'Rays',
  'thickness.rays.info.single': 'A single ray along the normal reads the wall square-on, which over-reads wherever the surface is not parallel to the one behind it — a chamfer, a tapered rib, the inside of a corner.',
  'thickness.rays.info.cone': 'Spreading extra rays through a cone around the normal and keeping the shortest finds the true way across instead. More rays cost measurement time.',
  'thickness.rays.single': 'Single ray — fast',
  'thickness.rays.six': '6-ray cone — tighter',
  'thickness.rays.twelve': '12-ray cone — tightest',
  'thickness.cone.angle': 'Max. opening angle',
  'thickness.cone.angle.hint': 'How far off the normal the cone of rays may look for a shorter way across the wall.',
  'thickness.facing': 'Far surface must face back',
  'thickness.facing.info.rib': 'A surface nearly edge-on to the ray is a rib the ray is running alongside, or the rim of an open scan — not the far side of a wall.',
  'thickness.facing.info.on': 'With this on, such a hit is stepped over and the search carries on behind it, so the wall reported is the one a caliper would find.',
  'thickness.facing.normals': 'Max. deviation of normals',
  'thickness.facing.normals.hint': 'How far the surface a ray lands on may be from squarely facing it and still count as the other side of the wall. Anything beyond this is stepped over.',
  'thickness.measure': 'Measure wall thickness',
  'thickness.measure.again': 'Measure again',
  'thickness.measuring': 'Measuring…',
  'thickness.measure.hint': 'Everything above shapes the search, so changing it means measuring again.',

  // ---- How the result is read ---------------------------------------------
  'thickness.scale': 'Colour scale',
  'thickness.scale.info.colours': 'Red is thin, blue is thick. Both ends default to the spread of this part, so the first map you see uses the full range of colour on the walls it actually found.',
  'thickness.scale.info.caps': 'Anything past either end is drawn in a dark cap, so a wall beyond the scale cannot be mistaken for one sitting exactly on it.',
  'thickness.scale.info.repaint': 'Moving the ends only re-paints — nothing here is re-measured, and nothing above changes.',
  'thickness.scale.low': 'Thin end',
  'thickness.scale.low.hint': 'Wall thickness at the bottom of the scale — the red end. Anything thinner is drawn in a dark red cap.',
  'thickness.scale.high': 'Thick end',
  'thickness.scale.high.hint': 'Wall thickness at the top of the scale — the blue end. Anything thicker is drawn in a dark blue cap.',
  'thickness.min': 'Minimum wall',
  'thickness.limit': 'Thinner than',
  /** {limit} is a length with its unit. */
  'thickness.limit.hint.wall': 'The wall the <b>under {limit}</b> figure below the scale counts.',
  'thickness.limit.hint.tally': 'It is a tally only and does not change the colours. Set the thin end of the scale to the same number if you want the map itself to call it out.',

  // ---- What the status line says --------------------------------------------
  'thickness.status.measuring': 'Measuring wall thickness…',
  'thickness.status.measured': 'Wall thickness measured.',

  // ---- Said by App.tsx: the stage and the legend -----------------------------
  // The figures under the scale. {limit} is a bare figure in the units shown.
  'thickness.app.legend.min': 'min',
  'thickness.app.legend.max': 'max',
  'thickness.app.legend.mean': 'mean',
  'thickness.app.legend.sigma': 'sigma',
  'thickness.app.legend.under': 'under {limit}',
  'thickness.app.legend.thin': 'thin pts',
  'thickness.app.legend.measured': 'measured',
  // The front door, with no scan loaded.
  'thickness.app.start.title': 'Wall thickness',
  'thickness.app.start.blurb': 'Load a scan and measure how thick its walls are, everywhere at once. No reference model, no alignment. STL, PLY, OBJ, 3MF, GLB or STEP, in millimetres — everything stays in this browser.',
  // The chip over the stage once a scan is open.
  'thickness.app.chip.ready': 'Part loaded — measure its wall thickness in the panel',
} as const
