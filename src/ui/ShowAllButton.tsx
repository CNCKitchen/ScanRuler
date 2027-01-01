// SPDX-License-Identifier: AGPL-3.0-only
// The one eye for a whole list: hides everything while anything is showing,
// shows everything once it is all hidden. Sits in the list's label row beside
// the count.

import { useT } from '../i18n/react'
import { Icon } from './icons'

export function ShowAllButton({
  anyVisible,
  what,
  titles,
  testId,
  onSet,
}: {
  anyVisible: boolean
  /** What the list holds, for the tooltip: "elements", "dimensions" — for a
   *  list whose words are not in the languages yet. */
  what?: string
  /** The tooltip either way, in the language on screen. */
  titles?: { hide: string; show: string }
  testId?: string
  onSet: (visible: boolean) => void
}) {
  const t = useT()
  return (
    <button
      className="x eye all"
      data-test={testId}
      // i18n-ok: the words of a list not in the languages yet, which gives `what` and no titles
      title={anyVisible ? titles?.hide ?? `Hide all ${what} in the viewport` : titles?.show ?? `Show all ${what}`}
      onClick={() => onSet(!anyVisible)}
    >
      <Icon name={anyVisible ? 'eye' : 'eyeOff'} size={13} />
      {t(anyVisible ? 'common.hideAll' : 'common.showAll')}
    </button>
  )
}
