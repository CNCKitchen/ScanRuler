// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/section'
import type { Translation } from '../../i18n'

export default {
  // Woran ein Schnitt liegt, wie Zeile, Editor und Bericht es nennen.
  'section.ref.axis': '{axis}-Achse',
  'section.ref.radial': '{axis}, radial bei {angle}°',

  // Wo ein Schnitt liegt, in wenigen Worten.
  'section.where.cut': 'entlang {ref}, {offset}',
  'section.where.cut.tilted': 'entlang {ref}, {offset}, um {tilt}° gekippt',
  'section.where.cut.orphan': '{offset} ab einem gelöschten Element',
  'section.where.cut.orphan.tilted': '{offset} ab einem gelöschten Element, um {tilt}° gekippt',
  'section.where.shadow': 'Schatten auf {ref}',
  'section.where.shadow.tilted': 'Schatten auf {ref}, um {tilt}° gekippt',
  'section.where.shadow.orphan': 'Schatten auf ein gelöschtes Element',
  'section.where.shadow.orphan.tilted': 'Schatten auf ein gelöschtes Element, um {tilt}° gekippt',

  // Die Anzeige eines Schattens.
  'section.shadow.loops': { one: '{n} Kontur', other: '{n} Konturen' },
  'section.shadow.area': '{n} {unit}',
  'section.shadow.band': '{min} bis {max} {unit} außerhalb des Bauteils',

  // Der Editor, in dem ein Schnitt erstellt oder bearbeitet wird.
  'section.new': 'Neuer Schnitt',
  'section.edit': '{name} bearbeiten',
  'section.name': 'Schnitt {no}',
  'section.info.title': 'Schnitte',
  'section.info.what': 'Ein Schnitt ist der Scan, mit einer Ebene geschnitten. Er wird zu einer <b>Quelle im Arbeitsbereich 2D-Messen</b> und steht dort neben dem Flachbettbild: Die Kanten des Schnitts liegen in wahrer Größe auf dem Blatt — du kannst an ihnen fangen, einpassen und messen, genau wie an den Kanten eines Scanbilds.',
  'section.info.plane': 'Die Ebene liegt <b>quer zur Richtung eines Elements</b> — der Normalen einer Ebene, der Achse eines Zylinders, Kegels oder einer Linie, der Normalen eines Kreises — oder quer zu einer der <b>Koordinatenachsen</b> des Scans: Solange nichts gewählt ist, werden die XY-, YZ- und XZ-Ebene durch die Mitte des Bauteils angeboten, und ein Klick nimmt eine davon. Der Versatz verschiebt die Ebene entlang ihrer Richtung. Null schneidet durch die Mitte des Elements — bei einer Fläche ist das die Fläche selbst, versetze also ins Bauteil hinein, um durch seine Wände zu schneiden —, und bei einer Koordinatenebene ist der Versatz die Koordinate der Ebene auf dieser Achse.',
  'section.info.gizmo': 'Das Gizmo auf der Ebene <b>verschiebt</b> sie am Pfeil und <b>kippt</b> sie an den beiden Ringen, jeweils um eine der eigenen Achsen des Blatts durch den Punkt, auf dem das Gizmo sitzt. Eine gekippte Ebene wird mit ihrer Neigung gegenüber dem festgehalten, woran sie ausgerichtet wurde; <b>Gerade stellen</b> dreht sie zurück. Ein <b>Klick auf den Scan</b> verschiebt die Ebene, bei gleicher Richtung und Neigung, durch den angeklickten Punkt.',
  'section.info.fixed': 'Die Ebene steht fest, sobald der Schnitt erstellt ist. Wird das Element, an dem er liegt, neu eingepasst oder gelöscht, bleibt der Schnitt, wo er ist; eine Ausrichtung an Bezügen bewegt ihn mit dem Bauteil.',
  'section.info.shadow': 'Ein <b>Schatten</b> ist der ganze Scan, entlang der Normalen der Ebene auf sie projiziert — der Umriss, den das Bauteil wirft, seine größte Ausdehnung, jede Einbuchtung gefüllt, während ein Schnitt nur zeigt, wo eine Ebene hindurchgeht. Daraus zeichnest du eine Kiste mit geraden Wänden, einen Schaumstoffausschnitt oder eine Tasche für das Bauteil: auf dem 2D-Blatt, dann als DXF hinaus. Der Umriss wird als Linien und Bögen gelesen, wie man eine Skizze zeichnet, auf die <b>Toleranz</b> genau, und liegt immer außerhalb des Bauteils: mindestens um das <b>Spiel</b> und höchstens um das Spiel plus die doppelte Toleranz außerhalb der exakten Silhouette. Ein positives Spiel ist Luft, ein negatives eine Presspassung. Wo zwei Linien mit weniger als <b>Runden unter</b> (standardmäßig 30°) Richtungswechsel aufeinandertreffen, wird die Ecke mit einem Bogen tangential an beide verrundet, sodass eine facettierte Kurve glatt herauskommt; eine schärfere Ecke bleibt scharf, und 0 lässt alle scharf.',

  'section.kind': 'Art',
  'section.kind.cut': 'Schnitt',
  'section.kind.shadow': 'Schatten',
  'section.kind.cut.title': 'Der Scan dort, wo die Ebene durch ihn hindurchgeht',
  'section.kind.shadow.title': 'Der ganze Scan, entlang der Normalen der Ebene auf sie projiziert — sein Umriss',

  'section.ref.cutAlong': 'Schneiden entlang',
  'section.ref.projectOnto': 'Projizieren auf',
  'section.ref.select': 'Auswählen…',
  'section.ref.deleted': '(gelöschtes Element)',
  'section.ref.throughAxis': 'Durch eine Achse',
  'section.ref.planes': 'Koordinatenebenen',
  'section.ref.elements': 'Elemente',

  'section.angle': 'Winkel (°)',
  'section.offset': 'Versatz ({unit})',
  'section.offset.title': 'Wo die Ebene entlang ihrer Normalen liegt — dort schneidet sie das Bauteil',
  'section.play': 'Spiel ({unit})',
  'section.play.title': 'Wie weit außerhalb des Bauteils der Umriss liegt: positiv ist Luft, negativ eine Presspassung',
  'section.tolerance': 'Toleranz ({unit})',
  'section.tolerance.title': 'Wie genau die Linien und Bögen dem Umriss folgen; er wird auf Zellen der halben Größe abgetastet',
  'section.round': 'Runden unter (°)',
  'section.round.title': 'Ecken, an denen der Umriss um weniger als diesen Winkel abbiegt, werden verrundet; schärfere bleiben scharf. 0 lässt jede Ecke scharf.',
  'section.extrude': 'Auf die Dicke des Bauteils extrudieren',
  'section.extrude.title': 'Ein Block durch das Bauteil entlang der Normalen der Ebene, hier gezeichnet und als Volumenkörper in die STEP-Datei geschrieben',
  'section.tilt': 'Neigung',
  'section.tilt.off': '{tilt}° gegenüber {ref}',
  'section.square': 'Gerade stellen',
  'section.square.title': 'Die Ebene wieder rechtwinklig zu dem stellen, woran sie ausgerichtet wurde',

  // Die laufende Anweisung unter den Feldern.
  'section.hint.chooseShadow': 'Wähle die Ebene, auf die projiziert wird — klick ein Element oder eine der Ebenen XY, YZ, XZ in der Ansicht an, oder wähle sie oben. Der Scan wird entlang der Normalen der Ebene gesehen.',
  'section.hint.chooseCut': 'Wähle, woran der Schnitt liegen soll — klick ein Element oder eine der Ebenen XY, YZ, XZ in der Ansicht an, oder wähle es oben. Die Ebene liegt quer zur Richtung eines Elements: der Normalen einer Ebene, der Achse eines Zylinders, Kegels oder einer Linie, der Normalen eines Kreises.',
  'section.hint.orphan': 'Das Element, an dem dieser Schnitt lag, gibt es nicht mehr; die Ebene bleibt, wo sie war. Verschiebe oder kippe sie mit dem Gizmo, oder wähle ein anderes Element, um sie zu versetzen.',
  'section.hint.shadow': 'Der Umriss des Scans, entlang der Normalen der Ebene gesehen — seine größte Ausdehnung, jede Einbuchtung gefüllt —, gezeichnet in der Mitte des Bauteils. Kippe die Ebene mit den Ringen, um aus einer anderen Richtung zu schauen.',
  'section.hint.cut': 'Verschiebe die Ebene entlang ihrer Richtung — zieh den Pfeil, tipp den Versatz ein oder klick auf den Scan, wo sie schneiden soll —, kippe sie durch Ziehen an einem der Ringe und erstelle dann den Schnitt.',

  // Was der Schnitt ergeben hat.
  'section.status.empty': 'Kein Element gewählt',
  'section.status.projecting': 'Wird projiziert…',
  'section.status.cutting': 'Wird geschnitten…',
  'section.status.failed': 'Fehlgeschlagen',
  'section.status.chains': { one: '{n} Kantenzug', other: '{n} Kantenzüge' },
  'section.status.noShadow': 'Der Scan wirft auf diese Ebene keinen Schatten',
  'section.status.missed': 'Die Ebene trifft den Scan nicht',
  'section.shadow.widened': 'Ein Bauteil dieser Größe wird auf Zellen von {cell} abgetastet, nicht {wanted}: Schmalere Merkmale können sich schließen.',
  'section.extrude.height': 'Ein Block von {height} Höhe, durch das Bauteil vom tiefsten bis zum höchsten Punkt — exportiert als Volumenkörper, wenn STEP als Körper & Flächen gewählt ist.',
  'section.create': 'Schnitt erstellen',

  // Die Tasten der Schnittansicht in der Ansichtsleiste.
  'sectionView.across': 'Quer zu',
  'sectionView.across.title': 'Woran die Ebene liegt: eine Koordinatenebene durch die Mitte des Bauteils oder ein Element mit einer Richtung — der Normalen einer Ebene, der Achse eines Zylinders, Kegels oder einer Linie, der Normalen eines Kreises. Die dir zugewandte Hälfte wird weggenommen.',
  'sectionView.offset': 'Versatz',
  'sectionView.offset.title': 'Wo die Ebene entlang ihrer Richtung liegt — zieh den Pfeil am Bauteil oder tipp den Wert hier ein',
  'sectionView.square.title': 'Die Ringe haben die Ebene gegenüber dem gekippt, woran sie lag — stell sie wieder gerade',
  'sectionView.flip': 'Umkehren',
  'sectionView.flip.title': 'Stattdessen die andere Hälfte wegnehmen',
} satisfies Translation<typeof en>
