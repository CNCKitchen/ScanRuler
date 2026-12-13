// SPDX-License-Identifier: AGPL-3.0-only
// The box a flat element is created or edited in — the 2D twin of
// DraftEditor, in the same shape so an operator who knows one knows the
// other: name when editing, the creation method, the hint, a DRO preview of
// the pending fit, then create / save, undo, cancel. Renders nothing
// without a draft.

import { useT } from '../i18n/react'
import { collectsEdgePoints, flatMethod, flatMethodsForKind, flatSlotLabel, flatSlotRole } from '../core/flat/construct'
import { datumFrame, fitInFrame } from '../core/flat/datum'
import { FLAT_KIND_LABELS, flatPicksNeeded } from '../core/flat/elements'
import { FLAT_ROLE_PROVIDERS } from '../core/flat/refs'
import { FLAT_DETAIL_JOIN, flatDetailWords, flatPrimaryWords } from '../core/flat/summary'
import { flatBlockedRefs, flatDraftColorOf, useFlat } from '../state/flatStore'
import { DroValue } from './DroValue'
import { NameField, RefSelect } from './RefSelect'
import { tintStyle } from './tint'
import { useUnits } from '../app/useUnits'

export function FlatDraftEditor() {
  const elements = useFlat((s) => s.elements)
  const draft = useFlat((s) => s.draft)
  const draftColor = useFlat(flatDraftColorOf)
  const pxPerMm = useFlat((s) => s.pxPerMm)
  const units = useUnits()
  const datum = useFlat((s) => s.datum)
  const mirror = useFlat((s) => s.mirror)
  const setDraftMethod = useFlat((s) => s.setDraftMethod)
  const snapToEdge = useFlat((s) => s.snapToEdge)
  const setSnapToEdge = useFlat((s) => s.setSnapToEdge)
  const setDraftName = useFlat((s) => s.setDraftName)
  const nextCount = useFlat((s) => (s.draft ? (s.nameCounts[s.draft.kind] ?? 0) + 1 : 1))
  const setDraftRef = useFlat((s) => s.setDraftRef)
  const undoDraftPick = useFlat((s) => s.undoDraftPick)
  const setDraftClosed = useFlat((s) => s.setDraftClosed)
  const freeDraftTangents = useFlat((s) => s.freeDraftTangents)
  const cancelDraft = useFlat((s) => s.cancelDraft)
  const commitDraft = useFlat((s) => s.commitDraft)
  const t = useT()

  if (draft === null) return null

  const method = flatMethod(draft.method)
  const kindMethods = flatMethodsForKind(draft.kind)
  const edited = draft.editId !== undefined ? elements.find((e) => e.id === draft.editId) : undefined
  const blocked = flatBlockedRefs(draft.editId, elements)
  const unit = pxPerMm ? 'mm' : 'px' // units-ok: the sheet's document unit, an id
  const frame = datum ? datumFrame(datum, pxPerMm, mirror) : null
  const minPicks = flatPicksNeeded(draft.method, draft.closed)
  const picks = draft.picks.length
  // Whether the sentences end on "or create it" or on "or save it".
  const verb = edited ? 'save' : 'create'
  const toGo = minPicks - picks
  const isSpline = draft.kind === 'spline'
  const tangentsSet = draft.tangents.filter((t) => t !== null).length
  // An open spline with points enough to close: a click on its first pin does.
  const closesOnFirstPin = isSpline && !draft.closed && picks >= flatPicksNeeded(draft.method, true)

  // What to do next, in one line — the method's own hint until the first
  // pick lands, then where the fit stands.
  // A click that collected nothing on a fit-to-edge draft leaves its
  // reason on the draft; with a fit already standing, the hint is where it
  // shows, since the readout keeps the fit.
  const pickHint =
    method.mode === 'construct'
      ? t.words(method.hint)
      : method.mode === 'seed' && draft.fit && draft.error
        ? t.words(draft.error)
        : picks === 0
          ? t.words(method.hint)
          : method.mode === 'seed'
            ? draft.fit
              ? t(`flat.draft.hint.seed.more.${verb}`)
              : t('flat.draft.hint.seed.short', { n: picks })
            : method.mode === 'edge'
              ? draft.fit
                ? t(`flat.draft.hint.edge.more.${verb}`)
                : t('flat.draft.hint.edge.short', { n: picks })
              : draft.kind === 'point'
                ? t(`flat.draft.hint.point.${verb}`)
                : draft.kind === 'spline'
                  ? picks < minPicks
                    ? t('flat.draft.hint.spline.toGo', { n: toGo })
                    : t(`flat.draft.hint.spline.${closesOnFirstPin ? 'close' : 'more'}.${verb}`)
                  : picks < minPicks
                    ? t(`flat.draft.hint.toGo.${draft.kind}`, { n: toGo })
                    : t(`flat.draft.hint.refine.${verb}`)

  // The slots a construction shows: its own, and for a repeating one, one
  // empty slot more once those are filled — where the next centre goes.
  const slotCount = method.repeat
    ? Math.max(method.slots?.length ?? 0, draft.refs.length + (draft.refs.every((r) => r !== null) ? 1 : 0))
    : (method.slots?.length ?? 0)
  const slotRows = Array.from({ length: slotCount }, (_, i) => i)

  const status = draft.fit ? 'ready' : draft.error ? 'failed' : 'empty'
  const primary = draft.fit ? t.words(flatPrimaryWords(fitInFrame(draft.fit, frame), unit, units)) : ''
  const detail = draft.fit ? flatDetailWords(draft.fit, unit, units).map(t.words).join(FLAT_DETAIL_JOIN) : ''

  return (
    <div className="draftbox" style={{ borderLeftColor: draftColor }}>
      <div className="sec-head">
        <span className="dot" style={{ background: draftColor }} />
        {edited ? t('draft.title.edit', { name: edited.name }) : t('flat.draft.new', { kind: draft.kind })}
      </div>

      <NameField value={draft.name ?? ''} testId="flat-draft-name" fallback={draft.editId === undefined ? `${t.words(FLAT_KIND_LABELS[draft.kind])} ${nextCount}` : undefined} onChange={setDraftName} />

      {kindMethods.length > 1 && (
        <label className="field">
          <span>{t('draft.created')}</span>
          <select
            data-test="flat-draft-method"
            value={draft.method}
            onChange={(e) => setDraftMethod(e.target.value)}
          >
            {kindMethods.map((m) => (
              <option key={m.id} value={m.id}>
                {t.words(m.label)}
              </option>
            ))}
          </select>
        </label>
      )}

      {method.mode === 'pick' && (
        <label className="checkrow">
          <input
            type="checkbox"
            data-test="flat-draft-snap"
            checked={snapToEdge}
            onChange={(e) => setSnapToEdge(e.target.checked)}
          />
          <span>{t('flat.snap')}</span>
        </label>
      )}

      {isSpline && (
        <label className="checkrow">
          <input
            type="checkbox"
            data-test="flat-draft-closed"
            checked={draft.closed}
            onChange={(e) => setDraftClosed(e.target.checked)}
          />
          <span>{t('flat.draft.closed')}</span>
        </label>
      )}

      <p className="hint" data-test="flat-draft-hint">
        {pickHint}
      </p>

      {slotRows.map((i) => {
        const role = flatSlotRole(method, i)!
        return (
          <RefSelect
            key={i}
            label={flatSlotLabel(method, i)}
            options={elements.filter(
              (el) =>
                el.fit &&
                !blocked.has(el.id) &&
                FLAT_ROLE_PROVIDERS[role].includes(el.kind) &&
                !draft.refs.some((r, j) => j !== i && r === el.id),
            )}
            value={draft.refs[i] ?? null}
            testId={`flat-draft-slot-${i}`}
            onChange={(id) => setDraftRef(i, id)}
          />
        )
      })}

      <div className="dro">
        <div className="dro-label">
          <span>{t('draft.preview')}</span>
          {method.mode !== 'construct' && (
            <span data-test="flat-draft-picks">
              {t(collectsEdgePoints(method) ? 'flat.draft.edgePoints' : 'draft.preview.picks', { n: picks })}
            </span>
          )}
        </div>
        <div
          className={'dro-window ' + status + (status === 'failed' ? ' alarm' : '')}
          data-test="flat-draft-status"
        >
          {status === 'empty' && (
            <b style={{ fontSize: 12, fontWeight: 400, color: 'var(--dim)' }}>
              {method.mode === 'construct'
                ? t('draft.status.incomplete')
                : picks > 0
                  ? t('draft.status.pointsOf', { have: t('number.count', { n: picks }), need: minPicks })
                  : t('draft.status.noPoints')}
            </b>
          )}
          {status === 'failed' && <b>{t.words(draft.error ?? '')}</b>}
          {status === 'ready' &&
            (draft.fit!.kind === 'circle' || draft.fit!.kind === 'arc' ? (
              <DroValue value={primary} color={draftColor} />
            ) : (
              <b className="tinted" style={tintStyle(draftColor, { fontSize: 13 })}>
                {primary}
              </b>
            ))}
        </div>
        {status === 'ready' && detail && <div className="dro-note">{detail}</div>}
      </div>

      <button
        className="primary block"
        data-test="flat-create-element"
        disabled={!draft.fit}
        onClick={() => commitDraft()}
      >
        {edited ? t('common.saveChanges') : t('flat.draft.create', { kind: draft.kind })}
      </button>
      <div className="toolrow">
        {method.mode !== 'construct' && (
          <button data-test="flat-draft-undo" disabled={picks === 0} onClick={undoDraftPick}>
            {t(collectsEdgePoints(method) ? 'flat.draft.clearPoints' : 'draft.undoPoint')}
          </button>
        )}
        {isSpline && (
          <button
            data-test="flat-draft-free-tangents"
            disabled={tangentsSet === 0}
            title={t('flat.draft.freeTangents.title')}
            onClick={freeDraftTangents}
          >
            {t('flat.draft.freeTangents')}
          </button>
        )}
        <button data-test="flat-draft-cancel" onClick={cancelDraft}>
          {t('common.cancel')}
        </button>
      </div>
    </div>
  )
}
