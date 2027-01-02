// SPDX-License-Identifier: AGPL-3.0-only
// The words on screen come from src/locales through src/i18n — t() in a
// component, msg() anywhere else — so that they can be said in the language
// chosen in Settings. This keeps it so for the files that have been moved
// over: it fails on English written into one of them.
//
// The app is moved over a part at a time. TRANSLATED below lists what has
// been; a file not on it is not read. Moving a file over means adding it
// here, and the check then holds it there.
//
// A plugin is moved over whole: one that has its own words
// (plugins/<id>/locales/en/index.ts) has every source file of its own read —
// not its tests, benches, scripts or guides. A file of it that is English on
// purpose from top to bottom — an agent's commands — says so once, in a
// comment near its top: `i18n-ok-file: why`.
//
// Only text is read: JSX text, and string and template literals that read as
// prose (two words in a row, or a capitalised word on a JSX attribute).
// Comments, types, imports, keys of t()/msg(), ids and class names are not
// text anyone sees. What is English on purpose is left alone:
//   - a plain `throw new Error(…)`: a fault in the program, not words for the
//     person at the screen (those are a MessageError)
//   - console.*
//   - a line carrying `i18n-ok` in a comment, on it or on the line above,
//     with why: a file format's own words, something only an agent reads
//
//   node scripts/check-i18n.mjs [files…]
//
// With files, reads those instead of the list — for a file being moved over.
// Exits non-zero, listing each line, while any is left.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../', import.meta.url))

