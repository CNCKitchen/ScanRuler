// SPDX-License-Identifier: AGPL-3.0-only
// The box an element is created or edited in, plus the Fitting group that
// rides along while a surface fit is open. Renders nothing without a draft.

import { hasDiameter } from '../core/elements/assumed'
import { creationMethod, methodsForKind, scanFreeMethods, scanOpsOfMethod, takesSurface } from '../core/elements/construct'
import { refusesOpsOnCloud } from '../core/capabilities'
import { isExtendable } from '../core/elements/extend'
import { isOrientable } from '../core/elements/orient'
import { elementKindInfo } from '../core/elements/kinds'
import { DETAIL_JOIN, detailWords, formatPrimary } from '../core/summary'
import { BASE_PLANE_SEEDS } from '../core/symmetry'
import type { SigmaPreset } from '../core/types'
import { useMark } from '../state/markStore'
import { blockedRefs, draftColorOf, orientedDraft, useStore, type SelectMode } from '../state/store'
import { unlinkedSource } from '../state/elementModel'
import { constructionRefsOf, dimensionRefsOf } from '../state/sectionModel'
import { usePulse } from '../app/useHints'
import { AssumedField } from './AssumedField'
import { KnownDiameterField } from './KnownDiameterField'
import { DroValue } from './DroValue'
import { ExtendFields } from './ExtendFields'
import { InfoDot } from './InfoDot'
import { MarkTools } from './MarkTools'
import { OrientFields } from './OrientFields'
import { NameField, providersFor, RefSelect } from './RefSelect'
import { tintStyle } from './tint'
import { useLength } from '../app/useUnits'
import { useT } from '../i18n/react'

