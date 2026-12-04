<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Export nach SolidWorks — Plan

Status: nicht gebaut (2026-12-04).

Was ScanRuler heute schon an SolidWorks übergeben kann, wo es hakt, und in
welchen Schritten ein Export entsteht, der in SolidWorks als brauchbares
Teil ankommt — erst als saubere Geometrie, dann als Bezugssystem, zuletzt
als parametrischer Feature-Baum.

## 1. Was es schon gibt

| Woher | Was | Format | Was in SolidWorks ankommt |
| --- | --- | --- | --- |
| 3D Measure, **Export STEP** (`src/core/exportStep.ts`) | gemessene Elemente: Ebenen als Flächen, Zylinder und Kugeln als Volumen, Schnitte als Kurven, Schattenkörper | STEP AP214, analytisch | Volumen- und Flächenkörper, Kurven; **keine** Referenzebenen oder -achsen |
| Reverse engineer, **Export body STEP** (`plugins/reverse/core/kernel.ts`, `kernelStep.ts`) | die sichtbaren Körper, jeder ein Teil mit Name und Farbe | STEP aus OCCT | Multibody-Teil ohne Feature-Baum; Loop-Richtung schon für strenge Leser (Onshape, SolidWorks) korrigiert, `verify` prüft das |
| Mesh Tools, **Reduce mesh** | Netz innerhalb einer Toleranz, Dreiecks-Limit | STL, 3MF | Grafik-, Flächen- oder Volumenkörper aus Facetten (SolidWorks nimmt bis etwa 500 000 Dreiecke als Volumen) |
| 3D Measure, Schnittblatt | Schnitt als Zeichnung | DXF, SVG | Skizze über *Einfügen → DXF/DWG* |
| Scan | ganzes Netz oder Punktwolke | STL, 3MF, PLY, XYZ | Netz bzw. Punktwolke (ScanTo3D) |

Die Geometrie kommt also schon heute an. Es fehlen drei Dinge:

1. **Die Ausrichtung.** ScanRuler arbeitet mit Z nach oben. In SolidWorks
   ist Y oben (Vorderansicht = XY). Ein Teil aus ScanRuler liegt dort auf
   dem Rücken, und die Normansichten passen nicht.
2. **Bezüge.** Eine 3-2-1-Ausrichtung und gemessene Ebenen und Achsen
   kommen als Flächenkörper an, nicht als Referenzgeometrie
   (Bezugsebene, Achse, Koordinatensystem), auf die man skizzieren und
   bemaßen kann.
3. **Der Feature-Baum.** Reverse engineer hat Skizzen mit Bedingungen und
   Maßen, Extrusionen, Rotationen, Verrundungen, Bohrungen, Muster. Das
   STEP-Format trägt nur den fertigen Körper. FeatureWorks erkennt einen
   Teil davon wieder, verliert aber Maße, Bedingungen und Absicht.

## 2. Ziel

Ein Klick **Export für SolidWorks** im Reverse engineer (und in reduzierter
Form in 3D Measure) liefert:

- `name.step`, den Körper wie heute, optional in SolidWorks-Ausrichtung;
- `name.swb`, ein Makro, das in einem leeren Teil Koordinatensystem,
  Bezugsebenen und -achsen anlegt und den Feature-Baum nachbaut, so weit er
  sich übersetzen lässt;
- eine kurze Textdatei bzw. Statuszeile: was übersetzt wurde, was nicht,
  und warum.

Gemessen wird der Erfolg so: Ein Teil aus dem Reverse engineer wird in
SolidWorks durch das Makro gebaut und liegt **innerhalb von 0,001 mm** am
exportierten STEP-Körper (Volumen, Flächenzahl, größter Abstand). Toleranzen
werden nicht gelockert, um einen Test grün zu bekommen.

## 3. Schritte

### Phase 1 — STEP, das SolidWorks ohne Rückfrage nimmt

Klein, sofort nützlich, unabhängig von allem Weiteren.

1. **Testteile festlegen.** Mindestens sechs Teile aus den vorhandenen
   Akzeptanztests bzw. der Agent-Runde: ein Prisma mit Bohrungen, ein
   Drehteil, ein Teil mit Verrundungen und Fasen, ein geschaltes Teil, ein
   Mehrkörper-Teil, ein Teil mit B-Spline-Flächen (Fit surface / Network).
2. **Manuelle Importprüfung in SolidWorks.** Pro Teil: Importdiagnose ohne
   Fehler, ein Volumenkörper pro Körper, Namen und Farben im
   FeatureManager, Einheit mm. Ergebnis als Tabelle in diesem Dokument.
   (SolidWorks läuft nicht in CI; das ist ein Release-Check, kein
   automatischer Test.)
