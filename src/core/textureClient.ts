// SPDX-License-Identifier: AGPL-3.0-only
// The page's side of the texture worker (textureWorker.ts): one worker for
// one 3MF, terminated once it has answered or failed. The package's bytes go
// over as a copy — the page keeps them for the mesh worker and the project.
// A worker that fails fails the import: the part is not opened without the
// colours its file gives it, and the message says why.

import { ArchiveLimitError, type ArchiveLimits } from './parsers/archiveLimits'
import type { ExtractedTextures } from './parsers/threemfTextures'

export interface TextureRequest {
  bytes: Uint8Array
  limits: ArchiveLimits
}

export type TextureResponse =
  | ({ type: 'ok' } & ExtractedTextures)
  | { type: 'error'; limit: boolean; message: string }

const failed = (why: string) => new Error(`The textures in this 3MF could not be read: ${why}. The file was not opened.`)

/** The package's texture images, unpacked and decoded in a worker. */
export function extractTexturesOffThread(bytes: Uint8Array, limits: ArchiveLimits): Promise<ExtractedTextures> {
  return new Promise<ExtractedTextures>((resolve, reject) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('./textureWorker.ts', import.meta.url), { type: 'module' })
    } catch (error) {
      reject(failed(`no worker could be started to read them (${error instanceof Error ? error.message : String(error)})`))
      return
    }
    const done = (settle: () => void) => {
      worker.onmessage = worker.onerror = worker.onmessageerror = null
      worker.terminate()
      settle()
    }
    worker.onmessage = ({ data }: MessageEvent<TextureResponse>) => {
      if (data?.type === 'ok') done(() => resolve({ images: data.images, packed: data.packed }))
      else if (data?.type === 'error') done(() => reject(data.limit ? new ArchiveLimitError() : failed(data.message)))
      else done(() => reject(failed('the worker reading them gave an answer it should not')))
    }
    worker.onerror = (e: ErrorEvent) => {
      e.preventDefault?.()
      done(() => reject(failed(`the worker reading them stopped${e.message ? ` (${e.message})` : ''}`)))
    }
    worker.onmessageerror = () => done(() => reject(failed('the worker reading them gave an unreadable answer')))
    worker.postMessage({ bytes, limits } satisfies TextureRequest)
  })
}
