// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/toolsA'
import type { Translation } from '../../../../src/i18n'

// Die Werkzeuge, erste Hälfte: Boolesche Operation, Schneiden, Markierte
// löschen, Verdichten, Normalen umkehren, Löcher füllen, Inseln entfernen,
// Magisch verlängern, Spiegeln.
export default {
  // ---- Boolesche Operation --------------------------------------------------
  'mesh.boolean.name': 'Boolesche Operation',
  'mesh.boolean.info.title': 'Boolesche Operation mit einem Körper',
  'mesh.boolean.info.what':
    'Das Netz und ein Volumenkörper werden eins: Der Körper wird vom Netz <b>abgezogen</b>, ihm <b>hinzugefügt</b>, oder beide werden auf das beschnitten, was sie gemeinsam haben (<b>Schnittmenge</b>). Jeder angebotene Körper wird auf dem Bauteil gezeichnet, solange das Werkzeug aktiv ist, und scheint schwach hindurch, sodass seine ganze Länge zu sehen ist. Beim Öffnen des Werkzeugs ist nichts ausgewählt — klick jeden an, den du verwenden willst, oder hake ihn in der Liste an (<b>Alle auswählen</b> nimmt jeden); ein weiterer Klick nimmt ihn wieder heraus. Die ausgewählten nehmen die Farbe dessen an, was mit ihnen geschieht — rot, was wegfällt, grün, was hinzukommt, blau, was bleibt. Mehrere gehen als einer, als ihre Vereinigung: jede Bohrung eines Flanschs in einem Schritt herausgenommen, das Bauteil auf das beschnitten, was eine von zwei Boxen umschließt. Ist die Operation ausgeführt, wird das Werkzeug weggelegt.',
  'mesh.boolean.info.solids':
    'Die Körper sind die Zylinder, Kegel und Kugeln aus 3D-Messen — jeder so, wie er dort gezeichnet wird, mit seinem <b>Angenommenen Ø</b> und so weit verlängert, wie er dort verlängert wurde — sowie die im Arbeitsbereich Reverse engineer modellierten Körper. Eine Bohrung, deren Grund der Scanner nicht sehen konnte und die die Scansoftware auf halber Tiefe verschlossen hat, wird so herausgeschnitten, wie sie gefertigt wurde: Pass einen Zylinder in die Wand ein, die der Scan zeigt, verlängere ihn nach unten über den Bohrungsgrund hinaus und nach oben durch die Oberfläche, und zieh ihn hier ab — gib ihm den Konstruktions-Ø der Bohrung als Angenommenen Ø, wenn sie damit herauskommen soll.',
  'mesh.boolean.info.closed':
    'Eine boolesche Operation braucht ein geschlossenes Netz: Schließ seine Löcher zuerst mit <b>Löcher füllen</b>. Die Fläche, die der Körper mitbringt — Wand und Grund einer Bohrung —, hat keinen Scan unter sich und ist in der Ansicht <b>Abweichung</b> grau. <b>Strg+Z</b> holt das Netz zurück.',
  'mesh.boolean.op': 'Boolesche Operation',
  'mesh.boolean.op.subtract': 'Abziehen',
  'mesh.boolean.op.subtract.title': 'Den Körper aus dem Netz herausnehmen — eine Bohrung, mit dem in ihr modellierten Zylinder ausgeschnitten',
  'mesh.boolean.op.add': 'Hinzufügen',
  'mesh.boolean.op.add.title': 'Den Körper dem Netz hinzufügen — ein Zapfen, der dem Scan fehlt, wieder angesetzt',
  'mesh.boolean.op.intersect': 'Schnittmenge',
  'mesh.boolean.op.intersect.title': 'Nur behalten, was Netz und Körper gemeinsam haben — das Bauteil auf eine Box beschnitten',
  'mesh.boolean.selectAll': 'Alle auswählen',
  'mesh.boolean.selectAll.title': 'Jeden angebotenen Körper auswählen, damit sie als einer gehen',
  'mesh.boolean.selectNone': 'Alle abwählen',
  'mesh.boolean.selectNone.title': 'Jeden Körper aus der Auswahl nehmen',
  'mesh.boolean.solids': 'Körper',
  'mesh.boolean.pick.none': {
    one: 'Der Körper ist auf dem Bauteil gezeichnet — klick ihn an, um ihn zu verwenden.',
    other: 'Die {n} Körper sind auf dem Bauteil gezeichnet — klick die an, die du verwenden willst.',
  },
  'mesh.boolean.pick.only': 'Der Körper ist ausgewählt — ein Klick auf dem Bauteil nimmt ihn wieder heraus.',
  'mesh.boolean.pick.some': {
    one: '{n} von {of} ausgewählt — ein Klick auf dem Bauteil wählt einen weiteren aus oder nimmt einen heraus.',
    other: '{n} von {of} ausgewählt, als einer — ein Klick auf dem Bauteil wählt einen weiteren aus oder nimmt einen heraus.',
  },
  'mesh.boolean.noSolid':
    'Pass in 3D-Messen einen Zylinder, einen Kegel oder eine Kugel ein, oder modelliere einen Körper im Arbeitsbereich Reverse engineer. Für eine Bohrung passt du einen Zylinder in ihre Wand ein und verlängerst ihn nach unten über den Grund hinaus und nach oben durch die Oberfläche.',
  'mesh.boolean.closed.looking': 'Prüfe, ob das Netz geschlossen ist …',
  'mesh.boolean.closed.warn': '⚠ Das Netz ist nicht geschlossen — {edges}. Eine boolesche Operation braucht ein geschlossenes Netz: Schließ es zuerst mit „Löcher füllen“.',
  'mesh.boolean.closed.yes': 'Das Netz ist geschlossen.',
  'mesh.boolean.working': 'Arbeite …',
  'mesh.boolean.run': 'Operation ausführen',

  // Was ein Netz offen hält, nach „Das Netz ist nicht geschlossen —“.
  'mesh.boolean.edges.open': { one: '{n} offene Kante', other: '{n} offene Kanten' },
  'mesh.boolean.edges.shared': { one: '{n} Kante, die zu mehr als zwei Dreiecken gehört', other: '{n} Kanten, die zu mehr als zwei Dreiecken gehören' },
  'mesh.boolean.edges.both': '{open} und {shared}',

  // Warum eine boolesche Operation nicht gelang.
  'mesh.boolean.error.notClosed': 'Das Netz ist nicht geschlossen — {edges}. Eine boolesche Operation braucht ein geschlossenes Netz: Schließ seine Löcher zuerst mit „Löcher füllen“.',
  'mesh.boolean.error.unreadable':
    'Das Netz ließ sich nicht als geschlossener Körper lesen ({why}) — vielleicht kreuzen sich seine Dreiecke. „Löcher füllen“ und „Glätten“ können helfen, ebenso ein Schnitt, der eine beschädigte Stelle abnimmt.',
  'mesh.boolean.error.unreadable.status': 'Das Netz ließ sich nicht als geschlossener Körper lesen ({why}).',
  'mesh.boolean.error.solidOpen': {
    $by: 'named',
    no: 'Der Körper ergab kein geschlossenes Netz — ist er ein Volumenkörper und keine Fläche?',
    other: '{who} ergab kein geschlossenes Netz — ist das ein Volumenkörper und keine Fläche?',
  },
  'mesh.boolean.error.failed': 'Die boolesche Operation ist fehlgeschlagen ({why}).',
  'mesh.boolean.error.noOverlap': 'Körper und Netz überschneiden sich nicht — es bliebe nichts übrig.',
  'mesh.boolean.error.nothingLeft': 'Vom Netz bliebe nichts übrig.',
  'mesh.boolean.error.names': '{first} und {last}',
  'mesh.boolean.error.sealed': {
    0: 'Der Körper liegt ganz im Inneren des Netzes — ihn abzuziehen würde einen Hohlraum im Bauteil einschließen, kein Loch öffnen. Führe sein Ende zuerst durch die Oberfläche hinaus.',
    one: '{who} liegt ganz im Inneren des Netzes — das abzuziehen würde einen Hohlraum im Bauteil einschließen, kein Loch öffnen. Führe das Ende zuerst durch die Oberfläche hinaus.',
    other: '{who} liegen ganz im Inneren des Netzes — sie abzuziehen würde einen Hohlraum im Bauteil einschließen, kein Loch öffnen. Führe ihre Enden zuerst durch die Oberfläche hinaus.',
  },
  'mesh.boolean.error.misses': {
    0: 'Der Körper erreicht das Netz nicht — es gibt nichts abzuziehen.',
    one: '{who} erreicht das Netz nicht — es gibt nichts abzuziehen.',
    other: '{who} erreichen das Netz nicht — es gibt nichts abzuziehen.',
  },
  'mesh.boolean.error.inside': {
    0: 'Der Körper liegt ganz im Inneren des Netzes — es gibt nichts hinzuzufügen.',
    one: '{who} liegt ganz im Inneren des Netzes — es gibt nichts hinzuzufügen.',
    other: '{who} liegen ganz im Inneren des Netzes — es gibt nichts hinzuzufügen.',
  },

  // ---- Schneiden -------------------------------------------------------------
  'mesh.cut.name': 'Schneiden',
  'mesh.cut.info.title': 'Den Scan schneiden',
  'mesh.cut.info.what':
    'Der Scan wird mit einer Ebene geschnitten und eine Seite abgenommen: der Drehteller oder der Tisch, auf dem das Bauteil stand, ein ebener Boden für ein Bauteil, das gedruckt werden soll, eine Hälfte eines Bauteils, um sie für sich zu modellieren. Solange das Werkzeug aktiv ist, wird das Bauteil dort geschnitten gezeigt, wo die Ebene liegt — die Seite, die wegfällt, schon abgenommen und der Schnitt so verschlossen, wie er verschlossen wird.',
  'mesh.cut.info.plane':
    'Die Ebene liegt quer zu einer der <b>Koordinatenebenen</b> des Scans — nach einer Ausrichtung an Bezügen sind es die der Bezüge, sodass <b>Z</b> 0 die Fläche ist, auf der das Bauteil aufgesetzt wurde, und <b>Z</b> 0,5 eine halbe Einheit darüber — oder quer zu einem <b>Element</b> mit einer Richtung: der Normalen einer Ebene, der Achse eines Zylinders, eines Kegels oder einer Linie. Sie beginnt in der Mitte des Bauteils; tippe ein, wo sie liegen soll.',
  'mesh.cut.info.cap':
    '<b>Eben verschließen</b> füllt die Schnittfläche überall dort, wo die Ebene ganz um das Bauteil herumläuft, sodass ein geschlossenes Bauteil geschlossen bleibt. Wo der Scan quer zur Ebene offen ist, bleibt der Rand offen, und das Ergebnis sagt es. Geschnitten wird die bearbeitete Kopie; <b>Strg+Z</b> macht es rückgängig.',
  'mesh.cut.across': 'Schneiden quer zu',
  'mesh.cut.offset': 'Versatz',
  'mesh.cut.offset.hint.axis': 'Wo die Ebene liegt: ihre {axis}-Koordinate. Sie beginnt in der Mitte des Bauteils.',
  'mesh.cut.offset.hint.element': 'Wie weit die Ebene entlang der Richtung des Elements von dessen Mitte verschoben ist. Sie beginnt in der Mitte des Bauteils.',
  'mesh.cut.keep': 'Behalten',
  'mesh.cut.keep.label': 'Seite, die bleibt',
  'mesh.cut.keep.plus.title': 'Die Seite behalten, in die die Richtung zeigt — über der XY-Ebene, außerhalb einer eingepassten Fläche',
  'mesh.cut.keep.minus.title': 'Die andere Seite behalten',
  'mesh.cut.side': 'Seite {sign}',
  'mesh.cut.side.axis': 'Seite {sign}{axis}',
  'mesh.cut.cap': 'Eben verschließen',
  'mesh.cut.cap.info':
    'Das Bauteil mit einer ebenen Fläche verschließen, wo die Ebene ganz um es herumläuft — ein Ring, wo sie eine Bohrung kreuzt, eine Scheibe, wo sie durch volles Material geht. Aus bleibt der Schnitt offen, wie bei einem Scan einer Oberfläche.',
  'mesh.cut.cutting': 'Schneide …',
  'mesh.cut.choose': 'Wähle, wozu quer geschnitten wird.',
  // Was der auf dem Bauteil gezeigte Schnitt bewirkt, unter der Schaltfläche.
  'mesh.cut.outcome.working': 'Berechne den Schnitt …',
  'mesh.cut.outcome.misses': 'Die Ebene verfehlt das Bauteil oder nimmt es ganz weg — schieb sie dorthin, wo das Bauteil geschnitten werden soll.',
  'mesh.cut.outcome.open': 'Das Bauteil wird gezeigt, wie der Schnitt es hinterlässt: offen.',
  'mesh.cut.outcome.closed': 'Das Bauteil wird gezeigt, wie der Schnitt es hinterlässt: eben verschlossen.',
  'mesh.cut.outcome.closed.bridged': 'Das Bauteil wird gezeigt, wie der Schnitt es hinterlässt: eben verschlossen und dabei {holes} im Scan am Schnitt überbrückt.',
  'mesh.cut.holes': { one: '{n} Loch', other: '{n} Löcher' },
  'mesh.cut.outcome.partly': {
    one: 'Der Scan ist quer zur Ebene offen, deshalb bleibt {n} Abschnitt des Schnitts offen — auf dem Bauteil grau gezeichnet.',
    other: 'Der Scan ist quer zur Ebene offen, deshalb bleiben {n} Abschnitte des Schnitts offen — auf dem Bauteil grau gezeichnet.',
  },
  'mesh.cut.outcome.partly.capped': {
    one: 'Der Scan ist quer zur Ebene offen, deshalb bleibt {n} Abschnitt des Schnitts offen — auf dem Bauteil grau gezeichnet; der Rest wird eben verschlossen.',
    other: 'Der Scan ist quer zur Ebene offen, deshalb bleiben {n} Abschnitte des Schnitts offen — auf dem Bauteil grau gezeichnet; der Rest wird eben verschlossen.',
  },
  'mesh.cut.outcome.partly.bridged': {
    one: 'Der Scan ist quer zur Ebene offen, deshalb bleibt {n} Abschnitt des Schnitts offen — auf dem Bauteil grau gezeichnet; der Rest wird eben verschlossen und überbrückt dabei {holes} im Scan am Schnitt.',
    other: 'Der Scan ist quer zur Ebene offen, deshalb bleiben {n} Abschnitte des Schnitts offen — auf dem Bauteil grau gezeichnet; der Rest wird eben verschlossen und überbrückt dabei {holes} im Scan am Schnitt.',
  },
  // Warum ein Schnitt nicht gelang.
  'mesh.cut.error.nothingOff': 'Die Ebene schneidet nichts ab — der ganze Scan liegt auf der Seite, die bleibt.',
  'mesh.cut.error.nothingStays': 'Auf der Seite, die bleibt, liegt nichts vom Scan — wechsle die Seite, die behalten wird.',

  // ---- Markierte löschen -----------------------------------------------------
  'mesh.delete.name': 'Markierte löschen',
  'mesh.delete.info.title': 'Markierte Fläche löschen',
  'mesh.delete.info.what':
    'Was der Scanner gesehen hat und nicht zum Bauteil gehört: die Klemme, die es hielt, die Vorrichtung, in der es saß, ein Stück Tisch, ein Finger. Markiere es auf dem Bauteil mit einem <b>Fenster</b>, einem <b>Pinsel</b> oder einem <b>Lasso</b> — markierte Fläche wird orange — und lösch es. Ein Dreieck fällt weg, wenn alle drei Ecken markiert sind: genau die orange gezeigten Dreiecke.',
  'mesh.delete.info.copy':
    'Gelöscht wird aus der bearbeiteten Kopie. Das Loch, das bleibt, steht offen — schließ es mit <b>Löcher füllen</b>, wenn das Bauteil dort geschlossen sein soll. <b>Strg+Z</b> holt die Fläche zurück.',
  'mesh.delete.escape': 'Die Markierung bleibt, bis sie gelöscht oder aufgehoben wird.',
  'mesh.delete.confirm.label': 'Die markierte Fläche löschen',
  'mesh.delete.confirm': {
    one: 'Die auf dem Bauteil markierte Fläche — <b>{n} Punkt</b> — aus der bearbeiteten Kopie löschen?',
    other: 'Die auf dem Bauteil markierte Fläche — <b>{n} Punkte</b> — aus der bearbeiteten Kopie löschen?',
  },
  'mesh.delete.confirm.undo': 'Strg+Z holt sie zurück.',
  'mesh.delete.keep': 'Behalten',
  'mesh.delete.keep.title': 'Den Scan lassen, wie er ist (Esc)',
  'mesh.delete.confirm.title': 'Die markierte Fläche vom Scan abnehmen (Enter)',
  'mesh.delete.deleting': 'Lösche …',
  'mesh.delete.run': 'Markierte Fläche löschen …',
  'mesh.delete.hint': 'Wähle Fenster, Pinsel oder Lasso und markiere, was weg soll.',

  // ---- Verdichten ------------------------------------------------------------
  'mesh.densify.name': 'Verdichten',
  'mesh.densify.info.title': 'Verdichten',
  'mesh.densify.info.why':
    'Ein aus CAD exportiertes STL besteht aus so wenigen Dreiecken, wie seine Form gerade braucht: Eine ebene Fläche ist ein Fächer langer, dünner Dreiecke von ihren Kanten aus, ohne einen Punkt in ihrem Inneren. Eine Einpassung, eine Segmentierung oder ein Schnitt, die auf dieser Fläche Punkte suchen, finden keine — das Rauschen, das die Prüfungen dort lesen, ist der Knick zwischen den Facetten.',
  'mesh.densify.info.how':
    '<b>Verdichten</b> teilt jede Kante, die länger ist als die Länge unten, in ihrer Mitte, wieder und wieder, bis keine mehr länger ist. Jeder neue Punkt liegt auf der Facette, aus der er geschnitten wurde: Die Oberfläche bleibt also genau, wo sie war, und das Netz so geschlossen, wie es war. Ein Scan braucht das nicht — seine Punkte liegen schon dicht.',
  'mesh.densify.info.radii':
    'Lies Radien danach an den Randpunkten ab, die auf dem Kreis liegen, den das CAD gezeichnet hat: Die Mitte einer Facette liegt um die Pfeilhöhe innerhalb davon. <b>Strg+Z</b> nimmt den Schritt zurück.',
  'mesh.densify.edge': 'Längste Kante',
  'mesh.densify.edge.hint': 'Keine Kante bleibt länger als das. Der Wert beginnt bei einem Hundertstel der Bauteilgröße; ihn zu halbieren ergibt etwa viermal so viele Dreiecke.',
  'mesh.densify.run.title': 'Die Dreiecke bis auf die eingestellte längste Kante teilen',
  'mesh.densify.running': 'Verdichte …',
  'mesh.densify.progress': 'Verdichte — Durchgang {pass}, {n} Dreiecke …',
  'mesh.densify.error.edge': 'Gib eine längste Kante über null an.',
  'mesh.densify.error.tooMany': 'So fein geteilt hätte das Netz über {millions} Millionen Dreiecke — gib eine längere längste Kante an.',

  // ---- Normalen umkehren -----------------------------------------------------
  'mesh.flip.name': 'Normalen umkehren',
  'mesh.flip.info.title': 'Normalen umkehren',
  'mesh.flip.info.why':
    'Welche Seite einer Fläche außen ist, bestimmt die Reihenfolge der Ecken jedes Dreiecks. Ein Bauteil, das mit der Innenseite nach außen exportiert wurde, zeigt überall nach innen, und bei einem aus Teilflächen zusammengesetzten Scan können einige davon nach innen zeigen — und die Wandstärkenkarte, die Ausrichtung, <b>Versatz</b>, <b>Aushöhlen</b> und <b>Boolesche Operation</b> richten sich alle danach, wohin die Oberfläche zeigt.',
  'mesh.flip.info.opened':
    'Ein geschlossenes Bauteil, das sein Volumen mit der Innenseite nach außen umschließt, wird beim Öffnen richtig herum gedreht; ein offenes Netz — die meisten Scans und jede Fläche ohne Dicke — oder eines mit Teilflächen in beide Richtungen bleibt, wie die Datei es anlegt. <b>Rückseiten</b>, im Menü über der Scan-Taste der Ansichtsleiste, färbt die Innenseite jedes Dreiecks, sodass falsch herum zeigende Flächen auffallen.',
  'mesh.flip.info.how':
    '<b>Alle umkehren</b> dreht jedes Dreieck um. <b>Markierte umkehren</b> dreht die Fläche um, die du mit einem <b>Fenster</b>, einem <b>Pinsel</b> oder einem <b>Lasso</b> markierst — ein Dreieck dann, wenn alle drei Ecken markiert sind: genau die bernsteinfarben gezeigten Dreiecke. Nichts bewegt sich. Umgekehrt wird die bearbeitete Kopie; <b>Strg+Z</b> dreht es zurück.',
  'mesh.flip.escape': 'Die Markierung bleibt, bis sie umgekehrt oder aufgehoben wird.',
  'mesh.flip.flipping': 'Kehre um …',
  'mesh.flip.marked': 'Markierte umkehren',
  'mesh.flip.marked.title': 'Die markierte Fläche umdrehen — die Dreiecke, deren drei Ecken alle markiert sind',
  'mesh.flip.all': 'Alle umkehren',
  'mesh.flip.all.title': 'Jedes Dreieck des Bauteils umdrehen',
  'mesh.flip.hint': 'Markiere die Fläche, die falsch herum zeigt — wähle Fenster, Pinsel oder Lasso — oder kehre das ganze Bauteil um.',
  'mesh.flip.backfaces': 'Schalte <b>Rückseiten</b> über der Scan-Taste ein, um zu sehen, wohin die Oberfläche zeigt.',

  // ---- Löcher füllen ---------------------------------------------------------
  'mesh.holes.name': 'Löcher füllen',
  'mesh.holes.info.title': 'Löcher füllen',
  'mesh.holes.info.what':
    'Ein Scanner hinterlässt Löcher, wo er nicht hinsehen konnte: der Grund einer Sacklochbohrung, das Innere einer scharfen Ecke, eine glänzende Stelle, der Stift, auf dem das Bauteil stand. Jeder Rand, der kleiner ist als die Größe unten, ist ein Loch — auf dem Bauteil orange markiert und eingekreist; größere Ränder — der offene Rand des Scans selbst, ein Loch, das zu groß ist, um es zu erraten — werden blass gezeichnet und bleiben offen.',
  'mesh.holes.info.how':
    'Jedes Loch wird mit dem Flicken geschlossen, der sich am wenigsten biegt, mit Punkten so dicht wie der Scan ringsum, und geglättet: <b>Gewölbt</b> führt die Krümmung der Oberfläche über das Loch, sodass ein Flicken auf einer Kugel sich mit der Kugel wölbt; <b>Flach</b> legt den straffsten Flicken über den Rand, eben, wo der Rand eben ist. Die Punkte des Scans selbst bleiben, wo sie sind.',
  'mesh.holes.info.guess':
    'Ein gefüllter Flicken ist eine Vermutung darüber, was der Scanner nicht gesehen hat — die Abweichungs- und die Wandstärkenkarte lesen ihn wie jede andere Fläche. <b>Strg+Z</b> öffnet die Löcher wieder.',
  'mesh.holes.size': 'Löcher bis',
  'mesh.holes.size.hint': 'Ein Rand, dessen längste Spanne kleiner ist als das, ist ein Loch, das gefüllt wird. Der Wert beginnt bei einem Zwanzigstel der Bauteilgröße.',
  'mesh.holes.patch': 'Flicken',
  'mesh.holes.patch.label': 'Form des Flickens',
  'mesh.holes.patch.curved': 'Gewölbt',
  'mesh.holes.patch.curved.title': 'Die Krümmung der Oberfläche über das Loch führen',
  'mesh.holes.patch.flat': 'Flach',
  'mesh.holes.patch.flat.title': 'Der straffste Flicken über den Rand — eben, wo der Rand eben ist',
  'mesh.holes.looking': 'Suche Löcher …',
  'mesh.holes.rims': 'Offene Ränder im Scan',
  'mesh.holes.count': 'Löcher, unter {size}',
  'mesh.holes.gap': 'Auf dem Bauteil orange markiert, jedes in einem Ring — klick einen Ring an, um nur dieses Loch zu füllen. Das größte misst {largest}.',
  'mesh.holes.gap.open':
    'Auf dem Bauteil orange markiert, jedes in einem Ring — klick einen Ring an, um nur dieses Loch zu füllen. Das größte misst {largest}, der kleinste Rand, der offen bleibt, {smallest}.',
  'mesh.holes.closed': 'Der Scan ist geschlossen — er hat nirgends eine offene Kante.',
  'mesh.holes.none': 'Kein Rand ist kleiner als das — der kleinste misst {smallest}.',
  'mesh.holes.filling': 'Fülle …',
  'mesh.holes.fill': 'Füllen',
  'mesh.holes.fill.n': { one: '{n} Loch füllen', other: '{n} Löcher füllen' },
  'mesh.holes.progress': 'Fülle Löcher — {done} von {of} …',
  'mesh.holes.error.size': 'Die Größe muss über null liegen.',
  'mesh.holes.error.none': 'Kein Loch im Scan ist kleiner als das.',
  'mesh.holes.error.unfillable': 'Keines der Löcher ließ sich schließen — jeder Rand kreuzt sich selbst zu sehr, um einen Flicken darüberzulegen.',

  // ---- Inseln entfernen ------------------------------------------------------
  'mesh.islands.name': 'Inseln entfernen',
  'mesh.islands.info.title': 'Inseln entfernen',
  'mesh.islands.info.what':
    'Scans bringen Inseln mit: verirrte Stücke des Drehtellers, ein Staubkorn, Spray, das neben dem Bauteil schwebt — jedes ein Stück Fläche, das mit nichts verbunden ist. Sie verfälschen alles, was am ganzen Bauteil gelesen wird: die Richtungen der automatischen Ausrichtung, eine Best-Fit-Einpassung, die nach ihnen greift, ein reduziertes Netz, das sie mitschleppt.',
  'mesh.islands.info.size':
    'Jedes Stück, das kleiner ist als die Größe unten, ist eine Insel und wird auf dem Bauteil markiert: orange getönt und eingekreist — der Ring scheint schwach durch das Bauteil, wenn eine dahinter oder darin liegt. Gelöscht wird nichts, bevor du hingesehen und es gesagt hast. Eine Größe statt „das größte behalten“, weil ein Scan oft aus mehreren echten Stücken besteht — die beiden Kugeln eines Kugelstabs und die Stange dazwischen bleiben alle.',
  'mesh.islands.info.copy':
    'Gelöscht werden sie aus der bearbeiteten Kopie; die anderen Arbeitsbereiche messen, was übrig ist, sobald die Kopie verwendet wird. <b>Strg+Z</b> holt die Inseln zurück.',
  'mesh.islands.size': 'Kleiner als',
  'mesh.islands.size.hint': 'Ein Stück, dessen Hüllquader kleiner ist als das, ist eine Insel. Der Wert beginnt bei einem Hundertstel der Bauteilgröße.',
  'mesh.islands.looking': 'Suche Inseln …',
  'mesh.islands.pieces': 'Stücke im Scan',
  'mesh.islands.count': 'Inseln, unter {size}',
  'mesh.islands.gap': 'Auf dem Bauteil orange markiert, jede in einem Ring. Die größte misst {largest}, das kleinste Stück, das bleibt, {smallest}.',
  'mesh.islands.none': 'Kein Stück des Scans ist kleiner als das.',
  'mesh.islands.none.smallest': 'Kein Stück des Scans ist kleiner als das — das kleinste misst {smallest}.',
  'mesh.islands.all': '⚠ Jedes Stück des Scans ist kleiner als das — es bliebe nichts übrig.',
  'mesh.islands.confirm.label': 'Die Inseln löschen',
  'mesh.islands.confirm': {
    one: 'Die auf dem Bauteil markierte <b>{n} Insel</b> — {triangles} Dreiecke — aus der bearbeiteten Kopie löschen?',
    other: 'Die auf dem Bauteil markierten <b>{n} Inseln</b> — {triangles} Dreiecke — aus der bearbeiteten Kopie löschen?',
  },
  'mesh.islands.confirm.undo': 'Strg+Z holt sie zurück.',
  'mesh.islands.keep': 'Behalten',
  'mesh.islands.keep.title': 'Den Scan lassen, wie er ist (Esc)',
  'mesh.islands.delete': { one: '{n} Insel löschen', other: '{n} Inseln löschen' },
  'mesh.islands.delete.title': 'Die markierten Inseln vom Scan abnehmen (Enter)',
  'mesh.islands.removing': 'Entferne …',
  'mesh.islands.remove': 'Entfernen',
  'mesh.islands.remove.n': { one: '{n} Insel entfernen …', other: '{n} Inseln entfernen …' },

  // ---- Magisch verlängern ----------------------------------------------------
  'mesh.extend.name': 'Magisch verlängern',
  'mesh.extend.info.what':
    'Ein Bauteil aus einer sich wiederholenden Einheit bekommt Einheiten dazu oder verliert welche: Aus einer Reihe von neun Stifthaltern werden elf oder acht, aus einem Deckelständer mit zehn Rippen einer mit zwölf — ohne zurück ins CAD zu gehen. Die Enden bleiben, wie sie sind.',
  'mesh.extend.info.how':
    'Das Werkzeug findet die Wiederholung selbst: die Richtung, die Teilung und den Abschnitt des Bauteils, der sich wiederholt. Die Einheiten werden auf dem Bauteil getönt und der Schnitt umrandet. Wähle unter <b>Einheiten</b>, wie viele eingefügt werden — negativ nimmt welche heraus —, und das Bauteil wird gezeigt, wie es sein wird, die neuen Einheiten stärker getönt. Das + und − neben den Pfeilen am Schnitt tun dasselbe. Zieh einen Pfeil am Schnitt oder klick auf das Bauteil, um den Schnitt zu verschieben; er rastet dort ein, wo das Bauteil eine Teilung weiter gleich ist, und <b>Zurücksetzen</b> setzt ihn dorthin zurück, wo die Suche ihn platziert hat. Sind die Einheiten eingefügt, wird das Werkzeug weggelegt.',
  'mesh.extend.info.where':
    'Gesucht wird entlang X, Y und Z — nach einer Ausrichtung an Bezügen entlang der Achsen der Bezüge — und entlang der eigenen Achsen des Bauteils, wo diese schräg dazu liegen: nach einer Einheit, die sich in gerader Linie wiederholt, in jeder Kopie gleich. Das Bauteil muss geschlossen sein. Geändert wird die bearbeitete Kopie; <b>Strg+Z</b> macht es rückgängig.',
  'mesh.extend.searching': 'Durchsuche das Bauteil …',
  'mesh.extend.retry': 'Erneut versuchen',
  'mesh.extend.none': 'Keine sich wiederholende Einheit entlang {axes} gefunden. „Magisch verlängern“ sucht eine Einheit, die sich in gerader Linie wiederholt, in jeder Kopie gleich.',
  'mesh.extend.or': '{first} oder {last}',
  'mesh.extend.found': 'Wiederholt sich entlang <b>{axis}</b> alle <b>{pitch}</b> — etwa {units} Einheiten',
  'mesh.extend.also': 'Wiederholt sich auch entlang {axis} ({pitch})',
  'mesh.extend.units': 'Einheiten',
  'mesh.extend.less.title': 'Eine Einheit weniger (−)',
  'mesh.extend.more.title': 'Eine Einheit mehr (+)',
  'mesh.extend.cut': 'Schnitt bei {axis}',
  'mesh.extend.cut.reset.title': 'Den Schnitt dorthin zurücksetzen, wo die Suche ihn platziert hat',
  'mesh.extend.reach': 'Bauteil entlang {axis}',
  'mesh.extend.extending': 'Verlängere …',
  'mesh.extend.removing': 'Entferne …',
  'mesh.extend.remove': 'Entfernen',
  'mesh.extend.run': 'Verlängern',
  'mesh.extend.hint':
    'Die Einheiten sind auf dem Bauteil getönt. Zieh die Pfeile am Schnitt, um ihn zu verschieben, und nimm + und − daneben — oder hier —, um Einheiten einzufügen oder herauszunehmen.',
  // Eine eigene Richtung des Bauteils, schräg zu den Koordinatenachsen, wie das Bedienfeld sie nennt.
  'mesh.extend.axis.off': 'Achse {angle}° zu {axis}',
  'mesh.extend.axis.n': 'Achse {no}',
  // Während die Suche läuft.
  'mesh.extend.progress.reading': 'Lese das Bauteil entlang {axis} …',
  'mesh.extend.progress.pitch': 'Prüfe die Teilung entlang {axis} …',
  'mesh.extend.progress.cut': 'Wähle die Schnittstelle entlang {axis} …',
  'mesh.extend.progress.cut.done': 'Wähle die Schnittstelle …',
  // Warum es nichts zu durchsuchen gibt oder die Änderung nicht geht.
  'mesh.extend.error.notClosed': '„Magisch verlängern“ braucht ein geschlossenes Bauteil. Schließ es zuerst mit „Löcher füllen“ oder „Schrumpfhülle“.',
  'mesh.extend.error.count': 'Wähle, wie viele Einheiten eingefügt oder herausgenommen werden.',
  'mesh.extend.error.cutOff': 'Der Schnitt liegt neben dem Bauteil, oder die Einheiten reichen über sein Ende hinaus.',
  'mesh.extend.error.rejoin': 'Das Bauteil ließ sich nicht wieder zusammensetzen ({why}).',

  // ---- Spiegeln --------------------------------------------------------------
  'mesh.mirror.name': 'Spiegeln',
  'mesh.mirror.info.title': 'Den Scan spiegeln',
  'mesh.mirror.info.whole':
    'Der Scan wird an einer Ebene gespiegelt. <b>Ganzes Bauteil</b> spiegelt alles: die linke Ausführung eines rechten Halters, ein Bauteil, das von seinem Spiegelbild gescannt wurde. Das Spiegelbild wird durchscheinend über dem Bauteil gezeichnet, solange das Werkzeug aktiv ist.',
  'mesh.mirror.info.symmetric':
    '<b>Symmetrisch</b> behält eine Seite des Bauteils und spiegelt sie auf die andere, die sie ersetzt: ein symmetrisches Bauteil, das nur auf einer Seite gut gescannt wurde oder auf einer Seite beschädigt ist. Die beiden Hälften schließen an der Ebene aneinander an, ein geschlossenes Bauteil bleibt also geschlossen. Eine Fläche, die in der Ebene liegt, etwa der Deckel eines dort schon geschnittenen Bauteils, fällt weg. Die Seite, die ersetzt wird, ist in der Ansicht weggeschnitten und das Spiegelbild an ihrer Stelle gezeichnet.',
  'mesh.mirror.info.plane':
    'Die Ebene wird gewählt wie bei <b>Schneiden</b>: quer zu einer der <b>Koordinatenebenen</b> des Scans oder quer zu einem <b>Element</b> mit einer Richtung. Sie beginnt in der Mitte des Bauteils; tippe ein, wo sie liegen soll. Gespiegelt wird die bearbeitete Kopie; <b>Strg+Z</b> macht es rückgängig.',
  'mesh.mirror.what': 'Spiegeln',
  'mesh.mirror.what.label': 'Was gespiegelt wird',
  'mesh.mirror.mode.whole': 'Ganzes Bauteil',
  'mesh.mirror.mode.whole.title': 'Das ganze Bauteil an der Ebene spiegeln — aus einem rechten Bauteil ein linkes machen',
  'mesh.mirror.mode.symmetric': 'Symmetrisch',
  'mesh.mirror.mode.symmetric.title': 'Eine Seite des Bauteils behalten und auf die andere spiegeln, die sie ersetzt',
  'mesh.mirror.across': 'Quer zu',
  'mesh.mirror.keep.plus.title': 'Die Seite behalten, in die die Richtung zeigt, und sie auf die andere spiegeln',
  'mesh.mirror.keep.minus.title': 'Die andere Seite behalten und sie auf diese spiegeln',
  'mesh.mirror.mirroring': 'Spiegele …',
  'mesh.mirror.run': 'Spiegeln',
  'mesh.mirror.run.symmetric': 'Symmetrisch machen',
  'mesh.mirror.choose': 'Wähle, wozu quer gespiegelt wird.',
  'mesh.mirror.hint.symmetric': 'Die Seite, die ersetzt wird, ist weggeschnitten und ihre neue Form an ihrer Stelle gezeichnet.',
  'mesh.mirror.hint.whole': 'Das Spiegelbild wird durchscheinend über dem Bauteil gezeichnet.',
  'mesh.mirror.error.nothingKept': 'Auf der Seite, die bleibt, liegt nichts vom Bauteil — behalte die andere Seite.',
} satisfies Translation<typeof en>
