// SPDX-License-Identifier: AGPL-3.0-only
// The Mesh Tools faceplate: the scan, the tools, the tool in hand — or with
// none, the parts in the viewport — and the edited copy. The tools are of the two kinds the workspace has — the edits,
// which change a copy of the scan until it is taken into use for every
// workspace (Remove islands, Delete marked, Flip normals, Cut, Mirror, Stretch, Magic extend, Hole size, Fill holes,
// Smooth, Shrink / expand, Boolean, Shell, Smart scale, and Wrap once applied), and those that leave the instrument as
// geometry for somebody else's: Reduce mesh, the scan reduced to a light mesh
// to model over in CAD, held within a tolerance and measured to prove it, and
// Trim to scan, a body cut to fit the scan's break, to print and glue in. Each tool is laid out like the
// thickness panel — what shapes the job, then what came of it — because each
// is the same kind of instrument: set it, run it, read it.

import { type ReactNode } from 'react'
import {
  scanEditFigure,
  scanEditText,
  useMeshTools,
  type MeshTool,
} from '../state/meshStore'
import { useStore } from '../../../src/state/store'
import { useUnits } from '../../../src/app/useUnits'
import { Icon } from '../../../src/ui/icons'
import { MeshIcon } from './meshIcons'
import { InfoDot } from '../../../src/ui/InfoDot'
import { ModelSlot } from '../../../src/ui/ModelSlot'
import { OriginGroup } from '../../../src/ui/OriginGroup'
import { PartsList } from './PartsList'
import { EditedCopy } from './EditedCopy'
import { ReduceTool } from './tools/ReduceTool'
import { IslandsTool } from './tools/IslandsTool'
import { DeleteTool } from './tools/DeleteTool'
import { FlipTool, type FlipScope } from './tools/FlipTool'
import { CutTool } from './tools/CutTool'
import { MirrorTool } from './tools/MirrorTool'
import { StretchTool } from './tools/StretchTool'
import { MagicExtendTool } from './tools/MagicExtendTool'
import { BooleanTool } from './tools/BooleanTool'
import { TrimTool } from './tools/TrimTool'
import { HolesTool } from './tools/HolesTool'
import { SmoothTool } from './tools/SmoothTool'
import { DensifyTool } from './tools/DensifyTool'
import { BoreTool } from './tools/BoreTool'
import { OffsetTool } from './tools/OffsetTool'
import { ShellTool } from './tools/ShellTool'
import { ScaleTool } from './tools/ScaleTool'
import { WrapTool } from './tools/WrapTool'
import type { MeshFormat } from '../../../src/core/exportMesh'
import { useT } from '../useT'

/** The tools in the order of their keys; each is named and described by
 *  mesh.panel.tool.<id> and its .title. */
const TOOLS: { id: MeshTool; icon: ReactNode }[] = [
  { id: 'reduce', icon: <Icon name="reduceMesh" /> },
  { id: 'islands', icon: <Icon name="islands" /> },
  { id: 'delete', icon: <Icon name="deleteSurface" /> },
  { id: 'flip', icon: <MeshIcon name="flipNormals" /> },
  { id: 'cut', icon: <Icon name="cutPlane" /> },
  { id: 'mirror', icon: <Icon name="mirror" /> },
  { id: 'stretch', icon: <MeshIcon name="stretch" /> },
  { id: 'pattern', icon: <MeshIcon name="magicExtend" /> },
  { id: 'bore', icon: <MeshIcon name="holeSize" /> },
  { id: 'holes', icon: <Icon name="fillHoles" /> },
  { id: 'smooth', icon: <Icon name="smoothMesh" /> },
  { id: 'densify', icon: <MeshIcon name="densify" /> },
  { id: 'offset', icon: <MeshIcon name="offsetSurface" /> },
  { id: 'boolean', icon: <Icon name="combine" /> },
  { id: 'trim', icon: <MeshIcon name="trimToScan" /> },
  { id: 'shell', icon: <MeshIcon name="shellSolid" /> },
  { id: 'scale', icon: <MeshIcon name="smartScale" /> },
  { id: 'wrap', icon: <MeshIcon name="wrapSkin" /> },
]

