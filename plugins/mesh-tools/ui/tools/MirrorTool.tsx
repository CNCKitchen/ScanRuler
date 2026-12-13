// SPDX-License-Identifier: AGPL-3.0-only
// Mirror: the scan reflected across a plane — the whole part, or one side of
// it reflected onto the other to make it symmetric.

import { useShallow } from 'zustand/react/shallow'
import { isWorldAxis, SECTION_REF_KINDS, type SectionRef } from '../../../../src/core/section/frame'
import { useStore } from '../../../../src/state/store'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField } from '../../../../src/ui/NumberField'
import { providersFor } from '../../../../src/ui/RefSelect'
import { PlaneRefOptions } from '../../../../src/ui/SectionEditor'
import { cutPlaneOf } from '../../core/cutPlane'
import { useMeshTools, type MirrorMode } from '../../state/meshStore'
import { useT } from '../../useT'
import { sideWords } from './CutTool'

const MODES: readonly MirrorMode[] = ['whole', 'symmetric']

export function MirrorTool({ ready, busy, onMirror }: { ready: boolean; busy: boolean; onMirror: () => void }) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it, the mirror preview's while its offset is dragged.
  const m = useMeshTools(
    useShallow((s) => ({
      editing: s.editing,
      mirrorKeep: s.mirrorKeep,
      mirrorMode: s.mirrorMode,
      mirrorOffset: s.mirrorOffset,
      mirrorOffsetAuto: s.mirrorOffsetAuto,
      mirrorRef: s.mirrorRef,
      setMirrorKeep: s.setMirrorKeep,
      setMirrorMode: s.setMirrorMode,
      setMirrorOffset: s.setMirrorOffset,
      setMirrorRef: s.setMirrorRef,
    })),
  )
  const elements = useStore((s) => s.elements)
  const modelCenter = useStore((s) => s.modelCenter)
  const modelSize = useStore((s) => s.modelSize)
  const options = providersFor(['plane', 'axis'], elements, undefined, SECTION_REF_KINDS)
  const plane = cutPlaneOf(m.mirrorRef, m.mirrorOffset, m.mirrorOffsetAuto, m.mirrorKeep, elements, modelCenter, undefined, 2 * modelSize)
  const axisName = isWorldAxis(m.mirrorRef) ? m.mirrorRef.toUpperCase() : null
  const parseRef = (v: string): SectionRef => (isWorldAxis(v) ? v : Number(v))
  const symmetric = m.mirrorMode === 'symmetric'
  const t = useT()

  return (
    <div className="group" data-test="mirror-tool">
      <div className="sec-head">
        {t('mesh.mirror.name')}
        <InfoDot title={t('mesh.mirror.info.title')}>
          <p>{t.rich('mesh.mirror.info.whole')}</p>
          <p>{t.rich('mesh.mirror.info.symmetric')}</p>
          <p>{t.rich('mesh.mirror.info.plane')}</p>
        </InfoDot>
      </div>

      <div className="field">
        <span>{t('mesh.mirror.what')}</span>
        <div className="moderow" role="radiogroup" aria-label={t('mesh.mirror.what.label')}>
          {MODES.map((mode) => (
            <button
              key={mode}
              role="radio"
              aria-checked={m.mirrorMode === mode}
              className={m.mirrorMode === mode ? 'on' : undefined}
              data-test={`mirror-mode-${mode}`}
              disabled={busy}
              onClick={() => m.setMirrorMode(mode)}
              title={t(`mesh.mirror.mode.${mode}.title`)}
            >
              {t(`mesh.mirror.mode.${mode}`)}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span>{t('mesh.mirror.across')}</span>
        <select
          data-test="mirror-ref"
          value={String(m.mirrorRef)}
          disabled={busy}
          onChange={(e) => m.setMirrorRef(parseRef(e.target.value))}
        >
          <PlaneRefOptions options={options} />
          {!axisName && !options.some((el) => el.id === m.mirrorRef) && (
            <option value={String(m.mirrorRef)}>{t('section.ref.deleted')}</option>
          )}
        </select>
      </label>

      <NumberField
        label={axisName ?? t('mesh.cut.offset')}
        testId="mirror-offset"
        value={plane?.offset ?? m.mirrorOffset}
        step={0.1}
        min={-1e6}
        kind="length"
        disabled={busy || !plane}
        onCommit={m.setMirrorOffset}
        hint={axisName ? t('mesh.cut.offset.hint.axis', { axis: axisName }) : t('mesh.cut.offset.hint.element')}
      />

      {symmetric && (
        <div className="field">
          <span>{t('mesh.cut.keep')}</span>
          <div className="moderow" role="radiogroup" aria-label={t('mesh.cut.keep.label')}>
            {(['plus', 'minus'] as const).map((k) => (
              <button
                key={k}
                role="radio"
                aria-checked={m.mirrorKeep === k}
                className={m.mirrorKeep === k ? 'on' : undefined}
                data-test={`mirror-keep-${k}`}
                disabled={busy}
                onClick={() => m.setMirrorKeep(k)}
                title={t(`mesh.mirror.keep.${k}.title`)}
              >
                {sideWords(t, k, axisName)}
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        className="primary block"
        data-test="mirror-scan"
        data-confirm={1}
        disabled={!ready || busy || !plane}
        onClick={onMirror}
      >
        {m.editing ? (
          <>
            <span className="spinner" />
            {t('mesh.mirror.mirroring')}
          </>
        ) : symmetric ? (
          t('mesh.mirror.run.symmetric')
        ) : (
          t('mesh.mirror.run')
        )}
      </button>
      {!plane && <p className="hint">{t('mesh.mirror.choose')}</p>}
      {plane && ready && (
        <p className="hint" data-test="mirror-hint">
          {symmetric ? t('mesh.mirror.hint.symmetric') : t('mesh.mirror.hint.whole')}
        </p>
      )}
    </div>
  )
}
