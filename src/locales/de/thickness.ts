// SPDX-License-Identifier: AGPL-3.0-only
import type en from '../en/thickness'
import type { Translation } from '../../i18n'

// Wandstärke: Bedienfeld, Karte und Pins.
export default {
  // ---- Das Modell ----------------------------------------------------------
  'thickness.model': 'Modell',
  'thickness.model.info.title': 'Der Scan',
  'thickness.model.info.part': 'Das Bauteil, wie es gescannt wurde — ein <b>STL</b>, <b>PLY</b> oder <b>OBJ</b> in Millimetern. Mehr braucht es hier nicht: Die Wandstärke ist eine Eigenschaft des Bauteils selbst, es gibt also kein Referenzmodell und keinen Ausrichtschritt.',
  'thickness.model.info.drop': 'Zieh es irgendwo ins Fenster. Nichts wird hochgeladen.',

  // ---- Wonach die Suche sucht ----------------------------------------------
  'thickness.measurement': 'Messung',
  'thickness.method': 'Methode',
  'thickness.method.info.title': 'Wie die Wandstärke gemessen wird',
  'thickness.method.info.ray': '<b>Strahl entlang der Normalen</b> schickt an jedem Punkt einen Strahl gerade ins Material und nimmt die Strecke, bis er auf der anderen Seite wieder austritt. Einfach, und das, was die meisten Werkzeuge unter Wandstärke verstehen.',
  'thickness.method.info.sphere': '<b>Kugel quer durch die Wand</b> setzt eine Kugel auf halbem Weg dieses Strahls und lässt sie wachsen, bis sie anstößt. Sie kann nie länger lesen als der Strahl und liest meist kürzer, weil sie nicht an die Richtung des Strahls gebunden ist: Einen Keil misst sie rechtwinklig quer, und bei einem Block die Breite statt der Diagonalen, in die seine Ecke zeigt.',
  'thickness.method.info.neither': 'Keine von beiden ist falsch — der Strahl beantwortet „Wie weit ist es hier hindurch?“, die Kugel „Wie viel Material ist hier wirklich?“.',
  'thickness.method.ray': 'Strahl entlang der Normalen',
  'thickness.method.sphere': 'Kugel quer durch die Wand',
  'thickness.max': 'Max. Wandstärke',
  'thickness.max.hint.stop': 'Wo die Suche aufhört. Nichts Dickeres wird gemessen.',
  'thickness.max.hint.unmeasured': 'Ein Punkt, hinter dem innerhalb dieses Abstands nichts liegt, bleibt ungemessen, statt gemeldet zu werden — das verhindert, dass ein Strahl, der durch einen offenen Rand entweicht, als Wand von der Länge des Bauteils zurückkommt.',
  'thickness.rays': 'Strahlen',
  'thickness.rays.info.single': 'Ein einzelner Strahl entlang der Normalen liest die Wand rechtwinklig — und damit zu viel, wo immer die Fläche nicht parallel zu der dahinter liegt: an einer Fase, einer konischen Rippe, in der Innenseite einer Ecke.',
  'thickness.rays.info.cone': 'Zusätzliche Strahlen, in einem Kegel um die Normale gefächert, von denen der kürzeste zählt, finden stattdessen den wahren Weg hindurch. Mehr Strahlen kosten Messzeit.',
  'thickness.rays.single': 'Einzelner Strahl — schnell',
  'thickness.rays.six': 'Kegel aus 6 Strahlen — genauer',
  'thickness.rays.twelve': 'Kegel aus 12 Strahlen — am genauesten',
  'thickness.cone.angle': 'Max. Öffnungswinkel',
  'thickness.cone.angle.hint': 'Wie weit abseits der Normalen der Strahlenkegel nach einem kürzeren Weg durch die Wand suchen darf.',
  'thickness.facing': 'Gegenfläche muss zurückzeigen',
  'thickness.facing.info.rib': 'Eine Fläche, die fast mit der Kante zum Strahl steht, ist eine Rippe, an der der Strahl entlangläuft, oder der Rand eines offenen Scans — nicht die andere Seite einer Wand.',
  'thickness.facing.info.on': 'Ist das an, wird ein solcher Treffer übergangen und die Suche geht dahinter weiter — gemeldet wird die Wand, die ein Messschieber finden würde.',
  'thickness.facing.normals': 'Max. Abweichung der Normalen',
  'thickness.facing.normals.hint': 'Wie weit die Fläche, auf der ein Strahl landet, davon abweichen darf, ihm genau entgegenzuzeigen, und noch als andere Seite der Wand zählt. Alles darüber hinaus wird übergangen.',
  'thickness.measure': 'Wandstärke messen',
  'thickness.measure.again': 'Erneut messen',
  'thickness.measuring': 'Misst…',
  'thickness.measure.hint': 'Alles oberhalb bestimmt die Suche — eine Änderung heißt also: neu messen.',

  // ---- Wie das Ergebnis gelesen wird ---------------------------------------
  'thickness.scale': 'Farbskala',
  'thickness.scale.info.colours': 'Rot ist dünn, Blau ist dick. Beide Enden richten sich anfangs nach der Spanne dieses Bauteils, die erste Karte nutzt also den ganzen Farbbereich für die Wände, die tatsächlich gefunden wurden.',
  'thickness.scale.info.caps': 'Alles jenseits eines Endes wird in einer dunklen Kappe gezeichnet, damit eine Wand außerhalb der Skala nicht mit einer verwechselt wird, die genau darauf liegt.',
  'thickness.scale.info.repaint': 'Die Enden zu verschieben malt nur neu — hier wird nichts neu gemessen, und oberhalb ändert sich nichts.',
  'thickness.scale.low': 'Dünnes Ende',
  'thickness.scale.low.hint': 'Wandstärke am unteren Ende der Skala — dem roten. Alles Dünnere wird in einer dunkelroten Kappe gezeichnet.',
  'thickness.scale.high': 'Dickes Ende',
  'thickness.scale.high.hint': 'Wandstärke am oberen Ende der Skala — dem blauen. Alles Dickere wird in einer dunkelblauen Kappe gezeichnet.',
  'thickness.min': 'Mindestwandstärke',
  'thickness.limit': 'Dünner als',
  'thickness.limit.hint.wall': 'Die Wand, die der Wert <b>unter {limit}</b> unterhalb der Skala zählt.',
  'thickness.limit.hint.tally': 'Es ist nur eine Zählung und ändert die Farben nicht. Setz das dünne Ende der Skala auf dieselbe Zahl, wenn die Karte selbst darauf hinweisen soll.',

  // ---- Was die Statuszeile sagt ----------------------------------------------
  'thickness.status.measuring': 'Die Wandstärke wird gemessen…',
  'thickness.status.measured': 'Wandstärke gemessen.',

  // ---- Von App.tsx gesagt: die Ansicht und die Legende ------------------------
  'thickness.app.legend.min': 'Min',
  'thickness.app.legend.max': 'Max',
  'thickness.app.legend.mean': 'Mittel',
  'thickness.app.legend.sigma': 'Sigma',
  'thickness.app.legend.under': 'unter {limit}',
  'thickness.app.legend.thin': 'dünne Pkt.',
  'thickness.app.legend.measured': 'gemessen',
  'thickness.app.start.title': 'Wandstärke',
  'thickness.app.start.blurb': 'Lade einen Scan und miss, wie dick seine Wände sind — überall auf einmal. Kein Referenzmodell, keine Ausrichtung. STL, PLY, OBJ, 3MF, GLB oder STEP, in Millimetern — alles bleibt in diesem Browser.',
  'thickness.app.chip.ready': 'Bauteil geladen — miss seine Wandstärke im Bedienfeld',
} satisfies Translation<typeof en>
