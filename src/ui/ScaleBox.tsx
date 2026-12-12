// SPDX-License-Identifier: AGPL-3.0-only
// The Scale part box of the Alignment group: lengths measured on the scan
// held against the same lengths on the real part, or a factor typed outright.
// The scan is scaled when Scale part is pressed — see app/partScale.

import { useMemo } from 'react'
import { factorProblem, sizeLooksOff, type ScaleReference } from '../core/scanScale'
import { useLength } from '../app/useUnits'
import { wordsOf, type Words } from '../i18n'
import { useT } from '../i18n/react'
import { useStore } from '../state/store'
import {
  diameterElements,
  freshScaleRef,
  lengthDimensions,
  measuredOf,
  scaleFromDraft,
  type ScaleRefDraft,
} from '../state/scaleModel'
import { InfoDot } from './InfoDot'

/** A row's choice as the select holds it. */
const valueOf = (r: ScaleRefDraft): string =>
  r.kind === 'points' ? 'points' : r.id === null ? '' : `${r.kind === 'dimension' ? 'd' : 'e'}:${r.id}`

const factorText = (f: number): string => `×${+f.toPrecision(6)}`
const pctText = (share: number): string => `${share >= 0 ? '+' : '−'}${Math.abs(share * 100).toFixed(2)} %`

