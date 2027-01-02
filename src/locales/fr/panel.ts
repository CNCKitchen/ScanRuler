// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/panel'
import type { Translation } from '../../i18n'

export default {
  'count.points': { one: '{n} point', other: '{n} points' },
  'count.triangles': { one: '{n} triangle', other: '{n} triangles' },

  // L’emplacement du modèle, dans chaque espace de travail qui ouvre un scan.
  'model.none.scan': 'Aucun scan chargé',
  'model.none.reference': 'Aucune référence chargée',
  'model.none.image': 'Aucune image chargée',
  'model.dropHint': 'Déposez le fichier n’importe où dans la fenêtre.',
  'model.formats.scan': 'STL, PLY, OBJ, 3MF, GLB ou STEP · mm', // units-ok: l’unité dans laquelle un fichier de scan est lu

  'panel.model': 'Modèle',
  'panel.model.info.title': 'Le scan',
  'panel.model.info.formats': 'La pièce telle que mesurée — un fichier <b>STL</b>, <b>PLY</b> ou <b>OBJ</b> de votre scanner. Déposez-le n’importe où dans la fenêtre ou utilisez le bouton.',
  'panel.model.info.local': 'L’unité supposée est le millimètre. Rien n’est envoyé\u00a0: la lecture du fichier et toute la mesure se font dans ce navigateur.',

  'panel.create': 'Créer un élément',
  'panel.create.info.title': 'Éléments',
  'panel.create.info.what': 'Ici, toute mesure commence par un élément — un plan, un cylindre, une sphère, un cercle, un point ou une droite. Les cotes se mesurent ensuite entre les éléments, jamais entre des triangles bruts.',
  'panel.create.info.how': 'Un élément est soit <b>ajusté</b> au scan, en cliquant sur la forme et en laissant l’outil trouver la surface\u202f; soit <b>choisi</b> directement sur le maillage, pour un point isolé\u202f; soit <b>construit</b> à partir d’éléments existants — un axe passant par deux cercles, un point milieu entre deux points, un plan décalé d’un autre.',
  'panel.create.info.created': 'Les possibilités offertes par un type d’élément apparaissent sous <i>Création</i> dès que vous l’avez choisi.',
  'panel.create.info.inHand': 'Le type reste actif après <b>Créer</b>, prêt pour l’élément suivant, comme un outil d’esquisse — <b>Annuler</b> ou <b>Esc</b> le désactive\u202f; si des points ont déjà été choisis, <b>Esc</b> commence par les retirer.',
  'panel.create.info.section': 'Une <b>section</b> n’est pas un élément mais une coupe\u00a0: le scan tranché par un plan perpendiculaire à la direction d’un élément, à mesurer sur la feuille de l’espace de travail Mesure 2D.',
  'panel.create.needsScan': {
    $by: 'kind',
    line: 'Une droite s’ajuste à un scan — ouvrez-en d’abord un',
    sphere: 'Une sphère s’ajuste à un scan — ouvrez-en d’abord un',
    torus: 'Un tore s’ajuste à un scan — ouvrez-en d’abord un',
    other: 'Un {noun} s’ajuste à un scan — ouvrez-en d’abord un',
  },
  'panel.section': 'Section',
  'panel.section.title': 'Couper le scan par un plan, pour mesurer la coupe dans l’espace de travail Mesure 2D',

  // Une ébauche abandonnée avec une surface marquée, gardée pour être reprise.
  'panel.discarded.edit': 'Modification abandonnée\u00a0: {name}',
  'panel.discarded.new': {
    $by: 'kind',
    line: 'Droite abandonnée',
    sphere: 'Sphère abandonnée',
    point: 'Point abandonné',
    plane: 'Plan abandonné',
    cylinder: 'Cylindre abandonné',
    cone: 'Cône abandonné',
    circle: 'Cercle abandonné',
    torus: 'Arrondi abandonné',
    other: 'Abandonné\u00a0: {noun}',
  },
  'panel.discarded.hint': 'Sa surface marquée est conservée jusqu’à ce que vous commenciez l’élément suivant — restaurez-la pour reprendre où vous en étiez, marquage compris.',

  'panel.elements': 'Éléments',
  'panel.elements.hideAll': 'Masquer tous les éléments dans la vue 3D',
  'panel.elements.showAll': 'Afficher tous les éléments',
  'panel.elements.fitting': 'ajustement',
  'panel.elements.linked': '{name}\u00a0: {what} — lié, il suit ses sources. Ouvrez-le pour rompre le lien.',

  'panel.sections': 'Sections',
  'panel.sections.hideAll': 'Masquer toutes les sections dans la vue 3D',
  'panel.sections.showAll': 'Afficher toutes les sections',
  'panel.sections.edges': { one: '{n} arête', other: '{n} arêtes' },
  'panel.sections.measured': { one: '{n} élément', other: '{n} éléments' },
  'panel.sections.projecting': 'projection',
  'panel.sections.cutting': 'coupe',
  'panel.sections.hint': 'Mesurez une section dans l’espace de travail <b>Mesure 2D</b>. Ce que vous ajustez sur sa feuille est dessiné ici sur la coupe et exporté avec la section dans le fichier STEP.',

  'panel.step': 'STEP en',
  'panel.step.solids': 'Solides et faces',
  'panel.step.surfaces': 'Surfaces de construction',
  'panel.step.info.title': 'Contenu du fichier STEP',
  'panel.step.info.solids': '<b>Solides et faces\u00a0:</b> chaque élément sous forme de géométrie exploitable en CAO — un plan devient une face plane limitée par de vraies arêtes, un cylindre ou une sphère un corps solide fermé, chacun étant un corps nommé dans l’arborescence. Vous pouvez y poser une esquisse, les décaler, les utiliser pour couper.',
  'panel.step.info.surfaces': '<b>Surfaces de construction\u00a0:</b> la même géométrie sous forme de surfaces et de courbes analytiques limitées, réunies en un seul ensemble, sans topologie — la forme sous laquelle les logiciels de métrologie transmettent les références mesurées. On voit sans ambiguïté qu’il s’agit de géométrie de référence et non d’une pièce\u202f; c’est aussi le choix le plus sûr si le logiciel d’importation a du mal avec les corps.',
  'panel.step.info.points': 'Dans les deux cas, les points et les droites restent des points et des droites. Chaque élément est écrit avec l’étendue que vous lui avez donnée, et une sphère, un cylindre ou un cercle créé avec un Ø supposé est écrit avec ce Ø — tout le reste, tel que mesuré.',
  'panel.step.info.sections': 'Ce qui a été mesuré sur la feuille d’une section dans Mesure 2D — points, droites, cercles et arcs — est également exporté, sous forme de courbes situées dans le plan de coupe, dans un groupe portant le nom de la section. Coupez un alésage par une section, ajustez son cercle sur la feuille, et la CAO reçoit un cercle dans l’espace sur lequel esquisser.',

  'panel.cloud': 'Nuage de points en',
  'panel.cloud.ply': 'PLY (binaire, avec normales)',
  'panel.cloud.xyz': 'Texte XYZ (x y z nx ny nz)',
  'panel.cloud.info.title': 'Contenu du nuage de points',
  'panel.cloud.info.what': 'Chaque sommet du scan avec sa normale, à l’endroit où la pièce se trouve maintenant — tout alignement ou déplacement appliqué est inclus — pour les outils de rétro-ingénierie qui modélisent sur des points plutôt que sur des triangles. En millimètres, comme tout ici.',
  'panel.cloud.info.ply': '<b>PLY\u00a0:</b> binaire et compact, lu par Geomagic, CloudCompare, MeshLab, ReCap et la plupart des autres. Uniquement des points, sans faces — un logiciel qui attend un nuage reçoit un nuage.',
  'panel.cloud.info.xyz': '<b>Texte XYZ\u00a0:</b> un point par ligne, x y z nx ny nz — la solution de repli universelle, le même fichier que celui accepté par les lecteurs ASC. Autodesk ReCap convertit l’un ou l’autre en RCP pour AutoCAD et Inventor.',

  'panel.copySummary': 'Copier le résumé',
  'panel.exportStep': 'Exporter en STEP',
  'panel.exportStep.title': 'Exporter les éléments créés — ainsi que ce qui a été mesuré sur les sections et les ombres extrudées — sous forme de géométrie analytique dans un fichier STEP',
  'panel.exportMesh.title': 'Enregistrer le scan en STL ou en 3MF à l’endroit où il se trouve maintenant — tout alignement ou déplacement appliqué est inclus',
  'panel.exportCloud': 'Exporter le nuage',
  'panel.exportCloud.title': 'Enregistrer le scan sous forme de nuage de points à l’endroit où il se trouve maintenant — chaque sommet avec sa normale, tout alignement ou déplacement appliqué inclus',

  // Une ligne de liste : un élément, une section, une cote.
  'row.edit.title': 'Modifier {name} — changer ce sur quoi la mesure porte ou ce dont il est construit',
  'row.hide': 'Masquer dans la vue 3D',
  'row.show': 'Afficher dans la vue 3D',
  'row.hide.title': 'Masquer {name} dans la vue 3D',
  'row.show.title': 'Afficher {name}',
  'row.delete.title': 'Supprimer {name}',

  // L’origine, en tête de la liste des éléments.
  'origin.name': 'Origine',
  'origin.title': 'L’emplacement du zéro\u00a0: les plans de coordonnées et les axes à partir desquels la pièce est mesurée et modélisée',
  'origin.fold': 'Replier l’origine',
  'origin.unfold': 'Déplier l’origine\u00a0: les plans XY, XZ et YZ et les axes',
  'origin.hide': 'Masquer les plans de coordonnées et les axes',
  'origin.show': 'Afficher les plans de coordonnées à l’origine',
  'origin.plane.title': 'Le {name} passant par l’origine',
  'origin.plane.offered': 'Le {name} passant par l’origine — proposé partout où une construction ou une section demande un plan',
  'origin.plane.hide': 'Masquer le {name}',
  'origin.plane.show': 'Afficher le {name} à l’origine',
  // La ligne d’un plan pendant que la création en cours demande un plan : l’effet d’un clic.
  'origin.pick.takeOut': 'Retirer le {plane} de «\u00a0{slot}\u00a0»',
  'origin.pick.takeAs': 'Prendre le {plane} pour «\u00a0{slot}\u00a0»',
  'origin.pick.letGo': 'Ne plus utiliser le {plane}',
  'origin.pick.cutAlong': 'Couper suivant le {plane}',
  'origin.axes': 'Axes',
  'origin.axes.title': 'Les flèches X, Y et Z partant du point zéro',
  'origin.axes.hide': 'Masquer les flèches des axes',
  'origin.axes.show': 'Afficher les flèches des axes à l’origine',

  'exportMesh.label': 'Exporter le maillage',
  'exportMesh.stl': 'STL en millimètres',
  'exportMesh.stl-in': 'STL en pouces',
  'exportMesh.3mf': '3MF',
  'exportMesh.stl.title': 'STL binaire en millimètres — lisible par tous les logiciels\u202f; le fichier n’indique pas son unité',
  'exportMesh.stl-in.title': 'STL binaire en pouces, chaque sommet divisé par 25.4 — pour un logiciel qui lit les STL en pouces\u202f; le fichier n’indique pas son unité',
  'exportMesh.3mf.title': '3MF — indique qu’il est en millimètres et conserve les couleurs de la pièce\u202f; lu par les trancheurs et la plupart des éditeurs de maillage',

  // Le peigne de courbure, sur la pièce et sur la feuille 2D.
  'comb.name': 'Peigne de courbure',
  'comb.info.what': 'Montre à quel point chaque arête se courbe, tout au long de son tracé\u00a0: une dent perpendiculaire à l’arête, d’autant plus longue que la courbure est forte à cet endroit, et une ligne reliant les pointes, l’espace entre les deux étant légèrement teinté.',
  'comb.info.onSheet': 'Il suit les arêtes de la feuille — la coupe d’une section, les contours détectés d’une image, le contour d’une ombre — ainsi que chaque arc, cercle et spline qui y est ajusté, chacun dans sa couleur.',
  'comb.info.onPart': 'Il suit chaque section sur la pièce et les courbes ajustées sur sa feuille, dans la couleur de la section\u202f; l’espace de travail Mesure 2D montre le même peigne avec la valeur mesurée sous le curseur.',
  'comb.info.teeth': 'Un tronçon droit n’a pas de dents. Un arc a des dents toutes de même longueur — un congé vraiment circulaire donne une ligne régulière aux pointes — et un raccordement qui n’est pas un arc a des dents qui s’allongent et raccourcissent. Les dents commencent là où le plat devient arrondi\u202f; elles se dressent du côté opposé au centre de la courbure\u00a0: là où elles changent de côté, l’arête tourne dans l’autre sens.',
  'comb.info.smoothing': 'Une arête scannée ou détectée est bruitée d’un point à l’autre\u202f; elle est donc lue après lissage sur la longueur <b>Lissage</b>\u00a0: plus elle est grande, plus le résultat est calme\u202f; plus elle est petite, mieux il suit les petits arrondis. Le lissage transforme un changement brusque — un plat rejoignant un arc tangent — en une rampe d’à peu près cette longueur, le vrai changement se trouvant en son milieu\u202f; une rampe nettement plus longue est le raccordement lui-même. Le rayon d’un arrondi est lu correctement quel que soit le lissage, tant que l’arrondi est plus long que celui-ci. Les courbes ajustées et le contour d’une ombre sont exacts et ne sont pas lissés.',
  'comb.info.length': '<b>Longueur</b> règle l’échelle des dents. Les dents trop longues pour être dessinées — à un angle vif — sont raccourcies et dessinées plus pâles.',
  'comb.smoothing': 'Lissage',
  'comb.smoothing.hint': 'Longueur du tronçon d’arête scannée ou détectée sur laquelle chaque valeur est lissée. Les courbes ajustées sont exactes et ne sont pas lissées.',
  'comb.length': 'Longueur',
  'comb.length.title': 'Dents à {scale}× leur longueur par défaut',
} satisfies Translation<typeof en>
