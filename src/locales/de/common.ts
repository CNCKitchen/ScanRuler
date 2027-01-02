// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/common'
import type { Translation } from '../../i18n'

export default {
  // Schmales geschütztes Leerzeichen: 12 345 Punkte. Der Punkt bleibt das Dezimalzeichen.
  'number.group': '\u202f',
  'number.count': '{n}',

  'settings.language': 'Sprache',
  'settings.language.label': 'Anzeige in',
  'settings.language.note': 'Was die App auf dem Bildschirm sagt. Dateien, Projekte und Antworten an Agenten bleiben englisch.',
  'settings.language.partial': 'Noch ist nicht die ganze App übersetzt: Der Reverse engineer und die Berichte, die kopiert oder exportiert werden, erscheinen auf Englisch.',

  'common.cancel': 'Abbrechen',
  'common.create': 'Erstellen',
  'common.delete': 'Löschen',
  'common.edit': 'Bearbeiten',
  'common.restore': 'Wiederherstellen',
  'common.forget': 'Verwerfen',
  'common.close': 'Schließen',
  'common.apply': 'Anwenden',
  'common.reset': 'Zurücksetzen',
  'common.saveChanges': 'Änderungen speichern',
  'common.copied': 'Kopiert ✓',
  'common.open': 'Öffnen…',
  'common.replace': 'Ersetzen…',
  'common.hideAll': 'Alle ausblenden',
  'common.showAll': 'Alle einblenden',
  'common.undo': 'Rückgängig',
  'common.clear': 'Leeren',
  'common.moreAbout': 'Mehr zu {title}',
  'common.finishOpenFirst': 'Erst abschließen, was offen ist',
  'common.sentences': '{a} {b}',

  'kind.point': 'Punkt',
  'kind.line': 'Linie',
  'kind.plane': 'Ebene',
  'kind.sphere': 'Kugel',
  'kind.cylinder': 'Zylinder',
  'kind.cone': 'Kegel',
  'kind.circle': 'Kreis',
  'kind.torus': 'Torus',
  'kind.paraboloid': 'Paraboloid',
  'kind.point.noun': 'Punkt',
  'kind.line.noun': 'Linie',
  'kind.plane.noun': 'Ebene',
  'kind.sphere.noun': 'Kugel',
  'kind.cylinder.noun': 'Zylinder',
  'kind.cone.noun': 'Kegel',
  'kind.circle.noun': 'Kreis',
  'kind.torus.noun': 'Rundung',
  'kind.paraboloid.noun': 'Paraboloid',
  'kind.element.noun': 'Element',

  'plane.x': 'YZ-Ebene',
  'plane.y': 'XZ-Ebene',
  'plane.z': 'XY-Ebene',
} satisfies Translation<typeof en>
