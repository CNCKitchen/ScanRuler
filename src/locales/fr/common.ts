// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/common'
import type { Translation } from '../../i18n'

export default {
  // Espace fine insécable : 12 345 points. Le point reste le séparateur décimal.
  'number.group': '\u202f',
  'number.count': '{n}',

  'settings.language': 'Langue',
  'settings.language.label': 'Afficher en',
  'settings.language.note': 'Ce que l’application affiche à l’écran. Les fichiers, les projets et les réponses aux agents restent en anglais.',
  'settings.language.partial': 'L’application n’est pas encore entièrement traduite\u00a0: Reverse engineer et les rapports copiés ou exportés restent en anglais.',

  'common.cancel': 'Annuler',
  'common.create': 'Créer',
  'common.delete': 'Supprimer',
  'common.edit': 'Modifier',
  'common.restore': 'Restaurer',
  'common.forget': 'Oublier',
  'common.close': 'Fermer',
  'common.apply': 'Appliquer',
  'common.reset': 'Réinitialiser',
  'common.saveChanges': 'Enregistrer les modifications',
  'common.copied': 'Copié ✓',
  'common.open': 'Ouvrir…',
  'common.replace': 'Remplacer…',
  'common.hideAll': 'Tout masquer',
  'common.showAll': 'Tout afficher',
  'common.undo': 'Défaire',
  'common.clear': 'Effacer',
  'common.moreAbout': 'En savoir plus\u00a0: {title}',
  'common.finishOpenFirst': 'Terminez d’abord ce qui est en cours',
  'common.sentences': '{a} {b}',

  'kind.point': 'Point',
  'kind.line': 'Droite',
  'kind.plane': 'Plan',
  'kind.sphere': 'Sphère',
  'kind.cylinder': 'Cylindre',
  'kind.cone': 'Cône',
  'kind.circle': 'Cercle',
  'kind.torus': 'Tore',
  'kind.point.noun': 'point',
  'kind.line.noun': 'droite',
  'kind.plane.noun': 'plan',
  'kind.sphere.noun': 'sphère',
  'kind.cylinder.noun': 'cylindre',
  'kind.cone.noun': 'cône',
  'kind.circle.noun': 'cercle',
  'kind.torus.noun': 'arrondi',
  'kind.element.noun': 'élément',

  'plane.x': 'plan YZ',
  'plane.y': 'plan XZ',
  'plane.z': 'plan XY',
} satisfies Translation<typeof en>
