// SPDX-License-Identifier: AGPL-3.0-only
// A texture image decoded to RGBA, the way the parsers sample it: on the page
// for the files that come with a textured OBJ or GLB, in the texture worker
// for a 3MF's packed images (core/textureWorker).

import { assertImageDecodable } from './flat/image'
import type { TextureImage } from './parsers/objTexture'

/** Whether images can be decoded off the page here: a worker with
 *  OffscreenCanvas. */
export const decodesOffscreen = (): boolean => typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function'

export async function decodeImage(name: string, bytes: Uint8Array): Promise<TextureImage> {
  // Colours as the file has them: no colour management, and no
  // premultiplying, which would darken whatever the alpha channel holds.
  assertImageDecodable(name, bytes)
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  try {
    const { width, height } = bitmap
    const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height })
    const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null
    if (!ctx) throw new Error('No 2D canvas to read the texture with.')
    ctx.drawImage(bitmap, 0, 0)
    return { name, width, height, rgba: ctx.getImageData(0, 0, width, height).data }
  } finally {
    bitmap.close()
  }
}