export function DraftEditor({
  onSelectMode,
  onDraftSigma,
  onDraftKnownDiameter,
  onClearPaint,
  onUndoPick,
  onCancelDraft,
  onConfirmDraft,
  onFindSymmetry,
}: {
  /** Switch between clicking a point and marking the surface by hand. */
  onSelectMode: (mode: SelectMode) => void
  /** The draft's outlier cut-off changed: it re-fits on what it has. */
  onDraftSigma: (k: SigmaPreset) => void
  /** The sphere's known diameter changed: it re-fits holding it, or free. */
  onDraftKnownDiameter: (mm: number | undefined) => void
  /** Rub out the whole hand-marked surface. */
  onClearPaint: () => void
  onUndoPick: () => void
  onCancelDraft: () => void
  onConfirmDraft: () => void
  /** Search the scan for its mirror plane, for the open symmetry-plane
   *  draft — from its seed plane, or from the scan's principal planes. */
  onFindSymmetry: () => void
}) {
  const busy = useStore((s) => s.busy)
  const elements = useStore((s) => s.elements)
  const sections = useStore((s) => s.sections)
  const modelSize = useStore((s) => s.modelSize)
  const draft = useStore((s) => s.draft)
  const t = useT()
  const draftColor = useStore(draftColorOf)
  const setDraftMethod = useStore((s) => s.setDraftMethod)
  const setDraftName = useStore((s) => s.setDraftName)
  // The name a new element gets when none is typed, shown greyed in the field.
  const nextOfKind = useStore((s) => (s.draft ? s.nextOfKind[s.draft.kind] : 0))
  const setDraftRef = useStore((s) => s.setDraftRef)
  const beginDraftPick = useStore((s) => s.beginDraftPick)
  const setDraftParam = useStore((s) => s.setDraftParam)
  // Readings and typed lengths in the units shown; the draft holds
  // millimetres.
  const len = useLength()
  const setDraftSeed = useStore((s) => s.setDraftSeed)
  const selectMode = useStore((s) => s.selectMode)
  // The marking itself is the shared tool set (markStore / MarkTools); the
  // panel only needs to know how much surface it has taken.
  const markGesture = useMark((s) => s.gesture)
  const paintCount = useMark((s) => s.count)
  // Named as the step from the moment the draft opens; the ring itself waits
  // for the fit, because a disabled control never wears one.
  const pulse = usePulse('create-element')

  const draftKind = draft && elementKindInfo(draft.kind)
  const method = draft && creationMethod(draft.kind, draft.method)
  // With no scan, only what is built from elements and numbers alone.
  const hasScan = useStore((s) => s.fileName !== null)
  const kindMethods = draft ? (hasScan ? methodsForKind(draft.kind) : scanFreeMethods(draft.kind)) : []
  // A method that reads the scan's triangles is offered greyed on a cloud,
  // with the reason, rather than refused by the worker once chosen.
  const scanIsCloud = useStore((s) => s.scanIsCloud)
  const refusalOf = (id: string) => refusesOpsOnCloud(scanOpsOfMethod(id), scanIsCloud)
  // The element the open draft writes back to, if it is an edit rather than a
  // new element, and what such a draft must not be built on.
  const edited = draft?.editId !== undefined ? elements.find((e) => e.id === draft.editId) : undefined
  const unlinkElement = useStore((st) => st.unlinkElement)
  const blocked = blockedRefs(draft?.editId, elements)
  // What a slot can be filled from: the elements, and the sections as the
  // planes they were cut on, which only a plane's slot takes.
  const refPool = dimensionRefsOf(elements, sections)
  // A construction's slots take the coordinate planes as well.
  const slotPool = constructionRefsOf(elements, sections, modelSize)
  // What the draft will be created as: the measured fit, turned onto its
  // reference plane if it is aligned to one. The preview shows this one.
  const shownFit = orientedDraft(draft, refPool).fit

  // Marking the surface by hand replaces the click-and-grow flow, so it only
  // exists for the kinds that are fitted to the scan at all.
  const paintingSurface =
    draft !== null && method !== null && takesSurface(method) && selectMode === 'paint'
  // The kind as a sentence names it, and as a sentence is chosen by it.
  const noun = draft ? t(`kind.${draft.kind}.noun`) : ''
  // What the brush is being dragged over: the feature itself for a fit, the
  // part of the scan a search may use for a construction.
  const marked = draft && method?.mode === 'fit' ? draft.kind : 'search'
  const pickHint =
    !draft || !draftKind || !method
      ? ''
      : paintingSurface
        ? markGesture === null
          ? t('draft.hint.pickTool', { kind: marked, noun })
          : paintCount === 0
            ? t('draft.hint.drag', { kind: marked, noun })
            : t('draft.hint.keepMarking')
        : draft.picks.length === 0 && draft.status !== 'ready'
          ? t.words(method.hint)
          : method.mode === 'pick'
            ? draft.kind === 'point'
              ? t(edited ? 'draft.hint.movePoint.save' : 'draft.hint.movePoint.create')
              : draft.picks.length < (method.minPicks ?? 1)
                ? t('draft.hint.toGo', { n: (method.minPicks ?? 1) - draft.picks.length, noun })
                : t(edited ? 'draft.hint.refine.save' : 'draft.hint.refine.create')
            : t('draft.hint.patches', { kind: draft.kind, noun })

  if (draft === null) return null

  return (
    <>
      {draftKind !== null && method !== null && (
        <div className="draftbox" style={{ borderLeftColor: draftColor }}>
          <div className="sec-head">
            <span className="dot" style={{ background: draftColor }} />
            {edited ? t('draft.title.edit', { name: edited.name }) : t('draft.title.new', { kind: draft.kind, noun })}
          </div>

          <NameField
            value={draft.name ?? ''}
            testId="draft-name"
            // i18n-ok: a kind and its number, the name the store gives it
            fallback={draft.editId === undefined ? `${t(`kind.${draft.kind}`)} ${nextOfKind}` : undefined}
            onChange={(name) => setDraftName(name)}
          />

          {edited && unlinkedSource(edited) && (
            <>
              <p className="hint" data-test="linked-note">
                {t('draft.linked.note')}
              </p>
              <button
                type="button"
                className="block"
                data-test="unlink-element"
                title={t('draft.unlink.title')}
                onClick={() => unlinkElement(edited.id)}
              >
                {t('draft.unlink')}
              </button>
            </>
          )}

          {kindMethods.length > 1 && (
            <label className="field">
              <span>{t('draft.created')}</span>
              <select
                data-test="draft-method"
                value={draft.method}
                onChange={(e) => setDraftMethod(e.target.value)}
              >
                {kindMethods.map((m) => (
                  <option key={m.id} value={m.id} disabled={refusalOf(m.id) !== null} title={refusalOf(m.id) ?? undefined}>
                    {t.words(m.label)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {method.mode === 'fit' && (
            <label className="field">
              <span>
                {t('draft.surface')}
                <InfoDot title={t('draft.surface.info.title')}>
                  <p>{t.rich('draft.surface.info.click')}</p>
                  <p>{t.rich('draft.surface.info.hand')}</p>
                  <p>{t.rich('draft.surface.info.armed')}</p>
                </InfoDot>
              </span>
              <select
                data-test="draft-select-mode"
                value={selectMode}
                onChange={(e) => onSelectMode(e.target.value as SelectMode)}
              >
                <option value="auto">{t('draft.surface.auto')}</option>
                <option value="paint">{t('draft.surface.paint')}</option>
              </select>
            </label>
          )}

          {method.mode === 'construct' && method.surface && (
            <label className="field">
              <span>
                {t('draft.search')}
                <InfoDot title={t('draft.search.info.title')}>
                  <p>{t.rich('draft.search.info.whole')}</p>
                  <p>{t.rich('draft.search.info.marked')}</p>
                </InfoDot>
              </span>
              <select
                data-test="draft-select-mode"
                value={selectMode}
                onChange={(e) => onSelectMode(e.target.value as SelectMode)}
              >
                <option value="auto">{t('draft.search.auto')}</option>
                <option value="paint">{t('draft.search.paint')}</option>
              </select>
            </label>
          )}

          {paintingSurface && (
            <MarkTools
              showCount={false}
              escapeNote={t('draft.mark.escape')}
              onClear={onClearPaint}
            />
          )}

          {method.mode === 'construct' ? (
            <>
              <p className="hint">{t.words(method.hint)}</p>
              {method.id === 'plane-symmetry' && (
                <>
                  <RefSelect
                    label={t('draft.seed')}
                    options={[...BASE_PLANE_SEEDS, ...providersFor(['plane'], refPool, blocked)]}
                    value={draft.seed ?? null}
                    testId="draft-seed"
                    picking={false}
                    onChange={(id) => setDraftSeed(id)}
                  />
                  <button
                    data-test="find-symmetry"
                    disabled={busy || draft.status === 'fitting' || refusalOf(method.id) !== null}
                    onClick={onFindSymmetry}
                    title={refusalOf(method.id) ?? t('draft.symmetry.title')}
                  >
                    {t(draft.status === 'ready' ? 'draft.symmetry.again' : 'draft.symmetry.find')}
                  </button>
                </>
              )}
              {draft.note && (
                <p className="hint" data-test="draft-note">
                  {t.words(draft.note)}
                </p>
              )}
              {method.slots.map((slot, i) => (
                <RefSelect
                  key={i}
                  label={slot.label}
                  options={providersFor([slot.role], slotPool, blocked, slot.kinds)}
                  value={draft.refs[i]}
                  testId={`draft-ref-${i}`}
                  picking={draft.pickSlot === i}
                  onChange={(id) => setDraftRef(i, id)}
                  onPickNew={
                    slot.role === 'point' && !slot.kinds && hasScan ? () => beginDraftPick(i) : undefined
                  }
                />
              ))}
              {method.params.map((p, i) => {
                if (p.hidden) return null
                // A length is typed in the units shown, rounded far below
                // anything shown so the text reads back as typed.
                const length = p.unit === 'mm'
                const held = draft.params[i]
                return (
                  <label className="field" key={p.key}>
                    <span>
                      {t.words(p.label)}
                      {length ? ` (${len.word()})` : ''}
                    </span>
                    <input
                      type="number" lang="en"
                      step="any"
                      data-test={`draft-param-${p.key}`}
                      value={Number.isFinite(held) ? (length ? Number(len.toDisplay(held).toFixed(6)) : held) : ''}
                      onChange={(e) => {
                        const v = e.target.value === '' ? NaN : Number(e.target.value)
                        setDraftParam(i, length ? len.fromDisplay(v) : v)
                      }}
                    />
                  </label>
                )
              })}
            </>
          ) : (
            <p className="hint">{pickHint}</p>
          )}

          <div className="dro">
            <div className="dro-label">
              <span>{t('draft.preview')}</span>
              {paintingSurface ? (
                <span data-test="paint-count">{t('draft.preview.marked', { n: paintCount })}</span>
              ) : (
                method.mode !== 'construct' && <span>{t('draft.preview.picks', { n: draft.picks.length })}</span>
              )}
            </div>
            <div
              className={
                'dro-window ' +
                draft.status +
                (draft.status === 'fitting'
                  ? ' working'
                  : draft.status === 'failed'
                    ? ' alarm'
                    : '')
              }
              data-test="draft-status"
            >
              {draft.status === 'empty' && (
                <b style={{ fontSize: 12, fontWeight: 400, color: 'var(--dim)' }}>
                  {method.mode === 'construct'
                    ? t('draft.status.incomplete')
                    : paintingSurface
                      ? t('draft.status.nothingMarked')
                      : draft.picks.length > 0
                        ? t('draft.status.pointsOf', { have: draft.picks.length, need: method.minPicks ?? 1 })
                        : t('draft.status.noPoints')}
                </b>
              )}
              {draft.status === 'fitting' && (
                <b>
                  <span className="spinner" />
                  {t('draft.status.fitting')}
                </b>
              )}
              {draft.status === 'failed' && <b>{draft.message ? t.words(draft.message) : t('draft.status.failed')}</b>}
              {draft.status === 'ready' &&
                (() => {
                  const primary = t.words(formatPrimary(shownFit!, len.units))
                  if (shownFit!.kind === 'point' || shownFit!.kind === 'line' || primary === '') {
                    return (
                      <b className="tinted" style={tintStyle(draftColor)}>
                        ✓ {t(`kind.${draft.kind}`)}
                      </b>
                    )
                  }
                  return <DroValue value={primary} color={draftColor} />
                })()}
            </div>
            {draft.status === 'ready' && (
              <div className="dro-note">{detailWords(shownFit!, len.units).map((w) => t.words(w)).join(DETAIL_JOIN)}</div>
            )}
          </div>

          {/* The design value behind the measurement, for the kinds defined by
              a diameter — what the element is drawn and exported at. */}
          {draft.status === 'ready' && hasDiameter(draft.fit) && <AssumedField fit={draft.fit} />}

          {/* The designed relation to a reference plane, for the kinds with a
              direction to turn — applied to the measurement on the way in. */}
          {draft.status === 'ready' && isOrientable(draft.fit) && <OrientFields fit={draft.fit} />}

          {/* How much of the measured surface to draw, once there is one. A
              cylinder and a plane are the two elements whose size on screen is
              a drawing decision rather than the measurement itself. */}
          {/* A fit confined to its span can fail — too little surface left
              inside it — and does so keeping the fit it had, so the fields
              stay to pull the ends back out or switch the option off. */}
          {(draft.status === 'ready' || (draft.status === 'failed' && draft.fit !== undefined)) &&
            isExtendable(shownFit) && <ExtendFields fit={shownFit} />}

          <button
            className={pulse ? 'primary block pulse' : 'primary block'}
            data-test="create-element"
            disabled={draft.status !== 'ready'}
            onClick={onConfirmDraft}
          >
            {edited ? t('common.saveChanges') : t('draft.create', { kind: draft.kind, noun })}
          </button>
          <div className="toolrow">
            {method.mode !== 'construct' && !paintingSurface && (
              <button disabled={draft.picks.length === 0} onClick={onUndoPick}>
                {t('draft.undoPoint')}
              </button>
            )}
            <button data-test="cancel-draft" onClick={onCancelDraft}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {/* How this one element is fitted. The settings are the draft's own and
          go into the element with it: a clean bore and a noisy cast face on
          the same part want different cut-offs, so no choice here reaches
          any other element. */}
      {draft && method?.mode === 'fit' && (
        <div className="group">
          <div className="g-label">
            <span>
              {edited ? t('draft.fitting.named', { name: edited.name }) : t('draft.fitting.kind', { kind: draft.kind, noun })}
            </span>
          </div>
          <label className="field">
            <span>{t('draft.method')}</span>
            <select value={draft.settings.method} disabled>
              <option value="gaussian">{t('draft.method.gaussian')}</option>
            </select>
          </label>
          <label className="field">
            <span>
              {t('draft.usedPoints')}
              <InfoDot title={t('draft.usedPoints')}>
                <p>{t('draft.usedPoints.info.fit')}</p>
                <p>{t.rich('draft.usedPoints.info.cutoff')}</p>
                <p>{t('draft.usedPoints.info.own')}</p>
              </InfoDot>
            </span>
            <select
              data-test="used-points"
              value={draft.settings.sigma}
              disabled={busy}
              onChange={(e) => onDraftSigma(Number(e.target.value) as SigmaPreset)}
            >
              {([3, 2, 1, 0] as SigmaPreset[]).map((k) => (
                <option key={k} value={k}>
                  {k === 0 ? t('draft.usedPoints.all') : t('draft.usedPoints.sigma', { k })}
                </option>
              ))}
            </select>
          </label>
          {(draft.kind === 'sphere' || draft.kind === 'cylinder') && (
            <KnownDiameterField kind={draft.kind} busy={busy} onChange={onDraftKnownDiameter} />
          )}
        </div>
      )}
    </>
  )
}
