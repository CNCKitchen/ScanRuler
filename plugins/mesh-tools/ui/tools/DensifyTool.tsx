// SPDX-License-Identifier: AGPL-3.0-only
// Densify: the triangles cut until none has an edge longer than a length
// set, the surface where it was — for an STL exported from CAD (issue 42).

import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField } from '../../../../src/ui/NumberField'
import { useMeshTools } from '../../state/meshStore'
import { useT } from '../../useT'

export function DensifyTool({ ready, busy, onDensify }: { ready: boolean; busy: boolean; onDensify: () => void }) {
  const edge = useMeshTools((s) => s.densifyEdge)
  const setEdge = useMeshTools((s) => s.setDensifyEdge)
  const editing = useMeshTools((s) => s.editing)
  const t = useT()

  return (
    <div className="group" data-test="densify-tool">
      <div className="sec-head">
        {t('mesh.densify.name')}
        <InfoDot title={t('mesh.densify.info.title')}>
          <p>{t('mesh.densify.info.why')}</p>
          <p>{t.rich('mesh.densify.info.how')}</p>
          <p>{t.rich('mesh.densify.info.radii')}</p>
        </InfoDot>
      </div>

      <NumberField
        label={t('mesh.densify.edge')}
        testId="densify-edge"
        value={edge}
        step={0.1}
        min={0.001}
        kind="length"
        disabled={busy}
        onCommit={setEdge}
        hint={t('mesh.densify.edge.hint')}
      />

      <div className="toolrow">
        <button className="primary" data-test="densify-run" data-confirm={1} disabled={!ready || busy} onClick={onDensify} title={t('mesh.densify.run.title')}>
          {editing ? (
            <>
              <span className="spinner" />
              {t('mesh.densify.running')}
            </>
          ) : (
            t('mesh.densify.name')
          )}
        </button>
      </div>
    </div>
  )
}
