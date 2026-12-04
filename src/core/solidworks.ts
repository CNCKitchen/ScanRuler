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

/** One step of the macro: a label for the report, and its statements. A
 *  step that fails — an error raised, or `ok` left False — is reported by
 *  its label and the macro goes on with the next. */
export interface MacroStep {
  label: string
  lines: string[]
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

  constructor(private title: string) {
    this.helper('StdPlane', STD_PLANE)
    this.helper('SelectStdPlane', SELECT_STD_PLANE)
    this.helper('Rename', RENAME)
  }

  /** Adds a step. */
  step(label: string, lines: string[]): this {
    this.steps.push({ label, lines })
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

  get stepCount(): number {
    return this.steps.length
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
        `    If ok Then built = built + 1 Else failed = failed & Chr(10) & "- " & ${str(s.label)}`,
        `    GoTo Done${i}`,
        `Fail${i}:`,
        `    failed = failed & Chr(10) & "- " & ${str(s.label)} & " (" & Err.Description & ")"`,
        `    Resume Done${i}`,
        `Done${i}:`,
        `    Part.ClearSelection2 True`,
      )
    })
    out.push(
      '',
      '    Part.ViewZoomtofit2',
      '    Part.EditRebuild3',
      `    If failed = "" Then`,
      `        MsgBox "ScanRuler: all " & built & " steps built."`,
      '    Else',
      `        MsgBox "ScanRuler: " & built & " of ${this.steps.length} steps built. Not built:" & failed`,
      '    End If',
      'End Sub',
    )
    for (const code of this.helpers.values()) out.push('', code)
    return out.join('\r\n') + '\r\n'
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
    If Not f Is Nothing Then f.Name = name
End Sub`
