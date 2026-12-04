// SPDX-License-Identifier: AGPL-3.0-only
// What every export for SolidWorks shares: the turn from ScanRuler's frame
// (Z up, the front view looking from −Y) into SolidWorks' (Y up, the front
// view looking from +Z), and a writer for the macro that rebuilds datums and
// features in an empty part.
//
// The macro is SolidWorks Basic (.swb): plain text, run with Tools → Macro →
// Run, so no build step on the user's side and nothing binary to write (a
// .swp is an OLE container). SolidWorks Basic has none of the API's named
// constants, so every enum is written as its number with the name in a
// comment beside it.
//
// The SolidWorks API takes metres and radians; ScanRuler's geometry is in
// millimetres. The conversion happens in `m` below and nowhere else.

import type { Vec3 } from './types'

/** Whether a SolidWorks export turns the part Y up. On by default: a part
 *  that stands on its base in ScanRuler then stands on it in SolidWorks, and
 *  its front view is SolidWorks' front view. */
export const SOLIDWORKS_UP_Y_DEFAULT = true

/** A point or a direction from ScanRuler's frame into SolidWorks', turned
 *  −90° about X: Z up becomes Y up, and the part's front (−Y, where
 *  ScanRuler's front view looks from) becomes +Z, where SolidWorks' does.
 *  Lengths and handedness are kept, so a solid stays a solid. */
export function toSolidWorks(p: Vec3, upY: boolean): Vec3 {
  return upY ? [p[0], p[2], 0 - p[1] || 0] : [p[0], p[1], p[2]]
}

/** The same turn as a row-major 4×4 matrix, for writers that move a whole
 *  shape (the kernel's transform) rather than point by point. */
export function solidWorksMatrix(upY: boolean): number[] {
  return upY
    ? [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1]
    : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

/** A length in millimetres as a SolidWorks Basic literal in metres. */
export function m(mm: number): string {
  return lit(mm / 1000) // units-ok: the SolidWorks API takes metres
}

/** An angle in degrees as a SolidWorks Basic literal in radians. */
export function rad(deg: number): string {
  return lit((deg * Math.PI) / 180)
}

/** A plain number as a SolidWorks Basic literal: always a point for the
 *  decimal, whatever the locale, and no exponent the parser trips on. */
export function lit(v: number): string {
  if (!Number.isFinite(v) || Object.is(v, -0) || Math.abs(v) < 1e-15) return '0'
  const s = v.toFixed(12).replace(/0+$/, '').replace(/\.$/, '')
  return s === '-0' ? '0' : s
}

/** A point, in millimetres in ScanRuler's frame, as three metre literals
 *  in SolidWorks' frame: `x, y, z`. */
export function pt(p: Vec3, upY: boolean): string {
  const q = toSolidWorks(p, upY)
  return `${m(q[0])}, ${m(q[1])}, ${m(q[2])}`
}

/** A string as a SolidWorks Basic literal, quotes doubled and line breaks
 *  taken out. */
export function str(s: string): string {
  return `"${s.replace(/[\r\n]+/g, ' ').replace(/"/g, '""')}"`
}

/** A macro's text as the bytes of its file: Windows-1252, the code page
 *  SolidWorks' Basic editor reads a plain-text macro in, so a name with an
 *  umlaut, a Ø or a dash arrives as written rather than as UTF-8 read byte
 *  by byte. A character the code page lacks becomes `?`. */
export function macroBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length)
  let n = 0
  for (const ch of text) {
    const c = ch.codePointAt(0)!
    const k = CP1252_HIGH.indexOf(ch)
    out[n++] = c < 0x80 || (c >= 0xa0 && c <= 0xff) ? c : k >= 0 ? 0x80 + k : 0x3f
  }
  return out.subarray(0, n)
}

/** What Windows-1252 has at 0x80–0x9F, where Latin-1 has control codes;
 *  `\0` where it has nothing. */
const CP1252_HIGH = '€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ'

