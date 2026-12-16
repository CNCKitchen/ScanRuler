// SPDX-License-Identifier: AGPL-3.0-only
// The 3D Measure panel's own words: the model slot, the element kinds' keys,
// the lists of elements and sections with their rows, the origin, and the
// exports under them.

export default {
  'count.points': { one: '{n} point', other: '{n} points' },
  'count.triangles': { one: '{n} triangle', other: '{n} triangles' },

  // The model slot, in every workspace that opens a scan.
  'model.none.scan': 'No scan loaded',
  'model.none.reference': 'No reference loaded',
  'model.none.image': 'No image loaded',
  'model.dropHint': 'Drop it anywhere in the window.',
  /** The files a scan is opened from, and the unit they are read in. */
  'model.formats.scan': 'STL, PLY, OBJ, 3MF, GLB, STEP or XYZ/ASC/PTS · mm', // units-ok: the unit a scan file is read in, not the display's

  'panel.model': 'Model',
  'panel.model.info.title': 'The scan',
  'panel.model.info.formats': 'The part as measured — an <b>STL</b>, <b>PLY</b> or <b>OBJ</b> from your scanner. Drop it anywhere in the window, or use the button.',
  'panel.model.info.local': 'Units are assumed to be millimetres. Nothing is uploaded: the file is read and the whole measurement runs in this browser.',

  'panel.create': 'Create element',
  'panel.create.info.title': 'Elements',
  'panel.create.info.what': 'Every measurement here starts with an element — a plane, a cylinder, a sphere, a circle, a point or a line. Dimensions are then measured between them, never between raw triangles.',
  'panel.create.info.how': 'An element is either <b>fitted</b> to the scan, by clicking the feature and letting the tool find the surface; <b>picked</b> straight off the mesh, for a single point; or <b>constructed</b> from elements you already have — an axis through two circles, a midpoint between two points, a plane offset from another.',
  'panel.create.info.created': 'Which of those a kind offers appears as <i>Created</i> once you choose it.',
  'panel.create.info.inHand': 'The kind stays in hand after <b>Create</b>, ready for the next one, as a sketch tool does — <b>Cancel</b> or <b>Esc</b> puts it down; on a box with picks in it, <b>Esc</b> first empties the box.',
  'panel.create.info.section': '<b>Section</b> is not an element but a cut: the scan sliced with a plane taken across an element\'s direction, to be measured on the sheet of the 2D Measure workspace.',
  /** On a kind's key with no scan open, for a kind only a fit makes. */
  'panel.create.needsScan': { $by: 'kind', torus: 'A torus is fitted to a scan — open one first', other: 'A {noun} is fitted to a scan — open one first' },
  'panel.section': 'Section',
  'panel.section.title': 'Cut the scan with a plane, to measure the cut in the 2D Measure workspace',

  // A draft discarded with a marked surface on it, kept to be brought back.
  'panel.discarded.edit': 'Discarded edit of {name}',
  'panel.discarded.new': { $by: 'kind', other: 'Discarded {noun}' },
  'panel.discarded.hint': 'Its marked surface is kept until the next element is started — bring it back to carry on where you were, marking and all.',

  'panel.elements': 'Elements',
  'panel.elements.hideAll': 'Hide all elements in the viewport',
  'panel.elements.showAll': 'Show all elements',
  'panel.elements.fitting': 'fitting',
  /** A constructed element's row, on hover. {what} is the construction in words. */
  'panel.elements.linked': '{name}: {what} — linked, it follows its sources. Open it to unlink.',

  'panel.sections': 'Sections',
  'panel.sections.hideAll': 'Hide all sections in the viewport',
  'panel.sections.showAll': 'Show all sections',
  'panel.sections.edges': { one: '{n} edge', other: '{n} edges' },
  'panel.sections.measured': { one: '{n} element', other: '{n} elements' },
  'panel.sections.projecting': 'projecting',
  'panel.sections.cutting': 'cutting',
  'panel.sections.hint': 'Measure a section in the <b>2D Measure</b> workspace. What you fit on its sheet is drawn on the cut here and goes into the STEP file with the section.',

  'panel.step': 'STEP as',
  'panel.step.solids': 'Solids & faces',
  'panel.step.surfaces': 'Construction surfaces',
  'panel.step.info.title': 'What the STEP file contains',
  'panel.step.info.solids': '<b>Solids & faces:</b> each element as geometry CAD can build on — a plane as a bounded planar face with real edges, a cylinder and a sphere as closed solid bodies, each its own named body in the tree. Sketch on them, offset them, cut with them.',
  'panel.step.info.surfaces': '<b>Construction surfaces:</b> the same geometry as trimmed analytic surfaces and curves in one set, with no topology — the form metrology packages hand measured datums over in. Unmistakably reference geometry rather than a part, and the safer choice for an importer that chokes on bodies.',
  'panel.step.info.points': 'Points and lines are points and lines either way. Whatever an element has been extended to is what gets written, and a sphere, cylinder or circle given an assumed Ø when it was created is written at that Ø — everything else as measured.',
  'panel.step.info.sections': 'What was measured on a section\'s sheet in 2D Measure — its points, lines, circles and arcs — comes too, as curves lying in the cutting plane, in a group named after the section. Cut a section through a bore, fit its circle on the sheet, and CAD gets a circle in space to sketch on.',

  'panel.cloud': 'Point cloud as',
  'panel.cloud.ply': 'PLY (binary, with normals)',
  'panel.cloud.xyz': 'XYZ text (x y z nx ny nz)',
  'panel.cloud.info.title': 'What the point cloud contains',
  'panel.cloud.info.what': 'Every vertex of the scan with its normal, where the part now stands — any alignment or move you applied comes with it — for the reverse-engineering tools that model over points rather than triangles. Millimetres, like everything here.',
  'panel.cloud.info.ply': '<b>PLY:</b> binary and compact, read by Geomagic, CloudCompare, MeshLab, ReCap and most others. Points only, no faces — a reader that wants a cloud gets a cloud.',
  'panel.cloud.info.xyz': '<b>XYZ text:</b> one point per line, x y z nx ny nz — the universal fallback, the same file ASC readers take. Autodesk ReCap turns either into an RCP for AutoCAD and Inventor.',

  'panel.copySummary': 'Copy summary',
  'panel.exportStep': 'Export STEP',
  'panel.exportStep.title': 'Export the created elements — and what was measured on the sections, and the extruded shadows — as analytic geometry in a STEP file',
  'panel.exportMesh.title': 'Save the scan as an STL or a 3MF where it now stands — any alignment or move you applied comes with it',
  'panel.exportCloud': 'Export cloud',
  'panel.exportCloud.title': 'Save the scan as a point cloud where it now stands — every vertex with its normal, any alignment or move you applied included',

  // A row of a list: an element, a section, a dimension.
  'row.edit.title': 'Edit {name} — change what it is measured on or built from',
  'row.hide': 'Hide in viewport',
  'row.show': 'Show in viewport',
  'row.hide.title': 'Hide {name} in the viewport',
  'row.show.title': 'Show {name}',
  'row.delete.title': 'Delete {name}',

  // The origin at the head of the element list.
  'origin.name': 'Origin',
  'origin.title': 'Where zero is: the coordinate planes and axes the part is measured and modelled from',
  'origin.fold': 'Close the origin',
  'origin.unfold': 'Open the origin: the XY, XZ and YZ planes and the axes',
  'origin.hide': 'Hide the coordinate planes and axes',
  'origin.show': 'Show the coordinate planes at the origin',
  'origin.plane.title': 'The {name} through the origin',
  'origin.plane.offered': 'The {name} through the origin — offered wherever a construction or a section asks for a plane',
  'origin.plane.hide': 'Hide the {name}',
  'origin.plane.show': 'Show the {name} at the origin',
  // A plane's row while something being made asks for a plane: what a click does.
  'origin.pick.takeOut': 'Take the {plane} out of {slot}',
  'origin.pick.takeAs': 'Take the {plane} as {slot}',
  'origin.pick.letGo': 'Let the {plane} go',
  'origin.pick.cutAlong': 'Cut along the {plane}',
  'origin.axes': 'Axes',
  'origin.axes.title': 'The X, Y and Z arrows out of the zero point',
  'origin.axes.hide': 'Hide the axis arrows',
  'origin.axes.show': 'Show the axis arrows at the origin',

  'exportMesh.label': 'Export mesh',
  'exportMesh.stl': 'STL in millimetres',
  'exportMesh.stl-in': 'STL in inches',
  'exportMesh.3mf': '3MF',
  'exportMesh.stl.title': 'Binary STL in millimetres — every program reads it; the file does not say its units',
  'exportMesh.stl-in.title': 'Binary STL in inches, every vertex divided by 25.4 — for a program that reads an STL as inches; the file does not say its units',
  'exportMesh.3mf.title': '3MF — says it is in millimetres, keeps the part’s colours; slicers and most mesh editors read it',

  // The curvature comb, on the part and on the 2D sheet.
  'comb.name': 'Curvature comb',
  'comb.info.what': 'Shows how sharply every edge bends, along it: a tooth square to the edge, as long as the edge is curved there, and a line through the tips, the area between filled faintly.',
  'comb.info.onSheet': 'It runs along the edges on the sheet — a section’s cut, an image’s detected edges, a shadow’s outline — and along every arc, circle and spline fitted there, each in its colour.',
  'comb.info.onPart': 'It runs along every section on the part and the curves fitted on its sheet, in the section’s colour; the 2D Measure workspace shows the same comb with a reading under the cursor.',
  'comb.info.teeth': 'A straight run has no teeth. An arc has teeth all of one length — a fillet that is truly round shows a flat line through the tips — and a blend that is no arc has teeth that grow and shrink. Where a flat turns into a round is where the teeth start; the teeth stand on the side away from the centre of the bend, so where they cross over the edge turns the other way.',
  'comb.info.smoothing': 'A scanned or detected edge is noisy point to point, so it is read smoothed over the <b>Smoothing</b> length: wider is calmer, narrower follows smaller rounds. Smoothing turns a sharp change — a flat meeting a tangent arc — into a ramp about that long, with the true change in its middle; a ramp much longer than that is the blend itself. The radius of a round is read true whatever the smoothing, as long as the round is longer than it. Fitted curves and a shadow’s outline are exact and not smoothed.',
  'comb.info.length': '<b>Length</b> scales the teeth. Teeth too long to draw — a sharp corner — are cut short and drawn fainter.',
  'comb.smoothing': 'Smoothing',
  'comb.smoothing.hint': 'How long a stretch of a scanned or detected edge each reading is smoothed over. Fitted curves are exact and not smoothed.',
  'comb.length': 'Length',
  'comb.length.title': 'The teeth {scale}× as long as they are drawn by themselves',
} as const
