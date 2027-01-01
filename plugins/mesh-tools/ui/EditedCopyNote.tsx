// SPDX-License-Identifier: AGPL-3.0-only
// The word Mesh Tools puts on the stage of the other workspaces while an
// edited copy waits apart from the scan they measure.

import { useT } from '../useT'

/** That the edited copy is not what this workspace measures, with the ways
 *  on: take it into use from here, go and look at it, or let it be — until
 *  the copy changes again. */
export function EditedCopyNote({ edits, busy, onUse, onShow, onDismiss }: { edits: number; busy: boolean; onUse: () => void; onShow: () => void; onDismiss: () => void }) {
  const t = useT()
  return (
    <div className="stagenote" data-test="edited-copy-note" role="status">
      <span className="note-text">{t('mesh.copy.note', { n: edits })}</span>
      <span className="note-actions">
        <button data-test="edited-note-show" onClick={onShow} title={t('mesh.copy.note.show.title')}>
          {t('mesh.copy.note.show')}
        </button>
        <button
          className="primary"
          data-test="edited-note-use"
          disabled={busy}
          onClick={onUse}
          title={t('mesh.copy.note.use.title')}
        >
          {t('mesh.copy.use')}
        </button>
        <button className="x" data-test="edited-note-dismiss" onClick={onDismiss} title={t('mesh.copy.note.hide.title')} aria-label={t('mesh.copy.note.hide')}>
          ×
        </button>
      </span>
    </div>
  )
}
