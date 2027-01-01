// SPDX-License-Identifier: AGPL-3.0-only
// The edit / eye / bin trio at the end of an element or dimension row: re-open it,
// hide it in the viewport, delete it.

import type { ReactNode } from 'react'
import { useT } from '../i18n/react'
import { Icon } from './icons'

export function RowTools({
  name,
  visible,
  editTestId,
  editDisabled,
  editTitle,
  onEdit,
  onToggleVisible,
  onDelete,
  eyeKey,
}: {
  /** The row's element or dimension name, worked into the button titles. */
  name: string
  visible: boolean
  editTestId: string
  editDisabled: boolean
  /** What the edit button does, or why it is standing down. */
  editTitle: string
  onEdit: () => void
  onToggleVisible: () => void
  onDelete: () => void
  /** A key of the caller's own in the eye's place — for a row whose thing
   *  is not shown or hidden but switched some other way. */
  eyeKey?: ReactNode
}) {
  const t = useT()
  return (
    <>
      <button
        className="x edit"
        data-test={editTestId}
        disabled={editDisabled}
        title={editTitle}
        onClick={onEdit}
      >
        <Icon name="edit" size={14} />
      </button>
      {eyeKey ?? (
        <button
          className="x eye"
          title={t(visible ? 'row.hide.title' : 'row.show.title', { name })}
          onClick={onToggleVisible}
        >
          <Icon name={visible ? 'eye' : 'eyeOff'} size={14} />
        </button>
      )}
      <button className="x" title={t('row.delete.title', { name })} onClick={onDelete}>
        <Icon name="bin" size={14} />
      </button>
    </>
  )
}
