// SPDX-License-Identifier: AGPL-3.0-only
// The box a section is made or edited in: whether it is a cut or a shadow,
// what to cut across — an element, or one of the scan's coordinate planes —
// the offset along its direction, typed here or dragged on the part, the
// tilt the gizmo's rings have given it, a shadow's play and tolerance, and
// what the cut produces. Renders nothing without a section draft.

import { describeShadow } from '../core/section/shadow'
import { useLength } from '../app/useUnits'
import { typedFigure, useFieldUnits } from './NumberField'
import { cutSummary } from '../core/section/slice'
import {
  isRadialRef,
  isWorldAxis,
  SECTION_REF_KINDS,
  sectionRefName,
  tiltOf,
  WORLD_AXES,
  type SectionRef,
} from '../core/section/frame'
import { useCloudRefusal } from './cloudGate'
import { isShadow, shadowParams, type SectionKind } from '../state/sectionModel'
import { sectionDraftColorOf, sectionDraftReady, useStore } from '../state/store'
import { InfoDot } from './InfoDot'
import { NameField, providersFor } from './RefSelect'
import { tintStyle } from './tint'
import { useT } from '../i18n/react'

/** What a section or a cut can go along, as a select's options: the
 *  coordinate planes, then the elements on offer. */
export function PlaneRefOptions({ options }: { options: readonly { id: number; name: string }[] }) {
  const t = useT()
  return (
    <>
      <optgroup label={t('section.ref.planes')}>
        {WORLD_AXES.map((a) => (
          <option key={a} value={a}>
            {t(`plane.${a}`)}
          </option>
        ))}
      </optgroup>
      {options.length > 0 && (
        <optgroup label={t('section.ref.elements')}>
          {options.map((el) => (
            <option key={el.id} value={el.id}>
              {el.name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  )
}

export function SectionEditor({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void
  onConfirm: () => void
}) {
  const draft = useStore((s) => s.sectionDraft)
  const t = useT()
  const elements = useStore((s) => s.elements)
  const sections = useStore((s) => s.sections)
  const noCut = useCloudRefusal('section')
  const noShadow = useCloudRefusal('shadow')
  const color = useStore(sectionDraftColorOf)
  const setRef = useStore((s) => s.setSectionDraftRef)
  const setOffset = useStore((s) => s.setSectionDraftOffset)
  const setName = useStore((s) => s.setSectionDraftName)
  const nextSectionNumber = useStore((s) => s.nextSectionNumber)
  const setKind = useStore((s) => s.setSectionDraftKind)
  const setShadow = useStore((s) => s.setSectionDraftShadow)
  // The lengths typed here are held in millimetres and typed in the units
  // shown.
  const len = useLength()
  const u = useFieldUnits('length', undefined)

  if (draft === null) return null

  const edited = draft.editId !== undefined ? sections.find((x) => x.id === draft.editId) : undefined
  const options = providersFor(['plane', 'axis'], elements, undefined, SECTION_REF_KINDS)
  const summary = draft.cut ? cutSummary(draft.cut) : null
  const ready = sectionDraftReady(draft)
  const orphan = draft.axis !== null && draft.ref === null
  const tilt = draft.frame ? tiltOf(draft.refDir, draft.frame.normal) : 0
  const refName = sectionRefName(draft.ref, elements)
  const radial = isRadialRef(draft.ref) ? draft.ref : null
  const shadow = isShadow(draft)
  const kind: SectionKind = shadow ? 'shadow' : 'cut'
  const params = shadowParams(draft)
  const shape = shadow && draft.cut?.shadow ? draft.cut.shadow : null
  const words = shape ? describeShadow(shape, len.units) : null
  const shownOffset = u.text(round(draft.offset))
  const shownLen = (mm: number): string => u.text(mm)

  const hint = t(
    !draft.axis
      ? shadow
        ? 'section.hint.chooseShadow'
        : 'section.hint.chooseCut'
      : orphan
        ? 'section.hint.orphan'
        : shadow
          ? 'section.hint.shadow'
          : 'section.hint.cut',
  )

  return (
    <div className="draftbox" style={{ borderLeftColor: color }} data-test="section-editor">
      <div className="sec-head">
        <span className="dot" style={{ background: color }} />
        {edited ? t('section.edit', { name: edited.name }) : t('section.new')}
        <InfoDot title={t('section.info.title')}>
          <p>{t.rich('section.info.what')}</p>
          <p>{t.rich('section.info.plane')}</p>
          <p>{t.rich('section.info.gizmo')}</p>
          <p>{t('section.info.fixed')}</p>
          <p>{t.rich('section.info.shadow')}</p>
        </InfoDot>
      </div>

      <NameField value={draft.name ?? ''} testId="section-name" fallback={draft.editId === undefined ? t('section.name', { no: nextSectionNumber }) : undefined} onChange={setName} />

      <div className="field">
        <span id="section-kind-label">{t('section.kind')}</span>
        <div className="keys" role="radiogroup" aria-labelledby="section-kind-label">
          {(['cut', 'shadow'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              className={kind === k ? 'on' : undefined}
              data-test={`section-kind-${k}`}
              disabled={(k === 'cut' ? noCut : noShadow) !== null}
              title={(k === 'cut' ? noCut : noShadow) ?? t(`section.kind.${k}.title`)}
              onClick={() => setKind(k)}
            >
              {t(`section.kind.${k}`)}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span>{t(shadow ? 'section.ref.projectOnto' : 'section.ref.cutAlong')}</span>
        <select
          data-test="section-ref"
          value={isRadialRef(draft.ref) ? 'radial' : (draft.ref ?? '')}
          onChange={(e) => setRef(parseRef(e.target.value))}
        >
          <option value="">{t(orphan ? 'section.ref.deleted' : 'section.ref.select')}</option>
          {/* A plane through an axis is made by command; here it is kept,
              or swapped for one of the others. */}
          {radial && <option value="radial">{refName ? t.words(refName) : t('section.ref.throughAxis')}</option>}
          <PlaneRefOptions options={options} />
        </select>
      </label>

      {radial && (
        <label className="field">
          <span>{t('section.angle')}</span>
          <input
            type="number" lang="en"
            step="any"
            data-test="section-angle"
            key={round(radial.angleDeg)}
            defaultValue={round(radial.angleDeg)}
            onBlur={(e) => {
              // Text left as shown commits nothing: the field rounds the
              // angle, and tabbing through it would re-cut the plane there.
              // Nor does an emptied field or a typo.
              const v = typedFigure(e.target)
              if (v !== null && e.target.value !== String(round(radial.angleDeg))) setRef({ ...radial, angleDeg: v })
              e.target.value = String(round(radial.angleDeg))
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </label>
      )}

      {/* A shadow has no offset to give: it is the same outline anywhere
          along the normal, and is drawn in the middle of the part. */}
      {!shadow && (
        <label className="field">
          {/* A plane still square to a coordinate axis has a coordinate, not an
              offset: its Z is what the field holds. */}
          <span>{isWorldAxis(draft.ref) && tilt === 0 ? `${draft.ref.toUpperCase()} (${u.word})` : t('section.offset', { unit: u.word })}</span>
          <input
            type="number" lang="en"
            step="any"
            data-test="section-offset"
            disabled={!draft.axis}
            title={t('section.offset.title')}
            // Re-keyed on the value, so a grip dragged in the viewport types
            // itself into the field.
            key={shownOffset}
            defaultValue={shownOffset}
            onBlur={(e) => {
              // Text left as it was shown commits nothing: in inches it is
              // rounded, and committing it back would move the plane.
              const typed = typedFigure(e.target)
              if (e.target.value !== shownOffset && typed !== null) setOffset(u.read(typed))
              e.target.value = shownOffset
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </label>
      )}

      {shadow && (
        <>
          <label className="field">
            <span>{t('section.play', { unit: u.word })}</span>
            <input
              type="number" lang="en"
              step="any"
              data-test="section-play"
              title={t('section.play.title')}
              key={`play-${shownLen(params.play)}`}
              defaultValue={shownLen(params.play)}
              onBlur={(e) => {
                const typed = typedFigure(e.target)
                if (typed !== null && e.target.value !== shownLen(params.play)) setShadow({ play: u.read(typed) })
                e.target.value = shownLen(shadowParams(useStore.getState().sectionDraft ?? {}).play)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
          <label className="field">
            <span>{t('section.tolerance', { unit: u.word })}</span>
            <input
              type="number" lang="en"
              step="any"
              min="0"
              data-test="section-tolerance"
              title={t('section.tolerance.title')}
              key={`tol-${shownLen(params.tolerance)}`}
              defaultValue={shownLen(params.tolerance)}
              onBlur={(e) => {
                const typed = typedFigure(e.target)
                if (typed !== null && e.target.value !== shownLen(params.tolerance) && typed > 0) setShadow({ tolerance: u.read(typed) })
                e.target.value = shownLen(shadowParams(useStore.getState().sectionDraft ?? {}).tolerance)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
          <label className="field">
            <span>{t('section.round')}</span>
            <input
              type="number" lang="en"
              step="any"
              min="0"
              max="180"
              data-test="section-smooth"
              title={t('section.round.title')}
              key={`smooth-${params.smoothDeg}`}
              defaultValue={params.smoothDeg}
              onBlur={(e) => {
                const v = typedFigure(e.target)
                if (v !== null && v >= 0) setShadow({ smoothDeg: v })
                e.target.value = String(shadowParams(useStore.getState().sectionDraft ?? {}).smoothDeg)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
          <label className="checkrow">
            <input
              type="checkbox"
              data-test="section-extrude"
              checked={params.extrude}
              onChange={(e) => setShadow({ extrude: e.target.checked })}
            />
            <span title={t('section.extrude.title')}>{t('section.extrude')}</span>
          </label>
        </>
      )}

      {tilt > 0 && (
        <div className="field">
          <span>{t('section.tilt')}</span>
          <span className="tilt" data-test="section-tilt">
            {refName ? t('section.tilt.off', { tilt: tilt.toFixed(1), ref: refName }) : `${tilt.toFixed(1)}°`}
            {draft.ref !== null && (
              <button
                type="button"
                data-test="section-square"
                title={t('section.square.title')}
                onClick={() => setRef(draft.ref)}
              >
                {t('section.square')}
              </button>
            )}
          </span>
        </div>
      )}

      <p className="hint" data-test="section-hint">
        {hint}
      </p>

      <div className="dro">
        <div className="dro-label">
          <span>{t(shadow ? 'section.kind.shadow' : 'section.kind.cut')}</span>
          {shadow
            ? words && <span data-test="section-band">{t.words(words.band)}</span>
            : summary && <span data-test="section-points">{t('count.points', { n: summary.points })}</span>}
        </div>
        <div
          className={
            'dro-window ' +
            draft.status +
            (draft.status === 'slicing' ? ' working' : draft.status === 'failed' ? ' alarm' : '')
          }
          data-test="section-status"
        >
          {draft.status === 'empty' && (
            <b style={{ fontSize: 12, fontWeight: 400, color: 'var(--dim)' }}>{t('section.status.empty')}</b>
          )}
          {draft.status === 'slicing' && (
            <b>
              <span className="spinner" />
              {t(shadow ? 'section.status.projecting' : 'section.status.cutting')}
            </b>
          )}
          {draft.status === 'failed' && <b>{draft.message ? t.words(draft.message) : t('section.status.failed')}</b>}
          {draft.status === 'ready' &&
            (shadow && words && summary && summary.chains > 0 ? (
              <b className="tinted" style={tintStyle(color, { fontSize: 13 })} data-test="section-shadow-readout">
                {t.words(words.loops)} · {t.words(words.area)}
              </b>
            ) : summary && summary.chains > 0 ? (
              <b className="tinted" style={tintStyle(color, { fontSize: 13 })}>
                {t('section.status.chains', { n: summary.chains })}
              </b>
            ) : (
              <b style={{ fontSize: 12, fontWeight: 400, color: 'var(--dim)' }}>
                {t(shadow ? 'section.status.noShadow' : 'section.status.missed')}
              </b>
            ))}
        </div>
        {shape?.widened && draft.status === 'ready' && (
          <p className="hint" data-test="section-shadow-cell">
            {t('section.shadow.widened', { cell: len.fmt(shape.cell, 2), wanted: len.fmt(shape.tolerance / 2, 2) })}
          </p>
        )}
        {shape && params.extrude && draft.status === 'ready' && shape.loops.length > 0 && (
          <p className="hint" data-test="section-extrude-height">
            {t('section.extrude.height', { height: len.fmt(shape.extent.max - shape.extent.min, 2) })}
          </p>
        )}
      </div>

      <button
        className="primary block"
        data-test="create-section"
        disabled={!ready}
        onClick={onConfirm}
      >
        {edited ? t('common.saveChanges') : t('section.create')}
      </button>
      <div className="toolrow">
        <button data-test="cancel-section" onClick={onCancel}>
          {t('common.cancel')}
        </button>
      </div>
    </div>
  )
}

/** The select's value back into a reference: an axis letter, an element id,
 *  or nothing. The plane through an axis is never chosen afresh here — it
 *  is only the one the draft already has. */
function parseRef(value: string): SectionRef | null {
  if (value === '' || value === 'radial') return null
  if (isWorldAxis(value)) return value
  return Number(value)
}

/** Three decimals is a micrometre — past what a grip dragged across the
 *  screen means, and enough for anything typed. */
function round(v: number): number {
  return Math.round(v * 1000) / 1000
}
