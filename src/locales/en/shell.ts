// SPDX-License-Identifier: AGPL-3.0-only
// The shell every workspace stands in: the top bar, the view bar, the status strip and what is drawn over the stage.

export default {
  // ---- The top bar ----------------------------------------------------------
  /** Under the name, in capitals. */
  'shell.brand.caption': 'CNC Kitchen · 3D scan analysis',
  'shell.source.title': 'Source code (AGPL-3.0-only) on GitHub',
  /** With plugins in use, which are not published there. */
  'shell.source.title.core': 'Source code of the open-source core (AGPL-3.0-only) on GitHub',

  // The workspace tabs: the name on the tab (shown in capitals), and what the
  // workspace is for under it in the tooltip.
  'shell.tab.elements': '3D Measure',
  'shell.tab.elements.title': 'Fit spheres, cylinders and planes, and measure between them',
  'shell.tab.deviation': 'Surface Deviation',
  'shell.tab.deviation.title': 'Best-fit the scan to a nominal part and map the difference',
  'shell.tab.thickness': 'Wall Thickness',
  'shell.tab.thickness.title': 'Map the wall thickness of the part itself — no reference needed',
  'shell.tab.flat': '2D Measure',
  'shell.tab.flat.title': 'Measure a flatbed scan the way a measuring microscope would',

  // The project's name, typed in place.
  'shell.project.name': 'Project name',
  'shell.project.placeholder': 'Untitled project',
  'shell.project.title': "The project's name — what Save Project saves it under and every export is named on.",
  'shell.project.title.unnamed': "The project's name — what Save Project saves it under and every export is named on. Unnamed, they go by the scan or the image it holds.",
  'shell.project.title.fallback': "The project's name — what Save Project saves it under and every export is named on. Unnamed, they go by “{name}”.",

  // The part's chip: its counts under its name.
  'shell.part.counts': '{triangles} triangles · {vertices} vertices',

  // A file dropped on Load Project that is none the app reads.
  'shell.load.textureAlone': '{file} is part of a textured scan — open it together with its OBJ (select the OBJ, the .mtl and the image at once).',
  'shell.load.unsupported': 'Unsupported file type — use a .{extension} project, STL, PLY, OBJ, 3MF, GLB, STEP, PNG, JPEG or PDF.',
  // A project or an image given to a build that is one workspace (app/focus.ts).
  'shell.load.modelsOnly': 'This tool opens a 3D model: STL, PLY, OBJ, 3MF, GLB or STEP.',

  // The agent chip, while the agent connection is on.
  'shell.agent.chip': { $by: 'status', connected: 'Agent: connected', refused: 'Agent: turned away', other: 'Agent: listening' },
  'shell.agent.status': { $by: 'status', off: 'Off', waiting: 'Listening for the agent', connected: 'Connected to the agent', refused: 'Turned away by the agent', other: 'Off' },
  'shell.agent.title': '{status}. Settings → Agents.',
  'shell.agent.title.detail': '{status} — {detail}. Settings → Agents.',

  // Whether the project holds changes not saved, and what the checkpoints are.
  'shell.save.dirty': 'Unsaved changes',
  'shell.save.clean': 'No unsaved changes',
  'shell.save.localOnly': 'Checkpoints are stored only in this browser.',
  'shell.save.note': 'Checkpoints and project files include completed work; finish active drawings before leaving. Save Project downloads a portable copy.',

  // The project keys. <p>…</p> is the part of the label that folds away
  // when the bar runs out of room.
  'shell.project.new': 'New<p> Project</p>',
  'shell.project.new.title': "Start a new project: the scan, the reference and the image closed, every measurement and every workspace's work let go, the name taken off — after asking, when there are changes not saved",
  'shell.project.save': 'Save<p> Project</p>',
  'shell.project.save.title': 'Save the scan, the reference, the image and every measurement as one .{extension} file',
  'shell.project.load': 'Load<p> Project</p>',
  'shell.project.load.title': 'Open a .{extension} project — or a plain scan or image to start fresh',
  'shell.settings': 'Settings',
  'shell.settings.title': 'Interface theme, colour mode, mouse controls, line widths and guided hints',

  // ---- The strip under the top bar: a checkpoint another page left ------------
  'shell.recovery.label': 'Local project recovery',
  'shell.recovery.available': 'A local checkpoint is available.',
  'shell.recovery.checkpoint': 'Checkpoint',
  'shell.recovery.discard': 'Discard checkpoint',

  // ---- The strip under the top bar: the AI app's connector is too old ---------
  'shell.connector.label': 'ScanRuler connector out of date',
  'shell.connector.old': '<b>Your ScanRuler connector is out of date.</b> Your AI app started scanruler-mcp {version}; this ScanRuler needs {wants} or newer, so some of what the agent asks may not work.',
  'shell.connector.old.unknown': '<b>Your ScanRuler connector is out of date.</b> Your AI app started scanruler-mcp older than {wants}; this ScanRuler needs {wants} or newer, so some of what the agent asks may not work.',
  'shell.connector.ask': '<b>Easiest: ask your AI agent.</b> Paste this into its chat:',
  'shell.connector.byHand': "<b>Or by hand:</b> change the app's ScanRuler setting to the one below, then <b>quit the app completely</b> (not just its window) <b>and open it again</b>. With more than one AI app open, the old connector may be another app's — one left open in the background holds the connection for all of them: quit it.",
  /** Before each app's copy-ready line: “Claude Code — run in a terminal:”. */
  'shell.connector.step': '<b>{app}</b> — {how}:',
  'shell.connector.how.terminal': 'run in a terminal',
  'shell.connector.how.config': 'in Settings → Developer → Edit Config, change "scanruler-mcp" in the scanruler entry to "scanruler-mcp@latest", so the line reads',
  'shell.connector.hide': 'Hide',
  'shell.copy': 'Copy',

  // ---- The warning before the agent connection first comes on ------------------
  'shell.agentData.title': 'Your data will no longer stay on this computer',
  'shell.agentData.what': 'Without an agent, everything stays in this browser. With one connected, what the agent reads — measurements, reports, pictures of the part, file names, notes, and any file it opens itself — is processed by the agent and the AI model behind it. <b>Unless that model runs on this computer, all of this goes to the model’s provider</b>, under that provider’s terms.',
  'shell.agentData.own': 'ScanRuler itself sends nothing anywhere: the connection only reaches the agent’s helper on this computer. Don’t connect an agent while you work on parts you may not share with its provider.',
  'shell.agentData.once': 'Asked once in this browser. Settings → Agents switches the connection off at any time.',
  'shell.agentData.connect': 'Connect the agent',

  // ---- The view bar: what is on the stage, and how it is drawn ----------------
  'shell.view.scan': 'Scan',
  'shell.view.scan.title': 'Show the scan, or put it away. How it is drawn is in the menu over the key',
  'shell.view.scan.none': 'Load a scan first',
  'shell.view.transparent': 'Transparent',
  'shell.view.scan.transparent.title': 'Draw the scan transparent — what lies inside it, the fitted elements and the pinned readings show instead of hiding behind the surface in front of them',
  'shell.view.mesh': 'Mesh',
  'shell.view.scan.mesh.title': 'Draw the triangle edges on the scan, to see how fine it is and where it is patchy. The edges are lines for as long as there is room between them: from a distance, where the triangles are smaller than a pixel, they run together into a shade over the part rather than turning it black',
  'shell.view.backfaces': 'Backfaces',
  'shell.view.scan.backfaces.title': 'Colour the far side of every triangle — holes in the scan and inverted normals stop looking like solid part',
  'shell.view.colours': 'Colours',
  'shell.view.scan.colours.title': "Show the scan in the colours it was captured in — its texture — or plain, in the stage's scan colour. Maps and tints are drawn over either",
  'shell.view.reference': 'Reference',
  'shell.view.reference.title': 'Show the reference, or put it away — inside the scan it is a ghost, solid with the scan put away, which is how it is checked to be the right part',
  'shell.view.reference.none': 'Load the reference first',
  'shell.view.reference.split': 'In the split view the reference has a viewport of its own',
  'shell.view.reference.ghost': 'While the scan is shown, the reference inside it is a ghost — put the scan away or split the view to set this',
  'shell.view.reference.transparent.title': 'Draw the reference transparent while it is solid',
  'shell.view.reference.mesh.title': 'Draw the triangle edges on the reference — how finely the model was exported',
  'shell.view.reference.backfaces.title': 'Colour the far side of every triangle of the reference while it is solid — holes and inverted normals in the model stop looking like solid part',
  'shell.view.elements': 'Elements',
  'shell.view.elements.title': "Show the elements, the dimensions and the sections on the part, or put them all away — each one's own eye in the list stays as it is",
  'shell.view.elements.none': 'Nothing measured yet — fit an element or cut a section and it shows here',
  'shell.view.labels': 'Labels',
  'shell.view.labels.title': 'Show the name tags and readouts on the part. The fitted elements, the sections and the dimension lines stay either way',
  'shell.view.surfaces': 'Surfaces',
  'shell.view.surfaces.title': "Colour the scan where each element was fitted, in the element's colour — to see which surface it was measured on. Off, the element alone is drawn over the bare scan",
  'shell.view.split': 'Split view',
  'shell.view.split.title': 'Show the scan and the reference in two viewports that turn, pan and zoom together',
  'shell.view.split.none': 'Load both the scan and the reference to compare them side by side',
  'shell.view.plot': 'Colour plot',
  'shell.view.plot.title': 'Paint the measured deviation onto the scan. Off leaves the bare surface — nothing measured is lost, and the figures, the readings and the pins all still report it.',
  'shell.view.plot.none': 'Nothing measured yet — the colour plot appears with the map',
  'shell.view.onReference': 'On reference',
  'shell.view.onReference.running': 'On reference…',
  'shell.view.onReference.title': 'Paint the map on the reference instead of the scan: the reference coloured by its distance to the scan. It shows reference material the scan does not have, and grey where no scan stands behind the reference.',
  'shell.view.onReference.none': 'Nothing measured yet — the map on the reference comes with the map',
  'shell.view.section': 'Section',
  'shell.view.section.title': 'Cut the parts open at a plane to look inside — the scan, the reference and everything measured on them. Closed parts are closed where they are cut; an open scan stays a shell. Slide the plane with the arrow, tilt it with the rings',

  // A part's key on the view bar, whatever the part. {part} is the key's label.
  'shell.partKey.changed': 'set otherwise in its menu',
  'shell.partKey.menu': '{part}: how it is drawn',

  // The projection key in the corner of the viewport.
  'shell.projection.perspective': 'Perspective view',
  'shell.projection.orthographic': 'Orthographic view',
  'shell.projection.perspective.title': 'Perspective view — click to draw the view in parallel (orthographic), as measuring wants it',
  'shell.projection.orthographic.title': 'Parallel (orthographic) view — click to draw the view in perspective',

  // A panel section folded away behind its heading. {title} is the heading.
  'shell.fold.open': 'Open {title}',
  'shell.fold.close': 'Fold {title} away',

  // ---- The viewport -------------------------------------------------------------
  // Right-click on the corner gizmo.
  'shell.gizmo.menu': 'XYZ datum',
  'shell.gizmo.axes': 'Axes at zero',
  'shell.gizmo.planes': 'XYZ planes at zero',
  // The browser refused WebGL.
  'shell.webgl.title': 'The 3D view could not be started.',
  'shell.webgl.why': 'This tool draws everything with WebGL, and your browser refused to create a WebGL context. Usually that means hardware acceleration is switched off or the graphics driver is blocklisted.',
  'shell.webgl.try': 'In Firefox, check <i>Settings → General → Performance → Use hardware acceleration when available</i> (and that <code>webgl.disabled</code> is <code>false</code> in <code>about:config</code>), then reload. Failing that, try another browser — nothing is uploaded either way, all processing stays on your machine.',
  // The number field on a grip dragged in the viewport.
  'shell.grip.field': 'The number this grip drags — type a value and press Enter; Escape closes the field',

  // ---- In the middle of the viewport while the tool works (in capitals) ----------
  'shell.busy.loading': 'LOADING…',
  'shell.busy.fitting': 'FITTING…',
  'shell.busy.aligning': 'ALIGNING…',
  'shell.busy.volume': 'FINDING VOLUME ERRORS…',
  'shell.busy.measuring': 'MEASURING…',
  'shell.busy.reading': 'READING…',
  'shell.busy.searching': 'SEARCHING…',

  // ---- The status strip -----------------------------------------------------------
  // The lamp's word, in capitals.
  'shell.strip.ready': 'READY',
  'shell.strip.error': 'ERROR',
  'shell.strip.working': 'WORKING',
  'shell.strip.working.percent': 'WORKING {percent}%',
  // What has been measured, in capitals: elements fitted, and dimensions.
  'shell.strip.tally': 'ELEMENTS <b>{done}</b> · DIM <b>{dims}</b>',
  'shell.strip.tally.partial': 'ELEMENTS <b>{done}</b> of {total} · DIM <b>{dims}</b>',
  // What the tool is doing right now.
  'shell.strip.loadingReference': 'Loading reference',
  'shell.strip.loadingImage': 'Loading image',
  'shell.strip.fitting': 'Fitting elements',
  'shell.strip.aligning': 'Aligning scan',
  'shell.strip.mapping': 'Measuring deviation',
  'shell.strip.volume': 'Finding volume errors',
  'shell.strip.thickness': 'Measuring wall thickness',
  'shell.strip.edges': 'Detecting image edges',
  'shell.strip.imprint': 'IMPRINT',
  /** German in every language: these are the legal names of the two pages. */
  'shell.strip.imprint.title': 'Impressum & Datenschutzerklärung',
  // <l>…</l> is the part that goes when the strip runs out of room.
  'shell.strip.local': 'LOCAL ONLY<l> · FILES NEVER LEAVE YOUR BROWSER</l>',
  'shell.strip.agent': 'AGENT CONNECTED<l> · WHAT IT READS GOES TO ITS AI MODEL</l>',
} as const
