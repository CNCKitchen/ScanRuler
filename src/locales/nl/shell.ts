// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/shell'
import type { Translation } from '../../i18n'

// Het kader om elke werkruimte: de bovenbalk, de weergavebalk, de statusbalk en wat over de 3D-weergave wordt getekend.
export default {
  // ---- De bovenbalk ---------------------------------------------------------
  'shell.brand.caption': 'CNC Kitchen · 3D-scananalyse',
  'shell.source.title': 'Broncode (AGPL-3.0-only) op GitHub',
  'shell.source.title.core': 'Broncode van de opensourcekern (AGPL-3.0-only) op GitHub',

  // De tabs van de werkruimten.
  'shell.tab.elements': '3D-meting',
  'shell.tab.elements.title': 'Bollen, cilinders en vlakken inpassen en ertussen meten',
  'shell.tab.deviation': 'Oppervlakteafwijking',
  'shell.tab.deviation.title': 'De scan zo goed mogelijk inpassen op een nominaal onderdeel en het verschil in kaart brengen',
  'shell.tab.thickness': 'Wanddikte',
  'shell.tab.thickness.title': 'De wanddikte van het onderdeel zelf in kaart brengen — zonder referentie',
  'shell.tab.flat': '2D-meting',
  'shell.tab.flat.title': 'Een flatbedscan meten zoals met een meetmicroscoop',

  // De naam van het project.
  'shell.project.name': 'Projectnaam',
  'shell.project.placeholder': 'Naamloos project',
  'shell.project.title': 'De naam van het project — waaronder ‘Opslaan’ het bewaart en waarnaar elke export wordt genoemd.',
  'shell.project.title.unnamed': 'De naam van het project — waaronder ‘Opslaan’ het bewaart en waarnaar elke export wordt genoemd. Zonder naam krijgen ze de naam van de scan of de afbeelding in het project.',
  'shell.project.title.fallback': 'De naam van het project — waaronder ‘Opslaan’ het bewaart en waarnaar elke export wordt genoemd. Zonder naam krijgen ze de naam “{name}”.',

  'shell.part.counts': '{triangles} driehoeken · {vertices} hoekpunten',

  // Een bestand dat de app niet leest.
  'shell.load.textureAlone': '{file} hoort bij een scan met textuur — open het samen met het OBJ-bestand (selecteer het OBJ-bestand, het .mtl-bestand en de afbeelding tegelijk).',
  'shell.load.unsupported': 'Niet-ondersteund bestandstype — gebruik een .{extension}-project, STL, PLY, OBJ, 3MF, GLB, STEP, PNG, JPEG of PDF.',
  'shell.load.modelsOnly': 'Dit programma opent een 3D-model: STL, PLY, OBJ, 3MF, GLB of STEP.',

  // De agent, zolang de agentverbinding aanstaat.
  'shell.agent.chip': { $by: 'status', connected: 'Agent: verbonden', refused: 'Agent: geweigerd', other: 'Agent: wacht' },
  'shell.agent.status': { $by: 'status', off: 'Uit', waiting: 'Wacht op de agent', connected: 'Verbonden met de agent', refused: 'Geweigerd door de agent', other: 'Uit' },
  'shell.agent.title': '{status}. Instellingen → Agents.',
  'shell.agent.title.detail': '{status} — {detail}. Instellingen → Agents.',

  // Niet-opgeslagen wijzigingen, en wat de herstelpunten zijn.
  'shell.save.dirty': 'Niet-opgeslagen wijzigingen',
  'shell.save.clean': 'Geen niet-opgeslagen wijzigingen',
  'shell.save.localOnly': 'Herstelpunten worden alleen in deze browser bewaard.',
  'shell.save.note': 'Herstelpunten en projectbestanden bevatten voltooid werk; rond tekeningen waaraan je bezig bent af voor je de pagina verlaat. ‘Opslaan’ downloadt een kopie die je kunt meenemen.',

  // De projectknoppen. <p>…</p> valt weg als de balk te smal wordt.
  'shell.project.new': 'Nieuw<p> project</p>',
  'shell.project.new.title': 'Een nieuw project beginnen: de scan, de referentie en de afbeelding worden gesloten, elke meting en het werk in elke werkruimte vervallen, de naam verdwijnt — na een vraag om bevestiging als er niet-opgeslagen wijzigingen zijn',
  'shell.project.save': 'Opslaan<p></p>',
  'shell.project.save.title': 'De scan, de referentie, de afbeelding en elke meting als één .{extension}-bestand opslaan',
  'shell.project.load': 'Laden<p></p>',
  'shell.project.load.title': 'Een .{extension}-project openen — of gewoon een scan of afbeelding om nieuw te beginnen',
  'shell.settings': 'Instellingen',
  'shell.settings.title': 'Thema van de interface, kleurmodus, muisbediening, lijndiktes en stapsgewijze hints',

  // ---- De strook onder de bovenbalk: een herstelpunt van een andere pagina ----
  'shell.recovery.label': 'Lokaal projectherstel',
  'shell.recovery.available': 'Er is een lokaal herstelpunt beschikbaar.',
  'shell.recovery.checkpoint': 'Herstelpunt',
  'shell.recovery.discard': 'Herstelpunt verwerpen',

  // ---- De strook onder de bovenbalk: de connector van de AI-app is te oud -----
  'shell.connector.label': 'ScanRuler-connector verouderd',
  'shell.connector.old': '<b>Je ScanRuler-connector is verouderd.</b> Je AI-app heeft scanruler-mcp {version} gestart; deze ScanRuler heeft {wants} of nieuwer nodig, dus een deel van wat de agent vraagt, werkt mogelijk niet.',
  'shell.connector.old.unknown': '<b>Je ScanRuler-connector is verouderd.</b> Je AI-app heeft een scanruler-mcp gestart die ouder is dan {wants}; deze ScanRuler heeft {wants} of nieuwer nodig, dus een deel van wat de agent vraagt, werkt mogelijk niet.',
  'shell.connector.ask': '<b>Het makkelijkst: vraag het je AI-agent.</b> Plak dit in de chat:',
  'shell.connector.byHand': '<b>Of met de hand:</b> wijzig de ScanRuler-instelling van de app in die hieronder, <b>sluit de app volledig af</b> (niet alleen het venster) <b>en open hem opnieuw</b>. Als er meer dan één AI-app openstaat, kan de oude connector van een andere app zijn — een app die op de achtergrond openstaat, houdt de verbinding voor allemaal bezet: sluit die af.',
  'shell.connector.step': '<b>{app}</b> — {how}:',
  'shell.connector.how.terminal': 'voer dit uit in een terminal',
  'shell.connector.how.config': 'wijzig in Settings → Developer → Edit Config, bij scanruler, "scanruler-mcp" in "scanruler-mcp@latest", zodat de regel luidt',
  'shell.connector.hide': 'Verbergen',
  'shell.copy': 'Kopiëren',

  // ---- De waarschuwing voor de agentverbinding voor het eerst aangaat ----------
  'shell.agentData.title': 'Je gegevens blijven dan niet langer op deze computer',
  'shell.agentData.what': 'Zonder agent blijft alles in deze browser. Is er een verbonden, dan wordt wat de agent leest — metingen, rapporten, afbeeldingen van het onderdeel, bestandsnamen, notities en elk bestand dat hij zelf opent — verwerkt door de agent en het AI-model erachter. <b>Tenzij dat model op deze computer draait, gaat dit allemaal naar de aanbieder van het model</b>, onder de voorwaarden van die aanbieder.',
  'shell.agentData.own': 'ScanRuler zelf verstuurt niets: de verbinding gaat alleen naar het hulpprogramma van de agent op deze computer. Verbind geen agent terwijl je aan onderdelen werkt die je niet met zijn aanbieder mag delen.',
  'shell.agentData.once': 'Deze vraag krijg je in deze browser maar één keer. Via Instellingen → Agents schakel je de verbinding op elk moment uit.',
  'shell.agentData.connect': 'Agent verbinden',

  // ---- De weergavebalk: wat er te zien is, en hoe het wordt getekend -----------
  'shell.view.scan': 'Scan',
  'shell.view.scan.title': 'De scan tonen of verbergen. Hoe hij wordt getekend, staat in het menu boven de knop',
  'shell.view.scan.none': 'Laad eerst een scan',
  'shell.view.transparent': 'Transparant',
  'shell.view.scan.transparent.title': 'De scan transparant tekenen — wat erin ligt, de ingepaste elementen en de vastgepinde meetwaarden worden zichtbaar in plaats van achter het oppervlak ervoor te verdwijnen',
  'shell.view.mesh': 'Mesh',
  'shell.view.scan.mesh.title': 'De randen van de driehoeken op de scan tekenen, om te zien hoe fijn hij is en waar hij gaten vertoont. De randen zijn lijnen zolang er ruimte tussen zit: van ver, waar de driehoeken kleiner zijn dan een pixel, vloeien ze samen tot een tint over het onderdeel in plaats van het zwart te maken',
  'shell.view.backfaces': 'Achterkanten',
  'shell.view.scan.backfaces.title': 'De achterkant van elke driehoek kleuren — gaten in de scan en omgekeerde normalen lijken dan niet langer op massief materiaal',
  'shell.view.colours': 'Kleuren',
  'shell.view.scan.colours.title': 'De scan tonen in de kleuren waarin hij is opgenomen — zijn textuur — of effen, in de scankleur van de 3D-weergave. Kaarten en tinten worden over beide getekend',
  'shell.view.reference': 'Referentie',
  'shell.view.reference.title': 'De referentie tonen of verbergen — binnen in de scan is ze een schim, en met de scan verborgen is ze massief; zo controleer je of het het juiste onderdeel is',
  'shell.view.reference.none': 'Laad eerst de referentie',
  'shell.view.reference.split': 'In de gesplitste weergave heeft de referentie een eigen 3D-weergave',
  'shell.view.reference.ghost': 'Zolang de scan zichtbaar is, is de referentie erin een schim — verberg de scan of splits de weergave om dit in te stellen',
  'shell.view.reference.transparent.title': 'De referentie transparant tekenen wanneer ze massief is',
  'shell.view.reference.mesh.title': 'De randen van de driehoeken op de referentie tekenen — hoe fijn het model is geëxporteerd',
  'shell.view.reference.backfaces.title': 'De achterkant van elke driehoek van de referentie kleuren wanneer ze massief is — gaten en omgekeerde normalen in het model lijken dan niet langer op massief materiaal',
  'shell.view.elements': 'Elementen',
  'shell.view.elements.title': 'De elementen, de maten en de doorsneden op het onderdeel tonen, of ze allemaal verbergen — het oogje van elk in de lijst blijft zoals het is',
  'shell.view.elements.none': 'Nog niets gemeten — pas een element in of maak een doorsnede en het verschijnt hier',
  'shell.view.labels': 'Labels',
  'shell.view.labels.title': 'De naamlabels en meetwaarden op het onderdeel tonen. De ingepaste elementen, de doorsneden en de maatlijnen blijven in elk geval staan',
  'shell.view.surfaces': 'Oppervlakken',
  'shell.view.surfaces.title': 'De scan kleuren waar elk element is ingepast, in de kleur van het element — om te zien op welk oppervlak het is gemeten. Uit: alleen het element wordt over de kale scan getekend',
  'shell.view.split': 'Gesplitste weergave',
  'shell.view.split.title': 'De scan en de referentie in twee 3D-weergaven tonen die samen draaien, schuiven en zoomen',
  'shell.view.split.none': 'Laad zowel de scan als de referentie om ze naast elkaar te vergelijken',
  'shell.view.plot': 'Kleurenplot',
  'shell.view.plot.title': 'De gemeten afwijking op de scan kleuren. Uit blijft het kale oppervlak over — er gaat geen meting verloren, en de cijfers, de meetwaarden en de pins blijven haar weergeven.',
  'shell.view.plot.none': 'Nog niets gemeten — de kleurenplot verschijnt samen met de kaart',
  'shell.view.onReference': 'Op referentie',
  'shell.view.onReference.running': 'Op referentie…',
  'shell.view.onReference.title': 'De kaart op de referentie kleuren in plaats van op de scan: de referentie gekleurd volgens haar afstand tot de scan. Zo zie je materiaal van de referentie dat de scan niet heeft, en grijs waar geen scan achter de referentie ligt.',
  'shell.view.onReference.none': 'Nog niets gemeten — de kaart op de referentie komt samen met de kaart',
  'shell.view.section': 'Doorsnede',
  'shell.view.section.title': 'De onderdelen met een vlak opensnijden om erin te kijken — de scan, de referentie en alles wat erop is gemeten. Gesloten onderdelen worden op het snijvlak dichtgemaakt; een open scan blijft een schil. Verschuif het vlak met de pijl, kantel het met de ringen',

  // De knop van een onderdeel op de weergavebalk. {part} is het opschrift van de knop.
  'shell.partKey.changed': 'anders ingesteld in het menu',
  'shell.partKey.menu': '{part}: manier van tekenen',

  // De projectieknop in de hoek van de 3D-weergave.
  'shell.projection.perspective': 'Perspectivische weergave',
  'shell.projection.orthographic': 'Orthografische weergave',
  'shell.projection.perspective.title': 'Perspectivische weergave — klik om parallel (orthografisch) te tekenen, zoals je dat bij meten wilt',
  'shell.projection.orthographic.title': 'Parallelle (orthografische) weergave — klik om in perspectief te tekenen',

  // Een groep in het paneel, ingeklapt achter haar kop. {title} is de kop.
  'shell.fold.open': '{title} uitklappen',
  'shell.fold.close': '{title} inklappen',

  // ---- De 3D-weergave -------------------------------------------------------------
  'shell.gizmo.menu': 'XYZ-referentie',
  'shell.gizmo.axes': 'Assen in het nulpunt',
  'shell.gizmo.planes': 'XYZ-vlakken in het nulpunt',
  'shell.webgl.title': 'De 3D-weergave kon niet worden gestart.',
  'shell.webgl.why': 'Dit programma tekent alles met WebGL, en je browser weigerde een WebGL-context te maken. Meestal betekent dat dat hardwareversnelling uitstaat of dat het grafische stuurprogramma op een blokkeerlijst staat.',
  'shell.webgl.try': 'Controleer in Firefox <i>Instellingen → Algemeen → Prestaties → Hardwareversnelling gebruiken wanneer beschikbaar</i> (en of <code>webgl.disabled</code> in <code>about:config</code> op <code>false</code> staat) en laad de pagina opnieuw. Helpt dat niet, probeer dan een andere browser — er wordt hoe dan ook niets geüpload, alle verwerking blijft op je eigen computer.',
  'shell.grip.field': 'Het getal dat deze greep versleept — typ een waarde en druk op Enter; Escape sluit het veld',

  // ---- Midden in de 3D-weergave terwijl het programma werkt (in hoofdletters) ------
  'shell.busy.loading': 'LADEN…',
  'shell.busy.fitting': 'INPASSEN…',
  'shell.busy.aligning': 'UITLIJNEN…',
  'shell.busy.volume': 'VOLUMEFOUTEN ZOEKEN…',
  'shell.busy.measuring': 'METEN…',
  'shell.busy.reading': 'LEZEN…',
  'shell.busy.searching': 'ZOEKEN…',

  // ---- De statusbalk ----------------------------------------------------------------
  'shell.strip.ready': 'GEREED',
  'shell.strip.error': 'FOUT',
  'shell.strip.working': 'BEZIG',
  'shell.strip.working.percent': 'BEZIG {percent}%',
  'shell.strip.tally': 'ELEMENTEN <b>{done}</b> · MATEN <b>{dims}</b>',
  'shell.strip.tally.partial': 'ELEMENTEN <b>{done}</b> van {total} · MATEN <b>{dims}</b>',
  'shell.strip.loadingReference': 'Referentie laden',
  'shell.strip.loadingImage': 'Afbeelding laden',
  'shell.strip.fitting': 'Elementen inpassen',
  'shell.strip.aligning': 'Scan uitlijnen',
  'shell.strip.mapping': 'Afwijking meten',
  'shell.strip.volume': 'Volumefouten zoeken',
  'shell.strip.thickness': 'Wanddikte meten',
  'shell.strip.edges': 'Randen in de afbeelding herkennen',
  'shell.strip.imprint': 'COLOFON',
  /** In elke taal Duits: dit zijn de wettelijke namen van de twee pagina’s. */
  'shell.strip.imprint.title': 'Impressum & Datenschutzerklärung',
  'shell.strip.local': 'ALLEEN LOKAAL<l> · BESTANDEN VERLATEN JE BROWSER NOOIT</l>',
  'shell.strip.agent': 'AGENT VERBONDEN<l> · WAT HIJ LEEST, GAAT NAAR ZIJN AI-MODEL</l>',
} satisfies Translation<typeof en>
