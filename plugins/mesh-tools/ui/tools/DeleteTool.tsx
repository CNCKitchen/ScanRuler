// SPDX-License-Identifier: AGPL-3.0-only
// Delete marked: the surface marked by hand taken off the scan.

import { useMark } from '../../../../src/state/markStore'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { MarkTools } from '../../../../src/ui/MarkTools'
import { useMeshTools } from '../../state/meshStore'
import { useT } from '../../useT'

export function DeleteTool({
  ready,
  busy,
  onDelete,
  onClear,
}: {
  ready: boolean
  busy: boolean
  onDelete: () => void
  onClear: () => void
}) {
  const marked = useMark((s) => s.count)
  const editing = useMeshTools((s) => s.editing)
  const confirming = useMeshTools((s) => s.confirming)
  const setConfirming = useMeshTools((s) => s.setConfirming)
  const t = useT()

  return (
    <div className="group" data-test="delete-tool">
      <div className="sec-head">
        {t('mesh.delete.name')}
        <InfoDot title={t('mesh.delete.info.title')}>
          <p>{t.rich('mesh.delete.info.what')}</p>
          <p>{t.rich('mesh.delete.info.copy')}</p>
        </InfoDot>
      </div>

      <MarkTools escapeNote={t('mesh.delete.escape')} onClear={onClear} />

      {confirming && marked > 0 ? (
        <div className="confirmbox" data-test="delete-confirm" role="alertdialog" aria-label={t('mesh.delete.confirm.label')}>
          <p>{t.rich('mesh.delete.confirm', { n: marked })}</p>
          <p className="hint">{t('mesh.delete.confirm.undo')}</p>
          <div className="toolrow">
            <button data-test="delete-keep" onClick={() => setConfirming(false)} title={t('mesh.delete.keep.title')}>
              {t('mesh.delete.keep')}
            </button>
            <button
              className="primary"
              data-test="delete-marked-confirm"
              data-confirm={1}
              disabled={busy}
              onClick={onDelete}
              title={t('mesh.delete.confirm.title')}
            >
              {t('common.delete')}
            </button>
          </div>
        </div>
      ) : (
        <button
          className="primary block"
          data-test="delete-marked"
          disabled={!ready || busy || marked === 0}
          onClick={() => setConfirming(true)}
        >
          {editing ? (
            <>
              <span className="spinner" />
              {t('mesh.delete.deleting')}
            </>
          ) : (
            t('mesh.delete.run')
          )}
        </button>
      )}
      {ready && marked === 0 && !editing && <p className="hint">{t('mesh.delete.hint')}</p>}
    </div>
  )
}