/** The files whose words are all in src/locales. */
const TRANSLATED = [
  // The Measure panel and its rows
  'src/ui/Panel.tsx',
  'src/ui/ElementRow.tsx',
  'src/ui/RowTools.tsx',
  'src/ui/ShowAllButton.tsx',
  'src/ui/OriginGroup.tsx',
  'src/ui/ModelSlot.tsx',
  'src/ui/CopyButton.tsx',
  'src/ui/ExportMeshButton.tsx',
  'src/ui/CombControls.tsx',
  'src/ui/InfoDot.tsx',
  // The element editor
  'src/ui/DraftEditor.tsx',
  'src/ui/MarkTools.tsx',
  'src/ui/SplitPicker.tsx',
  'src/ui/KnownDiameterField.tsx',
  'src/ui/AssumedField.tsx',
  'src/ui/ExtendFields.tsx',
  'src/ui/OrientFields.tsx',
  'src/ui/FitButton.tsx',
  'src/ui/RefSelect.tsx',
  'src/ui/RefPicker.tsx',
  // Dimensions and tolerances
  'src/ui/DimensionSection.tsx',
  'src/ui/DimensionRow.tsx',
  'src/ui/DroValue.tsx',
  'src/ui/ToleranceSection.tsx',
  'src/ui/LimitFields.tsx',
  // Alignment and scan scale
  'src/ui/AlignmentSection.tsx',
  'src/ui/ScaleBox.tsx',
  'src/ui/ScaleControls.tsx',
  // Sections
  'src/ui/SectionEditor.tsx',
  'src/ui/SectionViewKeys.tsx',
  // The start page
  'src/ui/StartPane.tsx',
  // Elements: making and naming them
  'src/core/elements/construct.ts',
  'src/core/elements/kinds.ts',
  'src/core/elements/assumed.ts',
  'src/core/elements/orient.ts',
  // Fitting
  'src/core/fit/errors.ts',
  'src/core/fit/selection.ts',
  'src/core/fit/held.ts',
  'src/core/fit/circle.ts',
  'src/core/fit/fitPlaneFromSeed.ts',
  'src/core/fit/fitSphereFromSeed.ts',
  'src/core/fit/fitConeFromSeed.ts',
  'src/core/fit/fitCylinderFromSeed.ts',
  'src/core/fit/fitTorusFromSeed.ts',
  'src/core/fit/fitParaboloidFromSeed.ts',
  // Dimensions and tolerances
  'src/core/dimensions.ts',
  'src/core/tolerances.ts',
  // Alignment and scan scale
  'src/core/alignment.ts',
  'src/core/autoAlign.ts',
  'src/core/scanScale.ts',
  // Sections
  'src/core/section/frame.ts',
  'src/core/section/shadow.ts',
  // Hints
  'src/core/hints.ts',
  // What the workspace says while it works
  'src/app/partAlignment.ts',
  'src/app/partScale.ts',
  'src/app/sectionCuts.ts',
  'src/app/stageHints.ts',
  'src/app/measureWorkspace.ts',
  'src/app/sampleScan.ts',
  'src/app/scanImport.ts',
  // The stores
  'src/state/originPick.ts',
  'src/state/alignModel.ts',
  'src/state/scaleModel.ts',
  'src/state/elementModel.ts',
  'src/state/sectionModel.ts',
  'src/state/store.ts',
  // The shell: the bars, the undo keys and what lies over the stage
  'src/App.tsx',
  'src/ui/TopBar.tsx',
  'src/ui/ViewBar.tsx',
  'src/ui/StatusStrip.tsx',
  'src/ui/UndoRedo.tsx',
  'src/ui/RecoveryBar.tsx',
  'src/ui/ConnectorBar.tsx',
  'src/ui/AgentDataWarning.tsx',
  'src/ui/BusyOverlay.tsx',
  'src/ui/FoldSection.tsx',
  'src/ui/PartKey.tsx',
  'src/ui/ProjectionButton.tsx',
  'src/ui/Viewer.tsx',
  'src/ui/HoverReadout.tsx',
  'src/ui/ContextMenu.tsx',
  'src/viewer/extendGrips.ts',
  'src/state/historyStore.ts',
  'src/state/taskActivity.ts',
  'src/state/shellStore.ts',
  // Settings, units, the imprint
  'src/ui/SettingsModal.tsx',
  'src/ui/UnitsModal.tsx',
  'src/ui/SupportCard.tsx',
  'src/ui/Imprint.tsx',
  'src/viewer/navSchemes.ts',
  'src/viewer/viewThemes.ts',
  'src/core/field/colormap.ts',
  'src/state/prefsStore.ts',
  // Opening, saving and exporting
  'src/app/useProject.ts',
  'src/app/project.ts',
  'src/app/useRecovery.ts',
  'src/app/recoveryStorage.ts',
  'src/app/exports.ts',
  'src/app/addressOpen.ts',
  'src/app/useOpenFromAddress.ts',
  'src/app/imports.ts',
  'src/core/sourceFile.ts',
  'src/core/formats.ts',
  'src/core/exportMesh.ts',
  'src/core/parsers/stl.ts',
  'src/core/parsers/ply.ts',
  'src/core/parsers/obj.ts',
  'src/core/parsers/glb.ts',
  'src/core/parsers/threemf.ts',
  'src/core/parsers/text.ts',
  'src/core/parsers/archiveLimits.ts',
  'src/core/parsers/threemfTextures.ts',
  'src/core/project/archive.ts',
  'src/core/project/manifest.ts',
  'src/core/project/projectWorker.ts',
  'src/core/project/projectClient.ts',
  // The mesh worker
  'src/core/meshWorker.ts',
  'src/core/symmetry.ts',
  'src/core/basePlanes.ts',
  'src/core/geometry/buildGraph.ts',
  'src/core/geometry/weld.ts',
  // 2D Measure
  'src/ui/FlatPanel.tsx',
  'src/ui/FlatDraftEditor.tsx',
  'src/ui/FlatDimensionSection.tsx',
  'src/ui/FlatViewer.tsx',
  'src/core/flat/calibration.ts',
  'src/core/flat/chains.ts',
  'src/core/flat/construct.ts',
  'src/core/flat/curvature.ts',
  'src/core/flat/datum.ts',
  'src/core/flat/dimStrokes.ts',
  'src/core/flat/dimensions.ts',
  'src/core/flat/drawing.ts',
  'src/core/flat/edgeClient.ts',
  'src/core/flat/edges.ts',
  'src/core/flat/elements.ts',
  'src/core/flat/fit.ts',
  'src/core/flat/grow.ts',
  'src/core/flat/image.ts',
  'src/core/flat/objects.ts',
  'src/core/flat/pdf.ts',
  'src/core/flat/profile.ts',
  'src/core/flat/refs.ts',
  'src/core/flat/simplify.ts',
  'src/core/flat/snap.ts',
  'src/core/flat/spline.ts',
  'src/core/flat/summary.ts',
  'src/core/flat/types.ts',
  'src/core/flat/vec2.ts',
  'src/state/flatModel.ts',
  'src/state/flatStore.ts',
  'src/app/flatSheet.ts',
  'src/app/useFlatSceneSync.ts',
  'src/app/curvatureCombs.ts',
  'src/viewer/FlatScene.ts',
  // Deviation, volume and wall thickness
  'src/ui/DeviationPanel.tsx',
  'src/ui/TargetSection.tsx',
  'src/ui/VolumeSection.tsx',
  'src/ui/ThicknessPanel.tsx',
  'src/ui/MapLegend.tsx',
  'src/ui/ProbeList.tsx',
  'src/ui/CompareView.tsx',
  'src/core/thickness/parallel.ts',
  'src/core/thickness/thickness.ts',
  'src/core/thickness/thicknessHelper.ts',
  'src/app/deviationWorkspace.ts',
  'src/app/thicknessWorkspace.ts',
  'src/state/deviationStore.ts',
  'src/state/thicknessStore.ts',
  'src/state/preDeformPreviewStore.ts',
  'src/app/useElementField.ts',
  'src/state/probes.ts',
  'src/viewer/volumeLayer.ts',
  'src/core/deviation/absoluteOrientation.ts',
  'src/core/deviation/align.ts',
  'src/core/deviation/deflection.ts',
  'src/core/deviation/deviation.ts',
  'src/core/deviation/deviationHelper.ts',
  'src/core/deviation/elementField.ts',
  'src/core/deviation/exportDeviation.ts',
  'src/core/deviation/gpuNearest.ts',
  'src/core/deviation/hotspots.ts',
  'src/core/deviation/icp.ts',
  'src/core/deviation/icpHelper.ts',
  'src/core/deviation/icpPool.ts',
  'src/core/deviation/onReference.ts',
  'src/core/deviation/parallel.ts',
  'src/core/deviation/patchKind.ts',
  'src/core/deviation/preDeform.ts',
  'src/core/deviation/prealign.ts',
  'src/core/deviation/rigid.ts',
  'src/core/deviation/steps.ts',
  'src/core/deviation/surface.ts',
  'src/core/deviation/volume.ts',
  'src/core/deviation/winding.ts',
]