/** One step of the macro: a label for the report, and its statements. A
 *  step that fails — an error raised, or `ok` left False — is reported by
 *  its label and the macro goes on with the next. */
export interface MacroStep {
  label: string
  lines: string[]
  /** Setting up or tidying rather than making something: a failure is
   *  still reported, but the closing count is of the steps that make
   *  something, which is what the report beside the macro lists. */
  housekeeping?: boolean
}

/**
 * Builds a .swb macro. Steps run in order inside one `Sub main`, each under
 * its own error trap; the report at the end names what was built and what
 * was not. Helper functions (`helper`) are written once each, after main.
 *
 * Inside a step these are in scope: `swApp`, `Part` (the active part
 * document), `ok` (Boolean, set False to fail the step), `feat` (Object, the
 * last feature made), and the helpers below:
 * - `StdPlane(i)` — the i-th of the part's three default planes (0 front,
 *   1 top, 2 right), found by order rather than by name, which SolidWorks
 *   translates (*Ebene vorne*, *Plan de face*).
 * - `SelectStdPlane(i, append)` — selects it; True when it was found.
 * - `Rename(feat, name)` — names a feature, where it exists.
 */
export class SolidWorksMacro {
  private steps: MacroStep[] = []
  private helpers = new Map<string, string>()
  private notes: string[] = []
  private after: string[] = []

  constructor(private title: string) {
    this.helper('StdPlane', STD_PLANE)
    this.helper('SelectStdPlane', SELECT_STD_PLANE)
    this.helper('Rename', RENAME)
  }

  /** Adds a step. */
  step(label: string, lines: string[], housekeeping = false): this {
    this.steps.push(housekeeping ? { label, lines, housekeeping } : { label, lines })
    return this
  }

  /** Adds a helper function or sub, once by its name. */
  helper(name: string, code: string): this {
    if (!this.helpers.has(name)) this.helpers.set(name, code.trim())
    return this
  }

  /** A comment line at the top of the file, for what the reader should know
   *  before running it. */
  note(text: string): this {
    this.notes.push(text)
    return this
  }

  /** Statements run after every step, built or not: to put back what a step
   *  that failed half way left behind — an open sketch, say. They run outside
   *  the step's trap, so they must not fail: a helper that starts with
   *  `On Error Resume Next` is the way. Each is added once. */
  afterEach(lines: string[]): this {
    for (const l of lines) if (!this.after.includes(l)) this.after.push(l)
    return this
  }

  /** The steps that make something, housekeeping left out. */
  get stepCount(): number {
    return this.steps.filter((s) => !s.housekeeping).length
  }

