// SPDX-License-Identifier: AGPL-3.0-only
// The Deviation workspace: scan against reference or element, its maps, pins and volume.

export default {
  // ---- What the scan is measured against ----------------------------------
  'deviation.against': 'Measure against',
  'deviation.against.info.title': 'What the deviation is measured from',
  'deviation.against.info.same': 'Both choices paint the same map onto the scan — a signed distance, warm where there is too much material and cool where there is too little. They differ in what the zero of that scale is.',
  'deviation.against.info.reference': 'A <b>reference model</b> is the whole nominal part. It answers "is this the shape it was drawn as", and needs the CAD file loaded and best-fitted onto the scan first.',
  'deviation.against.info.element': 'A <b>fitted element</b> is one plane, cylinder or sphere you measured on this scan in the 3D Measure workspace. It answers "is this face flat, is this bore round, does this surface sit where the datum says" — and since it was measured on the scan it is already in the scan\'s frame, so there is no reference file and no alignment.',
  'deviation.source.reference': 'Reference model',
  'deviation.source.reference.title': 'Measure the scan against the nominal CAD part, best-fitted onto the scan',
  'deviation.source.element': 'Fitted element',
  'deviation.source.element.title': 'Measure the scan against a plane, cylinder or sphere measured on this scan',

  // ---- The models ---------------------------------------------------------
  'deviation.model': 'Model',
  'deviation.models': 'Models',
  'deviation.model.info.title': 'The scan',
  'deviation.models.info.title': 'Scan and reference',
  'deviation.model.info': 'The part as measured — an <b>STL</b>, <b>PLY</b> or <b>OBJ</b> in millimetres. Drop it anywhere in the window. Measuring against an element needs nothing else: the element is measured on this same scan.',
  'deviation.models.info.both': 'The part as scanned, and the nominal CAD part it should match. Drop either one anywhere in the window. Nothing is uploaded.',
  'deviation.models.info.formats': 'The scan is an <b>STL</b>, <b>PLY</b> or <b>OBJ</b> in millimetres. The reference takes those too, and also a <b>STEP</b> file straight from CAD — its exact surfaces are tessellated here, finely enough that the conversion sits well below anything the scan can resolve.',
  /** Under the reference's name: its triangles, and the chord tolerance a STEP file was cut at. {tolerance} is a length with its unit. */
  'deviation.reference.detail.step': { one: '{n} triangle · STEP at {tolerance}', other: '{n} triangles · STEP at {tolerance}' },
  /** What the empty reference slot opens. */
  'deviation.reference.formats': 'STL, PLY, OBJ, 3MF, GLB or STEP',

  // ---- Best fit -----------------------------------------------------------
  'deviation.fit': 'Best fit',
  'deviation.fit.info.what': 'Brings the scan onto the reference before anything is measured. Rotation and translation only — no scale, so a scanner scale error stays visible in the map instead of being quietly absorbed by the alignment.',
  'deviation.fit.info.how': '<b>Align automatically</b> searches for the pose on its own and is what you want almost always. <b>Align by picking points</b> is the fallback for a part it gets wrong — usually one symmetric enough to match the wrong way round.',
  'deviation.fit.auto': 'Align automatically',
  'deviation.fit.aligning': 'Aligning…',
  'deviation.fit.stop': 'Stop aligning',
  'deviation.fit.stop.title': 'Stop the fit where it is — the alignment in hand is kept and nothing is measured. Esc does the same.',
  'deviation.fit.points': 'Align by picking points…',
  'deviation.fit.built': 'No best fit was run: the reference was modelled on this scan, in its frame, so the map shows the model\'s own offsets. <i>Align automatically</i> fits it anyway.',
  'deviation.fit.underconstrained': '⚠ The marked surface faces one way only, so the fit could correct the distance across it and nothing else — the part is still free to slide along it. Mark a second surface facing another way to pin it down.',
  'deviation.fit.ambiguous': 'Another starting pose fitted almost as well — this part may be symmetric enough to match the wrong way round. Check it against the reference, and pick points if it is wrong.',
  'deviation.fit.far': 'The scan is still far from the reference after fitting. Try aligning by picking points.',
  'deviation.measure': 'Measure deviation',
  'deviation.measuring': 'Measuring…',

  // ---- Local fine fit -----------------------------------------------------
  'deviation.local': 'Local fine fit',
  'deviation.local.info.optional': 'An optional second step, once the global fit is in — most parts do not need it.',
  'deviation.local.info.why': 'Scan spray, print supports, risers, fixturing and any geometry the reference does not have all pull on the whole-scan fit, and no number of passes will shake them loose. Mark the surfaces that really are the part and the fit is computed on those alone.',
  'deviation.local.info.only': 'Only the alignment narrows: the map that follows is still measured everywhere on the scan.',
  'deviation.local.start': 'Mark surface to fit on…',
  'deviation.local.scanHidden': '⚠ The scan is hidden, so there is nothing to mark on — show it again with the <b>Scan</b> key on the view bar. What is already marked is still there.',
  /** Said in the marking tools' ⓘ card, after what Esc does first. */
  'deviation.local.escape': 'Esc a second time closes this step and clears the marking.',
  'deviation.maxDistance': 'Max search distance',
  'deviation.local.maxDistance.what': 'How far a marked point may reach for reference surface while the fine fit runs.',
  'deviation.local.maxDistance.tight': {
    $by: 'units',
    in: 'Keep it tight: the global fit already has the part within a few thousandths, so 0.04 in is generous. Raising it lets the marked surface reach a neighbouring feature and settle onto that instead.',
    other: 'Keep it tight: the global fit already has the part within a few tenths, so a millimetre is generous. Raising it lets the marked surface reach a neighbouring feature and settle onto that instead.',
  },
  'deviation.local.fit': 'Fit on marked surface',
  'deviation.local.fitting': 'Fine fitting…',
  'deviation.local.stop': 'Stop fitting',
  'deviation.local.stop.title': 'Stop the fit where it is — the alignment in hand is kept, the marking stays as it is, and nothing is measured. Esc does the same.',
  /** {min} is the number of marked points a fine fit needs. */
  'deviation.local.need': 'Drag on the scan to mark the surface to fit on — at least {min} points. Alt-drag rubs out, Shift-drag still orbits.',
  'deviation.local.done.title': 'Closes this step and clears the marking — Esc does the same, once the camera has its buttons back',
  'deviation.mark.putAway': 'Put the marking tools away',
  'deviation.local.revert': 'Back to the global fit',

  // ---- The colour scale ---------------------------------------------------
  'deviation.scale': 'Colour scale',
  'deviation.scale.info.how': 'How the measured deviation is painted onto the scan. <b>Max</b> and <b>Min</b> are the two ends of the scale; anything past either end is drawn in a dark cap so it cannot be mistaken for the limit itself.',
  'deviation.scale.info.linked': 'The two are <b>linked</b> to start with: the scale runs evenly either side of zero, which sits at the centre, on green, and setting one end sets the other. The link key beside them sets them apart, for a part that is meant to be out one way more than the other — and links them again, as wide as the wider end. The figures at the ends of the scale beside the map set them too: click one and type.',
  'deviation.scale.info.sign': '<b>Positive is outside the reference</b> — material the reference does not have, painted warm. <b>Negative is inside it</b> — material the reference has and the scan does not, painted cool. Both ends of the scale say so beside the map.',
  /** {unit} is the unit lengths are shown in. */
  'deviation.scale.info.slider': {
    $by: 'units',
    in: 'The slider, there while the ends are linked, is logarithmic, so the same control serves a 0.001 in print and a 0.2 in warp. <b>Bands</b> replaces the continuous ramp with discrete steps, which is easier to read off a screenshot or a printed report.',
    other: 'The slider, there while the ends are linked, is logarithmic, so the same control serves a 0.02 {unit} print and a 5 {unit} warp. <b>Bands</b> replaces the continuous ramp with discrete steps, which is easier to read off a screenshot or a printed report.',
  },
  'deviation.scale.info.show': 'Showing and hiding what is on the stage changes nothing that was measured — it only changes what you are looking at.',
  'deviation.scale.max': 'Max',
  'deviation.scale.min': 'Min',
  'deviation.scale.link.linked': 'Max and Min are linked: the scale runs evenly either side of zero. Click to set them apart',
  'deviation.scale.link.apart': 'Max and Min are set apart. Click to link them again, evenly either side of zero, as wide as the wider end',

  // ---- What counts as measured --------------------------------------------
  'deviation.counts': 'What counts as measured',
  'deviation.maxDistance.element.what': 'How far off the element a scan point may be and still be measured.',
  'deviation.maxDistance.element.beyond': 'Beyond it the surface is left in plain grey and kept out of the statistics — which is what keeps a neighbouring feature inside the element\'s footprint from being reported as enormous error.',
  'deviation.maxDistance.element.display': 'Display only, so it can be dialled either way with the map following immediately. How far the element reaches <i>sideways</i> is set by extending it in the 3D Measure workspace.',
  'deviation.maxDistance.reference.what': 'How far a scan point may look for reference surface.',
  'deviation.maxDistance.reference.beyond': 'Beyond it there is nothing to deviate from, so that surface is left in plain grey and kept out of the statistics — which is what stops scan spray and a stray fixture from being reported as enormous error.',
  'deviation.maxDistance.reference.display': 'Display only: it never affects the alignment.',
  'deviation.facing.element': 'Surface must face the element',
  /** {unit} is the unit lengths are shown in. */
  'deviation.facing.element.info.plate': {
    $by: 'units',
    in: 'An element is a surface with a side to it, and only the scan surface lying on that side is the surface being measured. A plane fitted on the top of a 0.4 in plate reaches the underside of it too — and would report it as 0.4 in of missing material.',
    other: 'An element is a surface with a side to it, and only the scan surface lying on that side is the surface being measured. A plane fitted on the top of a 10 {unit} plate reaches the underside of it too — and would report it as ten millimetres of missing material.',
  },
  'deviation.facing.element.info.on': 'With this on, a scan point whose own normal points away from the element\'s is left out, so the far side of a wall and the back of a rib stay grey.',
  'deviation.facing.normals': 'Max. deviation of normals',
  'deviation.facing.element.hint': 'How far the scan may be from facing the way the element faces and still count. Wide enough to keep a genuinely warped surface, tight enough to leave the other side of a wall out.',
  'deviation.facing.reference': 'Reference must face the same way',
  'deviation.facing.reference.info.why': 'The nearest reference surface is not always the one a point came off. Across a thin wall, a point sunk more than half the wall\'s thickness is nearer the far side of the wall than its own — and reads too small, or with the wrong sign once it is through.',
  'deviation.facing.reference.info.on': 'With this on, reference surface facing away from the scan at that point is stepped over, and the point is measured against the nearest surface that faces its way. A point with no such surface anywhere near is left grey.',
  'deviation.facing.reference.info.else': 'Everywhere else the reading is the plain closest point, as before. Which way the scan faces is read off its own normals. Changing this measures the map again.',
  'deviation.facing.reference.hint': 'How far the reference surface may be from facing the way the scan does and still be measured against. 90° steps over only surface facing away. Tighter also re-reads the steep sides of edges the scan has rounded over, against the face beside the nearest one.',
  'deviation.tolerance': 'Tolerance ±',
  /** {tolerance} is a length with its unit. */
  'deviation.tolerance.hint.band': 'The band the <b>within ±{tolerance}</b> figure under the scale counts.',
  'deviation.tolerance.hint.tally': 'It is a tally, not a filter: it does not change the colours or what was measured. Set the range to the same number if you want the map itself to draw the line.',

  // ---- Deformation: the map as motion, and the model moved against it -------
  'deviation.deform': 'Deformation',
  'deviation.deform.playing': 'playing',
  'deviation.deform.info.title': 'Animated deformation',
  'deviation.deform.info.plays': 'Plays the map as motion, the way an FE package animates a deformed shape: the part moves from the shape it should have to the shape it was measured at, with the deviation multiplied by the <b>scale</b>, and back again, on a loop.',
  'deviation.deform.info.along.element': 'Each point moves along the line its deviation was measured on — straight off the element — so a warp, a twist or a wall leaning in shows as the part bending that way.',
  'deviation.deform.info.along.reference': 'Each point moves along the line its deviation was measured on — straight off the reference surface — so a warp, a twist or a wall leaning in shows as the part bending that way.',
  'deviation.deform.info.smoothed': 'What is exaggerated is how the part as a whole has deformed. The motion is smoothed over about a hundredth of the part’s size, so the scanner’s noise and the edges of holes stay at their true size and ride along instead of being blown up into fur. A reading past the end of the <b>colour scale</b> moves only as far as the end — the farther one, where the two were set apart — and points with no reading, the grey ones, stay where they are — widen the range to let more of the part move.',
  'deviation.deform.info.scale': 'The scale starts where the end of the colour scale moves by about a twentieth of the part, and follows the range until you set one. At <b>1×</b> the part moves exactly as far as it is out.',
  'deviation.deform.info.picture': 'Only the picture moves. The colours, the figures, the hover reading and the pins are the part as measured, and so is an exported scan.',
  'deviation.deform.animate': 'Animate the deformation',
  'deviation.deform.stop': 'Stop the animation',
  'deviation.deform.scale': 'Scale',
  /** {unit} is the unit lengths are shown in. */
  'deviation.deform.scale.hint': {
    $by: 'units',
    in: 'How many times the deviation is exaggerated at the far end of the loop. 1× is the part as measured; 20× moves a 0.005 in deviation by 0.1 in.',
    other: 'How many times the deviation is exaggerated at the far end of the loop. 1× is the part as measured; 20× moves a 0.1 {unit} deviation by 2 {unit}.',
  },
  'deviation.deform.smoothing': 'Smoothing',
  'deviation.deform.smoothing.hint': 'How far the deformation is averaged over the part, for the animation and the pre-deformed model alike. Low follows the scan closely and carries its noise; high keeps only the broad warp, and the model is moved smoothly, without steps. Starts at a hundredth of the part\'s size.',
  'deviation.deform.scanHidden': 'The scan is hidden, so there is nothing to watch move — show it again with the <b>Scan</b> key on the view bar.',

  'deviation.pre': 'Pre-deformed model',
  'deviation.pre.info.title': 'Export the model pre-deformed',
  'deviation.pre.info.saves': 'Saves the reference — your modelled part — moved the opposite way to the deformation the animation shows, as an STL. Made by the same process, a part that warps as this scan did should come out as the model was drawn.',
  'deviation.pre.info.vertex': 'Every vertex moves by minus the <b>scale</b> times the smoothed deformation at that place, the same motion the animation plays. At <b>1×</b> the model is corrected by exactly the amount the scan is out; less is for a process whose warp does not repeat in full.',
  'deviation.pre.info.cut': 'The model is cut finer first, because a flat face of two triangles can only tilt. <b>Longest edge</b> says how fine: the finer, the closer the model follows the field, and the larger the file. Edges are cut in step with their neighbours, so a closed model stays closed. Curved faces stay as faceted as the reference was — the cut adds vertices to move, not curvature.',
  'deviation.pre.info.counts': 'Every reading counts in full, however far past the end of the colour scale (the animation stops at the end; the file does not), and parts of the model with no scan near them stay where they are.',
  'deviation.pre.correction': 'Correction',
  'deviation.pre.correction.hint': 'How many times the measured deformation is undone. 1× moves the model by exactly as much as the scan is out, the other way.',
  'deviation.pre.edge': 'Longest edge',
  'deviation.pre.edge.hint': 'Mesh density of the exported model: no edge is left longer than this. Shorter follows the deformation more closely, and makes a larger file.',
  /** {longest} is a length with its unit. */
  'deviation.pre.triangles.capped': { one: '{n} triangle — at the limit; edges are left up to {longest}', other: '{n} triangles — at the limit; edges are left up to {longest}' },
  'deviation.pre.counting': 'Counting the triangles…',
  'deviation.pre.preview': 'Preview pre-deformed',
  'deviation.pre.preview.hide': 'Hide the pre-deformed preview',
  'deviation.pre.preview.title': 'Show the pre-deformed model in a second viewport beside the scan, in the same view',
  'deviation.pre.update': 'Update pre-deform',
  'deviation.pre.update.title': 'Work the preview out again from the correction and the longest edge now set',
  'deviation.pre.working': 'Working…',
  // What the preview holds, as sentences side by side. {longest} and {move} are lengths with their unit.
  'deviation.pre.info.triangles': { one: '{n} triangle.', other: '{n} triangles.' },
  'deviation.pre.info.triangles.capped': { one: '{n} triangle, edges left up to {longest}.', other: '{n} triangles, edges left up to {longest}.' },
  'deviation.pre.info.moved': 'Moved by up to {move}.',
  'deviation.pre.info.unmoved': { one: '{n} vertex beyond the scan stays.', other: '{n} vertices beyond the scan stay.' },
  'deviation.pre.info.stale': 'The settings have changed since: press Update.',
  'deviation.pre.export': 'Export pre-deformed STL',
  'deviation.pre.error.needsReference': 'The pre-deformed export needs a map against a reference part.',
  'deviation.pre.error.needsMap': 'Fit the scan onto the reference and measure the deviation first.',
  'deviation.pre.error.noPoints': 'The map has no measured points to deform by.',

  // ---- The foot of the panel ----------------------------------------------
  'deviation.copyReport': 'Copy report',
  'deviation.exportMesh.title.element': 'Save the scan as an STL or a 3MF where it now stands',
  'deviation.exportMesh.title.reference': 'Save the scan as an STL or a 3MF where it now stands — the best fit onto the reference is baked in',

  // ---- The element to measure against -------------------------------------
  'deviation.target': 'Element',
  'deviation.target.info.title': 'The element to measure against',
  'deviation.target.info.any': 'Any plane, cylinder or sphere from the 3D Measure workspace. They are all drawn on the part, so you can <b>click one on the model</b> instead of using the dropdown — the choice is the same either way.',
  'deviation.target.info.drawn': 'The map is measured over the element <b>as it is drawn</b> — extend it in the 3D Measure workspace with the grips and the measured region grows with it, which is how a plane fitted on one pad becomes a flatness map of the whole face it belongs to.',
  'deviation.target.info.noPoint': 'A point and a line are not offered: the distance to them has no side, so there is no zero for the scale to run warm and cool around.',
  'deviation.target.none': 'No plane, cylinder or sphere measured yet. Fit one on the scan in the 3D Measure workspace and it appears here.',
  'deviation.target.goto': 'Go to 3D Measure…',
  'deviation.target.measureTo': 'Measure to',
  'deviation.target.select': 'Select…',
  'deviation.target.show': 'Show elements on the part',
  'deviation.target.show.info.title': 'The elements on the part',
  'deviation.target.show.info.click': 'Every plane, cylinder and sphere the map could be measured against is drawn on the part, so that <b>clicking one chooses it</b> — the same choice as the dropdown above, made where you are looking. Switching this off takes them off the stage, and with them the clicking.',
  'deviation.target.show.info.border': 'The one in use is reduced to its <b>border</b>: it lies exactly on the surface being read, and a body there would wash the colour the reading is made of. It is also the one element a click passes straight through, so a click on the map it covers still pins a reading.',
  'deviation.target.show.info.hidden': 'An element hidden by its own eye in the 3D Measure workspace stays hidden here too.',
  'deviation.target.clickOne': 'Click one on the part, or pick it above.',
  // What the chosen element is, under the dropdown and in the report. Every value is a length with its unit, but {u}: a bare figure, its unit following with {v}.
  'deviation.target.is.plane': 'plane, {u} × {v} as drawn',
  'deviation.target.is.cylinder': 'cylinder, ⌀{diameter} × {length} as drawn',
  'deviation.target.is.torus': 'torus, tube R {tube} on a ring ⌀{ring}',
  'deviation.target.is.paraboloid': 'paraboloid, f {focal}, ⌀{diameter} as drawn',
  'deviation.target.is.sphere': 'sphere, ⌀{diameter}',

  'deviation.region': 'Measured region',
  'deviation.region.info.title': 'Which part of the scan is measured',
  'deviation.region.info.all': '<b>Everything the element bounds</b> maps every scan point within the element as drawn — the whole face a plane covers, all the way around a cylinder.',
  'deviation.region.info.marked': '<b>Marked surface only</b> restricts the map to a region you mark by hand, with the same window, brush and lasso the fits are marked with. Use it to read one pad, one land or one sector against the element while the rest of the surface stays out of the map and its statistics.',
  'deviation.region.info.yours': 'The region is yours until you clear it: it survives switching elements, so the same patch can be read against several datums in a row.',
  'deviation.region.all': 'Everything the element bounds',
  'deviation.region.marked': 'Marked surface only',
  /** Said in the marking tools' ⓘ card, after what Esc does first. */
  'deviation.region.escape': 'The region you have marked stays measured.',
  'deviation.region.empty': 'Nothing marked yet — the map is empty until you mark the surface to measure.',
  'deviation.region.count': { one: '{n} point in the marked region.', other: '{n} points in the marked region.' },
  'deviation.region.edit': 'Edit marked region…',

  'deviation.side': 'Material side',
  'deviation.side.info.title': 'Which side the material is on',
  'deviation.side.info.why': 'Positive deviation is always too much material, so the tool has to know which side of the element the part is. It reads that off the scan\'s own normals around the element when you choose it.',
  'deviation.side.info.bore': 'Inside a bore the material is on the <i>inner</i> side, and a fitted plane\'s normal points whichever way the fit happened to choose — so when the map comes out inverted, this is the control that fixes it.',
  'deviation.side.plane.along': 'along the normal',
  'deviation.side.plane.against': 'against the normal',
  'deviation.side.outside': 'outside the surface',
  'deviation.side.inside': 'inside the surface — a bore or a shell',
  'deviation.side.flip': 'Flip',

  // ---- The volume error ---------------------------------------------------
  'deviation.volume.title': 'Volume error',
  'deviation.volume.tally.measuring': 'measuring…',
  'deviation.volume.tally.regions': { one: '{n} region', other: '{n} regions' },
  'deviation.volume.info.what': 'The scan and the reference compared as solids rather than surfaces: on a grid of small cells, each cell inside one and not the other is an error, and touching cells make a region. <b>Excess</b> is material the reference has and the part has not, <b>missing</b> the other way round — a boss not modelled, a pocket not cut, wherever it is, behind a wall or inside a cavity too.',
  'deviation.volume.info.holes': 'Where the scan has a hole, the reference stands in for it. What the scan still does not say is <b>unsure</b>, never called an error. Within the tolerance of the scan\'s surface a difference is the scan\'s noise and not counted, and nothing thinner than about two cells is seen: the surface map stays the tool for fine offsets.',
  'deviation.volume.kind.excess': 'Excess',
  'deviation.volume.kind.missing': 'Missing',
  'deviation.volume.kind.unsure': 'Unsure',
  'deviation.volume.find': 'Find volume errors',
  'deviation.volume.findAgain': 'Find volume errors again',
  'deviation.volume.finding': 'Finding volume errors…',
  'deviation.volume.finding.percent': 'Finding volume errors… {percent} %',
  /** {tolerance} is a length with its unit. */
  'deviation.volume.hint': 'Material the model has too much of or lacks — a boss not modelled, a pocket not cut — as volumes. Takes some seconds on a large scan; uses the tolerance ±{tolerance}.',
  'deviation.volume.measuredAt': 'Measured at ±{was}; the tolerance is ±{now} now.',
  /** {cell} and {smallest} are lengths, {volume} a volume, each with its unit; {seconds} a figure. */
  'deviation.volume.cells': 'Cells {cell} — sees {smallest} and thicker. Of the reference\'s {volume}, in {seconds} s.',
  'deviation.volume.show': 'Show the regions',
  'deviation.volume.noRegion': 'No region bigger than a few cells.',
  /** A region's row: {kind} is deviation.volume.kind.*, {depth} a length with its unit. */
  'deviation.volume.region.name': '{kind} · {depth} deep',
  /** {volume} is a volume, {depth} and {thickness} lengths, each with its unit. */
  'deviation.volume.region.title.layer': '{kind}: {volume}, up to {depth} from the scan, about {thickness} thick — a layer: a face standing off. Click to frame it.',
  'deviation.volume.region.title.lump': '{kind}: {volume}, up to {depth} from the scan, about {thickness} thick — a lump: material there or not. Click to frame it.',
  'deviation.volume.more': { one: 'and {n} smaller.', other: 'and {n} smaller.' },

  // ---- The pinned readings, under any map ----------------------------------
  'deviation.pins': 'Pinned readings',
  /** {mod} is the platform's modifier key: Ctrl or ⌘. */
  'deviation.pins.hint': 'Hover the part for a live reading; click to pin one where you need a number. Shift-drag a box to pin the highest reading in it, {mod}-drag the lowest.',
  'deviation.pins.hideBehind': 'Hide pins behind the part',
  'deviation.pins.hideBehind.info.on': 'With this on, a pin whose spot is on the far side of the part, or behind a feature of it, is put away until the part turns to show it — so a part carrying many pins shows only the numbers of the face you are looking at.',
  'deviation.pins.hideBehind.info.off': 'Off, every pin shows through the part, wherever its spot is.',
  'deviation.pins.clear': 'Clear pins',
  'deviation.pins.menu.heading': 'Pin {no}',
  'deviation.pins.menu.copyReading': 'Copy reading',
  'deviation.pins.menu.copyPosition': 'Copy position',
  'deviation.pins.menu.remove': 'Remove pin',
  'deviation.pins.remove': 'Remove',

  // ---- The scale beside any map --------------------------------------------
  'deviation.legend.zero': 'Zero',
  'deviation.legend.cap.high': 'Beyond the top of the scale',
  'deviation.legend.cap.low': 'Beyond the bottom of the scale',
  /** The histogram's end bins; {value} is a figure as the scale writes it. */
  'deviation.legend.bin.under': 'under {value}',
  'deviation.legend.bin.over': '{value} and over',
  /** A histogram bin: how many points, and their share. */
  'deviation.legend.bin.count': '{n} pts · {percent} %',
  'deviation.legend.limit.high': 'Click to set the top of the scale',
  'deviation.legend.limit.low': 'Click to set the bottom of the scale',

  // ---- What the status line says --------------------------------------------
  'deviation.status.reading': 'Reading reference geometry…',
  'deviation.status.reading.step': 'Reading STEP file — tessellating the CAD surfaces…',
  // Once a reference is open: whole sentences, one after another.
  'deviation.status.loaded': { one: 'Reference loaded — {n} triangle.', other: 'Reference loaded — {n} triangles.' },
  /** {tolerance} is a length with its unit; {units} the file's own unit, as it names it. */
  'deviation.status.loaded.step': 'Tessellated from STEP at {tolerance} chord tolerance.',
  'deviation.status.loaded.step.converted': 'Tessellated from STEP at {tolerance} chord tolerance, converted from {units}.',
  'deviation.status.loaded.check': 'Check it is the right part, then align the scan to it.',
  'deviation.status.measured': 'Deviation measured.',
  'deviation.status.measured.reference': 'Deviation measured on the reference.',
  'deviation.status.measured.element': 'Deviation measured against {name}.',
  'deviation.status.volume': 'Volume error measured in {seconds} s.',
  'deviation.status.remeasuring.facing': 'Re-measuring the deviation under the new facing limit…',
  'deviation.status.stopping': 'Stopping the alignment…',
  'deviation.status.stopped': 'Alignment stopped — nothing was changed.',
  /** {rms} is a length with its unit. */
  'deviation.status.aligned': { one: 'Aligned — {rms} RMS over {n} point. Measure the deviation next.', other: 'Aligned — {rms} RMS over {n} points. Measure the deviation next.' },
  'deviation.status.fineFitted': { one: 'Fine fitted — {rms} RMS over {n} marked point. Re-measuring the deviation.', other: 'Fine fitted — {rms} RMS over {n} marked points. Re-measuring the deviation.' },
  'deviation.status.backToGlobal': 'Back to the global best fit — re-measuring the deviation.',
  /** {move} and {longest} are lengths with their unit; {scale} reads “1.5x”. */
  'deviation.status.pre.exported': { one: 'Pre-deformed model exported — {n} triangle, moved by up to {move} against the deformation at {scale}.', other: 'Pre-deformed model exported — {n} triangles, moved by up to {move} against the deformation at {scale}.' },
  'deviation.status.pre.exported.capped': { one: 'Pre-deformed model exported — {n} triangle — cut no finer than {longest}, the triangle limit, moved by up to {move} against the deformation at {scale}.', other: 'Pre-deformed model exported — {n} triangles — cut no finer than {longest}, the triangle limit, moved by up to {move} against the deformation at {scale}.' },
  'deviation.status.pre.unmoved': { one: '{n} vertex beyond the scan stayed where it was.', other: '{n} vertices beyond the scan stayed where they were.' },
  'deviation.align.stopped': 'Alignment stopped.',

  // ---- What the fit says while it works (built in the worker) ----------------
  'deviation.progress.align.axes': 'Aligning — measuring principal axes…',
  'deviation.progress.align.screening': 'Aligning — screening start {i} of {of}…',
  'deviation.progress.align.trying': 'Aligning — trying start {i} of {of}…',
  'deviation.progress.align.refining': 'Aligning — refining…',
  'deviation.progress.align.pass': 'Aligning — pass {pass}, mean deviation {mean} mm…', // units-ok: built in the worker, which holds no display units
  'deviation.progress.align.points': 'Aligning — refining from picked points…',
  'deviation.progress.align.points.selected': 'Aligning — refining from picked points, on the selected surface…',
  'deviation.progress.fine.reading': 'Fine fit — reading the marked surface…',
  'deviation.progress.fine.refining': 'Fine fit — refining on the marked surface…',
  'deviation.progress.fine.pass': 'Fine fit — pass {pass}, mean deviation {mean} mm…', // units-ok: built in the worker, which holds no display units
  'deviation.progress.volume.trees': 'Building the winding trees…',
  'deviation.progress.volume.surfaces': 'Preparing the surfaces…',
  'deviation.progress.volume.unscanned': 'Finding what of the reference no scan stands near…',
  'deviation.progress.volume.inside': 'Finding the inside of the reference…',
  'deviation.progress.volume.coarse': 'Reading the scan on a coarse grid…',
  'deviation.progress.volume.holes': 'Closing the scan’s holes with the reference…',
  'deviation.progress.volume.near': 'Reading the scan near its surface…',
  'deviation.progress.volume.tolerance': 'Dropping what lies within the tolerance…',
  'deviation.progress.volume.grouping': 'Grouping the cells into regions…',
  'deviation.progress.volume.measuring': 'Measuring the regions…',

  // ---- Why a fit refused ----------------------------------------------------
  'deviation.align.error.noMatch': 'No scan point found reference surface facing its way, so the scan was left where it was. Check that the scan and the reference are the same part, or pick a few point pairs to start from.',
  'deviation.align.error.fewPairs': 'Pick at least three point pairs — two cannot fix a rotation.',
  'deviation.align.error.unsolved': 'Could not solve the picked points.',
  'deviation.align.error.inLine': 'The picked points are nearly in a line — add one away from that line, so the rotation about it is fixed.',
  /** {min} is how many points a fit needs, {have} how many are selected. */
  'deviation.align.error.fewSelected': 'Select more surface — a fit needs at least {min} selected points, and this selection has {have}. Clear the selection to fit on the whole scan.',
  'deviation.align.error.fewMarked': 'Mark more surface — a local fit needs at least {min} marked points, and this selection has {have}.',
  'deviation.align.error.maxDistance': 'The maximum search distance must be greater than zero.',
  'deviation.align.error.noMarkedMatch': 'No marked point found reference surface within {distance} mm. Raise the maximum search distance, or run the global best fit first.', // units-ok: built in the worker, which holds no display units

  // ---- Said by App.tsx: the stage, the legend, the questions asked -----------
  /** Asked before a new reference replaces one that holds work. {file} is the file's name. */
  'deviation.app.replace.align': 'Opening {file} replaces the reference part. Lost with it: the best-fit alignment to it. Continue?',
  'deviation.app.replace.pins': { one: 'Opening {file} replaces the reference part. Lost with it: the pin on its map. Continue?', other: 'Opening {file} replaces the reference part. Lost with it: {n} pins on its map. Continue?' },
  'deviation.app.replace.both': { one: 'Opening {file} replaces the reference part. Lost with it: the best-fit alignment to it and the pin on its map. Continue?', other: 'Opening {file} replaces the reference part. Lost with it: the best-fit alignment to it and {n} pins on its map. Continue?' },
  // The reading under the pointer where there is none.
  'deviation.app.hover.noScan': 'no scan behind the reference',
  'deviation.app.hover.offElement': 'too far off the element',
  'deviation.app.hover.noReference': 'no reference in range',
  'deviation.app.pin.nothing': 'Nothing measured inside that window to pin.',
  // The figures under the scale.
  'deviation.app.legend.min': 'min',
  'deviation.app.legend.max': 'max',
  'deviation.app.legend.mean': 'mean',
  'deviation.app.legend.rms': 'RMS',
  'deviation.app.legend.sigma': 'sigma',
  'deviation.app.legend.matched': 'matched',
  // What the two ends of the scale mean.
  'deviation.app.ends.element.high': 'too much material',
  'deviation.app.ends.element.low': 'too little material',
  'deviation.app.ends.reference.high': 'outside the reference',
  'deviation.app.ends.reference.low': 'inside the reference',
  // The front door, with no scan loaded.
  'deviation.app.start.reference': 'Reference',
  'deviation.app.start.reference.what': 'The nominal CAD part — mesh or STEP',
  'deviation.app.start.element.title': 'Deviation from a fitted element',
  'deviation.app.start.reference.title': 'Deviation from a nominal part',
  'deviation.app.start.element.blurb': 'Load a scan, fit a plane, cylinder or sphere on it in the 3D Measure workspace, then map how far the surface strays from that ideal. No reference model, no alignment. STL, PLY, OBJ, 3MF, GLB or STEP, in millimetres — everything stays in this browser.',
  'deviation.app.start.reference.blurb': 'Load both, then best-fit the scan onto the reference and read the difference off the part. Scan and reference as STL, PLY, OBJ, 3MF or GLB in millimetres or a STEP file straight from CAD — everything stays in this browser.',
  // The chips over the stage that say which step is outstanding.
  'deviation.app.chip.needReference': 'Scan loaded — open the reference model in the panel, or drop it anywhere',
  'deviation.app.chip.ready': 'Both models loaded — align to fit the scan onto the reference',
  'deviation.app.chip.needElement': 'Click the element to measure against — or choose it in the panel',
} as const