/** Attributes whose value is an id, a style or a type, never words. */
const ID_ATTRIBUTES = new Set([
  'data-test', 'data-testid', 'testId', 'editTestId', 'className', 'id', 'htmlFor', 'key', 'name', 'type', 'role', 'lang',
  'd', 'viewBox', 'fill', 'stroke', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin', 'transform', 'points', 'style',
  'href', 'src', 'rel', 'target', 'accept', 'inputMode', 'autoComplete', 'pattern', 'kind', 'icon', 'tone', 'where',
])

/** Calls whose string arguments are keys or ids, not words. */
const KEY_CALLS = /^(t|msg|t\.rich|t\.words|usePulse|querySelector|querySelectorAll|closest|matches|getAttribute|setAttribute|addEventListener|removeEventListener|createElement|getContext)$/

const TEXT_KINDS = new Set([ts.SyntaxKind.StringLiteral, ts.SyntaxKind.NoSubstitutionTemplateLiteral, ts.SyntaxKind.TemplateExpression])

/** A literal's text; a template's with each `${…}` standing as a word, so
 *  `No ${slot} loaded` reads as the sentence it is. */
const textOf = (node) => {
  if (!ts.isTemplateExpression(node)) return node.text
  const written = node.head.text + node.templateSpans.map((span) => span.literal.text).join('')
  // Values set side by side (`${word} ${number}`) are no sentence of this file's.
  if (!/\p{L}/u.test(written)) return ''
  return node.head.text + node.templateSpans.map((span) => 'xx' + span.literal.text).join('')
}

/** Two words in a row: a sentence, or the start of one. */
const PROSE = /\p{L}{2,}[,;:]?\s+\p{L}{2,}/u
/** A word by itself on a button or a label: Cancel, Smoothing. */
const WORD = /^\s*\p{Lu}\p{Ll}{2,}[\s.…:!?]*$/u

function calleeOf(node) {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isCallExpression(n)) return n.expression.getText()
    if (ts.isNewExpression(n)) return `new ${n.expression.getText()}`
    if (ts.isStatement(n) || ts.isJsxAttribute(n) || ts.isArrowFunction(n) || ts.isFunctionLike(n)) return null
  }
  return null
}

