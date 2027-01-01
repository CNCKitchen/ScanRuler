// SPDX-License-Identifier: AGPL-3.0-only
// Which workspace is on screen. This is the one piece of state every part of
// the app reads — the top bar to draw the switch, the panels to know which of
// them is up, the scene sync to know what belongs on the part — so it lives in
// a store of its own rather than inside any one workspace's state, where the
// others would have to reach for it.

import { create } from 'zustand'
import { focus } from '../app/focus'

/** The things this tool does of itself. The mesh workspaces share the scan,
 *  the scene and the camera, differing only in what is drawn on top of the
 *  part; the flat workspace measures a 2D scan image in a viewport of its
 *  own. */
export type CoreWorkspace = 'elements' | 'deviation' | 'thickness' | 'flat'

export const CORE_WORKSPACES: readonly CoreWorkspace[] = ['elements', 'deviation', 'thickness', 'flat']

/** A core workspace, or one a plugin adds under its own id — see
 *  plugins/api.ts. */
export type Workspace = CoreWorkspace | (string & {})

interface ShellState {
  workspace: Workspace
  setWorkspace: (w: Workspace) => void
}

// A build that is one workspace (app/focus.ts) opens in it and stays: a
// project, a link or an undo step that asks for another is not followed.
export const useShell = create<ShellState>()((set) => ({
  workspace: focus()?.workspace ?? 'elements',
  setWorkspace: (workspace) => {
    if (!focus()) set({ workspace })
  },
}))
