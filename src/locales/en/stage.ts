// SPDX-License-Identifier: AGPL-3.0-only
// What the 3D Measure workspace says over the model and in the status strip:
// the guided hint of the moment, the instruction while something is being
// made, and what the tool reports once it has done it.

export default {
  // The guided hints: the chip over the model that goes with the ringing control.
  'hint.openScan': 'Open the scan you want to measure',
  'hint.openImage': 'Open the flatbed scan you want to measure',
  'hint.thickness': 'Part loaded — measure its wall thickness',
  'hint.createElement': 'Create the element once the fit looks right',
  'hint.addDimension': 'Add the dimension once both slots are filled',
  'hint.pickShape': 'Pick a shape to fit on the part — then click that feature on the scan',
  'hint.fitSecond': 'One element measured — fit a second one to measure between them',
  'hint.measureBetween': 'Two elements measured — now measure between them',
  'hint.deviation.noTarget': 'No plane, cylinder or sphere yet — fit one in the 3D Measure workspace',
  'hint.deviation.chooseTarget': 'Choose the element to measure against',
  'hint.deviation.openReference': 'Now open the reference — the nominal part from CAD',
  'hint.deviation.align': 'Both models loaded — fit the scan onto the reference',
  'hint.deviation.measure': 'Aligned — measure the deviation',

  // The instruction over the model while a click is waited for. “{slot}” is
  // the name of the field the click fills, as the panel shows it.
  /** Scale part: the two ends of a known length. {no} is 1 or 2. */
  'stage.scale.firstEnd': 'Click the scan — one end of the length (point {no} of 2) · Esc to stop picking',
  'stage.scale.otherEnd': 'Click the scan — its other end (point {no} of 2) · Esc to stop picking',
  'stage.section.pickAxis': 'Click the element to cut along — a plane, cylinder, cone, line or circle — or one of the XY, YZ, XZ planes, or choose in the panel',
  'stage.section.slide': 'Drag the arrow to slide the plane along its direction, a ring to tilt it, or type the offset in the panel',
  'stage.section.ready.create': 'Drag the arrow to slide the plane, a ring to tilt it · Enter or middle-click to create · Esc to discard',
  'stage.section.ready.save': 'Drag the arrow to slide the plane, a ring to tilt it · Enter or middle-click to save · Esc to discard',
  'stage.shadow.tilt': 'Drag a ring to tilt the plane and look along another direction',
  'stage.shadow.ready.create': 'Drag a ring to tilt the plane · Enter or middle-click to create · Esc to discard',
  'stage.shadow.ready.save': 'Drag a ring to tilt the plane · Enter or middle-click to save · Esc to discard',
  /** Align part, picking points on the scan: point {no} of the {of} the step takes. */
  'stage.align.pick.primary': 'Click the scan — point {no} of {of} on the face to set on a plane · Esc to stop picking',
  'stage.align.pick.secondary': 'Click the scan — point {no} of {of} along the edge to align with the axis · Esc to stop picking',
  'stage.align.pick.origin': 'Click the scan — point {no} of {of} for the zero point · Esc to stop picking',
  'stage.align.proposal': 'This is the pose the scan suggests — change a side or a direction in the panel if it is not yours, then press Confirm alignment',
  'stage.align.start': 'The coordinate planes show where the part is going — set a face on one of them via the panel',
  'stage.align.more': 'Add an axis (step 2) or a zero point (step 3) if you need them — then press Confirm alignment',
  'stage.construct.pointOrScan': 'Click the scan or a point element for “{slot}”',
  'stage.construct.scan': 'Click the scan to pick “{slot}” · Esc to stop picking',
  'stage.construct.element': 'Click an element in the viewport for “{slot}” — or choose it in the panel',
  'stage.dim.element': 'Click an element in the viewport for “{slot}” — the dimension type follows what you pick',
  'stage.dim.ready': 'Enter or middle-click to add the dimension · Esc to cancel',

  // While an element is fitted or picked on the scan.
  'stage.pick.point': 'Click the point on the scan you want to measure to',
  'stage.pick.first': { $by: 'kind', other: 'Click a point on the {noun} you want to measure' },
  /** Point {no} of the {of} the element needs before it can be made. */
  'stage.pick.more': { $by: 'kind', other: 'Point {no} of {of} — keep clicking around the {noun}' },
  'stage.ready.create.add': 'Enter or middle-click to create · Esc to discard · click again to add points',
  'stage.ready.create.move': 'Enter or middle-click to create · Esc to discard · click again to move the point',
  'stage.ready.save.add': 'Enter or middle-click to save · Esc to discard · click again to add points',
  'stage.ready.save.move': 'Enter or middle-click to save · Esc to discard · click again to move the point',

  // While a surface is marked by hand: the marking tools' own line ({line})
  // with where Escape leads and how the element is finished.
  /** What a marking gesture is asked to take: “Drag the brush over the plane”. */
  'stage.mark.target': { $by: 'kind', other: 'the {noun}' },
  'stage.mark.target.measure': 'the surface to measure',
  'stage.mark.target.fit': 'the surface to fit on',
  'stage.mark.esc.discardElement': 'Esc discards the element',
  'stage.mark.esc.discardChanges': 'Esc discards the changes',
  'stage.mark.esc.live': 'Esc to navigate, twice to discard',
  'stage.mark.esc.closes': 'Esc closes',
  'stage.mark.esc.liveClose': 'Esc to navigate, twice to close',
  'stage.mark.thenCreate': '{line} · Enter or middle-click creates it',
  'stage.mark.thenSave': '{line} · Enter or middle-click saves it',

  // The empty stage: the front door every workspace opens with, and what
  // 3D Measure says on it.
  'start.measure.title': 'Fitting elements',
  /** The scan's file is read as millimetres whatever units are on screen. */
  'start.measure.blurb': 'Load a scan, then pick features on it to fit spheres, cylinders and planes and measure between them. STL, PLY, OBJ, 3MF, GLB or STEP, in millimetres — everything stays in this browser.',
  /** The tile the scan's file goes on, and what a scan is. */
  'start.scan': 'Scan',
  'start.scan.what': 'The part as measured',
  'start.dropHere': 'Drop it here',
  'start.chooseFile': 'Choose file…',
  /** Two models wanted and one loaded. */
  'start.oneToGo': 'One to go — load the scan to measure it.',
  'start.dragAnywhere': 'Drag & drop works anywhere in the window — the first empty slot takes it.',
  'start.sample.open': 'Open a sample scan',
  'start.sample.opening': 'Opening…',
  /** The scan that ships with the app. */
  'start.sample.detail': 'A fridge bracket, 288,582 triangles, 4 MB',
  /** {detail} is the line above. */
  'start.sample.none': 'No scan to hand? {detail}.',
  'start.sample.unreachable': 'The sample scan could not be fetched. Check the connection and try again.',
  /** {status} is what the server answered: 404 Not Found. */
  'start.sample.refused': 'The sample scan could not be fetched: {status}.',
  /** Over the window while a file is dragged across it. {formats} is the list of file types: STL / PLY / OBJ. */
  'start.dropOverlay': 'Drop your {formats} here',

  // The status strip: what was just done, and what to do next.
  'status.reading': 'Reading file…',
  'status.reading.step': 'Reading STEP file — tessellating the CAD surfaces…',
  'status.import.unsupported': 'Unsupported file type — use STL, PLY, OBJ, 3MF, GLB, STEP, XYZ, ASC or PTS.',
  'status.import.pluginBusy': 'Wait for the work in progress to finish before opening another scan — {busy}.',
  'status.import.textureAlone': '{file} is part of a textured scan — open it together with its OBJ (pick or drop the OBJ, the .mtl and the image at once, or drop their folder).',
  'status.anElement': 'Element',
  'status.selectSources': 'Select the source elements in the panel.',
  'status.created': '{name} created.',
  'status.updated': '{name} updated.',
  'status.created.inHand': { $by: 'kind', other: '{name} created — the {noun} stays in hand for the next one; Esc or Cancel puts it down.' },
  'status.discarded.new': { $by: 'kind', other: 'The {noun} was discarded with {n} marked points on it — Restore in the panel brings it back.' },
  'status.discarded.edit': 'The edit was discarded with {n} marked points on it — Restore in the panel brings it back.',
  'status.restored.new': { $by: 'kind', other: 'The {noun} is back with its {n} marked points — add to or rub out the marking, then create.' },
  'status.restored.edit': 'The edit is back with its {n} marked points — add to or rub out the marking, then save.',
  'status.confined': 'The search is confined to the {n} marked points.',
  'status.pickPoint': 'Click the point on the scan you want to measure to.',
  'status.pickSurface': 'Click a point on the surface you want to measure.',
  /** Window, Brush and Lasso are the marking tools' names in the panel. */
  'status.pickMarkTool': 'Pick a marking tool in the panel — Window, Brush or Lasso — then drag on the scan.',
  'status.nothingSelectable': 'Nothing selectable there — click a fitted element (coloured surface or shape).',
  'status.pickKind': 'Pick an element type in the panel to start a new fit.',
  'status.align.step1': 'Step 1 — pick 3 points on the face the part stands on, or choose a measured element.',

  // Editing an element again.
  'status.edit.construct': 'Editing {name} — change its sources or numbers, then save.',
  'status.edit.marked': 'Editing {name} — add to or rub out the marked surface, then save.',
  'status.edit.point': 'Editing {name} — click the scan to move the point, then save.',
  'status.edit.picks': 'Editing {name} — click the scan to pick a fresh set of points, then save.',
  'status.edit.surface': 'Editing {name} — click the scan to re-pick the surface, then save.',

  // A click on an element while a construction is collecting its sources.
  'status.source.itself': '{name} cannot be built on itself.',
  'status.source.dependent': '{name} is built on the element being edited — it cannot be a source of it.',
  'status.source.noSlot': 'No open slot takes {name} in this construction.',

  // Sections.
  'status.section.start': 'Click the element or coordinate plane to cut along in the viewport, or choose it in the panel.',
  'status.section.axisFirst': 'Choose what to cut across first — an element or a coordinate plane — then click the scan to move the plane there.',
  'status.section.shadowAnywhere': 'A shadow is the same outline wherever its plane lies — it is drawn in the middle of the part.',
  'status.section.noDirection': '{name} has no direction to cut across — choose a plane, cylinder, cone, line or circle.',
  'status.section.edit': 'Editing {name} — slide or tilt the plane, click the scan to move it there, or choose another element, then save.',
  'status.section.created': '{name} created — measure it in the 2D Measure workspace.',
  'status.section.updated': '{name} updated — measure it in the 2D Measure workspace.',
  'status.aSection': 'Section',

  // The symmetry plane searched on the scan: what the search found, as the
  // note in the element's box. {sigma} is a length with its unit.
  'status.symmetry.searching': 'Searching the scan for its mirror plane…',
  'status.symmetry.failed': 'The symmetry search failed.',
  'status.symmetry.scan.seed': 'The mirror image fits the scan to σ {sigma} over {matched} of {sampled} samples, refined from {seed}.',
  'status.symmetry.scan.plane': 'The mirror image fits the scan to σ {sigma} over {matched} of {sampled} samples, refined from the {plane}.',
  'status.symmetry.scan.principal': 'The mirror image fits the scan to σ {sigma} over {matched} of {sampled} samples, from principal plane {no}.',
  'status.symmetry.scan.face': 'The mirror image fits the scan to σ {sigma} over {matched} of {sampled} samples, from one of the part’s face directions.',
  'status.symmetry.marked.seed': 'The mirror image fits the marked surface to σ {sigma} over {matched} of {sampled} samples, refined from {seed}.',
  'status.symmetry.marked.plane': 'The mirror image fits the marked surface to σ {sigma} over {matched} of {sampled} samples, refined from the {plane}.',
  'status.symmetry.marked.principal': 'The mirror image fits the marked surface to σ {sigma} over {matched} of {sampled} samples, from principal plane {no}.',
  'status.symmetry.marked.face': 'The mirror image fits the marked surface to σ {sigma} over {matched} of {sampled} samples, from one of the part’s face directions.',
  /** {note} is one of the sentences above; this one follows it. */
  'status.symmetry.loose': '{note} A loose match: the part may not be symmetric about any plane, or the seed was far off — try another seed.',

  // The centroid measured on the scan.
  'status.centroid.measuring': 'Measuring the centroid…',
  'status.centroid.failed': 'The centroid could not be measured.',
  'status.centroid.marked': 'The centroid of the {n} marked points\' surface — of its area, not of a volume.',
  'status.centroid.closed': 'The centroid of the enclosed volume, {volume}.',
  'status.centroid.open': 'The scan is open — this is the centroid of its surface, not of a volume.',

  // What the status line says once a scan is open: whole sentences, one after another.
  'status.loaded.units': {
    $by: 'units',
    cm: 'Read in centimetres and converted to millimetres.',
    m: 'Read in metres and converted to millimetres.',
    in: 'Read in inches and converted to millimetres.',
    other: 'Read in {units} and converted to millimetres.',
  },
  'status.loaded.coloured': 'Coloured from {files}.',
  'status.loaded.textureMissing': 'This OBJ has a texture ({files}) that did not come with it — open the OBJ, its .mtl and the image together (select all three, or drop their folder) to see the scan in colour.',
  /** {tolerance} is a length with its unit. */
  'status.loaded.step': 'Cut from STEP to {tolerance}.',
  'status.loaded.step.faces': { one: '{n} surface did not convert.', other: '{n} surfaces did not convert.' },
  /** {places} is status.loaded.step.places. */
  'status.loaded.step.faces.open': {
    one: '{n} surface did not convert — the part is open {places}.',
    other: '{n} surfaces did not convert — the part is open {places}.',
  },
  'status.loaded.step.incomplete': 'The conversion is incomplete.',
  'status.loaded.step.incomplete.open': 'The conversion is incomplete — the part is open {places}.',
  'status.loaded.step.places': { one: 'at one place', other: 'at {n} places' },
  'status.loaded.large': 'Large mesh ({n} triangles) — fits may take a moment. Pick an element type to start.',
  'status.loaded.largeCloud': 'Large point cloud ({n} points) — fits may take a moment. Pick an element type to start.',
  'status.loaded.thinned': 'Thinned evenly from {from} to {n} points as it was read.',
  'status.loaded.thinnedAbout': 'Thinned evenly from about {from} to {n} points as it was read.',
  'status.loaded.ready': 'Pick an element type in the panel to start measuring.',
  /** Scale part and Alignment are the button and the group in the panel. {across} is a length. */
  'status.loaded.noSize.meshroom': 'Photogrammetry gives a part no true size: Scale part, under Alignment, sets it from a length measured on the real part.',
  'status.loaded.noSize.off': 'It is {across} across — its units look off: Scale part, under Alignment, sets it from a length measured on the real part.',

  // What became of the sharp-edge split. Sharp edges and Always are in Settings.
  'status.crease.budget': 'Sharp edges are shaded smooth: drawing every edge from {deg}° on sharp would add more vertices than the scan has — try a larger angle.',
  'status.crease.scan': 'This mesh reads as a scan, so its edges are shaded smooth — set Sharp edges to Always sharp to split them regardless, from an angle the noise does not reach.',
  'status.crease.off': 'Sharp edges shaded smooth.',
  'status.crease.none': 'No edges of {deg}° or more to split on this mesh.',
  'status.crease.sharp': 'Sharp edges drawn sharp.',
  'status.crease.split': {
    one: 'Edges from {deg}° on drawn sharp — {n} vertex split.',
    other: 'Edges from {deg}° on drawn sharp — {n} vertices split.',
  },

  /** Asked before a scan replaces one with measurements on it; {n} is how many. */
  'stage.replaceScan': {
    one: 'Opening {file} replaces the scan, and the measurement on it — elements, dimensions and sections — goes with it. Continue?',
    other: 'Opening {file} replaces the scan, and the {n} measurements on it — elements, dimensions and sections — go with it. Continue?',
  },
} as const
