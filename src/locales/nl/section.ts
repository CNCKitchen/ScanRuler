// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/section'
import type { Translation } from '../../i18n'

// Doorsneden: de scan met een vlak doorgesneden, of zijn schaduw erop.
export default {
  // Waarlangs een doorsnede is genomen.
  'section.ref.axis': 'de {axis}-as',
  'section.ref.radial': '{axis}, radiaal onder {angle}°',

  // Waar een doorsnede ligt, in een paar woorden.
  'section.where.cut': 'langs {ref}, {offset}',
  'section.where.cut.tilted': 'langs {ref}, {offset}, {tilt}° gekanteld',
  'section.where.cut.orphan': '{offset} vanaf een verwijderd element',
  'section.where.cut.orphan.tilted': '{offset} vanaf een verwijderd element, {tilt}° gekanteld',
  'section.where.shadow': 'schaduw op {ref}',
  'section.where.shadow.tilted': 'schaduw op {ref}, {tilt}° gekanteld',
  'section.where.shadow.orphan': 'schaduw op een verwijderd element',
  'section.where.shadow.orphan.tilted': 'schaduw op een verwijderd element, {tilt}° gekanteld',

  // De meetwaarden van een schaduw.
  'section.shadow.loops': { one: '{n} gesloten omtrek', other: '{n} gesloten omtrekken' },
  'section.shadow.area': '{n} {unit}',
  'section.shadow.band': '{min} tot {max} {unit} buiten het onderdeel',

  // Het venster waarin een doorsnede wordt gemaakt of bewerkt.
  'section.new': 'Nieuwe doorsnede',
  'section.edit': '{name} bewerken',
  'section.name': 'Doorsnede {no}',
  'section.info.title': 'Doorsneden',
  'section.info.what': 'Een doorsnede is de scan, met een vlak doorgesneden. Ze wordt een <b>bron in de werkruimte 2D-meting</b> en staat daar naast de flatbedscan in de lijst: de randen van de snede liggen op ware grootte op het blad, klaar om op vast te klikken, in te passen en te meten, precies zoals de randen van een gescande afbeelding.',
  'section.info.plane': 'Het vlak ligt <b>dwars op de richting van een element</b> — de normaal van een vlak, de as van een cilinder, kegel of lijn, de normaal van een cirkel — of dwars op een van de <b>coördinaatassen</b> van de scan: zolang er niets is gekozen, worden het XY-, YZ- en XZ-vlak door het midden van het onderdeel aangeboden, en met een klik neem je er een. Het vlak wordt met de verschuiving langs zijn richting verplaatst. Nul snijdt door het midden van het element zelf — bij een zijde is dat de zijde zelf, dus verschuif het vlak het onderdeel in om door de wanden te snijden — en bij een coördinaatvlak is de verschuiving de coördinaat van het vlak op die as.',
  'section.info.gizmo': 'Met de gizmo op het vlak <b>verschuif</b> je het met de pijl en <b>kantel</b> je het met de twee ringen, elk om een van de eigen assen van het blad door het punt waar de gizmo staat. Bij een gekanteld vlak wordt bewaard hoeveel het is gekanteld ten opzichte van wat als basis diende; <b>Rechtzetten</b> draait het terug. Een <b>klik op de scan</b> verschuift het vlak, met behoud van richting en kanteling, zodat het door het aangeklikte punt gaat.',
  'section.info.fixed': 'Het vlak ligt vast zodra de doorsnede is gemaakt. Als je het element waarlangs is gesneden opnieuw inpast of verwijdert, blijft de doorsnede waar ze is; een uitlijning op referenties verplaatst haar samen met het onderdeel.',
  'section.info.shadow': 'Een <b>schaduw</b> is de hele scan, langs de normaal van het vlak erop geprojecteerd — de omtrek die het onderdeel werpt, zijn grootste omvang met elke inkeping gevuld, terwijl een snede alleen toont waar één vlak doorheen gaat. Hieruit teken je een bak met rechte wanden, een uitsparing in schuim of een holte voor het onderdeel: op het 2D-blad, en daarna als DXF. De omtrek wordt als lijnen en bogen gelezen, zoals je een schets tekent, tot op de <b>tolerantie</b>, en ligt altijd buiten het onderdeel: minstens de <b>speling</b> en hoogstens de speling plus tweemaal de tolerantie buiten het exacte silhouet. Een positieve speling geeft ruimte, een negatieve een perspassing. Waar twee lijnen samenkomen met een hoekverandering kleiner dan <b>Afronden onder</b> (standaard 30°), wordt de hoek afgerond met een boog die aan beide raakt, zodat een hoekig benaderde kromme vloeiend wordt; een scherpere hoek blijft scherp, en 0 behoudt ze allemaal.',

  'section.kind': 'Soort',
  'section.kind.cut': 'Snede',
  'section.kind.shadow': 'Schaduw',
  'section.kind.cut.title': 'De scan waar het vlak erdoorheen gaat',
  'section.kind.shadow.title': 'De hele scan, langs de normaal van het vlak erop geprojecteerd — zijn omtrek',

  'section.ref.cutAlong': 'Snijden langs',
  'section.ref.projectOnto': 'Projecteren op',
  'section.ref.select': 'Kiezen…',
  'section.ref.deleted': '(verwijderd element)',
  'section.ref.throughAxis': 'Door een as',
  'section.ref.planes': 'Coördinaatvlakken',
  'section.ref.elements': 'Elementen',

  'section.angle': 'Hoek (°)',
  'section.offset': 'Verschuiving ({unit})',
  'section.offset.title': 'Waar het vlak langs zijn normaal ligt, en dus waar het het onderdeel snijdt',
  'section.play': 'Speling ({unit})',
  'section.play.title': 'Hoe ver de omtrek buiten het onderdeel ligt: positief geeft ruimte, negatief een perspassing',
  'section.tolerance': 'Tolerantie ({unit})',
  'section.tolerance.title': 'Hoe nauw de lijnen en bogen de omtrek volgen; die wordt getraceerd op cellen van de helft hiervan',
  'section.round': 'Afronden onder (°)',
  'section.round.title': 'Hoeken waar de omtrek minder dan dit van richting verandert, worden afgerond; scherpere blijven scherp. 0 houdt elke hoek scherp.',
  'section.extrude': 'Extruderen tot de dikte van het onderdeel',
  'section.extrude.title': 'Een blok door het onderdeel langs de normaal van het vlak, hier getekend en als volumelichaam naar het STEP-bestand geschreven',
  'section.tilt': 'Kanteling',
  'section.tilt.off': '{tilt}° t.o.v. {ref}',
  'section.square': 'Rechtzetten',
  'section.square.title': 'Het vlak weer haaks zetten ten opzichte van wat als basis diende',

  // De lopende aanwijzing onder de velden.
  'section.hint.chooseShadow': 'Kies het vlak waarop wordt geprojecteerd — klik in de 3D-weergave op een element of op een van de vlakken XY, YZ, XZ, of kies het hierboven. De scan wordt langs de normaal van het vlak bekeken.',
  'section.hint.chooseCut': 'Kies waar de snede dwars op komt — klik in de 3D-weergave op een element of op een van de vlakken XY, YZ, XZ, of kies het hierboven. Het vlak ligt dwars op de richting van een element: de normaal van een vlak, de as van een cilinder, kegel of lijn, de normaal van een cirkel.',
  'section.hint.orphan': 'Het element waarlangs is gesneden, bestaat niet meer; het vlak blijft waar het was. Verschuif of kantel het met de gizmo, of kies een ander element om het te verplaatsen.',
  'section.hint.shadow': 'De omtrek van de scan, gezien langs de normaal van het vlak — zijn grootste omvang, met elke inkeping gevuld — getekend in het midden van het onderdeel. Kantel het vlak met de ringen om vanuit een andere richting te kijken.',
  'section.hint.cut': 'Verschuif het vlak langs zijn richting — sleep de pijl, typ de verschuiving of klik op de scan waar de snede moet komen — en kantel het door een van de ringen te slepen. Maak daarna de doorsnede.',

  // Wat de snede opleverde.
  'section.status.empty': 'Geen element gekozen',
  'section.status.projecting': 'Projecteren…',
  'section.status.cutting': 'Snijden…',
  'section.status.failed': 'Mislukt',
  'section.status.chains': { one: '{n} randlijn', other: '{n} randlijnen' },
  'section.status.noShadow': 'De scan werpt geen schaduw op dit vlak',
  'section.status.missed': 'Het vlak raakt de scan niet',
  'section.shadow.widened': 'Een onderdeel van deze grootte wordt getraceerd op cellen van {cell}, niet {wanted}: smallere details kunnen dichtlopen.',
  'section.extrude.height': 'Een blok van {height} hoog, door het onderdeel van het laagste tot het hoogste punt — geëxporteerd als volumelichaam wanneer ‘STEP als’ op ‘Lichamen en vlakken’ staat.',
  'section.create': 'Doorsnede maken',

  // De doorsnedeknoppen in de weergavebalk.
  'sectionView.across': 'Dwars op',
  'sectionView.across.title': 'Waar het vlak dwars op ligt: een coördinaatvlak door het midden van het onderdeel, of een element met een richting — de normaal van een vlak, de as van een cilinder, kegel of lijn, de normaal van een cirkel. De helft aan jouw kant wordt weggenomen.',
  'sectionView.offset': 'Verschuiving',
  'sectionView.offset.title': 'Waar het vlak langs zijn richting ligt — sleep de pijl op het onderdeel of typ het hier',
  'sectionView.square.title': 'De ringen hebben het vlak gekanteld ten opzichte van wat als basis diende — zet het weer recht',
  'sectionView.flip': 'Omkeren',
  'sectionView.flip.title': 'In plaats daarvan de andere helft wegnemen',
} satisfies Translation<typeof en>
