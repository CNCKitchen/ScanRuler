// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/panel'
import type { Translation } from '../../i18n'

export default {
  'count.points': { one: '{n} punt', other: '{n} punten' },
  'count.triangles': { one: '{n} driehoek', other: '{n} driehoeken' },

  'model.none.scan': 'Geen scan geladen',
  'model.none.reference': 'Geen referentie geladen',
  'model.none.image': 'Geen afbeelding geladen',
  'model.dropHint': 'Zet het bestand ergens in het venster neer.',
  'model.formats.scan': 'STL, PLY, OBJ, 3MF, GLB of STEP · mm', // units-ok: de eenheid waarin een scanbestand wordt gelezen, niet die van de weergave

  'panel.model': 'Model',
  'panel.model.info.title': 'De scan',
  'panel.model.info.formats': 'Het onderdeel zoals het gemeten is — een <b>STL</b>-, <b>PLY</b>- of <b>OBJ</b>-bestand uit je scanner. Zet het ergens in het venster neer of gebruik de knop.',
  'panel.model.info.local': 'Als eenheid wordt millimeter aangenomen. Er wordt niets geüpload: het bestand wordt in deze browser gelezen en de hele meting gebeurt hier.',

  'panel.create': 'Element maken',
  'panel.create.info.title': 'Elementen',
  'panel.create.info.what': 'Elke meting begint hier met een element — een vlak, een cilinder, een bol, een cirkel, een punt of een lijn. Maten worden daarna tussen elementen gemeten, nooit tussen losse driehoeken.',
  'panel.create.info.how': 'Een element wordt <b>ingepast</b> op de scan: je klikt het aan en het programma zoekt het oppervlak. Een los punt kun je rechtstreeks op de mesh <b>kiezen</b>. Of je <b>construeert</b> een element uit elementen die je al hebt — een as door twee cirkels, een punt midden tussen twee andere, een vlak op een afstand van een ander vlak.',
  'panel.create.info.created': 'Welke van die manieren een soort biedt, staat bij <i>Gemaakt</i> zodra je de soort kiest.',
  'panel.create.info.inHand': 'De soort blijft na <b>Maken</b> actief, klaar voor het volgende element, zoals bij een schetsgereedschap — met <b>Annuleren</b> of <b>Esc</b> stop je ermee. Staan er al gekozen punten in het venster, dan maakt <b>Esc</b> eerst het venster leeg.',
  'panel.create.info.section': '<b>Doorsnede</b> is geen element maar een snede: de scan doorgesneden met een vlak dwars op de richting van een element, om te meten op het blad van de werkruimte 2D-meting.',
  'panel.create.needsScan': { $by: 'kind', torus: 'Een torus wordt ingepast op een scan — open er eerst een', other: 'Een {noun} wordt ingepast op een scan — open er eerst een' },
  'panel.section': 'Doorsnede',
  'panel.section.title': 'Snijd de scan met een vlak door, om de snede te meten in de werkruimte 2D-meting',

  // Een verworpen ontwerp met een gemarkeerd oppervlak, bewaard om terug te halen.
  'panel.discarded.edit': 'Verworpen bewerking van {name}',
  'panel.discarded.new': { $by: 'kind', other: 'Verworpen {noun}' },
  'panel.discarded.hint': 'Het gemarkeerde oppervlak blijft bewaard tot je het volgende element begint — haal het terug om verder te gaan waar je was, met markering en al.',

  'panel.elements': 'Elementen',
  'panel.elements.hideAll': 'Alle elementen in de 3D-weergave verbergen',
  'panel.elements.showAll': 'Alle elementen tonen',
  'panel.elements.fitting': 'wordt ingepast',
  'panel.elements.linked': '{name}: {what} — gekoppeld, volgt zijn bronnen. Open het element om het los te koppelen.',

  'panel.sections': 'Doorsneden',
  'panel.sections.hideAll': 'Alle doorsneden in de 3D-weergave verbergen',
  'panel.sections.showAll': 'Alle doorsneden tonen',
  'panel.sections.edges': { one: '{n} rand', other: '{n} randen' },
  'panel.sections.measured': { one: '{n} element', other: '{n} elementen' },
  'panel.sections.projecting': 'wordt geprojecteerd',
  'panel.sections.cutting': 'wordt gesneden',
  'panel.sections.hint': 'Meet een doorsnede in de werkruimte <b>2D-meting</b>. Wat je op het blad inpast, wordt hier op de snede getekend en komt met de doorsnede in het STEP-bestand.',

  'panel.step': 'STEP als',
  'panel.step.solids': 'Lichamen en vlakken',
  'panel.step.surfaces': 'Constructievlakken',
  'panel.step.info.title': 'Wat het STEP-bestand bevat',
  'panel.step.info.solids': '<b>Lichamen en vlakken:</b> elk element als geometrie waarop CAD kan voortbouwen — een vlak als begrensd plat vlak met echte randen, een cilinder en een bol als gesloten volumelichamen, elk een eigen lichaam met naam in de boom. Schets erop, verschuif ze, snijd ermee.',
  'panel.step.info.surfaces': '<b>Constructievlakken:</b> dezelfde geometrie als bijgesneden analytische oppervlakken en krommen in één set, zonder topologie — de vorm waarin meetsoftware gemeten referenties doorgeeft. Onmiskenbaar referentiegeometrie en geen onderdeel, en de veiligere keuze als een importprogramma over lichamen struikelt.',
  'panel.step.info.points': 'Punten en lijnen blijven in beide gevallen punten en lijnen. Een element wordt weggeschreven zo ver als het verlengd is, en een bol, cilinder of cirkel die bij het maken een aangenomen Ø kreeg, wordt met die Ø weggeschreven — al het andere zoals gemeten.',
  'panel.step.info.sections': 'Wat in 2D-meting op het blad van een doorsnede is gemeten — punten, lijnen, cirkels en bogen — gaat ook mee, als krommen in het snijvlak, in een groep met de naam van de doorsnede. Leg een doorsnede door een boring, pas op het blad de cirkel in, en CAD krijgt een cirkel in de ruimte om op te schetsen.',

  'panel.cloud': 'Puntenwolk als',
  'panel.cloud.ply': 'PLY (binair, met normalen)',
  'panel.cloud.xyz': 'XYZ-tekst (x y z nx ny nz)',
  'panel.cloud.info.title': 'Wat de puntenwolk bevat',
  'panel.cloud.info.what': 'Elk hoekpunt van de scan met zijn normaal, op de plaats waar het onderdeel nu staat — elke uitlijning of verplaatsing die je hebt toegepast, gaat mee — voor reverse-engineeringsoftware die met punten werkt in plaats van met driehoeken. In millimeter, zoals alles hier.',
  'panel.cloud.info.ply': '<b>PLY:</b> binair en compact, leesbaar voor Geomagic, CloudCompare, MeshLab, ReCap en de meeste andere. Alleen punten, geen driehoeken — een programma dat een wolk wil, krijgt een wolk.',
  'panel.cloud.info.xyz': '<b>XYZ-tekst:</b> één punt per regel, x y z nx ny nz — het formaat dat altijd werkt, hetzelfde bestand dat ASC-lezers aannemen. Autodesk ReCap maakt van beide een RCP voor AutoCAD en Inventor.',

  'panel.copySummary': 'Samenvatting kopiëren',
  'panel.exportStep': 'STEP exporteren',
  'panel.exportStep.title': 'De gemaakte elementen — en wat op de doorsneden is gemeten, en de geëxtrudeerde schaduwen — als analytische geometrie naar een STEP-bestand exporteren',
  'panel.exportMesh.title': 'De scan als STL of 3MF opslaan zoals hij nu staat — elke uitlijning of verplaatsing die je hebt toegepast, gaat mee',
  'panel.exportCloud': 'Puntenwolk exporteren',
  'panel.exportCloud.title': 'De scan als puntenwolk opslaan zoals hij nu staat — elk hoekpunt met zijn normaal, inclusief elke uitlijning of verplaatsing die je hebt toegepast',

  // Een rij van een lijst: een element, een doorsnede, een maat.
  'row.edit.title': '{name} bewerken — wijzigen waarop het gemeten of waaruit het opgebouwd is',
  'row.hide': 'Verbergen in de 3D-weergave',
  'row.show': 'Tonen in de 3D-weergave',
  'row.hide.title': '{name} verbergen in de 3D-weergave',
  'row.show.title': '{name} tonen',
  'row.delete.title': '{name} verwijderen',

  // De oorsprong boven aan de elementenlijst.
  'origin.name': 'Oorsprong',
  'origin.title': 'Waar nul ligt: de coördinaatvlakken en assen van waaruit het onderdeel wordt gemeten en gemodelleerd',
  'origin.fold': 'Oorsprong inklappen',
  'origin.unfold': 'Oorsprong uitklappen: het XY-, XZ- en YZ-vlak en de assen',
  'origin.hide': 'Coördinaatvlakken en assen verbergen',
  'origin.show': 'Coördinaatvlakken in de oorsprong tonen',
  'origin.plane.title': 'Het {name} door de oorsprong',
  'origin.plane.offered': 'Het {name} door de oorsprong — te kiezen overal waar een constructie of een doorsnede een vlak vraagt',
  'origin.plane.hide': '{name} verbergen',
  'origin.plane.show': '{name} in de oorsprong tonen',
  // De rij van een vlak terwijl er om een vlak wordt gevraagd: wat een klik doet.
  'origin.pick.takeOut': 'Het {plane} uit ‘{slot}’ halen',
  'origin.pick.takeAs': 'Het {plane} nemen als ‘{slot}’',
  'origin.pick.letGo': 'Het {plane} loslaten',
  'origin.pick.cutAlong': 'Snijden langs het {plane}',
  'origin.axes': 'Assen',
  'origin.axes.title': 'De X-, Y- en Z-pijl vanuit het nulpunt',
  'origin.axes.hide': 'Aspijlen verbergen',
  'origin.axes.show': 'Aspijlen in de oorsprong tonen',

  'exportMesh.label': 'Mesh exporteren',
  'exportMesh.stl': 'STL in millimeter',
  'exportMesh.stl-in': 'STL in inch',
  'exportMesh.3mf': '3MF',
  'exportMesh.stl.title': 'Binaire STL in millimeter — elk programma leest het; het bestand vermeldt zijn eenheid niet',
  'exportMesh.stl-in.title': 'Binaire STL in inch, elk hoekpunt gedeeld door 25.4 — voor een programma dat een STL als inch leest; het bestand vermeldt zijn eenheid niet',
  'exportMesh.3mf.title': '3MF — vermeldt dat het in millimeter is en bewaart de kleuren van het onderdeel; slicers en de meeste mesh-editors lezen het',

  // De krommingskam, op het onderdeel en op het 2D-blad.
  'comb.name': 'Krommingskam',
  'comb.info.what': 'Toont langs elke rand hoe sterk die buigt: een tand loodrecht op de rand, zo lang als de rand daar gekromd is, en een lijn door de toppen, met het gebied ertussen licht gevuld.',
  'comb.info.onSheet': 'De kam loopt langs de randen op het blad — de snede van een doorsnede, de herkende randen van een afbeelding, de omtrek van een schaduw — en langs elke boog, cirkel en spline die daar is ingepast, elk in zijn eigen kleur.',
  'comb.info.onPart': 'De kam loopt langs elke doorsnede op het onderdeel en langs de krommen die op het blad ervan zijn ingepast, in de kleur van de doorsnede; de werkruimte 2D-meting toont dezelfde kam met een meetwaarde onder de cursor.',
  'comb.info.teeth': 'Een recht stuk heeft geen tanden. Een boog heeft tanden die allemaal even lang zijn — bij een afronding die echt rond is, loopt er een vlakke lijn door de toppen — en een overgang die geen boog is, heeft tanden die groeien en krimpen. Waar een recht stuk in een ronding overgaat, beginnen de tanden; ze staan aan de kant die van het middelpunt van de bocht af ligt, dus waar ze naar de andere kant wisselen, buigt de rand de andere kant op.',
  'comb.info.smoothing': 'Een gescande of herkende rand vertoont ruis van punt tot punt en wordt daarom afgevlakt over de lengte bij <b>Afvlakking</b>: breder is rustiger, smaller volgt kleinere rondingen. Afvlakken maakt van een scherpe verandering — een recht stuk dat in een rakende boog overgaat — een helling van ongeveer die lengte, met de echte verandering in het midden; een helling die veel langer is, is de overgang zelf. De radius van een ronding wordt bij elke afvlakking juist gelezen, zolang de ronding langer is dan de afvlakking. Ingepaste krommen en de omtrek van een schaduw zijn exact en worden niet afgevlakt.',
  'comb.info.length': '<b>Lengte</b> schaalt de tanden. Tanden die te lang zijn om te tekenen — bij een scherpe hoek — worden afgekapt en lichter getekend.',
  'comb.smoothing': 'Afvlakking',
  'comb.smoothing.hint': 'Over welke lengte van een gescande of herkende rand elke meetwaarde wordt afgevlakt. Ingepaste krommen zijn exact en worden niet afgevlakt.',
  'comb.length': 'Lengte',
  'comb.length.title': 'De tanden {scale}× zo lang als ze standaard worden getekend',
} satisfies Translation<typeof en>
