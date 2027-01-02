// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/align'
import type { Translation } from '../../i18n'

// De groep Uitlijning van het paneel 3D-meting: automatisch uitlijnen, het
// venster met drie stappen, symmetrie, verplaatsen met getallen en schalen.
export default {
  'align.title': 'Uitlijning',
  'align.info.what': 'Waar X, Y, Z en het nulpunt op het onderdeel liggen. Zolang dat niet is ingesteld, ligt de scan in de stand waarin de scanner hem achterliet, en zeggen hoogtes, verschuivingen en alles wat tegen een as wordt gemeten, niets.',
  'align.info.auto': '<b>Automatisch uitlijnen</b> leest de stand van de scan zelf af: de richtingen waar de meeste zijden haaks op staan, de as waarlangs de ronde wanden lopen, en de kant waarop het onderdeel stond — een open scan is open waar hij stond, en een vlakke rand waarin hij eindigt, telt als de ontbrekende zijde. Dezelfde drie stappen gaan dan ingevuld open, met een voorbeeld op het onderdeel — wijzig welke kant onder ligt of welke kant X op loopt, of vervang een stap, voordat er iets wordt toegepast. Een onderdeel zonder vlakke zijden en zonder ronde wanden krijgt zijn hoofdassen, en dat is een gok.',
  'align.info.steps': '<b>Onderdeel uitlijnen</b> plaatst het in hoogstens drie stappen — zet een zijde op een coördinaatvlak, laat een rand of boring langs een as lopen, leg het nulpunt op een hoek. Elke stap neemt een gemeten element — de nauwkeurige keuze, want het middelt duizenden scanpunten — of punten die je rechtstreeks op de scan aanklikt, en de 3D-weergave toont elke keuze eerst ten opzichte van de coördinaatvlakken voordat er iets wordt toegepast.',
  'align.info.symmetry': '<b>Symmetrie gebruiken</b>, in het venster Onderdeel uitlijnen, legt de stand vast op het spiegelvlak van het onderdeel zelf: het vlak wordt op de scan gezocht — of overgenomen van een al gemeten symmetrievlak — de as die het dichtst bij zijn normaal ligt, wordt erop gedraaid en het nulpunt wordt op het vlak gelegd. Het vlak is dan een coördinaatvlak van het onderdeel, precies wat je nodig hebt voor een schets in het midden en voor spiegelen. Is er nog geen stand ingesteld, dan begint het met die van Automatisch uitlijnen.',
  'align.info.manual': '<b>Verplaatsen / draaien met getallen</b> past in plaats daarvan een transformatie toe die je al kent. Beide worden in het onderdeel vastgelegd, en <b>Uitlijning resetten</b> zet het terug.',
  'align.info.scale': '<b>Onderdeel schalen</b> geeft de scan zijn ware grootte — voor een fotogrammetriescan, die er zelf geen heeft — op basis van een lengte die op de scan is gemeten en dezelfde lengte op het echte onderdeel.',
  'align.auto': 'Automatisch uitlijnen',
  'align.start': 'Onderdeel uitlijnen',
  'align.reset': 'Uitlijning resetten',

  // Verplaatsen / draaien met getallen.
  'align.manual.start': 'Verplaatsen / draaien met getallen',
  'align.manual.title': 'Onderdeel verplaatsen / draaien',
  'align.manual.info.what': 'Hoe ver het onderdeel wordt verplaatst ({unit}) en hoe ver het wordt gedraaid (°) volgens de globale assen.',
  'align.manual.info.order': 'Eerst draait het om het nulpunt — om X, dan Y, dan Z — en daarna wordt het verplaatst, zodat een draaiing en een verschuiving die je samen invoert, zich altijd hetzelfde gedragen.',
  'align.manual.mx': 'Verplaatsen X ({unit})',
  'align.manual.my': 'Verplaatsen Y ({unit})',
  'align.manual.mz': 'Verplaatsen Z ({unit})',
  'align.manual.rx': 'Draaien om X ({unit})',
  'align.manual.ry': 'Draaien om Y ({unit})',
  'align.manual.rz': 'Draaien om Z ({unit})',
  'align.manual.apply': 'Onderdeel verplaatsen',

  // Het venster Onderdeel uitlijnen: drie stappen.
  'align.box.info.steps': 'Drie stappen, en alleen de eerste is verplicht. De coördinaatvlakken in de 3D-weergave zijn waar het onderdeel naartoe gaat; het beweegt live mee met elke keuze, en er wordt niets toegepast tot je op <b>Uitlijning bevestigen</b> drukt.',
  'align.box.info.plane': '<b>1 · Op een vlak zetten</b> — gebruik een gemeten vlak of cilinder, of kies 3 punten op één zijde van het onderdeel. Geef dan aan welke kant van het onderdeel dat is: de onderkant komt op het grondvlak, een voorkant op het voorvlak, enzovoort.',
  'align.box.info.axis': '<b>2 · Uitlijnen met een as</b> — gebruik een gemeten vlak of cilinder (de normaal of de as is de richting), of kies 2 punten langs een rand, en geef aan welke kant die richting op moet lopen, zodat het onderdeel niet op het vlak kan draaien. Een element middelt duizenden scanpunten, terwijl een gekozen punt één plek met ruis is; pas dus eerst de zijde of de boring in als de richting nauwkeurig moet zijn. Kies je punten, dan loopt de rand van je 1e naar je 2e punt.',
  'align.box.info.zero': '<b>3 · Naar nulpunt verplaatsen</b> — kies de hoek of het element dat X0 Y0 Z0 wordt. Alleen een nulpunt werkt ook, als je enkel de oorsprong wilt verplaatsen.',
  'align.box.info.zeroes': 'Wat een stap al vastlegt, zet hij ook op nul — een zijde op het grondvlak ligt op hoogte 0 — en de eerste uitlijning centreert het onderdeel op wat nog vrij is.',
  'align.step.plane': 'Op een vlak zetten',
  'align.step.axis': 'Uitlijnen met een as',
  'align.step.zero': 'Naar nulpunt verplaatsen',
  'align.step.optional': 'optioneel',
  'align.slot.face': 'Zijde',
  'align.slot.direction': 'Richting',
  'align.slot.zero': 'Nulpunt',
  'align.slot.face.is': 'Dit is de',
  'align.slot.direction.runs': 'Loopt richting',
  'align.select': 'Kiezen…',
  'align.select.picked': { one: 'Gekozen punt ✓', other: '{n} gekozen punten ✓' },
  'align.select.picking': 'Kiezen — {have} / {need} op de scan…',
  'align.select.pick': { one: '+ Punt op de scan kiezen…', other: '+ {n} punten op de scan kiezen…' },

  // Welke kant van het onderdeel de zijde van stap 1 is.
  'align.face.z-': 'Onderkant — wijst omlaag (−Z)',
  'align.face.z+': 'Bovenkant — wijst omhoog (+Z)',
  'align.face.y-': 'Voorkant — wijst naar je toe (−Y)',
  'align.face.y+': 'Achterkant — wijst van je af (+Y)',
  'align.face.x+': 'Rechterkant — wijst naar rechts (+X)',
  'align.face.x-': 'Linkerkant — wijst naar links (−X)',

  // Welke kant de richting van stap 2 op loopt.
  'align.edge.x+': '+X — naar rechts',
  'align.edge.x-': '−X — naar links',
  'align.edge.y+': '+Y — van je af',
  'align.edge.y-': '−Y — naar je toe',
  'align.edge.z+': '+Z — omhoog',
  'align.edge.z-': '−Z — omlaag',

  'align.symmetry': 'Symmetrie gebruiken',
  'align.symmetry.title': 'Het spiegelvlak van het onderdeel op de scan zoeken — of een al gemeten symmetrievlak gebruiken — en deze stand erop vastleggen: de as die het dichtst bij zijn normaal ligt, erop gedraaid, het nulpunt op het vlak gelegd. Is er nog niets ingesteld, dan is de stand van ‘Automatisch uitlijnen’ het begin. Er wordt niets toegepast tot je op ‘Uitlijning bevestigen’ drukt',
  'align.confirm': 'Uitlijning bevestigen',
  'align.undoPoint': 'Punt ongedaan maken',

  // Waarom de gekozen referenties geen uitlijning opleveren.
  'align.error.pointsOnLine': 'De drie gekozen punten liggen op een lijn — spreid ze verder uit.',
  'align.error.pointsCoincide': 'De twee gekozen punten vallen samen — kies ze verder uit elkaar.',
  'align.error.levelDirection': 'Waterpas zetten vraagt een richting — gebruik een vlak, cilinder, lijn of drie gekozen punten.',
  'align.error.rotationDirection': 'De draaistap vraagt een richting — gebruik een vlak, cilinder, lijn of twee gekozen punten.',
  'align.error.sameAxis': 'Waterpas zetten en draaien kunnen niet dezelfde as gebruiken.',
  'align.error.parallel': 'Deze twee richtingen zijn evenwijdig — ze kunnen de draaiing niet bepalen. Gebruik een ander element of andere punten.',
  'align.error.failed': 'Uitlijnen mislukt.',

  // De statusbalk terwijl en nadat het onderdeel wordt verplaatst.
  'align.status.aligning': 'Onderdeel uitlijnen…',
  'align.status.aligned': 'Onderdeel uitgelijnd — {deg}° gedraaid, {moved} verplaatst. Elementen en maten zijn mee verplaatst.',
  'align.status.moved': 'Onderdeel verplaatst — {deg}° gedraaid, {moved} verplaatst. Elementen en maten zijn mee verplaatst.',
  'align.status.reset': 'Uitlijning gereset — het onderdeel staat weer in de coördinaten van de scan.',

  // Automatisch uitlijnen: de statusbalk en de toelichting in het venster.
  'align.auto.reading': 'Automatisch uitlijnen — richtingen van het onderdeel van de scan aflezen…',
  'align.auto.check': 'Automatisch uitlijnen — controleer het voorbeeld van de stand en druk dan op ‘Uitlijning bevestigen’.',
  'align.auto.failed': 'Automatisch uitlijnen mislukt.',
  'align.auto.tooLittle': 'Te weinig oppervlak om uit te lijnen.',
  'align.auto.note': '{read} {stands} {change}',
  'align.auto.note.square': '{read} {square} {stands} {change}',
  'align.auto.read.principal': 'De scan toont geen zijderichtingen en geen ronde wanden, dus dit zijn de hoofdassen van de punten — een gok.',
  'align.auto.read.axis': 'Van de scan afgelezen: de hoofdas uit de ronde wanden ({walls} van het oppervlak); {faces} van het oppervlak bestaat uit zijden haaks op de assen.',
  'align.auto.read.axisZero': 'Van de scan afgelezen: de hoofdas uit de ronde wanden ({walls} van het oppervlak), met nul op die as; {faces} van het oppervlak bestaat uit zijden haaks op de assen.',
  'align.auto.read.faces': 'Van de scan afgelezen: {faces} van het oppervlak bestaat uit zijden haaks op deze assen.',
  'align.auto.read.facesWalls': 'Van de scan afgelezen: {faces} van het oppervlak bestaat uit zijden haaks op deze assen, en nog eens {walls} uit wanden die erlangs lopen.',
  'align.auto.square.settled': 'De grootste zijde (haaks op {axis}, {area}) staat {tilt} uit de haak; de zijden haaks op elke as wijken er met {each} van af, gewogen naar oppervlakte.',
  'align.auto.square.largest': 'Haaks gezet op de grootste zijde (haaks op {axis}, {area}) — die staat er {tilt} naast; de zijden haaks op elke as wijken er met {each} van af, gewogen naar oppervlakte.',
  'align.auto.stands': {
    $by: 'base',
    'open-side': 'Het onderdeel staat op de kant waar de scan open is, met de lange zijde langs X.',
    face: 'Het onderdeel staat op zijn grootste vlakke zijde, met de lange zijde langs X.',
    'axis-end': 'Het onderdeel staat op een uiteinde van zijn hoofdas, met de lange zijde langs X.',
    extent: 'Het onderdeel staat op zijn vlakste kant, met de lange zijde langs X.',
    other: 'Het onderdeel staat op zijn vlakste kant, met de lange zijde langs X.',
  },
  'align.auto.change': 'Wijzig hieronder een kant of een richting als jij het onderdeel anders ziet.',

  // Symmetrie gebruiken: de statusbalk, waarom er niets is gevonden, en de toelichting.
  'align.symmetry.noPose': 'Symmetrie gebruiken — nog geen stand ingesteld, eerst een van de scan aflezen…',
  'align.symmetry.searching': 'Symmetrie gebruiken — spiegelvlak van de scan zoeken…',
  'align.symmetry.check': 'Symmetrie gebruiken — controleer het voorbeeld van de stand en druk dan op ‘Uitlijning bevestigen’.',
  'align.symmetry.none': 'Geen symmetrievlak gevonden op de scan — het beste spiegelbeeld ligt er {off} naast. De stand blijft zoals hij is.',
  'align.symmetry.noneFar': 'Geen symmetrievlak gevonden op de scan — het beste spiegelbeeld ligt er ver naast. De stand blijft zoals hij is.',
  'align.symmetry.noDirection': 'Het symmetrievlak heeft geen richting om de stand op vast te leggen.',
  'align.symmetry.failed': 'Symmetrie zoeken is mislukt.',
  'align.symmetry.note.element': 'Vastgelegd op {name}: dat is nu het {plane} — {axis} is {tilt}° gedraaid tot op de normaal ervan, het nulpunt is er {shift} naartoe verplaatst. De stappen hieronder zijn deze stand als punten; wijzig een kant of een richting als jij het onderdeel anders ziet.',
  'align.symmetry.note.scan': 'Vastgelegd op het spiegelvlak van de scan (σ {sigma}): dat is nu het {plane} — {axis} is {tilt}° gedraaid tot op de normaal ervan, het nulpunt is er {shift} naartoe verplaatst. De stappen hieronder zijn deze stand als punten; wijzig een kant of een richting als jij het onderdeel anders ziet.',
  'align.symmetry.note.scanLoose': 'Vastgelegd op het spiegelvlak van de scan (σ {sigma}, een losse overeenkomst): dat is nu het {plane} — {axis} is {tilt}° gedraaid tot op de normaal ervan, het nulpunt is er {shift} naartoe verplaatst. De stappen hieronder zijn deze stand als punten; wijzig een kant of een richting als jij het onderdeel anders ziet.',

  // Onderdeel schalen: het venster.
  'scale.part': 'Onderdeel schalen',
  'scale.info.what': 'Geeft de scan zijn ware grootte. Een fotogrammetriescan — bijvoorbeeld uit Meshroom — heeft de juiste vorm maar geen eigen grootte: hij komt uit het programma in de eenheid die het toevallig koos.',
  'scale.info.how': 'Meet zoals gewoonlijk een lengte op de scan — twee vlakken en de afstand ertussen, de diameter van een boring, de middelpunten van twee bollen — kies die hier en typ hoe lang ze in werkelijkheid is, met een schuifmaat gemeten op het echte onderdeel. Meerdere lengtes worden gemiddeld, waarbij langere zwaarder tellen, en elke lengte toont hoe ver ze van de rest afwijkt, zodat een foute opvalt.',
  'scale.info.best': 'De beste lengtes zijn lang en lopen tussen middelpunten — gat tot gat, bol tot bol: een middelpunt blijft op zijn plaats als het gescande oppervlak iets te hoog of te laag ligt, en dat is bij fotogrammetrie vaak zo. Een ingepast element middelt duizenden punten; twee aangeklikte punten zijn snel, maar elk is één plek met ruis.',
  'scale.info.about': 'Het onderdeel wordt geschaald vanuit zijn nulpunt. Elementen, maten en doorsneden schalen mee; de inpassing op een referentieonderdeel wordt opnieuw gemaakt. Schaal voordat je op de scan modelleert.',
  'scale.from': 'Op basis van',
  'scale.mode.reference': 'Gemeten lengtes',
  'scale.mode.factor': 'Een factor',
  'scale.nothing': 'Er is nog geen lengte gemeten. Meet er een — twee vlakken en een afstand, de diameter van een cilinder — of klik twee punten op de scan aan.',
  'scale.ref.length': 'Lengte',
  'scale.ref.lengthNo': 'Lengte {no}',
  'scale.ref.dimensions': 'Maten',
  'scale.ref.diameters': 'Diameters',
  'scale.ref.points': 'Twee punten op de scan',
  'scale.ref.picking': 'Kiezen — {have} / 2 op de scan…',
  'scale.ref.pickAgain': 'Opnieuw kiezen',
  'scale.ref.pick': '2 punten kiezen',
  'scale.ref.true': 'Ware lengte ({unit})',
  'scale.ref.reading': 'Op de scan {measured}',
  'scale.ref.reading.asks': 'Op de scan {measured} — vraagt {factor}',
  'scale.ref.reading.off': 'Op de scan {measured} — vraagt {factor}, {off} naast het gemiddelde',
  'scale.ref.remove': 'Verwijderen',
  'scale.ref.add': '+ Nog een lengte',
  'scale.spread': 'De lengtes verschillen tot {pct} % van elkaar — controleer de lengte die het verst afwijkt: een inpassing die op een afschuining doorloopt, een typefout, of een lengte die over een ander element is genomen.',
  'scale.factor': 'Factor',
  'scale.unit.centimetres': 'centimeter',
  'scale.unit.inches': 'inch',
  'scale.unit.metres': 'meter',
  'scale.guess.title': { $by: 'unit', other: 'Het bestand was in {word}' },
  'scale.result': '{factor} — het onderdeel meet nu {now}, daarna {after}.',

  // Hoe een referentie zonder eigen naam heet.
  'scale.label.points': 'Twee punten',
  'scale.label.diameter': 'Diameter',
  'scale.label.dimension': 'Maat',

  // Waarom er nog geen factor is, of waarom die niet kan worden toegepast.
  'scale.problem.nothingMeasured': '{label}: nog niets op de scan gemeten.',
  'scale.problem.typeTrue': '{label}: typ de ware lengte.',
  'scale.problem.noLength': '{label} heeft geen lengte op de scan om mee te schalen.',
  'scale.problem.noTrue': '{label}: de ware lengte ontbreekt — een positief getal.',
  'scale.problem.positive': 'De factor moet een positief getal zijn.',
  'scale.problem.reach': 'Een factor van {factor} is buiten bereik — hij moet tussen {min} en {max} liggen.',
  'scale.problem.one': 'Een factor van 1 laat de scan zoals hij is.',

  // Waarom de scan nu niet kan worden geschaald.
  'scale.refusal.noScan': 'Open eerst een scan.',
  'scale.refusal.busy': 'Wacht tot de lopende bewerking klaar is.',
  'scale.refusal.open': 'Rond eerst af of annuleer wat in het paneel openstaat.',
  'scale.refusal.openElsewhere': 'Rond eerst af of annuleer wat in de andere werkruimten openstaat.',
  'scale.refusal.holds': 'De sessie bevat {held}, gemaakt op de scan in zijn huidige grootte; dat zou niet meeschalen. Schaal de scan voordat je erop verder bouwt — of verwijder dat werk.',
  'scale.refusal.sheetItems': { one: '{n} item op de 2D-bladen van doorsneden', other: '{n} items op de 2D-bladen van doorsneden' },
  'scale.list.comma': '{a}, {b}',
  'scale.list.and': '{head} en {last}',

  // De toelichting onder de knoppen als de ware grootte lijkt te ontbreken, of na het schalen.
  'scale.noSize.meshroom': 'Dit lijkt uit Meshroom te komen: fotogrammetrie geeft een onderdeel geen ware grootte. Schaal het met een lengte die je op het echte onderdeel hebt gemeten.',
  'scale.noSize.small': 'Deze scan meet {size} — klein voor een onderdeel, dus de eenheid klopt waarschijnlijk niet. Schaal hem met een lengte die je op het echte onderdeel hebt gemeten.',
  'scale.noSize.large': 'Deze scan meet {size} — groot voor een onderdeel, dus de eenheid klopt waarschijnlijk niet. Schaal hem met een lengte die je op het echte onderdeel hebt gemeten.',
  'scale.record': 'Geschaald ×{factor}.',
  'scale.record.from': 'Geschaald ×{factor} op basis van {refs}.',

  'scale.status.scaling': 'Scan schalen…',
  'scale.status.scaled': 'Scan geschaald ×{factor} — elementen, maten en doorsneden zijn meegeschaald. Met ‘Ongedaan maken’ zet je hem terug.',

  // De bediening van een kleurenschaal, onder de kaarten van afwijking en wanddikte.
  'scale.ramp.bands': 'Banden',
  'scale.ramp.continuous': 'Continu',
  'scale.ramp.count': { one: '{n} band', other: '{n} banden' },
  'scale.ramp.histogram': 'Histogram naast de schaal',
} satisfies Translation<typeof en>
