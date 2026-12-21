// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/shell'
import type { Translation } from '../../i18n'

// Der Rahmen, in dem jeder Arbeitsbereich steht: die obere Leiste, die Ansichtsleiste, die Statuszeile und was über der Ansicht liegt.
export default {
  // ---- Die obere Leiste -------------------------------------------------------
  /** Unter dem Namen, in Großbuchstaben. */
  'shell.brand.caption': 'CNC Kitchen · 3D-Scan-Analyse',
  'shell.source.title': 'Quellcode (AGPL-3.0-only) auf GitHub',
  'shell.source.title.core': 'Quellcode des Open-Source-Kerns (AGPL-3.0-only) auf GitHub',

  // Die Reiter der Arbeitsbereiche: der Name auf dem Reiter (in Großbuchstaben
  // gezeigt) und im Tooltip darunter, wofür der Arbeitsbereich da ist.
  'shell.tab.elements': '3D-Messen',
  'shell.tab.elements.title': 'Kugeln, Zylinder und Ebenen einpassen und zwischen ihnen messen',
  'shell.tab.deviation': 'Abweichung',
  'shell.tab.deviation.title': 'Den Scan auf ein Soll-Bauteil einpassen und den Unterschied als Karte zeigen',
  'shell.tab.thickness': 'Wandstärke',
  'shell.tab.thickness.title': 'Die Wandstärke des Bauteils selbst als Karte zeigen — ganz ohne Referenz',
  'shell.tab.flat': '2D-Messen',
  'shell.tab.flat.title': 'Einen Flachbettscan messen, wie es ein Messmikroskop tut',

  // Der Name des Projekts, direkt in der Leiste getippt.
  'shell.project.name': 'Projektname',
  'shell.project.placeholder': 'Unbenanntes Projekt',
  'shell.project.title': 'Der Name des Projekts — unter ihm speichert „Speichern“ es, und jeder Export trägt ihn.',
  'shell.project.title.unnamed': 'Der Name des Projekts — unter ihm speichert „Speichern“ es, und jeder Export trägt ihn. Ohne Namen heißen sie nach dem Scan oder dem Bild darin.',
  'shell.project.title.fallback': 'Der Name des Projekts — unter ihm speichert „Speichern“ es, und jeder Export trägt ihn. Ohne Namen heißen sie „{name}“.',

  // Der Chip des Bauteils: seine Zahlen unter seinem Namen.
  'shell.part.counts': '{triangles} Dreiecke · {vertices} Eckpunkte',

  // Eine Datei auf „Laden“, die die App nicht liest.
  'shell.load.textureAlone': '{file} gehört zu einem texturierten Scan — öffne die Datei zusammen mit ihrer OBJ (wähle die OBJ, die .mtl und das Bild auf einmal aus).',
  'shell.load.unsupported': 'Dateityp nicht unterstützt — nimm ein .{extension}-Projekt, STL, PLY, OBJ, 3MF, GLB, STEP, PNG, JPEG oder PDF.',
  'shell.load.modelsOnly': 'Dieses Werkzeug öffnet ein 3D-Modell: STL, PLY, OBJ, 3MF, GLB oder STEP.',

  // Der Agenten-Chip, solange die Agentenverbindung eingeschaltet ist.
  'shell.agent.chip': { $by: 'status', connected: 'Agent: verbunden', refused: 'Agent: abgewiesen', other: 'Agent: lauscht' },
  'shell.agent.status': { $by: 'status', off: 'Aus', waiting: 'Wartet auf den Agenten', connected: 'Mit dem Agenten verbunden', refused: 'Vom Agenten abgewiesen', other: 'Aus' },
  'shell.agent.title': '{status}. Einstellungen → Agenten.',
  'shell.agent.title.detail': '{status} — {detail}. Einstellungen → Agenten.',

  // Ob das Projekt ungespeicherte Änderungen hält, und was die Sicherungspunkte sind.
  'shell.save.dirty': 'Ungespeicherte Änderungen',
  'shell.save.clean': 'Keine ungespeicherten Änderungen',
  'shell.save.localOnly': 'Sicherungspunkte liegen nur in diesem Browser.',
  'shell.save.note': 'Sicherungspunkte und Projektdateien enthalten abgeschlossene Arbeit; schließ offene Zeichnungen ab, bevor du die Seite verlässt. „Speichern“ lädt eine Kopie herunter, die du mitnehmen kannst.',

  // Die Projekttasten. <p>…</p> ist der Teil der Beschriftung, der wegfällt,
  // wenn der Leiste der Platz ausgeht.
  'shell.project.new': 'Neu<p>es Projekt</p>',
  'shell.project.new.title': 'Ein neues Projekt beginnen: Scan, Referenz und Bild werden geschlossen, jede Messung und die Arbeit jedes Arbeitsbereichs verworfen, der Name entfernt — bei ungespeicherten Änderungen erst nach Rückfrage',
  'shell.project.save': 'Speichern<p></p>',
  'shell.project.save.title': 'Scan, Referenz, Bild und jede Messung als eine .{extension}-Datei speichern',
  'shell.project.load': 'Laden<p></p>',
  'shell.project.load.title': 'Ein .{extension}-Projekt öffnen — oder einen einzelnen Scan oder ein Bild, um neu zu beginnen',
  'shell.settings': 'Einstellungen',
  'shell.settings.title': 'Oberflächendesign, Farbmodus, Maussteuerung, Linienbreiten und geführte Hinweise',

  // ---- Der Streifen unter der oberen Leiste: ein Sicherungspunkt einer anderen Seite ----
  'shell.recovery.label': 'Lokale Projektwiederherstellung',
  'shell.recovery.available': 'Ein lokaler Sicherungspunkt ist vorhanden.',
  'shell.recovery.checkpoint': 'Sicherungspunkt',
  'shell.recovery.discard': 'Sicherungspunkt verwerfen',

  // ---- Der Streifen unter der oberen Leiste: der Connector der KI-App ist zu alt ----
  'shell.connector.label': 'ScanRuler-Connector veraltet',
  'shell.connector.old': '<b>Dein ScanRuler-Connector ist veraltet.</b> Deine KI-App hat scanruler-mcp {version} gestartet; dieses ScanRuler braucht {wants} oder neuer, deshalb funktioniert manches, was der Agent anfragt, vielleicht nicht.',
  'shell.connector.old.unknown': '<b>Dein ScanRuler-Connector ist veraltet.</b> Deine KI-App hat ein scanruler-mcp gestartet, das älter ist als {wants}; dieses ScanRuler braucht {wants} oder neuer, deshalb funktioniert manches, was der Agent anfragt, vielleicht nicht.',
  'shell.connector.ask': '<b>Am einfachsten: Frag deinen KI-Agenten.</b> Füg das in seinen Chat ein:',
  'shell.connector.byHand': '<b>Oder von Hand:</b> Ändere die ScanRuler-Einstellung der App auf die unten stehende, dann <b>beende die App vollständig</b> (nicht nur ihr Fenster) <b>und öffne sie wieder</b>. Sind mehrere KI-Apps offen, kann der alte Connector zu einer anderen gehören — eine, die im Hintergrund offen geblieben ist, hält die Verbindung für alle: Beende sie.',
  'shell.connector.step': '<b>{app}</b> — {how}:',
  'shell.connector.how.terminal': 'in einem Terminal ausführen',
  'shell.connector.how.config': 'unter Settings → Developer → Edit Config im Eintrag scanruler "scanruler-mcp" in "scanruler-mcp@latest" ändern, sodass die Zeile lautet',
  'shell.connector.hide': 'Ausblenden',
  'shell.copy': 'Kopieren',

  // ---- Die Warnung, bevor die Agentenverbindung zum ersten Mal angeht ---------
  'shell.agentData.title': 'Deine Daten bleiben dann nicht mehr auf diesem Computer',
  'shell.agentData.what': 'Ohne Agenten bleibt alles in diesem Browser. Ist einer verbunden, wird alles, was der Agent liest — Messungen, Berichte, Bilder des Bauteils, Dateinamen, Notizen und jede Datei, die er selbst öffnet —, vom Agenten und dem KI-Modell dahinter verarbeitet. <b>Läuft dieses Modell nicht auf diesem Computer, geht all das an den Anbieter des Modells</b>, zu dessen Bedingungen.',
  'shell.agentData.own': 'ScanRuler selbst sendet nichts irgendwohin: Die Verbindung reicht nur bis zum Hilfsprogramm des Agenten auf diesem Computer. Verbinde keinen Agenten, während du an Bauteilen arbeitest, die du mit seinem Anbieter nicht teilen darfst.',
  'shell.agentData.once': 'Wird in diesem Browser einmal gefragt. Unter Einstellungen → Agenten lässt sich die Verbindung jederzeit ausschalten.',
  'shell.agentData.connect': 'Agenten verbinden',

  // ---- Die Ansichtsleiste: was in der Ansicht steht und wie es gezeichnet wird ----
  'shell.view.scan': 'Scan',
  'shell.view.scan.title': 'Den Scan zeigen oder ausblenden. Wie er gezeichnet wird, steht im Menü über der Taste',
  'shell.view.scan.none': 'Lade zuerst einen Scan',
  'shell.view.transparent': 'Transparent',
  'shell.view.scan.transparent.title': 'Den Scan transparent zeichnen — was in ihm liegt, die eingepassten Elemente und die angepinnten Messwerte sind dann zu sehen, statt sich hinter der Fläche davor zu verstecken',
  'shell.view.mesh': 'Netz',
  'shell.view.scan.mesh.title': 'Die Dreieckskanten auf dem Scan zeichnen, um zu sehen, wie fein er ist und wo er lückenhaft ist. Die Kanten sind Linien, solange zwischen ihnen Platz ist: Aus der Ferne, wo die Dreiecke kleiner als ein Pixel sind, verlaufen sie zu einer Tönung über dem Bauteil, statt es schwarz zu färben',
  'shell.view.backfaces': 'Rückseiten',
  'shell.view.scan.backfaces.title': 'Die Rückseite jedes Dreiecks einfärben — Löcher im Scan und umgedrehte Normalen sehen dann nicht mehr wie massives Bauteil aus',
  'shell.view.colours': 'Farben',
  'shell.view.scan.colours.title': 'Den Scan in den Farben zeigen, in denen er aufgenommen wurde — seiner Textur — oder einfarbig, in der Scanfarbe der Ansicht. Karten und Einfärbungen werden über beides gezeichnet',
  'shell.view.reference': 'Referenz',
  'shell.view.reference.title': 'Die Referenz zeigen oder ausblenden — im Scan ist sie ein Geist, bei ausgeblendetem Scan massiv; so prüfst du, ob es das richtige Bauteil ist',
  'shell.view.reference.none': 'Lade zuerst die Referenz',
  'shell.view.reference.split': 'In der geteilten Ansicht hat die Referenz ein eigenes Ansichtsfenster',
  'shell.view.reference.ghost': 'Solange der Scan gezeigt wird, ist die Referenz in ihm ein Geist — blende den Scan aus oder teile die Ansicht, um das einzustellen',
  'shell.view.reference.transparent.title': 'Die Referenz transparent zeichnen, solange sie massiv ist',
  'shell.view.reference.mesh.title': 'Die Dreieckskanten auf der Referenz zeichnen — wie fein das Modell exportiert wurde',
  'shell.view.reference.backfaces.title': 'Die Rückseite jedes Dreiecks der Referenz einfärben, solange sie massiv ist — Löcher und umgedrehte Normalen im Modell sehen dann nicht mehr wie massives Bauteil aus',
  'shell.view.elements': 'Elemente',
  'shell.view.elements.title': 'Die Elemente, die Bemaßungen und die Schnitte am Bauteil zeigen oder alle ausblenden — das eigene Auge jedes Eintrags in der Liste bleibt, wie es ist',
  'shell.view.elements.none': 'Noch nichts gemessen — pass ein Element ein oder leg einen Schnitt, dann erscheint es hier',
  'shell.view.labels': 'Beschriftungen',
  'shell.view.labels.title': 'Die Namensschilder und Messwerte am Bauteil zeigen. Die eingepassten Elemente, die Schnitte und die Maßlinien bleiben so oder so',
  'shell.view.surfaces': 'Flächen',
  'shell.view.surfaces.title': 'Den Scan dort einfärben, wo jedes Element eingepasst wurde, in der Farbe des Elements — um zu sehen, auf welcher Fläche es gemessen wurde. Aus wird nur das Element über dem blanken Scan gezeichnet',
  'shell.view.split': 'Geteilte Ansicht',
  'shell.view.split.title': 'Scan und Referenz in zwei Ansichtsfenstern zeigen, die sich gemeinsam drehen, verschieben und zoomen',
  'shell.view.split.none': 'Lade Scan und Referenz, um sie nebeneinander zu vergleichen',
  'shell.view.plot': 'Einfärbung',
  'shell.view.plot.title': 'Die gemessene Abweichung auf den Scan malen. Aus bleibt die blanke Fläche — nichts Gemessenes geht verloren, und die Kennzahlen, die Messwerte und die Pins geben sie weiter an.',
  'shell.view.plot.none': 'Noch nichts gemessen — die Einfärbung kommt mit der Karte',
  'shell.view.onReference': 'Auf Referenz',
  'shell.view.onReference.running': 'Auf Referenz…',
  'shell.view.onReference.title': 'Die Karte auf die Referenz malen statt auf den Scan: die Referenz, eingefärbt nach ihrem Abstand zum Scan. Das zeigt Material der Referenz, das dem Scan fehlt, und Grau, wo kein Scan hinter der Referenz steht.',
  'shell.view.onReference.none': 'Noch nichts gemessen — die Karte auf der Referenz kommt mit der Karte',
  'shell.view.section': 'Schnittansicht',
  'shell.view.section.title': 'Die Teile an einer Ebene aufschneiden, um hineinzusehen — den Scan, die Referenz und alles, was an ihnen gemessen wurde. Geschlossene Teile werden an der Schnittstelle verschlossen; ein offener Scan bleibt eine Schale. Verschieb die Ebene am Pfeil, kipp sie an den Ringen',

  // Die Taste eines Teils in der Ansichtsleiste, gleich welches. {part} ist die Beschriftung der Taste.
  'shell.partKey.changed': 'in seinem Menü anders eingestellt',
  'shell.partKey.menu': '{part}: Darstellung',

  // Die Projektionstaste in der Ecke der Ansicht.
  'shell.projection.perspective': 'Perspektivische Ansicht',
  'shell.projection.orthographic': 'Orthografische Ansicht',
  'shell.projection.perspective.title': 'Perspektivische Ansicht — klick, um die Ansicht parallel (orthografisch) zu zeichnen, wie es das Messen braucht',
  'shell.projection.orthographic.title': 'Parallele (orthografische) Ansicht — klick, um die Ansicht perspektivisch zu zeichnen',

  // Ein Abschnitt des Bedienfelds, hinter seiner Überschrift eingeklappt. {title} ist die Überschrift.
  'shell.fold.open': '{title} aufklappen',
  'shell.fold.close': '{title} einklappen',

  // ---- Die Ansicht ----------------------------------------------------------------
  // Rechtsklick auf das Achsenkreuz in der Ecke.
  'shell.gizmo.menu': 'XYZ-Bezug',
  'shell.gizmo.axes': 'Achsen im Nullpunkt',
  'shell.gizmo.planes': 'XYZ-Ebenen im Nullpunkt',
  // Der Browser hat WebGL verweigert.
  'shell.webgl.title': 'Die 3D-Ansicht konnte nicht gestartet werden.',
  'shell.webgl.why': 'Dieses Werkzeug zeichnet alles mit WebGL, und dein Browser hat sich geweigert, einen WebGL-Kontext anzulegen. Meist heißt das, dass die Hardwarebeschleunigung ausgeschaltet ist oder der Grafiktreiber auf einer Sperrliste steht.',
  'shell.webgl.try': 'Prüf in Firefox <i>Einstellungen → Allgemein → Leistung → Hardwarebeschleunigung verwenden, wenn verfügbar</i> (und dass <code>webgl.disabled</code> in <code>about:config</code> auf <code>false</code> steht), dann lade neu. Hilft das nicht, versuch einen anderen Browser — hochgeladen wird so oder so nichts, die ganze Verarbeitung bleibt auf deinem Rechner.',
  // Das Zahlenfeld an einem Griff, der in der Ansicht gezogen wird.
  'shell.grip.field': 'Die Zahl, die dieser Griff zieht — tipp einen Wert und drück Enter; Escape schließt das Feld',

  // ---- Mitten in der Ansicht, während das Werkzeug arbeitet (in Großbuchstaben) ----
  'shell.busy.loading': 'LÄDT…',
  'shell.busy.fitting': 'PASST EIN…',
  'shell.busy.aligning': 'RICHTET AUS…',
  'shell.busy.volume': 'SUCHT VOLUMENFEHLER…',
  'shell.busy.measuring': 'MISST…',
  'shell.busy.reading': 'LIEST…',
  'shell.busy.searching': 'SUCHT…',

  // ---- Die Statuszeile --------------------------------------------------------------
  // Das Wort an der Lampe, in Großbuchstaben.
  'shell.strip.ready': 'BEREIT',
  'shell.strip.error': 'FEHLER',
  'shell.strip.working': 'ARBEITET',
  'shell.strip.working.percent': 'ARBEITET {percent}%',
  // Was gemessen wurde, in Großbuchstaben: eingepasste Elemente und Bemaßungen.
  'shell.strip.tally': 'ELEMENTE <b>{done}</b> · MESSUNGEN <b>{dims}</b>',
  'shell.strip.tally.partial': 'ELEMENTE <b>{done}</b> von {total} · MESSUNGEN <b>{dims}</b>',
  // Was das Werkzeug gerade tut.
  'shell.strip.loadingReference': 'Referenz wird geladen',
  'shell.strip.loadingImage': 'Bild wird geladen',
  'shell.strip.fitting': 'Elemente werden eingepasst',
  'shell.strip.aligning': 'Scan wird ausgerichtet',
  'shell.strip.mapping': 'Abweichung wird gemessen',
  'shell.strip.volume': 'Volumenfehler werden gesucht',
  'shell.strip.thickness': 'Wandstärke wird gemessen',
  'shell.strip.edges': 'Bildkanten werden erkannt',
  'shell.strip.imprint': 'IMPRESSUM',
  'shell.strip.imprint.title': 'Impressum & Datenschutzerklärung',
  // <l>…</l> ist der Teil, der wegfällt, wenn der Zeile der Platz ausgeht.
  'shell.strip.local': 'NUR LOKAL<l> · DATEIEN VERLASSEN DEINEN BROWSER NIE</l>',
  'shell.strip.agent': 'AGENT VERBUNDEN<l> · WAS ER LIEST, GEHT AN SEIN KI-MODELL</l>',
} satisfies Translation<typeof en>
