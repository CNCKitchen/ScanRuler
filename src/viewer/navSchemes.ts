// SPDX-License-Identifier: AGPL-3.0-only
// Mouse control schemes emulating the navigation of popular CAD tools.
// A scheme maps pointer-button chords (a `buttons` bitmask + exact modifier
// state) to orbit / pan / drag-zoom; the viewer re-resolves the mapping at
// every button press/release, which is what makes chorded schemes (CATIA,
// FreeCAD: middle held, then a second button) fall out naturally.
//
// Shared with meshStep (github.com/CNCKitchen/meshStep) so that both tools
// navigate identically — one muscle memory across the whole toolchain.

import { msg, type Words } from '../i18n'

export type NavAction = 'orbit' | 'pan' | 'zoom'

/** Pointer `buttons` bitmask values (MouseEvent.buttons). */
export const LMB = 1
export const RMB = 2
export const MMB = 4

export interface NavBinding {
  /** Exact `buttons` bitmask this binding fires on (chords OR the bits, e.g. MMB | LMB). */
  buttons: number
  /** Modifier state is matched exactly; omitted = must not be pressed. */
  shift?: boolean
  ctrl?: boolean
  alt?: boolean
  action: NavAction
}

export interface ControlScheme {
  id: string
  label: string
  bindings: NavBinding[]
  /** Scroll up zooms OUT — the SolidWorks / Autodesk-desktop / NX default. */
  wheelZoomsOut?: boolean
  /** CATIA: while MMB is held, a quick CLICK of a second button (instead of
   *  holding it, which orbits) flips the rest of the middle-drag to zoom. */
  catiaZoomTick?: boolean
  /** Short "how to move" line shown under the dropdown in the settings dialog. */
  hint: Words
}

// Button/modifier assignments verified against each tool's official docs
// (Onshape/Dassault/Autodesk help pages, Prusa knowledge base, Tinkercad
// shortcut card, Blender manual, SketchUp quick-reference card, ...).
export const SCHEMES: ControlScheme[] = [
  {
    id: 'cnckitchen',
    label: 'CNC Kitchen', // i18n-ok: a product's name
    hint: msg('nav.scheme.cnckitchen.hint'),
    bindings: [
      { buttons: LMB, action: 'orbit' },
      { buttons: RMB, action: 'pan' },
    ],
  },
  {
    id: 'fusion',
    label: 'Autodesk Fusion', // i18n-ok: a product's name
    wheelZoomsOut: true,
    hint: msg('nav.scheme.fusion.hint'),
    bindings: [
      { buttons: MMB, shift: true, action: 'orbit' },
      { buttons: MMB, action: 'pan' },
      { buttons: MMB, shift: true, ctrl: true, action: 'zoom' },
    ],
  },
  {
    id: 'inventor',
    label: 'Autodesk Inventor', // i18n-ok: a product's name
    wheelZoomsOut: true,
    hint: msg('nav.scheme.inventor.hint'),
    bindings: [
      { buttons: MMB, shift: true, action: 'orbit' },
      { buttons: MMB, action: 'pan' },
    ],
  },
  {
    id: 'bambu',
    label: 'Bambu Studio / Orca / Prusa', // i18n-ok: a product's name
    hint: msg('nav.scheme.bambu.hint'),
    bindings: [
      { buttons: LMB, action: 'orbit' },
      { buttons: RMB, action: 'pan' },
      { buttons: MMB, action: 'pan' },
    ],
  },
  {
    id: 'blender',
    label: 'Blender',
    hint: msg('nav.scheme.blender.hint'),
    bindings: [
      { buttons: MMB, action: 'orbit' },
      { buttons: MMB, shift: true, action: 'pan' },
      { buttons: MMB, ctrl: true, action: 'zoom' },
    ],
  },
  {
    id: 'catia',
    label: 'CATIA',
    catiaZoomTick: true,
    hint: msg('nav.scheme.catia.hint'),
    bindings: [
      { buttons: MMB, action: 'pan' },
      { buttons: MMB | LMB, action: 'orbit' },
      { buttons: MMB | RMB, action: 'orbit' },
      { buttons: MMB, ctrl: true, action: 'zoom' },
    ],
  },
  {
    id: 'freecad',
    label: 'FreeCAD',
    hint: msg('nav.scheme.freecad.hint'),
    bindings: [
      { buttons: MMB, action: 'pan' },
      { buttons: MMB | LMB, action: 'orbit' },
      { buttons: MMB | RMB, action: 'orbit' },
    ],
  },
  {
    id: 'nx',
    label: 'Siemens NX', // i18n-ok: a product's name
    wheelZoomsOut: true,
    hint: msg('nav.scheme.nx.hint'),
    bindings: [
      { buttons: MMB, action: 'orbit' },
      { buttons: MMB, shift: true, action: 'pan' },
      { buttons: MMB | RMB, action: 'pan' },
      { buttons: MMB, ctrl: true, action: 'zoom' },
      { buttons: MMB | LMB, action: 'zoom' },
    ],
  },
  {
    id: 'onshape',
    label: 'Onshape',
    hint: msg('nav.scheme.onshape.hint'),
    bindings: [
      { buttons: RMB, action: 'orbit' },
      { buttons: MMB, action: 'pan' },
      { buttons: RMB, ctrl: true, action: 'pan' },
    ],
  },
  {
    id: 'rhino',
    label: 'Rhino',
    hint: msg('nav.scheme.rhino.hint'),
    bindings: [
      { buttons: RMB, action: 'orbit' },
      { buttons: RMB, shift: true, action: 'pan' },
      { buttons: RMB, ctrl: true, action: 'zoom' },
      { buttons: MMB, action: 'pan' },
    ],
  },
  {
    id: 'sketchup',
    label: 'SketchUp',
    hint: msg('nav.scheme.sketchup.hint'),
    bindings: [
      { buttons: MMB, action: 'orbit' },
      { buttons: MMB, shift: true, action: 'pan' },
    ],
  },
  {
    id: 'solidedge',
    label: 'Solid Edge', // i18n-ok: a product's name
    hint: msg('nav.scheme.solidedge.hint'),
    bindings: [
      { buttons: MMB, action: 'orbit' },
      { buttons: MMB, shift: true, action: 'pan' },
      { buttons: MMB, alt: true, action: 'zoom' },
    ],
  },
  {
    id: 'solidworks',
    label: 'SolidWorks',
    wheelZoomsOut: true,
    hint: msg('nav.scheme.solidworks.hint'),
    bindings: [
      { buttons: MMB, action: 'orbit' },
      { buttons: MMB, ctrl: true, action: 'pan' },
      { buttons: MMB, shift: true, action: 'zoom' },
    ],
  },
  {
    id: 'tinkercad',
    label: 'Tinkercad',
    hint: msg('nav.scheme.tinkercad.hint'),
    bindings: [
      { buttons: RMB, action: 'orbit' },
      { buttons: LMB, ctrl: true, action: 'orbit' },
      { buttons: MMB, action: 'pan' },
      { buttons: RMB, shift: true, action: 'pan' },
    ],
  },
]

/** The scheme with this id, or the default (CNC Kitchen) if it is unknown —
 *  a stale id in localStorage must not leave the viewport unnavigable. */
export function schemeById(id: string | null | undefined): ControlScheme {
  return SCHEMES.find((s) => s.id === id) ?? SCHEMES[0]
}
