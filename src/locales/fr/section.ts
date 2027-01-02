// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/section'
import type { Translation } from '../../i18n'

export default {
  // Suivant quoi une section est prise, comme sa ligne, l’éditeur et un rapport le nomment.
  'section.ref.axis': 'l’axe {axis}',
  'section.ref.radial': '{axis}, radial à {angle}°',

  // Où se trouve une section, en quelques mots.
  'section.where.cut': 'suivant {ref}, {offset}',
  'section.where.cut.tilted': 'suivant {ref}, {offset}, inclinaison {tilt}°',
  'section.where.cut.orphan': '{offset} depuis un élément supprimé',
  'section.where.cut.orphan.tilted': '{offset} depuis un élément supprimé, inclinaison {tilt}°',
  'section.where.shadow': 'ombre sur {ref}',
  'section.where.shadow.tilted': 'ombre sur {ref}, inclinaison {tilt}°',
  'section.where.shadow.orphan': 'ombre sur un élément supprimé',
  'section.where.shadow.orphan.tilted': 'ombre sur un élément supprimé, inclinaison {tilt}°',

  // Les valeurs d’une ombre : ses contours fermés, leur aire et leur distance à la pièce.
  'section.shadow.loops': { one: '{n} contour fermé', other: '{n} contours fermés' },
  'section.shadow.area': '{n} {unit}',
  'section.shadow.band': '{min} à {max} {unit} à l’extérieur de la pièce',

  // L’éditeur d’une section.
  'section.new': 'Nouvelle section',
  'section.edit': 'Modifier {name}',
  'section.name': 'Section {no}',
  'section.info.title': 'Sections',
  'section.info.what': 'Une section est le scan coupé par un plan. Elle devient une <b>source dans l’espace de travail Mesure 2D</b>, où elle figure dans la liste à côté de la numérisation à plat\u00a0: les arêtes de la coupe sont sur la feuille en vraie grandeur, prêtes pour l’accrochage, l’ajustement et la mesure, exactement comme les contours d’une image numérisée.',
  'section.info.plane': 'Le plan est placé <b>perpendiculairement à la direction d’un élément</b> — la normale d’un plan, l’axe d’un cylindre, d’un cône ou d’une droite, la normale d’un cercle — ou à l’un des <b>axes de coordonnées</b> du scan\u00a0: tant que rien n’est choisi, les plans XY, YZ et XZ sont proposés au centre de la pièce, et un clic sur l’un d’eux le prend. Le décalage déplace le plan dans sa direction. Zéro coupe par le centre de l’élément lui-même — pour une face, c’est la face elle-même\u202f; décalez donc vers l’intérieur de la pièce pour couper ses parois — et pour un plan de coordonnées, le décalage est la coordonnée du plan sur cet axe.',
  'section.info.gizmo': 'Le manipulateur posé sur le plan le <b>fait glisser</b> avec la flèche et l’<b>incline</b> avec les deux anneaux, chacun autour de l’un des axes de la feuille passant par le point où se trouve le manipulateur. Un plan incliné est enregistré avec son inclinaison par rapport à ce suivant quoi il a été pris\u202f; <b>Redresser</b> la supprime. Un <b>clic sur le scan</b> fait glisser le plan, direction et inclinaison conservées, pour qu’il passe par le point cliqué.',
  'section.info.fixed': 'Le plan est fixé à la création de la section. Ajuster à nouveau ou supprimer l’élément suivant lequel elle a été coupée laisse la section où elle est\u202f; un alignement de la pièce la déplace avec elle.',
  'section.info.shadow': 'Une <b>ombre</b> est le scan entier projeté sur le plan le long de sa normale — le contour que dessine la pièce, son étendue maximale avec tous les creux remplis, alors qu’une coupe ne montre que ce qu’un plan traverse. C’est à partir d’elle que se dessinent un bac à parois droites, une découpe en mousse ou un logement pour la pièce\u00a0: sur la feuille 2D, puis en DXF. Le contour est lu sous forme de droites et d’arcs, comme on trace une esquisse, à la <b>tolérance</b> près, et se trouve toujours à l’extérieur de la pièce\u00a0: au moins du <b>jeu</b> et au plus du jeu plus deux fois la tolérance à l’extérieur de sa silhouette exacte. Un jeu positif laisse de l’espace\u202f; un jeu négatif donne un ajustement serré. Là où deux droites se rejoignent en tournant de moins que <b>Arrondir sous</b> (30° par défaut), le coin est arrondi par un arc tangent aux deux, ce qui rend lisse une courbe à facettes\u202f; un coin plus marqué reste vif, et 0 les conserve tous.',

  'section.kind': 'Type',
  'section.kind.cut': 'Coupe',
  'section.kind.shadow': 'Ombre',
  'section.kind.cut.title': 'Le scan là où le plan le traverse',
  'section.kind.shadow.title': 'Le scan entier projeté sur le plan le long de sa normale — son contour',

  'section.ref.cutAlong': 'Couper suivant',
  'section.ref.projectOnto': 'Projeter sur',
  'section.ref.select': 'Sélectionner…',
  'section.ref.deleted': '(élément supprimé)',
  'section.ref.throughAxis': 'Par un axe',
  'section.ref.planes': 'Plans de coordonnées',
  'section.ref.elements': 'Éléments',

  'section.angle': 'Angle (°)',
  'section.offset': 'Décalage ({unit})',
  'section.offset.title': 'La position du plan le long de sa normale, c’est-à-dire l’endroit où il coupe la pièce',
  'section.play': 'Jeu ({unit})',
  'section.play.title': 'De combien le contour se trouve à l’extérieur de la pièce\u00a0: positif pour un jeu, négatif pour un ajustement serré',
  'section.tolerance': 'Tolérance ({unit})',
  'section.tolerance.title': 'La fidélité avec laquelle les droites et les arcs suivent le contour\u202f; il est tracé sur des cellules de la moitié de cette valeur',
  'section.round': 'Arrondir sous (°)',
  'section.round.title': 'Les coins où le contour tourne de moins que cette valeur sont arrondis\u202f; les plus marqués restent vifs. 0 garde tous les coins vifs.',
  'section.extrude': 'Extruder sur l’épaisseur de la pièce',
  'section.extrude.title': 'Un bloc traversant la pièce le long de la normale du plan, dessiné ici et écrit comme solide dans le fichier STEP',
  'section.tilt': 'Inclinaison',
  'section.tilt.off': '{tilt}° par rapport à {ref}',
  'section.square': 'Redresser',
  'section.square.title': 'Remettre le plan d’équerre avec ce suivant quoi il a été pris',

  // La consigne sous les champs.
  'section.hint.chooseShadow': 'Choisissez le plan sur lequel projeter — cliquez dans la vue 3D sur un élément ou sur l’un des plans XY, YZ, XZ, ou choisissez-le ci-dessus. Le scan est vu le long de la normale du plan.',
  'section.hint.chooseCut': 'Choisissez suivant quoi couper — cliquez dans la vue 3D sur un élément ou sur l’un des plans XY, YZ, XZ, ou choisissez-le ci-dessus. Le plan est perpendiculaire à la direction d’un élément\u00a0: la normale d’un plan, l’axe d’un cylindre, d’un cône ou d’une droite, la normale d’un cercle.',
  'section.hint.orphan': 'L’élément suivant lequel cette section a été coupée n’existe plus\u202f; le plan reste où il était. Faites-le glisser ou inclinez-le avec le manipulateur, ou choisissez un autre élément pour le déplacer.',
  'section.hint.shadow': 'Le contour du scan vu le long de la normale du plan — son étendue maximale, tous les creux remplis — dessiné au milieu de la pièce. Inclinez le plan avec les anneaux pour regarder dans une autre direction.',
  'section.hint.cut': 'Faites glisser le plan dans sa direction — tirez la flèche, saisissez le décalage ou cliquez sur le scan à l’endroit de la coupe — et inclinez-le en tirant l’un des anneaux, puis créez la section.',

  // Ce que la coupe a donné.
  'section.status.empty': 'Aucun élément choisi',
  'section.status.projecting': 'Projection…',
  'section.status.cutting': 'Coupe…',
  'section.status.failed': 'Échec',
  'section.status.chains': { one: '{n} chaîne d’arêtes', other: '{n} chaînes d’arêtes' },
  'section.status.noShadow': 'Le scan ne projette aucune ombre sur ce plan',
  'section.status.missed': 'Le plan ne touche pas le scan',
  'section.shadow.widened': 'Une pièce de cette taille est tracée sur des cellules de {cell}, et non de {wanted}\u00a0: les détails plus étroits peuvent se refermer.',
  'section.extrude.height': 'Un bloc de {height} de haut, à travers la pièce, de son point le plus bas à son point le plus haut — exporté comme solide avec «\u00a0STEP en\u00a0» réglé sur «\u00a0Solides et faces\u00a0».',
  'section.create': 'Créer la section',

  // Les réglages de la vue en section dans la barre d’affichage.
  'sectionView.across': 'Suivant',
  'sectionView.across.title': 'Ce suivant quoi le plan est placé\u00a0: un plan de coordonnées au milieu de la pièce, ou un élément qui a une direction — la normale d’un plan, l’axe d’un cylindre, d’un cône ou d’une droite, la normale d’un cercle. La moitié tournée vers vous est retirée.',
  'sectionView.offset': 'Décalage',
  'sectionView.offset.title': 'La position du plan dans sa direction — tirez la flèche sur la pièce ou saisissez-la ici',
  'sectionView.square.title': 'Les anneaux ont incliné le plan par rapport à ce suivant quoi il a été placé — le remettre d’équerre',
  'sectionView.flip': 'Inverser',
  'sectionView.flip.title': 'Retirer plutôt l’autre moitié',
} satisfies Translation<typeof en>