export function ScaleBox({
  refusal,
  onApply,
}: {
  /** Why the scan cannot be scaled now, or null. */
  refusal: Words | null
  onApply: (factor: number, references: ScaleReference[]) => void
}) {
  const t = useT()
  const draft = useStore((s) => s.scaleDraft)!
  const elements = useStore((s) => s.elements)
  const dimensions = useStore((s) => s.dimensions)
  const sections = useStore((s) => s.sections)
  const modelSize = useStore((s) => s.modelSize)
  const busy = useStore((s) => s.busy)
  const setDraft = useStore((s) => s.setScaleDraft)
  const cancel = useStore((s) => s.cancelScale)
  const len = useLength()

  const dims = lengthDimensions(dimensions)
  const diameters = diameterElements(elements)
  const state = { elements, sections, dimensions }
  const read = useMemo(
    () => {
      try {
        return scaleFromDraft(draft, { elements, sections, dimensions }, len.fromDisplay)
      } catch (e) {
        return { combined: null, references: [], problem: wordsOf(e) }
      }
    },
    // t: a length with no name of its own is labelled in the language on
    // screen, so the reading is made again when that changes.
    [draft, elements, sections, dimensions, len, t],
  )
  const factor = draft.mode === 'factor' ? draft.factor : (read.combined?.factor ?? NaN)
  const ready = Number.isFinite(factor) && factorProblem(factor) === null
  const across = 2 * modelSize
  const off = sizeLooksOff(across)

  const setRow = (i: number, row: ScaleRefDraft) => setDraft({ refs: draft.refs.map((r, j) => (j === i ? row : r)) })
  const choose = (i: number, value: string) => {
    const keep = draft.refs[i].true
    if (value === 'points') setDraft({ refs: draft.refs.map((r, j) => (j === i ? { ...freshScaleRef('points'), true: keep } : r)), pickRow: i })
    else if (value === '') setRow(i, { kind: 'dimension', id: null, true: keep })
    else setRow(i, { kind: value[0] === 'd' ? 'dimension' : 'element', id: Number(value.slice(2)), true: keep })
    if (value !== 'points' && draft.pickRow === i) setDraft({ pickRow: null })
  }

  return (
    <div className="draftbox" data-test="scale-box">
      <div className="sec-head">
        {t('scale.part')}
        <InfoDot title={t('scale.part')}>
          <p>{t('scale.info.what')}</p>
          <p>{t('scale.info.how')}</p>
          <p>{t('scale.info.best')}</p>
          <p>{t('scale.info.about')}</p>
        </InfoDot>
      </div>
      <label className="field">
        <span>{t('scale.from')}</span>
        <select
          data-test="scale-mode"
          value={draft.mode}
          onChange={(e) => setDraft({ mode: e.target.value as 'reference' | 'factor', pickRow: null })}
        >
          <option value="reference">{t('scale.mode.reference')}</option>
          <option value="factor">{t('scale.mode.factor')}</option>
        </select>
      </label>

      {draft.mode === 'reference' ? (
        <>
          {dims.length === 0 && diameters.length === 0 && (
            <p className="hint" data-test="scale-nothing">
              {t('scale.nothing')}
            </p>
          )}
          {draft.refs.map((ref, i) => {
            const m = measuredOf(ref, state)
            const weighed = read.combined?.references.find((r) => r.label === m.label && Math.abs(r.measured - m.measured) < 1e-12)
            const picking = draft.pickRow === i
            return (
              <div className="dro" key={i} data-test={`scale-ref-${i}`}>
                <label className="field">
                  <span>{draft.refs.length > 1 ? t('scale.ref.lengthNo', { no: i + 1 }) : t('scale.ref.length')}</span>
                  <select data-test={`scale-ref-${i}-what`} value={valueOf(ref)} onChange={(e) => choose(i, e.target.value)}>
                    <option value="">{t('align.select')}</option>
                    {dims.length > 0 && (
                      <optgroup label={t('scale.ref.dimensions')}>
                        {dims.map((d) => (
                          <option key={d.id} value={`d:${d.id}`}>
                            {d.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {diameters.length > 0 && (
                      <optgroup label={t('scale.ref.diameters')}>
                        {diameters.map((e) => (
                          <option key={e.id} value={`e:${e.id}`}>
                            {e.name} Ø
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="points">{t('scale.ref.points')}</option>
                  </select>
                </label>
                {ref.kind === 'points' && (
                  <div className="toolrow">
                    <button
                      data-test={`scale-ref-${i}-pick`}
                      className={picking ? 'on' : ''}
                      onClick={() => setDraft({ pickRow: picking ? null : i, refs: draft.refs.map((r, j) => (j === i && r.kind === 'points' && !picking ? { ...r, points: [] } : r)) })}
                    >
                      {picking ? t('scale.ref.picking', { have: ref.points.length }) : ref.points.length === 2 ? t('scale.ref.pickAgain') : t('scale.ref.pick')}
                    </button>
                  </div>
                )}
                <label className="field">
                  <span>{t('scale.ref.true', { unit: len.word() })}</span>
                  <input
                    type="number" lang="en"
                    step="any"
                    min="0"
                    data-test={`scale-ref-${i}-true`}
                    value={Number.isFinite(ref.true) ? ref.true : ''}
                    onChange={(e) => setRow(i, { ...ref, true: e.target.value === '' ? NaN : Number(e.target.value) })}
                  />
                </label>
                {Number.isFinite(m.measured) && (
                  <div className="dro-note" data-test={`scale-ref-${i}-reading`}>
                    {!weighed
                      ? t('scale.ref.reading', { measured: len.fmt(m.measured, 4) })
                      : read.combined!.references.length > 1
                        ? t('scale.ref.reading.off', { measured: len.fmt(m.measured, 4), factor: factorText(weighed.factor), off: pctText(weighed.off) })
                        : t('scale.ref.reading.asks', { measured: len.fmt(m.measured, 4), factor: factorText(weighed.factor) })}
                  </div>
                )}
                {draft.refs.length > 1 && (
                  <div className="toolrow">
                    <button
                      data-test={`scale-ref-${i}-remove`}
                      onClick={() => setDraft({ refs: draft.refs.filter((_, j) => j !== i), pickRow: null })}
                    >
                      {t('scale.ref.remove')}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          <div className="toolrow">
            <button data-test="scale-add-ref" onClick={() => setDraft({ refs: [...draft.refs, freshScaleRef('dimension')] })}>
              {t('scale.ref.add')}
            </button>
          </div>
          {read.problem && <p className="hint">{t.words(read.problem)}</p>}
          {read.combined && read.combined.references.length > 1 && read.combined.spread > 0.01 && (
            <p className="alarmtext" data-test="scale-spread">
              {t('scale.spread', { pct: (read.combined.spread * 100).toFixed(1) })}
            </p>
          )}
        </>
      ) : (
        <>
          <label className="field">
            <span>{t('scale.factor')}</span>
            <input
              type="number" lang="en"
              step="any"
              min="0"
              data-test="scale-factor"
              value={Number.isFinite(draft.factor) ? draft.factor : ''}
              onChange={(e) => setDraft({ factor: e.target.value === '' ? NaN : Number(e.target.value) })}
            />
          </label>
          {off && off.guesses.length > 0 && (
            <div className="toolrow">
              {off.guesses.map((g) => (
                <button key={g.factor} data-test={`scale-guess-${g.factor}`} title={t('scale.guess.title', { unit: g.word, word: t(`scale.unit.${g.word}`) })} onClick={() => setDraft({ factor: g.factor })}>
                  {factorText(g.factor)} ({t(`scale.unit.${g.word}`)})
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {ready && (
        <p className="hint" data-test="scale-result">
          {t('scale.result', { factor: factorText(factor), now: len.fmt(across, 3), after: len.fmt(across * factor, 3) })}
        </p>
      )}
      {refusal && (
        <p className="alarmtext" data-test="scale-refusal">
          {t.words(refusal)}
        </p>
      )}
      <button
        className="primary block"
        data-test="apply-scale"
        data-confirm={1}
        disabled={!ready || busy || refusal !== null}
        onClick={() => onApply(factor, draft.mode === 'factor' ? [] : read.references)}
      >
        {t('scale.part')}
      </button>
      <div className="toolrow">
        <button data-test="cancel-scale" onClick={cancel}>
          {t('common.cancel')}
        </button>
      </div>
    </div>
  )
}
