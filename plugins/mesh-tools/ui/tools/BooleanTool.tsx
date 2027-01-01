// SPDX-License-Identifier: AGPL-3.0-only
// Boolean: the scan joined with, cut by or intersected with the solids the
// workspace has.

import { useSolids } from '../../../../src/app/solids'
import { useStore } from '../../../../src/state/store'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { booleanSolids, elementSolidsKey } from '../../app/booleanSolids'
import { openEdgesWords, type BooleanOp } from '../../core/boolean'
import { useMeshTools } from '../../state/meshStore'
import { useT } from '../../useT'

const BOOLEAN_OPS: readonly BooleanOp[] = ['subtract', 'add', 'intersect']

export function BooleanTool({ ready, busy, onBoolean }: { ready: boolean; busy: boolean; onBoolean: () => void }) {
  const op = useMeshTools((s) => s.boolOp)
  const setOp = useMeshTools((s) => s.setBoolOp)
  const chosen = useMeshTools((s) => s.boolSolids)
  const toggleSolid = useMeshTools((s) => s.toggleBoolSolid)
  const setSolids = useMeshTools((s) => s.setBoolSolids)
  const closed = useMeshTools((s) => s.boolClosed)
  const t = useT()
  const editing = useMeshTools((s) => s.editing)
  const bySource = useSolids((s) => s.bySource)
  // Followed so the list is redrawn when a measured solid comes, goes or
  // changes; read whole below.
  useStore((s) => elementSolidsKey(s.elements))
  const solids = booleanSolids(bySource)
  const inHand = solids.filter((x) => chosen.includes(x.key)).length
  const openEdges = closed === null ? null : openEdgesWords(closed)
  const open = openEdges !== null

  return (
    <div className="group" data-test="boolean-tool">
      <div className="sec-head">
        {t('mesh.boolean.name')}
        <InfoDot title={t('mesh.boolean.info.title')}>
          <p>{t.rich('mesh.boolean.info.what')}</p>
          <p>{t.rich('mesh.boolean.info.solids')}</p>
          <p>{t.rich('mesh.boolean.info.closed')}</p>
        </InfoDot>
      </div>

      <div className="moderow boolean-ops" role="radiogroup" aria-label={t('mesh.boolean.op')}>
        {BOOLEAN_OPS.map((id) => (
          <button
            key={id}
            role="radio"
            aria-checked={op === id}
            className={op === id ? 'on' : undefined}
            data-test={`boolean-${id}`}
            disabled={busy}
            title={t(`mesh.boolean.op.${id}.title`)}
            onClick={() => setOp(id)}
          >
            {t(`mesh.boolean.op.${id}`)}
          </button>
        ))}
      </div>

      {solids.length > 1 && (
        <div className="toolrow boolean-pick">
          <button
            data-test="boolean-select-all"
            disabled={busy || inHand === solids.length}
            title={t('mesh.boolean.selectAll.title')}
            onClick={() => setSolids(solids.map((x) => x.key))}
          >
            {t('mesh.boolean.selectAll')}
          </button>
          <button
            data-test="boolean-select-none"
            disabled={busy || inHand === 0}
            title={t('mesh.boolean.selectNone.title')}
            onClick={() => setSolids([])}
          >
            {t('mesh.boolean.selectNone')}
          </button>
        </div>
      )}
      {solids.length > 0 && (
        <div className="boolean-solids" role="group" aria-label={t('mesh.boolean.solids')} data-test="boolean-solids">
          {solids.map((x) => (
            <label key={x.key} className="checkrow" data-test="boolean-solid" data-key={x.key}>
              <input type="checkbox" checked={chosen.includes(x.key)} disabled={busy} onChange={() => toggleSolid(x.key)} />
              <span>
                {x.name} <i>· {t.words(x.source)}</i>
              </span>
            </label>
          ))}
        </div>
      )}
      {solids.length > 0 && (
        <p className="hint" data-test="boolean-pick-hint">
          {inHand === 0
            ? t('mesh.boolean.pick.none', { n: solids.length })
            : solids.length === 1
              ? t('mesh.boolean.pick.only')
              : t('mesh.boolean.pick.some', { n: inHand, of: solids.length })}
        </p>
      )}
      {solids.length === 0 && (
        <p className="hint" data-test="boolean-no-solid">
          {t('mesh.boolean.noSolid')}
        </p>
      )}

      {ready && (
        <p className={'hint' + (open ? ' warn' : '')} data-test="boolean-closed">
          {closed === null
            ? t('mesh.boolean.closed.looking')
            : openEdges !== null
              ? t('mesh.boolean.closed.warn', { edges: openEdges })
              : t('mesh.boolean.closed.yes')}
        </p>
      )}

      <button className="primary block" data-test="boolean-run" data-confirm={1} disabled={!ready || busy || inHand === 0 || open} onClick={onBoolean}>
        {editing ? (
          <>
            <span className="spinner" />
            {t('mesh.boolean.working')}
          </>
        ) : (
          t('mesh.boolean.run')
        )}
      </button>
    </div>
  )
}
