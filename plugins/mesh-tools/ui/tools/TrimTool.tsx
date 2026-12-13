// SPDX-License-Identifier: AGPL-3.0-only
// Trim to scan: a solid trimmed where the scan breaks off, the piece kept
// and handed on.

import { useShallow } from 'zustand/react/shallow'
import { useSolids } from '../../../../src/app/solids'
import { useLength } from '../../../../src/app/useUnits'
import { useMark } from '../../../../src/state/markStore'
import { useStore } from '../../../../src/state/store'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { MarkTools } from '../../../../src/ui/MarkTools'
import { NumberField } from '../../../../src/ui/NumberField'
import { ExportMeshButton } from '../../../../src/ui/ExportMeshButton'
import type { MeshFormat } from '../../../../src/core/exportMesh'
import { booleanSolids, elementSolidsKey } from '../../app/booleanSolids'
import { DEFAULT_BREAK_DEPTH } from '../../core/breakSurface'
import { trimStale, useMeshTools } from '../../state/meshStore'
import { typedLen } from '../meshFormat'
import { useT } from '../../useT'
import { useState } from 'react'

export function TrimTool({
  ready,
  busy,
  onTrim,
  onExport,
  onClear,
}: {
  ready: boolean
  busy: boolean
  onTrim: () => void
  onExport: (format: MeshFormat) => void
  onClear: () => void
}) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it, the cut preview's while its offset is dragged.
  const m = useMeshTools(
    useShallow((s) => ({
      findTrimBreakAgain: s.findTrimBreakAgain,
      setTrimDepth: s.setTrimDepth,
      setTrimFlip: s.setTrimFlip,
      setTrimOffset: s.setTrimOffset,
      setTrimSolid: s.setTrimSolid,
      trimBreak: s.trimBreak,
      trimBreakError: s.trimBreakError,
      trimDepth: s.trimDepth,
      trimFlip: s.trimFlip,
      trimMade: s.trimMade,
      trimMessage: s.trimMessage,
      trimOffset: s.trimOffset,
      trimSolid: s.trimSolid,
      trimStatus: s.trimStatus,
      trimView: s.trimView,
    })),
  )
  const t = useT()
  const stale = useMeshTools(trimStale)
  const marked = useMark((s) => s.count)
  const bySource = useSolids((s) => s.bySource)
  // Followed so the list is redrawn when a measured solid comes, goes or
  // changes; read whole below.
  useStore((s) => elementSolidsKey(s.elements))
  // Open from the start when the depth is not what it starts at.
  const [advanced, setAdvanced] = useState(m.trimDepth !== DEFAULT_BREAK_DEPTH)
  const solids = booleanSolids(bySource)
  const solid = solids.find((x) => x.key === m.trimSolid) ?? null
  const made = m.trimMade
  const onPiece = made !== null && m.trimView !== 'break'
  const found = m.trimBreak
  const running = m.trimStatus === 'running'
  const len = useLength()
  // Sentences that name a small length in words are written for the unit shown.
  const units = len.units

  return (
    <>
      <div className="group" data-test="trim-tool">
        <div className="sec-head">
          {t('mesh.trim.title')}
          <InfoDot title={t('mesh.trim.info.title')}>
            <p>{t('mesh.trim.info.what', { units })}</p>
            <p>{t.rich('mesh.trim.info.break')}</p>
            <p>{t.rich('mesh.trim.info.cut')}</p>
            <p>{t.rich('mesh.trim.info.offset', { units })}</p>
          </InfoDot>
        </div>

        {solids.length > 0 && (
          <div className="boolean-solids" role="radiogroup" aria-label={t('mesh.trim.solids.label')} data-test="trim-solids">
            {solids.map((x) => (
              <label key={x.key} className="checkrow" data-test="trim-solid" data-key={x.key}>
                <input type="radio" name="trim-solid" checked={m.trimSolid === x.key} disabled={busy} onChange={() => m.setTrimSolid(x.key)} />
                <span>
                  {x.name} <i>· {t.words(x.source)}</i>
                </span>
              </label>
            ))}
          </div>
        )}
        {solids.length === 0 && (
          <p className="hint" data-test="trim-no-solid">
            {t('mesh.trim.noSolid', { units })}
          </p>
        )}
        {solids.length > 0 && !solid && (
          <p className="hint" data-test="trim-pick-hint">
            {t('mesh.trim.pick')}
          </p>
        )}

        {solid && !onPiece && (
          <>
            {found === null && m.trimBreakError === null && (
              <p className="hint" data-test="trim-finding">
                <span className="spinner" /> {t('mesh.trim.finding')}
              </p>
            )}
            {found && (
              <p className="hint" data-test="trim-break">
                {found.pieces > 1
                  ? t('mesh.trim.break.found.pieces', { area: len.area(found.area, 1), n: found.pieces })
                  : t('mesh.trim.break.found', { area: len.area(found.area, 1) })}
              </p>
            )}
            {m.trimBreakError && (
              <p className="warnnote" data-test="trim-break-error">
                ⚠ {t.words(m.trimBreakError)}
              </p>
            )}
            <MarkTools escapeNote={t('mesh.trim.escape')} onClear={onClear} />
            <button
              className="block"
              data-test="trim-find-again"
              disabled={busy}
              onClick={m.findTrimBreakAgain}
              title={t('mesh.trim.findAgain.title')}
            >
              {t('mesh.trim.findAgain')}
            </button>
          </>
        )}

        <NumberField
          label={t('mesh.trim.offset')}
          testId="trim-offset"
          value={m.trimOffset}
          step={0.05}
          min={0}
          kind="length"
          disabled={busy}
          onCommit={m.setTrimOffset}
          hint={t('mesh.trim.offset.hint', { units })}
        />

        <label className="checkrow" data-test="trim-flip">
          <input type="checkbox" checked={m.trimFlip} disabled={busy} onChange={(e) => m.setTrimFlip(e.target.checked)} />
          <span>{t('mesh.trim.flip')}</span>
        </label>

        <button
          className="chip"
          data-test="trim-advanced"
          aria-expanded={advanced}
          onClick={() => setAdvanced((on) => !on)}
          title={t('mesh.trim.advanced.title')}
        >
          {t('mesh.trim.advanced')}
        </button>
        {advanced && (
          <NumberField
            label={t('mesh.trim.depth')}
            testId="trim-depth"
            value={m.trimDepth}
            step={0.05}
            min={0.001}
            kind="length"
            disabled={busy}
            onCommit={m.setTrimDepth}
            hint={t('mesh.trim.depth.hint', { example: len.fmt(0.2, 1) })}
          />
        )}

        <button
          className="primary block"
          data-test="trim-run"
          data-confirm={1}
          disabled={!ready || busy || !solid || marked === 0}
          onClick={onTrim}
        >
          {running ? (
            <>
              <span className="spinner" />
              {t('mesh.trim.running')}
            </>
          ) : solid ? (
            t('mesh.trim.run.named', { name: solid.name })
          ) : (
            t('mesh.trim.run')
          )}
        </button>
        {m.trimMessage && (
          <p className="alarmtext" data-test="trim-error">
            {t.words(m.trimMessage)}
          </p>
        )}
      </div>

      {made && (
        <div className="group" data-test="trim-result">
          <div className="dro hero">
            <div className="dro-label">
              <span>{t('mesh.trim.result', { name: made.name })}</span>
              <span>{made.report.offset > 0 ? t('mesh.trim.result.offBreak', { offset: typedLen(made.report.offset, len.units) }) : t('mesh.trim.result.onBreak')}</span>
            </div>
            <div className="dro-window" data-test="trim-volume">
              <b>{len.vol(made.report.volume, 1, { bare: true })}</b>
              <span>{len.word(3).toUpperCase()}</span>
            </div>
            <div className="dro-note">
              {t(made.flip ? 'mesh.trim.result.of.flipped' : 'mesh.trim.result.of', { volume: len.vol(made.report.bodyVolume, 1) })}
            </div>
          </div>
          <div className="kv" data-test="trim-mating">
            <span className="name">{t('mesh.trim.mating')}</span>
            <b>{len.area(made.report.matingArea, 1)}</b>
          </div>
          {made.report.fit && (
            <div className="kv" data-test="trim-gap">
              <span className="name">
                {t('mesh.trim.gap')}
                <InfoDot title={t('mesh.trim.gap.info.title')}>
                  <p>
                    {made.report.slab / 2 === made.report.offset
                      ? t('mesh.trim.gap.info.what')
                      : t('mesh.trim.gap.info.what.thinnest', { units, thinnest: len.fmt(made.report.slab / 2, 2) })}
                  </p>
                  <p>
                    {t.rich('mesh.trim.gap.info.range', {
                      least: len.fmt(made.report.slab / 2 + made.report.fit.min, 3),
                      most: len.fmt(made.report.slab / 2 + made.report.fit.max, 3),
                    })}
                  </p>
                </InfoDot>
              </span>
              <b>
                {len.fmt(made.report.slab / 2 + made.report.fit.median, 3)}
                <span className="dim">
                  {' '}
                  · 90 % {len.fmt(made.report.slab / 2 + made.report.fit.p05, 3, { bare: true })}–{len.fmt(made.report.slab / 2 + made.report.fit.p95, 3, { bare: true })}
                </span>
              </b>
            </div>
          )}
          <div className="kv">
            <span className="name">{t('mesh.trim.break')}</span>
            <b>{len.area(made.report.break.area, 1)}</b>
          </div>
          {made.report.pieces > 1 && (
            <div className="kv">
              <span className="name">{t('mesh.trim.pieces')}</span>
              <b>{t('number.count', { n: made.report.pieces })}</b>
            </div>
          )}
          {stale && (
            <p className="hint" data-test="trim-stale">
              {t('mesh.trim.stale')}
            </p>
          )}
          <div className="divider" />
          <ExportMeshButton
            block
            testId="export-trimmed-mesh"
            disabled={busy}
            onExport={onExport}
            title={t('mesh.trim.export.title')}
          />
        </div>
      )}
    </>
  )
}
