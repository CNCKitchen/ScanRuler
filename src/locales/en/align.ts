// SPDX-License-Identifier: AGPL-3.0-only
// The Alignment group of the 3D Measure panel: Auto-align, the Align part box
// with its three steps, Use symmetry, Move / rotate by numbers, and Scale
// part — with the status lines and the reasons they give when they cannot.

export default {
  // The group's head and the keys that open its boxes.
  'align.title': 'Alignment',
  'align.info.what': 'Where X, Y, Z and the zero point sit on the part. Until it is set the scan lies in whatever pose the scanner left it in, so heights, offsets and anything measured against an axis mean nothing.',
  'align.info.auto': '<b>Auto-align</b> reads the pose off the scan itself: the directions most of its faces are square to, the axis its round walls run along, and the side it stood on — an open scan is open where it sat, and a flat rim it ends in counts as the face that is missing. It opens the same three steps filled in, previewed on the part — change which side is down or which way X runs, or replace a step, before anything is applied. A part with no flat faces and no round walls gets its principal axes, which is a guess.',
  'align.info.steps': '<b>Align part</b> places it in up to three steps — set a face on a coordinate plane, run an edge or a bore along an axis, put the zero point on a corner. Each step takes a measured element — the accurate choice, it averages thousands of scan points — or points clicked straight on the scan, and the viewport previews every choice against the coordinate planes before anything is applied.',
  'align.info.symmetry': '<b>Use symmetry</b>, in the Align part box, settles the pose on the part’s own mirror plane: the plane is searched for on the scan — or taken from a symmetry plane already measured — the axis nearest its normal is turned onto it, and the zero point is put on it. The plane is then a coordinate plane of the part, which is what a sketch on the middle and a Mirror want. With no pose set up yet it starts from Auto-align’s.',
  'align.info.manual': '<b>Move / rotate by numbers</b> applies a transform you already know instead. Both are baked into the part, and <b>Reset alignment</b> puts it back.',
  'align.info.scale': '<b>Scale part</b> makes the scan its true size — for a photogrammetry scan, which has none of its own — from a length measured on it and the same length taken on the real part.',
  'align.auto': 'Auto-align',
  'align.start': 'Align part',
  'align.reset': 'Reset alignment',

  // Move / rotate by numbers.
  'align.manual.start': 'Move / rotate by numbers',
  'align.manual.title': 'Move / rotate part',
  /** {unit} is the unit lengths are shown in. */
  'align.manual.info.what': 'How far to move the part ({unit}) and how far to turn it (°) along the global axes.',
  'align.manual.info.order': 'It turns about the zero point first — about X, then Y, then Z — and moves after that, so a rotation and an offset entered together behave the same way every time.',
  'align.manual.mx': 'Move X ({unit})',
  'align.manual.my': 'Move Y ({unit})',
  'align.manual.mz': 'Move Z ({unit})',
  'align.manual.rx': 'Rotate about X ({unit})',
  'align.manual.ry': 'Rotate about Y ({unit})',
  'align.manual.rz': 'Rotate about Z ({unit})',
  'align.manual.apply': 'Move part',

  // The Align part box: three steps, each an element or points picked on the scan.
  'align.box.info.steps': 'Three steps, and only the first is required. The coordinate planes in the viewport are where the part is going; it moves live with every choice, and nothing is applied until <b>Confirm alignment</b> is pressed.',
  'align.box.info.plane': '<b>1 · Set on a plane</b> — use a measured plane or cylinder, or pick 3 points on one face of the part. Then say which side of the part that face is: the bottom lands on the floor plane, a front lands on the front plane, and so on.',
  'align.box.info.axis': '<b>2 · Align with an axis</b> — use a measured plane or cylinder (its normal or its axis is the direction), or pick 2 points along an edge, and say which way that direction should run, so the part cannot spin on the plane. An element averages thousands of scan points where a pick is one spot of noise, so fit the face or the bore first when the direction has to hold. Picked, the edge runs from your 1st point to your 2nd.',
  'align.box.info.zero': '<b>3 · Move to zero point</b> — pick the corner or feature that becomes X0 Y0 Z0. A zero point on its own works too, if all you want is to move the origin.',
  'align.box.info.zeroes': 'Whatever a step already fixes it also zeroes — a face set on the floor sits at height 0 — and the first alignment centres the part on whatever is still free.',
  'align.step.plane': 'Set on a plane',
  'align.step.axis': 'Align with an axis',
  'align.step.zero': 'Move to zero point',
  /** Beside the heading of a step that may be left out. */
  'align.step.optional': 'optional',
  'align.slot.face': 'Face',
  'align.slot.direction': 'Direction',
  'align.slot.zero': 'Zero point',
  /** The label before the list of sides below: "It is the part’s — Bottom". */
  'align.slot.face.is': 'It is the part’s',
  /** The label before the list of directions below: "It runs — +X, to the right". */
  'align.slot.direction.runs': 'It runs',
  /** An empty dropdown, here and in the Scale part box. */
  'align.select': 'Select…',
  'align.select.picked': { one: 'Picked point ✓', other: '{n} picked points ✓' },
  'align.select.picking': 'Picking — {have} / {need} on the scan…',
  'align.select.pick': { one: '+ Pick a point on the scan…', other: '+ Pick {n} points on the scan…' },

  // Which side of the part the face of step 1 is.
  'align.face.z-': 'Bottom — points down (−Z)',
  'align.face.z+': 'Top — points up (+Z)',
  'align.face.y-': 'Front — points at you (−Y)',
  'align.face.y+': 'Back — points away (+Y)',
  'align.face.x+': 'Right — points right (+X)',
  'align.face.x-': 'Left — points left (−X)',

  // Which way the direction of step 2 runs.
  'align.edge.x+': '+X — to the right',
  'align.edge.x-': '−X — to the left',
  'align.edge.y+': '+Y — away from you',
  'align.edge.y-': '−Y — toward you',
  'align.edge.z+': '+Z — up',
  'align.edge.z-': '−Z — down',

  'align.symmetry': 'Use symmetry',
  'align.symmetry.title': 'Find the part’s mirror plane on the scan — or use a symmetry plane already measured — and settle this pose on it: the axis nearest its normal turned onto it, the zero point put on it. With nothing set up yet, Auto-align’s pose is the start. Nothing is applied until Confirm alignment is pressed',
  'align.confirm': 'Confirm alignment',
  'align.undoPoint': 'Undo point',

  // Why the datums chosen cannot make an alignment.
  'align.error.pointsOnLine': 'The three picked points lie on a line — spread them out.',
  'align.error.pointsCoincide': 'The two picked points coincide — pick them further apart.',
  'align.error.levelDirection': 'Levelling needs a direction — use a plane, cylinder, line, or three picked points.',
  'align.error.rotationDirection': 'The rotation step needs a direction — use a plane, cylinder, line, or two picked points.',
  'align.error.sameAxis': 'Levelling and rotation cannot use the same axis.',
  'align.error.parallel': 'These two directions are parallel — they cannot set the rotation. Use a different element or points.',
  'align.error.failed': 'Alignment failed.',

  // The status line while and after the part is moved.
  'align.status.aligning': 'Aligning part…',
  /** {deg} is the angle turned, {moved} a length with its unit. */
  'align.status.aligned': 'Part aligned — rotated {deg}°, moved {moved}. Elements and dimensions moved with it.',
  'align.status.moved': 'Part moved — rotated {deg}°, moved {moved}. Elements and dimensions moved with it.',
  'align.status.reset': 'Alignment reset — the part is back in scan coordinates.',

  // Auto-align: the status line, and the note in the box saying what the
  // proposed pose was read from.
  'align.auto.reading': 'Auto-align — reading the part’s directions off the scan…',
  'align.auto.check': 'Auto-align — check the previewed pose, then press Confirm alignment.',
  'align.auto.failed': 'Auto-align failed.',
  'align.auto.tooLittle': 'Too little surface to align.',
  /** The note's sentences in order; {square} is left out when no face was read. */
  'align.auto.note': '{read} {stands} {change}',
  'align.auto.note.square': '{read} {square} {stands} {change}',
  'align.auto.read.principal': 'The scan shows no face directions and no round walls, so this is the principal axes of its points — a guess.',
  /** {walls} and {faces} are shares of the surface, as "42 %". */
  'align.auto.read.axis': 'Read off the scan: the main axis from the round walls ({walls} of the surface); {faces} of the surface is faces square to the axes.',
  'align.auto.read.axisZero': 'Read off the scan: the main axis from the round walls ({walls} of the surface), zero on that axis; {faces} of the surface is faces square to the axes.',
  'align.auto.read.faces': 'Read off the scan: {faces} of the surface is faces square to these axes.',
  'align.auto.read.facesWalls': 'Read off the scan: {faces} of the surface is faces square to these axes, {walls} more is wall running along them.',
  /** {axis} is X, Y or Z; {area} an area with its unit; {tilt} an angle as "0.12°"; {each} the tilt per axis, as "X 0.10°, Y 0.02°, Z 0.31°". */
  'align.auto.square.settled': 'Its largest face (square to {axis}, {area}) stands {tilt} off square; the faces square to each axis lean off it by {each}, by area.',
  'align.auto.square.largest': 'Squared to its largest face (square to {axis}, {area}) — it stands {tilt} off; the faces square to each axis lean off it by {each}, by area.',
  'align.auto.stands': {
    $by: 'base',
    'open-side': 'The part stands on the side the scan is open on, its long side along X.',
    face: 'The part stands on its largest flat face, its long side along X.',
    'axis-end': 'The part stands on an end of its main axis, its long side along X.',
    extent: 'The part stands on its flattest side, its long side along X.',
    other: 'The part stands on its flattest side, its long side along X.',
  },
  'align.auto.change': 'Change a side or a direction below if it reads the part differently than you do.',

  // Use symmetry: the status line, why it found nothing, and the note in the box.
  'align.symmetry.noPose': 'Use symmetry — no pose set up yet, reading one off the scan first…',
  'align.symmetry.searching': 'Use symmetry — searching the scan for its mirror plane…',
  'align.symmetry.check': 'Use symmetry — check the previewed pose, then press Confirm alignment.',
  /** {off} is a length with its unit. */
  'align.symmetry.none': 'No symmetry plane found on the scan — the best mirror image stands {off} off it. The pose is left as it is.',
  'align.symmetry.noneFar': 'No symmetry plane found on the scan — the best mirror image stands far off it. The pose is left as it is.',
  'align.symmetry.noDirection': 'The symmetry plane has no direction to settle the pose on.',
  'align.symmetry.failed': 'The symmetry search failed.',
  /** {name} is a measured symmetry plane; {plane} a coordinate plane ("YZ plane"); {axis} X, Y or Z; {shift} a length with its unit. */
  'align.symmetry.note.element': 'Settled on {name}: it is the {plane} now — {axis} turned {tilt}° onto its normal, the zero point moved {shift} onto it. The steps below are this pose as points; change a side or a direction if it reads the part differently than you do.',
  /** {sigma} is how far the mirror image stands off the scan, a length with its unit. */
  'align.symmetry.note.scan': 'Settled on the scan’s mirror plane (σ {sigma}): it is the {plane} now — {axis} turned {tilt}° onto its normal, the zero point moved {shift} onto it. The steps below are this pose as points; change a side or a direction if it reads the part differently than you do.',
  'align.symmetry.note.scanLoose': 'Settled on the scan’s mirror plane (σ {sigma}, a loose match): it is the {plane} now — {axis} turned {tilt}° onto its normal, the zero point moved {shift} onto it. The steps below are this pose as points; change a side or a direction if it reads the part differently than you do.',

  // Scale part: the box.
  'scale.part': 'Scale part',
  'scale.info.what': 'Makes the scan its true size. A photogrammetry scan — from Meshroom, say — is right in shape but has no size of its own: it comes out in whatever units the program chose.',
  'scale.info.how': 'Measure a length on the scan as usual — two planes and the distance between them, a bore’s diameter, two balls’ centres — then pick it here and type how long it really is, from calipers on the real part. Several lengths are averaged, the longer ones counting more, and each says how far it is off the rest, so a bad one shows.',
  'scale.info.best': 'The best lengths are long and run between centres — hole to hole, ball to ball: a centre stays put when the scanned surface sits a little proud or sunk, which photogrammetry surfaces do. A fitted element averages thousands of points; two clicked points are quick but each is one spot of noise.',
  'scale.info.about': 'The part is scaled about its zero point. Elements, dimensions and sections scale with it; the fit to a reference part is made again. Scale before modelling on the scan.',
  'scale.from': 'From',
  'scale.mode.reference': 'Measured lengths',
  'scale.mode.factor': 'A factor',
  'scale.nothing': 'No length is measured yet. Measure one — two planes and a distance, a cylinder’s diameter — or click two points on the scan.',
  'scale.ref.length': 'Length',
  'scale.ref.lengthNo': 'Length {no}',
  'scale.ref.dimensions': 'Dimensions',
  'scale.ref.diameters': 'Diameters',
  'scale.ref.points': 'Two points on the scan',
  'scale.ref.picking': 'Picking — {have} / 2 on the scan…',
  'scale.ref.pickAgain': 'Pick again',
  'scale.ref.pick': 'Pick 2 points',
  'scale.ref.true': 'True length ({unit})',
  /** {measured} is a length with its unit, {factor} as "×25.4", {off} as "+0.40 %". */
  'scale.ref.reading': 'On the scan {measured}',
  'scale.ref.reading.asks': 'On the scan {measured} — asks for {factor}',
  'scale.ref.reading.off': 'On the scan {measured} — asks for {factor}, {off} off the average',
  'scale.ref.remove': 'Remove',
  'scale.ref.add': '+ Another length',
  'scale.spread': 'The lengths disagree by up to {pct} % — check the one furthest off: a fit running onto a chamfer, a typo, or a length taken across a different feature.',
  'scale.factor': 'Factor',
  /** The units a file may have been in, on a key that offers the factor for them. */
  'scale.unit.centimetres': 'centimetres',
  'scale.unit.inches': 'inches',
  'scale.unit.metres': 'metres',
  'scale.guess.title': { $by: 'unit', other: 'The file was in {word}' },
  /** {factor} as "×25.4"; {now} and {after} are lengths with their unit. */
  'scale.result': '{factor} — the part {now} across now, {after} after.',

  // What a reference is called where it has no name of its own.
  'scale.label.points': 'Two points',
  'scale.label.diameter': 'Diameter',
  'scale.label.dimension': 'Dimension',

  // Why there is no factor yet, or why it cannot be applied.
  'scale.problem.nothingMeasured': '{label}: nothing measured on the scan yet.',
  'scale.problem.typeTrue': '{label}: type its true length.',
  'scale.problem.noLength': '{label} has no length on the scan to scale from.',
  'scale.problem.noTrue': '{label} needs its true length — a positive number.',
  'scale.problem.positive': 'The factor must be a positive number.',
  'scale.problem.reach': 'A factor of {factor} is out of reach — it must lie between {min} and {max}.',
  'scale.problem.one': 'A factor of 1 leaves the scan as it is.',

  // Why the scan cannot be scaled now.
  'scale.refusal.noScan': 'Open a scan first.',
  'scale.refusal.busy': 'Wait for the work in progress to finish.',
  'scale.refusal.open': 'Finish or cancel what is open in the panel first.',
  'scale.refusal.openElsewhere': 'Finish or cancel what is open in the other workspaces first.',
  /** {held} lists what was built on the scan, as "a model, 3 notes and 2 items on the 2D sheets of sections". */
  'scale.refusal.holds': 'The session holds {held}, made on the scan at the size it has now; they would not scale with it. Scale the scan first, before building on it — or remove them.',
  'scale.refusal.sheetItems': { one: '{n} item on the 2D sheets of sections', other: '{n} items on the 2D sheets of sections' },
  /** How a list is joined: its items but the last with commas, then the last. */
  'scale.list.comma': '{a}, {b}',
  'scale.list.and': '{head} and {last}',

  // The note under the keys once the scan looks like it has no true size, or has been scaled.
  'scale.noSize.meshroom': 'This looks like Meshroom’s output: photogrammetry gives a part no true size. Scale it from a length measured on the real part.',
  /** {size} is a length with its unit. */
  'scale.noSize.small': 'This scan is {size} across — small for a part, so its units are likely off. Scale it from a length measured on the real part.',
  'scale.noSize.large': 'This scan is {size} across — large for a part, so its units are likely off. Scale it from a length measured on the real part.',
  'scale.record': 'Scaled ×{factor}.',
  /** {refs} names the lengths the factor was read from. */
  'scale.record.from': 'Scaled ×{factor} from {refs}.',

  'scale.status.scaling': 'Scaling the scan…',
  'scale.status.scaled': 'Scan scaled ×{factor} — elements, dimensions and sections scaled with it. Undo puts it back.',

  // The controls of a colour scale, under the deviation and thickness maps.
  'scale.ramp.bands': 'Bands',
  'scale.ramp.continuous': 'Continuous',
  'scale.ramp.count': { one: '{n} band', other: '{n} bands' },
  'scale.ramp.histogram': 'Histogram beside the scale',
} as const
