// SPDX-License-Identifier: AGPL-3.0-only
// Opening, saving and exporting: projects, recovery, what a file that will not read says, and what the worker reports while it works.

export default {
  // ---- Projects -------------------------------------------------------------
  'project.nothingToSave': 'There is nothing to save yet — no scan, image or work.',
  'project.saving': 'Saving project…',
  'project.saved': 'Project saved — {size} MB.',
  'project.saved.as': 'Project saved: {name} — {size} MB.',
  'project.saveFailed': 'The project could not be saved — {why}',
  'project.reading': 'Reading project…',
  'project.opened': 'Project opened — {name}.',
  /** After "Project opened": the elements whose surface was not found again, by how many. */
  'project.lostSurfaces': {
    one: 'The surface of {names} could not be found again — its saved fit stands ({why}).',
    other: 'The surfaces of {names} could not be found again — their saved fits stand ({why}).',
  },
  /** A list of names, as a sentence has it: "A, B and C". */
  'project.list.comma': '{a}, {b}',
  'project.list.and': '{head} and {last}',
  'project.unowned': 'It also holds work this build has no workspace for; that is kept, and saved with the project.',
  'project.confirmOpen': 'Opening a project replaces the measurements in this session. Continue?',
  'project.starting': 'Starting a new project…',
  'project.new': 'New project.',
  'project.confirmNew': 'Start a new project? The changes in this one that are not saved are lost.',
  // What a session holds, counted: named to whoever is about to lose it.
  'project.holds.elements': { one: '{n} element', other: '{n} elements' },
  'project.holds.dimensions': { one: '{n} dimension', other: '{n} dimensions' },
  'project.holds.sections': { one: '{n} section', other: '{n} sections' },
  'project.holds.sheetItems': { one: '{n} item on the 2D sheet', other: '{n} items on the 2D sheet' },

  // What a project file that will not open says.
  'project.notProject': 'Not a ScanRuler project file.',
  'project.newer': 'This project was saved by a newer version of ScanRuler — please reload the app to open it.',
  'project.newer.name': 'This project was saved by a newer version of ScanRuler — please reload the app to open it. It has {what} "{value}", which this version does not know.',
  'project.schema': 'Unsupported project schema version.',
  'project.malformed': 'Malformed project: {what}.',
  'project.tooLarge': 'The project exceeds the supported archive size limits.',
  'project.missing': 'Project is missing {member}.',
  'project.badMember': 'The project cannot hold a file named "{name}".',

  // ---- Recovery: the checkpoints kept in this browser -------------------------
  'recovery.unavailable': 'Local recovery unavailable: {why}. Use Save Project.',
  'recovery.saving': 'Saving local checkpoint…',
  'recovery.saved': 'Local checkpoint saved',
  'recovery.failed': 'Recovery failed: {why}',
  'recovery.discardFailed': 'Could not discard checkpoint: {why}',
  /** A checkpoint of work with no scan, image or name to go by. */
  'recovery.unnamed': 'CAD project',

  // ---- A file that can no longer be read ----------------------------------------
  'files.unreadable': '{name} can no longer be read — the file was changed, moved or deleted after it was opened, and a file this large is read from disk again rather than kept in memory. Open it again.',

  // ---- A file named in the address ------------------------------------------------
  'files.address.noFile': 'The address does not name a file to open: {address}',
  'files.address.protocol': 'Only an http or https address can be opened, not {protocol}.',
  'files.address.notName': 'The address is not a file name: {name}',
  'files.address.noStore': 'This build has no file store, so a short link cannot be opened here.',
  'files.address.noWorkspace': 'There is no workspace "{name}" — there are {names}.',
  'files.address.fetching': 'Fetching {name}…',
  'files.address.unreachable': '{name} could not be fetched from {host}. The server has to be reachable, and to let this site read the file (CORS).',
  'files.address.refused': '{name} could not be fetched: {status}.',
  'files.address.tooLarge': '{name} is too large to open from a link: the limit is {mb} MB. Download it and open it from disk instead.',

  // ---- Exports --------------------------------------------------------------------
  'export.preparing': 'Preparing or saving export...',
  'export.failed': 'Export failed — {why}',
  // The elements as STEP: what went out, counted, then the sentence it is said in.
  'export.step.elements': { one: '{n} element', other: '{n} elements' },
  'export.step.onSection': '{n} on {name}',
  'export.step.onSections': '{n} on {sections} sections',
  'export.step.shadows': { one: '{n} extruded shadow', other: '{n} extruded shadows' },
  'export.step.and': '{a} and {b}',
  'export.step.done': {
    $by: 'style',
    solids: '{what} exported to {name} as solids and faces.',
    other: '{what} exported to {name} as construction surfaces.',
  },
  'export.step.done.assumed': {
    $by: 'style',
    solids: '{what} exported to {name} as solids and faces — {assumed}.',
    other: '{what} exported to {name} as construction surfaces — {assumed}.',
  },
  'export.step.assumed': { one: '{n} at its assumed Ø', other: '{n} at their assumed Ø' },
  'export.step.leftOut': { one: '{n} paraboloid not written (STEP has no paraboloid surface).', other: '{n} paraboloids not written (STEP has no paraboloid surface).' },
  'export.step.onlyLeftOut': { one: 'Nothing to export — {n} paraboloid not written (STEP has no paraboloid surface).', other: 'Nothing to export — {n} paraboloids not written (STEP has no paraboloid surface).' },
  // The scan as a mesh, and as a point cloud.
  'export.mesh.done': { one: 'Scan exported to {name} — {n} triangle.', other: 'Scan exported to {name} — {n} triangles.' },
  'export.mesh.done.moved': { one: 'Scan exported to {name} — {n} triangle, in its aligned position.', other: 'Scan exported to {name} — {n} triangles, in its aligned position.' },
  'export.cloud.done': { one: 'Point cloud exported to {name} — {n} point.', other: 'Point cloud exported to {name} — {n} points.' },
  'export.cloud.done.moved': { one: 'Point cloud exported to {name} — {n} point, in its aligned position.', other: 'Point cloud exported to {name} — {n} points, in its aligned position.' },
  'export.cloud.done.normals': { one: 'Point cloud exported to {name} — {n} point with normals.', other: 'Point cloud exported to {name} — {n} points with normals.' },
  'export.cloud.done.normals.moved': { one: 'Point cloud exported to {name} — {n} point with normals, in its aligned position.', other: 'Point cloud exported to {name} — {n} points with normals, in its aligned position.' },

  // ---- What the worker says while it reads a file --------------------------------
  'parse.progress.stl': 'Reading STL…',
  'parse.progress.stl.percent': 'Reading STL… {percent}%',
  'parse.progress.ply': 'Reading PLY…',
  'parse.progress.ply.percent': 'Reading PLY… {percent}%',
  'parse.progress.ply.vertices': 'Reading PLY vertices… {percent}%',
  'parse.progress.ply.faces': 'Reading PLY faces… {percent}%',
  'parse.progress.obj': 'Reading OBJ…',
  'parse.progress.obj.percent': 'Reading OBJ… {percent}%',
  'parse.progress.obj.texture': 'Colouring the scan from its texture…',
  'parse.progress.glb': 'Reading GLB…',
  'parse.progress.glb.placing': 'Placing the GLB\'s meshes…',
  'parse.progress.glb.joining': 'Joining the GLB\'s seams…',
  'parse.progress.3mf.placing': 'Placing the 3MF\'s objects…',
  'parse.progress.step': 'Reading STEP file…',
  'parse.progress.step.geometry': 'Reading STEP geometry…',
  'parse.progress.step.checking': 'Checking the converted mesh…',
  'parse.progress.step.tessellating': 'Tessellating CAD surfaces… {percent}%',
  'parse.progress.welding': 'Merging vertices… {percent}%',
  'parse.progress.topology': 'Building surface topology…',
  'parse.progress.normals': 'Computing normals…',

  // ---- What a file that will not read says -------------------------------------------
  /** The file the sentence is about, where one sentence serves several formats. */
  'parse.this.glb': 'This GLB',
  'parse.this.step': 'This STEP file',
  'parse.this.3mf': 'This 3MF',
  'parse.tooLarge': '{what} is too large: {size} MB of text, and a browser can hold at most {limit} MB in one piece. {instead}',
  'parse.tooLarge.here': '{what} is too large: this browser could not hold its {size} MB of text in one piece. {instead}',
  'parse.instead.glb': 'Export it as binary STL or binary PLY.',
  'parse.instead.step': 'Export the part with less in it, or as binary STL or binary PLY.',
  'parse.instead.3mf': 'Export it as binary STL or binary PLY, which have no such limit.',

  'parse.stl.invalid': 'Not a valid STL file.',
  'parse.stl.noTriangles': 'Could not read triangles from ASCII STL.',

  'parse.ply.invalid': 'Not a valid PLY file.',
  'parse.ply.noVertexElement': 'PLY file has no vertex element.',
  'parse.ply.noFaces': 'This PLY contains no faces — point clouds are not supported yet.',
  'parse.ply.format': 'Unsupported PLY format "{format}".',
  'parse.ply.noVertices': 'PLY file has no vertices.',
  'parse.ply.type': 'Unsupported PLY type "{type}".',
  'parse.ply.missingXyz': 'PLY vertex element is missing x/y/z.',

  'parse.obj.vertex': 'Invalid OBJ vertex on line {line}.',
  'parse.obj.faceIndex': 'Invalid OBJ face index on line {line}.',
  'parse.obj.noVertices': 'OBJ file has no vertices.',
  'parse.obj.noFaces': 'This OBJ contains no faces — point clouds are not supported yet.',

  'parse.glb.invalid': 'Not a valid GLB file.',
  'parse.glb.invalid.json': 'Not a valid GLB file: it does not start with its JSON.',
  'parse.glb.version': 'This is a glTF {version} file — only glTF 2 is supported.',
  'parse.glb.jsonDamaged': 'This GLB could not be read: its JSON is damaged.',
  'parse.glb.external': 'This GLB keeps its data in {uri}, a file beside it — export it as one GLB with everything embedded.',
  'parse.glb.meshopt': 'This GLB is meshopt-compressed, and the decoder for it could not be loaded.',
  'parse.glb.unpacksTooMuch': 'This GLB unpacks to more data than ScanRuler can open.',
  'parse.glb.compressedDamaged': 'This GLB\'s compressed geometry could not be decoded — the file is damaged.',
  'parse.glb.holdsTooMuch': 'This GLB holds more geometry than ScanRuler can open.',
  'parse.glb.draco': 'This GLB is Draco-compressed, which ScanRuler does not read. Export it without Draco compression, or as STL, PLY or OBJ.',
  'parse.glb.placesTooMuch': 'This GLB places more geometry than ScanRuler can open.',
  'parse.glb.ring': 'This GLB\'s nodes hold each other in a ring.',
  'parse.glb.tooManyObjects': 'This GLB places more objects than ScanRuler can open.',
  'parse.glb.noTriangles': 'This GLB holds no triangles — point clouds are not supported.',

  'parse.step.notStep': 'This is not a STEP part 21 file (no ISO-10303-21 header).',
  'parse.step.noGeometry': 'The STEP file contains no solid or surface geometry this tool can use — it may be a wireframe or a point-only export.',

  'parse.3mf.archiveLimits': 'The 3MF exceeds the supported archive size limits.',
  'parse.3mf.unit': '3MF unit "{unit}" is not one of micron, millimeter, centimeter, inch, foot or meter.',
  'parse.3mf.noModel': 'This 3MF holds no model.',
  'parse.3mf.damaged': 'This 3MF could not be unzipped — the file is damaged or not a 3MF.',
  'parse.3mf.missingPath': 'This 3MF names {path}, which it does not hold.',
  'parse.3mf.ring': 'This 3MF\'s components name each other in a ring.',
  'parse.3mf.tooManyObjects': 'This 3MF places more objects than ScanRuler can open.',
  'parse.3mf.missingObject': 'This 3MF names object {id}, which it does not hold.',
  'parse.3mf.placesTooMuch': 'This 3MF places more geometry than ScanRuler can open.',
  'parse.3mf.noTriangles': 'This 3MF holds no triangles of a part — point clouds and support-only files are not supported.',

  // ---- What the mesh worker says ---------------------------------------------------------
  'worker.noModel': 'No model loaded.',
  'worker.noScan': 'No scan loaded.',
  'worker.importGone': 'The prepared import is no longer available.',
  'worker.needBoth': 'Load both a scan and a reference geometry first.',
  'worker.needReference': 'Load a reference geometry first.',
  'worker.normalsNotScans': 'The normals sent are not the scan’s.',
  'worker.sharpEdges': 'Finding sharp edges…',
  'worker.indexingReference': 'Indexing reference geometry…',
  'worker.cuttingReference': 'Cutting the reference to the density asked for…',
  'worker.movingReference': 'Moving the reference against the scan’s deformation…',
  'worker.symmetry.marked': 'Preparing the marked surface for the symmetry search…',
  'worker.symmetry.scan': 'Preparing the scan for the symmetry search…',
  'worker.symmetry.firstLook': 'Finding the symmetry plane — a first look, pass {pass}…',
  'worker.symmetry.trying': 'Finding the symmetry plane — trying plane {plane} of {planes}…',
  'worker.symmetry.refining': 'Finding the symmetry plane — refining, pass {pass}…',
  'worker.directions': 'Reading the part’s directions…',
  'worker.thickness.indexing': 'Indexing the scan for thickness…',
  'worker.thickness.measuring': 'Measuring wall thickness — {percent}%…',
  'worker.reference.preparing': 'Preparing the scan for the map on the reference…',
  /** {spacing} is in millimetres: the worker holds no display units. */
  'worker.reference.cutting': 'Cutting the reference into readings {spacing} mm apart…', // units-ok: built in the worker, which holds no display units
  'worker.reference.measuring': 'Measuring the reference against the scan — {percent}%…',
  'worker.volume.preparing': 'Preparing the scan for the volume error…',
  'worker.deviation.measuring': 'Measuring the scan against the reference — {percent}%…',
} as const
