// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/shell'
import type { Translation } from '../../i18n'

// Le cadre de chaque espace de travail : la barre supérieure, la barre d’affichage, la ligne d’état et ce qui est dessiné par-dessus la vue.
export default {
  // ---- La barre supérieure ----------------------------------------------------
  /** Sous le nom, en capitales. */
  'shell.brand.caption': 'CNC Kitchen · Analyse de scans 3D',
  'shell.source.title': 'Code source (AGPL-3.0-only) sur GitHub',
  'shell.source.title.core': 'Code source du noyau open source (AGPL-3.0-only) sur GitHub',

  // Les onglets des espaces de travail : le nom (affiché en capitales) et,
  // dans l’infobulle, à quoi sert l’espace.
  'shell.tab.elements': 'Mesure 3D',
  'shell.tab.elements.title': 'Ajuster des sphères, des cylindres et des plans, et mesurer entre eux',
  'shell.tab.deviation': 'Écart de surface',
  'shell.tab.deviation.title': 'Ajuster au mieux le scan sur une pièce nominale et cartographier la différence',
  'shell.tab.thickness': 'Épaisseur de paroi',
  'shell.tab.thickness.title': 'Cartographier l’épaisseur de paroi de la pièce elle-même — sans référence',
  'shell.tab.flat': 'Mesure 2D',
  'shell.tab.flat.title': 'Mesurer une numérisation à plat comme avec un microscope de mesure',

  // Le nom du projet, saisi sur place.
  'shell.project.name': 'Nom du projet',
  'shell.project.placeholder': 'Projet sans titre',
  'shell.project.title': 'Le nom du projet — celui sous lequel «\u00a0Enregistrer le projet\u00a0» l’enregistre et d’après lequel chaque export est nommé.',
  'shell.project.title.unnamed': 'Le nom du projet — celui sous lequel «\u00a0Enregistrer le projet\u00a0» l’enregistre et d’après lequel chaque export est nommé. Sans nom, c’est celui du scan ou de l’image qu’il contient qui sert.',
  'shell.project.title.fallback': 'Le nom du projet — celui sous lequel «\u00a0Enregistrer le projet\u00a0» l’enregistre et d’après lequel chaque export est nommé. Sans nom, c’est «\u00a0{name}\u00a0» qui sert.',

  // L’étiquette de la pièce : ses nombres sous son nom.
  'shell.part.counts': '{triangles} triangles · {vertices} sommets',

  // Un fichier déposé que l’application ne lit pas.
  'shell.load.textureAlone': '{file} fait partie d’un scan texturé — ouvrez-le avec son OBJ (sélectionnez ensemble l’OBJ, le .mtl et l’image).',
  'shell.load.unsupported': 'Type de fichier non pris en charge — utilisez un projet .{extension}, STL, PLY, OBJ, 3MF, GLB, STEP, PNG, JPEG ou PDF.',
  'shell.load.modelsOnly': 'Cet outil ouvre un modèle 3D\u00a0: STL, PLY, OBJ, 3MF, GLB ou STEP.',

  // L’état de l’agent, tant que la connexion à l’agent est active.
  'shell.agent.chip': { $by: 'status', connected: 'Agent\u00a0: connecté', refused: 'Agent\u00a0: refusé', other: 'Agent\u00a0: en attente' },
  'shell.agent.status': { $by: 'status', off: 'Désactivé', waiting: 'En attente de l’agent', connected: 'Connecté à l’agent', refused: 'Refusé par l’agent', other: 'Désactivé' },
  'shell.agent.title': '{status}. Paramètres → Agents.',
  'shell.agent.title.detail': '{status} — {detail}. Paramètres → Agents.',

  // Si le projet contient des modifications non enregistrées, et ce que sont les points de restauration.
  'shell.save.dirty': 'Modifications non enregistrées',
  'shell.save.clean': 'Aucune modification non enregistrée',
  'shell.save.localOnly': 'Les points de restauration sont conservés uniquement dans ce navigateur.',
  'shell.save.note': 'Les points de restauration et les fichiers de projet contiennent le travail terminé\u202f; achevez les tracés en cours avant de quitter. «\u00a0Enregistrer le projet\u00a0» télécharge une copie transportable.',

  // Les boutons du projet. <p>…</p> est la partie du libellé qui disparaît
  // quand la barre manque de place.
  'shell.project.new': 'Nouveau<p> projet</p>',
  'shell.project.new.title': 'Commencer un nouveau projet\u00a0: le scan, la référence et l’image sont fermés, toutes les mesures et le travail de chaque espace sont supprimés, le nom est retiré — après confirmation s’il y a des modifications non enregistrées',
  'shell.project.save': 'Enregistrer<p> le projet</p>',
  'shell.project.save.title': 'Enregistrer le scan, la référence, l’image et toutes les mesures dans un seul fichier .{extension}',
  'shell.project.load': 'Ouvrir<p> un projet</p>',
  'shell.project.load.title': 'Ouvrir un projet .{extension} — ou un simple scan ou une image pour repartir de zéro',
  'shell.settings': 'Paramètres',
  'shell.settings.title': 'Thème de l’interface, mode de couleur, commandes de la souris, épaisseur des lignes et conseils guidés',

  // ---- Le bandeau sous la barre : un point de restauration laissé par une autre page
  'shell.recovery.label': 'Récupération locale du projet',
  'shell.recovery.available': 'Un point de restauration local est disponible.',
  'shell.recovery.checkpoint': 'Point de restauration',
  'shell.recovery.discard': 'Supprimer le point de restauration',

  // ---- Le bandeau sous la barre : le connecteur de l’application d’IA est trop ancien
  'shell.connector.label': 'Connecteur ScanRuler obsolète',
  'shell.connector.old': '<b>Votre connecteur ScanRuler n’est plus à jour.</b> Votre application d’IA a lancé scanruler-mcp {version}\u202f; cette version de ScanRuler exige {wants} ou plus récent, et certaines demandes de l’agent risquent donc de ne pas fonctionner.',
  'shell.connector.old.unknown': '<b>Votre connecteur ScanRuler n’est plus à jour.</b> Votre application d’IA a lancé une version de scanruler-mcp antérieure à {wants}\u202f; cette version de ScanRuler exige {wants} ou plus récent, et certaines demandes de l’agent risquent donc de ne pas fonctionner.',
  'shell.connector.ask': '<b>Le plus simple\u00a0: demandez à votre agent d’IA.</b> Collez ceci dans sa conversation\u00a0:',
  'shell.connector.byHand': '<b>Ou à la main\u00a0:</b> remplacez le réglage ScanRuler de l’application par celui ci-dessous, puis <b>quittez complètement l’application</b> (pas seulement sa fenêtre) <b>et rouvrez-la</b>. Si plusieurs applications d’IA sont ouvertes, l’ancien connecteur est peut-être celui d’une autre — une application restée ouverte en arrière-plan garde la connexion pour toutes\u00a0: quittez-la.',
  /** Avant la ligne à copier de chaque application : « Claude Code — … ». */
  'shell.connector.step': '<b>{app}</b> — {how}\u00a0:',
  'shell.connector.how.terminal': 'à exécuter dans un terminal',
  'shell.connector.how.config': 'dans Settings → Developer → Edit Config, remplacez "scanruler-mcp" dans l’entrée scanruler par "scanruler-mcp@latest", pour que la ligne devienne',
  'shell.connector.hide': 'Masquer',
  'shell.copy': 'Copier',

  // ---- L’avertissement avant la première activation de la connexion à l’agent ----
  'shell.agentData.title': 'Vos données ne resteront plus sur cet ordinateur',
  'shell.agentData.what': 'Sans agent, tout reste dans ce navigateur. Avec un agent connecté, ce que l’agent lit — mesures, rapports, images de la pièce, noms de fichiers, notes et tout fichier qu’il ouvre lui-même — est traité par l’agent et par le modèle d’IA sur lequel il repose. <b>À moins que ce modèle ne s’exécute sur cet ordinateur, tout cela est transmis au fournisseur du modèle</b>, selon les conditions de ce fournisseur.',
  'shell.agentData.own': 'ScanRuler lui-même n’envoie rien nulle part\u00a0: la connexion n’atteint que le programme auxiliaire de l’agent sur cet ordinateur. Ne connectez pas d’agent pendant que vous travaillez sur des pièces que vous n’avez pas le droit de partager avec son fournisseur.',
  'shell.agentData.once': 'Demandé une seule fois dans ce navigateur. Paramètres → Agents permet de couper la connexion à tout moment.',
  'shell.agentData.connect': 'Connecter l’agent',

  // ---- La barre d’affichage : ce qui est montré, et comment -----------------------
  'shell.view.scan': 'Scan',
  'shell.view.scan.title': 'Afficher ou masquer le scan. Son mode de tracé se règle dans le menu au-dessus du bouton',
  'shell.view.scan.none': 'Chargez d’abord un scan',
  'shell.view.transparent': 'Transparent',
  'shell.view.scan.transparent.title': 'Dessiner le scan en transparence — ce qui se trouve à l’intérieur, les éléments ajustés et les valeurs épinglées apparaissent au lieu d’être cachés par la surface devant eux',
  'shell.view.mesh': 'Maillage',
  'shell.view.scan.mesh.title': 'Dessiner les arêtes des triangles sur le scan, pour voir sa finesse et ses zones irrégulières. Les arêtes restent des lignes tant qu’il y a de la place entre elles\u00a0: de loin, quand les triangles sont plus petits qu’un pixel, elles se fondent en une ombre sur la pièce au lieu de la noircir',
  'shell.view.backfaces': 'Faces arrière',
  'shell.view.scan.backfaces.title': 'Colorer l’envers de chaque triangle — les trous du scan et les normales inversées ne passent plus pour de la matière',
  'shell.view.colours': 'Couleurs',
  'shell.view.scan.colours.title': 'Afficher le scan dans les couleurs de sa capture — sa texture — ou uni, dans la couleur de scan de la vue. Les cartes et les teintes se dessinent par-dessus dans les deux cas',
  'shell.view.reference': 'Référence',
  'shell.view.reference.title': 'Afficher ou masquer la référence — dans le scan, elle apparaît en fantôme\u202f; le scan masqué, elle est pleine, ce qui permet de vérifier que c’est la bonne pièce',
  'shell.view.reference.none': 'Chargez d’abord la référence',
  'shell.view.reference.split': 'En vue partagée, la référence a sa propre vue 3D',
  'shell.view.reference.ghost': 'Tant que le scan est affiché, la référence à l’intérieur apparaît en fantôme — masquez le scan ou partagez la vue pour régler ceci',
  'shell.view.reference.transparent.title': 'Dessiner la référence en transparence lorsqu’elle est pleine',
  'shell.view.reference.mesh.title': 'Dessiner les arêtes des triangles sur la référence — la finesse d’export du modèle',
  'shell.view.reference.backfaces.title': 'Colorer l’envers de chaque triangle de la référence lorsqu’elle est pleine — les trous et les normales inversées du modèle ne passent plus pour de la matière',
  'shell.view.elements': 'Éléments',
  'shell.view.elements.title': 'Afficher les éléments, les cotes et les sections sur la pièce, ou tout masquer — l’œil de chacun dans la liste reste tel quel',
  'shell.view.elements.none': 'Rien n’a encore été mesuré — ajustez un élément ou coupez une section pour les voir ici',
  'shell.view.labels': 'Étiquettes',
  'shell.view.labels.title': 'Afficher les noms et les valeurs sur la pièce. Les éléments ajustés, les sections et les lignes de cote restent dans tous les cas',
  'shell.view.surfaces': 'Surfaces',
  'shell.view.surfaces.title': 'Colorer le scan là où chaque élément a été ajusté, dans la couleur de l’élément — pour voir sur quelle surface il a été mesuré. Sinon, seul l’élément est dessiné sur le scan nu',
  'shell.view.split': 'Vue partagée',
  'shell.view.split.title': 'Afficher le scan et la référence dans deux vues 3D qui tournent, se déplacent et zooment ensemble',
  'shell.view.split.none': 'Chargez le scan et la référence pour les comparer côte à côte',
  'shell.view.plot': 'Carte de couleurs',
  'shell.view.plot.title': 'Peindre l’écart mesuré sur le scan. Sinon, il ne reste que la surface nue — aucune mesure n’est perdue, et les chiffres, les valeurs mesurées et les repères l’indiquent toujours.',
  'shell.view.plot.none': 'Rien n’a encore été mesuré — la carte de couleurs apparaît avec la mesure de l’écart',
  'shell.view.onReference': 'Sur la référence',
  'shell.view.onReference.running': 'Sur la référence…',
  'shell.view.onReference.title': 'Peindre la carte sur la référence au lieu du scan\u00a0: la référence est colorée selon sa distance au scan. Cela montre la matière de la référence que le scan n’a pas, et du gris là où aucun scan ne se trouve derrière la référence.',
  'shell.view.onReference.none': 'Rien n’a encore été mesuré — la carte sur la référence apparaît avec la mesure de l’écart',
  'shell.view.section': 'Section',
  'shell.view.section.title': 'Ouvrir les pièces le long d’un plan pour regarder à l’intérieur — le scan, la référence et tout ce qui y est mesuré. Les pièces fermées sont refermées à la coupe\u202f; un scan ouvert reste une coque. Faites glisser le plan avec la flèche, inclinez-le avec les anneaux',

  // Le bouton d’une pièce dans la barre d’affichage. {part} est son libellé.
  'shell.partKey.changed': 'réglage modifié dans son menu',
  'shell.partKey.menu': '{part}\u00a0: mode de tracé',

  // Le bouton de projection dans le coin de la vue 3D.
  'shell.projection.perspective': 'Vue en perspective',
  'shell.projection.orthographic': 'Vue orthographique',
  'shell.projection.perspective.title': 'Vue en perspective — cliquez pour passer en projection parallèle (orthographique), mieux adaptée à la mesure',
  'shell.projection.orthographic.title': 'Vue parallèle (orthographique) — cliquez pour passer en perspective',

  // Une partie du panneau repliée derrière son titre. {title} est le titre.
  'shell.fold.open': 'Déplier\u00a0: {title}',
  'shell.fold.close': 'Replier\u00a0: {title}',

  // ---- La vue 3D ------------------------------------------------------------------
  // Clic droit sur le repère d’axes du coin.
  'shell.gizmo.menu': 'Référence XYZ',
  'shell.gizmo.axes': 'Axes au point zéro',
  'shell.gizmo.planes': 'Plans XYZ au point zéro',
  // Le navigateur a refusé WebGL.
  'shell.webgl.title': 'La vue 3D n’a pas pu démarrer.',
  'shell.webgl.why': 'Cet outil dessine tout avec WebGL, et votre navigateur a refusé de créer un contexte WebGL. En général, cela signifie que l’accélération matérielle est désactivée ou que le pilote graphique est sur liste de blocage.',
  'shell.webgl.try': 'Dans Firefox, vérifiez <i>Paramètres → Général → Performances → Utiliser l’accélération graphique matérielle si disponible</i> (et que <code>webgl.disabled</code> vaut <code>false</code> dans <code>about:config</code>), puis rechargez la page. Si cela ne suffit pas, essayez un autre navigateur — rien n’est envoyé dans aucun cas, tout le traitement reste sur votre machine.',
  // Le champ numérique d’une poignée que l’on fait glisser dans la vue 3D.
  'shell.grip.field': 'La valeur que cette poignée fait varier — saisissez un nombre et appuyez sur Entrée\u202f; Esc ferme le champ',

  // ---- Au milieu de la vue 3D pendant le travail (en capitales) ----------------------
  'shell.busy.loading': 'CHARGEMENT…',
  'shell.busy.fitting': 'AJUSTEMENT…',
  'shell.busy.aligning': 'ALIGNEMENT…',
  'shell.busy.volume': 'RECHERCHE DES ERREURS DE VOLUME…',
  'shell.busy.measuring': 'MESURE…',
  'shell.busy.reading': 'LECTURE…',
  'shell.busy.searching': 'RECHERCHE…',

  // ---- La ligne d’état ----------------------------------------------------------------
  // Le mot du voyant, en capitales.
  'shell.strip.ready': 'PRÊT',
  'shell.strip.error': 'ERREUR',
  'shell.strip.working': 'EN COURS',
  'shell.strip.working.percent': 'EN COURS {percent}\u00a0%',
  // Ce qui a été mesuré, en capitales : éléments ajustés et cotes.
  'shell.strip.tally': 'ÉLÉMENTS <b>{done}</b> · COTES <b>{dims}</b>',
  'shell.strip.tally.partial': 'ÉLÉMENTS <b>{done}</b> sur {total} · COTES <b>{dims}</b>',
  // Ce que l’outil est en train de faire.
  'shell.strip.loadingReference': 'Chargement de la référence',
  'shell.strip.loadingImage': 'Chargement de l’image',
  'shell.strip.fitting': 'Ajustement des éléments',
  'shell.strip.aligning': 'Alignement du scan',
  'shell.strip.mapping': 'Mesure de l’écart',
  'shell.strip.volume': 'Recherche des erreurs de volume',
  'shell.strip.thickness': 'Mesure de l’épaisseur de paroi',
  'shell.strip.edges': 'Détection des contours de l’image',
  'shell.strip.imprint': 'MENTIONS LÉGALES',
  /** En allemand dans toutes les langues : ce sont les noms légaux des deux pages. */
  'shell.strip.imprint.title': 'Impressum & Datenschutzerklärung',
  // <l>…</l> est la partie qui disparaît quand la ligne manque de place.
  'shell.strip.local': 'LOCAL UNIQUEMENT<l> · VOS FICHIERS NE QUITTENT JAMAIS VOTRE NAVIGATEUR</l>',
  'shell.strip.agent': 'AGENT CONNECTÉ<l> · CE QU’IL LIT EST TRANSMIS À SON MODÈLE D’IA</l>',
} satisfies Translation<typeof en>
