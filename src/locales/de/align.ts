// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/align'
import type { Translation } from '../../i18n'

export default {
  // Der Kopf der Gruppe und die Tasten, die ihre Editoren öffnen.
  'align.title': 'Ausrichtung',
  'align.info.what': 'Wo X, Y, Z und der Nullpunkt am Bauteil liegen. Bis das festgelegt ist, liegt der Scan in der Lage, in der ihn der Scanner hinterlassen hat — Höhen, Versätze und alles, was gegen eine Achse gemessen wird, sagen dann nichts aus.',
  'align.info.auto': '<b>Automatisch ausrichten</b> liest die Lage vom Scan selbst ab: die Richtungen, zu denen die meisten seiner Flächen rechtwinklig stehen, die Achse, entlang der seine runden Wände laufen, und die Seite, auf der er stand — ein offener Scan ist dort offen, wo er auflag, und ein flacher Rand, in dem er endet, zählt als die fehlende Fläche. Es öffnet dieselben drei Schritte bereits ausgefüllt, als Vorschau am Bauteil — ändere, welche Seite unten ist oder wohin X zeigt, oder ersetze einen Schritt, bevor irgendetwas angewendet wird. Ein Bauteil ohne ebene Flächen und ohne runde Wände bekommt seine Hauptachsen, und das ist geraten.',
  'align.info.steps': '<b>Bauteil ausrichten</b> setzt es in bis zu drei Schritten — eine Fläche auf eine Koordinatenebene legen, eine Kante oder Bohrung an einer Achse ausrichten, den Nullpunkt auf eine Ecke setzen. Jeder Schritt nimmt ein gemessenes Element — die genaue Wahl, es mittelt Tausende Scanpunkte — oder Punkte, die du direkt auf dem Scan anklickst, und die Ansicht zeigt jede Wahl als Vorschau gegen die Koordinatenebenen, bevor irgendetwas angewendet wird.',
  'align.info.symmetry': '<b>Symmetrie nutzen</b>, im Editor „Bauteil ausrichten“, legt die Lage auf die eigene Spiegelebene des Bauteils: Die Ebene wird auf dem Scan gesucht — oder von einer schon gemessenen Symmetrieebene übernommen —, die Achse, die ihrer Normalen am nächsten liegt, wird auf sie gedreht, und der Nullpunkt wird auf sie gesetzt. Die Ebene ist dann eine Koordinatenebene des Bauteils, und genau das brauchen eine Skizze in der Mitte und ein Spiegeln. Ist noch keine Lage eingerichtet, beginnt es mit der von „Automatisch ausrichten“.',
  'align.info.manual': '<b>Manuell verschieben/drehen</b> wendet stattdessen eine Transformation an, die du schon kennst. Beides wird fest ins Bauteil übernommen, und <b>Ausrichtung zurücksetzen</b> macht es rückgängig.',
  'align.info.scale': '<b>Bauteil skalieren</b> bringt den Scan auf seine wahre Größe — für einen Photogrammetrie-Scan, der selbst keine hat — aus einer Länge, die auf ihm gemessen wurde, und derselben Länge am echten Bauteil.',
  'align.auto': 'Automatisch ausrichten',
  'align.start': 'Bauteil ausrichten',
  'align.reset': 'Ausrichtung zurücksetzen',

  // Manuell verschieben/drehen.
  'align.manual.start': 'Manuell verschieben/drehen',
  'align.manual.title': 'Bauteil verschieben/drehen',
  'align.manual.info.what': 'Wie weit das Bauteil entlang der globalen Achsen verschoben ({unit}) und wie weit es um sie gedreht wird (°).',
  'align.manual.info.order': 'Es dreht sich zuerst um den Nullpunkt — um X, dann Y, dann Z — und wird danach verschoben; so verhalten sich eine Drehung und ein Versatz, die zusammen eingegeben werden, jedes Mal gleich.',
  'align.manual.mx': 'Verschieben X ({unit})',
  'align.manual.my': 'Verschieben Y ({unit})',
  'align.manual.mz': 'Verschieben Z ({unit})',
  'align.manual.rx': 'Drehen um X ({unit})',
  'align.manual.ry': 'Drehen um Y ({unit})',
  'align.manual.rz': 'Drehen um Z ({unit})',
  'align.manual.apply': 'Bauteil verschieben',

  // Der Editor „Bauteil ausrichten“: drei Schritte, jeder ein Element oder auf dem Scan gewählte Punkte.
  'align.box.info.steps': 'Drei Schritte, und nur der erste ist nötig. Die Koordinatenebenen in der Ansicht zeigen, wohin das Bauteil kommt; es bewegt sich mit jeder Wahl live mit, und nichts wird angewendet, bis du <b>Ausrichtung bestätigen</b> drückst.',
  'align.box.info.plane': '<b>1 · Auf eine Ebene legen</b> — nimm eine gemessene Ebene oder einen gemessenen Zylinder, oder wähle 3 Punkte auf einer Fläche des Bauteils. Sag dann, welche Seite des Bauteils diese Fläche ist: Die Unterseite landet auf der Bodenebene, eine Vorderseite auf der vorderen Ebene, und so weiter.',
  'align.box.info.axis': '<b>2 · An einer Achse ausrichten</b> — nimm eine gemessene Ebene oder einen gemessenen Zylinder (die Normale oder die Achse ist die Richtung), oder wähle 2 Punkte entlang einer Kante, und sag, wohin diese Richtung zeigen soll, damit sich das Bauteil auf der Ebene nicht drehen kann. Ein Element mittelt Tausende Scanpunkte, ein angeklickter Punkt ist eine einzelne verrauschte Stelle — pass also zuerst die Fläche oder die Bohrung ein, wenn die Richtung stimmen muss. Bei gewählten Punkten läuft die Kante von deinem 1. zu deinem 2. Punkt.',
  'align.box.info.zero': '<b>3 · Zum Nullpunkt verschieben</b> — wähle die Ecke oder das Merkmal, das X0 Y0 Z0 wird. Ein Nullpunkt allein geht auch, wenn du nur den Ursprung verschieben willst.',
  'align.box.info.zeroes': 'Was ein Schritt bereits festlegt, setzt er auch auf null — eine auf den Boden gelegte Fläche liegt auf Höhe 0 —, und die erste Ausrichtung zentriert das Bauteil in allem, was noch frei ist.',
  'align.step.plane': 'Auf eine Ebene legen',
  'align.step.axis': 'An einer Achse ausrichten',
  'align.step.zero': 'Zum Nullpunkt verschieben',
  'align.step.optional': 'optional',
  'align.slot.face': 'Fläche',
  'align.slot.direction': 'Richtung',
  'align.slot.zero': 'Nullpunkt',
  'align.slot.face.is': 'Sie ist am Bauteil die',
  'align.slot.direction.runs': 'Sie verläuft',
  'align.select': 'Auswählen…',
  'align.select.picked': { one: 'Gewählter Punkt ✓', other: '{n} gewählte Punkte ✓' },
  'align.select.picking': 'Wählen — {have} / {need} auf dem Scan…',
  'align.select.pick': { one: '+ Einen Punkt auf dem Scan wählen…', other: '+ {n} Punkte auf dem Scan wählen…' },

  // Welche Seite des Bauteils die Fläche aus Schritt 1 ist.
  'align.face.z-': 'Unterseite — zeigt nach unten (−Z)',
  'align.face.z+': 'Oberseite — zeigt nach oben (+Z)',
  'align.face.y-': 'Vorderseite — zeigt zu dir (−Y)',
  'align.face.y+': 'Rückseite — zeigt von dir weg (+Y)',
  'align.face.x+': 'Rechte Seite — zeigt nach rechts (+X)',
  'align.face.x-': 'Linke Seite — zeigt nach links (−X)',

  // Wohin die Richtung aus Schritt 2 zeigt.
  'align.edge.x+': '+X — nach rechts',
  'align.edge.x-': '−X — nach links',
  'align.edge.y+': '+Y — von dir weg',
  'align.edge.y-': '−Y — auf dich zu',
  'align.edge.z+': '+Z — nach oben',
  'align.edge.z-': '−Z — nach unten',

  'align.symmetry': 'Symmetrie nutzen',
  'align.symmetry.title': 'Die Spiegelebene des Bauteils auf dem Scan suchen — oder eine schon gemessene Symmetrieebene nehmen — und diese Lage auf sie legen: die Achse, die ihrer Normalen am nächsten liegt, auf sie gedreht, der Nullpunkt auf sie gesetzt. Ist noch nichts eingerichtet, ist die Lage von „Automatisch ausrichten“ der Anfang. Nichts wird angewendet, bis „Ausrichtung bestätigen“ gedrückt wird',
  'align.confirm': 'Ausrichtung bestätigen',
  'align.undoPoint': 'Punkt zurücknehmen',

  // Warum die gewählten Bezüge keine Ausrichtung ergeben.
  'align.error.pointsOnLine': 'Die drei gewählten Punkte liegen auf einer Linie — verteile sie weiter.',
  'align.error.pointsCoincide': 'Die zwei gewählten Punkte fallen zusammen — wähle sie weiter auseinander.',
  'align.error.levelDirection': 'Das Nivellieren braucht eine Richtung — nimm eine Ebene, einen Zylinder, eine Linie oder drei gewählte Punkte.',
  'align.error.rotationDirection': 'Der Drehschritt braucht eine Richtung — nimm eine Ebene, einen Zylinder, eine Linie oder zwei gewählte Punkte.',
  'align.error.sameAxis': 'Nivellieren und Drehen können nicht dieselbe Achse nutzen.',
  'align.error.parallel': 'Diese beiden Richtungen sind parallel — sie können die Drehung nicht festlegen. Nimm ein anderes Element oder andere Punkte.',
  'align.error.failed': 'Ausrichtung fehlgeschlagen.',

  // Die Statuszeile, während und nachdem das Bauteil bewegt wird.
  'align.status.aligning': 'Bauteil wird ausgerichtet…',
  'align.status.aligned': 'Bauteil ausgerichtet — um {deg}° gedreht, um {moved} verschoben. Elemente und Maße sind mitgewandert.',
  'align.status.moved': 'Bauteil verschoben — um {deg}° gedreht, um {moved} verschoben. Elemente und Maße sind mitgewandert.',
  'align.status.reset': 'Ausrichtung zurückgesetzt — das Bauteil liegt wieder in Scan-Koordinaten.',

  // Automatisch ausrichten: die Statuszeile und der Hinweis im Editor, woraus
  // die vorgeschlagene Lage abgelesen wurde.
  'align.auto.reading': 'Automatisch ausrichten — die Richtungen des Bauteils werden vom Scan abgelesen…',
  'align.auto.check': 'Automatisch ausrichten — prüfe die Vorschau der Lage und drück dann „Ausrichtung bestätigen“.',
  'align.auto.failed': 'Automatisches Ausrichten fehlgeschlagen.',
  'align.auto.tooLittle': 'Zu wenig Oberfläche zum Ausrichten.',
  'align.auto.note': '{read} {stands} {change}',
  'align.auto.note.square': '{read} {square} {stands} {change}',
  'align.auto.read.principal': 'Der Scan zeigt keine Flächenrichtungen und keine runden Wände, also sind das die Hauptachsen seiner Punkte — geraten.',
  'align.auto.read.axis': 'Vom Scan abgelesen: die Hauptachse aus den runden Wänden ({walls} der Oberfläche); {faces} der Oberfläche sind Flächen rechtwinklig zu den Achsen.',
  'align.auto.read.axisZero': 'Vom Scan abgelesen: die Hauptachse aus den runden Wänden ({walls} der Oberfläche), null auf dieser Achse; {faces} der Oberfläche sind Flächen rechtwinklig zu den Achsen.',
  'align.auto.read.faces': 'Vom Scan abgelesen: {faces} der Oberfläche sind Flächen rechtwinklig zu diesen Achsen.',
  'align.auto.read.facesWalls': 'Vom Scan abgelesen: {faces} der Oberfläche sind Flächen rechtwinklig zu diesen Achsen, weitere {walls} sind Wand, die an ihnen entlangläuft.',
  'align.auto.square.settled': 'Seine größte Fläche (rechtwinklig zu {axis}, {area}) steht {tilt} aus dem Winkel; die Flächen rechtwinklig zu jeder Achse weichen, nach Fläche gewichtet, um {each} von ihr ab.',
  'align.auto.square.largest': 'Rechtwinklig auf seine größte Fläche gestellt (rechtwinklig zu {axis}, {area}) — sie steht {tilt} daneben; die Flächen rechtwinklig zu jeder Achse weichen, nach Fläche gewichtet, um {each} von ihr ab.',
  'align.auto.stands': {
    $by: 'base',
    'open-side': 'Das Bauteil steht auf der Seite, auf der der Scan offen ist, seine lange Seite entlang X.',
    face: 'Das Bauteil steht auf seiner größten ebenen Fläche, seine lange Seite entlang X.',
    'axis-end': 'Das Bauteil steht auf einem Ende seiner Hauptachse, seine lange Seite entlang X.',
    extent: 'Das Bauteil steht auf seiner flachsten Seite, seine lange Seite entlang X.',
    other: 'Das Bauteil steht auf seiner flachsten Seite, seine lange Seite entlang X.',
  },
  'align.auto.change': 'Ändere unten eine Seite oder eine Richtung, wenn es das Bauteil anders liest als du.',

  // Symmetrie nutzen: die Statuszeile, warum nichts gefunden wurde, und der Hinweis im Editor.
  'align.symmetry.noPose': 'Symmetrie nutzen — noch keine Lage eingerichtet, zuerst wird eine vom Scan abgelesen…',
  'align.symmetry.searching': 'Symmetrie nutzen — der Scan wird nach seiner Spiegelebene durchsucht…',
  'align.symmetry.check': 'Symmetrie nutzen — prüfe die Vorschau der Lage und drück dann „Ausrichtung bestätigen“.',
  'align.symmetry.none': 'Keine Symmetrieebene auf dem Scan gefunden — das beste Spiegelbild liegt {off} daneben. Die Lage bleibt, wie sie ist.',
  'align.symmetry.noneFar': 'Keine Symmetrieebene auf dem Scan gefunden — das beste Spiegelbild liegt weit daneben. Die Lage bleibt, wie sie ist.',
  'align.symmetry.noDirection': 'Die Symmetrieebene hat keine Richtung, auf die sich die Lage legen ließe.',
  'align.symmetry.failed': 'Die Symmetriesuche ist fehlgeschlagen.',
  'align.symmetry.note.element': 'Auf {name} gelegt: Sie ist jetzt die {plane} — {axis} um {tilt}° auf ihre Normale gedreht, der Nullpunkt um {shift} auf sie verschoben. Die Schritte unten sind diese Lage als Punkte; ändere eine Seite oder eine Richtung, wenn es das Bauteil anders liest als du.',
  'align.symmetry.note.scan': 'Auf die Spiegelebene des Scans gelegt (σ {sigma}): Sie ist jetzt die {plane} — {axis} um {tilt}° auf ihre Normale gedreht, der Nullpunkt um {shift} auf sie verschoben. Die Schritte unten sind diese Lage als Punkte; ändere eine Seite oder eine Richtung, wenn es das Bauteil anders liest als du.',
  'align.symmetry.note.scanLoose': 'Auf die Spiegelebene des Scans gelegt (σ {sigma}, eine lose Übereinstimmung): Sie ist jetzt die {plane} — {axis} um {tilt}° auf ihre Normale gedreht, der Nullpunkt um {shift} auf sie verschoben. Die Schritte unten sind diese Lage als Punkte; ändere eine Seite oder eine Richtung, wenn es das Bauteil anders liest als du.',

  // Bauteil skalieren: der Editor.
  'scale.part': 'Bauteil skalieren',
  'scale.info.what': 'Bringt den Scan auf seine wahre Größe. Ein Photogrammetrie-Scan — aus Meshroom etwa — stimmt in der Form, hat aber keine eigene Größe: Er kommt in den Einheiten heraus, die das Programm gewählt hat.',
  'scale.info.how': 'Miss wie gewohnt eine Länge auf dem Scan — zwei Ebenen und den Abstand dazwischen, den Durchmesser einer Bohrung, die Mittelpunkte zweier Kugeln —, wähle sie dann hier und gib ein, wie lang sie wirklich ist, mit dem Messschieber am echten Bauteil gemessen. Mehrere Längen werden gemittelt, die längeren zählen mehr, und jede sagt, wie weit sie von den übrigen abweicht — so fällt eine schlechte auf.',
  'scale.info.best': 'Die besten Längen sind lang und laufen zwischen Mittelpunkten — von Bohrung zu Bohrung, von Kugel zu Kugel: Ein Mittelpunkt bleibt, wo er ist, wenn die gescannte Oberfläche ein wenig übersteht oder einfällt, und das tun Photogrammetrie-Oberflächen. Ein eingepasstes Element mittelt Tausende Punkte; zwei angeklickte Punkte gehen schnell, aber jeder ist eine einzelne verrauschte Stelle.',
  'scale.info.about': 'Das Bauteil wird um seinen Nullpunkt skaliert. Elemente, Maße und Schnitte skalieren mit; die Einpassung an ein Referenzteil wird neu gemacht. Skaliere, bevor du auf dem Scan modellierst.',
  'scale.from': 'Grundlage',
  'scale.mode.reference': 'Gemessene Längen',
  'scale.mode.factor': 'Ein Faktor',
  'scale.nothing': 'Noch ist keine Länge gemessen. Miss eine — zwei Ebenen und einen Abstand, den Durchmesser eines Zylinders — oder klick zwei Punkte auf dem Scan an.',
  'scale.ref.length': 'Länge',
  'scale.ref.lengthNo': 'Länge {no}',
  'scale.ref.dimensions': 'Maße',
  'scale.ref.diameters': 'Durchmesser',
  'scale.ref.points': 'Zwei Punkte auf dem Scan',
  'scale.ref.picking': 'Wählen — {have} / 2 auf dem Scan…',
  'scale.ref.pickAgain': 'Neu wählen',
  'scale.ref.pick': '2 Punkte wählen',
  'scale.ref.true': 'Wahre Länge ({unit})',
  'scale.ref.reading': 'Auf dem Scan {measured}',
  'scale.ref.reading.asks': 'Auf dem Scan {measured} — verlangt {factor}',
  'scale.ref.reading.off': 'Auf dem Scan {measured} — verlangt {factor}, {off} Abweichung vom Mittel',
  'scale.ref.remove': 'Entfernen',
  'scale.ref.add': '+ Weitere Länge',
  'scale.spread': 'Die Längen weichen um bis zu {pct} % voneinander ab — prüfe die, die am weitesten danebenliegt: eine Einpassung, die auf eine Fase läuft, ein Tippfehler oder eine Länge, die über ein anderes Merkmal genommen wurde.',
  'scale.factor': 'Faktor',
  'scale.unit.centimetres': 'Zentimeter',
  'scale.unit.inches': 'Zoll',
  'scale.unit.metres': 'Meter',
  'scale.guess.title': {
    $by: 'unit',
    centimetres: 'Die Datei war in Zentimetern',
    inches: 'Die Datei war in Zoll',
    metres: 'Die Datei war in Metern',
    other: 'Einheit der Datei: {word}',
  },
  'scale.result': '{factor} — das Bauteil misst jetzt {now}, danach {after}.',

  // Wie eine Referenz heißt, wenn sie keinen eigenen Namen hat.
  'scale.label.points': 'Zwei Punkte',
  'scale.label.diameter': 'Durchmesser',
  'scale.label.dimension': 'Maß',

  // Warum es noch keinen Faktor gibt oder er nicht angewendet werden kann.
  'scale.problem.nothingMeasured': '{label}: auf dem Scan ist noch nichts gemessen.',
  'scale.problem.typeTrue': '{label}: gib die wahre Länge ein.',
  'scale.problem.noLength': '{label} hat auf dem Scan keine Länge, aus der sich skalieren ließe.',
  'scale.problem.noTrue': '{label} braucht die wahre Länge — eine positive Zahl.',
  'scale.problem.positive': 'Der Faktor muss eine positive Zahl sein.',
  'scale.problem.reach': 'Ein Faktor von {factor} liegt außer Reichweite — er muss zwischen {min} und {max} liegen.',
  'scale.problem.one': 'Ein Faktor von 1 lässt den Scan, wie er ist.',

  // Warum der Scan jetzt nicht skaliert werden kann.
  'scale.refusal.noScan': 'Öffne zuerst einen Scan.',
  'scale.refusal.busy': 'Warte, bis die laufende Arbeit fertig ist.',
  'scale.refusal.open': 'Schließ zuerst ab oder brich ab, was im Bedienfeld offen ist.',
  'scale.refusal.openElsewhere': 'Schließ zuerst ab oder brich ab, was in den anderen Arbeitsbereichen offen ist.',
  'scale.refusal.holds': 'Die Sitzung enthält {held}, erstellt auf dem Scan in seiner jetzigen Größe; das würde nicht mitskalieren. Skaliere den Scan zuerst, bevor du darauf aufbaust — oder entferne es.',
  'scale.refusal.sheetItems': { one: '{n} Eintrag auf den 2D-Blättern von Schnitten', other: '{n} Einträge auf den 2D-Blättern von Schnitten' },
  'scale.list.comma': '{a}, {b}',
  'scale.list.and': '{head} und {last}',

  // Der Hinweis unter den Tasten, wenn der Scan keine wahre Größe zu haben scheint oder skaliert wurde.
  'scale.noSize.meshroom': 'Das sieht nach der Ausgabe von Meshroom aus: Photogrammetrie gibt einem Bauteil keine wahre Größe. Skaliere den Scan aus einer Länge, die am echten Bauteil gemessen wurde.',
  'scale.noSize.small': 'Dieser Scan misst {size} — klein für ein Bauteil, seine Einheiten stimmen also wahrscheinlich nicht. Skaliere ihn aus einer Länge, die am echten Bauteil gemessen wurde.',
  'scale.noSize.large': 'Dieser Scan misst {size} — groß für ein Bauteil, seine Einheiten stimmen also wahrscheinlich nicht. Skaliere ihn aus einer Länge, die am echten Bauteil gemessen wurde.',
  'scale.record': 'Skaliert ×{factor}.',
  'scale.record.from': 'Skaliert ×{factor} aus {refs}.',

  'scale.status.scaling': 'Scan wird skaliert…',
  'scale.status.scaled': 'Scan skaliert ×{factor} — Elemente, Maße und Schnitte sind mitskaliert. Rückgängig stellt es wieder her.',

  // Die Bedienelemente einer Farbskala, unter den Abweichungs- und Wandstärkekarten.
  'scale.ramp.bands': 'Bänder',
  'scale.ramp.continuous': 'Stufenlos',
  'scale.ramp.count': { one: '{n} Band', other: '{n} Bänder' },
  'scale.ramp.histogram': 'Histogramm neben der Skala',
} satisfies Translation<typeof en>
