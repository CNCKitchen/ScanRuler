// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/toolsA'
import type { Translation } from '../../../../src/i18n'

// Les outils, première moitié : Booléen, Couper, Supprimer la zone marquée,
// Densifier, Inverser les normales, Boucher les trous, Supprimer les îlots,
// Extension magique, Symétrie.
export default {
  // ---- Booléen ---------------------------------------------------------------
  'mesh.boolean.name': 'Booléen',
  'mesh.boolean.info.title': 'Une opération booléenne avec un solide',
  'mesh.boolean.info.what':
    'Le maillage et un corps solide ne font plus qu’un\u00a0: le solide est <b>soustrait</b> du maillage, lui est <b>ajouté</b>, ou les deux sont réduits à ce qu’ils ont en commun (<b>intersection</b>). Chaque solide proposé est dessiné sur la pièce tant que l’outil est actif, et légèrement à travers elle, pour que toute sa longueur soit visible. Rien n’est sélectionné à l’ouverture de l’outil — cliquez sur chaque solide à utiliser, ou cochez-le dans la liste (<b>Tout sélectionner</b> les prend tous)\u202f; un nouveau clic le retire. Les solides sélectionnés prennent la couleur de ce qui va leur arriver — rouge pour ce qui disparaît, vert pour ce qui est ajouté, bleu pour ce qui est gardé. Plusieurs solides agissent comme un seul, leur union\u00a0: tous les alésages d’une bride retirés en une fois, la pièce réduite à ce que contient l’une ou l’autre de deux boîtes. L’outil se ferme une fois l’opération effectuée.',
  'mesh.boolean.info.solids':
    'Les solides sont les cylindres, cônes et sphères affichés dans Mesure 3D — chacun tel qu’il y est dessiné, à son <b>Ø supposé</b> et aussi loin qu’il a été prolongé — ainsi que les corps modélisés dans l’espace de travail Reverse engineer. Un alésage dont le scanner n’a pas pu voir le fond, et que le logiciel de numérisation a fermé à mi-profondeur, se découpe comme il a été usiné\u00a0: ajustez un cylindre à la paroi que montre le scan, prolongez-le vers le bas au-delà du fond de l’alésage et vers le haut à travers la surface, puis soustrayez-le ici — donnez-lui comme Ø supposé le Ø théorique de l’alésage si c’est celui que vous voulez obtenir.',
  'mesh.boolean.info.closed':
    'Une opération booléenne exige un maillage fermé\u00a0: fermez d’abord ses trous avec <b>Boucher les trous</b>. La surface qu’apporte le solide — la paroi et le fond d’un alésage — ne repose sur aucun scan et apparaît en gris dans la vue <b>Écart</b>. <b>Ctrl+Z</b> rétablit le maillage.',
  'mesh.boolean.op': 'Opération booléenne',
  'mesh.boolean.op.subtract': 'Soustraire',
  'mesh.boolean.op.subtract.title': 'Retirer le solide du maillage — un alésage découpé avec le cylindre qui y est modélisé',
  'mesh.boolean.op.add': 'Ajouter',
  'mesh.boolean.op.add.title': 'Ajouter le solide au maillage — un bossage manquant dans le scan remis en place',
  'mesh.boolean.op.intersect': 'Intersection',
  'mesh.boolean.op.intersect.title': 'Ne garder que ce que le maillage et le solide ont en commun — la pièce réduite à une boîte',
  'mesh.boolean.selectAll': 'Tout sélectionner',
  'mesh.boolean.selectAll.title': 'Sélectionner tous les solides proposés, pour qu’ils agissent comme un seul',
  'mesh.boolean.selectNone': 'Tout désélectionner',
  'mesh.boolean.selectNone.title': 'Désélectionner tous les solides',
  'mesh.boolean.solids': 'Solides',
  /** Rien n’est encore sélectionné ; {n} est le nombre de solides proposés. */
  'mesh.boolean.pick.none': {
    one: 'Le solide est dessiné sur la pièce — cliquez dessus pour l’utiliser.',
    other: 'Les {n} solides sont dessinés sur la pièce — cliquez sur ceux à utiliser.',
  },
  'mesh.boolean.pick.only': 'Le solide est sélectionné — un clic dessus sur la pièce le retire.',
  /** {n} des {of} solides proposés sont sélectionnés. */
  'mesh.boolean.pick.some': {
    one: '{n} sur {of} sélectionné — un clic sur la pièce en ajoute un autre ou en retire un.',
    other: '{n} sur {of} sélectionnés, agissant comme un seul — un clic sur la pièce en ajoute un autre ou en retire un.',
  },
  'mesh.boolean.noSolid':
    'Ajustez un cylindre, un cône ou une sphère dans Mesure 3D, ou modélisez un corps dans l’espace de travail Reverse engineer. Pour un alésage, ajustez un cylindre à sa paroi et prolongez-le vers le bas au-delà du fond et vers le haut à travers la surface.',
  'mesh.boolean.closed.looking': 'Vérification de la fermeture du maillage…',
  /** {edges} est ce qui le garde ouvert : mesh.boolean.edges.*. */
  'mesh.boolean.closed.warn': '⚠ Le maillage n’est pas fermé — {edges}. Une opération booléenne exige un maillage fermé\u00a0: fermez-le d’abord avec Boucher les trous.',
  'mesh.boolean.closed.yes': 'Le maillage est fermé.',
  'mesh.boolean.working': 'Calcul en cours…',
  'mesh.boolean.run': 'Exécuter l’opération',

  // Ce qui garde un maillage ouvert, après « Le maillage n’est pas fermé — ».
  'mesh.boolean.edges.open': { one: '{n} arête ouverte', other: '{n} arêtes ouvertes' },
  'mesh.boolean.edges.shared': { one: '{n} arête partagée par plus de deux triangles', other: '{n} arêtes partagées par plus de deux triangles' },
  'mesh.boolean.edges.both': '{open} et {shared}',

  // Pourquoi une opération booléenne n’a pas pu être effectuée.
  'mesh.boolean.error.notClosed': 'Le maillage n’est pas fermé — {edges}. Une opération booléenne exige un maillage fermé\u00a0: fermez d’abord ses trous avec Boucher les trous.',
  /** {why} est le mot du noyau géométrique pour ce qui ne va pas. */
  'mesh.boolean.error.unreadable':
    'Le maillage n’a pas pu être lu comme un solide fermé ({why}) — ses triangles se croisent peut-être. Boucher les trous et Lisser peuvent aider, tout comme une coupe qui retire une zone endommagée.',
  'mesh.boolean.error.unreadable.status': 'Le maillage n’a pas pu être lu comme un solide fermé ({why}).',
  /** {named} dit si le solide a un nom ; {who} est ce nom. */
  'mesh.boolean.error.solidOpen': {
    $by: 'named',
    no: 'Le solide n’a pas donné un maillage fermé — est-ce bien un corps solide, et non une surface\u202f?',
    other: '{who} n’a pas donné un maillage fermé — est-ce bien un corps solide, et non une surface\u202f?',
  },
  'mesh.boolean.error.failed': 'L’opération booléenne a échoué ({why}).',
  'mesh.boolean.error.noOverlap': 'Le solide et le maillage ne se recoupent pas — il ne resterait rien.',
  'mesh.boolean.error.nothingLeft': 'Il ne resterait rien du maillage.',
  /** Plusieurs noms de solides à la suite : {first} les contient tous sauf le dernier, séparés par des virgules. */
  'mesh.boolean.error.names': '{first} et {last}',
  /** {n} est le nombre de solides que nomme {who} ; 0 quand le solide n’a pas de nom. */
  'mesh.boolean.error.sealed': {
    0: 'Le solide se trouve entièrement à l’intérieur du maillage — le soustraire enfermerait un vide dans la pièce au lieu d’ouvrir un trou. Faites d’abord sortir son extrémité à travers la surface.',
    one: '{who} se trouve entièrement à l’intérieur du maillage — cette soustraction enfermerait un vide dans la pièce au lieu d’ouvrir un trou. Faites d’abord sortir son extrémité à travers la surface.',
    other: '{who} se trouvent entièrement à l’intérieur du maillage — les soustraire enfermerait un vide dans la pièce au lieu d’ouvrir un trou. Faites d’abord sortir leur extrémité à travers la surface.',
  },
  'mesh.boolean.error.misses': {
    0: 'Le solide n’atteint pas le maillage — il n’y a rien à retirer.',
    one: '{who} n’atteint pas le maillage — il n’y a rien à retirer.',
    other: '{who} n’atteignent pas le maillage — il n’y a rien à retirer.',
  },
  'mesh.boolean.error.inside': {
    0: 'Le solide se trouve entièrement à l’intérieur du maillage — il n’y a rien à ajouter.',
    one: '{who} se trouve entièrement à l’intérieur du maillage — il n’y a rien à ajouter.',
    other: '{who} se trouvent entièrement à l’intérieur du maillage — il n’y a rien à ajouter.',
  },

  // ---- Couper ----------------------------------------------------------------
  'mesh.cut.name': 'Couper',
  'mesh.cut.info.title': 'Couper le scan',
  'mesh.cut.info.what':
    'Le scan est coupé par un plan et l’un de ses côtés est retiré\u00a0: le plateau tournant ou la table sur laquelle reposait la pièce, un dessous plat pour une pièce à imprimer, une moitié de pièce à modéliser seule. Tant que l’outil est actif, la pièce est affichée coupée là où se trouve le plan, le côté à retirer déjà absent et la coupe fermée comme elle le sera.',
  'mesh.cut.info.plane':
    'Le plan est placé par rapport à l’un des <b>plans de coordonnées</b> du scan — après un alignement sur des références, ceux de ces références\u00a0: <b>Z</b> 0 est alors la face sur laquelle la pièce a été posée et <b>Z</b> 0.5 une demi-unité au-dessus — ou par rapport à un <b>élément</b> qui a une direction\u00a0: la normale d’un plan, l’axe d’un cylindre ou d’un cône, une droite. Il passe au départ par le milieu de la pièce\u202f; saisissez la position voulue.',
  'mesh.cut.info.cap':
    '<b>Fermer à plat</b> remplit la face de coupe partout où le plan fait tout le tour de la pièce, de sorte qu’une pièce fermée reste fermée. Là où le scan est ouvert au passage du plan, le bord reste ouvert, et le résultat le signale. La coupe est faite sur la copie modifiée\u202f; <b>Ctrl+Z</b> l’annule.',
  'mesh.cut.across': 'Couper selon',
  'mesh.cut.offset': 'Décalage',
  /** Sous le champ du décalage de Couper et de Symétrie. {axis} est X, Y ou Z. */
  'mesh.cut.offset.hint.axis': 'Position du plan\u00a0: sa coordonnée {axis}. Il passe au départ par le milieu de la pièce.',
  'mesh.cut.offset.hint.element': 'Distance dont le plan est déplacé dans la direction de l’élément, depuis le centre de celui-ci. Il passe au départ par le milieu de la pièce.',
  'mesh.cut.keep': 'Garder',
  'mesh.cut.keep.label': 'Côté à garder',
  'mesh.cut.keep.plus.title': 'Garder le côté vers lequel pointe la direction — au-dessus du plan XY, à l’extérieur d’une face ajustée',
  'mesh.cut.keep.minus.title': 'Garder l’autre côté',
  /** Un côté du plan, sur son bouton : {sign} est + ou −, {axis} X, Y ou Z. */
  'mesh.cut.side': 'Côté {sign}',
  'mesh.cut.side.axis': 'Côté {sign}{axis}',
  'mesh.cut.cap': 'Fermer à plat',
  'mesh.cut.cap.info':
    'Fermer la pièce par une face plane là où le plan en fait tout le tour — un anneau là où il traverse un alésage, un disque là où il traverse de la matière pleine. Si l’option est désactivée, la coupe reste ouverte, comme le serait le scan d’une surface.',
  'mesh.cut.cutting': 'Coupe…',
  'mesh.cut.choose': 'Choisissez selon quoi couper.',
  // Ce que fera la coupe montrée sur la pièce, sous le bouton.
  'mesh.cut.outcome.working': 'Calcul de la coupe…',
  'mesh.cut.outcome.misses': 'Le plan passe à côté de la pièce, ou la retire entièrement — déplacez-le là où la pièce doit être coupée.',
  'mesh.cut.outcome.open': 'La pièce est affichée telle que la coupe la laisserait, ouverte.',
  'mesh.cut.outcome.closed': 'La pièce est affichée telle que la coupe la laisserait\u00a0: fermée à plat.',
  /** {holes} est mesh.cut.holes. */
  'mesh.cut.outcome.closed.bridged': 'La pièce est affichée telle que la coupe la laisserait\u00a0: fermée à plat, en pontant {holes} du scan à l’endroit de la coupe.',
  'mesh.cut.holes': { one: '{n} trou', other: '{n} trous' },
  /** {n} portions de la coupe restent ouvertes ; aucune ne se ferme. */
  'mesh.cut.outcome.partly': {
    one: 'Le scan est ouvert au passage du plan\u00a0: {n} portion de la coupe restera ouverte — dessinée en gris sur la pièce.',
    other: 'Le scan est ouvert au passage du plan\u00a0: {n} portions de la coupe resteront ouvertes — dessinées en gris sur la pièce.',
  },
  'mesh.cut.outcome.partly.capped': {
    one: 'Le scan est ouvert au passage du plan\u00a0: {n} portion de la coupe restera ouverte — dessinée en gris sur la pièce\u202f; le reste se ferme à plat.',
    other: 'Le scan est ouvert au passage du plan\u00a0: {n} portions de la coupe resteront ouvertes — dessinées en gris sur la pièce\u202f; le reste se ferme à plat.',
  },
  'mesh.cut.outcome.partly.bridged': {
    one: 'Le scan est ouvert au passage du plan\u00a0: {n} portion de la coupe restera ouverte — dessinée en gris sur la pièce\u202f; le reste se ferme à plat, en pontant {holes} du scan à l’endroit de la coupe.',
    other: 'Le scan est ouvert au passage du plan\u00a0: {n} portions de la coupe resteront ouvertes — dessinées en gris sur la pièce\u202f; le reste se ferme à plat, en pontant {holes} du scan à l’endroit de la coupe.',
  },
  // Pourquoi une coupe n’a pas pu être faite.
  'mesh.cut.error.nothingOff': 'Le plan ne retire rien — tout le scan se trouve du côté qui reste.',
  'mesh.cut.error.nothingStays': 'Rien du scan ne se trouve du côté qui reste — changez le côté à garder.',

  // ---- Supprimer la zone marquée ----------------------------------------------
  'mesh.delete.name': 'Supprimer la zone marquée',
  'mesh.delete.info.title': 'Supprimer de la surface marquée',
  'mesh.delete.info.what':
    'Ce que le scanner a vu et qui n’est pas la pièce\u00a0: la bride qui la tenait, le montage où elle était posée, un bout de table, un doigt. Marquez-le sur la pièce avec une <b>fenêtre</b>, un <b>pinceau</b> ou un <b>lasso</b> — la surface marquée devient orange — et supprimez-le. Un triangle disparaît quand ses trois sommets sont marqués\u00a0: exactement les triangles affichés en orange.',
  'mesh.delete.info.copy':
    'La suppression se fait dans la copie modifiée. Le trou qu’elle laisse reste ouvert — fermez-le avec <b>Boucher les trous</b> si la pièce doit être fermée à cet endroit. <b>Ctrl+Z</b> rétablit la surface.',
  /** Ce que laisse un second Esc, dans la fiche ⓘ des outils de marquage. */
  'mesh.delete.escape': 'Le marquage reste jusqu’à ce que la surface soit supprimée ou le marquage effacé.',
  'mesh.delete.confirm.label': 'Supprimer la surface marquée',
  'mesh.delete.confirm': {
    one: 'Supprimer de la copie modifiée la surface marquée sur la pièce — <b>{n} point</b>\u202f?',
    other: 'Supprimer de la copie modifiée la surface marquée sur la pièce — <b>{n} points</b>\u202f?',
  },
  'mesh.delete.confirm.undo': 'Ctrl+Z la rétablit.',
  'mesh.delete.keep': 'La garder',
  'mesh.delete.keep.title': 'Laisser le scan tel quel (Esc)',
  'mesh.delete.confirm.title': 'Retirer du scan la surface marquée (Entrée)',
  'mesh.delete.deleting': 'Suppression…',
  'mesh.delete.run': 'Supprimer la surface marquée…',
  'mesh.delete.hint': 'Choisissez Fenêtre, Pinceau ou Lasso et marquez ce qui doit disparaître.',

  // ---- Densifier ---------------------------------------------------------------
  'mesh.densify.name': 'Densifier',
  'mesh.densify.info.title': 'Densifier le maillage',
  'mesh.densify.info.why':
    'Un STL exporté de CAO est découpé en aussi peu de triangles qu’il en faut pour garder sa forme\u00a0: une face plane est un éventail de triangles longs et fins partant de ses bords, sans aucun point à l’intérieur. Un ajustement, une segmentation ou une section qui cherche des points sur cette face n’en trouve aucun — le bruit que les contrôles y lisent est l’angle entre les facettes.',
  'mesh.densify.info.how':
    '<b>Densifier</b> divise en son milieu toute arête plus longue que la longueur ci-dessous, encore et encore, jusqu’à ce qu’il n’en reste aucune. Chaque nouveau point se trouve sur la facette dont il est issu\u00a0: la surface reste donc exactement où elle était, et le maillage aussi fermé qu’avant. Un scan n’en a pas besoin\u00a0: ses points sont déjà denses.',
  'mesh.densify.info.radii':
    'Mesurez ensuite les rayons sur les points du bord, qui se trouvent sur le cercle tracé par la CAO\u00a0: le milieu d’une facette est en retrait de ce cercle, d’une distance égale à la flèche. <b>Ctrl+Z</b> annule l’étape.',
  'mesh.densify.edge': 'Arête la plus longue',
  'mesh.densify.edge.hint': 'Aucune arête ne restera plus longue que cette valeur. Au départ, c’est un centième de la taille de la pièce\u202f; la diviser par deux donne environ quatre fois plus de triangles.',
  'mesh.densify.run.title': 'Diviser les triangles jusqu’à l’arête la plus longue fixée',
  'mesh.densify.running': 'Densification…',
  /** Pendant le travail : la passe en cours et les triangles qu’elle crée. */
  'mesh.densify.progress': 'Densification — passe {pass}, {n} triangles…',
  'mesh.densify.error.edge': 'Indiquez une longueur d’arête maximale supérieure à zéro.',
  'mesh.densify.error.tooMany': 'Divisé aussi finement, le maillage dépasserait {millions} millions de triangles — indiquez une arête maximale plus longue.',

  // ---- Inverser les normales ---------------------------------------------------
  'mesh.flip.name': 'Inverser les normales',
  'mesh.flip.info.title': 'Inverser les normales',
  'mesh.flip.info.why':
    'C’est l’ordre des sommets de chaque triangle qui détermine le côté extérieur d’une surface. Une pièce exportée à l’envers est partout orientée vers l’intérieur, et un scan assemblé à partir de plusieurs morceaux peut en avoir certains orientés vers l’intérieur — or la carte d’épaisseur, l’alignement, <b>Rétrécir/dilater</b>, <b>Évider</b> et <b>Booléen</b> se fient tous à l’orientation de la surface.',
  'mesh.flip.info.opened':
    'Une pièce fermée dont la surface est à l’envers est remise à l’endroit à l’ouverture\u202f; un maillage ouvert — la plupart des scans, et toutes les tôles — ou dont certaines zones sont orientées dans des sens différents garde l’orientation de son fichier. <b>Faces arrière</b>, dans le menu du bouton Scan de la barre d’affichage, colore l’intérieur de chaque triangle, ce qui fait apparaître la surface mal orientée.',
  'mesh.flip.info.how':
    '<b>Tout inverser</b> retourne tous les triangles. <b>Inverser la zone marquée</b> retourne la surface que vous marquez avec une <b>fenêtre</b>, un <b>pinceau</b> ou un <b>lasso</b> — un triangle est retourné quand ses trois sommets sont marqués\u00a0: exactement les triangles affichés en ambre. Rien ne bouge. L’inversion se fait sur la copie modifiée\u202f; <b>Ctrl+Z</b> l’annule.',
  /** Ce que laisse un second Esc, dans la fiche ⓘ des outils de marquage. */
  'mesh.flip.escape': 'Le marquage reste jusqu’à ce que la surface soit inversée ou le marquage effacé.',
  'mesh.flip.flipping': 'Inversion…',
  'mesh.flip.marked': 'Inverser la zone marquée',
  'mesh.flip.marked.title': 'Retourner la surface marquée — les triangles dont les trois sommets sont marqués',
  'mesh.flip.all': 'Tout inverser',
  'mesh.flip.all.title': 'Retourner tous les triangles de la pièce',
  'mesh.flip.hint': 'Marquez la surface mal orientée — choisissez Fenêtre, Pinceau ou Lasso — ou inversez la pièce entière.',
  'mesh.flip.backfaces': 'Activez <b>Faces arrière</b> au-dessus du bouton Scan pour voir l’orientation de la surface.',

  // ---- Boucher les trous -------------------------------------------------------
  'mesh.holes.name': 'Boucher les trous',
  'mesh.holes.info.title': 'Boucher les trous',
  'mesh.holes.info.what':
    'Un scanner laisse des trous là où il n’a rien pu voir\u00a0: le fond d’un alésage borgne, l’intérieur d’un angle vif, un endroit brillant, la pointe sur laquelle reposait la pièce. Tout bord ouvert moins large que la taille ci-dessous est un trou, marqué en orange et entouré d’un anneau sur la pièce\u202f; les bords plus grands — le contour ouvert du scan lui-même, un trou trop grand pour qu’on en devine la surface — sont dessinés en clair et restent ouverts.',
  'mesh.holes.info.how':
    'Chaque trou est fermé par le raccord qui se courbe le moins, doté de points aussi denses que le scan qui l’entoure, puis lissé\u00a0: <b>Courbe</b> prolonge la courbure de la surface à travers le trou, si bien qu’un raccord sur une boule se bombe comme elle\u202f; <b>Plat</b> tend sur le bord le raccord le plus court possible, plat partout où le bord l’est. Les points du scan lui-même ne bougent pas.',
  'mesh.holes.info.guess':
    'Un raccord est une supposition sur ce que le scanner n’a pas vu — les cartes d’écart et d’épaisseur le lisent comme n’importe quelle autre surface. <b>Ctrl+Z</b> rouvre les trous.',
  'mesh.holes.size': 'Trous jusqu’à',
  'mesh.holes.size.hint': 'Un bord dont la plus grande largeur est inférieure à cette valeur est un trou à boucher. Au départ, c’est un vingtième de la taille de la pièce.',
  'mesh.holes.patch': 'Raccord',
  'mesh.holes.patch.label': 'Forme du raccord',
  'mesh.holes.patch.curved': 'Courbe',
  'mesh.holes.patch.curved.title': 'Prolonger la courbure de la surface à travers le trou',
  'mesh.holes.patch.flat': 'Plat',
  'mesh.holes.patch.flat.title': 'Le raccord le plus tendu sur le bord — plat là où le bord l’est',
  'mesh.holes.looking': 'Recherche de trous…',
  'mesh.holes.rims': 'Bords ouverts dans le scan',
  /** {size} est la taille du champ, avec son unité. */
  'mesh.holes.count': 'Trous de moins de {size}',
  /** {largest} et {smallest} sont des longueurs avec leur unité. */
  'mesh.holes.gap': 'Marqués en orange sur la pièce, chacun dans un anneau — cliquez sur un anneau pour ne boucher que ce trou. Le plus grand mesure {largest} de large.',
  'mesh.holes.gap.open':
    'Marqués en orange sur la pièce, chacun dans un anneau — cliquez sur un anneau pour ne boucher que ce trou. Le plus grand mesure {largest} de large, le plus petit bord laissé ouvert {smallest}.',
  'mesh.holes.closed': 'Le scan est fermé — il n’a aucune arête ouverte.',
  'mesh.holes.none': 'Aucun bord n’est plus petit que cela — le plus petit mesure {smallest} de large.',
  'mesh.holes.filling': 'Bouchage…',
  'mesh.holes.fill': 'Boucher',
  'mesh.holes.fill.n': { one: 'Boucher {n} trou', other: 'Boucher {n} trous' },
  /** Pendant le travail : {done} des {of} trous sont fermés. */
  'mesh.holes.progress': 'Bouchage des trous — {done} sur {of}…',
  'mesh.holes.error.size': 'La taille doit être supérieure à zéro.',
  'mesh.holes.error.none': 'Aucun trou du scan n’est plus petit que cela.',
  'mesh.holes.error.unfillable': 'Aucun des trous n’a pu être fermé — chaque bord se croise trop pour qu’on puisse y poser un raccord.',

  // ---- Supprimer les îlots -----------------------------------------------------
  'mesh.islands.name': 'Supprimer les îlots',
  'mesh.islands.info.title': 'Supprimer les îlots',
  'mesh.islands.info.what':
    'Les scans contiennent des îlots\u00a0: des bouts isolés du plateau tournant, une poussière, du spray qui flotte à côté de la pièce — chacun est un morceau de surface relié à rien d’autre. Ils faussent toute lecture de la pièce entière\u00a0: les directions de l’alignement automatique, un meilleur ajustement qui cherche à les atteindre, un maillage réduit qui les emporte avec lui.',
  'mesh.islands.info.size':
    'Tout morceau moins large que la taille ci-dessous est un îlot et est marqué sur la pièce\u00a0: teinté d’orange et entouré d’un anneau, visible légèrement à travers la pièce quand l’îlot est derrière ou à l’intérieur. Rien n’est supprimé avant que vous ayez regardé et confirmé. Une taille plutôt que «\u00a0garder le plus grand\u00a0», car un scan se compose souvent de plusieurs vrais morceaux — les deux boules d’une barre à billes et la tige qui les relie restent toutes.',
  'mesh.islands.info.copy':
    'Ils sont supprimés de la copie modifiée\u202f; les autres espaces de travail mesurent ce qui reste une fois la copie utilisée pour l’analyse. <b>Ctrl+Z</b> rétablit les îlots.',
  'mesh.islands.size': 'Plus petits que',
  'mesh.islands.size.hint': 'Un morceau dont la boîte englobante est moins large que cette valeur est un îlot. Au départ, c’est un centième de la taille de la pièce.',
  'mesh.islands.looking': 'Recherche d’îlots…',
  'mesh.islands.pieces': 'Morceaux dans le scan',
  /** {size} est la taille du champ, avec son unité. */
  'mesh.islands.count': 'Îlots de moins de {size}',
  /** {largest} et {smallest} sont des longueurs avec leur unité. */
  'mesh.islands.gap': 'Marqués en orange sur la pièce, chacun dans un anneau. Le plus grand mesure {largest} de large, le plus petit morceau qui reste {smallest}.',
  'mesh.islands.none': 'Aucun morceau du scan n’est plus petit que cela.',
  'mesh.islands.none.smallest': 'Aucun morceau du scan n’est plus petit que cela — le plus petit mesure {smallest} de large.',
  'mesh.islands.all': '⚠ Tous les morceaux du scan sont plus petits que cela — il ne resterait rien.',
  'mesh.islands.confirm.label': 'Supprimer les îlots',
  /** {n} îlots, {triangles} triangles en tout. */
  'mesh.islands.confirm': {
    one: 'Supprimer de la copie modifiée <b>{n} îlot</b> marqué sur la pièce — {triangles} triangles\u202f?',
    other: 'Supprimer de la copie modifiée les <b>{n} îlots</b> marqués sur la pièce — {triangles} triangles\u202f?',
  },
  'mesh.islands.confirm.undo': 'Ctrl+Z les rétablit.',
  'mesh.islands.keep': 'Les garder',
  'mesh.islands.keep.title': 'Laisser le scan tel quel (Esc)',
  'mesh.islands.delete': { one: 'Supprimer {n} îlot', other: 'Supprimer {n} îlots' },
  'mesh.islands.delete.title': 'Retirer du scan les îlots marqués (Entrée)',
  'mesh.islands.removing': 'Suppression…',
  'mesh.islands.remove': 'Supprimer',
  'mesh.islands.remove.n': { one: 'Supprimer {n} îlot…', other: 'Supprimer {n} îlots…' },

  // ---- Extension magique -------------------------------------------------------
  'mesh.extend.name': 'Extension magique',
  'mesh.extend.info.what':
    'Une pièce faite d’un motif qui se répète peut gagner ou perdre des motifs\u00a0: une rangée de neuf porte-stylos passe à onze ou à huit, un range-couvercles de dix ailettes à douze — sans retourner en CAO. Les extrémités restent telles quelles.',
  'mesh.extend.info.how':
    'L’outil trouve lui-même la répétition\u00a0: la direction, le pas et la partie de la pièce qui se répète. Les motifs sont teintés sur la pièce et la coupe est soulignée. Choisissez sous <b>Motifs</b> combien en ajouter — une valeur négative en retire — et la pièce s’affiche telle qu’elle sera, les nouveaux motifs teintés plus fort. Les + et − à côté des flèches de la coupe font la même chose. Faites glisser une flèche de la coupe, ou cliquez sur la pièce, pour déplacer la coupe\u202f; elle s’accroche là où la pièce est identique un pas plus loin, et <b>Réinitialiser</b> la remet là où la recherche l’avait placée. Une fois les motifs ajoutés, l’outil se ferme.',
  'mesh.extend.info.where':
    'Il cherche le long de X, Y et Z — après un alignement sur des références, leurs axes — et le long des axes propres de la pièce quand ceux-ci sont inclinés, un motif répété en ligne droite et identique à chaque fois. La pièce doit être fermée. La modification est faite sur la copie modifiée\u202f; <b>Ctrl+Z</b> l’annule.',
  'mesh.extend.searching': 'Analyse de la pièce…',
  'mesh.extend.retry': 'Réessayer',
  /** {axes} sont les directions parcourues : « X, Y ou Z » (mesh.extend.or). */
  'mesh.extend.none': 'Aucun motif répété trouvé le long de {axes}. Extension magique cherche un motif répété en ligne droite, identique à chaque fois.',
  /** Les directions parcourues, à la suite : {first} les contient toutes sauf la dernière, séparées par des virgules. */
  'mesh.extend.or': '{first} ou {last}',
  /** {axis} est la direction, {pitch} une longueur avec son unité. */
  'mesh.extend.found': 'Se répète le long de <b>{axis}</b> tous les <b>{pitch}</b> — environ {units} motifs',
  'mesh.extend.also': 'Se répète aussi le long de {axis} ({pitch})',
  'mesh.extend.units': 'Motifs',
  'mesh.extend.less.title': 'Un motif de moins (−)',
  'mesh.extend.more.title': 'Un motif de plus (+)',
  'mesh.extend.cut': 'Coupe à {axis}',
  'mesh.extend.cut.reset.title': 'Remettre la coupe là où la recherche l’avait placée',
  'mesh.extend.reach': 'Pièce le long de {axis}',
  'mesh.extend.extending': 'Extension…',
  'mesh.extend.removing': 'Retrait…',
  'mesh.extend.remove': 'Retirer',
  'mesh.extend.run': 'Étendre',
  'mesh.extend.hint':
    'Les motifs sont teintés sur la pièce. Faites glisser les flèches de la coupe pour la déplacer, et utilisez les + et − à côté d’elles — ou ici — pour ajouter ou retirer des motifs.',
  // Une direction propre à la pièce, hors des axes de coordonnées, telle que le panneau la nomme.
  'mesh.extend.axis.off': 'axe à {angle}° de {axis}',
  'mesh.extend.axis.n': 'axe {no}',
  // Pendant la recherche.
  'mesh.extend.progress.reading': 'Lecture de la pièce le long de {axis}…',
  'mesh.extend.progress.pitch': 'Vérification du pas le long de {axis}…',
  'mesh.extend.progress.cut': 'Choix de l’endroit de la coupe le long de {axis}…',
  'mesh.extend.progress.cut.done': 'Choix de l’endroit de la coupe…',
  // Pourquoi il n’y a rien à chercher, ou pourquoi la modification est impossible.
  'mesh.extend.error.notClosed': 'Extension magique exige une pièce fermée. Fermez-la d’abord avec Boucher les trous ou Envelopper.',
  'mesh.extend.error.count': 'Choisissez combien de motifs ajouter ou retirer.',
  'mesh.extend.error.cutOff': 'La coupe se trouve hors de la pièce, ou les motifs dépassent son extrémité.',
  'mesh.extend.error.rejoin': 'La pièce n’a pas pu être réassemblée ({why}).',

  // ---- Symétrie ----------------------------------------------------------------
  'mesh.mirror.name': 'Symétrie',
  'mesh.mirror.info.title': 'Créer le symétrique du scan',
  'mesh.mirror.info.whole':
    'L’image miroir du scan par rapport à un plan. <b>Pièce entière</b> la crée pour toute la pièce\u00a0: la version gauche d’un support droit, une pièce obtenue en scannant son image miroir. Tant que l’outil est actif, l’image miroir est dessinée en transparence sur la pièce.',
  'mesh.mirror.info.symmetric':
    '<b>Symétrique</b> garde un côté de la pièce et le reporte sur l’autre, qu’il remplace\u00a0: pour une pièce symétrique bien scannée d’un seul côté, ou endommagée d’un côté. Les deux moitiés se rejoignent le long du plan, de sorte qu’une pièce fermée reste fermée. Une face située dans le plan, comme la fermeture d’une pièce déjà coupée à cet endroit, est retirée. À l’écran, le côté remplacé est coupé et l’image miroir dessinée à sa place.',
  'mesh.mirror.info.plane':
    'Le plan se choisit comme pour <b>Couper</b>\u00a0: l’un des <b>plans de coordonnées</b> du scan, ou un plan défini par un <b>élément</b> qui a une direction. Il passe au départ par le milieu de la pièce\u202f; saisissez la position voulue. La symétrie est faite sur la copie modifiée\u202f; <b>Ctrl+Z</b> l’annule.',
  'mesh.mirror.what': 'Symétrie',
  'mesh.mirror.what.label': 'Étendue de la symétrie',
  'mesh.mirror.mode.whole': 'Pièce entière',
  'mesh.mirror.mode.whole.title': 'Créer l’image miroir de la pièce entière par rapport au plan — une pièce gauche à partir d’une droite',
  'mesh.mirror.mode.symmetric': 'Symétrique',
  'mesh.mirror.mode.symmetric.title': 'Garder un côté de la pièce et le reporter sur l’autre, qu’il remplace',
  'mesh.mirror.across': 'Par rapport à',
  'mesh.mirror.keep.plus.title': 'Garder le côté vers lequel pointe la direction et le reporter sur l’autre',
  'mesh.mirror.keep.minus.title': 'Garder l’autre côté et le reporter sur celui-ci',
  'mesh.mirror.mirroring': 'Symétrie en cours…',
  'mesh.mirror.run': 'Appliquer la symétrie',
  'mesh.mirror.run.symmetric': 'Rendre symétrique',
  'mesh.mirror.choose': 'Choisissez par rapport à quoi faire la symétrie.',
  'mesh.mirror.hint.symmetric': 'Le côté remplacé est coupé et sa nouvelle forme dessinée à sa place.',
  'mesh.mirror.hint.whole': 'L’image miroir est dessinée en transparence sur la pièce.',
  'mesh.mirror.error.nothingKept': 'Rien de la pièce ne se trouve du côté à garder — gardez l’autre côté.',
} satisfies Translation<typeof en>
