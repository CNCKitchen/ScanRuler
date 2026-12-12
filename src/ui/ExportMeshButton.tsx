// SPDX-License-Identifier: AGPL-3.0-only
// The button every mesh export sits behind: pressed, it asks which format —
// an STL, which every program reads but which says nothing of its units and
// so comes in millimetres or in inches, or a 3MF, which says millimetres and
// keeps the part's colours — and the format picked is what is written. The
// STL in the units on screen is offered first; the other stays a pick away,
// since the unit an STL wants is the unit of whoever reads it.

import { useId, useRef, useState } from 'react'
import { MESH_EXPORT_FORMATS, type MeshFormat } from '../core/exportMesh'
import type { DisplayUnits } from '../core/units'
import { useUnits } from '../app/useUnits'
import { useT } from '../i18n/react'
import { useDismiss } from './useDismiss'
import { useOpenUp } from './useOpenUp'

/** The formats in the order offered: the STL in the display units first. */
function formatsFor(units: DisplayUnits): readonly MeshFormat[] {
  return units === 'in' ? ['stl-in', 'stl', '3mf'] : MESH_EXPORT_FORMATS
}

export function ExportMeshButton({
  label,
  testId,
  disabled,
  title,
  block,
  onExport,
}: {
  label?: string
  /** The button's data-test; each format's item is `${testId}-${format}`. */
  testId: string
  disabled?: boolean
  title: string
  /** As wide as the panel, as button.block is. */
  block?: boolean
  onExport: (format: MeshFormat) => void
}) {
  const [open, setOpen] = useState(false)
  const units = useUnits()
  const t = useT()
  const menuId = useId()
  useDismiss(open, () => setOpen(false), { outside: `[data-menu="${menuId}"]` })
  const list = useRef<HTMLDivElement>(null)
  const up = useOpenUp(open && !disabled, list)
  const choose = (format: MeshFormat) => {
    setOpen(false)
    onExport(format)
  }
  return (
    <div className={'exportmesh' + (block ? ' block' : '') + (open ? ' open' : '')} data-menu={menuId}>
      <button
        className={block ? 'block' : undefined}
        data-test={testId}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title={title}
      >
        {label ?? t('exportMesh.label')} <i aria-hidden>▾</i>
      </button>
      {open && !disabled && (
        <div className={'picklist' + (up ? ' up' : '')} role="menu" ref={list}>
          {formatsFor(units).map((f) => (
            <button key={f} type="button" role="menuitem" className="pickoption" data-test={`${testId}-${f}`} title={t(`exportMesh.${f}.title`)} onClick={() => choose(f)}>
              {t(`exportMesh.${f}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
