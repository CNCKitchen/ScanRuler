// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/toolsA'
import type { Translation } from '../../../../src/i18n'

// De gereedschappen, eerste helft: Booleaans, Snijden, Gemarkeerde verwijderen,
// Verdichten, Normalen omkeren, Gaten vullen, Eilanden verwijderen, Magisch
// verlengen, Spiegelen.
export default {
  // ---- Booleaans -----------------------------------------------------------
  'mesh.boolean.name': 'Booleaans',
  'mesh.boolean.info.title': 'Booleaanse bewerking met een volumelichaam',
  'mesh.boolean.info.what':
    'De mesh en een volumelichaam worden één: het volumelichaam wordt van de mesh <b>afgetrokken</b>, eraan <b>toegevoegd</b>, of beide worden teruggebracht tot wat ze gemeen hebben (<b>doorsnijden</b>). Elk beschikbaar volumelichaam wordt op het onderdeel getekend zolang het gereedschap actief is, en zwak erdoorheen, zodat het over zijn hele lengte te zien is. Bij het openen van het gereedschap is er niets geselecteerd — klik elk volumelichaam aan dat je wilt gebruiken, of vink het aan in de lijst (<b>Alles selecteren</b> neemt ze allemaal), en klik er nogmaals op om het weer weg te laten. De geselecteerde krijgen de kleur van wat ermee gebeurt — rood wat weggaat, groen wat erbij komt, blauw wat blijft. Meerdere tellen als één, als hun vereniging: alle boringen van een flens in één bewerking weggenomen, of het onderdeel bijgesneden tot wat in een van twee blokken valt. Na de bewerking sluit het gereedschap.',
  'mesh.boolean.info.solids':
    'De volumelichamen zijn de cilinders, kegels en bollen die in 3D-meting getoond worden — elk zoals het daar getekend is, met zijn <b>Aangenomen Ø</b> en zo ver als het verlengd werd — en de lichamen die in de werkruimte Reverse engineer gemodelleerd zijn. Een boring waarvan de scanner de bodem niet kon zien en die de scansoftware halverwege heeft dichtgemaakt, snijd je uit zoals ze gemaakt werd: pas een cilinder in op de wand die de scan wel toont, verleng hem naar beneden voorbij de bodem van de boring en naar boven door het oppervlak, en trek hem hier af — geef hem de ontwerp-Ø van de boring als Aangenomen Ø als ze daarop moet uitkomen.',
  'mesh.boolean.info.closed':
    'Een booleaanse bewerking heeft een gesloten mesh nodig: sluit de gaten eerst met <b>Gaten vullen</b>. Het oppervlak dat het volumelichaam meebrengt — de wand en de bodem van een boring — heeft geen scan onder zich en is grijs in de weergave <b>Afwijking</b>. <b>Ctrl+Z</b> zet de mesh terug.',
  'mesh.boolean.op': 'Booleaanse bewerking',
  'mesh.boolean.op.subtract': 'Aftrekken',
  'mesh.boolean.op.subtract.title': 'Het volumelichaam uit de mesh wegnemen — een boring uitgesneden met de cilinder die erin gemodelleerd is',
  'mesh.boolean.op.add': 'Toevoegen',
  'mesh.boolean.op.add.title': 'Het volumelichaam aan de mesh toevoegen — een nok die in de scan ontbreekt, teruggezet',
  'mesh.boolean.op.intersect': 'Doorsnijden',
  'mesh.boolean.op.intersect.title': 'Alleen behouden wat de mesh en het volumelichaam gemeen hebben — het onderdeel bijgesneden tot een blok',
  'mesh.boolean.selectAll': 'Alles selecteren',
  'mesh.boolean.selectAll.title': 'Elk beschikbaar volumelichaam selecteren, om als één te gebruiken',
  'mesh.boolean.selectNone': 'Alles deselecteren',
  'mesh.boolean.selectNone.title': 'De selectie van alle volumelichamen opheffen',
  'mesh.boolean.solids': 'Volumelichamen',
  'mesh.boolean.pick.none': {
    one: 'Het volumelichaam is op het onderdeel getekend — klik erop om het te gebruiken.',
    other: 'De {n} volumelichamen zijn op het onderdeel getekend — klik aan welke je wilt gebruiken.',
  },
  'mesh.boolean.pick.only': 'Het volumelichaam is geselecteerd — een klik op het onderdeel laat het weer weg.',
  'mesh.boolean.pick.some': {
    one: '{n} van {of} geselecteerd — een klik op het onderdeel voegt er een toe of laat er een weg.',
    other: '{n} van {of} geselecteerd, als één — een klik op het onderdeel voegt er een toe of laat er een weg.',
  },
  'mesh.boolean.noSolid':
    'Pas in 3D-meting een cilinder, kegel of bol in, of modelleer een lichaam in de werkruimte Reverse engineer. Voor een boring pas je een cilinder in op de wand en verleng je hem naar beneden voorbij de bodem en naar buiten door het oppervlak.',
  'mesh.boolean.closed.looking': 'Nagaan of de mesh gesloten is…',
  'mesh.boolean.closed.warn': '⚠ De mesh is niet gesloten — {edges}. Een booleaanse bewerking heeft een gesloten mesh nodig: sluit hem eerst met Gaten vullen.',
  'mesh.boolean.closed.yes': 'De mesh is gesloten.',
  'mesh.boolean.working': 'Bezig…',
  'mesh.boolean.run': 'Bewerking uitvoeren',

  // Wat een mesh openhoudt, na ‘De mesh is niet gesloten —’.
  'mesh.boolean.edges.open': { one: '{n} open rand', other: '{n} open randen' },
  'mesh.boolean.edges.shared': { one: '{n} rand die door meer dan twee driehoeken gedeeld wordt', other: '{n} randen die door meer dan twee driehoeken gedeeld worden' },
  'mesh.boolean.edges.both': '{open} en {shared}',

  // Waarom een booleaanse bewerking niet kon.
  'mesh.boolean.error.notClosed': 'De mesh is niet gesloten — {edges}. Een booleaanse bewerking heeft een gesloten mesh nodig: sluit de gaten eerst met Gaten vullen.',
  'mesh.boolean.error.unreadable':
    'De mesh kon niet als gesloten volumelichaam gelezen worden ({why}) — mogelijk snijden driehoeken elkaar. Gaten vullen en Gladmaken kunnen helpen, net als een snede die een beschadigde plek wegneemt.',
  'mesh.boolean.error.unreadable.status': 'De mesh kon niet als gesloten volumelichaam gelezen worden ({why}).',
  'mesh.boolean.error.solidOpen': {
    $by: 'named',
    no: 'Het lichaam leverde geen gesloten mesh op — is het een volumelichaam en geen oppervlak?',
    other: '{who} leverde geen gesloten mesh op — is het een volumelichaam en geen oppervlak?',
  },
  'mesh.boolean.error.failed': 'De booleaanse bewerking is mislukt ({why}).',
  'mesh.boolean.error.noOverlap': 'Het volumelichaam en de mesh overlappen elkaar niet — er zou niets overblijven.',
  'mesh.boolean.error.nothingLeft': 'Er zou niets van de mesh overblijven.',
  'mesh.boolean.error.names': '{first} en {last}',
  'mesh.boolean.error.sealed': {
    0: 'Het volumelichaam ligt volledig in de mesh — het wegnemen zou een afgesloten holte in het onderdeel maken, geen gat openen. Verplaats het uiteinde eerst door het oppervlak naar buiten.',
    one: '{who} ligt volledig in de mesh — wegnemen zou een afgesloten holte in het onderdeel maken, geen gat openen. Verplaats het uiteinde eerst door het oppervlak naar buiten.',
    other: '{who} liggen volledig in de mesh — wegnemen zou afgesloten holtes in het onderdeel maken, geen gaten openen. Verplaats de uiteinden eerst door het oppervlak naar buiten.',
  },
  'mesh.boolean.error.misses': {
    0: 'Het volumelichaam raakt de mesh niet — er is niets om weg te nemen.',
    one: '{who} raakt de mesh niet — er is niets om weg te nemen.',
    other: '{who} raken de mesh niet — er is niets om weg te nemen.',
  },
  'mesh.boolean.error.inside': {
    0: 'Het volumelichaam ligt volledig in de mesh — er is niets om toe te voegen.',
    one: '{who} ligt volledig in de mesh — er is niets om toe te voegen.',
    other: '{who} liggen volledig in de mesh — er is niets om toe te voegen.',
  },

  // ---- Snijden ---------------------------------------------------------------
  'mesh.cut.name': 'Snijden',
  'mesh.cut.info.title': 'De scan snijden',
  'mesh.cut.info.what':
    'De scan wordt met een vlak doorgesneden en één kant wordt weggenomen: de draaitafel of de tafel waarop het onderdeel stond, een vlakke onderkant voor een onderdeel dat geprint wordt, of een helft van een onderdeel om apart te modelleren. Zolang het gereedschap actief is, wordt het onderdeel doorgesneden getoond waar het vlak ligt: de kant die verdwijnt is al weg en de snede is afgesloten zoals ze afgesloten zal worden.',
  'mesh.cut.info.plane':
    'Het snijvlak is een van de <b>coördinaatvlakken</b> van de scan — na een uitlijning op referenties die van de referenties, zodat <b>Z</b> 0 het vlak is waarop het onderdeel gezet is en <b>Z</b> 0.5 een halve eenheid erboven ligt — of het ligt dwars op een <b>element</b> met een richting: de normaal van een vlak, de as van een cilinder of kegel, of een lijn. Het begint door het midden van het onderdeel; typ waar het moet liggen.',
  'mesh.cut.info.cap':
    '<b>Vlak afsluiten</b> vult het snijvlak overal waar het vlak helemaal rond het onderdeel loopt, zodat een gesloten onderdeel gesloten blijft. Waar de scan ter hoogte van het vlak open is, blijft de rand open en meldt het resultaat dat. De snede gebeurt op de bewerkte kopie; <b>Ctrl+Z</b> maakt ze ongedaan.',
  'mesh.cut.across': 'Snijvlak',
  'mesh.cut.offset': 'Verschuiving',
  'mesh.cut.offset.hint.axis': 'Waar het vlak ligt: zijn {axis}-coördinaat. Het begint door het midden van het onderdeel.',
  'mesh.cut.offset.hint.element': 'Hoever het vlak vanaf het midden van het element langs diens richting verschoven is. Het begint door het midden van het onderdeel.',
  'mesh.cut.keep': 'Behouden',
  'mesh.cut.keep.label': 'Te behouden kant',
  'mesh.cut.keep.plus.title': 'De kant behouden waar de richting naartoe wijst — boven het XY-vlak, buiten een ingepast vlak',
  'mesh.cut.keep.minus.title': 'De andere kant behouden',
  'mesh.cut.side': 'Kant {sign}',
  'mesh.cut.side.axis': 'Kant {sign}{axis}',
  'mesh.cut.cap': 'Vlak afsluiten',
  'mesh.cut.cap.info':
    'Het onderdeel met een plat vlak afsluiten waar het snijvlak er helemaal rond loopt — een ring waar het een boring kruist, een schijf waar het massief materiaal kruist. Uitgeschakeld blijft de snede open, zoals bij een scan van een oppervlak.',
  'mesh.cut.cutting': 'Snijden…',
  'mesh.cut.choose': 'Kies eerst een snijvlak.',
  // Wat de getoonde snede zal doen, onder de knop.
  'mesh.cut.outcome.working': 'De snede berekenen…',
  'mesh.cut.outcome.misses': 'Het vlak mist het onderdeel, of neemt het helemaal weg — verplaats het naar waar het onderdeel gesneden moet worden.',
  'mesh.cut.outcome.open': 'Het onderdeel wordt getoond zoals de snede het zou achterlaten, open.',
  'mesh.cut.outcome.closed': 'Het onderdeel wordt getoond zoals de snede het zou achterlaten: vlak afgesloten.',
  'mesh.cut.outcome.closed.bridged': 'Het onderdeel wordt getoond zoals de snede het zou achterlaten: vlak afgesloten, met {holes} in de scan overbrugd bij de snede.',
  'mesh.cut.holes': { one: '{n} gat', other: '{n} gaten' },
  'mesh.cut.outcome.partly': {
    one: 'De scan is open ter hoogte van het vlak, dus blijft {n} deel van de snede open — grijs getekend op het onderdeel.',
    other: 'De scan is open ter hoogte van het vlak, dus blijven {n} delen van de snede open — grijs getekend op het onderdeel.',
  },
  'mesh.cut.outcome.partly.capped': {
    one: 'De scan is open ter hoogte van het vlak, dus blijft {n} deel van de snede open — grijs getekend op het onderdeel; de rest wordt vlak afgesloten.',
    other: 'De scan is open ter hoogte van het vlak, dus blijven {n} delen van de snede open — grijs getekend op het onderdeel; de rest wordt vlak afgesloten.',
  },
  'mesh.cut.outcome.partly.bridged': {
    one: 'De scan is open ter hoogte van het vlak, dus blijft {n} deel van de snede open — grijs getekend op het onderdeel; de rest wordt vlak afgesloten, met {holes} in de scan overbrugd bij de snede.',
    other: 'De scan is open ter hoogte van het vlak, dus blijven {n} delen van de snede open — grijs getekend op het onderdeel; de rest wordt vlak afgesloten, met {holes} in de scan overbrugd bij de snede.',
  },
  // Waarom een snede niet kon.
  'mesh.cut.error.nothingOff': 'Het vlak snijdt niets af — de hele scan ligt aan de kant die blijft.',
  'mesh.cut.error.nothingStays': 'Er ligt niets van de scan aan de kant die blijft — wissel de te behouden kant.',

  // ---- Gemarkeerde verwijderen -------------------------------------------------
  'mesh.delete.name': 'Gemarkeerde verwijderen',
  'mesh.delete.info.title': 'Gemarkeerd oppervlak verwijderen',
  'mesh.delete.info.what':
    'Wat de scanner zag maar niet bij het onderdeel hoort: de klem die het vasthield, de opspanning waarin het zat, een stuk tafel, een vinger. Markeer het op het onderdeel met een <b>venster</b>, een <b>penseel</b> of een <b>lasso</b> — gemarkeerd oppervlak wordt oranje — en verwijder het. Een driehoek verdwijnt als alle drie zijn hoekpunten gemarkeerd zijn: precies de driehoeken die oranje getoond worden.',
  'mesh.delete.info.copy':
    'Het wordt verwijderd uit de bewerkte kopie. Het gat dat overblijft, blijft open — sluit het met <b>Gaten vullen</b> als het onderdeel daar gesloten moet zijn. <b>Ctrl+Z</b> zet het oppervlak terug.',
  'mesh.delete.escape': 'De markering blijft staan tot het gemarkeerde verwijderd of de markering gewist wordt.',
  'mesh.delete.confirm.label': 'Het gemarkeerde oppervlak verwijderen',
  'mesh.delete.confirm': {
    one: 'Het op het onderdeel gemarkeerde oppervlak — <b>{n} punt</b> — uit de bewerkte kopie verwijderen?',
    other: 'Het op het onderdeel gemarkeerde oppervlak — <b>{n} punten</b> — uit de bewerkte kopie verwijderen?',
  },
  'mesh.delete.confirm.undo': 'Ctrl+Z zet het terug.',
  'mesh.delete.keep': 'Behouden',
  'mesh.delete.keep.title': 'De scan laten zoals hij is (Esc)',
  'mesh.delete.confirm.title': 'Het gemarkeerde oppervlak uit de scan verwijderen (Enter)',
  'mesh.delete.deleting': 'Verwijderen…',
  'mesh.delete.run': 'Gemarkeerd oppervlak verwijderen…',
  'mesh.delete.hint': 'Kies Venster, Penseel of Lasso en markeer wat weg moet.',

  // ---- Verdichten ------------------------------------------------------------
  'mesh.densify.name': 'Verdichten',
  'mesh.densify.info.title': 'Verdichten',
  'mesh.densify.info.why':
    'Een STL uit CAD bestaat uit zo weinig driehoeken als nodig zijn om de vorm vast te leggen: een plat vlak is een waaier van lange, smalle driehoeken vanaf de randen, zonder één punt erbinnen. Een inpassing, een segmentatie of een doorsnede die op dat vlak punten zoekt, vindt er geen — de ruis die de controles erop meten, is de knik tussen de facetten.',
  'mesh.densify.info.how':
    '<b>Verdichten</b> deelt elke rand die langer is dan de lengte hieronder in het midden, telkens opnieuw, tot er geen meer is. Elk nieuw punt ligt op het facet waaruit het gesneden is, dus blijft het oppervlak precies waar het was, en blijft de mesh even gesloten als hij was. Een scan heeft dit niet nodig: zijn punten liggen al dicht opeen.',
  'mesh.densify.info.radii':
    'Lees stralen daarna af op de randpunten, die op de cirkel liggen die CAD tekende: het midden van een facet ligt daar met de pijlhoogte binnen. <b>Ctrl+Z</b> maakt de stap ongedaan.',
  'mesh.densify.edge': 'Langste rand',
  'mesh.densify.edge.hint': 'Er blijft geen rand over die langer is dan dit. De beginwaarde is een honderdste van de grootte van het onderdeel; halveren geeft ongeveer vier keer zoveel driehoeken.',
  'mesh.densify.run.title': 'De driehoeken opdelen tot de ingestelde langste rand',
  'mesh.densify.running': 'Verdichten…',
  'mesh.densify.progress': 'Verdichten — ronde {pass}, {n} driehoeken…',
  'mesh.densify.error.edge': 'Geef een maximale randlengte boven nul op.',
  'mesh.densify.error.tooMany': 'Zo fijn opgedeeld zou de mesh meer dan {millions} miljoen driehoeken tellen — geef een grotere maximale randlengte op.',

  // ---- Normalen omkeren --------------------------------------------------------
  'mesh.flip.name': 'Normalen omkeren',
  'mesh.flip.info.title': 'Normalen omkeren',
  'mesh.flip.info.why':
    'Welke kant van een oppervlak de buitenkant is, wordt bepaald door de volgorde van de hoekpunten van elke driehoek. Een binnenstebuiten geëxporteerd onderdeel wijst overal naar binnen, en in een scan die uit stukken is samengevoegd kunnen er enkele naar binnen wijzen — en de wanddiktekaart, de uitlijning, <b>Krimpen/uitzetten</b>, <b>Uithollen</b> en <b>Booleaans</b> gaan allemaal af op de kant waarnaar het oppervlak wijst.',
  'mesh.flip.info.opened':
    'Een gesloten onderdeel dat zijn volume binnenstebuiten omsluit, wordt bij het openen met de juiste kant naar buiten gekeerd; een open mesh — de meeste scans, en elke plaat — of een mesh met stukken die beide kanten op wijzen, blijft zoals het bestand hem beschrijft. <b>Achterkanten</b>, in het menu boven de knop Scan in de weergavebalk, kleurt de binnenkant van elke driehoek, zodat oppervlak dat de verkeerde kant op wijst zichtbaar wordt.',
  'mesh.flip.info.how':
    '<b>Alles omkeren</b> keert elke driehoek om. <b>Gemarkeerde omkeren</b> keert het oppervlak om dat je met een <b>venster</b>, een <b>penseel</b> of een <b>lasso</b> markeert — een driehoek als alle drie zijn hoekpunten gemarkeerd zijn, precies de driehoeken die in amber getoond worden. Er verschuift niets. De bewerkte kopie wordt omgekeerd; <b>Ctrl+Z</b> keert haar weer terug.',
  'mesh.flip.escape': 'De markering blijft staan tot het gemarkeerde omgekeerd of de markering gewist wordt.',
  'mesh.flip.flipping': 'Omkeren…',
  'mesh.flip.marked': 'Gemarkeerde omkeren',
  'mesh.flip.marked.title': 'Het gemarkeerde oppervlak omkeren — de driehoeken waarvan alle drie de hoekpunten gemarkeerd zijn',
  'mesh.flip.all': 'Alles omkeren',
  'mesh.flip.all.title': 'Elke driehoek van het onderdeel omkeren',
  'mesh.flip.hint': 'Markeer het oppervlak dat de verkeerde kant op wijst — kies Venster, Penseel of Lasso — of keer het hele onderdeel om.',
  'mesh.flip.backfaces': 'Schakel <b>Achterkanten</b> in boven de knop Scan om te zien welke kant het oppervlak op wijst.',

  // ---- Gaten vullen ------------------------------------------------------------
  'mesh.holes.name': 'Gaten vullen',
  'mesh.holes.info.title': 'Gaten vullen',
  'mesh.holes.info.what':
    'Een scanner laat gaten achter waar hij niets kon zien: de bodem van een blinde boring, de binnenkant van een scherpe hoek, een glimmende plek, de pen waarop het onderdeel stond. Elke rand met een kleinere doorsnee dan de grootte hieronder is een gat, op het onderdeel in oranje gemarkeerd met een ring eromheen; grotere randen — de open buitenrand van de scan zelf, een gat dat te groot is om te overbruggen — worden zwak getekend en blijven open.',
  'mesh.holes.info.how':
    'Elk gat wordt gesloten met het vulvlak dat het minst buigt, met punten die even dicht liggen als in de scan eromheen, en gladgemaakt: <b>Gebogen</b> trekt de kromming van het oppervlak door over het gat, zodat een vulvlak op een bol met de bol mee bolt; <b>Vlak</b> legt het strakste vulvlak over de rand, vlak waar de rand vlak is. De eigen punten van de scan blijven waar ze zijn.',
  'mesh.holes.info.guess':
    'Een vulvlak is een gok naar wat de scanner niet zag — de afwijkings- en wanddiktekaarten lezen het als elk ander oppervlak. <b>Ctrl+Z</b> opent de gaten weer.',
  'mesh.holes.size': 'Gaten tot',
  'mesh.holes.size.hint': 'Een rand waarvan de grootste overspanning kleiner is dan dit, is een te vullen gat. De beginwaarde is een twintigste van de grootte van het onderdeel.',
  'mesh.holes.patch': 'Vulvlak',
  'mesh.holes.patch.label': 'Vorm van het vulvlak',
  'mesh.holes.patch.curved': 'Gebogen',
  'mesh.holes.patch.curved.title': 'De kromming van het oppervlak doortrekken over het gat',
  'mesh.holes.patch.flat': 'Vlak',
  'mesh.holes.patch.flat.title': 'Het strakste vulvlak over de rand — vlak waar de rand vlak is',
  'mesh.holes.looking': 'Gaten zoeken…',
  'mesh.holes.rims': 'Open randen in de scan',
  'mesh.holes.count': 'Gaten, onder {size}',
  'mesh.holes.gap': 'Op het onderdeel in oranje gemarkeerd, elk met een ring — klik op een ring om alleen dat gat te vullen. Het grootste meet {largest}.',
  'mesh.holes.gap.open':
    'Op het onderdeel in oranje gemarkeerd, elk met een ring — klik op een ring om alleen dat gat te vullen. Het grootste meet {largest}, de kleinste rand die open blijft {smallest}.',
  'mesh.holes.closed': 'De scan is gesloten — hij heeft nergens een open rand.',
  'mesh.holes.none': 'Geen rand is kleiner dan dat — de kleinste meet {smallest}.',
  'mesh.holes.filling': 'Vullen…',
  'mesh.holes.fill': 'Vullen',
  'mesh.holes.fill.n': { one: '{n} gat vullen', other: '{n} gaten vullen' },
  'mesh.holes.progress': 'Gaten vullen — {done} van {of}…',
  'mesh.holes.error.size': 'De grootte moet meer dan nul zijn.',
  'mesh.holes.error.none': 'Geen gat in de scan is kleiner dan dat.',
  'mesh.holes.error.unfillable': 'Geen van de gaten kon gesloten worden — elke rand kruist zichzelf te vaak om er een vulvlak over te leggen.',

  // ---- Eilanden verwijderen ------------------------------------------------------
  'mesh.islands.name': 'Eilanden verwijderen',
  'mesh.islands.info.title': 'Eilanden verwijderen',
  'mesh.islands.info.what':
    'Scans bevatten eilanden: losse stukken van de draaitafel, een stofje, spray die naast het onderdeel zweeft — elk een stuk oppervlak dat nergens aan vastzit. Ze verstoren elke meting van het hele onderdeel: de richtingen van de automatische uitlijning, een beste inpassing die zich naar hen toe trekt, een gereduceerde mesh die ze meesleept.',
  'mesh.islands.info.size':
    'Elk stuk met een kleinere doorsnee dan de grootte hieronder is een eiland en wordt op het onderdeel gemarkeerd: oranje getint met een ring eromheen, die zwak door het onderdeel heen te zien is als het eiland erachter of erin ligt. Er wordt niets verwijderd tot je gekeken en bevestigd hebt. Een grootte in plaats van ‘behoud het grootste’, omdat een scan vaak uit meerdere echte stukken bestaat — de twee bollen van een kogelstaaf en de staaf ertussen blijven allemaal.',
  'mesh.islands.info.copy':
    'Ze worden verwijderd uit de bewerkte kopie; de andere werkruimtes meten wat overblijft zodra de kopie in gebruik genomen is. <b>Ctrl+Z</b> zet de eilanden terug.',
  'mesh.islands.size': 'Kleiner dan',
  'mesh.islands.size.hint': 'Een stuk waarvan het omsluitende kader kleiner is dan dit, is een eiland. De beginwaarde is een honderdste van de grootte van het onderdeel.',
  'mesh.islands.looking': 'Eilanden zoeken…',
  'mesh.islands.pieces': 'Stukken in de scan',
  'mesh.islands.count': 'Eilanden, onder {size}',
  'mesh.islands.gap': 'Op het onderdeel in oranje gemarkeerd, elk met een ring. Het grootste meet {largest}, het kleinste stuk dat blijft {smallest}.',
  'mesh.islands.none': 'Geen stuk van de scan is kleiner dan dat.',
  'mesh.islands.none.smallest': 'Geen stuk van de scan is kleiner dan dat — het kleinste meet {smallest}.',
  'mesh.islands.all': '⚠ Elk stuk van de scan is kleiner dan dat — er zou niets overblijven.',
  'mesh.islands.confirm.label': 'De eilanden verwijderen',
  'mesh.islands.confirm': {
    one: 'Het op het onderdeel gemarkeerde <b>{n} eiland</b> — {triangles} driehoeken — uit de bewerkte kopie verwijderen?',
    other: 'De <b>{n} eilanden</b> die op het onderdeel gemarkeerd zijn — {triangles} driehoeken — uit de bewerkte kopie verwijderen?',
  },
  'mesh.islands.confirm.undo': 'Ctrl+Z zet ze terug.',
  'mesh.islands.keep': 'Behouden',
  'mesh.islands.keep.title': 'De scan laten zoals hij is (Esc)',
  'mesh.islands.delete': { one: '{n} eiland verwijderen', other: '{n} eilanden verwijderen' },
  'mesh.islands.delete.title': 'De gemarkeerde eilanden uit de scan verwijderen (Enter)',
  'mesh.islands.removing': 'Verwijderen…',
  'mesh.islands.remove': 'Verwijderen',
  'mesh.islands.remove.n': { one: '{n} eiland verwijderen…', other: '{n} eilanden verwijderen…' },

  // ---- Magisch verlengen ---------------------------------------------------------
  'mesh.extend.name': 'Magisch verlengen',
  'mesh.extend.info.what':
    'Een onderdeel dat uit een herhalende eenheid bestaat, krijgt er eenheden bij of verliest er: een rij van negen pennenhouders wordt er een van elf of acht, een dekselrek met tien ribben krijgt er twaalf — zonder terug te gaan naar CAD. De uiteinden blijven zoals ze zijn.',
  'mesh.extend.info.how':
    'Het gereedschap vindt de herhaling zelf: de richting, de steek en het deel van het onderdeel dat zich herhaalt. De eenheden worden op het onderdeel getint en de snede wordt omlijnd. Kies onder <b>Eenheden</b> hoeveel eenheden je invoegt — een negatief aantal neemt ze weg — en het onderdeel wordt getoond zoals het zal zijn, de nieuwe eenheden sterker getint. De + en − naast de pijlen op de snede doen hetzelfde. Sleep een pijl op de snede, of klik op het onderdeel, om de snede te verplaatsen; ze klikt vast waar het onderdeel een steek verder hetzelfde is, en <b>Resetten</b> zet haar terug waar de zoekactie haar plaatste. Zodra de eenheden ingevoegd zijn, sluit het gereedschap.',
  'mesh.extend.info.where':
    'Het zoekt langs X, Y en Z — na een uitlijning op referenties die van de referenties — en langs de eigen assen van het onderdeel als die schuin liggen, naar een eenheid die zich in een rechte lijn herhaalt en in elke kopie dezelfde is. Het onderdeel moet gesloten zijn. De bewerking gebeurt op de bewerkte kopie; <b>Ctrl+Z</b> maakt ze ongedaan.',
  'mesh.extend.searching': 'Het onderdeel doorzoeken…',
  'mesh.extend.retry': 'Opnieuw proberen',
  'mesh.extend.none': 'Geen herhalende eenheid gevonden langs {axes}. Magisch verlengen zoekt een eenheid die zich in een rechte lijn herhaalt en in elke kopie dezelfde is.',
  'mesh.extend.or': '{first} of {last}',
  'mesh.extend.found': 'Herhaalt zich langs <b>{axis}</b> om de <b>{pitch}</b> — ongeveer {units} eenheden',
  'mesh.extend.also': 'Herhaalt zich ook langs {axis} ({pitch})',
  'mesh.extend.units': 'Eenheden',
  'mesh.extend.less.title': 'Eén eenheid minder (−)',
  'mesh.extend.more.title': 'Eén eenheid meer (+)',
  'mesh.extend.cut': 'Snede op {axis}',
  'mesh.extend.cut.reset.title': 'De snede terugzetten waar de zoekactie haar plaatste',
  'mesh.extend.reach': 'Onderdeel langs {axis}',
  'mesh.extend.extending': 'Verlengen…',
  'mesh.extend.removing': 'Wegnemen…',
  'mesh.extend.remove': 'Wegnemen',
  'mesh.extend.run': 'Verlengen',
  'mesh.extend.hint':
    'De eenheden zijn op het onderdeel getint. Sleep de pijlen op de snede om haar te verplaatsen, en gebruik + en − ernaast — of hier — om eenheden toe te voegen of weg te nemen.',
  // Een eigen richting van het onderdeel, los van de coördinaatassen.
  'mesh.extend.axis.off': 'as op {angle}° van {axis}',
  'mesh.extend.axis.n': 'as {no}',
  // Terwijl de zoekactie loopt.
  'mesh.extend.progress.reading': 'Het onderdeel aflezen langs {axis}…',
  'mesh.extend.progress.pitch': 'De steek controleren langs {axis}…',
  'mesh.extend.progress.cut': 'De plaats van de snede kiezen langs {axis}…',
  'mesh.extend.progress.cut.done': 'De plaats van de snede kiezen…',
  // Waarom er niets te zoeken valt, of de bewerking niet kan.
  'mesh.extend.error.notClosed': 'Magisch verlengen heeft een gesloten onderdeel nodig. Sluit het eerst met Gaten vullen of Omhullen.',
  'mesh.extend.error.count': 'Kies hoeveel eenheden je wilt invoegen of wegnemen.',
  'mesh.extend.error.cutOff': 'De snede ligt naast het onderdeel, of de eenheden reiken voorbij het einde ervan.',
  'mesh.extend.error.rejoin': 'Het onderdeel kon niet opnieuw samengevoegd worden ({why}).',

  // ---- Spiegelen -----------------------------------------------------------------
  'mesh.mirror.name': 'Spiegelen',
  'mesh.mirror.info.title': 'De scan spiegelen',
  'mesh.mirror.info.whole':
    'De scan gespiegeld over een vlak. <b>Hele onderdeel</b> spiegelt alles: de linkse uitvoering van een rechtse beugel, een onderdeel dat van zijn spiegelbeeld gescand is. Het spiegelbeeld wordt doorzichtig over het onderdeel getekend zolang het gereedschap actief is.',
  'mesh.mirror.info.symmetric':
    '<b>Symmetrisch</b> behoudt één kant van het onderdeel en spiegelt die op de andere, die erdoor vervangen wordt: een symmetrisch onderdeel dat maar aan één kant goed gescand is, of aan één kant beschadigd is. De twee helften sluiten aan langs het vlak, dus blijft een gesloten onderdeel gesloten. Een zijde die in het vlak ligt, zoals het sluitvlak van een onderdeel dat daar al gesneden is, wordt weggelaten. De kant die vervangen wordt, is op het scherm weggesneden en het spiegelbeeld is in de plaats ervan getekend.',
  'mesh.mirror.info.plane':
    'Het vlak wordt gekozen zoals bij <b>Snijden</b>: een van de <b>coördinaatvlakken</b> van de scan, of dwars op een <b>element</b> met een richting. Het begint door het midden van het onderdeel; typ waar het moet liggen. Het spiegelen gebeurt op de bewerkte kopie; <b>Ctrl+Z</b> maakt het ongedaan.',
  'mesh.mirror.what': 'Spiegelen',
  'mesh.mirror.what.label': 'Wat er gespiegeld wordt',
  'mesh.mirror.mode.whole': 'Hele onderdeel',
  'mesh.mirror.mode.whole.title': 'Het hele onderdeel over het vlak spiegelen — een links onderdeel gemaakt van een rechts',
  'mesh.mirror.mode.symmetric': 'Symmetrisch',
  'mesh.mirror.mode.symmetric.title': 'Eén kant van het onderdeel behouden en op de andere spiegelen, die erdoor vervangen wordt',
  'mesh.mirror.across': 'Spiegelvlak',
  'mesh.mirror.keep.plus.title': 'De kant behouden waar de richting naartoe wijst, en die op de andere spiegelen',
  'mesh.mirror.keep.minus.title': 'De andere kant behouden, en die op deze spiegelen',
  'mesh.mirror.mirroring': 'Spiegelen…',
  'mesh.mirror.run': 'Spiegelen',
  'mesh.mirror.run.symmetric': 'Symmetrisch maken',
  'mesh.mirror.choose': 'Kies eerst een spiegelvlak.',
  'mesh.mirror.hint.symmetric': 'De kant die vervangen wordt, is weggesneden en de nieuwe vorm is in de plaats ervan getekend.',
  'mesh.mirror.hint.whole': 'Het spiegelbeeld is doorzichtig over het onderdeel getekend.',
  'mesh.mirror.error.nothingKept': 'Er ligt niets van het onderdeel aan de te behouden kant — behoud de andere kant.',
} satisfies Translation<typeof en>
