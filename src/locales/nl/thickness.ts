// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/thickness'
import type { Translation } from '../../i18n'

// Wanddikte: paneel, kaart en pins.
export default {
  // ---- Het model -----------------------------------------------------------
  'thickness.model': 'Model',
  'thickness.model.info.title': 'De scan',
  'thickness.model.info.part': 'Het onderdeel zoals gescand — een <b>STL</b>, <b>PLY</b> of <b>OBJ</b> in millimeter. Meer is hier niet nodig: wanddikte is een eigenschap van het onderdeel zelf, dus er is geen referentiemodel en geen uitlijnstap.',
  'thickness.model.info.drop': 'Sleep het bestand ergens in het venster. Er wordt niets geüpload.',

  // ---- Waarnaar wordt gezocht ------------------------------------------------
  'thickness.measurement': 'Meting',
  'thickness.method': 'Methode',
  'thickness.method.info.title': 'Hoe de dikte wordt gemeten',
  'thickness.method.info.ray': '<b>Straal langs de normaal</b> schiet op elk punt een straal recht het materiaal in en neemt de afstand die hij aflegt tot hij er aan de andere kant uitkomt. Eenvoudig, en wat de meeste programma’s onder wanddikte verstaan.',
  'thickness.method.info.sphere': '<b>Bol in de wand</b> plaatst een bol halverwege die straal en laat hem groeien tot hij raakt. De waarde is nooit groter dan die van de straal en meestal kleiner, omdat de bol niet aan de richting van de straal gebonden is: hij meet een wig haaks over, en van een blok de breedte in plaats van de diagonaal waarlangs de hoek wijst.',
  'thickness.method.info.neither': 'Geen van beide is fout — de straal beantwoordt ‘hoe ver is het hier tot de andere kant’, de bol ‘hoeveel materiaal zit hier werkelijk’.',
  'thickness.method.ray': 'Straal langs de normaal',
  'thickness.method.sphere': 'Bol in de wand',
  'thickness.max': 'Max. dikte',
  'thickness.max.hint.stop': 'Waar het zoeken stopt. Niets dikkers dan dit wordt gemeten.',
  'thickness.max.hint.unmeasured': 'Een punt met niets erachter binnen deze afstand blijft ongemeten en wordt niet gemeld. Zo komt een straal die door een open rand ontsnapt niet terug als een wand zo lang als het onderdeel.',
  'thickness.rays': 'Stralen',
  'thickness.rays.info.single': 'Eén straal langs de normaal meet de wand loodrecht op het oppervlak, en dat geeft een te grote waarde waar het oppervlak niet evenwijdig is aan dat erachter — een afschuining, een taps toelopende rib, de binnenkant van een hoek.',
  'thickness.rays.info.cone': 'Extra stralen in een kegel rond de normaal spreiden en de kortste houden, vindt wel de echte weg naar de overkant. Meer stralen kosten meettijd.',
  'thickness.rays.single': 'Eén straal — snel',
  'thickness.rays.six': 'Kegel van 6 stralen — nauwkeuriger',
  'thickness.rays.twelve': 'Kegel van 12 stralen — nauwkeurigst',
  'thickness.cone.angle': 'Max. openingshoek',
  'thickness.cone.angle.hint': 'Hoe ver naast de normaal de kegel van stralen naar een kortere weg door de wand mag zoeken.',
  'thickness.facing': 'Overkant moet terugwijzen',
  'thickness.facing.info.rib': 'Een oppervlak dat bijna evenwijdig aan de straal ligt, is een rib waar de straal langs loopt, of de rand van een open scan — niet de overkant van een wand.',
  'thickness.facing.info.on': 'Staat dit aan, dan wordt zo’n treffer overgeslagen en gaat het zoeken erachter verder, zodat de gemelde wand die is die een schuifmaat zou vinden.',
  'thickness.facing.normals': 'Max. afwijking van normalen',
  'thickness.facing.normals.hint': 'Hoe ver het oppervlak waarop een straal terechtkomt, van recht tegenover de straal mag afwijken en toch als de andere kant van de wand telt. Alles daarboven wordt overgeslagen.',
  'thickness.measure': 'Wanddikte meten',
  'thickness.measure.again': 'Opnieuw meten',
  'thickness.measuring': 'Meten…',
  'thickness.measure.hint': 'Alles hierboven bepaalt hoe er wordt gezocht; na een wijziging moet je dus opnieuw meten.',

  // ---- Hoe het resultaat wordt gelezen ----------------------------------------
  'thickness.scale': 'Kleurenschaal',
  'thickness.scale.info.colours': 'Rood is dun, blauw is dik. Beide uiteinden volgen standaard de spreiding van dit onderdeel, zodat de eerste kaart die je ziet het volledige kleurbereik gebruikt voor de wanden die echt gevonden zijn.',
  'thickness.scale.info.caps': 'Alles voorbij een van de uiteinden krijgt een donkere eindkleur, zodat je een wand buiten de schaal niet kunt verwarren met een wand die er precies op ligt.',
  'thickness.scale.info.repaint': 'De uiteinden verschuiven kleurt alleen opnieuw in — er wordt niets opnieuw gemeten, en hierboven verandert niets.',
  'thickness.scale.low': 'Dunne kant',
  'thickness.scale.low.hint': 'Wanddikte onderaan de schaal — het rode uiteinde. Alles wat dunner is, krijgt een donkerrode eindkleur.',
  'thickness.scale.high': 'Dikke kant',
  'thickness.scale.high.hint': 'Wanddikte bovenaan de schaal — het blauwe uiteinde. Alles wat dikker is, krijgt een donkerblauwe eindkleur.',
  'thickness.min': 'Minimale wand',
  'thickness.limit': 'Dunner dan',
  'thickness.limit.hint.wall': 'De wanddikte waarvoor het cijfer <b>onder {limit}</b> beneden de schaal telt.',
  'thickness.limit.hint.tally': 'Het is alleen een telling en verandert de kleuren niet. Stel de dunne kant van de schaal op hetzelfde getal in als je wilt dat de kaart het zelf laat zien.',

  // ---- Wat de statusregel zegt -------------------------------------------------
  'thickness.status.measuring': 'Wanddikte meten…',
  'thickness.status.measured': 'Wanddikte gemeten.',

  // ---- De weergave en de legenda -----------------------------------------------
  'thickness.app.legend.min': 'min',
  'thickness.app.legend.max': 'max',
  'thickness.app.legend.mean': 'gemiddeld',
  'thickness.app.legend.sigma': 'sigma',
  'thickness.app.legend.under': 'onder {limit}',
  'thickness.app.legend.thin': 'dunne ptn',
  'thickness.app.legend.measured': 'gemeten',
  // Het startscherm, zonder scan.
  'thickness.app.start.title': 'Wanddikte',
  'thickness.app.start.blurb': 'Laad een scan en meet hoe dik de wanden zijn, overal tegelijk. Geen referentiemodel, geen uitlijning. STL, PLY, OBJ, 3MF, GLB of STEP, in millimeter — alles blijft in deze browser.',
  // De hint boven de weergave zodra een scan open is.
  'thickness.app.chip.ready': 'Onderdeel geladen — meet de wanddikte in het paneel',
} satisfies Translation<typeof en>