3. **Option „Y nach oben (SolidWorks)“** beim STEP-Export beider
   Arbeitsbereiche: eine feste Drehung (+90° um X) beim Schreiben, nicht an
   der Szene. Gespeichert wie die STEP-Art pro Browser. Reine Mathematik in
   `src/core/`, getestet ohne Browser.
4. **Schema-Kopf.** Prüfen, ob AP242 (`AP242_MANAGED_MODEL_BASED_3D_ENGINEERING`)
   bei Namen und Farben besser ankommt als AP214. Nur umstellen, wenn
   der Test in 2. das belegt.
5. **Handbuch.** Abschnitt *Nach SolidWorks* in `docs/manual.md`: welcher
   Export für welchen Zweck, die Import-Einstellungen für STL/3MF (Volumen
   vs. Fläche vs. Grafik), DXF ins Skizzenblatt.

### Phase 2 — Bezüge als Referenzgeometrie

STEP kann SolidWorks keine Bezugsebene unterschieben; das geht nur über die
API. Darum hier der erste, kleine Makro-Schreiber.

1. **Makroformat klären (Spike, zuerst).** Kandidat ist `.swb` (SolidWorks
   Basic, reiner Text, direkt über *Extras → Makro → Ausführen*). `.swp` ist
   ein binärer VBA-Container und scheidet aus; VSTA (`.cs`/`.vb`) braucht
   einen Build-Schritt beim Anwender. Prüfen in der aktuellen
   SolidWorks-Version: läuft eine `.swb` noch ohne Warnung, und welche
   Aufrufe (`InsertRefPlane`, `InsertAxis2`, `InsertCoordinateSystem`,
   `SelectByID2`) sind dort verfügbar. Fällt `.swb` aus, wird es ein
   VBA-Modul (`.bas`) zum Import in den Makro-Editor.
2. **`src/core/solidworksMacro.ts`**: ein kleiner Schreiber, der aus
   einer Liste von Befehlen Makrotext erzeugt: Kopf, Fehlerbehandlung pro
   Schritt, Meldung am Ende. Die SolidWorks-API rechnet in **Metern und
   Bogenmaß**: die Umrechnung sitzt an genau einer Stelle, mit
   `units-ok`-Kommentar.
3. **Aus 3D Measure:** die Ausrichtung als Koordinatensystem *ScanRuler*,
   jede Ebene als Bezugsebene (durch drei Punkte), jede Achse/Zylinderachse
   als Achse (durch zwei Punkte), Punkte als Referenzpunkte, jeweils unter
   dem Elementnamen. Die Geometrie selbst bleibt im STEP.
4. **Tests:** Golden-File-Tests auf den Makrotext (Vitest), plus ein
   Test, dass jede Koordinate im Makro die Koordinate im STEP ist, nur in
   Metern.

### Phase 3 — Feature-Baum aus dem Reverse engineer

Der eigentliche Gewinn, und der größte Teil der Arbeit. Lebt ganz in
`plugins/reverse/core/` (Plugin-Grenze: nichts in `src/` kennt Features)
und nutzt den Schreiber aus Phase 2.

**Übersetzung, in dieser Reihenfolge gebaut:**

| ScanRuler | SolidWorks | Anmerkung |
| --- | --- | --- |
| Skizze auf Welt-, Element- oder Offset-Ebene | Skizze auf Standard- oder Bezugsebene | Ebene aus Phase 2; `radial` als Ebene im Winkel zur Achse |
| Linie, Bogen, Kreis, Punkt | `CreateLine`, `CreateArc`, `CreateCircle`, `CreatePoint` | Blattkoordinaten u/v auf das Skizzensystem der Ebene abbilden — größte Fehlerquelle, eigener Test pro Ebenenart |
| Spline | `CreateSpline2` über die Stützpunkte | genauer Kurvenvergleich im Test; weicht die Kurve ab, als Punktkette mit Hinweis |
| Bedingungen (horizontal, vertikal, parallel, senkrecht, tangential, koinzident, konzentrisch, gleich, symmetrisch, kollinear, auf Kurve) | `SketchAddConstraints` | `inferred` Bedingungen mitnehmen; was ScanRuler bloß annimmt, darf SolidWorks nicht überbestimmen |
| Maße (Länge, Abstand, Winkel, Radius, Durchmesser) | `AddDimension2` + Wert setzen | Ausdrücke (`exprs`) als globale Variablen in *Gleichungen* |
| Extrusion: Abstand, symmetrisch, bis Ebene, bis nächste, durch alles | `FeatureExtrusion3` / `FeatureCut4` | Verjüngung → Formschräge; `toFace`/`toBody` über Punktauswahl auf der Fläche |
| Rotation | `FeatureRevolve2` | Achse: Skizzenlinie oder Bezugsachse |
| Verrundung, Fase | `FeatureFillet3`, `InsertFeatureChamfer` | Kanten über einen Punkt auf der Kante auswählen, den der Kernel beim Export liefert |
| Bohrung, Gewinde | einfache Bohrung als Schnitt; Gewinde als kosmetisches Gewinde | Bohrungsassistent erst später |
| Schale, Spiegeln, Muster (linear/kreisförmig), Boolesch | `InsertFeatureShell`, `InsertMirrorFeature2`, `FeatureLinearPattern4`, `FeatureCircularPattern5`, `InsertCombineFeature` | |

