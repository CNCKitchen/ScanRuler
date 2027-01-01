// SPDX-License-Identifier: AGPL-3.0-only
// A build that is one workspace and nothing else: a tool of its own on
// another page, made of the same app. The entry of such a build says so
// here before the app's modules load — from the first module it imports,
// since the shell store reads this as it is made — and the app then opens in
// that workspace and stays in it: no tabs, no project, no agent connection,
// no recovery bar, a top bar that carries the tool's own name.
//
// The app never names the workspace; whichever build sets a focus names its
// own. With none set — every ordinary build — nothing here does anything.

import type { MeshUnits } from '../core/meshUnits'
import type { Words } from '../i18n'

export interface Focus {
  /** The workspace the app opens in and stays in: a core one, or a plugin's
   *  by its id. */
  workspace: string
  /** What the top bar says in the brand's place. */
  brand: {
    name: string
    caption: Words
    /** The mark before the name, as a URL; none when omitted. */
    mark?: string
  }
  /** The pages that answer for the tool where it is part of a site with an
   *  imprint and a privacy policy of its own: the imprint window then gives
   *  the version and the third-party notices, and points there for the
   *  rest. Without it the window is the app's own. */
  legal?: { site: string; imprint: string; privacy: string }
  /** The part to try the tool on, in place of the app's sample scan — a URL,
   *  the name the file opens under, the units it is in where its format
   *  carries none (an STL), the words on the start pane's key and the line
   *  beside it; null for no sample at all. The app's own when omitted. */
  sample?: { url: string; name: string; units?: MeshUnits; open: Words; note: Words } | null
}

let current: Focus | null = null

/** Make this build the one workspace. Called once, before the app's modules
 *  load: the shell store opens in the workspace named here. */
export function setFocus(focus: Focus): void {
  current = focus
}

/** The focus of this build, or null in an ordinary one. */
export const focus = (): Focus | null => current

// ---- nothing kept on the device ------------------------------------------------

let keeps = true

/** A Storage that lasts as long as the page: what the app reads back while
 *  it runs, and nothing after. */
function pageStorage(): Storage {
  const held = new Map<string, string>()
  return {
    get length() {
      return held.size
    },
    clear: () => held.clear(),
    getItem: (key) => held.get(String(key)) ?? null,
    key: (index) => [...held.keys()][index] ?? null,
    removeItem: (key) => void held.delete(String(key)),
    setItem: (key, value) => void held.set(String(key), String(value)),
  }
}

/**
 * Keep nothing in the browser: every setting holds for the page it was made
 * on and is gone with it, and no recovery copy is written (useRecovery). For
 * a build that runs inside a site which promises its visitors exactly that.
 * Called before the app's modules load, as setFocus is — the stores read
 * their settings as they are made.
 */
export function keepNothingOnDevice(): void {
  keeps = false
  if (typeof window === 'undefined') return
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      Object.defineProperty(window, name, { configurable: true, value: pageStorage() })
    } catch {
      // A browser that will not have it replaced: the app's own handling of
      // blocked storage is all there is to fall back on.
    }
  }
}

/** Whether this build keeps settings and a recovery copy in the browser. */
export const keepsOnDevice = (): boolean => keeps