  /** The macro text, CRLF-terminated as SolidWorks' editor writes it. */
  text(): string {
    const out: string[] = [
      `' ${this.title}`,
      `' Written by ScanRuler. Run it in SolidWorks with Tools > Macro > Run, with a new, empty part open`,
      `' (or none: the macro then starts one from the default part template).`,
      ...this.notes.map((n) => `' ${n.replace(/[\r\n]+/g, ' ')}`),
      '',
      'Dim swApp As Object',
      'Dim Part As Object',
      'Dim feat As Object',
      'Dim ok As Boolean',
      'Dim built As Long',
      'Dim failed As String',
      '',
      'Sub main()',
      '    Set swApp = Application.SldWorks',
      '    Set Part = swApp.ActiveDoc',
      '    If Part Is Nothing Then',
      '        Set Part = swApp.NewDocument(swApp.GetUserPreferenceStringValue(8), 0, 0, 0) \' 8 = swDefaultTemplatePart',
      '    ElseIf Part.GetType <> 1 Then \' 1 = swDocPART',
      '        MsgBox "Open a part, or close every document, before running this macro."',
      '        Exit Sub',
      '    End If',
      '    If Part Is Nothing Then',
      '        MsgBox "No part template is set in SolidWorks (Options > Default Templates)."',
      '        Exit Sub',
      '    End If',
      '    built = 0',
      '    failed = ""',
    ]
    this.steps.forEach((s, i) => {
      out.push('', `    ' ${s.label.replace(/[\r\n]+/g, ' ')}`, `    ok = True`, `    Set feat = Nothing`, `    On Error GoTo Fail${i}`)
      for (const l of s.lines) out.push(`    ${l}`)
      out.push(
        `    On Error GoTo 0`,
        s.housekeeping
          ? `    If Not ok Then failed = failed & Chr(10) & "- " & ${str(s.label)}`
          : `    If ok Then built = built + 1 Else failed = failed & Chr(10) & "- " & ${str(s.label)}`,
        `    GoTo Done${i}`,
        `Fail${i}:`,
        `    failed = failed & Chr(10) & "- " & ${str(s.label)} & " (" & Err.Description & ")"`,
        `    Resume Done${i}`,
        `Done${i}:`,
        // Resume leaves the step's trap set; an error after it would come
        // back to this step's handler, and the closing code round again.
        `    On Error GoTo 0`,
        `    Part.ClearSelection2 True`,
        ...this.after.map((l) => `    ${l}`),
      )
    })
    out.push(
      '',
      '    Part.ViewZoomtofit2',
      '    Part.EditRebuild3',
      `    If failed = "" Then`,
      `        MsgBox "ScanRuler: all " & built & " steps built."`,
      '    Else',
      `        MsgBox "ScanRuler: " & built & " of ${this.stepCount} steps built. Not built:" & failed`,
      '    End If',
      'End Sub',
    )
    for (const code of this.helpers.values()) out.push('', code)
    // Helpers are written as template literals with LF inside; SolidWorks'
    // editor writes CRLF throughout, so the whole file is made one kind.
    return out.join('\n').replace(/\r?\n/g, '\r\n') + '\r\n'
  }
}

const STD_PLANE = `
Function StdPlane(i As Integer) As Object
    Dim f As Object
    Dim n As Integer
    Set StdPlane = Nothing
    n = 0
    Set f = Part.FirstFeature
    Do While Not f Is Nothing
        If f.GetTypeName2 = "RefPlane" Then
            If n = i Then
                Set StdPlane = f
                Exit Function
            End If
            n = n + 1
        End If
        Set f = f.GetNextFeature
    Loop
End Function`

const SELECT_STD_PLANE = `
Function SelectStdPlane(i As Integer, append As Boolean) As Boolean
    Dim f As Object
    Set f = StdPlane(i)
    If f Is Nothing Then
        SelectStdPlane = False
    Else
        SelectStdPlane = f.Select2(append, 0)
    End If
End Function`

const RENAME = `
Sub Rename(f As Object, name As String)
    ' A name SolidWorks refuses leaves the feature under its own: the
    ' feature is made, and the step is not failed for its name.
    On Error Resume Next
    If Not f Is Nothing Then f.Name = name
End Sub`

/** A name as SolidWorks takes it for a feature: it refuses @ / \\ : and
 *  quotes, which become dashes. */