/** Whether a literal is somewhere no words reach the screen from. */
function isSkipped(node) {
  const p = node.parent
  if (!p) return false
  if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isExternalModuleReference(p)) return true
  if (ts.isCallExpression(p) && p.expression.kind === ts.SyntaxKind.ImportKeyword) return true
  if ((ts.isPropertyAssignment(p) || ts.isPropertySignature(p)) && p.name === node) return true
  // Compared against, switched on or indexed with: an id.
  if (ts.isCaseClause(p) || ts.isElementAccessExpression(p)) return true
  if (ts.isBinaryExpression(p) && /^[!=]==?$/.test(p.operatorToken.getText())) return true
  for (let n = p; n; n = n.parent) {
    if (ts.isTypeNode(n) && !ts.isExpressionWithTypeArguments(n)) return true
    if (ts.isJsxAttribute(n)) return ID_ATTRIBUTES.has(n.name.getText())
    if (ts.isStatement(n) || ts.isSourceFile(n)) break
  }
  const callee = calleeOf(node)
  if (callee === null) return false
  if (/^new (\w+\.)?Error$/.test(callee) || /^console\./.test(callee)) return true
  return KEY_CALLS.test(callee.replace(/^.*\.(?=(querySelector|querySelectorAll|closest|matches|getAttribute|setAttribute|addEventListener|removeEventListener|createElement|getContext)$)/, ''))
}

function offending(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const lines = text.split(/\r?\n/)
  const marked = (line) => /i18n-ok/.test(lines[line] ?? '') || /i18n-ok/.test(lines[line - 1] ?? '')
  const found = new Map()
  const note = (node) => {
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line
    if (!marked(line)) found.set(line, lines[line].trim())
  }
  const visit = (node) => {
    if (node.kind === ts.SyntaxKind.JsxText) {
      if (/\p{L}{2,}/u.test(node.text)) note(node)
    } else if (TEXT_KINDS.has(node.kind) && !isSkipped(node)) {
      let inAttribute = false
      for (let n = node.parent; n && !ts.isStatement(n); n = n.parent) if (ts.isJsxAttribute(n)) inAttribute = true
      const text = textOf(node)
      if (PROSE.test(text) || (inAttribute && WORD.test(text))) note(node)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return [...found].map(([line, code]) => ({ line: line + 1, code }))
}

/** Every source file of the plugins that have words of their own. */
function pluginFiles() {
  const dir = resolve(root, 'plugins')
  if (!existsSync(dir)) return []
  const files = []
  const walk = (folder, rel) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const at = `${rel}/${entry.name}`
      if (entry.isDirectory()) {
        if (!/^(locales|tests|bench|scripts|guides|docs|node_modules)$/.test(entry.name)) walk(resolve(folder, entry.name), at)
      } else if (/\.tsx?$/.test(entry.name) && !/\.(test|d)\.tsx?$/.test(entry.name)) {
        const head = readFileSync(resolve(folder, entry.name), 'utf8').slice(0, 4000)
        if (!/i18n-ok-file/.test(head)) files.push(at)
      }
    }
  }
  for (const plugin of readdirSync(dir, { withFileTypes: true }))
    if (plugin.isDirectory() && existsSync(resolve(dir, plugin.name, 'locales/en/index.ts'))) walk(resolve(dir, plugin.name), `plugins/${plugin.name}`)
  return files.sort()
}

const asked = process.argv.slice(2).map((a) => relative(root, resolve(a)).split(sep).join('/'))
const hits = []
const read = asked.length ? asked : [...TRANSLATED, ...pluginFiles()]
for (const rel of read)
  for (const hit of offending(rel, readFileSync(resolve(root, rel), 'utf8'))) hits.push({ rel, ...hit })

if (hits.length > 0) {
  console.error(`English written into a file whose words are in src/locales (${hits.length}):\n`)
  for (const h of hits) console.error(`  ${h.rel}:${h.line}  ${h.code}`)
  console.error(
    '\nWords on screen are an entry in src/locales/en (and every other language), said with t() in a component' +
      '\nor made with msg() anywhere else — see src/i18n/index.ts and docs/translating.md.' +
      '\nA line that is English on purpose carries an `i18n-ok` comment saying why.',
  )
  process.exit(1)
}
console.log(`Words hold: no English written into the ${read.length} files read.`)
