<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Mesh Tools

The Mesh Tools workspace, as a plugin — see [../README.md](../README.md) for
what a plugin is. What follows is the workspace's chapter of the app's
documentation.

## Mesh Tools: cleaning up and reducing a scan

The **Mesh Tools** workspace works on the mesh itself rather than measuring
it. The panel's **Tools** row picks the tool in hand — **Escape**, or the
tool's key again, puts it away — and they are of the two kinds the
workspace has:

- **Remove islands**, **Delete marked**, **Flip normals**, **Cut**,
  **Mirror**, **Stretch**, **Magic extend**, **Hole size**, **Fill holes**, **Smooth**, **Densify**, **Shrink/expand**, **Boolean**,
  **Shell/hollow** and **Smart scale** edit a copy of the scan — the specks floating off it,
  what is not the part, a surface facing the wrong way, the
  base it stood on, the other hand of the part or the side it lost, a
  length that has to change, units of a repeating part to put in or take
  out, a hole printed too tight or a pin too loose, the holes the scanner left, the scatter on it, the
  long triangles of an STL exported from CAD, the
  spray it was scanned under, a bore it could not see to the bottom of, the
  inside a print does not need, a model to print at a smaller scale with
  walls that still print — which every workspace measures once it is
  taken into use.
- **Reduce mesh**, **Wrap** and **Trim to scan** make something beside the
  scan: a light mesh to model over in CAD, held within a tolerance of it; one
  closed skin round the part, everything inside it dropped; and a body
  modelled to mend a broken part cut to fit its break — of the edited copy,
  when there is one. The scan stays as it is; **Apply** makes the reduced
  mesh or the wrap the edited copy.

The workspace opens with the triangle edges drawn on the part — **Mesh**, in
the menu over the view bar's **Scan** key — since the triangles are what the
tools work on. Switched off there it stays off for the next visit; the other
workspaces draw the scan as they did.

A good order is the one the keys suggest: islands and marked surface off
first, the normals turned the right way out, then the cut, a mirror, a stretch, a magic extend and a hole's size, then the holes,
smoothing, a shrink or an expansion, a boolean, the shell, a smart scale or a wrap, and the
reduction last.

### The parts list

With no tool in hand the panel lists what is in the viewport under
**Parts**, as Reverse engineer lists its bodies, each with an eye to show or
hide it: the scan — the edited copy, when there is one, in its place — the
reduced mesh and the piece Trim to scan cut, once they are made, and the
bodies Reverse engineer models, drawn see-through as Boolean offers them.
The scan and the reduced mesh lie on one surface and are shown one at a
time; with the piece shown, the scan is a veil over it. The **Scan** key on
the view bar is the scan's eye here too. A tool in hand shows what it works
on instead — the Scan key greyed out — and putting it away brings back what
the list shows. **Export reduced mesh** and **Export piece mesh** under the list save
either — as an STL or a 3MF, picked from the button — without taking up its tool again. What is shown is a way of looking —
not a step of the undo history, and not kept in a project.

### The edited copy

The edits are made on a copy of the scan, never on the scan every other
workspace measures. The first edit makes the copy; Mesh Tools shows it in the
scan's place, and every edit after works on it. The elements, the sections,
the deviation and thickness maps, Reverse engineer — all go on measuring the
scan as it was, and nothing is fitted again while you work. It is shaded as
the scan is, by ⚙ Settings → **Sharp edges**, and drawn again whenever that
changes: under **Always sharp**, the default, the rim of a bore a boolean
cut is drawn as a sharp edge, not streaked down the bore's wall — from 50°
or 60° if the scan's noise shows at 30°. Under Auto a scan reads as a scan,
and its copy is smooth all over.

While the copy waits, every other workspace that measures the scan says so on
its stage, with **Show** to go back to the copy and **Use for analysis** to
take it into use from there. × puts the note away until the next edit, or an
undo, changes the copy.

The **Edited copy** section of the panel lists the edits made on it and its
triangles beside the scan's, and holds what to do with it:

- **Use for analysis** makes the copy the scan every workspace measures.
  Everything measured on the scan comes across: the elements are fitted again
  on it (a hand-marked surface keeps every vertex it had but the ones an edit
  took), the sections are cut again, a deviation map, a thickness map and a
  reduction on hand are measured again, and a Reverse engineer surface keeps
  its region. The edits move to the **In use for analysis** list; the next
  edit makes a new copy of the scan as it now is.
- **Discard** throws the copy and its edits away.
- **Export mesh** saves the copy as it stands, as an STL or a 3MF —
  `name-edited.stl`, or `name-edited-aligned.stl` when the part was moved — in the pose the scan
  is shown in, the alignment and the deviation best fit applied the way the
  scan's own export applies them.
- **Deviation**, a key in the view bar under the part whatever the tool,
  colours the copy by its signed distance from the scan in use, with a colour
  bar beside the viewport and the reading under the pointer — what smoothing moved and by how much, a patch standing off
  the surface. The scale runs to the 99th percentile of the distance; the
  bar says the furthest, the RMS, and how much of the copy is surface an edit
  added — a filled hole, a cut's cap — which has no scan under it to measure
  against and is grey.

Every edit, taking the copy into use and throwing it away are each one step
of the undo history: **Ctrl+Z** puts the copy, or the scan, back as it was
before the step, and **Ctrl+Y** makes it again. A saved project keeps the
copy beside the scan — as `edited.ply`, with the numbering that carries the
scan's vertices onto it — and the edits waiting on it.

### Remove islands

Scans come with islands: stray patches of the turntable, a fleck of dust,
spray floating off the part — each a piece of surface joined to nothing
else. They throw every reading of the whole part: the directions the
automatic alignment reads off it, a best fit that reaches for them, a
reduced mesh that carries them along.

1. Pick **Remove islands** and set **Smaller than** — a piece whose bounding
   box is smaller than this across is an island. It starts at a hundredth of
   the part's size. A size rather than "keep the largest", because a scan is
   often several real pieces: the two balls of a ball bar and the rod
   between them all stay.
2. The panel counts the scan's pieces and the islands among them, and says
   how large the largest island is and how small the smallest piece that
   stays, so you can see how much room the size has. The islands are marked
   on the part: tinted orange, and each in an orange ring a fixed size on
   screen, since a speck is a speck at any zoom that shows the whole part.
   The ring shows faintly through the part too, so an island behind it or
   inside it is marked as well.
3. **Remove** them. Nothing is deleted yet: the panel asks first — how many
   islands go and how many triangles — and **Delete** (or **Enter**) takes
   them off, **Keep them** (or **Esc**) leaves the scan as it is. Changing
   the size takes the question back. Once deleted, the panel lists the edit
   under **Edited copy**, and the copy's triangle count is the scan's less
   exactly the islands' triangles.

The edit is one step of the undo history: **Ctrl+Z** puts the islands back,
**Ctrl+Y** takes them off again.

Once the copy is taken into use, a saved project keeps the scan **as it now
is**, as a PLY under the name it was opened as — `ballbar.stl` stays `ballbar.stl` on screen — with the list
of edits. The PLY is written in the frame the scan was opened in, so an
alignment goes on it the same way it goes on the original; and it is
indexed, so its vertices come back in the order they were written, which is
what every surface marked on it by vertex relies on.

### Delete marked

What the scanner saw that is not the part — the clamp that held it, the
fixture it sat in, a patch of the table, a finger — is marked on the part by
hand and deleted.

1. Pick **Delete marked**, then **Window**, **Brush**, **Lasso**, **Face** or
   **Smart** — the same marking tools a hand-marked fit and the local fine fit
   use. **Smart** lights the plane, cylinder or other surface under the cursor
   and takes all of it at a click.
   **Face** takes a whole face at a click, up to where the surface turns
   away by more than its angle, and **Expand** and **Contract** take the
   marking a row of triangles further out or back in, stopping at a sharp
   edge: from the floor of a debossed letter, one **Expand** adds its walls
   and nothing of the face around it. Marked surface turns orange, and
   what is orange is what goes. Holding **Alt** rubs out, and so does **Erase**; the right
   button still moves the view, and **Esc** or **Navigate** gives the camera
   its left-drag back without losing what is marked.
2. **Delete marked surface…** asks first, with how many points are marked;
   **Delete** (or **Enter**) takes them off the copy, **Keep it** (or
   **Esc**) leaves it as it is.

