// SPDX-License-Identifier: AGPL-3.0-only
// Deflating a hundred-megabyte scan takes seconds; it happens off the main
// thread so the viewport keeps answering while a project is written or read.

import { MessageError, type Message } from '../../i18n'
import { packProject, unpackProject, type ArchiveFile } from './archive'
import type { ProjectManifest } from './manifest'
import { reply } from '../workerRpc'

export type ProjectWorkerRequest =
  | { type: 'pack'; requestId: number; manifest: ProjectManifest; members: ArchiveFile[] }
  | { type: 'unpack'; requestId: number; bytes: Uint8Array }

export type ProjectWorkerResponse =
  | { type: 'pack-ok'; requestId: number; bytes: Uint8Array }
  | { type: 'unpack-ok'; requestId: number; manifest: ProjectManifest; members: [string, Uint8Array][] }
  | { type: 'error'; requestId: number; message: string; words?: Message }

const post = (msg: ProjectWorkerResponse, transfer: Transferable[] = []) => reply(msg, transfer)

self.onmessage = (e: MessageEvent<ProjectWorkerRequest>) => {
  const msg = e.data
  try {
    if (msg.type === 'pack') {
      const bytes = packProject(msg.manifest, msg.members)
      post({ type: 'pack-ok', requestId: msg.requestId, bytes }, [bytes.buffer])
    } else {
      const { manifest, members } = unpackProject(msg.bytes)
      const list = [...members.entries()]
      post(
        { type: 'unpack-ok', requestId: msg.requestId, manifest, members: list },
        list.map(([, b]) => b.buffer),
      )
    }
  } catch (err) {
    // The error's own words go with it, to be shown in the language on screen.
    post({ type: 'error', requestId: msg.requestId, message: err instanceof Error ? err.message : String(err), ...(err instanceof MessageError ? { words: err.words } : {}) })
  }
}
