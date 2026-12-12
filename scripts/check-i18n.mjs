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
import { readFileSync } from 'node:fs'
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

const asked = process.argv.slice(2).map((a) => relative(root, resolve(a)).split(sep).join('/'))
const hits = []
for (const rel of asked.length ? asked : TRANSLATED)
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
console.log(`Words hold: no English written into the ${asked.length || TRANSLATED.length} files read.`)
