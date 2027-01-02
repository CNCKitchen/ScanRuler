// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/align'
import type { Translation } from '../../i18n'

export default {
  // L’en-tête du groupe et les boutons qui ouvrent ses éditeurs.
  'align.title': 'Alignement',
  'align.info.what': 'L’emplacement de X, Y, Z et du point zéro sur la pièce. Tant qu’il n’est pas défini, le scan reste dans la position où le scanner l’a laissé\u00a0: les hauteurs, les décalages et tout ce qui se mesure par rapport à un axe ne veulent alors rien dire.',
  'align.info.auto': '<b>Alignement auto</b> lit la position sur le scan lui-même\u00a0: les directions auxquelles la plupart de ses faces sont perpendiculaires, l’axe que suivent ses parois rondes et le côté sur lequel il reposait — un scan ouvert l’est là où il était posé, et un bord plan où il s’arrête compte comme la face manquante. Il ouvre les trois mêmes étapes déjà remplies, avec un aperçu sur la pièce — changez le côté qui est en bas ou le sens de X, ou remplacez une étape, avant que quoi que ce soit ne soit appliqué. Une pièce sans faces planes ni parois rondes reçoit ses axes principaux, ce qui n’est qu’une supposition.',
  'align.info.steps': '<b>Aligner la pièce</b> la met en place en trois étapes au plus — poser une face sur un plan de coordonnées, orienter une arête ou un alésage suivant un axe, placer le point zéro sur un coin. Chaque étape accepte un élément mesuré — le choix précis, car il fait la moyenne de milliers de points du scan — ou des points cliqués directement sur le scan, et la vue 3D montre un aperçu de chaque choix par rapport aux plans de coordonnées avant que quoi que ce soit ne soit appliqué.',
  'align.info.symmetry': '<b>Utiliser la symétrie</b>, dans l’éditeur «\u00a0Aligner la pièce\u00a0», cale la position sur le plan de symétrie de la pièce elle-même\u00a0: le plan est recherché sur le scan — ou repris d’un plan de symétrie déjà mesuré —, l’axe le plus proche de sa normale est tourné sur celle-ci et le point zéro est placé dans le plan. Celui-ci devient alors un plan de coordonnées de la pièce, ce dont ont besoin une esquisse au milieu et une symétrie. Si aucune position n’est encore définie, l’opération part de celle d’«\u00a0Alignement auto\u00a0».',
  'align.info.manual': '<b>Déplacer / tourner par valeurs</b> applique plutôt une transformation que vous connaissez déjà. Dans les deux cas, le résultat est intégré à la pièce, et <b>Réinitialiser l’alignement</b> la remet à sa place.',
  'align.info.scale': '<b>Mettre la pièce à l’échelle</b> donne au scan sa taille réelle — pour un scan photogrammétrique, qui n’en a pas — à partir d’une longueur mesurée sur lui et de la même longueur relevée sur la pièce réelle.',
  'align.auto': 'Alignement auto',
  'align.start': 'Aligner la pièce',
  'align.reset': 'Réinitialiser l’alignement',

  // Déplacer / tourner par valeurs.
  'align.manual.start': 'Déplacer / tourner par valeurs',
  'align.manual.title': 'Déplacer / tourner la pièce',
  'align.manual.info.what': 'De combien déplacer la pièce ({unit}) et de combien la tourner (°) suivant les axes globaux.',
  'align.manual.info.order': 'Elle tourne d’abord autour du point zéro — autour de X, puis de Y, puis de Z — et se déplace ensuite\u202f; une rotation et un décalage saisis ensemble donnent ainsi toujours le même résultat.',
  'align.manual.mx': 'Déplacer en X ({unit})',
  'align.manual.my': 'Déplacer en Y ({unit})',
  'align.manual.mz': 'Déplacer en Z ({unit})',
  'align.manual.rx': 'Tourner autour de X ({unit})',
  'align.manual.ry': 'Tourner autour de Y ({unit})',
  'align.manual.rz': 'Tourner autour de Z ({unit})',
  'align.manual.apply': 'Déplacer la pièce',

  // L’éditeur « Aligner la pièce » : trois étapes, chacune avec un élément ou des points choisis sur le scan.
  'align.box.info.steps': 'Trois étapes, dont seule la première est obligatoire. Les plans de coordonnées de la vue 3D montrent où la pièce va se placer\u202f; elle se déplace en direct à chaque choix, et rien n’est appliqué tant que vous n’appuyez pas sur <b>Confirmer l’alignement</b>.',
  'align.box.info.plane': '<b>1 · Poser sur un plan</b> — utilisez un plan ou un cylindre mesuré, ou choisissez 3 points sur une même face de la pièce. Indiquez ensuite de quel côté de la pièce il s’agit\u00a0: le dessous se pose sur le plan du sol, l’avant sur le plan avant, et ainsi de suite.',
  'align.box.info.axis': '<b>2 · Aligner sur un axe</b> — utilisez un plan ou un cylindre mesuré (sa normale ou son axe donne la direction), ou choisissez 2 points le long d’une arête, et indiquez dans quel sens cette direction doit aller, afin que la pièce ne puisse pas tourner sur le plan. Un élément fait la moyenne de milliers de points du scan, là où un point choisi n’est qu’un endroit bruité\u00a0: ajustez donc d’abord la face ou l’alésage si la direction doit être fiable. Avec des points choisis, l’arête va du 1er au 2e.',
  'align.box.info.zero': '<b>3 · Amener au point zéro</b> — choisissez le coin ou l’élément qui devient X0 Y0 Z0. Un point zéro seul fonctionne aussi, si vous voulez uniquement déplacer l’origine.',
  'align.box.info.zeroes': 'Ce qu’une étape fixe est aussi mis à zéro — une face posée sur le sol se trouve à la hauteur 0 — et le premier alignement centre la pièce dans les directions encore libres.',
  'align.step.plane': 'Poser sur un plan',
  'align.step.axis': 'Aligner sur un axe',
  'align.step.zero': 'Amener au point zéro',
  'align.step.optional': 'facultatif',
  'align.slot.face': 'Face',
  'align.slot.direction': 'Direction',
  'align.slot.zero': 'Point zéro',
  /** Le libellé avant la liste des côtés ci-dessous. */
  'align.slot.face.is': 'Côté de la pièce',
  /** Le libellé avant la liste des sens ci-dessous. */
  'align.slot.direction.runs': 'Sens',
  'align.select': 'Sélectionner…',
  'align.select.picked': { one: '{n} point choisi ✓', other: '{n} points choisis ✓' },
  'align.select.picking': 'Choix en cours — {have} / {need} sur le scan…',
  'align.select.pick': { one: '+ Choisir {n} point sur le scan…', other: '+ Choisir {n} points sur le scan…' },

  // De quel côté de la pièce se trouve la face de l’étape 1.
  'align.face.z-': 'Dessous — vers le bas (−Z)',
  'align.face.z+': 'Dessus — vers le haut (+Z)',
  'align.face.y-': 'Avant — vers vous (−Y)',
  'align.face.y+': 'Arrière — à l’opposé de vous (+Y)',
  'align.face.x+': 'Droite — vers la droite (+X)',
  'align.face.x-': 'Gauche — vers la gauche (−X)',

  // Dans quel sens va la direction de l’étape 2.
  'align.edge.x+': '+X — vers la droite',
  'align.edge.x-': '−X — vers la gauche',
  'align.edge.y+': '+Y — à l’opposé de vous',
  'align.edge.y-': '−Y — vers vous',
  'align.edge.z+': '+Z — vers le haut',
  'align.edge.z-': '−Z — vers le bas',

  'align.symmetry': 'Utiliser la symétrie',
  'align.symmetry.title': 'Trouver le plan de symétrie de la pièce sur le scan — ou utiliser un plan de symétrie déjà mesuré — et y caler cette position\u00a0: l’axe le plus proche de sa normale est tourné sur celle-ci et le point zéro est placé dans le plan. Si rien n’est encore défini, la position d’«\u00a0Alignement auto\u00a0» sert de départ. Rien n’est appliqué tant que vous n’appuyez pas sur «\u00a0Confirmer l’alignement\u00a0»',
  'align.confirm': 'Confirmer l’alignement',
  'align.undoPoint': 'Défaire le point',

  // Pourquoi les références choisies ne donnent pas d’alignement.
  'align.error.pointsOnLine': 'Les trois points choisis sont sur une même droite — écartez-les.',
  'align.error.pointsCoincide': 'Les deux points choisis coïncident — choisissez-les plus éloignés l’un de l’autre.',
  'align.error.levelDirection': 'La mise à niveau a besoin d’une direction — utilisez un plan, un cylindre, une droite ou trois points choisis.',
  'align.error.rotationDirection': 'L’étape de rotation a besoin d’une direction — utilisez un plan, un cylindre, une droite ou deux points choisis.',
  'align.error.sameAxis': 'La mise à niveau et la rotation ne peuvent pas utiliser le même axe.',
  'align.error.parallel': 'Ces deux directions sont parallèles — elles ne peuvent pas fixer la rotation. Utilisez un autre élément ou d’autres points.',
  'align.error.failed': 'L’alignement a échoué.',

  // La ligne d’état pendant et après le déplacement de la pièce.
  'align.status.aligning': 'Alignement de la pièce…',
  'align.status.aligned': 'Pièce alignée — rotation de {deg}°, déplacement de {moved}. Les éléments et les cotes ont suivi.',
  'align.status.moved': 'Pièce déplacée — rotation de {deg}°, déplacement de {moved}. Les éléments et les cotes ont suivi.',
  'align.status.reset': 'Alignement réinitialisé — la pièce est de retour dans les coordonnées du scan.',

  // Alignement auto : la ligne d’état, et la note qui dit d’où vient la position proposée.
  'align.auto.reading': 'Alignement auto — lecture des directions de la pièce sur le scan…',
  'align.auto.check': 'Alignement auto — vérifiez l’aperçu de la position, puis appuyez sur «\u00a0Confirmer l’alignement\u00a0».',
  'align.auto.failed': 'L’alignement auto a échoué.',
  'align.auto.tooLittle': 'Trop peu de surface pour aligner.',
  'align.auto.note': '{read} {stands} {change}',
  'align.auto.note.square': '{read} {square} {stands} {change}',
  'align.auto.read.principal': 'Le scan ne montre ni directions de faces ni parois rondes\u202f; ce sont donc les axes principaux de ses points — une supposition.',
  'align.auto.read.axis': 'Lu sur le scan\u00a0: l’axe principal d’après les parois rondes ({walls} de la surface)\u202f; {faces} de la surface correspond à des faces perpendiculaires aux axes.',
  'align.auto.read.axisZero': 'Lu sur le scan\u00a0: l’axe principal d’après les parois rondes ({walls} de la surface), avec le zéro sur cet axe\u202f; {faces} de la surface correspond à des faces perpendiculaires aux axes.',
  'align.auto.read.faces': 'Lu sur le scan\u00a0: {faces} de la surface correspond à des faces perpendiculaires à ces axes.',
  'align.auto.read.facesWalls': 'Lu sur le scan\u00a0: {faces} de la surface correspond à des faces perpendiculaires à ces axes, et {walls} de plus à des parois qui les suivent.',
  'align.auto.square.settled': 'Sa plus grande face (perpendiculaire à {axis}, {area}) s’écarte de {tilt} de la perpendiculaire\u202f; les faces perpendiculaires à chaque axe s’écartent de celui-ci de {each}, pondéré par l’aire.',
  'align.auto.square.largest': 'Position redressée sur sa plus grande face (perpendiculaire à {axis}, {area}) — elle s’écarte de {tilt} de la perpendiculaire\u202f; les faces perpendiculaires à chaque axe s’écartent de celui-ci de {each}, pondéré par l’aire.',
  'align.auto.stands': {
    $by: 'base',
    'open-side': 'La pièce repose sur le côté où le scan est ouvert, sa longueur suivant X.',
    face: 'La pièce repose sur sa plus grande face plane, sa longueur suivant X.',
    'axis-end': 'La pièce repose sur une extrémité de son axe principal, sa longueur suivant X.',
    extent: 'La pièce repose sur son côté le plus plat, sa longueur suivant X.',
    other: 'La pièce repose sur son côté le plus plat, sa longueur suivant X.',
  },
  'align.auto.change': 'Changez un côté ou une direction ci-dessous si la pièce est interprétée autrement que vous ne le souhaitez.',

  // Utiliser la symétrie : la ligne d’état, pourquoi rien n’a été trouvé, et la note dans l’éditeur.
  'align.symmetry.noPose': 'Utiliser la symétrie — aucune position définie, lecture préalable d’une position sur le scan…',
  'align.symmetry.searching': 'Utiliser la symétrie — recherche du plan de symétrie du scan…',
  'align.symmetry.check': 'Utiliser la symétrie — vérifiez l’aperçu de la position, puis appuyez sur «\u00a0Confirmer l’alignement\u00a0».',
  'align.symmetry.none': 'Aucun plan de symétrie trouvé sur le scan — la meilleure image miroir s’en écarte de {off}. La position reste inchangée.',
  'align.symmetry.noneFar': 'Aucun plan de symétrie trouvé sur le scan — la meilleure image miroir s’en écarte beaucoup. La position reste inchangée.',
  'align.symmetry.noDirection': 'Le plan de symétrie n’a pas de direction sur laquelle caler la position.',
  'align.symmetry.failed': 'La recherche de symétrie a échoué.',
  'align.symmetry.note.element': 'Position calée sur {name}\u00a0: c’est maintenant le {plane} — {axis} tourné de {tilt}° sur sa normale, le point zéro déplacé de {shift} jusque dans le plan. Les étapes ci-dessous expriment cette position sous forme de points\u202f; changez un côté ou une direction si la pièce est interprétée autrement que vous ne le souhaitez.',
  'align.symmetry.note.scan': 'Position calée sur le plan de symétrie du scan (σ {sigma})\u00a0: c’est maintenant le {plane} — {axis} tourné de {tilt}° sur sa normale, le point zéro déplacé de {shift} jusque dans le plan. Les étapes ci-dessous expriment cette position sous forme de points\u202f; changez un côté ou une direction si la pièce est interprétée autrement que vous ne le souhaitez.',
  'align.symmetry.note.scanLoose': 'Position calée sur le plan de symétrie du scan (σ {sigma}, correspondance approximative)\u00a0: c’est maintenant le {plane} — {axis} tourné de {tilt}° sur sa normale, le point zéro déplacé de {shift} jusque dans le plan. Les étapes ci-dessous expriment cette position sous forme de points\u202f; changez un côté ou une direction si la pièce est interprétée autrement que vous ne le souhaitez.',

  // Mettre la pièce à l’échelle : l’éditeur.
  'scale.part': 'Mettre la pièce à l’échelle',
  'scale.info.what': 'Donne au scan sa taille réelle. Un scan photogrammétrique — de Meshroom, par exemple — a la bonne forme mais pas de taille propre\u00a0: il sort dans l’unité que le logiciel a choisie.',
  'scale.info.how': 'Mesurez une longueur sur le scan comme d’habitude — deux plans et la distance qui les sépare, le diamètre d’un alésage, les centres de deux billes —, puis choisissez-la ici et saisissez sa longueur réelle, relevée au pied à coulisse sur la pièce. Plusieurs longueurs sont moyennées, les plus grandes comptant davantage, et chacune indique de combien elle s’écarte des autres, ce qui fait ressortir une mauvaise valeur.',
  'scale.info.best': 'Les meilleures longueurs sont grandes et vont de centre à centre — de trou à trou, de bille à bille\u00a0: un centre ne bouge pas quand la surface scannée est un peu trop saillante ou en retrait, ce qui est fréquent en photogrammétrie. Un élément ajusté fait la moyenne de milliers de points\u202f; deux points cliqués, c’est rapide, mais chacun n’est qu’un endroit bruité.',
  'scale.info.about': 'La pièce est mise à l’échelle par rapport à son point zéro. Les éléments, les cotes et les sections suivent\u202f; l’ajustement à une pièce de référence est refait. Mettez à l’échelle avant de modéliser sur le scan.',
  'scale.from': 'À partir de',
  'scale.mode.reference': 'Longueurs mesurées',
  'scale.mode.factor': 'Un facteur',
  'scale.nothing': 'Aucune longueur n’est encore mesurée. Mesurez-en une — deux plans et une distance, le diamètre d’un cylindre — ou cliquez sur deux points du scan.',
  'scale.ref.length': 'Longueur',
  'scale.ref.lengthNo': 'Longueur {no}',
  'scale.ref.dimensions': 'Cotes',
  'scale.ref.diameters': 'Diamètres',
  'scale.ref.points': 'Deux points sur le scan',
  'scale.ref.picking': 'Choix en cours — {have} / 2 sur le scan…',
  'scale.ref.pickAgain': 'Choisir à nouveau',
  'scale.ref.pick': 'Choisir 2 points',
  'scale.ref.true': 'Longueur réelle ({unit})',
  'scale.ref.reading': 'Sur le scan {measured}',
  'scale.ref.reading.asks': 'Sur le scan {measured} — demande {factor}',
  'scale.ref.reading.off': 'Sur le scan {measured} — demande {factor}, {off} par rapport à la moyenne',
  'scale.ref.remove': 'Retirer',
  'scale.ref.add': '+ Autre longueur',
  'scale.spread': 'Les longueurs divergent de {pct}\u00a0% au maximum — vérifiez la plus éloignée\u00a0: un ajustement qui déborde sur un chanfrein, une faute de frappe ou une longueur prise sur un autre élément.',
  'scale.factor': 'Facteur',
  'scale.unit.centimetres': 'centimètres',
  'scale.unit.inches': 'pouces',
  'scale.unit.metres': 'mètres',
  'scale.guess.title': { $by: 'unit', other: 'Le fichier était en {word}' },
  'scale.result': '{factor} — la pièce mesure {now} maintenant, {after} ensuite.',

  // Le nom d’une longueur qui n’en a pas.
  'scale.label.points': 'Deux points',
  'scale.label.diameter': 'Diamètre',
  'scale.label.dimension': 'Cote',

  // Pourquoi il n’y a pas encore de facteur, ou pourquoi il ne peut pas être appliqué.
  'scale.problem.nothingMeasured': '{label}\u00a0: rien n’est encore mesuré sur le scan.',
  'scale.problem.typeTrue': '{label}\u00a0: saisissez la longueur réelle.',
  'scale.problem.noLength': '{label}\u00a0: aucune longueur sur le scan à partir de laquelle mettre à l’échelle.',
  'scale.problem.noTrue': '{label}\u00a0: la longueur réelle est requise — un nombre positif.',
  'scale.problem.positive': 'Le facteur doit être un nombre positif.',
  'scale.problem.reach': 'Un facteur de {factor} est hors limites — il doit être compris entre {min} et {max}.',
  'scale.problem.one': 'Un facteur de 1 laisse le scan inchangé.',

  // Pourquoi le scan ne peut pas être mis à l’échelle maintenant.
  'scale.refusal.noScan': 'Ouvrez d’abord un scan.',
  'scale.refusal.busy': 'Attendez la fin du travail en cours.',
  'scale.refusal.open': 'Terminez ou annulez d’abord ce qui est ouvert dans le panneau.',
  'scale.refusal.openElsewhere': 'Terminez ou annulez d’abord ce qui est ouvert dans les autres espaces de travail.',
  'scale.refusal.holds': 'La session contient {held}, réalisés sur le scan à sa taille actuelle\u202f; ils ne seraient pas mis à l’échelle avec lui. Mettez d’abord le scan à l’échelle, avant de construire dessus — ou supprimez-les.',
  'scale.refusal.sheetItems': { one: '{n} objet sur les feuilles 2D des sections', other: '{n} objets sur les feuilles 2D des sections' },
  'scale.list.comma': '{a}, {b}',
  'scale.list.and': '{head} et {last}',

  // La note sous les boutons quand le scan ne semble pas avoir de taille réelle, ou a été mis à l’échelle.
  'scale.noSize.meshroom': 'Ceci ressemble à un résultat de Meshroom\u00a0: la photogrammétrie ne donne pas de taille réelle à une pièce. Mettez-le à l’échelle à partir d’une longueur mesurée sur la pièce réelle.',
  'scale.noSize.small': 'Ce scan mesure {size} — c’est petit pour une pièce, son unité est donc sans doute erronée. Mettez-le à l’échelle à partir d’une longueur mesurée sur la pièce réelle.',
  'scale.noSize.large': 'Ce scan mesure {size} — c’est grand pour une pièce, son unité est donc sans doute erronée. Mettez-le à l’échelle à partir d’une longueur mesurée sur la pièce réelle.',
  'scale.record': 'Mis à l’échelle ×{factor}.',
  'scale.record.from': 'Mis à l’échelle ×{factor} à partir de {refs}.',

  'scale.status.scaling': 'Mise à l’échelle du scan…',
  'scale.status.scaled': 'Scan mis à l’échelle ×{factor} — les éléments, les cotes et les sections ont suivi. «\u00a0Défaire\u00a0» rétablit l’état précédent.',

  // Les réglages d’une échelle de couleurs, sous les cartes d’écart et d’épaisseur.
  'scale.ramp.bands': 'Bandes',
  'scale.ramp.continuous': 'Continu',
  'scale.ramp.count': { one: '{n} bande', other: '{n} bandes' },
  'scale.ramp.histogram': 'Histogramme à côté de l’échelle',
} satisfies Translation<typeof en>
