// SPDX-License-Identifier: AGPL-3.0-only
// The 2D Measure workspace: its panel, its editors, and what its sheet says.
// The kinds of element it shares with 3D Measure (point, line, circle), the
// dimension box and the common keys are in common.ts, dimension.ts and
// draft.ts; what is here is the sheet's own.

export default {
  // ---- The kinds of the sheet's own, on a key and in an element's name ----
  'flat.kind.arc': 'Arc',
  'flat.kind.spline': 'Spline',
  /** A tally of clicked features: the key, and the stem of its name. */
  'flat.kind.count': 'Count',
  /** A free note pinned to the sheet: the key, the box's head, a note with nothing typed. */
  'flat.kind.text': 'Text',

  // ---- What is on the sheet: the image, or a section -------------------
  'flat.source': 'Source',
  'flat.image': 'Image',
  'flat.image.formats': 'PNG, JPEG or PDF',
  /** An image's size in pixels, under its name. */
  'flat.image.size': '{width} × {height} px',
  'flat.source.info.title': 'What is measured',
  'flat.source.info.image': 'A flatbed scan of the part — a <b>PNG</b>, <b>JPEG</b> or <b>PDF</b> straight from the scanner (of a PDF, the scan on its first page). Scan at the highest optical resolution you have; the pixels are the measurement.',
  'flat.source.info.drop': 'Drop it anywhere in the window. Nothing is uploaded.',
  'flat.source.info.section': 'Or a <b>section</b>: the 3D scan cut with a plane in the 3D Measure workspace. Its edges lie on the sheet at true size already, so there is nothing to calibrate, and they are snapped to, fitted and measured exactly like an image’s. One source is on the sheet at a time; each keeps its own elements, dimensions and alignment, and finds them again when it comes back.',
  /** Label of the list that chooses what is on the sheet. */
  'flat.source.measure': 'Measure',
  'flat.source.option.image': 'Image — {name}',
  'flat.source.option.noImage': 'Flatbed image',
  /** {cut} is where the section lies: "along the X axis, 12 mm". */
  'flat.source.option.section': '{name} — {cut}',
  /** Under the list while a section is on the sheet. {scan} is the scan's file name, {cut} where the section lies. */
  'flat.section.status': {
    $by: 'kind',
    shadow: '<b>{name}</b>: {scan}, {cut}. The sheet is at the scan’s true size, origin at the projection plane’s centre — set an alignment to read coordinates off a feature.',
    other: '<b>{name}</b>: {scan} cut {cut}. The sheet is at the scan’s true size, origin at the cutting plane’s centre — set an alignment to read coordinates off a feature.',
  },
  'flat.section.status.unnamed': {
    $by: 'kind',
    shadow: '<b>{name}</b>: the scan, {cut}. The sheet is at the scan’s true size, origin at the projection plane’s centre — set an alignment to read coordinates off a feature.',
    other: '<b>{name}</b>: the scan cut {cut}. The sheet is at the scan’s true size, origin at the cutting plane’s centre — set an alignment to read coordinates off a feature.',
  },

  // ---- Calibration --------------------------------------------------------
  'flat.cal.title': 'Calibration',
  'flat.cal.info.scale': 'Every length this workspace reports is pixels divided by this scale. The file’s own dpi is only <b>nominal</b> — scanner transports are off by real fractions of a percent — so measure the scale off something true: scan a gauge block, calliper-measured part or gauge pin along with the part.',
  'flat.cal.info.modes': '<b>Known distance</b> takes two picks across the reference and its true length. <b>Known diameter</b> takes three or more picks around a circle’s edge and its true diameter.',
  'flat.cal.info.axes': 'Scanners err differently along the two axes. Calibrating X and Y separately needs a reference laid along each axis in turn.',
  // Where the scale stands. {unit} is the unit lengths are shown in.
  'flat.cal.status.calibrated': 'Calibrated: {scale} px/{unit}.',
  'flat.cal.status.calibrated.dpi': 'Calibrated: {scale} px/{unit} (≈{dpi} dpi).',
  'flat.cal.status.calibrated.xy': 'Calibrated: X {x} · Y {y} px/{unit}.',
  /** {width} and {height} are the image's size as lengths. */
  'flat.cal.status.nominal': 'Nominal, from the file: {dpi} dpi — {width} × {height}.',
  'flat.cal.status.none': 'The file declares no physical resolution — sizes are pixels until calibrated.',
  'flat.cal.distance': 'Calibrate on a known distance',
  'flat.cal.diameter': 'Calibrate on a known diameter',
  'flat.cal.split': 'Calibrate X and Y separately',
  'flat.cal.collect.distance': 'Click the two ends of the reference on the image ({have}/2). Zoom in first — the picks are the measurement.',
  'flat.cal.collect.distance.ready': 'Both ends picked — enter the true distance and apply.',
  'flat.cal.collect.diameter': 'Click points around the reference circle’s edge ({have}, need 3+).',
  'flat.cal.collect.diameter.ready': '{n} points around the edge — more spread the error. Enter the true diameter and apply.',
  'flat.cal.trueDistance': 'True distance',
  'flat.cal.trueDiameter': 'True diameter',
  'flat.cal.apply': 'Apply calibration',
  'flat.cal.undoPick': 'Undo pick',
  // Why a calibration was not applied.
  'flat.cal.error.notCollecting': 'The calibration tool is not collecting.',
  'flat.cal.error.section': 'A section is at true size already — there is nothing to calibrate.',
  'flat.cal.error.distance': 'The true distance must be a positive length.',
  'flat.cal.error.coincide': 'The two points coincide — pick the two ends of the reference.',
  'flat.cal.error.diagonal': 'To calibrate one axis, the reference must run along it — this one is diagonal. Align the reference with an image edge, or calibrate both axes together.',
  'flat.cal.error.diameter': 'The true diameter must be a positive length.',
  'flat.cal.error.circlePoints': 'A circle needs at least three points around its edge.',
  'flat.cal.error.noCircle': "Couldn't fit a circle through these points.",

  'flat.profiles': 'Scanner profiles',
  'flat.profiles.hint': 'A measured calibration describes the scanner at one resolution, not the image — save it once, apply it to every scan from that scanner.',
  'flat.profiles.choose': 'Choose profile…',
  'flat.profiles.placeholder': 'e.g. V600 @ 600 dpi',
  'flat.profiles.save': 'Save',

  // ---- Creating elements --------------------------------------------------
  'flat.create': 'Create element',
  'flat.create.info.start': 'Every measurement here starts with an element — a point, a line, a circle, an arc or a spline. Dimensions are then measured between them, never between raw pixels.',
  'flat.create.info.how': 'An element is <b>picked</b>, by clicking the points it runs through — with <b>Snap to edge</b> on, every click and drag lands on the nearest detected edge at subpixel — or on the center of a circle, an arc or a point when one is within reach — and <b>Alt</b> inverts that for one pick; any pin can be dragged afterwards; <b>fitted to an edge</b> from one click on it, the way a fit from a click works on the scan — the line or circle grows along the detected edge from the point you clicked and stops where the edge bends away, at a corner or into a fillet, so a click on one side of a part takes that side and a click on a hole’s rim takes the hole; <b>fitted to an edge region</b>, by clicking a detected edge to take all of it or dragging a box over it and letting every edge point inside feed the fit; or <b>constructed</b> from elements you already have — a midpoint, a circle’s center, the intersection of two lines, the circle through the centers of a bolt pattern. A construction’s sources are clicked on the sheet or chosen in the box.',
  'flat.create.info.created': 'Which of those a kind offers appears as <i>Created</i> once you choose it.',
  'flat.create.info.inHand': 'The kind stays in hand after <b>Create</b>, ready for the next one, as a sketch tool does — <b>Cancel</b> or <b>Esc</b> puts it down; on a box with picks in it, <b>Esc</b> first empties the box.',
  'flat.create.info.spline': 'A <b>spline</b> is the free curve a CAD sketch draws through fit points — a cam profile, an outline no arc fits. Click its points in order along the edge (they snap like any pick), click on the curve to insert a point there, and drag the <b>tangent handle</b> at any point to bend the curve through it the way you would in CAD; click a handle to let it go automatic again. Click the first point again to close the curve on itself, and it leaves the tool as a real spline in the SVG and the STEP file.',
  'flat.create.info.count': '<b>Count</b> is a tally rather than a fit: click the features one after another — the teeth of a gear, the holes in a flange — and each click wears the next number, pinned where you clicked.',
  'flat.create.info.text': '<b>Text</b> pins a free note to the sheet — a remark, a part number — wherever you click; drag it to move it, click it to change what it says.',
  'flat.create.info.keys': '<b>Enter</b> or a <b>middle click</b> creates whatever is pending; <b>Esc</b> discards it.',

  // The ways an element is made, in the Created list, and the line under it.
  'flat.method.throughPoints': 'Through points',
  'flat.method.fitToEdge': 'Fit to edge',
  'flat.method.edgeRegion': 'From edge region',
  'flat.method.point-pick': 'Picked point',
  'flat.method.point-pick.hint': 'Click the point on the image. Clicking again moves it.',
  'flat.method.point-midpoint': 'Midpoint',
  'flat.method.point-midpoint.hint': 'Halfway between two points or centers.',
  'flat.method.point-intersect': 'Line intersection',
  'flat.method.point-intersect.hint': 'Where two lines cross — the corner two edges meet at, however rounded the part is there.',
  'flat.method.point-center': 'Center point',
  'flat.method.point-center.hint': 'The center of a circle or arc, as a point of its own.',
  'flat.method.line-pick.hint': 'Click two or more points along the edge — more points give the best-fit line.',
  'flat.method.line-seed.hint': 'Click anywhere on a straight stretch of a detected edge — the line grows along the edge from there and stops where it bends away, at a corner or into a fillet.',
  'flat.method.line-edge.hint': 'Click a detected edge to take the whole of it, or drag a box along it — every edge point collected feeds the fit, strays from other edges are voted out.',
  'flat.method.circle-pick.hint': 'Click three or more points around the circle — more points give the best fit.',
  'flat.method.circle-seed.hint': "Click anywhere on a round stretch of a detected edge — the circle grows along the edge from there and stops where it leaves the arc; a hole's rim is taken all the way round.",
  'flat.method.circle-edge.hint': "Click the circle's detected edge to take the whole of it, or drag a box over it — every edge point collected feeds the fit, strays are voted out.",
  'flat.method.circle-centers': 'Through centers',
  'flat.method.circle-centers.hint': 'The best-fit circle through the centers of three or more holes, arcs or points — a bolt circle. Click each center on the sheet, or choose them below.',
  'flat.method.arc-pick.hint': 'Click three or more points along the arc — the fit covers what the points cover.',
  'flat.method.arc-edge.hint': "Click the arc's detected edge to take the whole of it, or drag a box along it — every edge point collected feeds the fit, strays are voted out.",
  'flat.method.spline-pick': 'Through fit points',
  'flat.method.spline-pick.hint': 'Click the points the curve runs through, in order along the edge — the curve bends smoothly through every one.',

  // The slots a construction is filled through.
  'flat.slot.lineA': 'Line A',
  'flat.slot.lineB': 'Line B',
  'flat.slot.center': 'Center {no}',
  'flat.slot.reference': 'Reference {no}',

  // ---- The box an element is created or edited in -----------------------
  'flat.draft.new': { $by: 'kind', point: 'New point', line: 'New line', circle: 'New circle', arc: 'New arc', spline: 'New spline', other: 'New element' },
  'flat.draft.create': { $by: 'kind', point: 'Create point', line: 'Create line', circle: 'Create circle', arc: 'Create arc', spline: 'Create spline', other: 'Create element' },
  'flat.snap': 'Snap to edge',
  'flat.draft.closed': 'Closed curve',
  'flat.draft.edgePoints': { one: '{n} edge point', other: '{n} edge points' },
  'flat.draft.clearPoints': 'Clear points',
  'flat.draft.freeTangents': 'Free tangents',
  'flat.draft.freeTangents.title': 'Every tangent automatic again — the curve as smooth as it can be through the points',
  // The line under the fields: what to do next. `.create` while the element
  // is new, `.save` while one is edited.
  'flat.draft.hint.seed.more.create': 'Click another stretch of the same edge to add it — the far side of a slot, a hole that breaks it — or create it.',
  'flat.draft.hint.seed.more.save': 'Click another stretch of the same edge to add it — the far side of a slot, a hole that breaks it — or save it.',
  'flat.draft.hint.seed.short': { one: '{n} edge point — not enough for a fit yet; click a longer stretch of edge.', other: '{n} edge points — not enough for a fit yet; click a longer stretch of edge.' },
  'flat.draft.hint.edge.more.create': 'Click another edge or drag another box to add more edge points, or create it.',
  'flat.draft.hint.edge.more.save': 'Click another edge or drag another box to add more edge points, or save it.',
  'flat.draft.hint.edge.short': { one: '{n} edge point — not enough for a fit yet; click a longer edge or drag a bigger box.', other: '{n} edge points — not enough for a fit yet; click a longer edge or drag a bigger box.' },
  'flat.draft.hint.point.create': 'Drag the pin to move it, click to place it again, or create it.',
  'flat.draft.hint.point.save': 'Drag the pin to move it, click to place it again, or save it.',
  'flat.draft.hint.spline.toGo': { one: '{n} more point to go — in order along the curve. Pins can be dragged.', other: '{n} more points to go — in order along the curve. Pins can be dragged.' },
  'flat.draft.hint.spline.more.create': 'Click to add the next point, or on the curve to insert one there. Drag a handle to set the tangent at its point, click it to let it go free again, or create it.',
  'flat.draft.hint.spline.more.save': 'Click to add the next point, or on the curve to insert one there. Drag a handle to set the tangent at its point, click it to let it go free again, or save it.',
  'flat.draft.hint.spline.close.create': 'Click to add the next point, or on the curve to insert one there; click the first pin to close the curve. Drag a handle to set the tangent at its point, click it to let it go free again, or create it.',
  'flat.draft.hint.spline.close.save': 'Click to add the next point, or on the curve to insert one there; click the first pin to close the curve. Drag a handle to set the tangent at its point, click it to let it go free again, or save it.',
  'flat.draft.hint.toGo.line': { one: '{n} more point to go — spread them along the line. Pins can be dragged.', other: '{n} more points to go — spread them along the line. Pins can be dragged.' },
  'flat.draft.hint.toGo.circle': { one: '{n} more point to go — spread them along the circle. Pins can be dragged.', other: '{n} more points to go — spread them along the circle. Pins can be dragged.' },
  'flat.draft.hint.toGo.arc': { one: '{n} more point to go — spread them along the arc. Pins can be dragged.', other: '{n} more points to go — spread them along the arc. Pins can be dragged.' },
  'flat.draft.hint.refine.create': 'More points refine the fit, drag a pin to move it, or create it.',
  'flat.draft.hint.refine.save': 'More points refine the fit, drag a pin to move it, or save it.',

  // Why a fit or a construction has no geometry — shown in the box.
  'flat.error.noEdge': 'No detected edge under the click — click on one of the detected edge lines.',
  'flat.error.clickPoint': 'Click the point first.',
  'flat.error.bothPoints': 'Both references must provide a point.',
  'flat.error.bothLines': 'Both references must be lines.',
  'flat.error.parallel': 'The lines are parallel — they do not intersect.',
  'flat.error.onePoint': 'The reference must provide a point.',
  'flat.error.everyPoint': 'Every reference must provide a point.',
  'flat.error.threeCenters': 'A circle needs at least three centers.',
  'flat.error.lineTwo': 'A line needs at least two points.',
  'flat.error.lineCoincide': 'The points coincide — they do not define a line.',
  'flat.error.three.circle': 'A circle needs at least three points.',
  'flat.error.three.arc': 'An arc needs at least three points.',
  'flat.error.noFit.circle': "Couldn't fit a circle through these points.",
  'flat.error.noFit.arc': "Couldn't fit an arc through these points.",
  'flat.error.regionFew.line': 'The region caught too few edge points for a line.',
  'flat.error.regionFew.circle': 'The region caught too few edge points for a circle.',
  'flat.error.regionFew.arc': 'The region caught too few edge points for an arc.',
  'flat.error.growFew.line': 'Too few edge points here for a line.',
  'flat.error.growFew.circle': 'Too few edge points here for a circle.',
  'flat.error.grow.line.short': "Couldn't fit a line at this point — too little straight edge under the click.",
  'flat.error.grow.line.curved': "Couldn't fit a line at this point — the edge here is curved. Click on a straight stretch of it.",
  'flat.error.grow.circle.straight': "Couldn't fit a circle at this point — the edge here is straight or not round. Click on the round part of the edge.",
  'flat.error.splineTwo': 'A spline needs at least two points.',
  'flat.error.splineThree': 'A closed spline needs at least three points.',
  'flat.error.splineCoincide': 'Two consecutive points coincide — move one of them apart.',
  'flat.error.noCurve': "Couldn't lay a curve through these points.",

  // An element's reading and the supporting figures under it.
  /** A closed spline's headline: {value} is its length. */
  'flat.primary.closed': '{value} · closed',
  'flat.detail.fitPoints': { one: '{n} fit point', other: '{n} fit points' },
  'flat.detail.tangents': { one: '{n} tangent set', other: '{n} tangents set' },
  /** How many points a fit used, abbreviated. */
  'flat.detail.points': { one: '{n} pt', other: '{n} pts' },

  // ---- A text note --------------------------------------------------------
  'flat.note.new': 'New text',
  'flat.note.place': 'Click the image where the text should sit.',
  'flat.note.says': 'Says',
  'flat.note.placeholder': 'Type here…',
  'flat.note.drag': 'Drag the label on the image to move it.',
  'flat.note.done': 'Done',
  /** In a note's row, where an element has its reading. */
  'flat.note.row': 'text',

  // ---- A count ------------------------------------------------------------
  'flat.count.new': 'New count',
  /** What a new count is called, with its number. */
  'flat.count.name': 'Count {no}',
  'flat.count.first': 'Click the first feature on the image.',
  'flat.count.next.create': '{n} counted — click the next feature, or create it.',
  'flat.count.next.save': '{n} counted — click the next feature, or save it.',
  'flat.count.tally': 'Tally',
  'flat.count.create': 'Create count',

  // ---- Dimensions ---------------------------------------------------------
  'flat.dim.info.what': 'Measurements between elements: point–point and point–line distances, the width between two near-parallel lines, the angle between two lines. Values follow the elements — re-fit or recalibrate and every dimension updates.',
  'flat.dim.info.alignment': 'Distances and angles between elements never change under an alignment.',
  'flat.dim.info.fill': 'Fill a slot from its dropdown, or click the element on the sheet — a circle or an arc by its edge or by the cross at its center, which is the point it measures from.',
  'flat.dim.type.point-point.hint': 'Straight-line distance between two points or centers.',
  'flat.dim.type.point-line': 'Point – Line',
  'flat.dim.type.point-line.hint': 'Perpendicular distance from a point to a line.',
  'flat.dim.type.line-line': 'Line – Line',
  'flat.dim.type.dist-line-line.hint': 'Distance between two near-parallel lines — the width of a slot or a wall.',
  'flat.dim.type.angle-line-line.hint': 'Angle between two lines (0–90°).',
  'flat.dim.label.toLine': 'Distance to line',
  'flat.dim.label.lineDistance': 'Line distance',
  'flat.dim.label.lineAngle': 'Line angle',
  'flat.dim.invalid.notParallel': 'The lines are {angle} apart — a distance between non-parallel lines has no meaning. Use an angle dimension instead.',
  'flat.dim.warn.footBeyond': 'The perpendicular foot lies beyond the measured section of the line.',
  'flat.dim.warn.offParallel': 'The lines are {angle} off parallel — the value depends on where along them it is taken.',
  'flat.dim.warn.beyondSecond': 'Measured beyond the fitted section of the second line.',
  'flat.dim.detail.linesApart': 'Lines {angle} apart',

  // ---- Report and drawing exports ------------------------------------------
  'flat.export.copy': 'Copy report',
  'flat.export.csv': 'Export CSV',
  'flat.export.svg': 'Export SVG',
  'flat.export.svg.title': 'Save the sheet as an SVG at true scale — the edges while they are shown and the visible elements, aligned and turned as shown — for a vector editor, a laser or a print at 1:1',
  'flat.export.dxf': 'Export DXF',
  'flat.export.dxf.title': {
    $by: 'units',
    in: 'Save the sheet as a DXF for CAD — inches on a sheet with a scale, y up, the origin on the alignment; every fit as its own entity, the edges while they are shown as polylines thinned to a sketch’s worth',
    other: 'Save the sheet as a DXF for CAD — millimetres on a sheet with a scale, y up, the origin on the alignment; every fit as its own entity, the edges while they are shown as polylines thinned to a sketch’s worth',
  },
  'flat.export.hint': 'The sheet as a drawing at true scale, aligned and turned as shown. SVG for a vector editor or a print at 1:1; DXF for CAD, the origin on the alignment and the edges thinned to a sketch’s worth.',

  // ---- Alignment, and how the sheet is shown --------------------------------
  'flat.align.title': 'Alignment',
  'flat.align.info.what': 'Aligns the sheet to the part instead of to the scanner glass: the first pick is the <b>origin</b>, the second sets <b>+X</b>. The sheet turns so that +X runs to the right of the screen, and coordinates and line angles read from the origin along it from then on. Distances and angles between elements never change under an alignment.',
  'flat.align.info.snap': 'Both picks snap to detected edges like any other pick — put the origin on a corner or a circle center, run X along a reference edge. The grid shows where the axes lie.',
  'flat.align.info.rotate': '<b>Rotate 90°</b> turns the sheet on the stage a quarter turn at a time on top of that — the image or the section as it is looked at, not the frame. Coordinates, the grid and every measurement stay where they are on the part.',
  'flat.align.info.mirror': '<b>Mirror</b> flips the sheet on the stage left-to-right or top-to-bottom, as it is shown. A flatbed scan is the part seen through the glass; mirrored, it is the part seen from above, the way a drawing shows it. Nothing measured moves — distances, diameters and angles between elements are what they were — and an alignment reads right-handed as shown, +X to the right and +Y up the screen, so coordinates and line angles compare with a drawing. The drawing exports come out mirrored the same way.',
  'flat.align.status.origin': 'Click the origin on the sheet.',
  'flat.align.status.x': 'Now click a point along +X — the grid follows the cursor.',
  'flat.align.status.aligned': 'Aligned to the part — +X runs right, coordinates read from the origin.',
  'flat.align.status.section': 'Section frame — origin at the centre of the cut.',
  'flat.align.status.image': 'Image frame — origin at the image’s bottom-left corner.',
  'flat.align.set': 'Set alignment',
  'flat.align.reset': 'Re-set alignment',
  'flat.align.grid': 'Show grid',
  'flat.turn': 'Rotate 90°',
  'flat.turn.ccw.title': 'Turn the sheet a quarter turn counter-clockwise',
  'flat.turn.cw.title': 'Turn the sheet a quarter turn clockwise',
  'flat.mirror': 'Mirror',
  'flat.mirror.lr.title': 'Mirror the sheet left-to-right (horizontally), as it is shown — a scan seen through the glass, shown as from above',
  'flat.mirror.tb.title': 'Mirror the sheet top-to-bottom (vertically), as it is shown',
  // How the sheet is shown while it is turned or mirrored.
  'flat.shown.half': 'Shown turned upside down — measurements are unchanged.',
  'flat.shown.ccw': 'Shown turned a quarter turn counter-clockwise — measurements are unchanged.',
  'flat.shown.cw': 'Shown turned a quarter turn clockwise — measurements are unchanged.',
  'flat.shown.mirror-lr': 'Shown mirrored left-to-right — nothing measured moves; an alignment reads +Y up as shown.',
  'flat.shown.mirror-tb': 'Shown mirrored top-to-bottom — nothing measured moves; an alignment reads +Y up as shown.',
  'flat.shown.mirror-lr-ccw': 'Shown mirrored left-to-right and turned a quarter turn counter-clockwise — nothing measured moves; an alignment reads +Y up as shown.',
  'flat.shown.mirror-lr-cw': 'Shown mirrored left-to-right and turned a quarter turn clockwise — nothing measured moves; an alignment reads +Y up as shown.',

  // ---- The edges on the sheet ----------------------------------------------
  'flat.edges.section': 'Section edges',
  'flat.edges.section.info.what': 'The polylines the cutting plane produced through the scan, drawn in teal over the sheet. They are what picks snap to and what an edge-region fit consumes — no detector runs, the cut is the edge.',
  'flat.edges.section.info.fine': {
    $by: 'units',
    in: 'The chains are as fine as the scan’s triangles: coarse on a decimated mesh, subpixel-dense on a fine one. Chains shorter than 0.04 in are dropped.',
    other: 'The chains are as fine as the scan’s triangles: coarse on a decimated mesh, subpixel-dense on a fine one. Chains shorter than a millimetre are dropped.',
  },
  'flat.edges.section.count': { one: '{n} edge chain from the cut.', other: '{n} edge chains from the cut.' },
  'flat.edges.cutting': 'Cutting the scan…',
  'flat.edges.section.show': 'Show section edges',
  'flat.edges.detect': 'Edge detection',
  'flat.edges.detect.info.what': 'The image is swept once for edges — where brightness turns over — and each edge comes out as a chain of subpixel points, drawn in teal over the scan. Fits will consume these chains; the overlay shows what they would have to work with.',
  'flat.edges.detect.info.sensitivity': 'Sensitivity decides how faint an edge still counts. Push it up if a real edge is missing, down if noise and paper texture come up as edges.',
  'flat.edges.detecting': 'Detecting edges…',
  'flat.edges.found': { one: '{n} edge chain found.', other: '{n} edge chains found.' },
  'flat.edges.none': 'No edges detected yet.',
  'flat.edges.sensitivity': 'Sensitivity',
  'flat.edges.show': 'Show detected edges',

  // The curvature comb's reading under the cursor. {radius} is a length.
  'flat.comb.label': 'Curvature',
  'flat.comb.straight': 'straight',
  'flat.comb.reading': 'R {radius}',
  'flat.comb.reading.convex': 'R {radius}, convex',
  'flat.comb.reading.concave': 'R {radius}, concave',
  'flat.comb.reading.smoothed': 'R {radius} (smoothed)',
  'flat.comb.reading.convex.smoothed': 'R {radius}, convex (smoothed)',
  'flat.comb.reading.concave.smoothed': 'R {radius}, concave (smoothed)',

  // ---- The viewport ---------------------------------------------------------
  'flat.viewer.failed': 'The 2D view could not be started.',
  'flat.viewer.webgl': 'This tool draws everything with WebGL, and your browser refused to create a WebGL context. Usually that means hardware acceleration is switched off or the graphics driver is blocklisted.',

  // ---- Said by the app around the workspace: the start page, the status
  // line, the chips on the stage ------------------------------------------
  'flat.app.start.title': 'Measuring a flatbed scan',
  'flat.app.start.blurb': 'Scan the part face-down on a flatbed scanner and open the image — then fit points, lines and circles to its edges and measure between them, the way a measuring microscope does. PNG, JPEG or a PDF straight from the scanner, at the highest optical resolution you have. Everything stays in this browser.',
  'flat.app.start.what': 'The flatbed scan of the part',
  'flat.app.reading': 'Reading image…',
  'flat.app.loaded': 'Image loaded — {file}.',
  'flat.app.loaded.page': 'Image loaded — page 1 of {pages} of {file}.',
  /** Asked before an image replaces one with measurements on it; {n} is how many. */
  'flat.app.replace': {
    one: 'Opening {file} replaces the image, and the item measured on it — elements, dimensions, counts and notes — go with it. Continue?',
    other: 'Opening {file} replaces the image, and the {n} items measured on it — elements, dimensions, counts and notes — go with it. Continue?',
  },
  'flat.app.copied': '2D measurement report copied to the clipboard.',
  'flat.app.export.csv': 'Measurements exported to {name}.',
  /** {summary} is what the drawing holds: "1,234 edge chains and 3 elements". */
  'flat.app.export.svg': 'Sheet exported to {name} — {summary}.',
  'flat.app.export.dxf': 'Drawing exported to {name} — {summary}.',
  // What a drawing holds: its edges, then its elements.
  'flat.app.drawn': '{edges} and {elements}',
  'flat.app.drawn.pieces': { one: '{n} outline piece (lines and arcs)', other: '{n} outline pieces (lines and arcs)' },
  'flat.app.drawn.chains': { one: '{n} edge chain', other: '{n} edge chains' },
  /** {tolerance} is a length with its unit. */
  'flat.app.drawn.chains.thinned': { one: '{n} edge chain thinned to {tolerance}', other: '{n} edge chains thinned to {tolerance}' },
  'flat.app.drawn.noEdges': 'no edges',
  'flat.app.drawn.hidden': 'the edges hidden',
  'flat.app.drawn.elements': { one: '{n} element', other: '{n} elements' },
  'flat.app.uncalibrated.metadata': 'UNCALIBRATED — sizes use the file’s nominal dpi. Calibrate against a known length in the panel.',
  'flat.app.uncalibrated.none': 'UNCALIBRATED — the file declares no scale, so sizes are pixels. Calibrate against a known length in the panel.',
  'flat.app.drop': 'Drop your PNG / JPEG / PDF scan here',

  // ---- An image or a PDF that will not open, and why ----------------------
  'flat.open.tooLarge': '{name} is too large to open: {width} x {height} pixels, more than the {million} million this app can decode.',
  'flat.open.pdf.encrypted': '{name} is encrypted — save it again without a password, or scan to PNG or JPEG.',
  'flat.open.pdf.noImage': '{name} has no scanned image on its first page — this reads scans saved as PDF, not drawings made of lines and text.',
  'flat.open.pdf.noSize': '{name}: the scan in it has no size.',
  'flat.open.pdf.drawnNoSize': '{name}: the scan in it is drawn at no size.',
  'flat.open.pdf.noPages': '{name} could not be read as a PDF: it has no pages.',
  'flat.open.pdf.loop': '{name} could not be read as a PDF: its pages loop.',
  'flat.open.pdf.filter': '{name}: the scan in it is compressed with {filter}, which this app does not read — scan to PNG or JPEG instead.',
  'flat.open.pdf.filter.unknown': '{name}: the scan in it is compressed with an unknown filter, which this app does not read — scan to PNG or JPEG instead.',
  'flat.open.pdf.predictor': '{name}: the scan in it is compressed with a TIFF predictor this app does not read — scan to PNG or JPEG instead.',
  /** {why} is the fault as the program names it, in English. */
  'flat.open.pdf.unreadable': '{name}: the scan in it could not be unpacked ({why}) — scan to PNG or JPEG instead.',
  'flat.open.pdf.bilevel': '{name}: the scan in it is stored black and white ({codec}), which this app does not read — scan in grey or colour, or to PNG.',
  'flat.open.pdf.jpeg2000': '{name}: the scan in it is stored as JPEG 2000, which a browser does not decode — scan to PNG or JPEG instead.',
  'flat.open.pdf.colourSpace': '{name}: the scan in it is in a colour space this app does not read — scan to PNG or JPEG instead.',
  'flat.open.pdf.bits': '{name}: the scan in it has {bits} bits a sample, which this app does not read.',
} as const
