// SPDX-License-Identifier: AGPL-3.0-only
// The Mesh Tools workspace, as the app finds it: see src/plugins/api.ts for
// what each part of this is to the app.

import type { HintStep } from '../../src/core/hints'
import { registerBusy, registerCommands, registerStateSection, type ScanRulerPlugin } from '../../src/plugins/api'
import { pick, registerHistory } from '../../src/state/historyStore'
import { registerProjectSection } from '../../src/app/projectSections'
import { meshSection } from './app/projectSection'
import { MESH_SETTINGS, reductionApplied, useMeshTools } from './state/meshStore'
import { useMark } from '../../src/state/markStore'
import { useMeshPlugin } from './app/useMeshPlugin'
import { MeshNotices } from './ui/MeshNotices'
import { meshBusy, meshCommands, stopMeshWork } from './app/meshCommands'
import { meshToolsSession } from './app/meshToolsSession'
import { describeMesh } from './app/meshReadout'
import { patternStepped } from './app/patternSetup'
import './ui/mesh-tools.css'
import { msg } from './words'

const REDUCE_STEP: HintStep = { target: 'reduce-mesh', text: msg('mesh.hint.reduce') }

/** The settings whose change in the panel is a step of the undo history,
 *  each named by its own entry (mesh.history.<action>). */
const SETTING_ACTIONS = [
  'setTolerance', 'setMaxTriangles', 'setPieceSize', 'setCutRef', 'setCutOffset', 'setCutKeep', 'setCutCap', 'setMirrorRef', 'setMirrorOffset', 'setMirrorKeep', 'setMirrorMode',
  'setStretchRef', 'setStretchAt', 'setStretchAmount', 'setStretchScope', 'setStretchPiece',
  'setPatternAlong', 'setPatternAt', 'resetPatternAt', 'setPatternCount',
  'setHoleSize', 'setFillMode', 'setSmoothScope', 'setSmoothSize', 'setSmoothLimit', 'setSmoothEdges', 'setOffsetScope',
  'setOffsetDirection', 'setOffsetDistance', 'setBoolOp', 'toggleBoolSolid', 'setBoolSolids', 'setTrimSolid', 'toggleTrimSolid',
  'setTrimOffset', 'setTrimDepth', 'setTrimFlip', 'setShellThickness', 'setShellSide', 'setScaleFactor', 'setScaleMinWall', 'setScaleMinTopBottom',
  'setScaleGrow', 'setWrapGap', 'setWrapGrow', 'setWrapEdges', 'setBoreMode',
] as const

const plugin: ScanRulerPlugin = {
  id: 'mesh-tools',
  name: msg('mesh.tab.label'),
  workspace: {
    // The id the workspace has always had: project files saved in it say so.
    id: 'mesh',
    label: msg('mesh.tab.label'),
    title: msg('mesh.tab.title'),
    icon: 'wsMesh',
    order: 20,
    // Two steps deep: the app's own, the scan, then a reduction — walked
    // only while Reduce mesh is the tool in hand.
    useHintStep() {
      const reduced = useMeshTools((s) => s.report !== null || s.tool !== 'reduce' || reductionApplied(s))
      const busy = useMeshTools((s) => s.status === 'running' || s.editing)
      return { step: reduced ? 'done' : REDUCE_STEP, busy }
    },
    // A reduction, a wrap, a trim or an edit of the mesh: named on the card
    // in the middle of the viewport. An edit is read in as a scan, so the
    // app's card is up for it already; this says what it is doing rather
    // than "loading".
    useBusy() {
      const editing = useMeshTools((s) => s.editing)
      const editingText = useMeshTools((s) => s.editingText)
      const reducing = useMeshTools((s) => s.status === 'running')
      const wrapping = useMeshTools((s) => s.wrapStatus === 'running')
      const wrapStage = useMeshTools((s) => s.wrapStage)
      const trimming = useMeshTools((s) => s.trimStatus === 'running')
      if (editing) return { label: editingText ?? msg('mesh.boolean.working') }
      if (wrapping) return { label: msg('mesh.wrap.running'), note: wrapStage }
      if (trimming) return { label: msg('mesh.trim.running') }
      return reducing ? { label: msg('mesh.status.reducing') } : null
    },
  },
  keyboard: {
    keydown(e, { confirmButton }) {
      const m = useMeshTools.getState()
      // Remove islands and Delete marked ask before they delete: Enter says
      // yes, Escape no.
      if (m.confirming) {
        if (e.key === 'Escape') m.setConfirming(false)
        else if (e.key === 'Enter') confirmButton()?.click()
        return true
      }
      // Delete marked's and Flip normals' marking, and a region marked to
      // smooth or to move, give the camera back on Escape, as every marking
      // does; what is marked stays.
      const marking =
        m.tool === 'delete' ||
        m.tool === 'flip' ||
        m.tool === 'trim' ||
        (m.tool === 'smooth' && m.smoothScope === 'marked') ||
        (m.tool === 'offset' && m.offsetScope === 'marked')
      if (e.key === 'Escape' && marking && useMark.getState().gesture !== null) {
        useMark.getState().setGesture(null)
        return true
      }
      // Plus and minus step Magic extend's units while it is in hand.
      if (m.tool === 'pattern' && !e.ctrlKey && !e.metaKey && !e.altKey && ['+', '=', '-', '_'].includes(e.key)) {
        const next = patternStepped(m, e.key === '+' || e.key === '=' ? 1 : -1)
        if (next === null || m.editing || m.patternStatus !== 'ready') return false
        m.setPatternCount(next)
        return true
      }
      // Escape lets the bore Hole size has chosen go, before the tool.
      if (e.key === 'Escape' && m.tool === 'bore' && m.boreAt !== null && !m.editing) {
        m.chooseBore(null)
        return true
      }
      // Escape stops a wrap being worked out.
      if (e.key === 'Escape' && m.wrapStatus === 'running') {
        meshToolsSession()?.cancelWrap()
        return true
      }
      // Escape puts the tool in hand away — not while it is at work.
      if (e.key === 'Escape' && m.tool !== null && m.status !== 'running' && m.trimStatus !== 'running' && !m.editing) {
        m.setTool(null)
        return true
      }
      return false
    },
  },
  notices: MeshNotices,
  usePlugin: useMeshPlugin,
  install() {
    registerProjectSection(meshSection)
    // What an agent works through: the commands under the workspace's id —
    // the plugin's has a hyphen, which a command's name does not take — its
    // part of the readout, and what it is busy with.
    registerCommands('mesh', meshCommands)
    registerStateSection('mesh', describeMesh)
    registerBusy('mesh', meshBusy, [useMeshTools], stopMeshWork)
    registerHistory({
      // The settings and the list of edits: a reduction on hand stays what
      // it was made with, and the panel says so when the two part ways.
      sections: [
        {
          key: 'mesh',
          capture: () =>
            pick(useMeshTools.getState(), [...MESH_SETTINGS, 'edits', 'pending']),
          apply: (value) => useMeshTools.setState(value as Partial<ReturnType<typeof useMeshTools.getState>>),
        },
      ],
      actions: [
        {
          store: useMeshTools,
          label: msg('mesh.tab.label'),
          names: SETTING_ACTIONS,
          labels: Object.fromEntries(SETTING_ACTIONS.map((name) => [name, msg(`mesh.history.${name}`)])),
        },
      ],
      blocked: () => {
        const m = useMeshTools.getState()
        return m.status === 'running' || m.trimStatus === 'running' || m.wrapStatus === 'running' || m.editing
      },
    })
  },
}

export default plugin
