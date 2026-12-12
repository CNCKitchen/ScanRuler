// SPDX-License-Identifier: AGPL-3.0-only
// Sections: the scan cut with a plane, or its shadow on one — the box a
// section is made in, what its row and a report say of where it lies, and
// the section view's keys in the view bar.

export default {
  // What a section is taken across, as its row, the editor and a report name it.
  /** A coordinate axis a plane is laid through: {axis} is X, Y or Z. Goes into the next entry. */
  'section.ref.axis': 'the {axis} axis',
  /** A plane through an axis, turned about it. {axis} is an element's name or the entry above. */
  'section.ref.radial': '{axis}, radial at {angle}°',

  // Where a section lies, in a few words: its row's tooltip, the 2D sheet's
  // heading, a report. {ref} is what it was taken across, {offset} a length
  // with its sign and unit.
  'section.where.cut': 'along {ref}, {offset}',
  'section.where.cut.tilted': 'along {ref}, {offset}, tilted {tilt}°',
  'section.where.cut.orphan': '{offset} from a deleted element',
  'section.where.cut.orphan.tilted': '{offset} from a deleted element, tilted {tilt}°',
  'section.where.shadow': 'shadow onto {ref}',
  'section.where.shadow.tilted': 'shadow onto {ref}, tilted {tilt}°',
  'section.where.shadow.orphan': 'shadow onto a deleted element',
  'section.where.shadow.orphan.tilted': 'shadow onto a deleted element, tilted {tilt}°',

  // A shadow's readout: how many closed outlines, the area inside them, and
  // how far outside the part the outline lies.
  'section.shadow.loops': { one: '{n} loop', other: '{n} loops' },
  /** An area in whole units: {unit} is the unit's own word, written by the app. */
  'section.shadow.area': '{n} {unit}',
  'section.shadow.band': '{min} to {max} {unit} outside the part',

  // The box a section is made or edited in.
  'section.new': 'New section',
  'section.edit': 'Edit {name}',
  /** The name a new section gets unless one is typed. */
  'section.name': 'Section {no}',
  'section.info.title': 'Sections',
  'section.info.what': 'A section is the scan cut with a plane. It becomes a <b>source in the 2D Measure workspace</b>, listed there beside the flatbed image: the cut’s edges lie on the sheet at true size, ready to be snapped to, fitted and measured exactly like a scan image’s edges.',
  'section.info.plane': 'The plane is taken <b>across an element’s direction</b> — a plane’s normal, the axis of a cylinder, cone or line, a circle’s normal — or across one of the scan’s <b>coordinate axes</b>: while nothing is chosen, the XY, YZ and XZ planes are offered through the part’s centre, and clicking one takes it. The plane is moved along its direction by the offset. Zero cuts through the element’s own centre — for a face that is the face itself, so offset into the part to cut through its walls — and for a coordinate plane the offset is the plane’s coordinate on that axis.',
  'section.info.gizmo': 'The gizmo on the plane <b>slides</b> it by the arrow and <b>tilts</b> it by the two rings, each about one of the sheet’s own axes through the point the gizmo sits on. A tilted plane is recorded with its tilt off what it was taken across; <b>Square</b> turns it back. A <b>click on the scan</b> slides the plane, direction and tilt kept, to pass through the point clicked.',
  'section.info.fixed': 'The plane is fixed when the section is created. Re-fitting or deleting the element it was cut along leaves the section where it is; a datum alignment moves it with the part.',
  'section.info.shadow': 'A <b>shadow</b> is the whole scan projected along the plane’s normal onto it — the outline the part casts, its widest extent with every indentation filled, where a cut is only what one plane passes through. It is what a straight-walled bin, a foam cutout or a pocket for the part is drawn from: on the 2D sheet, then out as DXF. The outline is read as lines and arcs, the way a sketch is drawn, to the <b>tolerance</b>, and always lies outside the part: at least the <b>play</b> and at most the play plus twice the tolerance outside its exact silhouette. A positive play is clearance; a negative one, a press fit. Where two lines meet turning by less than <b>Round below</b> (30° by default) the corner is rounded by an arc tangent to both, so a faceted curve comes out smooth; a sharper corner stays sharp, and 0 keeps them all.',

  'section.kind': 'Kind',
  /** The two kinds of section, on their keys and over the readout. */
  'section.kind.cut': 'Cut',
  'section.kind.shadow': 'Shadow',
  'section.kind.cut.title': 'The scan where the plane passes through it',
  'section.kind.shadow.title': 'The whole scan projected along the plane’s normal onto it — its outline',

  'section.ref.cutAlong': 'Cut along',
  'section.ref.projectOnto': 'Project onto',
  'section.ref.select': 'Select…',
  'section.ref.deleted': '(deleted element)',
  'section.ref.throughAxis': 'Through an axis',
  'section.ref.planes': 'Coordinate planes',
  'section.ref.elements': 'Elements',

  'section.angle': 'Angle (°)',
  /** {unit} is the unit lengths are typed in. */
  'section.offset': 'Offset ({unit})',
  'section.offset.title': 'Where the plane lies along its normal, which is where it cuts the part',
  'section.play': 'Play ({unit})',
  'section.play.title': 'How far outside the part the outline lies: positive is clearance, negative a press fit',
  'section.tolerance': 'Tolerance ({unit})',
  'section.tolerance.title': 'How closely the lines and arcs follow the outline; it is traced on cells of half of it',
  'section.round': 'Round below (°)',
  'section.round.title': 'Corners where the outline turns by less than this are rounded; sharper ones stay sharp. 0 keeps every corner sharp.',
  'section.extrude': 'Extrude to the part’s thickness',
  'section.extrude.title': 'A block through the part along the plane’s normal, drawn here and written to the STEP file as a solid',
  'section.tilt': 'Tilt',
  /** How far the plane is turned off what it was taken across. */
  'section.tilt.off': '{tilt}° off {ref}',
  'section.square': 'Square',
  'section.square.title': 'Turn the plane square to what it was taken across again',

  // The running instruction under the fields.
  'section.hint.chooseShadow': 'Choose the plane to project onto — click an element or one of the XY, YZ, XZ planes in the viewport, or pick it above. The scan is seen along the plane’s normal.',
  'section.hint.chooseCut': 'Choose what to cut across — click an element or one of the XY, YZ, XZ planes in the viewport, or pick it above. The plane runs across an element’s direction: a plane’s normal, the axis of a cylinder, cone or line, a circle’s normal.',
  'section.hint.orphan': 'The element this was cut along has gone; the plane stays where it was. Slide or tilt it with the gizmo, or choose another element to move it.',
  'section.hint.shadow': 'The scan’s outline seen along the plane’s normal — its widest extent, every indentation filled — drawn in the middle of the part. Tilt the plane with the rings to look from another way.',
  'section.hint.cut': 'Slide the plane along its direction — drag the arrow, type the offset, or click the scan where it should cut — and tilt it by dragging one of the rings, then create.',

  // What the cut produced.
  'section.status.empty': 'No element chosen',
  'section.status.projecting': 'Projecting…',
  'section.status.cutting': 'Cutting…',
  'section.status.failed': 'Failed',
  'section.status.chains': { one: '{n} edge chain', other: '{n} edge chains' },
  'section.status.noShadow': 'The scan casts no shadow on this plane',
  'section.status.missed': 'The plane misses the scan',
  /** {cell} and {wanted} are lengths with their unit. */
  'section.shadow.widened': 'A part this size is traced on {cell} cells, not {wanted}: features narrower than that may close.',
  'section.extrude.height': 'A block {height} high, through the part from its lowest point to its highest — exported as a solid with STEP as Solids & faces.',
  'section.create': 'Create section',

  // The section view's keys in the view bar: the part cut open on screen.
  'sectionView.across': 'Across',
  'sectionView.across.title': 'What the plane is laid across: a coordinate plane through the part’s middle, or an element with a direction — a plane’s normal, the axis of a cylinder, cone or line, a circle’s normal. The half toward you is taken away.',
  'sectionView.offset': 'Offset',
  'sectionView.offset.title': 'Where along its direction the plane lies — drag the arrow on the part, or type it here',
  'sectionView.square.title': 'The rings have tilted the plane off what it was laid across — turn it square again',
  'sectionView.flip': 'Flip',
  'sectionView.flip.title': 'Take away the other half instead',
} as const
