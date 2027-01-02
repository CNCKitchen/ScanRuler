// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/common'
import type { Translation } from '../../i18n'

export default {
  // Smalle vaste spatie: 12 345 punten. De punt blijft het decimaalteken.
  'number.group': '\u202f',
  'number.count': '{n}',

  'settings.language': 'Taal',
  'settings.language.label': 'Weergeven in',
  'settings.language.note': 'Wat de app op het scherm zegt. Bestanden, projecten en antwoorden aan agents blijven in het Engels.',
  'settings.language.partial': 'Nog niet de hele app is vertaald: Reverse engineer en de rapporten die je kopieert of exporteert, blijven in het Engels.',

  'common.cancel': 'Annuleren',
  'common.create': 'Maken',
  'common.delete': 'Verwijderen',
  'common.edit': 'Bewerken',
  'common.restore': 'Herstellen',
  'common.forget': 'Vergeten',
  'common.close': 'Sluiten',
  'common.apply': 'Toepassen',
  'common.reset': 'Resetten',
  'common.saveChanges': 'Wijzigingen opslaan',
  'common.copied': 'Gekopieerd ✓',
  'common.open': 'Openen…',
  'common.replace': 'Vervangen…',
  'common.hideAll': 'Alles verbergen',
  'common.showAll': 'Alles tonen',
  'common.undo': 'Ongedaan maken',
  'common.clear': 'Wissen',
  'common.moreAbout': 'Meer over {title}',
  'common.finishOpenFirst': 'Rond eerst af wat nog openstaat',
  'common.sentences': '{a} {b}',

  'kind.point': 'Punt',
  'kind.line': 'Lijn',
  'kind.plane': 'Vlak',
  'kind.sphere': 'Bol',
  'kind.cylinder': 'Cilinder',
  'kind.cone': 'Kegel',
  'kind.circle': 'Cirkel',
  'kind.torus': 'Torus',
  'kind.point.noun': 'punt',
  'kind.line.noun': 'lijn',
  'kind.plane.noun': 'vlak',
  'kind.sphere.noun': 'bol',
  'kind.cylinder.noun': 'cilinder',
  'kind.cone.noun': 'kegel',
  'kind.circle.noun': 'cirkel',
  'kind.torus.noun': 'afronding',
  'kind.element.noun': 'element',

  'plane.x': 'YZ-vlak',
  'plane.y': 'XZ-vlak',
  'plane.z': 'XY-vlak',
} satisfies Translation<typeof en>
