// SPDX-License-Identifier: AGPL-3.0-only
// One model the workspace needs, in the left panel. Shared by both
// workspaces, so a scan is opened the same way in either.

import { useRef, type RefObject } from 'react'
import { SCAN_ACCEPT } from '../core/formats'
import { usePulse } from '../app/useHints'
import { bundleFiles } from '../app/scanFiles'
import { useT } from '../i18n/react'
import { pickerAccept } from './platform'

/** What an empty slot says, for the roles whose words are in the languages. */
const NONE_LOADED = { scan: 'model.none.scan', reference: 'model.none.reference', image: 'model.none.image' } as const

/** A file input out of sight, opened through `inputRef` by the key that
 *  stands for it, and emptied after every pick so the same file can come
 *  again. Several files may be picked where the scan is opened — a
 *  textured OBJ with its material library and image — and the model among
 *  them is what opens, the rest riding on it (see app/scanFiles). */
export function HiddenFileInput({ inputRef, accept, onOpen, multiple = false }: { inputRef: RefObject<HTMLInputElement | null>; accept: string; onOpen: (file: File) => void; multiple?: boolean }) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept={pickerAccept(accept)}
      multiple={multiple}
      hidden
      onChange={(e) => {
        const f = bundleFiles(Array.from(e.target.files ?? []))
        if (f) onOpen(f)
        e.target.value = ''
      }}
    />
  )
}

export function ModelSlot({
  role,
  name,
  detail,
  dotColor,
  busy,
  accept = SCAN_ACCEPT,
  formats,
  emptyLabel,
  onOpen,
}: {
  role: string
  name: string | null
  detail: string
  dotColor: string
  busy: boolean
  /** What the file picker offers — the scan's, with a texture's files,
   *  unless the slot says otherwise. */
  accept?: string
  /** The same list in prose, for the empty slot. */
  formats?: string
  /** What the empty slot says — "No <role> loaded" unless given. */
  emptyLabel?: string
  onOpen: (file: File) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const slot = role.toLowerCase()
  const pulse = usePulse(`open-${slot}`)
  const t = useT()
  // i18n-ok: a role of a plugin's own, whose words are not in the languages
  const none = slot in NONE_LOADED ? t(NONE_LOADED[slot as keyof typeof NONE_LOADED]) : `No ${slot} loaded`
  return (
    <div className="slot" data-test={`slot-${slot}`}>
      <HiddenFileInput inputRef={inputRef} accept={accept} onOpen={onOpen} multiple={accept === SCAN_ACCEPT} />
      <span
        className="dot"
        style={{ background: name ? dotColor : 'transparent', borderColor: dotColor }}
      />
      <div className="slotname">
        <b title={name ?? undefined}>{name ?? emptyLabel ?? none}</b>
        <span>{name ? detail : formats ?? t('model.formats.scan')}</span>
      </div>
      <button
        data-test={`open-${slot}`}
        className={pulse ? 'pulse' : undefined}
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {t(name ? 'common.replace' : 'common.open')}
      </button>
    </div>
  )
}