A triangle goes when all three of its corners are marked — exactly the
triangles shown in orange. The hole it leaves stays open; close it with
[Fill holes](#fill-holes) if the part should be closed there.

### Flip normals

Which side of a surface is its outside is set by the order of each
triangle's corners, and the thickness map, the alignment, Shrink / expand,
Shell and Boolean all go by it. A closed part that encloses its volume
inside-out is turned the right way out when it is opened (the app's
`orientNormalsOutward`); an open mesh — most scans, and every sheet — or a
mesh with patches facing both ways is left as its file winds it — and so is the copy, read back
with its winding as written. **Backfaces**, in the menu over the view bar's
Scan key, colours the inside of every triangle, so a surface facing the
wrong way shows.

1. Pick **Flip normals**. **Flip all** turns every triangle of the part
   over.
2. Or mark the surface facing the wrong way with **Window**, **Brush** or
   **Lasso** — it turns amber — and **Flip marked** (or **Enter**) turns
   over the triangles with all three corners marked, exactly those shown
   in amber. The marking goes with it, so the surface turned is in plain
   view.

Nothing moves and no vertex goes: two corners of each triangle swap
places, every vertex keeps its number, and the normals turn with the
winding when the copy is read again. A closed part flipped whole encloses
a negative volume. Each flip is one step of the undo history; Enter and
the middle click press **Flip marked** only, so a stray click never turns
the whole part over.

### Cut

The scan cut with a plane and one side taken off: the turntable or table the
part stood on, a flat bottom for a part that is to be printed, one half of a
part to model on its own.

1. Pick **Cut**, and what to **Cut across**: the **XY**, **YZ** or **XZ**
   plane, or an element with a direction — a plane's normal, the axis of a
   cylinder, cone or line, a circle's normal. After a datum alignment the
   coordinate planes are the datum's, so **Z** 0.5 is half a millimetre above
   the face the part was set on.
2. The plane starts through the middle of the part. Type where it should be
   — the coordinate for a coordinate plane, the offset along the element's
   direction for an element — and which side to **Keep**: **+** is the way
   the direction points, above the XY plane, out of a face.
3. While the tool is in hand the part is **shown cut**, the side that goes
   already taken away and the cut closed with the very cap the cut will make
   — worked out on the scan a moment after the plane settles, so it is
   closed where the cut will close and open where the scan is open across
   the plane, the stretches that stay open drawn grey. The panel says which:
   closed flat, how many holes at the cut it bridges, or how many stretches
   stay open. **Cut** (or **Enter**) makes it.

**Close flat** (on to start) closes the part with a flat face wherever the
plane goes all the way round it — a disc across a solid, a ring across a
bore, faces nested inside faces as deep as they go — so a closed part stays
closed. Where a hole in the scan's wall sits right at the cut, the rim comes
in stretches; a gap between them that is short against the whole rim — no
more than a tenth of it — is bridged straight across the plane, so the face
still closes, and the rest of the hole above the bridge is left for
[Fill holes](#fill-holes). A rim with no short way round — a scan of one
side of a part, a sheet that never closed — is left open, and the status
line counts the stretches. Off, the cut is left open all round.

The triangles are clipped at the plane: the corners on the side that stays
are kept, and a new one is made wherever an edge crosses — once per edge,
shared by both triangles on it, so the rim is joined up and the cap meets it
exactly. A corner that lies on the plane to the float's own precision is put
on it rather than a sliver's width to one side.

### Mirror

The scan reflected across a plane, in one of two ways:

- **Whole part** reflects all of it: the left-hand version of a right-hand
  bracket, or a part scanned from its mirror image.
- **Symmetric** keeps one side of the part and reflects it onto the other,
  which it replaces: a symmetric part scanned well on one side only, or
  damaged on one side.

1. Pick **Mirror**, then **Whole part** or **Symmetric**, and what to
   mirror **Across**. The plane is taken as [Cut](#cut) takes it: the
   **XY**, **YZ** (to start) or **XZ** plane, or an element with a
   direction, starting through the middle of the part. Type where it should
   be. For **Symmetric**, also pick which side to **Keep**.
2. While the tool is in hand the plane is outlined in violet. For **Whole
   part** the mirror image is drawn see-through over the part. For
   **Symmetric** the side to be replaced is cut away and the mirror image of
   the side kept is drawn in its place.
3. **Mirror** or **Make symmetric** (or **Enter**) makes it. It is one step
   of the undo history.

A reflection turns a surface inside out, so the triangles are turned over
with it and the part still faces out. **Whole part** keeps every vertex
under its own number. **Symmetric** clips the part at the plane as Cut does
and joins the mirror image to it along the cut, a point on the plane being
its own mirror image, so a closed part stays closed with no seam. Faces
lying in the plane, such as the cap of a part already cut there, are
dropped, since the two halves would put two of them back to back. A part
lying wholly on the side kept gets its mirror image beside it, joined where
it touches the plane.

Agents run it as `mesh.mirror`, with `plane`, `offset` (left out: through
the middle of the part), `mode` (`whole` or `symmetric`) and `keep`.

### Stretch

The part cut across a direction at one place, everything past the cut moved
out, and the cut's own cross-section extruded across the gap: a spacer
lengthened without widening its ends, a bracket made longer without
touching its screw holes, two holes moved apart without changing their
size. A negative amount takes a slab that thick out past the cut instead,
and closes the part up again.

1. Pick **Stretch**, and what to stretch **Along**: **X**, **Y** or **Z**
   — after a datum alignment, the datum's — or an element with a direction:
   a plane's normal, the axis of a cylinder, cone or line, a circle's
   normal. A tube standing at an angle is stretched along its own axis.
2. The cut starts through the middle of the part, outlined on it in
   magenta where the cross-section is. Click the part where it should be,
   or drag either of the two arrows on it, one pointing each way along the
   direction. The arrows only move the cut; the panel says where it is.
   While an arrow is dragged the part is shown as it is, the outline of the
   cut following the hand frame by frame — worked out on the spot from the
   mesh on screen, quick enough to keep up on a million triangles — and the
   stretch is worked out once, as the hand lets go.
3. Type under **Extend by** how much to put in — negative to take out.
4. While the tool is in hand the part is shown as the stretch will leave
   it, in the scan's place, the section put in tinted magenta and outlined
   at both ends — bold where the outline is in view, faint through the
   part. The panel gives the part's reach along the direction, before and
   after. **Stretch** (or **Enter**) makes it. It is one step of the undo
   history, and so is each drag of an arrow; after it, **Extend by** is
   back at nothing and the cut stays where it was, ready for the next.

Cut where the part's cross-section does not change — the plain middle of a
spacer, the solid span between two holes — and clear of the features that
have to keep their size. A hole the cut goes through becomes a slot, a ball
an egg; the panel names the measured cylinders, cones, spheres and circles
it would put out of round. A bore that runs along the direction only gets
longer, and a circle square to it only moves, so neither is named. Features
not measured are not known of: look at the tinted section.

Where the part past the cut falls into more than one piece — the legs of a
U cut across, several pins — the panel offers **Only the piece clicked**,
which moves only the piece you click and leaves the others where they are.
With one piece past the cut there is nothing to pick, and it is not
offered. A click on the part places the cut and picks the piece in one:
the piece is the one the click is on. A face lying in the plane of the
cut — the top of a base, between two legs that stand on it — stays with the
base, and joins no leg to another.

Lengthening, the mesh is split where the plane crosses it, so every
triangle lies wholly on one side. The rim where the two sides meet is
doubled: the side short of the cut keeps it, the side past it takes the copy
along, and a ribbon of triangles joins each edge of the rim to its copy —
the cross-section, extruded. Nothing else changes shape, so a closed part
stays closed and every triangle faces the way it did. A point within a
micrometre or so of the cut is put on it rather than leaving a sliver
beside it. No vertex goes and none is renumbered — the copies come after
them — so a marking stays where it was.

Shortening, the mesh is split at the cut and again the amount past it; what
lies between is flattened onto the cut, what lies past is moved back, and
the edges the flattening shrank to nothing are collapsed — each only where
that keeps the surface closed, with no edge shared three ways. Where the
cross-section is the same at both ends of the slab, the two rims meet and
the slab is simply gone; where it is not, what is left of it is a flat step
on the cut between them. Taking out as much as the part reaches past the
cut, or more, is refused.

Agents run it as `mesh.stretch`, with `along` (`"X"`, `"Y"`, `"Z"` or an
element), `at` (left out: through the middle — the one place the cut is
typed rather than clicked or dragged), `amount` (negative takes
out) and `piece` (a point on the piece to stretch alone). `preview: true`
answers what it would do — where it cuts, the part's reach before and after
— without editing. Either way the answer names, under `outOfRound`, the
measured features the stretch puts out of round.

### Magic extend

A part made of a repeating unit gets units added or taken out: a row of
nine pen holders becomes eleven or eight, a lid rack of ten fins becomes
twelve, a block with four columns of bores gets a fifth. The ends stay as
they are. Without it, this means going back to CAD — and for a file
downloaded as an STL there is no CAD to go back to.

1. Pick **Magic extend**. The part is searched for its repeat while a bar
   under the header shows how far the search has got and what it is doing
   ("Reading the part along X…"). A part of a hundred thousand triangles
   takes a second or two.
2. The panel says what it found — *Repeats along X every 26.50 mm, about
   9 units* — and the units are tinted on the part, in two shades of
   magenta by turns, the unit that will be copied in a stronger one, its
   two cuts outlined; each unit stands out from the next. If the part repeats in another direction too, a key
   under the line says so (*Also repeats along Y (12.20 mm)*), and a click
   on it shows that one instead. With nothing found, the panel says so.
3. Step **Units** with **−** and **+** — in the panel, on the round buttons
   beside the arrows on the cut, or with the minus and plus keys: +2 puts
   two units in, −1 takes one out. The units put in are counted from the
   cut, so the arrows stand on the first joint. The part is shown as it will be, in the
   scan's place, the units put in tinted strongly and each joint outlined.
   The panel gives where the cut is and the part's length along the
   direction, before and after.
4. To move the cut, drag either arrow on it, or click the part where it
   should go. While an arrow is dragged, the places a cut may go are
   tinted faintly; let go, and the cut snaps to the nearest of them — to
   the middle of a plain stretch of wall, when it is near one. **Reset**,
   beside where the cut is, puts it back where the search placed it.
5. **Extend** (or **Remove**, or **Enter**) makes it, as one step of the
   undo history, and puts the tool down. Pick it again for the next — to
   extend a grid in X and then in Y is two edits.

The part must be closed: the tool says so, and asks for Fill holes or Wrap
first, where it is not. A file from CAD often holds more than one shell —
two overlapping copies of a part, holders standing on a base as separate
bodies, a pocket as a shell turned inside out — and that is fine: the
shells are made one solid first, the pockets taken out of it.

Only clean, straight repeats are offered: a unit repeated along a line,
the same in every copy, over a stretch long enough to hold a cut. A part
whose rows fan out round an axis, or one whose handle windows do not
follow the grid of its cells, is not offered along that direction — the
units would not join. Rotational and fanned patterns, and scans, whose
sections never match exactly, are for later.

#### How it finds the unit

The part is made one closed solid (Manifold), turned so the direction is
up, and sliced across it at a fine step — a fifteen-hundredth of its length,
between 0.1 and 0.5 mm. Each slice is an exact cross-section: its area, its
width and height, and the number of loops in it make a signature along the
direction. A shift that matches the signature over a long run is a
candidate pitch; the one whose run is longest wins, so twice the pitch, which
also matches, does not take its place. The pitch is then read to a
micrometre — where a section changes, the change is found exactly by
halving, and again near a pitch further on — and to the hundredth the part
was drawn with, where that matches as well.

Then the repeat is proved section by section. At each place along the part,
the section there and the one a pitch further on are compared by the area
of what lies in one and not the other. Where that is nothing, cuts there and
a pitch on meet the same section, and the unit between can be copied on
without a seam. The longest run of such places, and the pitch past its end,
is the repeating stretch; about how many units it holds is its length over
the pitch — about, because the end units may differ. A direction is offered
only where those places make a band, at least a millimetre wide; single
planes that happen to match are a pattern only in part, and it is left out
without a word. A part whose section is the same all along — a plain bar —
is no pattern either: that is Stretch's.

The cut goes in the middle of the widest stretch where the part is a plain
extrusion — the wall between two bores, the base between two holders, the
gap between two fins — leaning toward the middle of the part. The joint
then lies in flat walls running along the direction, and every copy is a
whole bore or holder. With no plain stretch (a crate's diagonal braces
change in every slice), it goes where the section is shortest round.

The edit cuts the solid at the cut and a pitch on with planes, each piece
reaching a hundredth of a millimetre into the next so the union welds
sections that are the same rather than meeting face to face. To put units
in, the unit is copied on as many times as asked and the far end moved out
by as many pitches; to take them out, the far end is moved in over them.
The part's own vertices short of the cut keep their numbers, and those past
it, moved with the far end, keep theirs too, so a marking stays where it
was. No more units can be taken out than leave one, nor so many put in that
the part passes two metres or fifty units.

Besides X, Y and Z — after a datum alignment, the datum's — the search
looks along the part's own principal axes where one lies more than 3° off
all three, so a row lying at an angle on the plate is found along itself.

Agents run it as `mesh.find_patterns` — every direction found, its pitch,
the repeating stretch, about how many units, where the cut goes, the places
it may go and how many units can go — and `mesh.magic_extend`, with
`count` (negative takes out), `along` (a direction found; left out, the
first), `at` (the cut; one outside the places it may go is refused with
the nearest) and `preview`.

### Hole size

A hole that came out too tight for its bolt, a pin too loose for its socket,
a press fit that wants a tenth more: **Hole size** makes a round hole or a
boss another diameter, the rest of the part as it was.

1. Pick **Hole size**. It looks the mesh over for every round hole and
   boss — a cylinder wall that goes at least 250° round its axis — counts
   them under **Features found**, and draws their walls green on the part. A fillet along an edge or a
   slot's rounded end goes a quarter or half the way round and is not one:
   resized alone it would tear from the faces it runs into.
2. **Click** a wall on the part — or into the opening: a click down a
   counterbore's hole takes the hole, not the counterbore round it. The wall
   under the pointer lights orange, with its diameter beside it. **Escape**
   lets the choice go.
3. The panel shows its **Diameter now**, and **New diameter** starts at it
   to two decimal places; type the size wanted, as many places as it needs.
   Choose **How** — **Move wall** or **Add / cut**, below — and **Resize
   hole** (or **Resize boss**).

It finds holes on a mesh exported from CAD by the round their corners lie
on, so OpenSCAD's heptagon for a 3 mm hole reads 3 mm, not the polygon's
flats; on a scan it fits the cylinder through the scatter, and pieces of one
wall found from different starting points are put together and fitted
again as one.

#### Move wall

Every vertex of the wall moves straight out from the axis — or in — by the
change of radius, so a faceted hole stays the same polygon on the new
circle and a scan's own scatter rides along. The surface the wall meets — the
face round a hole, a boss's top, a counterbore's floor, a chamfer — follows
in the plane square to the axis, the move fading out across a band of it; a
face the axis runs into at a slant is followed along itself, so it stays
where it was. The band stops short of any other wall in it — the
counterbore's, the part's side — which stays where it is. On a mesh exported
from CAD, a flat face is long slivers from one rim to another that the least
move turns over; it is laid again between its moved rims, with the vertices
it had.

No vertex is added or taken, so the mesh is exactly as closed as it was, and
the result is checked before it is kept: no triangle turned over, and no
triangle cutting through one it did not cut through before. A size that does
not fit — a hole opened through the part's side, a counterbore's floor run
into its wall, a boss shrunk past what the surface round it can follow — is
refused, and the message names the largest (or smallest) diameter that does
fit.

#### Add / cut

Moving vertices keeps every triangle, and on a mesh with long, thin triangles
round the hole that can be the thing that refuses. **Add / cut** leaves the
surface round the hole where it is and changes the material instead, by a
boolean: a hole opened up, or a boss made thinner, has a ring between the old
diameter and the new cut out of the part; a hole made smaller, or a boss
thicker, has one added. The cut runs through an end that is open — a chamfer
at a hole's mouth is cut back to the new wall — and stops at one that is
closed, so a blind hole is not deepened and a boss is not made taller. The
ring ends where the wall does, all the way round: a hole that runs out into a
slanting or curved face — a screw's hole into a bearing's pocket — ends
further along on one side than the other, and material added to make it
smaller follows that face rather than standing out of it. A countersink below
a hole made smaller goes on down to the new hole, as CAD would draw it. A wall
that goes only part of the way round — a hole a slot runs into — has the ring
only where the wall is. On a mesh exported from CAD the new wall keeps the
hole's polygon, its sides and where its corners are, where every vertex of the
wall is a corner; a hole another solid was cut through, with vertices on its
flats, and a scan get a fine round meshed at the wall's own edge length. The
boolean needs the mesh closed: one with holes in it, or with edges three
triangles share, is refused — fill or mend it first.

### Fill holes

A scanner leaves holes where it could not see: the bottom of a blind bore,
the inside of a sharp corner, a shiny spot, the pin the part stood on. A
slicer wants a closed mesh, and a hole reads as missing material on every
map.

1. Pick **Fill holes** and set **Holes up to**: a rim whose longest span is
   less than this is a hole. It starts at a twentieth of the part's size —
   10 mm for a part a hand's width across — well short of the opening a part
   scanned standing on its base leaves, which is as large as the part. The
   longest span, not a bounding box, so a round hole reads its diameter.
2. The panel counts the scan's open rims and the holes among them. The holes
   are marked on the part in orange, each in a ring as islands are; the rims
   left open — the scan's own border, a hole past the size — are drawn faint.
3. Choose the **Patch**, and **Fill** (or **Enter**) to close every hole
   marked — or **click a ring** to close that hole alone. The ring under the
   pointer is drawn larger; rings are drawn through the part, so one behind
   it is clicked the same way.

Each hole is closed after Liepa's *Filling holes in meshes* (2003):

- **Triangulate** — the rim is closed with triangles between its own
  vertices, the one of all the ways to do it that bends least: the largest
  angle between neighbouring triangles, the scan's triangles along the rim
  included, as small as it can be, and of those the smallest in area. A
  dynamic program finds it exactly for rims of up to 500 edges; a longer rim
  is laid flat across the plane it lies nearest and ear-clipped there, as
  long as it does not cross itself seen from there.
- **Refine** — the patch is given points where its triangles are much
  larger than the scan's along the rim, and its edges are flipped towards
  well-shaped triangles, until it is as dense as the surface it continues.
- **Fair** — **Curved** makes the patch continue the surface's bending
  across the hole (a least-squares bi-Laplacian reaching one ring out onto
  the scan, so the patch meets it at its slope — a patch on a ball bulges
  with the ball). **Flat** lays the tightest patch across the rim, flat
  wherever the rim is.

The scan's own vertices are not moved. A patch is a guess at what the
scanner did not see, and the deviation and thickness maps read it like any
other surface.

### Smooth

A scanner's scatter is bumps across the surface: it makes a flat face read as
orange peel, a reduction keep triangles for it, a thickness map speckle.
**Smooth** takes it out.

| Control | Unit | What it does |
| --- | --- | --- |
| **Smooth** | | **Whole part**, or **Marked region**: only the surface marked with a window, the brush or a lasso — in blue — is smoothed. Whole part to start. |
| **Smooth bumps up to** | mm | Bumps smaller than this across are smoothed out; the part's shape larger than it stays. Starts at a 125th of the part's diagonal — 2 mm a hand's width across — and never under two and a half of the mesh's edges. |
| **Move at most** | mm | No vertex moves further than this from where the scanner put it. Starts at a thousandth of the part's diagonal, well past the scatter of a good scan, to hold back only a fit that has run off. |
| **Keep sharp edges** | | Fit each side of an edge where the surface turns by more than 30° on its own, and leave the edge itself as scanned: a machined edge is detail, not noise. On to start. |

On a dense scan the bumps are many triangles across, and smoothing that works
triangle by triangle — Laplacian, Taubin's λ|μ — barely touches them. So each
point is moved onto a surface fitted to the scan around it, over a patch of
the size asked for: a quadric height field over the point's tangent plane,
least squares, the nearer scan weighing more — moving least squares. A bump
smaller than the patch has nothing in a quadric to fit it and is averaged
away (a ripple the size across is gone, one twice the size halved); a face, a
bore or a fillet larger than it is what a quadric fits, and stays where it
was — a noisy 10 mm ball comes out within a micrometre of its radius. A patch
is fitted to about a hundred of the scan's points drawn evenly from it,
however dense the scan, twice over — a 1.4 million triangle scan smooths in
about six seconds. Each point moves along its normal only.

With **Keep sharp edges** a point's patch takes only the scan facing within
30° of it, so a face is smoothed right up to an edge from its own side alone;
the strip along the edge itself, where the scan turns from one face to the
other on both sides of the point, is left as it was. Scan that faces away —
the far side of a thin wall — is never part of a patch. The status line says
how far the surface moved — at most and RMS — and how many points were left.

A **marked region** is smoothed alone: a face that came out rough, leaving
a textured one or a fine detail beside it as it is. Only the marked points
move, and each by less the nearer it is to the edge of the region — nothing
at the edge, all of its move the size in from it, a smooth step between —
so the smoothed patch runs into the scan around it without a seam. The fits
still read the scan on both sides of the edge. **Escape** gives the camera
its drags back without losing the marking; once smoothed, the marking goes,
so the smoothed surface — and its **Deviation** — is in plain view.

### Densify

An STL exported from CAD is cut into as few triangles as hold its shape: a
flat face is a fan of long, thin triangles from its edges, and a hole's wall
a ring of slivers from rim to rim. Its vertices lie only on its edges and
rims, none inside its faces, so a fit, a segmentation or a section that
looks for points on a face finds none, and the noise read off small patches
is the bend between facets — 1.6 mm on a bracket whose faces are exact.
**Densify** cuts the triangles until no edge is longer than a length set.

| Control | Unit | What it does |
| --- | --- | --- |
| **Longest edge** | mm | No edge is left longer than this. Starts at a hundredth of the part's diagonal, on a round number — 0.5 mm on a part 75 mm across; halving it makes about four times the triangles. |

Every edge longer than the length gets one vertex in its middle, shared by
the two triangles on it, and each triangle is cut in two, three or four by
how many of its edges were; the passes go on until none is too long. A new
vertex lies on the facet it was cut from, so the surface is exactly where it
was — a hole's wall still the facets CAD exported, not the circle — and the
mesh stays as closed as it was: the cuts on the two sides of an edge meet.
Over twenty million triangles it stops and asks for a longer edge. In 3D
Measure's checks, `scan.qa` says when a mesh is such an export and too sparse
(`tessellation`), with the length to densify it to.

### Shrink / expand

The surface moved along its normal by a distance: out to **expand**, in to
**shrink**. It is not a scale — a 20 mm ball expanded by 0.5 mm is 21 mm
across, and a bore in the part comes out a millimetre narrower, where a
scale would widen it. It is for corrections small against the part's
features: the thickness a scanning spray laid on, a clearance on a mating
face, a print that came out a little fat.

| Control | Unit | What it does |
| --- | --- | --- |
| **Move** | | **Whole part**, or **Marked region**: only the surface marked with a window, the brush or a lasso — in violet — moves, as a step. Whole part to start. |
| **Direction** | | **Expand** — out along the normal, the part grows — or **Shrink**. |
| **Distance** | mm | How far. Starts at 0.1 mm. |

Each point moves so that every face around it ends the distance from where
it was — even thickness, as a CAD offset has it. On a face that is the
distance along the normal; on a sharp edge the point goes further, square to
neither face, so both faces end the distance out and the edge stays sharp
(√2 times the distance at a right angle, √3 at a box's corner). The move is
the least-squares answer to "each face around the point, the distance along
its own normal", weighted by the angle each face has at the point and taken
only in the directions the faces spread over: the scan's scatter and the
gentle turn of a curved surface are one direction, a turn past 30° — the
angle Smooth and Sharp edges take — an edge. A knife edge would send its
point off without end; no point moves more than three times the distance.

The faces' normals are read over about as far as the surface moves first —
averaged over their neighbours, edges past 30° never crossed, as many rounds
as the square of the triangles' widths the move goes, up to 64 — since a
scan's scatter tilts its triangles by a few degrees, and a point moved
2 mm along a normal tilted 3° lands a tenth of a millimetre beside where its
neighbours do. A face turned from every one of its neighbours is a spike of
scatter, not an edge, and takes their mean. A sliver — thinner than a
fiftieth of its longest edge — has no say in a move: its normal is the
rounding's, and its all-but-straight corner would give it the most weight.
Nor has a face turned against the rest round a point: a fold, which would
cancel the faces either side of it and leave the point behind.

A move can still fold the surface over itself, and it is mended in four
steps, the same search the deviation maps use built only when one needs it:

1. **Spikes.** A point that ends nearer the surface as it was than the
   distance — by more than a quarter of the mesh's edge, the scatter's
   reach — because a point beside it stood proud, is taken out to the
   distance, and so are its neighbours in turn until none is nearer: a
   spike of the scan is not copied into the moved surface as a pit.
2. **Strips beside an edge.** Beside an edge the move turns into — a convex
   edge shrunk, a concave one expanded — the face comes out narrower by
   the distance, and when its triangles are narrower than that a strip of
   them has nowhere to go: wherever a triangle comes out turned over, its
   points are taken back out to the distance, which lands them on the moved
   edge, row by row.
3. **Closing up.** A triangle still turned over, or worn to a sliver, with
   every corner on the moved surface, is closed up: its shortest edge
   collapsed, the two points made one — halfway between, or where either
   was — as long as the mesh round it stays a surface and fewer triangles
   there are turned over after. A sliver's points are merged only across
   the strip, where the move brought them together, never along the edge,
   which would leave the face beside it a fan of long slivers. The strip
   closes into the edge and the edge is sharp.
4. **Easing.** The points of a triangle still turned over — against its
   own normal before the move, or against those across its edges now —
   take their neighbours' mean place and are put back at the distance,
   until none is.

The status line counts the points merged and eased. A slot narrower than
twice the distance closes over itself when the part is expanded, as a rib
thinner than it does when it is shrunk; neither is undone.

A **marked region** moves as a step, like a face pushed. Its rim is one of
two things:

- Where the face beside it runs along the move — the region marked up to a
  machined edge, the side face square to the one marked — the rim moves
  with the region and slides along that face, which is stretched (expand) or
  shortened (shrink) with it, evenly over a band beside the rim so no
  triangle of it turns over. The edge stays sharp, and no triangle is added.
- Elsewhere — a rim in the middle of a face — the region is split from the
  surface there: the rim stays with the surface around it, a copy of it
  moves with the region, and a wall of new triangles along the move joins
  the two. A patch pushed out 0.2 mm is a 0.2 mm ledge.

Every point the scan had keeps its number, so **Deviation** shows the
distance across what moved; the copy of a split rim and its wall are new,
and grey. The edit is one step of the undo history.

On a 1.3-million-triangle scan the whole part moves in about a second; a
sheet thickened 2 mm takes two and a half.

### Boolean

The scan and a solid made one: the solid **subtracted** from the scan,
**added** to it, or the two cut down to what they share (**Intersect**). The
solids are the **cylinders, cones and spheres** shown in 3D Measure — each as
it is drawn there, at its **Assumed Ø** where it was given one and out as far
as it was extended, with no body to make of it first — and the closed bodies
modelled in the Reverse engineer workspace, all in the scan's frame and
meshed to 0.01 mm. A hidden element is not on offer: one taken out as a body
in Reverse engineer is hidden there, and offered as that body. **Several**
solids go as one — their union — in one edit: every bore of a flange taken
out at once, bodies and fitted cylinders together, or the part trimmed to
what either of two boxes holds.

The case it was made for is a bore the scanner could not see to the bottom
of, which the scanning software closed part way down with a patch: the scan
shows the top of the bore and a floor where there is none.

1. In 3D Measure, fit a **cylinder** to the wall the scan does show, and
   **Extend** it: its far end on past where the bore really ends, its near
   end so it stands out of the surface. Give it the bore's design diameter
   as its **Assumed Ø** if that is what the bore is to come out at.
2. In Mesh Tools, pick **Boolean** and **Subtract**, click the cylinder on
   the part — and any other bore's, for them all in one edit — and
   **Perform operation**. The bore is cut clean to its floor, the patch the
   scanning software laid across it gone with it, and the tool is put away.

A cutter that needs more than a cylinder — a counterbore, a bore with a
chamfer — is modelled in Reverse engineer: **Extract as body** the cylinder,
shape it with **Move face** and the rest, and it is on offer here as that
body.

While the tool is in hand every solid on offer is drawn on the part,
see-through, and faintly through the scan as well, so the whole length of a
cylinder pushed down a bore is in view; a click on one puts it in hand, and
a click on it again takes it out (the boxes in the panel's list do the
same). A lone solid is in hand from the start. Those in hand wear the colour
of what will happen to them — red taken out, green added, blue kept — one
under the cursor that colour a shade lighter, and the rest a plain slate.
The panel says whether the mesh is closed: a boolean needs every edge to
have exactly two triangles, so a scan with holes has them closed with
**Fill holes** first. A solid that never meets the surface is refused by
name — wholly outside it, there is nothing to take away; wholly inside it,
taking it away would seal a hollow inside the part rather than open a hole;
added wholly inside it, there is nothing to add. Solids in hand that overlap
are one piece of the union and are named together.

The boolean is [Manifold](https://github.com/elalish/manifold)'s
(Apache-2.0), exact on closed meshes and quick on a scan: a 1.3-million-
triangle mesh takes about three seconds. The scan's own vertices are not
moved; those inside the solid go, and the surface the solid brings — a
bore's wall and floor — is new, with nothing of the scan under it, and grey
in the **Deviation** view. The edit is one step of the undo history.

### Shell / hollow

What the tool does depends on the mesh, and the panel says which before
anything is done:

- A **closed** part is **hollowed**: its outside stays as scanned, every
  vertex where it was, and an inner wall the thickness in from it all round
  seals a cavity — what a resin print is hollowed with.
- An **open** surface — one side of a part, a sheet — is **thickened** into a
  solid: a second skin the thickness from it, **Inward** (the scanned
  surface stays the outside, which it is to start), **Outward**, or half to
  **Both sides**, and a wall round every rim joining the two.
- A part **closed but for a few holes**, every one smaller than Fill holes'
  size, is asked to have them filled first, so that it can be hollowed —
  **Fill holes first** takes the tool there. **Thicken as it is** is still
  on offer, and comes out with a wall round every hole.

| Control | Unit | What it does |
| --- | --- | --- |
| **Wall** / **Thickness** | mm | The wall a hollow leaves, or the thickness a surface is given. Starts at a 125th of the part's diagonal — 2 mm for a part a hand's width across. |
| **Inward** / **Outward** / **Both sides** | | For a surface: which way the wall grows from it. |

#### How it hollows

The inner wall is not the scan moved in. Moved point by point, a surface
folds through itself wherever the part is thinner than twice the wall or
curves tighter than it, and a scan does both somewhere. It is the surface
the thickness in from the part's own, read off the part's distance field:
where the part is thinner than twice the wall there is nothing that far in,
and the part simply stays solid there; a boss on a thick base keeps a small
cavity of its own, or none. The wall never comes nearer the outside than the
thickness, so the two never cross, and it is closed by how it is made.

The field is read on a grid a third of the thickness across — coarser on a
part too large for twelve million grid points — in four steps:

1. **Inside.** Every column of grid points along Z crosses the surface where
   it enters the part (through a triangle facing down) and leaves it (facing
   up); a point is inside where more have been entered than left below it.
   The grid is set off the part's corner by a different odd fraction of a
   cell on each axis, so no column runs along an edge of a mesh drawn on
   round numbers.
2. **Roughly how far in.** A distance transform (Felzenszwalb & Huttenlocher)
   from every grid point outside and every one next to the surface — taken
   from points spread over each triangle half a cell apart, so a crack
   narrower than a cell still counts as surface.
3. **Exactly how far**, in a band round where the wall will be: the distance
   to the nearest triangle, from the same search the deviation maps use.
4. **The wall**, where the distance crosses the thickness: marching
   tetrahedra on the grid's cubes, each cut into the six of Kuhn's
   triangulation so neighbouring cubes cut their shared face alike and the
   wall closes. It faces into the cavity.

Cavities smaller than eight grid cells — a thick spot only just past twice
the wall — are left solid, and the wall is reduced with meshoptimizer to
within a sixteenth of a cell of where the grid put it: an order of magnitude
lighter, its volume within a few parts in a thousand. A ball 100 mm across
hollowed with a 2 mm wall comes out within 0.2 % of the cavity's true
volume, in about five seconds on a 1.3-million-triangle scan.

The cavity is sealed. To let a resin print drain, or to see the wall,
take a cylinder out through it with **Boolean**; **Cut**, while it is in
hand, shows the part cut open without cutting it. The inner wall has no scan
under it and is grey in the **Deviation** view. The edit is one step of the
undo history.

### Smart scale

A model drawn at one scale and printed at another: a 1:10 model printed at
1:40 is a quarter the size, and so is every wall of it — a sheet that
printed well at 1.2 mm comes out 0.3 mm, which no nozzle lays down. Smart
scale scales the part and thickens what the scale took under a limit back
to the limit, and nothing else.

1. Pick **Smart scale** and set the **Scale** — a factor of the part's size
   now: 0.25 takes a 1:10 model to 1:40 — or, in the **Size** row under
   it, the size it is to have along X, Y or Z; the other two follow, as the
   factor does.
2. Set the **Thinnest wall**, across a wall that stands, and the
   **Thinnest top/bottom**, across one that lies — a slicer prints the one
   as perimeters and the other as layers. They start at 0.8 mm (two lines
   of a 0.4 mm nozzle) and 0.6 mm (three layers of 0.2 mm); across a slope
   the limit is between the two.
3. Choose which face of a wall grows, and **Scale ×…**.

What each wall ends as:

- as the scale left it, if that is thick enough;
- the limit, if the scale took it under;
- as thick as it was before the scale, if it was under the limit already —
  a detail drawn thinner than the limit is not made thicker than it was,
  and a wall just over the limit and one just under end alike.

| Control | Unit | What it does |
| --- | --- | --- |
| **Scale** | × | The factor the part is scaled by, the same in every direction. Scaled up (1 or more), no wall gets thinner and the part is only scaled. |
| **Size** (X, Y, Z) | mm | The part's size along each axis once scaled, the three side by side. Typing one sets the factor, and the other two follow — the part is scaled in proportion. |
| **Thinnest wall** | mm | The thinnest a standing wall ends. 0 thickens none. |
| **Thinnest top/bottom** | mm | The thinnest a lying wall — a top, a bottom, a floor — ends. |
| **Keep the outside** / **Both sides** | | Which face of a wall grows: the more hidden one — the inside of a hollow body, the back of a panel — so the part looks from outside as a plain scale of it would; or half each way, the middle of the wall where it was. |

The part is scaled about the middle of the bottom of its box, so it stays
standing where it stood. Walls that need thickening need the mesh closed —
**Fill holes** or **Wrap** first; one with nothing to thicken is scaled
whether closed or not. The edit is one step of the undo history.

#### How it thickens

Each wall is measured on the part as scaled, across each triangle: a ray
from its middle and from halfway to each corner straight into the
material, to where it comes out through a face that faces back within 60°
— the thinnest of the four. A patch of one smooth surface whose walls read
within a quarter of each other grows alike, by the most of them: a sheet's
thickness reads a few hundredths apart from triangle to triangle, and would
otherwise come out stepped.

**Keep the outside** reads how much of the sky each face of a wall sees —
32 rays out of the middle of each face, over its whole patch — against the
patch where the wall comes out. The one that sees less takes the growth:
all of it when it sees a fifth less of the sky or more, half when the two
are as much in view. **Both sides** halves it always. Whichever face takes
it, no face grows into more than half the gap in front of it, less a tenth
of the gap or two grid cells, whichever is more, kept open — the wall
across may be growing too. What one face cannot take, the far one does.
A wall that still cannot reach its limit is counted in the status line,
with how thin the thinnest ends.

The growth is a solid of its own, joined to the scaled part with one
Manifold boolean, so every triangle it does not cover stays as the scale
left it. It is each growing face pushed out along its normal as a prism,
sunk a quarter of the wall into the part; a wedge filling the notch two
prisms leave across a convex edge, round as an offset rounds it; and a ball
where every face round a corner grows. A prism stops half a grid cell short
of an edge to a face that does not grow — the rim of a sheet comes out
thicker, not longer — and of any such face round its corners. The pieces
are made one on a sparse grid a tenth of the thinner limit across, built
only where they reach: the least of their distances at each point, the
surface where that crosses zero marched with tetrahedra and reduced with
meshoptimizer to a sixteenth of a cell. A growing face's surface is as
flat as the face; its edges lie within a fraction of a cell of where they
belong.

A 1:10 jack stand of 5,400 triangles, its sheet 1.2 mm, takes about a
second at 1:40 in the browser: every sheet 0.8 mm, grown inside, its sides
and top where a plain quarter-scale has them — only the feet, a flange open
below, stand 0.1 mm lower.

### Wrap

One closed skin round a part that is a mess inside: an assembly exported as
one file, a casting with channels and bosses inside it, shells that overlap
or face the wrong way, a scan with cracks. Everything inside goes, and what
is left is easy to print or slice.

1. Pick **Wrap** and set **Close gaps under**: every opening narrower than
   this — a slot, a hole, a crack, the seam between two parts — is bridged.
   It starts at a two-hundredth of the part's size, 1 mm for a part a
   hand's width across.
2. **Wrap** (or **Enter**). The steps it is at show under the button, and
   **Cancel** (or **Escape**) stops it, the mesh untouched.
3. Look at it: the **Wrap** key in the view bar shows the wrap, amber
   wherever it bridges an opening rather than lying on the part; **Inside**
   shows it see-through over the part, so what goes with it can be seen;
   **Scan** the part alone. The panel gives its shells and triangles, how
   many of the part's triangles lie inside it and go, the area it bridges,
   and the volume before and after.
4. **Apply** makes it the edited copy, one step of the undo history.
   **Discard** puts it away; until it is applied, nothing has changed.

| Control | Unit | What it does |
| --- | --- | --- |
| **Close gaps under** | mm | Openings narrower than this are bridged, wider ones the wrap follows down. Keep it small: a groove narrower than it is closed over too. |
| **Grow by** | mm | How far the wrap stands off the part all round. 0, to start, lays it on the part. An open sheet has no inside and wraps to nothing at 0: grow it by half the thickness it should have, and it comes out a solid that thick. At most the gap. |
| **Edges** | | **Sharp** rebuilds the part's sharp edges and corners on the wrap, for a machined or moulded part; **Smooth** leaves them rounded by the grid's cell, a sixth of the gap, for an organic shape or a scan. A wrap grown has round edges either way. |

#### How it wraps

Think of a ball as wide as the gap rolled all over the part from outside,
everywhere it can reach without touching it: the wrap is where it stopped.
Only the distance to the part's triangles is ever used — never which way
they face, nor whether they close — so any mesh is input enough: free space
is every point further than half the gap from the part, the outside is the
free space joined to infinity, and the wrap is the surface half the gap in
from the outside. Where the ball touched the part the wrap lies on it; across
every opening it could not pass the wrap spans it, rounded as the ball was.
A part with real walls keeps them however thin: the ball rolls round the
outside of a wall, not through it. Parts that do not come within the gap of
each other get a shell each.

It is worked out on a grid a sixth of the gap across — the grid only has to
see the gap — and then every vertex of the wrap where the ball touched is
moved onto the nearest of the part's triangles that lies along it, so the
wrap lies on the part as exactly as the part is meshed, whatever the grid.
Grown, it is moved onto the part grown instead: a face's plane moved out, an
edge's round. The vertices left where the grid put them are the bridges.

That leaves every edge of the part cut off by a cell, as a chamfer: where the
wrap goes round one, its vertices lie on one face or the other. **Sharp**
splits each triangle edge running from one face to another at an angle
where the two faces meet, and gives a triangle touching three faces their
corner, so the wrap of a box is the box, twelve triangles. Each point put
back has to lie on the part: where two facets of a round, or of a scan's
curved surface, meet at an angle, the point where their planes cross is off
the part, and the round stays round. Inside corners are not the part's —
the ball rounds them, by design.

The grid is cut into tiles of 64 points a side. The outside is followed in
from the grid's edge tile by tile, and only the tiles it reaches are
measured — a part's inside, however much of it there is, costs no more than
sorting its triangles — and in those only the band round the surface. The
tiles are shared out among workers, one for each core the computer has to
spare (at most eight), and the wrap is reduced on them as well, a tile at a
time and then on larger tiles shifted against the first, to within a
sixteenth of a cell.

Wrap again with another **Grow by** and the gap unchanged starts from what
was measured the time before, so it takes about half as long; a new gap, or
an edit to the mesh, measures again. On a large part a fine gap would take
too many grid points: the grid is made coarser to fit, and the panel says
so, with the smallest gap closed as exactly at that size. A mesh that wraps
to almost nothing is open, and an opening wider than the gap let the ball
behind its surface; the panel says that too. The wrap runs in a worker of its
own, so a large one leaves the rest of the app free, and the wrap on hand is
not saved with a project: a click makes it again. Once applied, none of the
part's vertices is kept, so the **Deviation** view has nothing of the scan to
measure and is grey.

### Trim to scan: a piece to mend a broken part

A part with a piece broken off — a chip off a mug's rim, a handle, a tab off
a housing: scan what is left, model the missing piece in the Reverse engineer
workspace, and cut it here with the scanned fracture, to print and glue in.
The piece's outside is plain CAD; the fracture it has to meet is far too
rough to model, and need not be.

1. In Reverse engineer, model the missing piece as a body — to the part's
   nominal shape, and a few millimetres too long at the break, so it reaches
   into the material that is still there. It need not match the part
   exactly; a little larger is fine.
2. In Mesh Tools, pick **Trim to scan** and click the body on the part. The
   **break** is found and marked on the part in teal: the scan where it lies
   deeper inside the body than the **Depth** (0.3 mm, under **Advanced**).
   The fracture lies millimetres deep in the body; the part's own skins only
   dip into a body modelled a little larger than the part, by the scanner's
   scatter and the difference between the two. Put the marking right with
   the window, brush, lasso and eraser if it caught anything but the
   fracture — or mark the break by hand. **Find again** marks it as found.
3. Set the **Offset from break** — 0 cuts the piece on the break, a tenth or
   two of a millimetre leaves room for glue — and **Trim**. The piece is
   shown over the scan ghosted, its mating face in teal, and **Export mesh**
   saves it, as an STL or a 3MF, where the part now stands.

#### How it cuts

The break is carried on along the fracture at its edges until it is clear
of the body, made a sheet the offset thick to each side — Manifold cuts only
with closed solids, as in Boolean — and the body is cut with it. The side the
missing piece is on is kept, the side the scan's surface faces; **Keep the
other side** turns that round. The body's own faces are never cut by
anything but the break, so where the model and the part differ a little, a
small step at the joint is all it shows. It is not the scan taken out of the
body: wherever the model is larger than the part by more than the offset,
that would leave a skin of the body wrapped round the outside of the part, a
few hundredths thick — flaps no print can hold. A hole in the break, a spot
the scanner missed, is closed before the break is carried on.

#### Reading the result

The panel gives the piece's volume, the area of its mating face, and how far
that face is from the part where it lies over the break: at the median, and
the range 90 % of it lies in. It is the offset as near as the scan allows —
a hundredth at an offset of 0, the thinnest the cut can be; further off in a
groove narrower than twice the offset, which the face bridges, and along the
edges of the joint, where the break was carried past the part. **Gap** in
the view bar colours the mating face by it, **Piece** shows the piece plain,
and **Break** the scan with the marking and the bodies again.

When the body misses the scan, when the break does not cut the body through
— the scan has a gap across it, or the marking stops short of the body's
edges — or when nothing of the body would be left on the missing piece's
side, the panel says so. The piece stays in view when the tool is put
away, a row of the parts list to hide, show beside the body it was cut of,
or export. The settings are steps of the undo history and are kept in a
saved project; the piece is not saved, a click makes it again. A break of a
few square centimetres takes a second or two.

### Reduce mesh: a light mesh for CAD

A scan is millions of triangles, and CAD chokes on it: Fusion warns above
about 10,000 facets when a mesh is converted to BRep, SOLIDWORKS turns every
facet into a face when it imports a mesh as a solid, and every system slows
to a crawl long before either. **Reduce mesh** makes a light mesh to model
over instead — held within a tolerance of the scan, measured to prove it,
and exported in the pose you aligned the part to.

1. **Align the part first** if it should land in CAD on its datums (3-2-1 in
   3D Measure, or the best fit in Deviation): the reduced mesh is made from
   the scan where it stands and exported there, so the part arrives in CAD
   levelled and zeroed rather than wherever the scanner left it. Take the
   loose pieces off first, too, or they come along as islands.
2. Pick **Reduce mesh**, set the **tolerance** and the **triangle limit**,
   and press **Reduce** (`Enter` or a middle click does the same).
3. Read the result — the triangle count, and how far the reduced mesh
   strays from the scan — and look at it: the **Reduced**, **Accuracy** and
   **Scan** keys in the view bar show the reduced mesh with every triangle
   edge drawn, the scan coloured by its distance from the reduced mesh, or
   the scan alone. A turn begun on the reduced mesh pivots on it, as it does
   on the scan.
4. **Export mesh**, then STL or 3MF. The file is `name-reduced.stl` or
   `.3mf` (`name-reduced-aligned` when the part was moved), in millimetres.
5. Or **Apply** it, to go on working with it here. Until then the result is a
   preview and the mesh it was made of is untouched: **Reduce again** starts
   over from that mesh, so a result that came out too coarse costs nothing, and
   **Discard** puts it away. Apply makes it the edited copy, one step of the
   undo history, listed under Edited copy like any other edit, from where
   **Use for analysis** takes it into every workspace. Once in use, the
   elements are fitted again on the vertices the reduction left, and those are
   few on a flat face. Judge the result by **Accuracy** before you apply it: the
   copy's **Deviation** reads only at the copy's own points, which lie on the
   surface, so it shows less than the triangles between them stray.

#### How it reduces

Edge collapse on quadric error metrics (Garland & Heckbert), done by
[meshoptimizer](https://github.com/zeux/meshoptimizer)'s simplifier: every
vertex carries the planes of the faces around it, the edge whose collapse
strays least from them goes first, and collapsing stops where the next one
would stray too far. That is what makes it adaptive — a flat face ends as a
couple of large triangles, a fillet keeps the density it needs. The vertex
a collapse leaves is moved to where the planes put it rather than kept on
one of the two scan points: the same count, and about a quarter less
deviation, because the best fit of a patch averages the scatter each scan
point carries.

The simplifier's own error is an estimate, not a distance anyone measured,
and across a strip of thin triangles — a fillet in a CAD tessellation, a
crease in a scan — a collapse can move the surface several times what it
reports. So **the tolerance is measured, not trusted**. Each result is
measured both ways: every scan point to the reduced mesh (detail lost), and
the reduced mesh's vertices and triangle centres back to the scan (a patch
standing proud of a surface that is not there). Wherever either strays past
the tolerance, the scan points there are **pinned** — the simplifier may not
collapse them — and the scan is reduced again, until the tolerance holds.
The pins gather only where the tolerance is at risk, so the mesh stays dense
there and nowhere else; tightening the error target for the whole part
instead costs two to three times the triangles for the same result.

**Holding the tolerance means 99.9 % of each side lies within it**, not all
of it. A scan's worst point is a spike or a speck the reduction is right to
flatten, and pinning every last one would keep the noise in the model. The
furthest point is measured and shown beside it, and the Deviation view says
where it is.

On the reference scans: a 215,000-triangle ball bar reduces to about 4,600
triangles within ±0.05 mm in half a second; a 1.4-million-triangle block to
about 20,500 within ±0.1 mm in five seconds, or 55,500 within ±0.05 mm in ten.

#### The settings

| Control | Unit | What it does |
| --- | --- | --- |
| **Tolerance** | mm | How far the reduced mesh may stray from the scan, either side of it. Starts at about a four-thousandth of the part's size on the 1-2-5 steps — 0.05 mm for a part a hand's width across. Below the scan's own scatter a tighter one buys little: the reduction has to keep the noise, and keeps nearly every triangle to do it. |
| **Triangle limit** | triangles | What the CAD system on the other end takes — Fusion warns above about 10,000 facets on mesh to BRep, SOLIDWORKS imports up to 500,000 as a solid body. Starts at 50,000. The tolerance comes first; only when holding it needs more triangles than the limit is the mesh reduced further, to the limit — and the result then says how far it strays instead. |

Both shape the reduction, so changing them means reducing again; until you
do, the panel says the result on screen was made with other settings, and
the export writes the mesh on screen. They are saved with the project,
undone and redone with everything else, and a project saved with a
reduction on hand reduces again when it is opened.

#### Reading the result

The readout gives the triangle count against the scan's, the share of the
scan within the tolerance, the distance 99.9 % of the scan lies within, the
furthest scan point, the reduced mesh's own 99.9 % distance back to the
scan, and the RMS.

The **Accuracy** view paints the scan with its signed distance to the
reduced mesh. The ends of the scale are the tolerance, so everything within
it is on the ramp and everything past it wears a dark cap — where the
reduction strays too far is the one thing on the part that is not bright.
Positive (red) is a scan point outside the reduced mesh, which is the mesh
cutting into the part there: a flat facet across a convex round reads
slightly positive all over, which is what a chord does. Hover the part for
the reading under the cursor.

## Agents: cleaning a scan up through the commands

An AI agent connected through scanruler-mcp (the app README's *Agents*)
works in the workspace with the commands under `mesh.` — the workspace's
id; the plugin's has a hyphen, which a command's name does not take —
tools `mesh_cut` and so on, registered from the plugin's `install()`
(`app/meshCommands.ts`):

| Command | What it does |
|---|---|
| `mesh.parts` | the parts list: the scan and its edits in use, the edited copy and the edits waiting on it, the reduced mesh and the piece with their figures, the solids on offer by key and name, what is shown |
| `mesh.show` | the parts list's eyes, and the copy's Deviation key — the tool put away; not a step of the history |
| `mesh.inspect` | the mesh the tools work on in figures — triangles, bounds, open edges, the volume it encloses — and its islands and holes at a size, the middle of each; with `deviation`, the copy measured against the scan in use |
| `mesh.cut_preview` | what a cut at a plane would close, bridge and leave open |
| `mesh.stretch` | the mesh cut across an axis or an element's direction and the cut's section put in — or a slab taken out — the whole part past the cut, or one piece; with `preview`, what it would do without the edit; both name the measured features it would put out of round |
| `mesh.find_patterns`, `mesh.magic_extend` | the unit the mesh repeats in a straight line — along each direction found, the pitch, the repeating stretch, about how many units, the cut and where it may go — and whole units of it put in or taken out at the cut, the ends as they were; with `preview`, what it would do without the edit |
| `mesh.find_bores`, `mesh.resize_bore` | the round holes and bosses — kind, the middle of the axis (`at`), axis, diameter, length, how far round and how far the points scatter off the cylinder — and one of them, named by `at` (and `current`, its diameter now, between two on one axis), made `diameter` across; a size that does not fit is refused with the largest or smallest that does |
| `mesh.mark` | a region marked on the part as the window, brush and lasso mark it, for Delete marked, Flip normals, Smooth or Shrink / expand — to look at before the edit, or for the person to put right |
| `mesh.remove_islands`, `mesh.delete_marked`, `mesh.flip_normals`, `mesh.cut`, `mesh.fill_holes`, `mesh.smooth`, `mesh.densify`, `mesh.offset`, `mesh.boolean`, `mesh.shell`, `mesh.smart_scale` | the edits, each one step of the undo history — Flip normals turns the whole mesh over, or a region; Densify cuts the triangles down to `maxEdge`; Shell hollows a closed part or thickens an open one, as the panel's does; Smart scale takes `factor`, or `axis` and `length` (the size along it once scaled), with `minWall`, `minTopBottom` and `grow` |
| `mesh.reduce`, `mesh.trim` | the reduced mesh and Trim to scan's piece, made beside the scan |
| `mesh.apply_reduced` | the reduced mesh made the edited copy, one step of the undo history |
| `mesh.wrap` | the wrap, made beside the scan — `gap`, and `grow`, `edges`, `tolerance` (how far its reduction may stray) — answering with its shells, triangles, what went inside it, the area bridged, the volume before and after and the time each step took; `preview: false` applies it at once |
| `mesh.apply_wrap` | the wrap made the edited copy, one step of the undo history |
| `mesh.use_edited`, `mesh.discard_edited` | the Edited copy section's two buttons |
| `mesh.export` | the edited copy, the reduced mesh or the piece as STL or 3MF (`format`), as the panel's buttons write them |

Surface the panel marks by hand is named as a **region**: `"marked"` —
what is marked on the part, by the person or by `mesh.mark` — or a box, a
ball or a list of vertices, narrowed by the direction it faces
(`{ box: …, facing: [0, 0, 1] }` is the top face of a part standing on
the XY plane; `core/select.ts`, the worker's `select`). A cut is taken
across `"XY"`, `"YZ"`, `"ZX"` or an element with a direction, at an
offset and with a side kept that the command must name — no plane through
the middle of the part, which is what the panel starts with. A solid is
named by its key or its name, a fill by the point nearest the hole.

Every command is the panel's code path: the tool put in hand, the settings
given set through the store as its fields set them (those left out stand
as the panel has them), and the session's verb run inside one step of the
undo history (*Agent: cut at XY plane, Z 5 mm*), awaited, with what it did
and the mesh after it — triangles, bounds, closed or not, the volume —
handed back. An edit is refused where the panel's button is (anything open
in another panel the scan cannot change under), while an edit, a reduction
or a trim runs (`registerBusy`), and when the mesh is not what it needs: a
boolean or a hollow on an open mesh, a hollow on a part closed but for
holes the size of Fill holes'. One that fails puts the settings back and
leaves no step. The verbs are the workspace's session
(`app/meshToolsSession.ts`), which the panel's hook draws from too, and
which stands without a viewport under the tests. `session.state` carries
the workspace under `plugins.mesh`: the tool in hand, the parts, the edits,
every tool's settings. Tests: `tests/meshCommands.test.ts` (a cube cleaned
up, cut, expanded and hollowed, every step undone, the copy taken into use;
a body trimmed to a block, a peg taken out of it, the block reduced; the
refusals); the browser check `scripts/e2e-agent-mesh.mjs` (a cleanup
through a real MCP client: the marking looked at in a picture, the edits in
the panel, the reduced mesh as STL).

## Browser checks

Against a running dev server, like the app's own; `e2e-mesh-edits`,
`e2e-mesh-pattern`, `e2e-mesh-trim` and `e2e-agent-mesh` also run in the app's `npm run e2e:ci`,
listed in [ci.json](ci.json).

```bash
node plugins/mesh-tools/scripts/e2e-mesh.mjs       # Mesh Tools: reduce, remove islands, use for analysis, undo, save and reopen with a copy
node plugins/mesh-tools/scripts/e2e-mesh-edits.mjs # Mesh Tools: fill holes, smooth, cut, delete marked, deviation, use, undo them all
node plugins/mesh-tools/scripts/e2e-mesh-boolean.mjs # Mesh Tools: a cylinder modelled in Reverse engineer taken out of a closed scan, exported
node plugins/mesh-tools/scripts/e2e-mesh-shell.mjs # Mesh Tools: shrink, expand a marked face, hollow, thicken a cut-open copy, undo
node plugins/mesh-tools/scripts/e2e-mesh-scale.mjs # Mesh Tools: a hollow cube taken from 1:10 to 1:40, its walls kept to 0.8 mm inside, undo
node plugins/mesh-tools/scripts/e2e-mesh-flip.mjs  # Mesh Tools: flip a closed box inside-out and back, then a window-marked patch alone
node plugins/mesh-tools/scripts/e2e-mesh-stretch.mjs # Mesh Tools: a block cut and 10 put in — an arrow and a click moving the cut, the preview, undo, a slab taken out, one piece waiting for its click
node plugins/mesh-tools/scripts/e2e-mesh-pattern.mjs # Mesh Tools: a block of bores searched with the bar, two units put in, the cut dragged and snapped, undone, one taken out
node plugins/mesh-tools/scripts/e2e-mesh-trim.mjs  # Mesh Tools: a box modelled in Reverse engineer trimmed to a block's rough top
node plugins/mesh-tools/scripts/e2e-agent-mesh.mjs # Mesh Tools through an MCP client: a cube cleaned up, cut and reduced; needs npm --prefix mcp ci
```

`e2e-mesh-edits.mjs` builds its own scan too: a noisy box standing on the XY
plane with two 3 mm holes in its top. It fills one by clicking its ring and
the other with the button and checks the copy is closed after while the scan
in use is not touched, smooths it no further than the limit, checks the part
is shown cut while Cut is in hand and that the panel says it will close flat,
then cuts it at Z 5 — closed flat, so it is still closed — and deletes a
window-marked patch. It colours the copy by its deviation from the scan, checks
3D Measure still measures the scan as opened, takes the copy into use, and
steps back through all of it to the scan as it was opened. Last, with one hole open again, it
reads the cut preview across each hole: bridged under the open one, closed as
it is across the filled one.

`e2e-mesh-shell.mjs` builds a closed noisy box 30 × 30 × 20. It shrinks it
by 0.2 mm, every triangle kept, and reads off the **Deviation** legend that
the copy is 0.2 mm inside the scan all over though the corners moved
0.35 mm — a shrink, not a scale; expands a window-marked patch 0.5 mm as a
step and checks the part is still closed; hollows it with a 2 mm wall and
checks the cavity is the box 2 mm in all round, and that a cut across the
middle would close flat on a ring; steps the hollow back, deletes a small
patch and checks Shell asks for the hole to be filled first; cuts the part
open with the cap off, thickens it 1 mm inward into a closed solid; and steps
back through all of it to the scan as it was opened.

`e2e-mesh-scale.mjs` builds a hollow 40 mm cube with 1.2 mm walls. It
types a size of 10 mm along X into Smart scale and checks the factor reads
0.25 and Y and Z follow, and that a factor typed sizes it again; scales the cube with the walls kept to 0.8 mm on their hidden side, reads
the status line and the list of edits, checks the copy is 10 mm across
outside — a plain quarter of the cube, the walls grown inside — and closed,
and steps back to the cube as it was opened.

`e2e-mesh-trim.mjs` builds a closed block 30 × 30 × 20 whose top is a rough
fracture, and models a box in Reverse engineer standing 2 mm into it and
0.2 mm wider than it all round. In Trim to scan it clicks the box on the
part, checks the break is found and marked — its area the fracture's own, a
tenth in from the block's edges — that clearing the marking leaves nothing
to trim and Find again marks it as found, and trims the box: the piece's
volume within half a percent of the box above the fracture, the piece shown
over the scan ghosted, reading a hundredth off the part, and the Gap view's
legend up. It exports the piece and reads the STL back — its sides and top
the box's, its bottom the fracture — trims again 0.15 mm off the break and
checks a slice that thick went, keeps the other side and checks it is what
overlapped the block, steps that back with Ctrl+Z, and puts the tool away:
the piece stays in view over the scan ghosted, listed in the parts list with
the scan and the box, and each eye shows and hides its part — the piece
alone with the box over it, and the scan back. It runs in the app's
`npm run e2e:ci`.

## Licences

The workspace ships two libraries, both permissive and used unmodified:
[meshoptimizer](https://github.com/zeux/meshoptimizer) (© Arseny Kapoulkine,
MIT) for the reduction, and [Manifold](https://github.com/elalish/manifold)
(`manifold-3d`, © The Manifold Authors, Apache-2.0) for the booleans. Both
are WebAssembly loaded when first used, both pinned without a caret, and
the imprint names them (`ui/MeshNotices.tsx`).

## Roadmap

- Mesh Tools: keeping sharp edges crisp through the reduction