export function MeshPanel({
  onOpenScan,
  onReduce,
  onApplyReduction,
  onDiscardReduction,
  onExport,
  onRemoveIslands,
  onDeleteMarked,
  onFlip,
  onClearMarking,
  onCut,
  onMirror,
  onStretch,
  onMagicExtend,
  onFillHoles,
  onResizeBore,
  onSmooth,
  onDensify,
  onOffset,
  onShell,
  onScale,
  onWrap,
  onCancelWrap,
  onApplyWrap,
  onDiscardWrap,
  onBoolean,
  onTrim,
  onExportTrimmed,
  onExportEdited,
  onUseEdited,
  onDiscardEdited,
}: {
  onOpenScan: (file: File) => void
  onReduce: () => void
  /** Make the reduced mesh the edited copy, or put it away. */
  onApplyReduction: () => void
  onDiscardReduction: () => void
  onExport: (format: MeshFormat) => void
  onRemoveIslands: () => void
  onDeleteMarked: () => void
  /** Turn the whole part over, or the surface marked on it. */
  onFlip: (scope: FlipScope) => void
  onClearMarking: () => void
  onCut: () => void
  onMirror: () => void
  onStretch: () => void
  onMagicExtend: () => void
  onFillHoles: () => void
  /** Make the bore chosen the diameter typed. */
  onResizeBore: () => void
  onSmooth: () => void
  onDensify: () => void
  onOffset: () => void
  onShell: (mode: 'hollow' | 'thicken') => void
  /** Scale the part, its walls kept to their limits. */
  onScale: () => void
  /** Wrap the mesh, stop the wrap running, make it the edited copy, or put
   *  it away. */
  onWrap: () => void
  onCancelWrap: () => void
  onApplyWrap: () => void
  onDiscardWrap: () => void
  onBoolean: () => void
  /** Cut the body in hand to the break marked on the part, and save the
   *  piece as an STL. */
  onTrim: () => void
  onExportTrimmed: (format: MeshFormat) => void
  /** Save the edited copy as an STL. */
  onExportEdited: (format: MeshFormat) => void
  /** Take the edited copy into use for every workspace, or throw it away. */
  onUseEdited: () => void
  onDiscardEdited: () => void
}) {
  const scanName = useStore((s) => s.fileName)
  const scanTriangles = useStore((s) => s.triangleCount)
  const scanBusy = useStore((s) => s.busy)
  const tool = useMeshTools((s) => s.tool)
  const setTool = useMeshTools((s) => s.setTool)
  const running = useMeshTools((s) => s.status === 'running' || s.trimStatus === 'running' || s.wrapStatus === 'running' || s.editing)
  const edits = useMeshTools((s) => s.edits)
  const units = useUnits()
  const t = useT()

  const busy = scanBusy || running

  return (
    <aside className="panel">
      <div className="group">
        <div className="sec-head">
          {t('panel.model')}
          <InfoDot title={t('mesh.panel.model.info.title')}>
            <p>{t.rich('mesh.panel.model.info.scan')}</p>
            <p>{t.rich('mesh.panel.model.info.tools')}</p>
          </InfoDot>
        </div>
        <ModelSlot
          role="Scan"
          name={scanName}
          detail={t(edits.length > 0 ? 'mesh.panel.model.triangles.edited' : 'mesh.panel.model.triangles', { n: scanTriangles })}
          dotColor="#8b9099"
          busy={busy}
          emptyLabel={t('mesh.panel.model.none')}
          onOpen={onOpenScan}
        />
        {/* The coordinate frame, off here until switched on: the part being
            edited is what is looked at. */}
        {scanName && <OriginGroup />}
      </div>

      <div className="group">
        <div className="sec-head">
          {t('mesh.panel.tools')}
          <InfoDot title={t('mesh.panel.tools.info.title')}>
            <p>{t('mesh.panel.tools.info')}</p>
          </InfoDot>
        </div>
        <div className="kindrow featurekeys three" role="radiogroup" aria-label={t('mesh.panel.tools.aria')}>
          {TOOLS.map((item) => (
            <button
              key={item.id}
              role="radio"
              aria-checked={tool === item.id}
              className={tool === item.id ? 'on' : undefined}
              data-test={`mesh-tool-${item.id}`}
              disabled={busy}
              title={t(`mesh.panel.tool.${item.id}.title`)}
              onClick={() => setTool(tool === item.id ? null : item.id)}
            >
              {item.icon}
              <span>{t(`mesh.panel.tool.${item.id}`)}</span>
            </button>
          ))}
        </div>
        {tool === null && (
          <p className="hint" data-test="mesh-no-tool">
            {t.rich('mesh.panel.tools.none')}
          </p>
        )}
      </div>

      {tool === null ? (
        <PartsList busy={busy} onExportReduced={onExport} onExportTrimmed={onExportTrimmed} />
      ) : tool === 'reduce' ? (
        <ReduceTool ready={Boolean(scanName)} busy={busy} onReduce={onReduce} onApply={onApplyReduction} onDiscard={onDiscardReduction} onExport={onExport} />
      ) : tool === 'islands' ? (
        <IslandsTool ready={Boolean(scanName)} busy={busy} onRemove={onRemoveIslands} />
      ) : tool === 'delete' ? (
        <DeleteTool ready={Boolean(scanName)} busy={busy} onDelete={onDeleteMarked} onClear={onClearMarking} />
      ) : tool === 'flip' ? (
        <FlipTool ready={Boolean(scanName)} busy={busy} onFlip={onFlip} onClear={onClearMarking} />
      ) : tool === 'cut' ? (
        <CutTool ready={Boolean(scanName)} busy={busy} onCut={onCut} />
      ) : tool === 'mirror' ? (
        <MirrorTool ready={Boolean(scanName)} busy={busy} onMirror={onMirror} />
      ) : tool === 'stretch' ? (
        <StretchTool ready={Boolean(scanName)} busy={busy} onStretch={onStretch} />
      ) : tool === 'pattern' ? (
        <MagicExtendTool ready={Boolean(scanName)} busy={busy} onExtend={onMagicExtend} />
      ) : tool === 'holes' ? (
        <HolesTool ready={Boolean(scanName)} busy={busy} onFill={onFillHoles} />
      ) : tool === 'bore' ? (
        <BoreTool ready={Boolean(scanName)} busy={busy} onResize={onResizeBore} />
      ) : tool === 'boolean' ? (
        <BooleanTool ready={Boolean(scanName)} busy={busy} onBoolean={onBoolean} />
      ) : tool === 'trim' ? (
        <TrimTool ready={Boolean(scanName)} busy={busy} onTrim={onTrim} onExport={onExportTrimmed} onClear={onClearMarking} />
      ) : tool === 'densify' ? (
        <DensifyTool ready={Boolean(scanName)} busy={busy} onDensify={onDensify} />
      ) : tool === 'offset' ? (
        <OffsetTool ready={Boolean(scanName)} busy={busy} onOffset={onOffset} onClear={onClearMarking} />
      ) : tool === 'shell' ? (
        <ShellTool ready={Boolean(scanName)} busy={busy} onShell={onShell} />
      ) : tool === 'scale' ? (
        <ScaleTool ready={Boolean(scanName)} busy={busy} onScale={onScale} />
      ) : tool === 'wrap' ? (
        <WrapTool ready={Boolean(scanName)} busy={busy} onWrap={onWrap} onCancel={onCancelWrap} onApply={onApplyWrap} onDiscard={onDiscardWrap} />
      ) : (
        <SmoothTool ready={Boolean(scanName)} busy={busy} onSmooth={onSmooth} onClear={onClearMarking} />
      )}

      <EditedCopy busy={busy} onUse={onUseEdited} onDiscard={onDiscardEdited} onExport={onExportEdited} />

      {edits.length > 0 && (
        <div className="group" data-test="scan-edits">
          <div className="g-label">
            <span>{t('mesh.panel.inUse')}</span>
            <span>{edits.length}</span>
          </div>
          {edits.map((e, i) => (
            <div key={i} className="kv" data-test="scan-edit">
              <span className="name">{t.words(scanEditText(e, units))}</span>
              <b>{scanEditFigure(e, units)}</b>
            </div>
          ))}
          <p className="hint">{t('mesh.panel.inUse.hint')}</p>
        </div>
      )}
    </aside>
  )
}

