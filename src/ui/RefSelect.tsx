// SPDX-License-Identifier: AGPL-3.0-only
// The fields the editors are assembled from: the reference-slot dropdown
// shared by constructions, dimensions and the alignment datums (in both
// workspaces), and the name field of whatever is being edited.

import type { Words } from '../i18n'
import { useT } from '../i18n/react'
import { providesRole, type RefRole } from '../core/elements/refs'
import type { ElementKind } from '../core/types'
import type { Element } from '../state/store'

/** Elements that can fill a reference slot of one of the given roles, minus
 *  any that would close a loop (an edited element and its dependents). `kinds`
 *  narrows further, for slots that need one specific element kind. */
export function providersFor<T extends Pick<Element, 'id' | 'kind' | 'fit'>>(
  roles: readonly RefRole[],
  elements: readonly T[],
  blocked?: ReadonlySet<number>,
  kinds?: readonly ElementKind[],
): T[] {
  return elements.filter(
    (e) =>
      e.fit &&
      !blocked?.has(e.id) &&
      roles.some((role) => providesRole(e.kind, role)) &&
      (!kinds || kinds.includes(e.kind)),
  )
}

/** The name of what a box is making or editing, changeable along with the
 *  rest of it. A new thing shows the name it gets when the field is left
 *  empty (`fallback`), greyed, so nothing has to be typed and no number is
 *  used up by looking. Enter in the field confirms the box, as Enter does
 *  with the focus anywhere outside a field (useGlobalShortcuts reads the
 *  mark on the input). */
export function NameField({
  value,
  testId,
  onChange,
  fallback,
}: {
  value: string
  testId: string
  onChange: (name: string) => void
  fallback?: string
}) {
  const t = useT()
  return (
    <label className="field">
      <span>{t('ref.name')}</span>
      <input type="text" data-test={testId} data-enter-confirms="" value={value} placeholder={fallback} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/** One reference-slot dropdown, shared by constructions, dimensions and the
 *  alignment datums in both workspaces. The caller decides which elements
 *  are on offer (providersFor, for the 3D roles); the select only lists
 *  them. */
export function RefSelect({
  label,
  options,
  value,
  testId,
  picking,
  placeholder,
  onChange,
  onPickNew,
}: {
  /** The slot's name: a message, or a name that is the same in every language. */
  label: Words
  /** The elements that can fill this slot, in list order. */
  options: readonly { id: number; name: string }[]
  value: number | null
  testId?: string
  /** True while a pick on the scan is filling this slot. */
  picking?: boolean
  /** What the empty choice reads as — "Select…" for a slot that must be
   *  filled, something like "None" for an optional one. */
  placeholder?: string
  onChange: (id: number | null) => void
  /** Offered on point slots: create the point by clicking the scan. */
  onPickNew?: () => void
}) {
  const t = useT()
  return (
    <label className="field">
      <span>{t.words(label)}</span>
      <select
        data-test={testId}
        value={picking ? '__pick__' : (value ?? '')}
        onChange={(e) => {
          if (e.target.value === '__pick__') onPickNew?.()
          else onChange(e.target.value === '' ? null : Number(e.target.value))
        }}
      >
        <option value="">{placeholder ?? t('ref.select')}</option>
        {options.map((el) => (
          <option key={el.id} value={el.id}>
            {el.name}
          </option>
        ))}
        {/* The same option reads as the pick while one is under way — it is
            the one the select shows selected then. */}
        {onPickNew && (
          <option value="__pick__">
            {t(picking ? 'ref.picking' : 'ref.pickPoint')}
          </option>
        )}
      </select>
    </label>
  )
}
