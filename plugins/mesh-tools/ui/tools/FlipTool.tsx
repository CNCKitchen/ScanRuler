// SPDX-License-Identifier: AGPL-3.0-only
// Flip normals: the triangles turned over, so they face the other way — the
// whole part, or the surface marked on it.

import { useState } from 'react'
import { useMark } from '../../../../src/state/markStore'
import { useStore } from '../../../../src/state/store'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { MarkTools } from '../../../../src/ui/MarkTools'
import { useMeshTools } from '../../state/meshStore'
import { useT } from '../../useT'

export type FlipScope = 'all' | 'marked'

export function FlipTool({
  ready,
  busy,
  onFlip,
  onClear,
}: {
  ready: boolean
  busy: boolean
  onFlip: (scope: FlipScope) => void
  onClear: () => void
}) {
  const marked = useMark((s) => s.count)
  const editing = useMeshTools((s) => s.editing)
  const backfaces = useStore((s) => s.showBackfaces)
  const t = useT()
  // Which key the flip in flight came from, to turn that one to a spinner.
  const [asked, setAsked] = useState<FlipScope>('all')
  const flip = (scope: FlipScope) => {
    setAsked(scope)
    onFlip(scope)
  }
  const label = (scope: FlipScope, text: string) =>
    editing && asked === scope ? (
      <>
        <span className="spinner" />
        {t('mesh.flip.flipping')}
      </>
    ) : (
      text
    )

  return (
    <div className="group" data-test="flip-tool">
      <div className="sec-head">
        {t('mesh.flip.name')}
        <InfoDot title={t('mesh.flip.info.title')}>
          <p>{t.rich('mesh.flip.info.why')}</p>
          <p>{t.rich('mesh.flip.info.opened')}</p>
          <p>{t.rich('mesh.flip.info.how')}</p>
        </InfoDot>
      </div>

      <MarkTools escapeNote={t('mesh.flip.escape')} onClear={onClear} />

      <div className="toolrow">
        <button
          className={marked > 0 ? 'primary' : undefined}
          data-test="flip-marked"
          // Enter, or a middle click, flips what was just marked — never the
          // whole part, which a stray click would turn over.
          data-confirm={1}
          disabled={!ready || busy || marked === 0}
          onClick={() => flip('marked')}
          title={t('mesh.flip.marked.title')}
        >
          {label('marked', t('mesh.flip.marked'))}
        </button>
        <button
          className={marked > 0 ? undefined : 'primary'}
          data-test="flip-all"
          disabled={!ready || busy}
          onClick={() => flip('all')}
          title={t('mesh.flip.all.title')}
        >
          {label('all', t('mesh.flip.all'))}
        </button>
      </div>
      {ready && marked === 0 && !editing && (
        <p className="hint">{t('mesh.flip.hint')}</p>
      )}
      {ready && !backfaces && (
        <p className="hint" data-test="flip-backfaces-hint">
          {t.rich('mesh.flip.backfaces')}
        </p>
      )}
    </div>
  )
}