export function featureName(name: string): string {
  return name.replace(/[@/\\:"]/g, '-')
}

// Reference geometry. SolidWorks makes a reference plane or axis only from
// something selected, and a datum measured on a scan has nothing in the part
// to select: so each is built on a 3D sketch of its own — three points for a
// plane, a line for an axis — which is then hidden, the datum named after
// what it was measured as. A 3D sketch rather than a 2D one because its
// coordinates are the model's, with no sketch plane to map them onto.
//
// The sketch's points are found again through the sketch feature after it is
// closed (`GetSketchPoints2`, `GetSketchSegments`), not kept from when they
// were made: what is selected is then what the closed sketch holds, and no
// name is spelled out, which SolidWorks would have translated (*Punkt1*,
// *3DSkizze1*). Inference is off while the points go in (`AddToDB`), so a
// point lands where it is put and not on the origin or an edge nearby.

/** Registers `SelectSketchPoints(f)` alone on a macro: selects the points
 *  of a closed sketch feature `f`, marks 0, 1, 2… in order. */
export function useSketchPointSelection(macro: SolidWorksMacro): SolidWorksMacro {
  const helper = REFERENCE_HELPERS.find(([name]) => name === 'SelectSketchPoints')!
  return macro.helper(helper[0], helper[1])
}

/** Registers the 3D-sketch and reference-geometry helpers on a macro, and
 *  the clean-up that closes a sketch a failed step left open. Done for you
 *  by `refPlaneThrough`, `refAxisThrough` and `sketchPoint`. */
export function useReferenceHelpers(macro: SolidWorksMacro): SolidWorksMacro {
  for (const [name, code] of REFERENCE_HELPERS) macro.helper(name, code)
  return macro.afterEach(['CloseSketch'])
}

/** A step's statement for a reference plane named `name` through three
 *  points (millimetres, ScanRuler's frame), on a hidden 3D sketch named
 *  `name (points)`. The plane is coincident with all three, so its normal is
 *  (b − a) × (c − a) as far as SolidWorks keeps an order. */
export function refPlaneThrough(macro: SolidWorksMacro, name: string, a: Vec3, b: Vec3, c: Vec3, upY: boolean): string {
  useReferenceHelpers(macro)
  return `ok = RefPlane3(${str(featureName(name))}, ${pt(a, upY)}, ${pt(b, upY)}, ${pt(c, upY)})`
}

/** A step's statement for a reference axis named `name` from `a` to `b`
 *  (millimetres, ScanRuler's frame), on a hidden 3D sketch line named
 *  `name (line)`. */
export function refAxisThrough(macro: SolidWorksMacro, name: string, a: Vec3, b: Vec3, upY: boolean): string {
  useReferenceHelpers(macro)
  return `ok = RefAxis2(${str(featureName(name))}, ${pt(a, upY)}, ${pt(b, upY)})`
}

/** A step's statement for a point (millimetres, ScanRuler's frame) as a 3D
 *  sketch of its own, named `name` and left shown: a sketch point is what a
 *  later sketch, a mate or a measurement can pick, and a reference point
 *  would need something to be made from. */
export function sketchPoint(macro: SolidWorksMacro, name: string, p: Vec3, upY: boolean): string {
  useReferenceHelpers(macro)
  return `ok = Point3D(${str(featureName(name))}, ${pt(p, upY)})`
}

const REFERENCE_HELPERS: [string, string][] = [
  [
    'CloseSketch',
    `
Sub CloseSketch()
    On Error Resume Next
    Part.SketchManager.AddToDB = False
    If Part.SketchManager.ActiveSketch Is Nothing Then Exit Sub
    If Part.SketchManager.ActiveSketch.Is3D Then
        Part.SketchManager.Insert3DSketch True
    Else
        Part.SketchManager.InsertSketch True
    End If
End Sub`,
  ],
  [
    'Begin3DSketch',
    `
Sub Begin3DSketch()
    CloseSketch
    Part.ClearSelection2 True
    Part.SketchManager.Insert3DSketch True
    Part.SketchManager.AddToDB = True
End Sub`,
  ],
  [
    'End3DSketch',
    `
Function End3DSketch(label As String, made As Boolean) As Object
    Dim f As Object
    Set End3DSketch = Nothing
    Part.SketchManager.AddToDB = False
    Part.SketchManager.Insert3DSketch True
    ' A sketch nothing went into may not be kept, and the last feature would
    ' then be the one before it: only a sketch that holds what it should is
    ' taken, and named.
    If Not made Then Exit Function
    Set f = Part.FeatureByPositionReverse(0)
    Rename f, label
    Set End3DSketch = f
End Function`,
  ],
  [
    'HideSketch',
    `
Sub HideSketch(f As Object)
    Part.ClearSelection2 True
    If f.Select2(False, 0) Then Part.BlankSketch
    Part.ClearSelection2 True
End Sub`,
  ],
  [
    'SelectSketchPoints',
    `
Function SelectSketchPoints(f As Object) As Boolean
    Dim sk As Object
    Dim pts As Variant
    Dim p As Object
    Dim sd As Object
    Dim i As Integer
    SelectSketchPoints = False
    Set sk = f.GetSpecificFeature2
    pts = sk.GetSketchPoints2
    If IsEmpty(pts) Then Exit Function
    Set sd = Part.SelectionManager.CreateSelectData
    For i = 0 To UBound(pts)
        Set p = pts(i)
        sd.Mark = i
        If Not p.Select4(True, sd) Then Exit Function
    Next i
    SelectSketchPoints = True
End Function`,
  ],
  [
    'SelectSketchSegments',
    `
Function SelectSketchSegments(f As Object) As Boolean
    Dim sk As Object
    Dim segs As Variant
    Dim s As Object
    Dim sd As Object
    Dim i As Integer
    SelectSketchSegments = False
    Set sk = f.GetSpecificFeature2
    segs = sk.GetSketchSegments
    If IsEmpty(segs) Then Exit Function
    Set sd = Part.SelectionManager.CreateSelectData
    For i = 0 To UBound(segs)
        Set s = segs(i)
        sd.Mark = i
        If Not s.Select4(True, sd) Then Exit Function
    Next i
    SelectSketchSegments = True
End Function`,
  ],
  [
    'RefPlane3',
    `
Function RefPlane3(label As String, ByVal x1 As Double, ByVal y1 As Double, ByVal z1 As Double, ByVal x2 As Double, ByVal y2 As Double, ByVal z2 As Double, ByVal x3 As Double, ByVal y3 As Double, ByVal z3 As Double) As Boolean
    Dim sk As Object
    Dim made As Boolean
    RefPlane3 = False
    Begin3DSketch
    made = Not Part.SketchManager.CreatePoint(x1, y1, z1) Is Nothing
    made = made And Not Part.SketchManager.CreatePoint(x2, y2, z2) Is Nothing
    made = made And Not Part.SketchManager.CreatePoint(x3, y3, z3) Is Nothing
    Set sk = End3DSketch(label & " (points)", made)
    If sk Is Nothing Then Exit Function
    Part.ClearSelection2 True
    If Not SelectSketchPoints(sk) Then Exit Function
    ' 4 = swRefPlaneReferenceConstraint_Coincident, for each of the three points
    If Part.FeatureManager.InsertRefPlane(4, 0, 4, 0, 4, 0) Is Nothing Then Exit Function
    Set feat = Part.FeatureByPositionReverse(0)
    Rename feat, label
    HideSketch sk
    RefPlane3 = True
End Function`,
  ],
  [
    'RefAxis2',
    `
Function RefAxis2(label As String, ByVal x1 As Double, ByVal y1 As Double, ByVal z1 As Double, ByVal x2 As Double, ByVal y2 As Double, ByVal z2 As Double) As Boolean
    Dim sk As Object
    Dim made As Boolean
    RefAxis2 = False
    Begin3DSketch
    made = Not Part.SketchManager.CreateLine(x1, y1, z1, x2, y2, z2) Is Nothing
    Set sk = End3DSketch(label & " (line)", made)
    If sk Is Nothing Then Exit Function
    Part.ClearSelection2 True
    If Not SelectSketchSegments(sk) Then Exit Function
    If Not Part.InsertAxis2(True) Then Exit Function
    Set feat = Part.FeatureByPositionReverse(0)
    Rename feat, label
    HideSketch sk
    RefAxis2 = True
End Function`,
  ],
  [
    'Point3D',
    `
Function Point3D(label As String, ByVal x As Double, ByVal y As Double, ByVal z As Double) As Boolean
    Dim made As Boolean
    Begin3DSketch
    made = Not Part.SketchManager.CreatePoint(x, y, z) Is Nothing
    Set feat = End3DSketch(label, made)
    Point3D = Not feat Is Nothing
End Function`,
  ],
]