**Was sich nicht übersetzen lässt** — Fit surface, Trim, Network, Split nach
Scan, Loft und Sweep über gefittete Profile, Move face, Delete face: das
Makro baut bis zum ersten solchen Feature parametrisch und **importiert ab
dort den STEP-Körper** des Zwischenstands als Körper. Kein stilles
Weglassen. Die Statuszeile nennt das erste nicht übersetzte Feature.

**Flächen- und Kantenwahl.** ScanRuler findet Flächen über Fingerabdrücke,
SolidWorks über Auswahl im Raum. Beim Export fragt der Kernel pro
referenzierter Fläche/Kante einen Punkt im Inneren ab, der zum Zeitpunkt des
Features eindeutig ist. Das Makro wählt mit `SelectByID2` an diesem Punkt.
Wird nichts getroffen, bricht das Makro mit dem Feature-Namen ab, statt das
falsche zu wählen.

**Prüfung im Makro.** Am Ende vergleicht das Makro Volumen und Flächenzahl
des gebauten Teils mit den Werten, die ScanRuler ins Makro schreibt, und
meldet die Abweichung. Das ist die Gegenprobe, die SolidWorks selbst macht,
weil CI das nicht kann.

### Phase 4 — Agent und Oberfläche

1. **Oberfläche:** Knopf *Export für SolidWorks* neben *Export body STEP*
   (Reverse engineer) und *Export STEP* (3D Measure). Lädt `.step` und
   `.swb` zusammen (ein ZIP nur, wenn nötig; erst prüfen, ob zwei
   Downloads in einem Klick zuverlässig gehen).
2. **MCP:** ein Befehl `reverse_export_solidworks { path, upY? }`, der
   STEP und Makro schreibt und die Übersetzungsliste zurückgibt; analog für
   die Elemente. Danach die Befehlsliste neu erzeugen
   (`UPDATE_MCP_COMMANDS=1 npx vitest run tests/mcpCommands.test.ts`) und
   `plugins/reverse/guides/model-reference.md` ergänzen.
3. **CHANGELOG:** je Phase ein Eintrag unter `## Unreleased`.

## 4. Regeln, die gelten

- **Plugin-Grenze:** Phase 2 in `src/core/`, Phase 3 in
  `plugins/reverse/core/`. Der Build muss ohne das Reverse-Plugin stehen.
- **Einheiten:** Oberflächentext über `src/core/units.ts`; Meter im
  Makro und Millimeter im STEP sind Dateiinhalt und tragen `units-ok`.
- **Lizenzen:** keine neue Abhängigkeit. Die Makro-Aufrufe stammen aus
  der öffentlichen SolidWorks-API-Hilfe. Code aus GPL-Projekten (z. B.
  FreeCAD-Importer) wird nicht übernommen.
- **Numerik ohne Browser:** Achsentausch, Punktwahl auf Flächen,
  Blatt-zu-Skizze-Abbildung laufen in Vitest ohne DOM.
- **Neue Dateien** mit SPDX-Zeile.

## 5. Offene Fragen

1. **Welche SolidWorks-Version** soll bedient werden, und ist eine Lizenz
   für die manuellen Prüfungen (Phase 1.2, 2.1, 3) vorhanden? Ohne sie
   bleibt alles nach Phase 1 ungeprüft.
2. **Reicht ein „dummer“ Körper mit Bezügen** (Phase 1 + 2), oder ist der
   parametrische Baum (Phase 3) das eigentliche Ziel? Phase 3 ist etwa
   dreimal so viel Arbeit wie 1 und 2 zusammen.
3. **Y nach oben** als Voreinstellung für den SolidWorks-Export, oder
   nur als Option?
4. **`.swb` oder `.bas`:** hängt vom Spike in Phase 2.1 ab.
5. **Bohrungsassistent** (genormte Bohrungen, Gewinde) in Phase 3 oder
   später?

## 6. Reihenfolge und Umfang (grob)

| Phase | Ergebnis | Aufwand |
| --- | --- | --- |
| 1 | STEP geprüft, Y-oben-Option, Handbuch | klein |
| 2 | Makro-Schreiber, Bezüge aus 3D Measure | mittel |
| 3a | Skizzen, Bedingungen, Maße, Extrusion, Rotation | groß |
| 3b | Verrundung, Fase, Schale, Spiegeln, Muster, Boolesch, Bohrung | groß |
| 3c | Rückfall auf STEP-Körper für den Rest | mittel |
| 4 | Knopf, MCP-Befehl, Doku, CHANGELOG | klein |
