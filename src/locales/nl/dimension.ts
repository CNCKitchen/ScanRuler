// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/dimension'
import type { Translation } from '../../i18n'

// Maten en GD&T-toleranties: de twee groepen in het paneel 3D-meting, de
// types en hun velden, de meetwaarden en hoe die zich tot een grens verhouden.
export default {
  // ---- De groep Maten ---------------------------------------------------------
  'dim.section': 'Maten maken',
  'dim.list': 'Maten',
  'dim.info.what': 'Wat je uiteindelijk van het onderdeel afleest: afstanden, diameters en hoeken, gemeten tussen de elementen die je hebt gemaakt.',
  'dim.info.fill': 'Vul een veld via de keuzelijst, of klik het element rechtstreeks in de 3D-weergave aan — het type maat past zich aan je keuze aan, dus een klik op twee cirkels wordt een hartafstand zonder dat je die kiest.',
  'dim.info.spheres': 'Tussen twee bollen kun je in plaats van hart op hart ook de spleet tussen de oppervlakken of de buitenmaat meten — de lengte van een ballbar is hart op hart.',
  'dim.info.add': '<b>Maat toevoegen</b> laat het venster open voor de volgende van hetzelfde type, met lege velden; <b>Annuleren</b> of <b>Esc</b> sluit het.',
  'dim.info.oneBox': 'Er is maar één venster tegelijk open: is er nog een soort element gekozen, leg die dan eerst weg met <b>Annuleren</b> of <b>Esc</b>.',
  'dim.new': 'Nieuwe maat',
  'dim.head.edit': '{name} bewerken',
  'dim.noun': 'maat',
  'dim.field.type': 'Type',
  'dim.group.distance': 'Afstand',
  'dim.group.angle': 'Hoek',
  'dim.group.size': 'Grootte',
  'dim.group.form': 'Vorm',
  'dim.group.orientation': 'Oriëntatie',
  'dim.group.location': 'Plaats',
  'dim.anchor': 'Meten',
  'dim.anchor.center': 'Hart op hart',
  'dim.anchor.gap': 'Spleet (− stralen)',
  'dim.anchor.span': 'Buitenmaat (+ stralen)',
  'dim.add': 'Maat toevoegen',
  'dim.hideAll': 'Alle maten in de 3D-weergave verbergen',
  'dim.showAll': 'Alle maten tonen',

  // De rij van een voltooide maat of tolerantie.
  'dim.row.copy': 'Meetwaarde kopiëren',
  'dim.row.edit.title': '{name} bewerken — wijzig het type of waartussen wordt gemeten',
  'dim.noValue': 'geen waarde',
  'dim.unit.deg': 'DEG',

  // ---- De types maten -----------------------------------------------------------
  'dim.type.dist-point-point': 'Punt – Punt',
  'dim.type.dist-point-point.hint': 'Rechtlijnige afstand tussen twee punten of bolmiddelpunten.',
  'dim.type.dist-point-axis': 'Punt – As',
  'dim.type.dist-point-axis.hint': 'Loodrechte afstand van een punt tot een cilinderas of lijn.',
  'dim.type.dist-point-plane': 'Punt – Vlak',
  'dim.type.dist-point-plane.hint': 'Loodrechte afstand van een punt tot een ingepast vlak, met teken langs de normaal van het vlak — zo meet een meetmachine een breedte, zonder de verschuiving in het vlak die twee gekozen punten meebrengen.',
  'dim.type.dist-axis-axis': 'As – As',
  'dim.type.dist-axis-axis.hint': 'Afstand tussen twee bijna evenwijdige assen, of bij kruisende assen de kortste afstand ertussen.',
  'dim.type.dist-axis-plane': 'As – Vlak',
  'dim.type.dist-axis-plane.hint': 'Afstand van het midden van een as tot een bijna evenwijdig vlak, met teken langs de normaal.',
  'dim.type.dist-plane-plane': 'Vlak – Vlak',
  'dim.type.dist-plane-plane.hint': 'Afstand tussen twee bijna evenwijdige vlakken, gemeten vanaf het midden van het eerste.',
  'dim.type.angle-axis-axis': 'As – As',
  'dim.type.angle-axis-axis.hint': 'Hoek tussen twee assen (0–90°).',
  'dim.type.angle-axis-plane': 'As – Vlak',
  'dim.type.angle-axis-plane.hint': 'Hoek tussen een as en een vlak oppervlak (0–90°).',
  'dim.type.angle-plane-plane': 'Vlak – Vlak',
  'dim.type.angle-plane-plane.hint': 'Hoek tussen twee vlakke oppervlakken, via hun naar buiten gerichte normalen (0–180°).',
  'dim.type.size-diameter': 'Diameter',
  'dim.type.size-diameter.hint': 'De ingepaste diameter van een bol, een cilinder of een cirkel — zodat ook een grootte een nominale waarde en een tolerantie kan krijgen.',

  // Hoe een nieuwe maat heet, met haar nummer: “Afstand 3”.
  'dim.stem.distance': 'Afstand',
  'dim.stem.angle': 'Hoek',
  'dim.stem.diameter': 'Diameter',

  // De velden van een type.
  'dim.slot.from': 'Van',
  'dim.slot.to': 'Tot',
  'dim.slot.axis': 'As',
  'dim.slot.axisA': 'As A',
  'dim.slot.axisB': 'As B',
  'dim.slot.planeA': 'Vlak A',
  'dim.slot.planeB': 'Vlak B',
  'dim.slot.feature': 'Element',
  'dim.slot.datum': 'Referentie',
  'dim.slot.datumAxis': 'Referentieas',

  // ---- Een meetwaarde -------------------------------------------------------------
  'dim.label.centerDistance': 'Hartafstand',
  'dim.label.surfaceGap': 'Spleet',
  'dim.label.outerSpan': 'Buitenmaat',
  'dim.label.toAxis': 'Afstand tot as',
  'dim.label.toPlane': 'Afstand tot vlak',
  'dim.label.axisDistance': 'Asafstand',
  'dim.label.axisToPlane': 'As tot vlak',
  'dim.label.planeDistance': 'Vlakafstand',
  'dim.label.axisAngle': 'Hoek tussen assen',
  'dim.label.axisPlaneAngle': 'Hoek as – vlak',
  'dim.label.planeAngle': 'Hoek tussen vlakken',
  'dim.label.dimension': 'Maat',

  // Waarom er geen waarde is.
  'dim.invalid.notPoint': 'Een van de gekozen elementen is geen punt.',
  'dim.invalid.coincide': 'De twee middelpunten vallen samen.',
  'dim.invalid.missing': 'Er ontbreekt een gekozen element.',
  'dim.invalid.unavailable': 'Een gekozen element is niet beschikbaar.',
  'dim.invalid.skewOutside': 'De assen staan {angle} uit elkaar en het punt waar ze elkaar het dichtst naderen, ligt buiten de gemeten delen.',
  'dim.invalid.axisNotParallel': 'De as wijkt {angle} af van evenwijdig aan het vlak — er is niet één afstand. Gebruik in plaats daarvan een hoekmaat.',
  'dim.invalid.planesNotParallel': 'De vlakken staan {angle} uit elkaar — een afstand tussen niet-evenwijdige vlakken heeft geen betekenis. Gebruik in plaats daarvan een hoekmaat.',
  'dim.invalid.noDiameter': 'Het gekozen element heeft geen diameter.',
  'dim.invalid.unknownType': 'Onbekend type maat ‘{type}’.',

  // Er is een waarde, met een kanttekening.
  'dim.warn.overlap': 'De ingepaste bollen overlappen — de spleet is negatief.',
  'dim.warn.footBeyond': 'Het voetpunt van de loodlijn ligt buiten het gemeten deel van de as.',
  'dim.warn.outsidePatch': 'De projectie valt buiten het gemeten stuk van het vlak.',
  'dim.warn.axesOffParallel': 'De assen wijken {angle} af van evenwijdig — de waarde hangt af van waar langs de assen wordt gemeten.',
  'dim.warn.beyondSecond': 'Gemeten buiten het ingepaste deel van de tweede as.',
  'dim.warn.closestApproach': 'De assen staan {angle} uit elkaar — dit is de kortste afstand ertussen.',
  'dim.warn.axisOffParallel': 'De as wijkt {angle} af van evenwijdig — gemeten in het midden van haar ingepaste deel.',
  'dim.warn.planesOffParallel': 'De vlakken wijken {angle} af van evenwijdig — de waarde hangt af van het vlak waarvandaan wordt gemeten.',
  'dim.warn.noOverlap': 'De gemeten stukken overlappen niet — de afstand is genomen in het midden van het eerste vlak.',

  // De ondersteunende cijfers onder de waarde.
  'dim.detail.signed': 'Met teken langs de normaal van het vlak: + is buiten het oppervlak.',
  'dim.detail.signed.surface': 'Met teken langs de normaal van het vlak: + is buiten het oppervlak. Tot het gemeten oppervlak zelf: {range}.',
  'dim.detail.toSurface': 'Tot het gemeten oppervlak zelf: {range}',
  'dim.detail.axesApart': 'Assen {angle} uit elkaar',
  'dim.detail.planesOffParallel': 'Vlakken {angle} af van evenwijdig',
  'dim.detail.planesOffParallel.surface': 'Vlakken {angle} af van evenwijdig · oppervlak tot oppervlak {range}',
  'dim.detail.supplement': 'Supplement {angle}',
  'dim.detail.diameterRange': 'Gemiddelde volgens Gauss · min {min} · max {max} {unit} uit de radiale uitersten van de gebruikte punten',
  'dim.range.signed': '{lo} tot {hi} {unit}',

  // Twee zinnen na elkaar, en twee cijfers op één regel.
  'dim.join.sentences': '{a} {b}',
  'dim.join.dot': '{a} · {b}',

  // ---- Grenzen ----------------------------------------------------------------------
  'limit.label': 'Grens',
  'limit.info.what': 'De tolerantiewaarde uit het tolerantiekader op de tekening: zo breed mag de zone zijn en niet breder. Laat het veld leeg om de waarde af te lezen zonder ze te beoordelen.',
  'limit.info.judged': 'Met een grens tonen de rij en de pin hoe ver de meetwaarde erbinnen of erboven ligt, en worden ze rood als die erboven ligt. In de gekopieerde samenvatting staat PASS of FAIL.',
  'limit.none': 'geen',
  'limit.nominal': 'Nominaal',
  'limit.nominal.info.title': 'Nominale waarde en tolerantie',
  'limit.nominal.info.what': 'Wat de waarde volgens de tekening moet zijn, en hoe ver ze er aan elke kant van mag afwijken. Laat de nominale waarde leeg om de waarde af te lezen zonder ze te beoordelen; laat − leeg voor een symmetrische tolerantie.',
  'limit.nominal.info.judged': 'Met een nominale waarde tonen de rij en de pin de afwijking ervan, en worden ze rood als die buiten de tolerantie ligt. In de gekopieerde samenvatting staat PASS of FAIL.',
  'limit.tolerance': 'Tolerantie',

  // Hoe een meetwaarde zich tot haar grens verhoudt.
  'limit.allowance.max': 'grens {max}',
  'limit.allowance.band': 'nominaal {nominal} +{plus} / −{minus}',
  'limit.alarm.over': '{over} boven de grens',
  'limit.alarm.overUpper': '{over} boven de bovengrens',
  'limit.alarm.underLower': '{under} onder de ondergrens',

  // ---- De groep GD&T -------------------------------------------------------------------
  'tol.section': 'GD&T',
  'tol.list': 'Toleranties',
  'tol.info.title': 'Geometrische toleranties',
  'tol.info.what': 'Wat de tolerantiekaders op een tekening vragen: hoe vlak, rond, cilindrisch of bolvormig een element op zichzelf is, hoe evenwijdig, haaks of onder welke hoek het ten opzichte van een referentie ligt, en hoe goed het de as van de referentie deelt.',
  'tol.info.reads': 'Elke tolerantie meet de elementen die je hebt ingepast — een zijde via haar gemeten oppervlak, een boring of een pen via de as, een kogel via het middelpunt — en is de breedte van de smalste zone die het element nog bevat, het getal om met het kader te vergelijken. Referenties zijn ook elementen: kies het element dat op de tekening staat.',
  'tol.info.limit': 'Typ een grens en de meetwaarde wordt eraan getoetst, hier, op de pin en in de gekopieerde samenvatting.',
  'tol.new': 'Nieuwe tolerantie',
  'tol.noun': 'tolerantie',
  'tol.basic': 'Theoretische hoek',
  'tol.basic.info': 'De hoek waaronder het element op de tekening staat, in een kadertje: de zone wordt precies onder deze hoek met de referentie gelegd, en de waarde is de spreiding van het element dwars op die zone.',
  'tol.basic.placeholder': 'invullen',
  'tol.add': 'Tolerantie toevoegen',
  'tol.hideAll': 'Alle toleranties in de 3D-weergave verbergen',
  'tol.showAll': 'Alle toleranties tonen',

  // De types toleranties.
  'tol.type.form-flatness': 'Vlakheid',
  'tol.type.form-flatness.hint': 'Hoe ver het gemeten oppervlak van een perfect vlak afwijkt: de afstand tussen de twee dichtst bij elkaar liggende evenwijdige vlakken die alle punten ervan bevatten.',
  'tol.type.form-cylindricity': 'Cilindriciteit',
  'tol.type.form-cylindricity.hint': 'Hoe ver de gemeten wand van een perfecte cilinder afwijkt: het verschil in straal tussen de twee dichtst bij elkaar liggende coaxiale cilinders die alle punten ervan bevatten.',
  'tol.type.form-circularity': 'Rondheid',
  'tol.type.form-circularity.hint': 'Hoe ver de gekozen punten van een perfecte cirkel afwijken, radiaal, van piek tot piek.',
  'tol.type.form-sphericity': 'Bolvormigheid',
  'tol.type.form-sphericity.hint': 'Hoe ver het gemeten oppervlak van een perfecte bol afwijkt: het verschil in straal tussen de twee dichtst bij elkaar liggende concentrische bollen die alle punten ervan bevatten.',
  'tol.type.orient-parallelism': 'Evenwijdigheid',
  'tol.type.orient-parallelism.hint': 'De breedte van de smalste zone evenwijdig aan de referentie die het element bevat — een zijde via haar gemeten oppervlak, een cilinder via zijn as.',
  'tol.type.orient-perpendicularity': 'Haaksheid',
  'tol.type.orient-perpendicularity.hint': 'De breedte van de smalste zone haaks op de referentie die het element bevat — een zijde via haar gemeten oppervlak, een cilinder via zijn as.',
  'tol.type.orient-angularity': 'Hoekzuiverheid',
  'tol.type.orient-angularity.hint': 'De breedte van de smalste zone onder de theoretische hoek met de referentie die het element bevat — een zijde via haar gemeten oppervlak, een cilinder via zijn as.',
  'tol.type.loc-coaxiality': 'Coaxialiteit',
  'tol.type.loc-coaxiality.hint': 'De diameter van de smalste zone rond de referentieas die de as van het element bevat — of, bij een bol of een cirkel, het middelpunt: tweemaal de grootste afwijking.',
  'tol.label.concentricity': 'Concentriciteit',
  'tol.label.tolerance': 'Tolerantie',

  // Waarom een tolerantie geen waarde heeft.
  'tol.invalid.kind.form-flatness': 'Vlakheid is een eigenschap van een vlak.',
  'tol.invalid.kind.form-cylindricity': 'Cilindriciteit is een eigenschap van een cilinder.',
  'tol.invalid.kind.form-circularity': 'Rondheid is een eigenschap van een cirkel.',
  'tol.invalid.kind.form-sphericity': 'Bolvormigheid is een eigenschap van een bol.',
  'tol.invalid.noFormError': 'Het element heeft geen vormfout: het is geconstrueerd, niet op de scan gemeten.',
  'tol.invalid.noAxisOrCentre': 'Het element heeft geen as en geen middelpunt.',
  'tol.invalid.basic': 'Typ de theoretische hoek waaronder het element is getekend.',
  'tol.invalid.unknownType': 'Onbekend type tolerantie ‘{type}’.',

  // Kanttekeningen bij een tolerantie.
  'tol.warn.weakArc.feature': 'Het element steunt op slechts {deg}° boog, dus de ligging van de as is onzeker.',
  'tol.warn.weakArc.datum': 'De referentie steunt op slechts {deg}° boog, dus de ligging van haar as is onzeker.',
  'tol.warn.patchCorners': 'Afgelezen van de hoeken van het getekende vlakstuk — het element heeft geen gemeten oppervlak.',
  'tol.warn.beyondDatum': 'Het element reikt verder dan het gemeten deel van de referentieas.',

  // De ondersteunende cijfers onder de waarde van een tolerantie.
  'tol.detail.minZone': { one: 'Minimale zone · {n} punt · {peak} van piek tot piek rond de beste inpassing', other: 'Minimale zone · {n} punten · {peak} van piek tot piek rond de beste inpassing' },
  'tol.detail.peak': { one: 'Van piek tot piek rond de beste inpassing · {n} punt', other: 'Van piek tot piek rond de beste inpassing · {n} punten' },
  'tol.detail.offParallel': '{angle} af van evenwijdig',
  'tol.detail.offSquare': '{angle} af van haaks',
  'tol.detail.offBasic': '{angle} af van de theoretische {basic}°',
  'tol.detail.centreOff': 'Middelpunt {offset} naast de referentieas',
  'tol.detail.axisEndsOff': 'Uiteinden van de as {a} en {b} naast de referentieas',
} satisfies Translation<typeof en>
