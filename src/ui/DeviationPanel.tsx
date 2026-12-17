// SPDX-License-Identifier: AGPL-3.0-only
// The deviation faceplate. What the scan is measured against comes first,
// because it decides how much setup there is: a reference part has to be loaded
// and best-fitted here — neither model belongs in a top bar shared with the
// other workspaces — while a fitted element needs only to be chosen. Everything
// below the two is the same, because the map they produce is the same map.

import { useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { MIN_LOCAL_POINTS } from '../core/deviation/align'
import {
  deflectionSmoothing,
  MAX_DEFLECTION_SCALE,
  MAX_DEFLECTION_SMOOTHING,
  MIN_DEFLECTION_SCALE,
  MIN_DEFLECTION_SMOOTHING,
} from '../core/deviation/deflection'
import { DEFAULT_MAP_FACING_DEG } from '../core/deviation/deviation'
import { MAX_PREDEFORM_SCALE, MIN_PREDEFORM_SCALE, suggestPreDeformEdge } from '../core/deviation/preDeform'
import { REFERENCE_ACCEPT } from '../core/formats'
import { mapHeld, useDeviation, type DeviationSource } from '../state/deviationStore'
import { useMark } from '../state/markStore'
import { useStore } from '../state/store'
import { usePreDeformPreview } from '../state/preDeformPreviewStore'
import { CLOUD_REFUSAL } from '../core/capabilities'
import { targetFitOf } from '../app/useElementField'
import { usePulse } from '../app/useHints'
import { CopyButton } from './CopyButton'
import { formatSigned } from './format'
import { useLength } from '../app/useUnits'
import { lengthInputText } from '../core/units'
import { FoldSection } from './FoldSection'
import { Icon } from './icons'
import { InfoDot } from './InfoDot'
import { MarkTools } from './MarkTools'
import { OriginGroup } from './OriginGroup'
import { ModelSlot } from './ModelSlot'
import { NumberField } from './NumberField'
import { ProbeList } from './ProbeList'
import { ScaleControls } from './ScaleControls'
import { TargetSection } from './TargetSection'
import { VolumeSection } from './VolumeSection'
import { ExportMeshButton } from './ExportMeshButton'
import type { MeshFormat } from '../core/exportMesh'
import type { Vec3 } from '../core/types'
import { msg } from '../i18n'
import { useT } from '../i18n/react'

/** What the scan can be measured against, each named by the keys of its label and its tooltip. */
const SOURCES = [
  { id: 'reference', label: 'deviation.source.reference', title: 'deviation.source.reference.title' },
  { id: 'element', label: 'deviation.source.element', title: 'deviation.source.element.title' },
] as const satisfies readonly { id: DeviationSource; label: string; title: string }[]

export function DeviationPanel({
  onOpenScan,
  onOpenNominal,
  onAlign,
  onStopAlign,
  onPickPoints,
  onMeasure,
  onMapFacing,
  onStartMarking,
  onStopMarking,
  onClearMarking,
  onLocalFit,
  onRevertLocal,
  onSelectTarget,
  onScopeChange,
  onScopeDone,
  onScopeClear,
  onGoToMeasure,
  onCopy,
  onExportMesh,
  onMeasureVolume,
  onPreDeformPlan,
  onExportPreDeform,
  onPreviewPreDeform,
  onUpdatePreDeform,
  onFrame,
}: {
  onOpenScan: (file: File) => void
  onOpenNominal: (file: File) => void
  onAlign: () => void
  /** Stop the fit that is running, wherever it has got to. */
  onStopAlign: () => void
  onPickPoints: () => void
  onMeasure: () => void
  /** Set the reference map's facing limit — it decides which surface each
   *  point is measured against, so the map is measured again under it. */
  onMapFacing: (deg: number | null) => void
  /** Bring the marking tools out, and put them away again. */
  onStartMarking: () => void
  onStopMarking: () => void
  onClearMarking: () => void
  /** Refine the fit on the marked surface only. */
  onLocalFit: () => void
  onRevertLocal: () => void
  /** Measure against this element — the material side is detected as it is
   *  chosen, so this cannot be a plain store setter. */
  onSelectTarget: (id: number | null) => void
  /** Whole scan or a hand-marked region — switching to the marked scope opens
   *  the marking tools. */
  onScopeChange: (scope: 'all' | 'marked') => void
  /** Tools away, region kept. */
  onScopeDone: () => void
  /** Region rubbed out, tools stay out. */
  onScopeClear: () => void
  /** Over to the workspace where elements are made, for a panel that has none
   *  to offer yet. */
  onGoToMeasure: () => void
  onCopy: () => void
  /** Save the scan as an STL in the pose it is currently shown in — here, that
   *  means with the best fit onto the reference baked in. */
  onExportMesh: (format: MeshFormat) => void
  /** Measure the deviation as volumes under the alignment in hand. */
  onMeasureVolume: () => void
  /** How many triangles the reference has once cut to this longest edge. */
  onPreDeformPlan: (maxEdge: number) => Promise<{ triangles: number; capped: boolean; longest: number }>
  /** Save the reference moved against the deformation as an STL. */
  onExportPreDeform: () => void
  /** Open the second viewport with the pre-deformed model, or put it away. */
  onPreviewPreDeform: () => void
  /** Work the model in the second viewport out again from the settings now. */
  onUpdatePreDeform: () => void
  /** Frame a box of the reference's frame in the viewport. */
  onFrame: (min: Vec3, max: Vec3) => void
}) {
  const t = useT()
  const scanName = useStore((s) => s.fileName)
  const scanTriangles = useStore((s) => s.triangleCount)
  const scanBusy = useStore((s) => s.busy)
  const scanIsCloud = useStore((s) => s.scanIsCloud)
  // Only the slice this panel actually reads: the store is also written on
  // every map repaint and probe, and re-rendering the whole panel for fields
  // it never shows would be paid on every one of them.
  // Every length here is held in millimetres and shown in the units shown.
  const len = useLength()
  const setting = (mm: number): string => `${lengthInputText(mm, len.units)} ${len.word()}`
  const d = useDeviation(
    useShallow((s) => ({
      align: s.align,
      alignMessage: s.alignMessage,
      alignStatus: s.alignStatus,
      alignStopping: s.alignStopping,
      animate: s.animate,
      animScale: s.animScale,
      preEdge: s.preEdge,
      deflectSmoothing: s.deflectSmoothing,
      setDeflectSmoothing: s.setDeflectSmoothing,
      preScale: s.preScale,
      setPreEdge: s.setPreEdge,
      setPreScale: s.setPreScale,
      bands: s.bands,
      clearProbes: s.clearProbes,
      elementStatus: s.elementStatus,
      flipTargetSide: s.flipTargetSide,
      globalAlign: s.globalAlign,
      localMaxDistance: s.localMaxDistance,
      mapFacingDeg: s.mapFacingDeg,
      mapStatus: s.mapStatus,
      marking: s.marking,
      maxDistance: s.maxDistance,
      nominalBusy: s.nominalBusy,
      nominalName: s.nominalName,
      nominalStep: s.nominalStep,
      nominalTriangles: s.nominalTriangles,
      probes: s.probes,
      range: s.range,
      rangeLow: s.rangeLow,
      removeProbe: s.removeProbe,
      scopeCount: s.scopeCount,
      targetScope: s.targetScope,
      setAnimate: s.setAnimate,
      setAnimScale: s.setAnimScale,
      setBands: s.setBands,
      setLocalMaxDistance: s.setLocalMaxDistance,
      setMaxDistance: s.setMaxDistance,
      setRange: s.setRange,
      setRangeEnds: s.setRangeEnds,
      setRangeLinked: s.setRangeLinked,
      setShowElement: s.setShowElement,
      setShowHistogram: s.setShowHistogram,
      setSource: s.setSource,
      setTargetFacing: s.setTargetFacing,
      setTolerance: s.setTolerance,
      showElement: s.showElement,
      showHistogram: s.showHistogram,
      showScan: s.showScan,
      source: s.source,
      stats: s.stats,
      targetFacingDeg: s.targetFacingDeg,
      targetId: s.targetId,
      targetSide: s.targetSide,
      tolerance: s.tolerance,
    })),
  )
  const markCount = useMark((s) => s.count)
  const elements = useStore((s) => s.elements)
  const pulseAlign = usePulse('align-auto')
  const pulseMeasure = usePulse('measure-deviation')
  // The pre-deformed export: the count beside the density slider is the
  // reference's triangles once cut, worked out exactly in the worker, so it is
  // asked for when the slider has been still a moment rather than at each step.
  const modelSize = useStore((s) => s.modelSize)
  const suggestedEdge = suggestPreDeformEdge(2 * modelSize)
  const preEdge = d.preEdge ?? suggestedEdge
  const smoothing = deflectionSmoothing(d.deflectSmoothing, 2 * modelSize)
  const [prePlan, setPrePlan] = useState<{ triangles: number; capped: boolean; longest: number } | null>(null)
  const preActive = d.source === 'reference' && d.alignStatus === 'done' && d.mapStatus === 'ready'
  const previewOpen = usePreDeformPreview((s) => s.open)
  const previewStatus = usePreDeformPreview((s) => s.status)
  const previewBasis = usePreDeformPreview((s) => s.basis)
  const previewInfo = usePreDeformPreview((s) => s.info)
  // The model in the second viewport was worked out from other settings than
  // these: the Update key is the way to bring it up to date.
  const previewStale =
    previewOpen &&
    previewBasis !== null &&
    (previewBasis.align !== d.align ||
      previewBasis.scale !== d.preScale ||
      previewBasis.maxEdge !== preEdge ||
      previewBasis.smoothing !== smoothing ||
      previewBasis.maxDistance !== d.maxDistance)
  useEffect(() => {
    if (!preActive) return
    let stale = false
    const timer = setTimeout(() => {
      onPreDeformPlan(preEdge).then(
        (plan) => !stale && setPrePlan(plan),
        () => !stale && setPrePlan(null),
      )
    }, 250)
    return () => {
      stale = true
      clearTimeout(timer)
    }
    // The plan follows the edge and the reference; the callback is the
    // session's and does not change with either.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preActive, preEdge, d.nominalName, d.nominalTriangles])

  const onElement = d.source === 'element'
  // The colour scale's two ends, linked — symmetric about zero — until they
  // are set apart.
  const linked = d.rangeLow === null
  const low = d.rangeLow ?? -d.range
  const busy = scanBusy || d.nominalBusy || d.alignStatus === 'running' || d.mapStatus === 'running'
  const ready = Boolean(scanName && d.nominalName)
  const aligned = d.alignStatus === 'done' && d.align !== null
  // Whichever map this panel is reading. The two are held side by side, so the
  // scale, the figures and the pins below follow the source rather than
  // whichever was measured last.
  const hasMap = mapHeld(d)
  const target = targetFitOf(elements, d.targetId)

  // A fit that lands far from the surface, or that had a near-tie for the best
  // starting pose, is worth saying out loud — it is the one case where the
  // automatic match quietly produces a wrong-looking map.
  const suspect = aligned && d.align!.source !== 'local' && (d.align!.ambiguous || d.align!.rms > 1)
  const enough = markCount >= MIN_LOCAL_POINTS
  // While the marking tools are out they own the workflow, so everything that
  // belongs to another step fades back — loading models, the global fit, and
  // reading the map are all things to do before or after, not during. Faded
  // rather than disabled, and back to full strength under the pointer: none of
  // it stops working, it just stops competing for attention.
  const aside = d.marking ? 'group muted' : 'group' // i18n-ok: class names

  return (
    <aside className="panel">
      <div className={aside}>
        <div className="sec-head">
          {t('deviation.against')}
          <InfoDot title={t('deviation.against.info.title')}>
            <p>{t('deviation.against.info.same')}</p>
            <p>{t.rich('deviation.against.info.reference')}</p>
            <p>{t.rich('deviation.against.info.element')}</p>
          </InfoDot>
        </div>
        <div className="sourcerow">
          {SOURCES.map((s) => (
            <button
              key={s.id}
              data-test={`source-${s.id}`}
              className={d.source === s.id ? 'on' : undefined}
              title={t(s.title)}
              disabled={busy}
              onClick={() => d.setSource(s.id)}
            >
              {t(s.label)}
            </button>
          ))}
        </div>
      </div>

      <div className={aside}>
        <div className="sec-head">
          {t(onElement ? 'deviation.model' : 'deviation.models')}
          <InfoDot title={t(onElement ? 'deviation.model.info.title' : 'deviation.models.info.title')}>
            {onElement ? (
              <p>{t.rich('deviation.model.info')}</p>
            ) : (
              <>
                <p>{t('deviation.models.info.both')}</p>
                <p>{t.rich('deviation.models.info.formats')}</p>
              </>
            )}
          </InfoDot>
        </div>
        <ModelSlot
          role="Scan"
          name={scanName}
          detail={t('count.triangles', { n: scanTriangles })}
          dotColor="#8b9099"
          busy={busy}
          onOpen={onOpenScan}
        />
        {!onElement && (
          <ModelSlot
            role="Reference"
            name={d.nominalName}
            detail={
              d.nominalStep
                ? t('deviation.reference.detail.step', { n: d.nominalTriangles, tolerance: setting(d.nominalStep.surfaceDeviation) })
                : t('count.triangles', { n: d.nominalTriangles })
            }
            dotColor="#7f8ba0"
            busy={busy}
            accept={REFERENCE_ACCEPT}
            formats={t('deviation.reference.formats')}
            onOpen={onOpenNominal}
          />
        )}
        {/* The coordinate planes and axes, shown or put away here as in
            the other workspaces' lists. */}
        {scanName && <OriginGroup />}
      </div>

      {onElement && (
        /* Not `aside`: in element mode the marking tools live inside this very
           section, so it stays at full strength while they are out. */
        <TargetSection
          className="group"
          elements={elements}
          targetId={d.targetId}
          target={target}
          side={d.targetSide}
          shown={d.showElement}
          disabled={!scanName || busy}
          scope={d.targetScope}
          scopeMarking={d.marking}
          scopeCount={d.scopeCount}
          markCount={markCount}
          onSelect={onSelectTarget}
          onShown={d.setShowElement}
          onFlip={d.flipTargetSide}
          onScope={onScopeChange}
          onScopeDone={onScopeDone}
          onScopeClear={onScopeClear}
          onGoToMeasure={onGoToMeasure}
        />
      )}

      {!onElement && (
      <div className={aside}>
        <div className="sec-head">
          {t('deviation.fit')}
          <InfoDot title={t('deviation.fit')}>
            <p>{t('deviation.fit.info.what')}</p>
            <p>{t.rich('deviation.fit.info.how')}</p>
          </InfoDot>
        </div>
        <button
          className={pulseAlign ? 'primary block pulse' : 'primary block'}
          data-test="align-auto"
          data-confirm={d.globalAlign ? undefined : 1}
          disabled={!ready || busy}
          onClick={onAlign}
        >
          {d.alignStatus === 'running' ? (
            <>
              <span className="spinner" />
              {t('deviation.fit.aligning')}
            </>
          ) : (
            t('deviation.fit.auto')
          )}
        </button>
        {/* A fit can run for a minute on a large reference, and the answer is
            sometimes visibly wrong long before it finishes. Stopping leaves
            everything as it was — see alignStopped. While the fine fit's tools
            are out the stop belongs beside *that* button instead, so there is
            never a pair of them to choose between. */}
        {d.alignStatus === 'running' && !d.marking ? (
          <button
            className="block"
            data-test="align-stop"
            disabled={d.alignStopping}
            title={t('deviation.fit.stop.title')}
            onClick={onStopAlign}
          >
            {t(d.alignStopping ? 'split.stopping' : 'deviation.fit.stop')}
          </button>
        ) : (
          <button
            className="block"
            data-test="align-points"
            disabled={!ready || busy || scanIsCloud}
            title={scanIsCloud ? CLOUD_REFUSAL : undefined}
            onClick={onPickPoints}
          >
            {t('deviation.fit.points')}
          </button>
        )}

        {d.alignMessage && <p className="alarmtext">{t.words(d.alignMessage)}</p>}

        {/* A reference modelled on the scan stands in the scan's own frame:
            no fit was run, which is worth saying since the map then shows
            the model's own offsets. */}
        {aligned && d.align!.source === 'built' && (
          <p className="hint" data-test="align-built">
            {t.rich('deviation.fit.built')}
          </p>
        )}
        {aligned && (
          <>
            {d.align!.underconstrained && (
              <p className="warnnote">{t('deviation.fit.underconstrained')}</p>
            )}
            {suspect && (
              <p className="alarmtext">
                {t(d.align!.ambiguous ? 'deviation.fit.ambiguous' : 'deviation.fit.far')}
              </p>
            )}
            {d.mapStatus !== 'ready' && (
              <button
                className={pulseMeasure ? 'primary block pulse' : 'primary block'}
                data-test="measure-deviation"
                data-confirm={2}
                disabled={busy}
                onClick={onMeasure}
              >
                {d.mapStatus === 'running' ? (
                  <>
                    <span className="spinner" />
                    {t('deviation.measuring')}
                  </>
                ) : (
                  t('deviation.measure')
                )}
              </button>
            )}
          </>
        )}
      </div>
      )}

      {!onElement && aligned && (
        <div className="group">
          <div className="sec-head">
            {t('deviation.local')}
            <InfoDot title={t('deviation.local')}>
              <p>{t('deviation.local.info.optional')}</p>
              <p>{t('deviation.local.info.why')}</p>
              <p>{t('deviation.local.info.only')}</p>
            </InfoDot>
          </div>

          {!d.marking ? (
            <button
              className="block"
              data-test="local-start"
              disabled={busy}
              onClick={onStartMarking}
            >
              {t('deviation.local.start')}
            </button>
          ) : (
            <>
              {!d.showScan && (
                <p className="warnnote">{t.rich('deviation.local.scanHidden')}</p>
              )}
              <MarkTools
                escapeNote={msg('deviation.local.escape')}
                onClear={onClearMarking}
              />

              <NumberField
                label={t('deviation.maxDistance')}
                testId="local-max-distance"
                value={d.localMaxDistance}
                step={0.1}
                min={0.0001}
                kind="length"
                onCommit={d.setLocalMaxDistance}
                hint={
                  <>
                    <p>{t('deviation.local.maxDistance.what')}</p>
                    <p>{t('deviation.local.maxDistance.tight', { units: len.units })}</p>
                  </>
                }
              />

              <button
                className="primary block"
                data-test="local-fit"
                data-confirm={1}
                disabled={busy || !enough}
                onClick={onLocalFit}
              >
                {d.alignStatus === 'running' ? (
                  <>
                    <span className="spinner" />
                    {t('deviation.local.fitting')}
                  </>
                ) : (
                  t('deviation.local.fit')
                )}
              </button>
              {d.alignStatus === 'running' && (
                <button
                  className="block"
                  data-test="local-stop"
                  disabled={d.alignStopping}
                  title={t('deviation.local.stop.title')}
                  onClick={onStopAlign}
                >
                  {t(d.alignStopping ? 'split.stopping' : 'deviation.local.stop')}
                </button>
              )}
              {!enough && (
                <p className="hint">{t('deviation.local.need', { min: MIN_LOCAL_POINTS })}</p>
              )}
              <button
                className="block"
                data-test="mark-done"
                title={t('deviation.local.done.title')}
                onClick={onStopMarking}
              >
                {t('deviation.mark.putAway')}
              </button>
            </>
          )}

          {d.globalAlign && d.align!.source === 'local' && (
            <button
              className="block"
              data-test="local-revert"
              disabled={busy}
              onClick={onRevertLocal}
            >
              {t('deviation.local.revert')}
            </button>
          )}
        </div>
      )}

      {hasMap && (
        <>
          <div className={aside}>
            <div className="sec-head">
              {t('deviation.scale')}
              <InfoDot title={t('deviation.scale')}>
                <p>{t.rich('deviation.scale.info.how')}</p>
                <p>{t.rich('deviation.scale.info.linked')}</p>
                <p>{t.rich('deviation.scale.info.sign')}</p>
                <p>{t.rich('deviation.scale.info.slider', { units: len.units, unit: len.word() })}</p>
                <p>{t('deviation.scale.info.show')}</p>
              </InfoDot>
            </div>
            {linked && (
              <input
                className="slider"
                type="range"
                data-test="range-slider"
                min={Math.log10(len.toDisplay(10 ** -3))}
                max={Math.log10(len.toDisplay(10 ** 1.4))}
                step={0.01}
                // Logarithmic: a scale that has to serve both a 0.02 mm print and
                // a 5 mm warp cannot be linear without one end being unusable. It
                // runs in the units shown, so it settles on figures round in them.
                value={Math.log10(len.toDisplay(d.range))}
                onChange={(e) => d.setRange(len.fromDisplay(Number((10 ** Number(e.target.value)).toPrecision(2))))}
              />
            )}
            <div className={'scaleends' + (linked ? ' linked' : '')}>
              <div className="scaleends-fields">
                <NumberField
                  label={t('deviation.scale.max')}
                  testId="range-value"
                  value={d.range}
                  step={0.01}
                  min={linked ? 0.0001 : -Infinity}
                  kind="length"
                  // Linked, a figure typed at either end is the half-width.
                  onCommit={(v) => (linked ? d.setRange(Math.abs(v)) : d.setRangeEnds(low, v))}
                />
                <NumberField
                  label={t('deviation.scale.min')}
                  testId="range-low"
                  value={low}
                  step={0.01}
                  min={-Infinity}
                  kind="length"
                  onCommit={(v) => (linked ? d.setRange(Math.abs(v)) : d.setRangeEnds(v, d.range))}
                />
              </div>
              <button
                type="button"
                className={'linkkey' + (linked ? ' on' : '')}
                data-test="range-link"
                aria-pressed={linked}
                title={
                  t(linked ? 'deviation.scale.link.linked' : 'deviation.scale.link.apart')
                }
                onClick={() => d.setRangeLinked(!linked)}
              >
                <Icon name={linked ? 'link' : 'unlink'} size={16} />
              </button>
            </div>
            <ScaleControls
              bands={d.bands}
              onBands={d.setBands}
              showHistogram={d.showHistogram}
              onShowHistogram={d.setShowHistogram}
              histogramTestId="toggle-histogram"
            />
            {/* Showing the elements belongs to the Element section rather than
                here: they are on the part from the moment this workspace opens,
                which is before there is any colour scale to put a switch on.
                The scan and the reference are the view bar's Scan and
                Reference keys. */}
          </div>

          <div className={aside}>
            <div className="sec-head">{t('deviation.counts')}</div>
            <NumberField
              label={t('deviation.maxDistance')}
              testId="max-distance"
              value={d.maxDistance}
              step={0.1}
              min={0.0001}
              kind="length"
              onCommit={d.setMaxDistance}
              hint={
                onElement ? (
                  <>
                    <p>{t('deviation.maxDistance.element.what')}</p>
                    <p>{t('deviation.maxDistance.element.beyond')}</p>
                    <p>{t.rich('deviation.maxDistance.element.display')}</p>
                  </>
                ) : (
                  <>
                    <p>{t('deviation.maxDistance.reference.what')}</p>
                    <p>{t('deviation.maxDistance.reference.beyond')}</p>
                    <p>{t('deviation.maxDistance.reference.display')}</p>
                  </>
                )
              }
            />
            {onElement && (
              <>
                <label className="checkrow">
                  <input
                    type="checkbox"
                    data-test="toggle-facing"
                    checked={d.targetFacingDeg !== null}
                    onChange={(e) => d.setTargetFacing(e.target.checked ? 60 : null)}
                  />
                  <span>{t('deviation.facing.element')}</span>
                  <InfoDot title={t('deviation.facing.element')}>
                    <p>{t('deviation.facing.element.info.plate', { units: len.units, unit: len.word() })}</p>
                    <p>{t('deviation.facing.element.info.on')}</p>
                  </InfoDot>
                </label>
                {d.targetFacingDeg !== null && (
                  <NumberField
                    label={t('deviation.facing.normals')}
                    testId="facing-deg"
                    value={d.targetFacingDeg}
                    step={5}
                    min={1}
                    unit="°"
                    onCommit={(v) => d.setTargetFacing(v)}
                    hint={t('deviation.facing.element.hint')}
                  />
                )}
              </>
            )}
            {!onElement && (
              <>
                <label className="checkrow">
                  <input
                    type="checkbox"
                    data-test="toggle-map-facing"
                    disabled={busy}
                    checked={d.mapFacingDeg !== null}
                    onChange={(e) => onMapFacing(e.target.checked ? DEFAULT_MAP_FACING_DEG : null)}
                  />
                  <span>{t('deviation.facing.reference')}</span>
                  <InfoDot title={t('deviation.facing.reference')}>
                    <p>{t('deviation.facing.reference.info.why')}</p>
                    <p>{t('deviation.facing.reference.info.on')}</p>
                    <p>{t('deviation.facing.reference.info.else')}</p>
                  </InfoDot>
                </label>
                {d.mapFacingDeg !== null && (
                  <NumberField
                    label={t('deviation.facing.normals')}
                    testId="map-facing-deg"
                    value={d.mapFacingDeg}
                    step={5}
                    min={1}
                    unit="°"
                    disabled={busy}
                    onCommit={(v) => onMapFacing(v)}
                    hint={t('deviation.facing.reference.hint')}
                  />
                )}
              </>
            )}
            <NumberField
              label={t('deviation.tolerance')}
              value={d.tolerance}
              step={0.01}
              min={0.0001}
              kind="length"
              onCommit={d.setTolerance}
              hint={
                <>
                  <p>{t.rich('deviation.tolerance.hint.band', { tolerance: setting(d.tolerance) })}</p>
                  <p>{t('deviation.tolerance.hint.tally')}</p>
                </>
              }
            />
          </div>

          <ProbeList
            className={aside}
            probes={d.probes}
            rowTestId="probe-row"
            format={(v) => formatSigned(v, len.units)}
            onRemove={d.removeProbe}
            onClear={d.clearProbes}
          />
        </>
      )}

      {/* The tools most people never need, folded away at the foot of the
          panel under everything that reads the map. */}
      {!onElement && aligned && <VolumeSection className={aside} onMeasure={onMeasureVolume} onFrame={onFrame} />}
      {hasMap && (
          <FoldSection
            id="deformation"
            icon="deform"
            title={t('deviation.deform')}
            className={aside}
            tally={d.animate ? t('deviation.deform.playing') : undefined}
            info={
              <InfoDot title={t('deviation.deform.info.title')}>
                <p>{t.rich('deviation.deform.info.plays')}</p>
                <p>{t(onElement ? 'deviation.deform.info.along.element' : 'deviation.deform.info.along.reference')}</p>
                <p>{t.rich('deviation.deform.info.smoothed')}</p>
                <p>{t.rich('deviation.deform.info.scale')}</p>
                <p>{t('deviation.deform.info.picture')}</p>
              </InfoDot>
            }
          >
            <button
              className={d.animate ? 'block on' : 'block'}
              data-test="animate-deformation"
              // The marking tools work on the scan where it is; the motion
              // waits until they are put away.
              disabled={d.marking}
              onClick={() => d.setAnimate(!d.animate)}
            >
              {t(d.animate ? 'deviation.deform.stop' : 'deviation.deform.animate')}
            </button>
            <input
              className="slider"
              type="range"
              data-test="anim-scale-slider"
              min={Math.log10(MIN_DEFLECTION_SCALE)}
              max={3}
              step={0.01}
              // Logarithmic for the same reason as the colour range: a warp of
              // millimetres wants a few times, a print true to hundredths wants
              // hundreds.
              value={Math.log10(d.animScale)}
              onChange={(e) => d.setAnimScale(Number((10 ** Number(e.target.value)).toPrecision(2)))}
            />
            <NumberField
              label={t('deviation.deform.scale')}
              testId="anim-scale"
              value={d.animScale}
              step={1}
              min={MIN_DEFLECTION_SCALE}
              unit="×"
              onCommit={(v) => d.setAnimScale(Math.min(v, MAX_DEFLECTION_SCALE))}
              hint={t('deviation.deform.scale.hint', { units: len.units, unit: len.word() })}
            />
            <input
              className="slider"
              type="range"
              data-test="smoothing-slider"
              min={Math.log10(MIN_DEFLECTION_SMOOTHING * 2 * modelSize)}
              max={Math.log10(MAX_DEFLECTION_SMOOTHING * 2 * modelSize)}
              step={0.01}
              // Logarithmic: from the grain of the scan to a fifth of the part,
              // which is most of the way to one number for the whole of it.
              value={Math.log10(smoothing)}
              onChange={(e) => d.setDeflectSmoothing(Number((10 ** Number(e.target.value)).toPrecision(3)))}
            />
            <NumberField
              label={t('deviation.deform.smoothing')}
              testId="deflect-smoothing"
              value={Number(smoothing.toPrecision(3))}
              step={0.1}
              min={MIN_DEFLECTION_SMOOTHING * 2 * modelSize}
              kind="length"
              onCommit={(v) => d.setDeflectSmoothing(v)}
              hint={t('deviation.deform.smoothing.hint')}
            />
            {preActive && (
              <>
                <div className="sec-head">
                  {t('deviation.pre')}
                  <InfoDot title={t('deviation.pre.info.title')}>
                    <p>{t('deviation.pre.info.saves')}</p>
                    <p>{t.rich('deviation.pre.info.vertex')}</p>
                    <p>{t.rich('deviation.pre.info.cut')}</p>
                    <p>{t('deviation.pre.info.counts')}</p>
                  </InfoDot>
                </div>
                <NumberField
                  label={t('deviation.pre.correction')}
                  testId="pre-scale"
                  value={d.preScale}
                  step={0.1}
                  min={MIN_PREDEFORM_SCALE}
                  unit="×"
                  onCommit={(v) => d.setPreScale(Math.min(v, MAX_PREDEFORM_SCALE))}
                  hint={t('deviation.pre.correction.hint')}
                />
                <input
                  className="slider"
                  type="range"
                  data-test="pre-edge-slider"
                  min={Math.log10(suggestedEdge / 20)}
                  max={Math.log10(suggestedEdge * 20)}
                  step={0.01}
                  // Logarithmic: from a twentieth of the suggested edge, which
                  // is a file of hundreds of times the triangles, to twenty
                  // times it, which hardly cuts the model at all.
                  value={Math.log10(preEdge)}
                  onChange={(e) => d.setPreEdge(Number((10 ** Number(e.target.value)).toPrecision(3)))}
                />
                <NumberField
                  label={t('deviation.pre.edge')}
                  testId="pre-edge"
                  value={preEdge}
                  step={0.1}
                  min={suggestedEdge / 100}
                  kind="length"
                  onCommit={(v) => d.setPreEdge(v)}
                  hint={t('deviation.pre.edge.hint')}
                />
                <p className="hint" data-test="pre-triangles">
                  {!prePlan
                    ? t('deviation.pre.counting')
                    : prePlan.capped
                      ? t('deviation.pre.triangles.capped', { n: prePlan.triangles, longest: len.fmt(prePlan.longest, 3) })
                      : t('count.triangles', { n: prePlan.triangles })}
                </p>
                <button
                  className={previewOpen ? 'block on' : 'block'}
                  data-test="preview-predeformed"
                  disabled={busy || d.marking || (!previewOpen && previewStatus === 'running')}
                  onClick={onPreviewPreDeform}
                  title={t('deviation.pre.preview.title')}
                >
                  {t(previewOpen ? 'deviation.pre.preview.hide' : 'deviation.pre.preview')}
                </button>
                {previewOpen && (
                  <>
                    <button
                      className="block"
                      data-test="update-predeformed"
                      disabled={busy || d.marking || previewStatus === 'running'}
                      onClick={onUpdatePreDeform}
                      title={t('deviation.pre.update.title')}
                    >
                      {t(previewStatus === 'running' ? 'deviation.pre.working' : 'deviation.pre.update')}
                    </button>
                    {previewInfo && (
                      <p className="hint" data-test="preview-info">
                        {[
                          previewInfo.capped
                            ? t('deviation.pre.info.triangles.capped', { n: previewInfo.triangles, longest: len.fmt(previewInfo.longest, 3) })
                            : t('deviation.pre.info.triangles', { n: previewInfo.triangles }),
                          t('deviation.pre.info.moved', { move: len.fmt(previewInfo.maxMove, 3) }),
                          ...(previewInfo.unmoved > 0 ? [t('deviation.pre.info.unmoved', { n: previewInfo.unmoved })] : []),
                          ...(previewStale ? [t('deviation.pre.info.stale')] : []),
                        ].join(' ')}
                      </p>
                    )}
                  </>
                )}
                <button className="block" data-test="export-predeformed" disabled={busy || d.marking} onClick={onExportPreDeform}>
                  {t('deviation.pre.export')}
                </button>
              </>
            )}
            {d.animate && !d.showScan && (
              <p className="hint">{t.rich('deviation.deform.scanHidden')}</p>
            )}
          </FoldSection>
      )}

      {scanName && (
        <div className={'tailrow' + (d.marking ? ' muted' : '')}>
          <div className="divider" />
          {hasMap && (
            // Its figures are the map in hand's and its settings the new ones'
            // until the map being measured lands.
            <CopyButton className="block" label={t('deviation.copyReport')} disabled={onElement && d.elementStatus === 'running'} onCopy={onCopy} />
          )}
          <ExportMeshButton
            block
            testId="export-mesh"
            disabled={scanBusy || scanIsCloud}
            onExport={onExportMesh}
            title={
              scanIsCloud
                ? CLOUD_REFUSAL
                : t(onElement ? 'deviation.exportMesh.title.element' : 'deviation.exportMesh.title.reference')
            }
          />
        </div>
      )}
    </aside>
  )
}
