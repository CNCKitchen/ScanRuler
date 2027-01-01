// SPDX-License-Identifier: AGPL-3.0-only
// The box an element is created or edited in: its hints and readings, the
// marking tools, the fields under a finished fit (assumed Ø, known Ø, align,
// extend), why a fit failed — and the point picker of the deviation
// workspace, which marks with the same tools.

export default {
  // ---- The draft box ----------------------------------------------------
  'draft.title.edit': 'Edit {name}',
  'draft.title.new': { $by: 'kind', other: 'New {noun}' },
  'draft.linked.note': 'Linked: built from the elements below, and rebuilt whenever one of them changes.',
  'draft.unlink': 'Unlink from its sources',
  'draft.unlink.title': 'Keep it where it stands now, as coordinates of its own: it no longer moves when its sources do, and stays if they are deleted',
  /** Label of the dropdown that says how the element is made: fitted, picked, constructed. */
  'draft.created': 'Created',

  'draft.surface': 'Surface',
  'draft.surface.auto': 'Found from a click',
  'draft.surface.paint': 'Marked by hand',
  'draft.surface.info.title': 'Which surface is fitted',
  'draft.surface.info.click': '<b>Found from a click:</b> click once on the feature and the patch grows outward across the scan on its own, stopping where the surface stops being flat or round enough to belong. Fast, and right most of the time.',
  'draft.surface.info.hand': '<b>Marked by hand:</b> take exactly the triangles you want — with a window, a round brush or a lasso, the same three tools the deviation workspace marks a local fine fit with. Use it when a click runs off across a fillet, when noise breaks the feature into unconnected patches, or when only part of a face is worth trusting.',
  'draft.surface.info.armed': 'Nothing is armed until you pick one of them: while a tool is live it takes the plain left-drag — it marks, and with Alt it rubs out — and <b>Navigate</b> or Esc hands it back to the camera. The right button still moves the view, and Shift-drag orbits either way.',

  'draft.search': 'Search on',
  'draft.search.auto': 'Whole scan',
  'draft.search.paint': 'Marked surface',
  'draft.search.info.title': 'Which surface the search may use',
  'draft.search.info.whole': '<b>Whole scan:</b> every triangle of the part takes part — the right choice for a clean scan of the part alone.',
  'draft.search.info.marked': '<b>Marked surface:</b> mark the part of the scan the search may use, with the same window, brush and lasso a hand-marked fit uses, and leave out what should not count — a fixture, a stamped number, a patch the scanner missed or smeared. Only the marked points are searched, and only the marked triangles are surface a mirror image may land on. The marking is saved with the element.',

  /** What a second Esc does while the draft's surface is being marked; the last sentence of the marking tools' help. */
  'draft.mark.escape': 'Esc a second time discards the element — its marking is kept in the panel, under a Restore button, until the next element is started.',

  'draft.seed': 'Seed plane (optional)',
  'draft.symmetry.find': 'Find symmetry plane',
  'draft.symmetry.again': 'Find again',
  'draft.symmetry.title': 'Reflect the scan through the seed — a coordinate plane, a plane element or a section; with none, through each of its principal planes — fit the reflection back onto the scan, and read the mirror plane off the fit',

  // The line under the fields: what to do next. {kind} is the element's kind,
  // or `search` where the marking is the surface a construction's search may use.
  'draft.hint.pickTool': { $by: 'kind', search: 'Pick a marking tool above, then drag over the surface the search may use.', other: 'Pick a marking tool above, then drag over the {noun}.' },
  'draft.hint.drag': { $by: 'kind', search: 'Drag over the surface the search may use to mark it.', other: 'Drag over the {noun} to mark it.' },
  'draft.hint.keepMarking': 'Keep marking to add more; Alt-drag rubs out.',
  'draft.hint.movePoint.save': 'Click again to move the point, or save it.',
  'draft.hint.movePoint.create': 'Click again to move the point, or create it.',
  'draft.hint.toGo': { one: '{n} more point to go — spread them around the {noun}.', other: '{n} more points to go — spread them around the {noun}.' },
  'draft.hint.refine.save': 'More points refine the fit, or save it.',
  'draft.hint.refine.create': 'More points refine the fit, or create it.',
  'draft.hint.patches': { $by: 'kind', other: 'Add more points if the {noun} is split across unconnected patches.' },

  'draft.preview': 'Preview',
  'draft.preview.marked': { one: '{n} point marked', other: '{n} points marked' },
  'draft.preview.picks': { one: '{n} pick', other: '{n} picks' },
  'draft.status.incomplete': 'Incomplete',
  'draft.status.nothingMarked': 'Nothing marked',
  'draft.status.pointsOf': '{have} of {need} points',
  'draft.status.noPoints': 'No points picked',
  'draft.status.fitting': 'Fitting…',
  'draft.status.failed': 'Failed',

  'draft.create': { $by: 'kind', other: 'Create {noun}' },
  'draft.undoPoint': 'Undo point',

  // The Fitting group under the box, while a surface fit is open.
  'draft.fitting.named': 'Fitting {name}',
  'draft.fitting.kind': { $by: 'kind', other: 'Fitting this {noun}' },
  'draft.method': 'Method',
  'draft.method.gaussian': 'Gaussian best-fit',
  'draft.usedPoints': 'Used points',
  'draft.usedPoints.all': 'All points',
  /** An outlier cut-off: {k} standard deviations. */
  'draft.usedPoints.sigma': '{k} sigma',
  'draft.usedPoints.info.fit': 'Every element is a Gaussian best fit — the plane, cylinder or sphere that minimises the squared distance to the points taken from the scan.',
  'draft.usedPoints.info.cutoff': 'This is the outlier cut-off. Points further from that first fit than the chosen multiple of the standard deviation are dropped and the fit is repeated, so scan noise, a stray edge triangle or a speck of spray cannot drag the result. Tighter cut-offs give a cleaner element from fewer points; <i>all points</i> keeps everything.',
  'draft.usedPoints.info.own': 'The setting belongs to this element: changing it re-fits this one from the points it was built on, and every other element keeps the cut-off it was measured with. Re-open an element to change its own. The last choice is what the next new element starts with.',

  // ---- The marking tools ------------------------------------------------
  'mark.navigate': 'Navigate',
  'mark.navigate.title': 'Marking off — orbit, pan and zoom as usual. What is marked stays marked.',
  'mark.window': 'Window',
  'mark.window.title': 'Drag a rectangle: every triangle inside it is marked',
  'mark.brush': 'Brush',
  'mark.brush.title': 'Drag over the surface with a round brush',
  'mark.lasso': 'Lasso',
  'mark.lasso.title': 'Draw a free outline: everything inside it is marked',
  'mark.face': 'Face',
  'mark.face.title': 'Click a face: the surface round the spot you click is marked, up to where it turns away',
  'mark.smart': 'Smart',
  'mark.smart.title': 'Point at a triangle: the plane, cylinder or other surface it lies on lights up, and a click marks it',
  'mark.brush.diameter': 'Brush diameter',
  /** {unit} is the unit lengths are shown in. */
  'mark.brush.size': 'Brush Ø ({unit})',
  'mark.off': 'Marking is off — the camera has both drags back.',
  'mark.on': 'Left-drag marks, Alt-drag rubs out.',
  'mark.on.face': 'Left-click marks a face, right-click rubs one out.',
  'mark.on.smart': 'Left-click marks the patch that is lit, right-click rubs it out.',
  'mark.info.title': 'Marking tools',
  'mark.info.tools': '<b>Window</b> marks every triangle inside a dragged rectangle. <b>Brush</b> paints with a round tip, for working along an edge. <b>Lasso</b> takes everything inside a free outline.',
  'mark.info.face': '<b>Face</b> takes a whole face at a click: the surface round the spot clicked that faces the same way, up to where it has turned away by more than the angle set — a flat up to its edges. Drag to take every face the cursor passes over, round a bore, say.',
  'mark.info.smart': '<b>Smart</b> works out what surface the spot under the cursor lies on — a plane, cylinder, cone, sphere, torus or a smooth freeform surface — and lights all of it once the cursor rests there. A click marks it, and each further click adds another. A fillet ends where the flat it runs into begins, which an angle cannot tell.',
  /** {mod} is the platform's modifier key: Ctrl or ⌘. */
  'mark.info.drags': 'While a tool is live it takes the plain left-drag, which marks, and with Alt rubs out. With the brush, {mod}-drag draws a straight line. The right and middle buttons still move the view, and Shift-drag still orbits. With Face and Smart, a right-click rubs out.',
  /** {escape} is a sentence of the caller's: what a second Esc does from there. */
  'mark.info.navigate': '<b>Navigate</b>, Esc, or clicking the live tool again hands the drags back to the camera; what is marked stays marked. {escape}',
  'mark.straight': 'Straight lines',
  'mark.straight.info.line': 'Each drag marks one straight line from where you press to where you let go. An outline shows what it will take, and nothing is marked until you let go.',
  'mark.straight.info.mod': '{mod}-drag does the same without this switch, and with the switch on it draws freehand. The line is straight on the screen and lies on whatever surface is under it.',
  'mark.face.angle': 'Face angle (°)',
  'mark.face.angle.label': 'Face angle',
  'mark.face.angle.info.edge': 'A face is the surface round the spot you click that faces the same way, to within this angle. It runs on from triangle to triangle and ends where the surface has turned further: at an edge, or part of the way round a rounded one.',
  'mark.face.angle.info.set': 'Lower it for the face to end sooner on a rounded edge; raise it to take more of a curved surface, or where the face comes out with gaps on a rough scan.',
  'mark.face.follow': 'Follow curved surfaces',
  'mark.face.follow.info.on': 'On, the angle is measured from each triangle to the next and not against the spot you click: the face follows a curved surface all the way — the wall of a bore, a fillet and the faces it runs into — and ends only at an edge sharper than the angle.',
  'mark.face.follow.info.scan': 'For a mesh with crisp edges, such as an STL exported from CAD. The edges of a scan are rounded in steps finer than any angle worth setting, and the face runs over them and round the part.',
  'mark.through': 'Mark through the part',
  'mark.through.info.off': 'Off, only surface you can see is taken: it has to face you, and a window or lasso takes only the surface in front, not what a nearer wall or rib hides behind it. A window dragged over a closed part cannot quietly mark the far wall as well.',
  'mark.through.info.on': 'On, the gesture goes straight through — useful for taking a whole rib or boss in one sweep, and for a scan whose normals came out inverted.',
  'mark.erase': 'Erase',
  'mark.erasing': 'Erasing',
  'mark.erase.title': 'The gesture takes marking away instead of laying it down — holding Alt inverts it for one drag',
  'mark.grow': 'Expand',
  'mark.grow.title': 'Take the marking one row of triangles further out',
  'mark.shrink': 'Contract',
  'mark.shrink.title': 'Take the marking one row of triangles back in',
  'mark.invert': 'Invert',
  'mark.invert.title': 'Mark everything that is not marked and rub out what is — to take all but a small piece, mark the piece and invert',
  'mark.clear': 'Clear marking',
  'mark.marked': 'Marked',

  // The line over the model while marking. {n} is how many points are
  // marked; {escape} what Esc does from there; {verb} one of the five below;
  // {target} what is being marked, as the object of the sentence: "the
  // plane", "the surface to fit on".
  'mark.chip.off': {
    0: 'Marking off — orbit and pan as usual · pick a tool in the panel to mark · {escape}',
    one: 'Marking off — orbit and pan as usual · pick a tool in the panel to mark · {n} point marked · {escape}',
    other: 'Marking off — orbit and pan as usual · pick a tool in the panel to mark · {n} points marked · {escape}',
  },
  'mark.chip.live': {
    0: '{verb} · Alt-drag rubs out · Shift-drag orbits · {escape}',
    one: '{verb} · {n} point marked · Alt-drag rubs out · Shift-drag orbits · {escape}',
    other: '{verb} · {n} points marked · Alt-drag rubs out · Shift-drag orbits · {escape}',
  },
  'mark.chip.window': 'Drag a window over {target}',
  'mark.chip.lasso': 'Draw a lasso around {target}',
  'mark.chip.face': 'Click a face to take it for {target}',
  'mark.chip.smart': 'Click a lit patch to take it for {target}',
  'mark.chip.straight': 'Drag a straight line over {target} · {mod}-drag draws freehand',
  'mark.chip.brush': 'Drag the brush over {target} · {mod}-drag draws a straight line',

  // ---- The point picker (deviation workspace): scan beside reference -----
  'split.points': 'Pick points',
  'split.points.title': 'Click to place the next point, and orbit, pan and zoom as usual',
  'split.window.title': 'Drag a rectangle: every triangle inside it is selected',
  'split.lasso.title': 'Draw a free outline: everything inside it is selected',
  'split.face.title': 'Click a face: the surface round the spot you click is selected, up to where it turns away',
  'split.smart.title': 'Point at a triangle: the plane, cylinder or other surface it lies on lights up, and a click selects it',
  'split.face.follow': 'Follow curves',
  'split.face.follow.title': 'Measure the angle from each triangle to the next and not against the spot clicked: the face follows a curved surface all the way and ends only at an edge sharper than the angle — for a mesh with crisp edges, not a scan',
  'split.straight': 'Straight',
  'split.straight.title': 'Each drag is a straight line from press to release — {mod}-drag inverts this for one drag',
  'split.erase.title': 'The gesture takes surface out of the selection instead of adding it — holding Alt inverts it for one drag',
  'split.through': '⧉ Through',
  'split.through.title': 'Go through the part: take surface facing away from you and surface hidden behind nearer surface as well — off, a window or lasso takes only what you can see',
  'split.grow.title': 'Take the selection one row of triangles further out',
  'split.shrink.title': 'Take the selection one row of triangles back in',
  'split.invert': 'Invert selection',
  'split.invert.title': 'Select everything that is not selected and drop what is — to fit on all but a fixture or a riser, select it and invert',
  'split.clear': 'Clear selection',
  'split.count.none': 'Nothing selected — the whole scan is fitted',
  'split.count.few': { one: '{n} point — too few to fit on, select more or clear it', other: '{n} points — too few to fit on, select more or clear it' },
  'split.count.selected': { one: '{n} point selected — only this is fitted', other: '{n} points selected — only these are fitted' },
  'split.scan': 'Scan',
  'split.reference': 'Reference',
  'split.step.selecting': 'Selecting the surface to fit on — drag on the scan',
  'split.step.scan': 'Click point {index} on the scan',
  'split.step.reference': 'Now click the same feature on the reference',
  'split.sub.selecting': 'Left-drag selects, Alt-drag takes it back, Shift-drag still orbits · Pick points when you are done',
  'split.sub.line': '{pairs} pairs, but they are nearly in a line — add one well away from it.',
  'split.sub.enough': '{pairs} pairs — enough to align. More improves the starting guess.',
  'split.sub.more': '{pairs} of 3 pairs. Spread them out: three points in a line cannot fix a rotation.',
  /** How far the picked pairs are from agreeing; {value} is a length. */
  'split.spread': 'picked spread {value}',
  'split.stop': 'Stop',
  'split.stopping': 'Stopping…',
  'split.align': 'Align from these points',

  // ---- Under a finished fit ---------------------------------------------
  'field.assumed': 'Assumed Ø',
  /** {measured} and {drawn} are an example: a measured diameter with its unit, and the round figure it was drawn at. */
  'field.assumed.info.designed': 'The diameter the feature was <b>designed</b> at, if you know it: what measures Ø {measured} was probably drawn at Ø {drawn}. Leave it empty if you don\'t — nothing is guessed for you.',
  'field.assumed.info.drawn': 'The element is drawn at this diameter, and the STEP export writes it instead of the measured one, so CAD receives the feature as designed. Nothing measured changes: the readouts, every dimension and every deviation map keep the fitted diameter. Elements without one are drawn and exported as measured.',
  'field.assumed.placeholder': 'measured {value}',
  'field.assumed.warning': 'Assumed Ø {assumed} is {off} away from the measured Ø {measured} — check for a typo.',

  'field.known': 'Known Ø',
  'field.known.info.sphere': 'The ball\'s diameter as it is <b>known</b> — a precision sphere, a gauge ball, the balls of a ballbar. The fit then holds this diameter and places only the centre.',
  'field.known.info.cylinder': 'The cylinder\'s diameter as it is <b>known</b> — a gauge pin, a dowel, a reamed bore. The fit then holds this diameter and places only the axis.',
  'field.known.info.partly': {
    $by: 'kind',
    sphere: 'On a ball scanned only partly, the free fit\'s diameter and the centre\'s position trade off against each other: a surface that reads a few µm off towards the edge of what was scanned moves both by several times that. Holding the true diameter takes that freedom away, so distances to the centre come out right.',
    other: 'On a cylinder scanned only partly, the free fit\'s diameter and the axis\'s position trade off against each other: a surface that reads a few µm off towards the edge of what was scanned moves both by several times that. Holding the true diameter takes that freedom away, so distances to the axis come out right.',
  },
  'field.known.info.uniform': {
    $by: 'kind',
    sphere: 'The other way round: a scan that reads uniformly large or small (spray, a scanner offset) moves a held centre by about that much towards the scanned side. The diameter the points give when it is free is shown below — it should be close to the known one.',
    other: 'The other way round: a scan that reads uniformly large or small (spray, a scanner offset) moves a held axis by about that much towards the scanned side. The diameter the points give when it is free is shown below — it should be close to the known one.',
  },
  'field.known.info.empty': {
    $by: 'kind',
    sphere: 'Leave it empty for a free fit. It belongs to this sphere alone.',
    other: 'Leave it empty for a free fit. It belongs to this cylinder alone.',
  },
  /** In the empty field: no diameter is held, the fit is free. */
  'field.known.placeholder': 'free',
  /** Under the field once a diameter is held. {diameter} is what the points give freely, {delta} its difference from the known one, {shift} how far holding it moved the centre or axis. */
  'field.known.free': {
    $by: 'kind',
    sphere: 'Free fit Ø {diameter} ({delta}) · centre moved {shift} by holding it',
    other: 'Free fit Ø {diameter} ({delta}) · axis moved {shift} by holding it',
  },

  'field.orient': 'Align',
  'field.orient.info.title': 'Aligning to a reference plane',
  'field.orient.info.turn': 'Turn the element onto its <b>designed</b> relation with a reference plane instead of keeping the direction the fit found: a face parallel to the base, a bore perpendicular to it, an axis running along it. The element keeps its measured position and size and pivots about its own centre by the smallest rotation that gets it there.',
  'field.orient.info.reference': 'The reference is one of the <b>coordinate planes</b>, a measured plane or a section, as the plane it was cut on. On a part that has been aligned — Auto-align or Align part, in the Alignment group — the coordinate planes are the part’s own, so a bore perpendicular to the XY plane stands square to the part’s base. Align the part again and the alignment goes along: to whichever coordinate plane its old one was turned onto — the XZ plane once the part is stood on its side — or, turned onto none, it comes off.',
  'field.orient.info.changes': 'Unlike an extension, this does change the element: its normal or axis, every dimension taken from it and what CAD receives. Sigma and form error stay the measurement\'s, and the unaligned fit is kept so the alignment follows the reference plane if that is ever edited or re-fitted. Deleting a reference plane drops the alignment and the element falls back to its measurement.',
  'field.orient.info.reports': 'The panel reports how far the measurement was from the aligned direction, and warns past {limit}°: a scanned feature that was made square comes out well under a degree off, so more than that usually means the wrong reference, the wrong relation — or a feature that was never designed square.',
  'field.orient.off': 'measured {deg}° off',
  'field.orient.reference': 'Reference',
  'field.orient.none': 'None — as measured',
  /** Label before the relation: "Plane is — Parallel to it". */
  'field.orient.planeIs': 'Plane is',
  'field.orient.axisIs': 'Axis is',
  'field.orient.parallel': 'Parallel to it',
  'field.orient.perpendicular': 'Perpendicular to it',
  'field.orient.unaligned': 'The part has not been aligned, so the coordinate planes are the scan’s own — right if it was exported square, arbitrary if it came straight off the scanner. Auto-align sets them from the part.',
  'field.orient.warning': 'Measured {deg}° off the aligned direction — more than the {limit}° an aligned feature is expected to be within. Check that the right reference and relation are chosen.',
  'field.orient.cannot': 'Cannot align: the direction stands straight on the reference plane, so there is no way to lay it into it.',
  'field.orient.unavailable': 'The reference plane is unavailable.',
  'field.orient.failed': 'Alignment failed.',

  'field.extend': 'Extend',
  'field.extend.info.title': 'Extending an element',
  'field.extend.info.how': 'How far past the surface it was measured on the element is <b>drawn and exported</b>. A cylinder grows out of each end, a plane out of each of its four edges — type the lengths here, or drag the grips on the element itself in the viewport.',
  'field.extend.info.uv': '<b>U</b> and <b>V</b> are the patch\'s own two axes, the ones its extents are reported along. The four fields sit in the same order as the four grips.',
  'field.extend.info.measured': 'Nothing measured changes: the fit, its sigma and the patch size it reports stay the surface the scan actually covered, and a dimension still warns when it leaves it. Only the shape you see and the shape CAD receives get longer. Negative values pull an edge back in.',
  'field.extend.info.inside': 'The one exception is a cylinder with <b>Fit only inside the span</b> on: the best fit then uses only the scanned surface between the two ends as drawn. Pull an end in past a rim the scanner caught badly — the mouth of a bore, a chamfer — and that part stops pulling on the axis and the diameter.',
  /** A cylinder's drawn length; {length} carries its unit. */
  'field.extend.long': '{length} long',
  'field.extend.start': 'Start',
  'field.extend.end': 'End',
  'field.extend.inside': 'Fit only inside the span',
  'field.extend.inside.title': 'Use only the scanned surface between the two ends as drawn',
  'field.extend.inside.info.title': 'Fitting inside the span',
  'field.extend.inside.info.pull': 'Pull an end in with a negative value, and with this on the surface beyond that end is left out of the best fit — for the mouth of a bore the scanner rounded off, or a chamfer that got swept into the cylinder.',
  'field.extend.inside.info.rerun': 'The fit re-runs whenever an end moves. Its diameter, sigma and point count are then the surface inside the span alone; the length it reports is still how far the scan reached, so the two numbers here stay measured from the same ends.',
  'field.extend.square': 'Make square',
  'field.extend.square.title': 'Grow the shorter axis out to the longer one, so the patch is square',
  'field.extend.reset.title': 'Back to exactly the measured surface',

  // ---- Why a fit failed -------------------------------------------------
  /** A reason said as it stands: what a search guided by an agent saw, in the agent's terms. Leave as it is. */
  'fit.verbatim': '{text}',
  'fit.view': 'Fit to view',
  'fit.view.title': 'Fit to view — bring the whole model back on screen, without turning it',

  /** {what} is the surface being marked, in English: surface, cylindrical surface, conical surface, sphere, round. {have} of the {min} points needed are marked. */
  'fit.marked.few': { $by: 'what', other: 'Paint more of the {what} — a fit needs at least {min} marked points, and this selection has {have}.' },
  'fit.marked.extent': 'Couldn\'t measure the extent of the marked surface.',

  'fit.plane.atPoint': 'Couldn\'t fit a plane at this point — try clicking in the middle of a flat surface, away from edges.',
  'fit.plane.marked.line': 'Couldn\'t fit a plane to the marked surface — the points lie along a line rather than spanning an area.',
  'fit.plane.marked.extent': 'Couldn\'t measure the extent of the marked surface — try marking a wider patch.',

  'fit.circle.three': 'A circle needs at least three points.',
  'fit.circle.coincide': 'The points coincide — they do not define a circle.',
  'fit.circle.onLine': 'The points lie on a line — they do not define a circle.',
  'fit.circle.failed': 'Couldn\'t fit a circle through these points.',

  'fit.sphere.atPoint': 'Couldn\'t fit a sphere at this point — try clicking nearer the middle of a sphere.',
  'fit.sphere.marked': 'Couldn\'t fit a sphere to the marked surface — it curves too little to place a centre. Mark more of the ball.',

  /** The known Ø typed for a sphere or cylinder is too far from what the surface gives. {free} and {held} are diameters with their unit. */
  'fit.held': {
    $by: 'kind',
    sphere: 'The surface here fits a sphere of Ø {free}, too far from the known Ø {held} to hold it — check the diameter, or that this is the ball meant.',
    other: 'The surface here fits a cylinder of Ø {free}, too far from the known Ø {held} to hold it — check the diameter, or that this is the cylinder meant.',
  },

  'fit.cylinder.atPoint': 'Couldn\'t fit a cylinder at this point. Try clicking on a clearly curved part of the cylindrical surface.',
  /** {found} lists what the search saw there and turned down, in figures (English). */
  'fit.cylinder.atPoint.found': 'Couldn\'t fit a cylinder at this point. Found {found}. Try clicking on a clearly curved part of the cylindrical surface.',
  /** The same where what was found is another shape — a prism, a cone — which clicking elsewhere would only find again. */
  'fit.cylinder.atPoint.other': 'Couldn\'t fit a cylinder at this point. Found {found}.',
  'fit.cylinder.marked.axis': 'Couldn\'t find an axis in the marked surface — it curves too little to be told from a plane. Mark more of the way around the cylinder.',
  'fit.cylinder.marked': 'Couldn\'t fit a cylinder to the marked surface.',
  'fit.cylinder.marked.length': 'Couldn\'t measure the length of the marked surface.',
  /** With "Fit only inside the span" on. {kept} of {total} points are inside; {min} are needed. */
  'fit.cylinder.span.few': 'Only {kept} of the {total} points lie inside the span — a fit needs at least {min}. Pull the ends back out, or switch the option off.',
  'fit.cylinder.span': 'Couldn\'t fit a cylinder to the surface inside the span.',
  'fit.cylinder.span.length': 'Couldn\'t measure the length of the surface inside the span.',

  'fit.cone.atPoint': 'Couldn\'t fit a cone at this point — try clicking in the middle of the tapered surface, away from its edges.',
  'fit.cone.marked.axis': 'Couldn\'t find an axis in the marked surface — it curves too little to be told from a plane. Mark more of the way around the cone.',
  'fit.cone.marked': 'Couldn\'t fit a cone to the marked surface.',

  'fit.torus.atPoint': 'Couldn\'t fit a torus at this point — try clicking on the middle of a round or a bend.',
  /** {why} is one of the two fit.torus.why entries. */
  'fit.torus.atPoint.refused': 'Couldn\'t fit a torus at this point: the one found was turned down — {why}.',
  'fit.torus.marked': 'Couldn\'t fit a torus to the marked surface — it has to curve two ways, like a fillet\'s round or a bend. Mark more of it.',
  'fit.torus.marked.refused': 'Couldn\'t fit a torus to the marked surface: {why}.',
  /** R is the torus's large radius, r the tube's. {limit} is a length with its unit. Not a sentence of its own: it follows a dash or a colon. */
  'fit.torus.why.major': 'R {R} is past the limit of {times} × the scan\'s diagonal ({limit}) — the surface bends too little the long way to place the spine; fit a cylinder or a B-spline surface',
  'fit.torus.why.minor': 'r {r} is past the limit of half the scan\'s diagonal ({limit})',

  'fit.paraboloid.atPoint': 'Couldn\'t fit a paraboloid at this point — try clicking on the middle of the surface.',
  /** {why} is one of the fit.paraboloid.why entries. */
  'fit.paraboloid.atPoint.refused': 'Couldn\'t fit a paraboloid at this point: the one found was turned down — {why}.',
  'fit.paraboloid.marked': 'Couldn\'t fit a paraboloid to the marked surface — it has to curve two ways, like a mirror or an antenna reflector. Mark more of it.',
  'fit.paraboloid.marked.refused': 'Couldn\'t fit a paraboloid to the marked surface: {why}.',
  /** Not sentences of their own: they follow a dash or a colon. {off}, {f}, {limit}, {sigma} and {diagonal} are lengths with their unit. */
  'fit.paraboloid.why.none': 'no paraboloid',
  'fit.paraboloid.why.vertex': 'the vertex lies {times} × the fitted region\'s diagonal from it ({off}), past the limit of {max} — the surface is too nearly flat, or curves one way only like a cylinder or a saddle, to be a paraboloid; fit a plane or a cylinder',
  'fit.paraboloid.why.deep': 'it is {times} × as deep as it is wide over the fitted region, past the limit of {max} — a spike or a tube more than a paraboloid; fit a cone or a cylinder',
  'fit.paraboloid.why.focal': 'the focal length {f} is past the limit of {times} × the scan\'s diagonal ({limit}) — the surface bends too little to place a focus; fit a plane or a sphere',
  'fit.paraboloid.why.scatter': 'the points scatter σ {sigma} about it, over {percent} % of the fitted region\'s diagonal ({diagonal}) — they are not one smooth paraboloid',
} as const
