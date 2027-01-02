// SPDX-License-Identifier: AGPL-3.0-only
// Épaisseur de paroi : son panneau, sa carte et ses repères.

import type en from '../en/thickness'
import type { Translation } from '../../i18n'

export default {
  // ---- Le modèle ----------------------------------------------------------
  'thickness.model': 'Modèle',
  'thickness.model.info.title': 'Le scan',
  'thickness.model.info.part': 'La pièce telle que scannée — un <b>STL</b>, <b>PLY</b> ou <b>OBJ</b> en millimètres. Rien d’autre n’est nécessaire ici\u00a0: l’épaisseur de paroi est une propriété de la pièce elle-même, il n’y a donc ni modèle de référence ni étape d’alignement.',
  'thickness.model.info.drop': 'Déposez-la n’importe où dans la fenêtre. Rien n’est envoyé en ligne.',

  // ---- Ce que cherche la mesure -------------------------------------------
  'thickness.measurement': 'Mesure',
  'thickness.method': 'Méthode',
  'thickness.method.info.title': 'Comment l’épaisseur est mesurée',
  'thickness.method.info.ray': '<b>Rayon le long de la normale</b> lance en chaque point un rayon droit dans la matière et relève la distance qu’il parcourt avant de ressortir de l’autre côté. C’est simple, et c’est ce que la plupart des outils entendent par épaisseur de paroi.',
  'thickness.method.info.sphere': '<b>Sphère dans la paroi</b> place une sphère à mi-chemin de ce rayon et l’agrandit jusqu’à ce qu’elle touche. Sa valeur ne peut jamais dépasser celle du rayon et lui est le plus souvent inférieure, car elle n’est pas liée à la direction du rayon\u00a0: elle mesure un coin perpendiculairement à son épaisseur, et la largeur d’un bloc plutôt que la diagonale que vise son angle.',
  'thickness.method.info.neither': 'Aucune des deux n’est fausse — le rayon répond à «\u00a0quelle distance à traverser ici\u00a0», la sphère à «\u00a0combien de matière y a-t-il réellement\u00a0».',
  'thickness.method.ray': 'Rayon le long de la normale',
  'thickness.method.sphere': 'Sphère dans la paroi',
  'thickness.max': 'Épaisseur max.',
  'thickness.max.hint.stop': 'Là où s’arrête la recherche. Rien de plus épais n’est mesuré.',
  'thickness.max.hint.unmeasured': 'Un point sans rien derrière lui dans cette distance est laissé non mesuré plutôt que signalé\u202f; un rayon qui s’échappe par un bord ouvert n’est ainsi pas rapporté comme une paroi de la longueur de la pièce.',
  'thickness.rays': 'Rayons',
  'thickness.rays.info.single': 'Un rayon unique le long de la normale mesure la paroi d’équerre avec la surface, ce qui donne une valeur trop élevée partout où celle-ci n’est pas parallèle à la surface située derrière — un chanfrein, une nervure en dépouille, l’intérieur d’un angle.',
  'thickness.rays.info.cone': 'Répartir des rayons supplémentaires dans un cône autour de la normale et garder le plus court donne la vraie traversée. Davantage de rayons allonge le temps de mesure.',
  'thickness.rays.single': 'Rayon unique — rapide',
  'thickness.rays.six': 'Cône de 6 rayons — plus précis',
  'thickness.rays.twelve': 'Cône de 12 rayons — le plus précis',
  'thickness.cone.angle': 'Angle d’ouverture max.',
  'thickness.cone.angle.hint': 'Jusqu’à quel angle de la normale le cône de rayons peut chercher un chemin plus court à travers la paroi.',
  'thickness.facing': 'La surface opposée doit faire face',
  'thickness.facing.info.rib': 'Une surface presque parallèle au rayon est une nervure que le rayon longe, ou le bord d’un scan ouvert — pas l’autre côté d’une paroi.',
  'thickness.facing.info.on': 'Avec cette option, un tel impact est ignoré et la recherche continue derrière lui\u202f; la paroi indiquée est donc celle que trouverait un pied à coulisse.',
  'thickness.facing.normals': 'Écart max. des normales',
  'thickness.facing.normals.hint': 'De combien la surface touchée par un rayon peut s’écarter d’un face-à-face exact et compter encore comme l’autre côté de la paroi. Tout ce qui va au-delà est ignoré.',
  'thickness.measure': 'Mesurer l’épaisseur de paroi',
  'thickness.measure.again': 'Mesurer à nouveau',
  'thickness.measuring': 'Mesure en cours…',
  'thickness.measure.hint': 'Tout ce qui précède détermine la recherche\u00a0: après une modification, il faut donc mesurer à nouveau.',

  // ---- Comment lire le résultat -------------------------------------------
  'thickness.scale': 'Échelle de couleurs',
  'thickness.scale.info.colours': 'Le rouge est mince, le bleu est épais. Par défaut, les deux extrémités suivent la plage de cette pièce\u00a0: la première carte que vous voyez utilise donc toute la gamme de couleurs pour les parois réellement trouvées.',
  'thickness.scale.info.caps': 'Tout ce qui dépasse l’une des extrémités est dessiné dans une teinte sombre, pour qu’une paroi hors de l’échelle ne puisse pas être confondue avec une paroi située exactement à sa limite.',
  'thickness.scale.info.repaint': 'Déplacer les extrémités ne fait que recolorer — rien n’est mesuré à nouveau, et rien ne change plus haut.',
  'thickness.scale.low': 'Extrémité mince',
  'thickness.scale.low.hint': 'L’épaisseur de paroi au bas de l’échelle — l’extrémité rouge. Tout ce qui est plus mince est dessiné en rouge foncé.',
  'thickness.scale.high': 'Extrémité épaisse',
  'thickness.scale.high.hint': 'L’épaisseur de paroi en haut de l’échelle — l’extrémité bleue. Tout ce qui est plus épais est dessiné en bleu foncé.',
  'thickness.min': 'Paroi minimale',
  'thickness.limit': 'Plus mince que',
  'thickness.limit.hint.wall': 'Le seuil d’épaisseur de la valeur <b>sous {limit}</b>, affichée au bas de l’échelle.',
  'thickness.limit.hint.tally': 'C’est un simple décompte, qui ne change pas les couleurs. Réglez l’extrémité mince de l’échelle sur la même valeur si vous voulez que la carte elle-même le signale.',

  // ---- Ce que dit la ligne d’état -------------------------------------------
  'thickness.status.measuring': 'Mesure de l’épaisseur de paroi…',
  'thickness.status.measured': 'Épaisseur de paroi mesurée.',

  // ---- La vue 3D et la légende -----------------------------------------------
  'thickness.app.legend.min': 'min',
  'thickness.app.legend.max': 'max',
  'thickness.app.legend.mean': 'moyenne',
  'thickness.app.legend.sigma': 'sigma',
  'thickness.app.legend.under': 'sous {limit}',
  'thickness.app.legend.thin': 'pts minces',
  'thickness.app.legend.measured': 'mesurés',
  // La page d’accueil, sans scan chargé.
  'thickness.app.start.title': 'Épaisseur de paroi',
  'thickness.app.start.blurb': 'Chargez un scan et mesurez l’épaisseur de ses parois, partout à la fois. Ni modèle de référence, ni alignement. STL, PLY, OBJ, 3MF, GLB ou STEP, en millimètres — tout reste dans ce navigateur.',
  'thickness.app.chip.ready': 'Pièce chargée — mesurez son épaisseur de paroi dans le panneau',
} satisfies Translation<typeof en>
