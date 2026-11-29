// SPDX-License-Identifier: AGPL-3.0-only
// The texture worker: a 3MF's packed images unpacked and decoded off the main
// thread, so the page keeps answering while a large texture is read. Started
// for one package and let go once it has answered (core/textureClient); it
// holds nothing. The decoded pixels go back transferred, not copied.

import { ArchiveLimitError } from './parsers/archiveLimits'
import { extractTextures } from './parsers/threemfTextures'
import { decodeImage, decodesOffscreen } from './textureDecode'
import type { TextureRequest, TextureResponse } from './textureClient'

const scope = self as unknown as {
  onmessage: ((ev: MessageEvent<TextureRequest>) => void) | null
  postMessage(msg: TextureResponse, transfer?: Transferable[]): void
}

scope.onmessage = async ({ data }) => {
  try {
    const out = await extractTextures(data.bytes, data.limits, decodesOffscreen() ? decodeImage : null)
    const transfer = [...out.images.map((i) => i.rgba.buffer), ...out.packed.map((p) => p.bytes.buffer)]
    scope.postMessage({ type: 'ok', ...out }, [...new Set(transfer)] as Transferable[])
  } catch (error) {
    scope.postMessage({
      type: 'error',
      limit: error instanceof ArchiveLimitError,
      message: error instanceof Error ? error.message : String(error),
    })
  }
}
