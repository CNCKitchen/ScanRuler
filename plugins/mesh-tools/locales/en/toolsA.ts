// SPDX-License-Identifier: AGPL-3.0-only
// The tools, first half: Boolean, Cut, Delete marked, Densify, Flip normals, Fill holes, Remove islands, Magic extend, Mirror.
// Each tool's words are under its own prefix — what its panel says, and what
// its part of the worker says while it works or when it cannot.

export default {
  // ---- Boolean -------------------------------------------------------------
  'mesh.boolean.name': 'Boolean',
  'mesh.boolean.info.title': 'A boolean with a solid',
  'mesh.boolean.info.what':
    'The mesh and a solid body made one: the solid <b>subtracted</b> from the mesh, <b>added</b> to it, or the two cut down to what they share (<b>intersect</b>). Every solid on offer is drawn on the part while the tool is in hand, and faintly through it, so its whole length is in view; nothing is in hand as the tool opens — click each one to use, or tick it in the list (<b>Select all</b> takes every one), and click it again to take it out. Those in hand take the colour of what will happen to them — red what goes, green what is added, blue what is kept. Several go as one, their union: every bore of a flange taken out in one edit, the part trimmed to what either of two boxes holds. The tool is put away once the operation is done.',
  'mesh.boolean.info.solids':
    "The solids are the cylinders, cones and spheres shown in 3D Measure — each as it is drawn there, at its <b>Assumed Ø</b> and out as far as it was extended — and the bodies modelled in the Reverse engineer workspace. A bore the scanner could not see to the bottom of, which the scanning software closed part way down, is cut out the way it was made: fit a cylinder to the wall the scan does show, extend it down past the bottom of the bore and up out through the surface, and subtract it here — give it the bore's design Ø as its Assumed Ø if that is what it is to come out at.",
  'mesh.boolean.info.closed':
    "A boolean needs the mesh closed: close its holes with <b>Fill holes</b> first. The surface the solid brings — a bore's wall and floor — has no scan under it and is grey in the <b>Deviation</b> view. <b>Ctrl+Z</b> puts the mesh back.",
  'mesh.boolean.op': 'Boolean operation',
  'mesh.boolean.op.subtract': 'Subtract',
  'mesh.boolean.op.subtract.title': 'Take the solid out of the mesh — a bore cut out with the cylinder modelled in it',
  'mesh.boolean.op.add': 'Add',
  'mesh.boolean.op.add.title': 'Add the solid to the mesh — a boss the scan is missing put back on',
  'mesh.boolean.op.intersect': 'Intersect',
  'mesh.boolean.op.intersect.title': 'Keep only what the mesh and the solid share — the part trimmed to a box',
  'mesh.boolean.selectAll': 'Select all',
  'mesh.boolean.selectAll.title': 'Put every solid on offer in hand, to go as one',
  'mesh.boolean.selectNone': 'Unselect all',
  'mesh.boolean.selectNone.title': 'Take every solid out of hand',
  'mesh.boolean.solids': 'Solids',
  /** Nothing in hand yet; {n} is how many solids are on offer. */
  'mesh.boolean.pick.none': {
    one: 'The solid is drawn on the part — click it to use it.',
    other: 'The {n} solids are drawn on the part — click the ones to use.',
  },
  'mesh.boolean.pick.only': 'The solid is in hand — a click on the part takes it out again.',
  /** {n} of the {of} solids on offer are in hand. */
  'mesh.boolean.pick.some': {
    one: '{n} of {of} in hand — a click on the part puts another in hand or takes one out.',
    other: '{n} of {of} in hand, as one — a click on the part puts another in hand or takes one out.',
  },
  'mesh.boolean.noSolid':
    'Fit a cylinder, cone or sphere in 3D Measure, or model a body in the Reverse engineer workspace. For a bore, fit a cylinder to its wall and extend it down past the bottom and out through the surface.',
  'mesh.boolean.closed.looking': 'Looking at whether the mesh is closed…',
  /** {edges} is what keeps it open: mesh.boolean.edges.*. */
  'mesh.boolean.closed.warn': '⚠ The mesh is not closed — {edges}. A boolean needs a closed mesh: close it with Fill holes first.',
  'mesh.boolean.closed.yes': 'The mesh is closed.',
  'mesh.boolean.working': 'Working…',
  'mesh.boolean.run': 'Perform operation',

  // What keeps a mesh open, after "The mesh is not closed —".
  'mesh.boolean.edges.open': { one: '{n} open edge', other: '{n} open edges' },
  'mesh.boolean.edges.shared': { one: '{n} edge shared by more than two triangles', other: '{n} edges shared by more than two triangles' },
  'mesh.boolean.edges.both': '{open} and {shared}',

  // Why a boolean could not be made.
  'mesh.boolean.error.notClosed': 'The mesh is not closed — {edges}. A boolean needs a closed mesh: close its holes with Fill holes first.',
  /** {why} is the kernel's own word for what is wrong. */
  'mesh.boolean.error.unreadable':
    'The mesh could not be read as a closed solid ({why}) — its triangles may cross each other. Fill holes and Smooth can help; so can a cut that takes off a damaged patch.',
  'mesh.boolean.error.unreadable.status': 'The mesh could not be read as a closed solid ({why}).',
  /** {named} says whether the solid has a name; {who} is it. */
  'mesh.boolean.error.solidOpen': {
    $by: 'named',
    no: 'The solid did not come out as a closed mesh — is it a solid body, not a surface?',
    other: '{who} did not come out as a closed mesh — is it a solid body, not a surface?',
  },
  'mesh.boolean.error.failed': 'The boolean failed ({why}).',
  'mesh.boolean.error.noOverlap': 'The solid and the mesh do not overlap — nothing would be left.',
  'mesh.boolean.error.nothingLeft': 'Nothing would be left of the mesh.',
  /** Several solids' names in a row: {first} is all but the last, with commas between. */
  'mesh.boolean.error.names': '{first} and {last}',
  /** {n} is how many solids {who} names; 0 when the solid has no name. */
  'mesh.boolean.error.sealed': {
    0: 'The solid lies wholly inside the mesh — taking it away would seal a hollow inside the part, not open a hole. Move its end out through the surface first.',
    one: '{who} lies wholly inside the mesh — taking it away would seal a hollow inside the part, not open a hole. Move its end out through the surface first.',
    other: '{who} lie wholly inside the mesh — taking them away would seal a hollow inside the part, not open a hole. Move their end out through the surface first.',
  },
  'mesh.boolean.error.misses': {
    0: 'The solid does not reach the mesh — there is nothing to take away.',
    one: '{who} does not reach the mesh — there is nothing to take away.',
    other: '{who} do not reach the mesh — there is nothing to take away.',
  },
  'mesh.boolean.error.inside': {
    0: 'The solid lies wholly inside the mesh — there is nothing to add.',
    one: '{who} lies wholly inside the mesh — there is nothing to add.',
    other: '{who} lie wholly inside the mesh — there is nothing to add.',
  },

  // ---- Cut -----------------------------------------------------------------
  'mesh.cut.name': 'Cut',
  'mesh.cut.info.title': 'Cutting the scan',
  'mesh.cut.info.what':
    'The scan cut with a plane and one side of it taken off: the turntable or the table the part stood on, a flat bottom for a part that is to be printed, one half of a part to model on its own. While the tool is in hand the part is shown cut where the plane is, the side that goes already taken away and the cut closed as it will be closed.',
  'mesh.cut.info.plane':
    "The plane is taken across one of the scan's <b>coordinate planes</b> — after a datum alignment, the datum's, so <b>Z</b> 0 is the face the part was set on and <b>Z</b> 0.5 half a unit above it — or across an <b>element</b> with a direction: a plane's normal, the axis of a cylinder, cone or line. It starts through the middle of the part; type where it should be.",
  'mesh.cut.info.cap':
    '<b>Close flat</b> fills the cut face wherever the plane goes all the way round the part, so a closed part stays closed. Where the scan is open across the plane the rim stays open, and the result says so. The cut is made on the edited copy; <b>Ctrl+Z</b> puts it back.',
  'mesh.cut.across': 'Cut across',
  'mesh.cut.offset': 'Offset',
  /** Under the offset field of Cut and of Mirror. {axis} is X, Y or Z. */
  'mesh.cut.offset.hint.axis': 'Where the plane is: its {axis} coordinate. It starts through the middle of the part.',
  'mesh.cut.offset.hint.element': 'How far the plane is moved along the element’s direction from its centre. It starts through the middle of the part.',
  'mesh.cut.keep': 'Keep',
  'mesh.cut.keep.label': 'Side to keep',
  'mesh.cut.keep.plus.title': 'Keep the side the direction points to — above the XY plane, outside a fitted face',
  'mesh.cut.keep.minus.title': 'Keep the other side',
  /** A side of the plane, on its key: {sign} is + or −, {axis} X, Y or Z. */
  'mesh.cut.side': '{sign} side',
  'mesh.cut.side.axis': '{sign}{axis} side',
  'mesh.cut.cap': 'Close flat',
  'mesh.cut.cap.info':
    'Close the part with a flat face where the plane goes all the way round it — a ring where it crosses a bore, a disc where it crosses a solid. Off, the cut is left open, as a scan of a surface would be.',
  'mesh.cut.cutting': 'Cutting…',
  'mesh.cut.choose': 'Choose what to cut across.',
  // What the cut shown on the part will do, under the button.
  'mesh.cut.outcome.working': 'Working out the cut…',
  'mesh.cut.outcome.misses': 'The plane misses the part, or takes all of it — move it to where the part is to be cut.',
  'mesh.cut.outcome.open': 'The part is shown as the cut would leave it, open.',
  'mesh.cut.outcome.closed': 'The part is shown as the cut would leave it: closed flat.',
  /** {holes} is mesh.cut.holes. */
  'mesh.cut.outcome.closed.bridged': 'The part is shown as the cut would leave it: closed flat, bridging {holes} in the scan at the cut.',
  'mesh.cut.holes': { one: '{n} hole', other: '{n} holes' },
  /** {n} stretches of the cut stay open; none of it closes. */
  'mesh.cut.outcome.partly': {
    one: 'The scan is open across the plane, so {n} stretch of the cut will stay open — drawn grey on the part.',
    other: 'The scan is open across the plane, so {n} stretches of the cut will stay open — drawn grey on the part.',
  },
  'mesh.cut.outcome.partly.capped': {
    one: 'The scan is open across the plane, so {n} stretch of the cut will stay open — drawn grey on the part; the rest closes flat.',
    other: 'The scan is open across the plane, so {n} stretches of the cut will stay open — drawn grey on the part; the rest closes flat.',
  },
  'mesh.cut.outcome.partly.bridged': {
    one: 'The scan is open across the plane, so {n} stretch of the cut will stay open — drawn grey on the part; the rest closes flat, bridging {holes} in the scan at the cut.',
    other: 'The scan is open across the plane, so {n} stretches of the cut will stay open — drawn grey on the part; the rest closes flat, bridging {holes} in the scan at the cut.',
  },
  // Why a cut could not be made.
  'mesh.cut.error.nothingOff': 'The plane cuts nothing off — all of the scan is on the side that stays.',
  'mesh.cut.error.nothingStays': 'Nothing of the scan is on the side that stays — flip the side to keep.',

  // ---- Delete marked -------------------------------------------------------
  'mesh.delete.name': 'Delete marked',
  'mesh.delete.info.title': 'Deleting marked surface',
  'mesh.delete.info.what':
    'What the scanner saw that is not the part: the clamp that held it, the fixture it sat in, a patch of the table, a finger. Mark it on the part with a <b>window</b>, a <b>brush</b> or a <b>lasso</b> — marked surface turns orange — and delete it. A triangle goes when all three of its corners are marked, exactly the triangles shown in orange.',
  'mesh.delete.info.copy':
    'It is deleted from the edited copy. The hole it leaves stays open — close it with <b>Fill holes</b> if the part should be closed there. <b>Ctrl+Z</b> puts the surface back.',
  /** What a second Escape leaves, in the marking tools' ⓘ card. */
  'mesh.delete.escape': 'The marking stays until it is deleted or cleared.',
  'mesh.delete.confirm.label': 'Delete the marked surface',
  'mesh.delete.confirm': {
    one: 'Delete the surface marked on the part — <b>{n} point</b> — from the edited copy?',
    other: 'Delete the surface marked on the part — <b>{n} points</b> — from the edited copy?',
  },
  'mesh.delete.confirm.undo': 'Ctrl+Z puts it back.',
  'mesh.delete.keep': 'Keep it',
  'mesh.delete.keep.title': 'Leave the scan as it is (Esc)',
  'mesh.delete.confirm.title': 'Take the marked surface off the scan (Enter)',
  'mesh.delete.deleting': 'Deleting…',
  'mesh.delete.run': 'Delete marked surface…',
  'mesh.delete.hint': 'Pick Window, Brush or Lasso and mark what is to go.',

  // ---- Densify -------------------------------------------------------------
  'mesh.densify.name': 'Densify',
  'mesh.densify.info.title': 'Densifying',
  'mesh.densify.info.why':
    'An STL exported from CAD is cut into as few triangles as hold its shape: a flat face is a fan of long, thin triangles from its edges, with no point inside it. A fit, a segmentation or a section looking for points on that face finds none — the noise the checks read on it is the bend between facets.',
  'mesh.densify.info.how':
    '<b>Densify</b> cuts every edge longer than the length below at its middle, again and again, until none is. Each new point lies on the facet it was cut from, so the surface stays exactly where it was, and the mesh stays as closed as it was. A scan needs none of this: its points are dense already.',
  'mesh.densify.info.radii':
    "Read radii afterwards off the rim points, which lie on the circle CAD drew: a facet's middle lies inside it by the sagitta. <b>Ctrl+Z</b> takes the step back.",
  'mesh.densify.edge': 'Longest edge',
  'mesh.densify.edge.hint': "No edge left longer than this. It starts at a hundredth of the part's size; halving it makes about four times the triangles.",
  'mesh.densify.run.title': 'Cut the triangles down to the longest edge set',
  'mesh.densify.running': 'Densifying…',
  /** While it works: the pass it is on and the triangles that pass makes. */
  'mesh.densify.progress': 'Densifying — pass {pass}, {n} triangles…',
  'mesh.densify.error.edge': 'Give a maximum edge length above zero.',
  'mesh.densify.error.tooMany': 'Cut that fine the mesh would pass {millions} million triangles — give a longer maximum edge.',

  // ---- Flip normals --------------------------------------------------------
  'mesh.flip.name': 'Flip normals',
  'mesh.flip.info.title': 'Flipping normals',
  'mesh.flip.info.why':
    "Which side of a surface is its outside is set by the order of each triangle's corners. A part exported inside-out faces in everywhere, and a scan stitched from patches can have some of them facing in — and the thickness map, the alignment, <b>Shrink/expand</b>, <b>Shell/hollow</b> and <b>Boolean</b> all go by which way the surface faces.",
  'mesh.flip.info.opened':
    "A closed part that encloses its volume inside-out is turned the right way out when it is opened; an open mesh — most scans, and every sheet — or one with patches facing both ways is left as its file winds it. <b>Backfaces</b>, in the menu over the view bar's Scan key, colours the inside of every triangle, so surface facing the wrong way shows.",
  'mesh.flip.info.how':
    '<b>Flip all</b> turns every triangle over. <b>Flip marked</b> turns over the surface you mark with a <b>window</b>, a <b>brush</b> or a <b>lasso</b> — a triangle when all three of its corners are marked, exactly the triangles shown in amber. Nothing moves. It flips the edited copy; <b>Ctrl+Z</b> turns it back.',
  /** What a second Escape leaves, in the marking tools' ⓘ card. */
  'mesh.flip.escape': 'The marking stays until it is flipped or cleared.',
  'mesh.flip.flipping': 'Flipping…',
  'mesh.flip.marked': 'Flip marked',
  'mesh.flip.marked.title': 'Turn the marked surface over — the triangles with all three corners marked',
  'mesh.flip.all': 'Flip all',
  'mesh.flip.all.title': 'Turn every triangle of the part over',
  'mesh.flip.hint': 'Mark the surface that faces the wrong way — pick Window, Brush or Lasso — or flip the whole part.',
  'mesh.flip.backfaces': 'Turn on <b>Backfaces</b> over the Scan key to see which way the surface faces.',

  // ---- Fill holes ----------------------------------------------------------
  'mesh.holes.name': 'Fill holes',
  'mesh.holes.info.title': 'Filling holes',
  'mesh.holes.info.what':
    "A scanner leaves holes where it could not see: the bottom of a blind bore, the inside of a sharp corner, a shiny spot, the pin the part stood on. Every rim smaller across than the size below is a hole, marked on the part in orange and ringed; larger rims — the scan's own open border, a hole too big to guess across — are drawn faint and left open.",
  'mesh.holes.info.how':
    "Each hole is closed with the patch across it that bends least, given points as dense as the scan around it, and smoothed: <b>Curved</b> carries the surface's curvature across the hole, so a patch on a ball bulges with the ball; <b>Flat</b> lays the tightest patch across the rim, flat wherever the rim is. The scan's own points stay where they are.",
  'mesh.holes.info.guess':
    'A filled patch is a guess at what the scanner did not see — the deviation and thickness maps read it like any other surface. <b>Ctrl+Z</b> opens the holes again.',
  'mesh.holes.size': 'Holes up to',
  'mesh.holes.size.hint': "A rim whose longest span is less than this is a hole to fill. It starts at a twentieth of the part's size.",
  'mesh.holes.patch': 'Patch',
  'mesh.holes.patch.label': 'Patch shape',
  'mesh.holes.patch.curved': 'Curved',
  'mesh.holes.patch.curved.title': 'Carry the surface’s curvature across the hole',
  'mesh.holes.patch.flat': 'Flat',
  'mesh.holes.patch.flat.title': 'The tightest patch across the rim — flat where the rim is',
  'mesh.holes.looking': 'Looking for holes…',
  'mesh.holes.rims': 'Open rims in the scan',
  /** {size} is the size in the field, with its unit. */
  'mesh.holes.count': 'Holes, under {size}',
  /** {largest} and {smallest} are lengths with their unit. */
  'mesh.holes.gap': 'Marked on the part in orange, each in a ring — click a ring to fill just that hole. The largest is {largest} across.',
  'mesh.holes.gap.open':
    'Marked on the part in orange, each in a ring — click a ring to fill just that hole. The largest is {largest} across, the smallest rim left open {smallest}.',
  'mesh.holes.closed': 'The scan is closed — it has no open edge anywhere.',
  'mesh.holes.none': 'No rim is smaller than that — the smallest is {smallest} across.',
  'mesh.holes.filling': 'Filling…',
  'mesh.holes.fill': 'Fill',
  'mesh.holes.fill.n': { one: 'Fill {n} hole', other: 'Fill {n} holes' },
  /** While it works: {done} of the {of} holes are closed. */
  'mesh.holes.progress': 'Filling holes — {done} of {of}…',
  'mesh.holes.error.size': 'The size must be more than zero.',
  'mesh.holes.error.none': 'No hole in the scan is smaller than that.',
  'mesh.holes.error.unfillable': 'None of the holes could be closed — every rim crosses itself too much to lay a patch across.',

  // ---- Remove islands ------------------------------------------------------
  'mesh.islands.name': 'Remove islands',
  'mesh.islands.info.title': 'Removing islands',
  'mesh.islands.info.what':
    "Scans come with islands: stray patches of the turntable, a fleck of dust, spray floating off the part — each a piece of surface joined to nothing else. They throw every reading of the whole part: the automatic alignment's directions, a best fit that reaches for them, a reduced mesh that carries them along.",
  'mesh.islands.info.size':
    'Every piece smaller across than the size below is an island, and is marked on the part: tinted orange and ringed, the ring showing faintly through the part for one behind it or inside it. Nothing is deleted until you have looked and said so. A size rather than "keep the largest", because a scan is often several real pieces — the two balls of a ball bar and the rod between them all stay.',
  'mesh.islands.info.copy':
    'They are deleted from the edited copy; the other workspaces measure what is left once the copy is taken into use. <b>Ctrl+Z</b> puts the islands back.',
  'mesh.islands.size': 'Smaller than',
  'mesh.islands.size.hint': "A piece whose bounding box is smaller than this across is an island. It starts at a hundredth of the part's size.",
  'mesh.islands.looking': 'Looking for islands…',
  'mesh.islands.pieces': 'Pieces in the scan',
  /** {size} is the size in the field, with its unit. */
  'mesh.islands.count': 'Islands, under {size}',
  /** {largest} and {smallest} are lengths with their unit. */
  'mesh.islands.gap': 'Marked on the part in orange, each in a ring. The largest is {largest} across, the smallest piece that stays {smallest}.',
  'mesh.islands.none': 'No piece of the scan is smaller than that.',
  'mesh.islands.none.smallest': 'No piece of the scan is smaller than that — the smallest is {smallest} across.',
  'mesh.islands.all': '⚠ Every piece of the scan is smaller than that — nothing would be left.',
  'mesh.islands.confirm.label': 'Delete the islands',
  /** {n} islands, of {triangles} triangles between them. */
  'mesh.islands.confirm': {
    one: 'Delete the <b>{n} island</b> marked on the part — {triangles} triangles — from the edited copy?',
    other: 'Delete the <b>{n} islands</b> marked on the part — {triangles} triangles — from the edited copy?',
  },
  'mesh.islands.confirm.undo': 'Ctrl+Z puts them back.',
  'mesh.islands.keep': 'Keep them',
  'mesh.islands.keep.title': 'Leave the scan as it is (Esc)',
  'mesh.islands.delete': { one: 'Delete {n} island', other: 'Delete {n} islands' },
  'mesh.islands.delete.title': 'Take the marked islands off the scan (Enter)',
  'mesh.islands.removing': 'Removing…',
  'mesh.islands.remove': 'Remove',
  'mesh.islands.remove.n': { one: 'Remove {n} island…', other: 'Remove {n} islands…' },

  // ---- Magic extend --------------------------------------------------------
  'mesh.extend.name': 'Magic extend',
  'mesh.extend.info.what':
    'A part made of a repeating unit gets units added or taken out: a row of nine pen holders becomes eleven or eight, a lid rack of ten fins becomes twelve — without going back to CAD. The ends stay as they are.',
  'mesh.extend.info.how':
    'The tool finds the repeat itself: the direction, the pitch, and the stretch of the part that repeats. The units are tinted on the part and the cut is outlined. Choose how many units to put in under <b>Units</b> — negative takes them out — and the part is shown as it will be, the new units tinted stronger. The + and − beside the arrows on the cut do the same. Drag an arrow on the cut, or click the part, to move the cut; it snaps to where the part is the same a pitch further on, and <b>Reset</b> puts it back where the search placed it. Once the units are in, the tool is put down.',
  'mesh.extend.info.where':
    'It looks along X, Y and Z — after a datum alignment, the datum’s — and along the part’s own axes where those lie at an angle, for a unit repeated in a straight line, the same in every copy. The part must be closed. The edit is made on the edited copy; <b>Ctrl+Z</b> puts it back.',
  'mesh.extend.searching': 'Searching the part…',
  'mesh.extend.retry': 'Retry',
  /** {axes} is the directions searched: "X, Y or Z" (mesh.extend.or). */
  'mesh.extend.none': 'No repeating unit found along {axes}. Magic extend looks for a unit repeated in a straight line, the same in every copy.',
  /** The directions searched, in a row: {first} is all but the last, with commas between. */
  'mesh.extend.or': '{first} or {last}',
  /** {axis} is the direction, {pitch} a length with its unit. */
  'mesh.extend.found': 'Repeats along <b>{axis}</b> every <b>{pitch}</b> — about {units} units',
  'mesh.extend.also': 'Also repeats along {axis} ({pitch})',
  'mesh.extend.units': 'Units',
  'mesh.extend.less.title': 'One unit fewer (−)',
  'mesh.extend.more.title': 'One unit more (+)',
  'mesh.extend.cut': 'Cut at {axis}',
  'mesh.extend.cut.reset.title': 'Put the cut back where the search placed it',
  'mesh.extend.reach': 'Part along {axis}',
  'mesh.extend.extending': 'Extending…',
  'mesh.extend.removing': 'Removing…',
  'mesh.extend.remove': 'Remove',
  'mesh.extend.run': 'Extend',
  'mesh.extend.hint':
    'Units are tinted on the part. Drag the arrows on the cut to move it, and use + and − beside them — or here — for units to add or take out.',
  // A direction of the part's own, off the coordinate axes, as the panel names it.
  'mesh.extend.axis.off': 'axis {angle}° to {axis}',
  'mesh.extend.axis.n': 'axis {no}',
  // While the search runs.
  'mesh.extend.progress.reading': 'Reading the part along {axis}…',
  'mesh.extend.progress.pitch': 'Checking the pitch along {axis}…',
  'mesh.extend.progress.cut': 'Choosing where to cut along {axis}…',
  'mesh.extend.progress.cut.done': 'Choosing where to cut…',
  // Why there is nothing to search, or the edit cannot be made.
  'mesh.extend.error.notClosed': 'Magic extend needs a closed part. Close it first with Fill holes or Wrap.',
  'mesh.extend.error.count': 'Choose how many units to put in or take out.',
  'mesh.extend.error.cutOff': 'The cut lies off the part, or the units reach past its end.',
  'mesh.extend.error.rejoin': 'The part could not be put together again ({why}).',

  // ---- Mirror --------------------------------------------------------------
  'mesh.mirror.name': 'Mirror',
  'mesh.mirror.info.title': 'Mirroring the scan',
  'mesh.mirror.info.whole':
    'The scan reflected across a plane. <b>Whole part</b> reflects all of it: the left-hand version of a right-hand bracket, a part scanned from its mirror image. The mirror image is drawn see-through over the part while the tool is in hand.',
  'mesh.mirror.info.symmetric':
    '<b>Symmetric</b> keeps one side of the part and reflects it onto the other, which it replaces: a symmetric part scanned well on one side only, or damaged on one side. The two halves join along the plane, so a closed part stays closed. A face lying in the plane, such as the cap of a part already cut there, is dropped. The side that is replaced is cut away on screen and the mirror image drawn in its place.',
  'mesh.mirror.info.plane':
    "The plane is taken as <b>Cut</b> takes it: across one of the scan's <b>coordinate planes</b>, or across an <b>element</b> with a direction. It starts through the middle of the part; type where it should be. The mirror is made on the edited copy; <b>Ctrl+Z</b> puts it back.",
  'mesh.mirror.what': 'Mirror',
  'mesh.mirror.what.label': 'What to mirror',
  'mesh.mirror.mode.whole': 'Whole part',
  'mesh.mirror.mode.whole.title': 'Reflect the whole part across the plane — a left-hand part made of a right-hand one',
  'mesh.mirror.mode.symmetric': 'Symmetric',
  'mesh.mirror.mode.symmetric.title': 'Keep one side of the part and reflect it onto the other, which it replaces',
  'mesh.mirror.across': 'Across',
  'mesh.mirror.keep.plus.title': 'Keep the side the direction points to, and mirror it onto the other',
  'mesh.mirror.keep.minus.title': 'Keep the other side, and mirror it onto this one',
  'mesh.mirror.mirroring': 'Mirroring…',
  'mesh.mirror.run': 'Mirror',
  'mesh.mirror.run.symmetric': 'Make symmetric',
  'mesh.mirror.choose': 'Choose what to mirror across.',
  'mesh.mirror.hint.symmetric': 'The side that is replaced is cut away and its new shape drawn in its place.',
  'mesh.mirror.hint.whole': 'The mirror image is drawn see-through over the part.',
  'mesh.mirror.error.nothingKept': 'Nothing of the part is on the side to keep — keep the other side.',
} as const
