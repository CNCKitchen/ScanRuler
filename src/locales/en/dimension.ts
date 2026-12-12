// SPDX-License-Identifier: AGPL-3.0-only
// Dimensions and GD&T tolerances: the two groups of the 3D Measure panel
// they are made in, the types and their slots, what a reading is called, the
// figures and caveats under it, and how it stands to a limit.

export default {
  // ---- The dimension group ----------------------------------------------------
  'dim.section': 'Create dimensions',
  'dim.list': 'Dimensions',
  'dim.info.what': 'What you actually read off the part: distances, diameters and angles measured between the elements you have created.',
  'dim.info.fill': 'Fill a slot from the dropdown, or click the element straight in the viewport — the dimension type switches to match what you pick, so a click on two circles becomes a centre distance without you choosing it.',
  'dim.info.spheres': 'Between two spheres you can also measure the surface gap or the outer span instead of centre to centre — a ball-bar length is centre to centre.',
  'dim.info.add': '<b>Add dimension</b> leaves the box open for the next one of the same type, its slots empty; <b>Cancel</b> or <b>Esc</b> closes it.',
  'dim.info.oneBox': 'One box is open at a time: while an element kind is in hand, put it down first with <b>Cancel</b> or <b>Esc</b>.',
  'dim.new': 'New dimension',
  /** The head of the box while a dimension or a tolerance is edited; {name} is its name. */
  'dim.head.edit': 'Edit {name}',
  /** Stands for the name in the head when the dimension is gone. */
  'dim.noun': 'dimension',
  'dim.field.type': 'Type',
  'dim.group.distance': 'Distance',
  'dim.group.angle': 'Angle',
  'dim.group.size': 'Size',
  'dim.group.form': 'Form',
  'dim.group.orientation': 'Orientation',
  'dim.group.location': 'Location',
  /** Between two spheres: where the distance is taken. */
  'dim.anchor': 'Measure',
  'dim.anchor.center': 'Center to center',
  'dim.anchor.gap': 'Surface gap (− radii)',
  'dim.anchor.span': 'Outer span (+ radii)',
  'dim.add': 'Add dimension',
  'dim.hideAll': 'Hide all dimensions in the viewport',
  'dim.showAll': 'Show all dimensions',

  // A finished dimension's or tolerance's row.
  'dim.row.copy': 'Copy reading',
  'dim.row.edit.title': 'Edit {name} — change its type or what it measures between',
  /** In the value window of a dimension that cannot be read. */
  'dim.noValue': 'no value',
  /** The small legend beside an angle's digits, where a length has its unit. */
  'dim.unit.deg': 'DEG',

  // ---- The dimension types ----------------------------------------------------
  // What each is called in the Type list, and the line under the list.
  'dim.type.dist-point-point': 'Point – Point',
  'dim.type.dist-point-point.hint': 'Straight-line distance between two points or sphere centers.',
  'dim.type.dist-point-axis': 'Point – Axis',
  'dim.type.dist-point-axis.hint': 'Perpendicular distance from a point to a cylinder axis or line.',
  'dim.type.dist-point-plane': 'Point – Plane',
  'dim.type.dist-point-plane.hint': 'Perpendicular distance from a point to a fitted plane, signed along the plane normal — the CMM way to measure a width, free of the in-plane offset two picked points carry.',
  'dim.type.dist-axis-axis': 'Axis – Axis',
  'dim.type.dist-axis-axis.hint': 'Distance between two near-parallel axes, or at the closest approach of skew axes.',
  'dim.type.dist-axis-plane': 'Axis – Plane',
  'dim.type.dist-axis-plane.hint': 'Distance from the middle of an axis to a near-parallel plane, signed along the normal.',
  'dim.type.dist-plane-plane': 'Plane – Plane',
  'dim.type.dist-plane-plane.hint': 'Distance between two near-parallel planes, measured from the center of the first.',
  'dim.type.angle-axis-axis': 'Axis – Axis',
  'dim.type.angle-axis-axis.hint': 'Angle between two axes (0–90°).',
  'dim.type.angle-axis-plane': 'Axis – Plane',
  'dim.type.angle-axis-plane.hint': 'Angle between an axis and a plane surface (0–90°).',
  'dim.type.angle-plane-plane': 'Plane – Plane',
  'dim.type.angle-plane-plane.hint': 'Angle between two plane surfaces via their outward normals (0–180°).',
  'dim.type.size-diameter': 'Diameter',
  'dim.type.size-diameter.hint': 'The fitted diameter of a sphere, a cylinder or a circle — so a size can carry a nominal and a tolerance.',

  // What a new one is called, with its number: "Distance 3". Becomes the
  // dimension's name, which is then the person's own.
  'dim.stem.distance': 'Distance',
  'dim.stem.angle': 'Angle',
  'dim.stem.diameter': 'Diameter',

  // The slots a type is filled through. A point, a plane, a cylinder, a
  // circle and a sphere are named by the element kinds' own words.
  'dim.slot.from': 'From',
  'dim.slot.to': 'To',
  'dim.slot.axis': 'Axis',
  'dim.slot.axisA': 'Axis A',
  'dim.slot.axisB': 'Axis B',
  'dim.slot.planeA': 'Plane A',
  'dim.slot.planeB': 'Plane B',
  /** The element a size or a tolerance is about. */
  'dim.slot.feature': 'Feature',
  /** The element a tolerance is measured against. */
  'dim.slot.datum': 'Datum',
  'dim.slot.datumAxis': 'Datum axis',

  // ---- A reading --------------------------------------------------------------
  // What the value is, over the value window.
  'dim.label.centerDistance': 'Center distance',
  'dim.label.surfaceGap': 'Surface gap',
  'dim.label.outerSpan': 'Outer span',
  'dim.label.toAxis': 'Distance to axis',
  'dim.label.toPlane': 'Distance to plane',
  'dim.label.axisDistance': 'Axis distance',
  'dim.label.axisToPlane': 'Axis to plane',
  'dim.label.planeDistance': 'Plane distance',
  'dim.label.axisAngle': 'Axis angle',
  'dim.label.axisPlaneAngle': 'Axis – plane angle',
  'dim.label.planeAngle': 'Plane angle',
  'dim.label.dimension': 'Dimension',

  // Why there is no value.
  'dim.invalid.notPoint': 'A reference is not a point.',
  'dim.invalid.coincide': 'The two centers coincide.',
  'dim.invalid.missing': 'A reference is missing.',
  'dim.invalid.unavailable': 'A referenced element is unavailable.',
  'dim.invalid.skewOutside': 'The axes are {angle} apart and their closest approach lies outside the measured sections.',
  'dim.invalid.axisNotParallel': 'The axis is {angle} off parallel to the plane — there is no single distance. Use an angle dimension instead.',
  'dim.invalid.planesNotParallel': 'The planes are {angle} apart — a distance between non-parallel planes has no meaning. Use an angle dimension instead.',
  'dim.invalid.noDiameter': 'The reference has no diameter.',
  'dim.invalid.unknownType': 'Unknown dimension type "{type}".',

  // The value is shown, with a caveat.
  'dim.warn.overlap': 'The fitted spheres overlap — the gap is negative.',
  'dim.warn.footBeyond': 'The perpendicular foot lies beyond the measured section of the axis.',
  'dim.warn.outsidePatch': 'The projection falls outside the measured plane patch.',
  'dim.warn.axesOffParallel': 'The axes are {angle} off parallel — the value depends on where along the axes it is taken.',
  'dim.warn.beyondSecond': 'Measured beyond the fitted section of the second axis.',
  'dim.warn.closestApproach': 'The axes are {angle} apart — this is the distance at their closest approach.',
  'dim.warn.axisOffParallel': 'The axis is {angle} off parallel — measured at the middle of its fitted section.',
  'dim.warn.planesOffParallel': 'The planes are {angle} off parallel — the value depends on which plane is measured from.',
  'dim.warn.noOverlap': 'The measured patches do not overlap — the distance is taken at the center of the first plane.',

  // The supporting figures under the value. {range} is two lengths with
  // their unit, {angle} an angle with its degree sign.
  'dim.detail.signed': 'Signed along the plane normal: + is outside the surface.',
  'dim.detail.signed.surface': 'Signed along the plane normal: + is outside the surface. To the measured surface itself {range}.',
  'dim.detail.toSurface': 'To the measured surface itself {range}',
  'dim.detail.axesApart': 'Axes {angle} apart',
  'dim.detail.planesOffParallel': 'Planes {angle} off parallel',
  'dim.detail.planesOffParallel.surface': 'Planes {angle} off parallel · surface to surface {range}',
  'dim.detail.supplement': 'Supplement {angle}',
  /** {min} and {max} are bare figures, {unit} their unit. */
  'dim.detail.diameterRange': 'Gaussian mean · min {min} · max {max} {unit} from the radial extremes of the used points',
  /** A signed range: "−0.012 to +0.020" and the unit. */
  'dim.range.signed': '{lo} to {hi} {unit}',

  // Two sentences one after the other, and two figures on one line.
  'dim.join.sentences': '{a} {b}',
  'dim.join.dot': '{a} · {b}',

  // ---- Limits -----------------------------------------------------------------
  'limit.label': 'Limit',
  'limit.info.what': 'The tolerance value off the drawing\'s feature control frame: the zone may be this wide and no wider. Leave it empty to read the value without judging it.',
  'limit.info.judged': 'With a limit the row and the pin say how far inside or over it the reading stands, and turn red when it is over. The copied summary says PASS or FAIL.',
  /** In an empty limit field: nothing is asked of the value. */
  'limit.none': 'none',
  'limit.nominal': 'Nominal',
  'limit.nominal.info.title': 'Nominal and tolerance',
  'limit.nominal.info.what': 'What the drawing says the value should be, and how far either side of it is still good. Leave the nominal empty to read the value without judging it; leave − empty for a symmetric tolerance.',
  'limit.nominal.info.judged': 'With a nominal the row and the pin show the deviation from it, and turn red when it is outside the tolerance. The copied summary says PASS or FAIL.',
  'limit.tolerance': 'Tolerance',

  // How a reading stands to its limit, under the value and on the pin.
  'limit.allowance.max': 'limit {max}',
  'limit.allowance.band': 'nominal {nominal} +{plus} / −{minus}',
  'limit.alarm.over': '{over} over the limit',
  'limit.alarm.overUpper': '{over} over the upper limit',
  'limit.alarm.underLower': '{under} under the lower limit',

  // ---- The GD&T group ---------------------------------------------------------
  'tol.section': 'GD&T',
  'tol.list': 'Tolerances',
  'tol.info.title': 'Geometric tolerances',
  'tol.info.what': 'What a drawing\'s feature control frames ask for: how flat, round, cylindrical or spherical a feature is on its own, how parallel, square or angled it lies to a datum, and how well it shares the datum\'s axis.',
  'tol.info.reads': 'Each reads the elements you have fitted — a face by its measured surface, a bore or a pin by its axis, a ball by its centre — and is the width of the narrowest zone that still holds the feature, the number to compare against the frame. Datums are elements too: pick the one the drawing names.',
  'tol.info.limit': 'Type a limit and the reading is judged against it, here, on the pin and in the copied summary.',
  'tol.new': 'New tolerance',
  /** Stands for the name in the head when the tolerance is gone. */
  'tol.noun': 'tolerance',
  'tol.basic': 'Basic angle',
  'tol.basic.info': 'The angle the drawing draws the feature at, in a box: the zone is laid at exactly this angle to the datum, and the value is how far the feature spreads across it.',
  /** In the empty basic-angle field: it has to be typed. */
  'tol.basic.placeholder': 'type',
  'tol.add': 'Add tolerance',
  'tol.hideAll': 'Hide all tolerances in the viewport',
  'tol.showAll': 'Show all tolerances',

  // The tolerance types: the name in the Type list, which is also what a new
  // one is called ("Flatness 1") and what its reading is called.
  'tol.type.form-flatness': 'Flatness',
  'tol.type.form-flatness.hint': 'How far the measured face strays from a perfect plane: the distance between the two closest parallel planes that hold its points.',
  'tol.type.form-cylindricity': 'Cylindricity',
  'tol.type.form-cylindricity.hint': 'How far the measured wall strays from a perfect cylinder: the difference in radius of the two closest coaxial cylinders that hold its points.',
  'tol.type.form-circularity': 'Circularity',
  'tol.type.form-circularity.hint': 'How far the picked points stray from a perfect circle, radially, peak to peak.',
  'tol.type.form-sphericity': 'Sphericity',
  'tol.type.form-sphericity.hint': 'How far the measured surface strays from a perfect sphere: the difference in radius of the two closest concentric spheres that hold its points.',
  'tol.type.orient-parallelism': 'Parallelism',
  'tol.type.orient-parallelism.hint': 'The width of the narrowest zone parallel to the datum that holds the feature — a face by its measured surface, a cylinder by its axis.',
  'tol.type.orient-perpendicularity': 'Perpendicularity',
  'tol.type.orient-perpendicularity.hint': 'The width of the narrowest zone square to the datum that holds the feature — a face by its measured surface, a cylinder by its axis.',
  'tol.type.orient-angularity': 'Angularity',
  'tol.type.orient-angularity.hint': 'The width of the narrowest zone at the basic angle to the datum that holds the feature — a face by its measured surface, a cylinder by its axis.',
  'tol.type.loc-coaxiality': 'Coaxiality',
  'tol.type.loc-coaxiality.hint': 'The diameter of the narrowest zone about the datum axis that holds the feature axis — or, for a sphere or a circle, its centre: twice the furthest it strays.',
  /** What a coaxiality reads as when the feature is a sphere or a circle. */
  'tol.label.concentricity': 'Concentricity',
  'tol.label.tolerance': 'Tolerance',

  // Why a tolerance has no value.
  'tol.invalid.kind.form-flatness': 'Flatness is a property of a plane.',
  'tol.invalid.kind.form-cylindricity': 'Cylindricity is a property of a cylinder.',
  'tol.invalid.kind.form-circularity': 'Circularity is a property of a circle.',
  'tol.invalid.kind.form-sphericity': 'Sphericity is a property of a sphere.',
  'tol.invalid.noFormError': 'The element carries no form error: it was constructed, not measured on the scan.',
  'tol.invalid.noAxisOrCentre': 'The feature has neither an axis nor a centre.',
  'tol.invalid.basic': 'Type the basic angle the feature is drawn at.',
  'tol.invalid.unknownType': 'Unknown tolerance type "{type}".',

  // A tolerance's caveats. {deg} is a whole number of degrees.
  'tol.warn.weakArc.feature': 'The feature rests on only {deg}° of arc, so its axis is weakly placed.',
  'tol.warn.weakArc.datum': 'The datum rests on only {deg}° of arc, so its axis is weakly placed.',
  'tol.warn.patchCorners': 'Read off the corners of the drawn patch — the feature has no measured surface.',
  'tol.warn.beyondDatum': 'The feature reaches beyond the measured section of the datum axis.',

  // The supporting figures under a tolerance's value. {peak}, {offset}, {a}
  // and {b} are lengths with their unit.
  'tol.detail.minZone': { one: 'Minimum zone · {n} point · {peak} peak to peak about the best fit', other: 'Minimum zone · {n} points · {peak} peak to peak about the best fit' },
  'tol.detail.peak': { one: 'Peak to peak about the best fit · {n} point', other: 'Peak to peak about the best fit · {n} points' },
  'tol.detail.offParallel': '{angle} off parallel',
  'tol.detail.offSquare': '{angle} off square',
  'tol.detail.offBasic': '{angle} off the basic {basic}°',
  'tol.detail.centreOff': 'Centre {offset} off the datum axis',
  'tol.detail.axisEndsOff': 'Axis ends {a} and {b} off the datum axis',
} as const
