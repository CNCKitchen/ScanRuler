// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/stage'
import type { Translation } from '../../i18n'

// Wat 3D-meting over het model en in de statusbalk zegt: de hint van het
// moment, de aanwijzing terwijl er iets wordt gemaakt, en het resultaat.
export default {
  // De stapsgewijze hints.
  'hint.openScan': 'Open de scan die je wilt meten',
  'hint.openImage': 'Open de flatbedscan die je wilt meten',
  'hint.thickness': 'Onderdeel geladen — meet de wanddikte',
  'hint.createElement': 'Maak het element zodra de inpassing er goed uitziet',
  'hint.addDimension': 'Voeg de maat toe zodra beide velden zijn ingevuld',
  'hint.pickShape': 'Kies een vorm om op het onderdeel in te passen — klik daarna op dat element op de scan',
  'hint.fitSecond': 'Eén element gemeten — pas een tweede in om ertussen te meten',
  'hint.measureBetween': 'Twee elementen gemeten — meet er nu tussen',
  'hint.deviation.noTarget': 'Nog geen vlak, cilinder of bol — pas er een in de werkruimte 3D-meting in',
  'hint.deviation.chooseTarget': 'Kies het element waartegen je wilt meten',
  'hint.deviation.openReference': 'Open nu de referentie — het nominale onderdeel uit CAD',
  'hint.deviation.align': 'Beide modellen geladen — pas de scan in op de referentie',
  'hint.deviation.measure': 'Uitgelijnd — meet de afwijking',

  // De aanwijzing terwijl op een klik wordt gewacht. ‘{slot}’ is de naam van het veld.
  'stage.scale.firstEnd': 'Klik op de scan — het ene uiteinde van de lengte (punt {no} van 2) · Esc om te stoppen met kiezen',
  'stage.scale.otherEnd': 'Klik op de scan — het andere uiteinde (punt {no} van 2) · Esc om te stoppen met kiezen',
  'stage.section.pickAxis': 'Klik op het element waarlangs je wilt snijden — een vlak, cilinder, kegel, lijn of cirkel — of op een van de vlakken XY, YZ, XZ, of kies in het paneel',
  'stage.section.slide': 'Sleep de pijl om het vlak langs zijn richting te verschuiven, een ring om het te kantelen, of typ de verschuiving in het paneel',
  'stage.section.ready.create': 'Sleep de pijl om het vlak te verschuiven, een ring om het te kantelen · Enter of middelste muisknop om te maken · Esc om te verwerpen',
  'stage.section.ready.save': 'Sleep de pijl om het vlak te verschuiven, een ring om het te kantelen · Enter of middelste muisknop om op te slaan · Esc om te verwerpen',
  'stage.shadow.tilt': 'Sleep een ring om het vlak te kantelen en in een andere richting te kijken',
  'stage.shadow.ready.create': 'Sleep een ring om het vlak te kantelen · Enter of middelste muisknop om te maken · Esc om te verwerpen',
  'stage.shadow.ready.save': 'Sleep een ring om het vlak te kantelen · Enter of middelste muisknop om op te slaan · Esc om te verwerpen',
  'stage.align.pick.primary': 'Klik op de scan — punt {no} van {of} op de zijde die op een vlak komt · Esc om te stoppen met kiezen',
  'stage.align.pick.secondary': 'Klik op de scan — punt {no} van {of} langs de rand die met de as wordt uitgelijnd · Esc om te stoppen met kiezen',
  'stage.align.pick.origin': 'Klik op de scan — punt {no} van {of} voor het nulpunt · Esc om te stoppen met kiezen',
  'stage.align.proposal': 'Dit is de stand die de scan voorstelt — wijzig een kant of een richting in het paneel als die niet klopt, en druk dan op ‘Uitlijning bevestigen’',
  'stage.align.start': 'De coördinaatvlakken tonen waar het onderdeel naartoe gaat — zet via het paneel een zijde op een ervan',
  'stage.align.more': 'Voeg een as (stap 2) of een nulpunt (stap 3) toe als je die nodig hebt — en druk dan op ‘Uitlijning bevestigen’',
  'stage.construct.pointOrScan': 'Klik op de scan of op een puntelement voor ‘{slot}’',
  'stage.construct.scan': 'Klik op de scan om ‘{slot}’ te kiezen · Esc om te stoppen met kiezen',
  'stage.construct.element': 'Klik in de 3D-weergave op een element voor ‘{slot}’ — of kies het in het paneel',
  'stage.dim.element': 'Klik in de 3D-weergave op een element voor ‘{slot}’ — het soort maat volgt uit wat je kiest',
  'stage.dim.ready': 'Enter of middelste muisknop om de maat toe te voegen · Esc om te annuleren',

  // Terwijl een element op de scan wordt ingepast of gekozen.
  'stage.pick.point': 'Klik op het punt van de scan waarnaar je wilt meten',
  'stage.pick.first': {
    $by: 'kind',
    point: 'Klik op het punt dat je wilt meten',
    plane: 'Klik op een punt van het vlak dat je wilt meten',
    other: 'Klik op een punt van de {noun} die je wilt meten',
  },
  'stage.pick.more': {
    $by: 'kind',
    point: 'Punt {no} van {of} — blijf rond het punt klikken',
    line: 'Punt {no} van {of} — blijf langs de lijn klikken',
    plane: 'Punt {no} van {of} — blijf verspreid over het vlak klikken',
    other: 'Punt {no} van {of} — blijf rond de {noun} klikken',
  },
  'stage.ready.create.add': 'Enter of middelste muisknop om te maken · Esc om te verwerpen · klik opnieuw om punten toe te voegen',
  'stage.ready.create.move': 'Enter of middelste muisknop om te maken · Esc om te verwerpen · klik opnieuw om het punt te verplaatsen',
  'stage.ready.save.add': 'Enter of middelste muisknop om op te slaan · Esc om te verwerpen · klik opnieuw om punten toe te voegen',
  'stage.ready.save.move': 'Enter of middelste muisknop om op te slaan · Esc om te verwerpen · klik opnieuw om het punt te verplaatsen',

  // Terwijl een oppervlak met de hand wordt gemarkeerd.
  'stage.mark.target': { $by: 'kind', point: 'het punt', plane: 'het vlak', element: 'het element', other: 'de {noun}' },
  'stage.mark.target.measure': 'het te meten oppervlak',
  'stage.mark.target.fit': 'het oppervlak om op in te passen',
  'stage.mark.esc.discardElement': 'Esc verwerpt het element',
  'stage.mark.esc.discardChanges': 'Esc verwerpt de wijzigingen',
  'stage.mark.esc.live': 'Esc om te navigeren, tweemaal om te verwerpen',
  'stage.mark.esc.closes': 'Esc sluit',
  'stage.mark.esc.liveClose': 'Esc om te navigeren, tweemaal om te sluiten',
  'stage.mark.thenCreate': '{line} · Enter of middelste muisknop om te maken',
  'stage.mark.thenSave': '{line} · Enter of middelste muisknop om op te slaan',

  // De lege 3D-weergave waarmee elke werkruimte opent.
  'start.measure.title': 'Elementen inpassen',
  'start.measure.blurb': 'Laad een scan en klik er elementen op aan om bollen, cilinders en vlakken in te passen en ertussen te meten. STL, PLY, OBJ, 3MF, GLB of STEP, in millimeter — alles blijft in deze browser.',
  'start.scan': 'Scan',
  'start.scan.what': 'Het onderdeel zoals gemeten',
  'start.dropHere': 'Zet het hier neer',
  'start.chooseFile': 'Bestand kiezen…',
  'start.oneToGo': 'Nog één te gaan — laad de scan om hem te meten.',
  'start.dragAnywhere': 'Slepen en neerzetten werkt overal in het venster — het eerste lege vak neemt het bestand op.',
  'start.sample.open': 'Voorbeeldscan openen',
  'start.sample.opening': 'Openen…',
  'start.sample.detail': 'Een koelkastbeugel, 288\u202f582 driehoeken, 4 MB',
  'start.sample.none': 'Geen scan bij de hand? {detail}.',
  'start.sample.unreachable': 'De voorbeeldscan kon niet worden opgehaald. Controleer de verbinding en probeer het opnieuw.',
  'start.sample.refused': 'De voorbeeldscan kon niet worden opgehaald: {status}.',
  'start.dropOverlay': 'Zet je {formats} hier neer',

  // De statusbalk: wat er net is gedaan, en wat nu kan.
  'status.reading': 'Bestand lezen…',
  'status.reading.step': 'STEP-bestand lezen — CAD-oppervlakken in driehoeken verdelen…',
  'status.import.unsupported': 'Niet-ondersteund bestandstype — gebruik STL, PLY, OBJ, 3MF, GLB of STEP.',
  'status.import.textureAlone': '{file} hoort bij een scan met textuur — open het samen met het OBJ-bestand (kies of sleep het OBJ-bestand, het .mtl-bestand en de afbeelding tegelijk, of sleep hun map).',
  'status.anElement': 'Element',
  'status.selectSources': 'Kies de bronelementen in het paneel.',
  'status.created': '{name} gemaakt.',
  'status.updated': '{name} bijgewerkt.',
  'status.created.inHand': { $by: 'kind', other: '{name} gemaakt — ‘{noun}’ blijft actief voor het volgende element; met Esc of Annuleren stop je ermee.' },
  'status.discarded.new': {
    $by: 'kind',
    point: 'Het punt met {n} gemarkeerde punten erop is verworpen — met ‘Herstellen’ in het paneel haal je het terug.',
    plane: 'Het vlak met {n} gemarkeerde punten erop is verworpen — met ‘Herstellen’ in het paneel haal je het terug.',
    element: 'Het element met {n} gemarkeerde punten erop is verworpen — met ‘Herstellen’ in het paneel haal je het terug.',
    other: 'De {noun} met {n} gemarkeerde punten erop is verworpen — met ‘Herstellen’ in het paneel haal je die terug.',
  },
  'status.discarded.edit': 'De bewerking met {n} gemarkeerde punten erop is verworpen — met ‘Herstellen’ in het paneel haal je die terug.',
  'status.restored.new': {
    $by: 'kind',
    point: 'Het punt is terug met zijn {n} gemarkeerde punten — vul de markering aan of wis er delen van, en maak het dan.',
    plane: 'Het vlak is terug met zijn {n} gemarkeerde punten — vul de markering aan of wis er delen van, en maak het dan.',
    element: 'Het element is terug met zijn {n} gemarkeerde punten — vul de markering aan of wis er delen van, en maak het dan.',
    other: 'De {noun} is terug, met {n} gemarkeerde punten — vul de markering aan of wis er delen van, en maak het element dan.',
  },
  'status.restored.edit': 'De bewerking is terug, met {n} gemarkeerde punten — vul de markering aan of wis er delen van, en sla dan op.',
  'status.confined': 'Er wordt alleen binnen de {n} gemarkeerde punten gezocht.',
  'status.pickPoint': 'Klik op het punt van de scan waarnaar je wilt meten.',
  'status.pickSurface': 'Klik op een punt van het oppervlak dat je wilt meten.',
  'status.pickMarkTool': 'Kies een markeergereedschap in het paneel — Venster, Penseel of Lasso — en sleep dan op de scan.',
  'status.nothingSelectable': 'Daar valt niets te selecteren — klik op een ingepast element (gekleurd oppervlak of vorm).',
  'status.pickKind': 'Kies een elementsoort in het paneel om een nieuwe inpassing te beginnen.',
  'status.align.step1': 'Stap 1 — kies 3 punten op de zijde waarop het onderdeel staat, of kies een gemeten element.',

  // Een element opnieuw bewerken.
  'status.edit.construct': '{name} bewerken — wijzig de bronnen of getallen en sla dan op.',
  'status.edit.marked': '{name} bewerken — vul het gemarkeerde oppervlak aan of wis er delen van, en sla dan op.',
  'status.edit.point': '{name} bewerken — klik op de scan om het punt te verplaatsen en sla dan op.',
  'status.edit.picks': '{name} bewerken — klik op de scan om een nieuwe reeks punten te kiezen en sla dan op.',
  'status.edit.surface': '{name} bewerken — klik op de scan om het oppervlak opnieuw te kiezen en sla dan op.',

  // Een klik op een element terwijl een constructie haar bronnen verzamelt.
  'status.source.itself': '{name} kan niet op zichzelf worden gebouwd.',
  'status.source.dependent': '{name} is gebouwd op het element dat je bewerkt — het kan er geen bron van zijn.',
  'status.source.noSlot': 'In deze constructie is er geen open veld voor {name}.',

  // Doorsneden.
  'status.section.start': 'Klik in de 3D-weergave op het element of coördinaatvlak waarlangs je wilt snijden, of kies het in het paneel.',
  'status.section.axisFirst': 'Kies eerst waar de snede dwars op komt — een element of een coördinaatvlak — en klik dan op de scan om het vlak daarheen te verplaatsen.',
  'status.section.shadowAnywhere': 'Een schaduw heeft dezelfde omtrek waar het vlak ook ligt — hij wordt in het midden van het onderdeel getekend.',
  'status.section.noDirection': '{name} heeft geen richting om dwars op te snijden — kies een vlak, cilinder, kegel, lijn of cirkel.',
  'status.section.edit': '{name} bewerken — verschuif of kantel het vlak, klik op de scan om het daarheen te verplaatsen, of kies een ander element, en sla dan op.',
  'status.section.created': '{name} gemaakt — meet in de werkruimte 2D-meting.',
  'status.section.updated': '{name} bijgewerkt — meet in de werkruimte 2D-meting.',
  'status.aSection': 'Doorsnede',

  // Het symmetrievlak dat op de scan is gezocht.
  'status.symmetry.searching': 'Spiegelvlak van de scan zoeken…',
  'status.symmetry.failed': 'Symmetrie zoeken is mislukt.',
  'status.symmetry.scan.seed': 'Het spiegelbeeld past op de scan met σ {sigma} over {matched} van {sampled} steekproefpunten, verfijnd vanuit {seed}.',
  'status.symmetry.scan.plane': 'Het spiegelbeeld past op de scan met σ {sigma} over {matched} van {sampled} steekproefpunten, verfijnd vanuit het {plane}.',
  'status.symmetry.scan.principal': 'Het spiegelbeeld past op de scan met σ {sigma} over {matched} van {sampled} steekproefpunten, vanuit hoofdvlak {no}.',
  'status.symmetry.scan.face': 'Het spiegelbeeld past op de scan met σ {sigma} over {matched} van {sampled} steekproefpunten, vanuit een van de zijderichtingen van het onderdeel.',
  'status.symmetry.marked.seed': 'Het spiegelbeeld past op het gemarkeerde oppervlak met σ {sigma} over {matched} van {sampled} steekproefpunten, verfijnd vanuit {seed}.',
  'status.symmetry.marked.plane': 'Het spiegelbeeld past op het gemarkeerde oppervlak met σ {sigma} over {matched} van {sampled} steekproefpunten, verfijnd vanuit het {plane}.',
  'status.symmetry.marked.principal': 'Het spiegelbeeld past op het gemarkeerde oppervlak met σ {sigma} over {matched} van {sampled} steekproefpunten, vanuit hoofdvlak {no}.',
  'status.symmetry.marked.face': 'Het spiegelbeeld past op het gemarkeerde oppervlak met σ {sigma} over {matched} van {sampled} steekproefpunten, vanuit een van de zijderichtingen van het onderdeel.',
  'status.symmetry.loose': '{note} Een losse overeenkomst: misschien is het onderdeel om geen enkel vlak symmetrisch, of lag het startvlak te ver weg — probeer een ander startvlak.',

  // Het zwaartepunt, op de scan gemeten.
  'status.centroid.measuring': 'Zwaartepunt meten…',
  'status.centroid.failed': 'Het zwaartepunt kon niet worden gemeten.',
  'status.centroid.marked': 'Het zwaartepunt van het oppervlak van de {n} gemarkeerde punten — van de oppervlakte, niet van een volume.',
  'status.centroid.closed': 'Het zwaartepunt van het omsloten volume, {volume}.',
  'status.centroid.open': 'De scan is open — dit is het zwaartepunt van het oppervlak, niet van een volume.',

  // Wat de statusbalk zegt zodra een scan open is.
  'status.loaded.units': {
    $by: 'units',
    cm: 'Gelezen in centimeter en omgerekend naar millimeter.',
    m: 'Gelezen in meter en omgerekend naar millimeter.',
    in: 'Gelezen in inch en omgerekend naar millimeter.',
    other: 'Gelezen in {units} en omgerekend naar millimeter.',
  },
  'status.loaded.coloured': 'Ingekleurd vanuit {files}.',
  'status.loaded.textureMissing': 'Bij deze OBJ hoort een textuur ({files}) die niet is meegekomen — open het OBJ-bestand, het bijbehorende .mtl-bestand en de afbeelding samen (selecteer ze alle drie, of sleep hun map) om de scan in kleur te zien.',
  'status.loaded.step': 'Uit STEP in driehoeken verdeeld, op {tolerance} nauwkeurig.',
  'status.loaded.step.faces': { one: '{n} oppervlak is niet omgezet.', other: '{n} oppervlakken zijn niet omgezet.' },
  'status.loaded.step.faces.open': {
    one: '{n} oppervlak is niet omgezet — het onderdeel is {places} open.',
    other: '{n} oppervlakken zijn niet omgezet — het onderdeel is {places} open.',
  },
  'status.loaded.step.incomplete': 'De omzetting is onvolledig.',
  'status.loaded.step.incomplete.open': 'De omzetting is onvolledig — het onderdeel is {places} open.',
  'status.loaded.step.places': { one: 'op één plaats', other: 'op {n} plaatsen' },
  'status.loaded.large': 'Grote mesh ({n} driehoeken) — inpassen kan even duren. Kies een elementsoort om te beginnen.',
  'status.loaded.ready': 'Kies een elementsoort in het paneel om te beginnen met meten.',
  'status.loaded.noSize.meshroom': 'Fotogrammetrie geeft een onderdeel geen ware grootte: met ‘Onderdeel schalen’, onder ‘Uitlijning’, stel je die in met een lengte die je op het echte onderdeel hebt gemeten.',
  'status.loaded.noSize.off': 'Het meet {across} — de eenheid lijkt niet te kloppen: met ‘Onderdeel schalen’, onder ‘Uitlijning’, stel je de grootte in met een lengte die je op het echte onderdeel hebt gemeten.',

  // Wat er van het splitsen van scherpe randen is geworden.
  'status.crease.budget': 'Scherpe randen worden glad getekend: elke rand vanaf {deg}° scherp tekenen zou meer hoekpunten toevoegen dan de scan heeft — probeer een grotere hoek.',
  'status.crease.scan': 'Deze mesh lijkt op een scan, dus de randen worden glad getekend — zet ‘Scherpe randen’ op ‘Altijd scherp’ om ze toch te splitsen, vanaf een hoek die de ruis niet haalt.',
  'status.crease.off': 'Scherpe randen glad getekend.',
  'status.crease.none': 'Geen randen van {deg}° of meer om te splitsen op deze mesh.',
  'status.crease.sharp': 'Scherpe randen scherp getekend.',
  'status.crease.split': {
    one: 'Randen vanaf {deg}° scherp getekend — {n} hoekpunt gesplitst.',
    other: 'Randen vanaf {deg}° scherp getekend — {n} hoekpunten gesplitst.',
  },

  // Gevraagd voor een scan een andere met metingen vervangt.
  'stage.replaceScan': {
    one: '{file} openen vervangt de scan, en de meting erop — elementen, maten en doorsneden — verdwijnt mee. Doorgaan?',
    other: '{file} openen vervangt de scan, en de {n} metingen erop — elementen, maten en doorsneden — verdwijnen mee. Doorgaan?',
  },
} satisfies Translation<typeof en>
