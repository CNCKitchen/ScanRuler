// SPDX-License-Identifier: AGPL-3.0-only
// A panel section folded away behind its heading: the icon and the name as a
// key, and the section's own controls only once it is opened. For tools most
// people never need beside ones everyone does — on the deviation panel the
// animated deformation and the volume error, under the map they all read.
// Whether each one is open is kept for the session, so a section opened stays
// open across a switch of workspace and back.

import type { ReactNode } from 'react'
import { create } from 'zustand'
import { Icon, type IconName } from './icons'
import { useT } from '../i18n/react'

const useFolds = create<{ open: Record<string, boolean>; setOpen: (id: string, open: boolean) => void }>((set) => ({
  open: {},
  setOpen: (id, open) => set((s) => ({ open: { ...s.open, [id]: open } })),
}))

export function FoldSection({
  id,
  icon,
  title,
  className = 'group',
  tally,
  info,
  children,
}: {
  /** Names the section's test hooks, and its place in the session's record. */
  id: string
  icon: IconName
  title: string
  className?: string
  /** What the heading says at its far end — that the section is busy while
   *  it is folded, for one. */
  tally?: ReactNode
  /** The InfoDot beside the heading. */
  info?: ReactNode
  children: ReactNode
}) {
  const t = useT()
  const open = useFolds((s) => s.open[id] ?? false)
  const setOpen = useFolds((s) => s.setOpen)
  return (
    <div className={className + ' foldsection' + (open ? ' open' : '')} data-test={`fold-${id}-section`}>
      <div className="sec-head">
        <button
          type="button"
          className="fold"
          data-test={`fold-${id}`}
          aria-expanded={open}
          title={open ? t('shell.fold.close', { title }) : t('shell.fold.open', { title })}
          onClick={() => setOpen(id, !open)}
        >
          <span className="chev" aria-hidden="true">
            {open ? '▾' : '▸'}
          </span>
          <Icon name={icon} size={16} />
          {title}
        </button>
        {info}
        {tally !== undefined && <b>{tally}</b>}
      </div>
      {open && children}
    </div>
  )
}
