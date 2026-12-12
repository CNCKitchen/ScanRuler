// SPDX-License-Identifier: AGPL-3.0-only
// Words every part of the app shares: the keys on buttons, the names of the
// element kinds, the coordinate planes and the workspaces.

export default {
  /** Between the thousands of a count: 12,345 points. Decimals keep their point in every language. */
  'number.group': ',',
  /** A count by itself, written with the separator above. */
  'number.count': '{n}',

  // Settings → Language.
  'settings.language': 'Language',
  'settings.language.label': 'Shown in',
  'settings.language.note': 'What the app says on screen. Files, projects and agent answers stay in English.',
  /** Under the picker while the chosen language does not cover the whole app yet. */
  'settings.language.partial': 'Not all of the app is in this language yet — so far the 3D Measure workspace. The rest reads in English.',

  'common.cancel': 'Cancel',
  'common.create': 'Create',
  'common.delete': 'Delete',
  'common.edit': 'Edit',
  'common.restore': 'Restore',
  'common.forget': 'Forget',
  'common.close': 'Close',
  'common.apply': 'Apply',
  'common.reset': 'Reset',
  'common.saveChanges': 'Save changes',
  'common.copied': 'Copied ✓',
  'common.open': 'Open…',
  'common.replace': 'Replace…',
  'common.hideAll': 'Hide all',
  'common.showAll': 'Show all',
  'common.undo': 'Undo',
  'common.clear': 'Clear',
  'common.moreAbout': 'More about {title}',
  'common.finishOpenFirst': 'Finish what is open first',
  /** One whole sentence after another: a status line made of several. */
  'common.sentences': '{a} {b}',

  // The element kinds: on a key and in an element's name, and in the middle
  // of a sentence.
  'kind.point': 'Point',
  'kind.line': 'Line',
  'kind.plane': 'Plane',
  'kind.sphere': 'Sphere',
  'kind.cylinder': 'Cylinder',
  'kind.cone': 'Cone',
  'kind.circle': 'Circle',
  'kind.torus': 'Torus',
  'kind.point.noun': 'point',
  'kind.line.noun': 'line',
  'kind.plane.noun': 'plane',
  'kind.sphere.noun': 'sphere',
  'kind.cylinder.noun': 'cylinder',
  'kind.cone.noun': 'cone',
  'kind.circle.noun': 'circle',
  'kind.torus.noun': 'round',
  'kind.element.noun': 'element',

  'plane.x': 'YZ plane',
  'plane.y': 'XZ plane',
  'plane.z': 'XY plane',

  'workspace.elements': '3D Measure',
  'workspace.flat': '2D Measure',
  'workspace.deviation': 'Surface Deviation',
  'workspace.thickness': 'Wall Thickness',
} as const
