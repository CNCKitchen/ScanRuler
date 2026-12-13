// SPDX-License-Identifier: AGPL-3.0-only
// Remove islands: the specks floating off the scan, under a size, found,
// marked on the part and deleted once asked.

import { useLength } from '../../../../src/app/useUnits'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField } from '../../../../src/ui/NumberField'
import { useMeshTools } from '../../state/meshStore'
import { SurveyWait } from '../SurveyWait'
import { typedLen } from '../meshFormat'
import { msg } from '../../words'
import { useT } from '../../useT'

export function IslandsTool({ ready, busy, onRemove }: { ready: boolean; busy: boolean; onRemove: () => void }) {
  const pieceSize = useMeshTools((s) => s.pieceSize)
  const setPieceSize = useMeshTools((s) => s.setPieceSize)
  const survey = useMeshTools((s) => s.survey)
  const editing = useMeshTools((s) => s.editing)
  const confirming = useMeshTools((s) => s.confirming)
  const setConfirming = useMeshTools((s) => s.setConfirming)
  const len = useLength()
  // A count for another size than the one in the field is on its way out.
  const s = survey && survey.minSize === pieceSize ? survey : null
  const removable = s !== null && s.islands > 0 && s.islands < s.pieces
  const t = useT()

  return (
    <div className="group" data-test="islands-tool">
      <div className="sec-head">
        {t('mesh.islands.name')}
        <InfoDot title={t('mesh.islands.info.title')}>
          <p>{t('mesh.islands.info.what')}</p>
          <p>{t('mesh.islands.info.size')}</p>
          <p>{t.rich('mesh.islands.info.copy')}</p>
        </InfoDot>
      </div>

      <NumberField
        label={t('mesh.islands.size')}
        testId="islands-size"
        value={pieceSize}
        step={0.5}
        min={0.001}
        kind="length"
        disabled={busy}
        onCommit={setPieceSize}
        hint={t('mesh.islands.size.hint')}
      />

      {ready && !s && <SurveyWait looking={t('mesh.islands.looking')} />}
      {s && (
        <>
          <div className="kv" data-test="islands-pieces">
            <span className="name">{t('mesh.islands.pieces')}</span>
            <b>{t('number.count', { n: s.pieces })}</b>
          </div>
          <div className="kv" data-test="islands-count">
            <span className="name">{t('mesh.islands.count', { size: typedLen(s.minSize, len.units) })}</span>
            <b>
              {t('number.count', { n: s.islands })} · {t('number.count', { n: s.islandTriangles })} △
            </b>
          </div>
          {removable && (
            <p className="hint" data-test="islands-gap">
              {t('mesh.islands.gap', { largest: len.fmt(s.largestIsland!, 2), smallest: len.fmt(s.smallestKept!, 2) })}
            </p>
          )}
          {s.islands === 0 && (
            <p className="hint" data-test="islands-none">
              {s.smallestKept !== null && s.pieces > 1
                ? t('mesh.islands.none.smallest', { smallest: len.fmt(s.smallestKept, 2) })
                : t('mesh.islands.none')}
            </p>
          )}
          {s.islands > 0 && s.islands === s.pieces && (
            <p className="warnnote" data-test="islands-all">
              {t('mesh.islands.all')}
            </p>
          )}
        </>
      )}

      {confirming && removable ? (
        <div className="confirmbox" data-test="islands-confirm" role="alertdialog" aria-label={t('mesh.islands.confirm.label')}>
          <p>{t.rich('mesh.islands.confirm', { n: s.islands, triangles: msg('number.count', { n: s.islandTriangles }) })}</p>
          <p className="hint">{t('mesh.islands.confirm.undo')}</p>
          <div className="toolrow">
            <button data-test="islands-keep" onClick={() => setConfirming(false)} title={t('mesh.islands.keep.title')}>
              {t('mesh.islands.keep')}
            </button>
            <button
              className="primary"
              data-test="islands-delete"
              data-confirm={1}
              disabled={busy}
              onClick={onRemove}
              title={t('mesh.islands.delete.title')}
            >
              {t('mesh.islands.delete', { n: s.islands })}
            </button>
          </div>
        </div>
      ) : (
        <button
          className="primary block"
          data-test="remove-islands"
          disabled={!ready || busy || !removable}
          onClick={() => setConfirming(true)}
        >
          {editing ? (
            <>
              <span className="spinner" />
              {t('mesh.islands.removing')}
            </>
          ) : removable ? (
            t('mesh.islands.remove.n', { n: s.islands })
          ) : (
            t('mesh.islands.remove')
          )}
        </button>
      )}
    </div>
  )
}
