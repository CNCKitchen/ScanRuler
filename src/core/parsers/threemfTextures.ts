// SPDX-License-Identifier: AGPL-3.0-only
// The images a 3MF packs for its textures, got out of the package. Unpacking
// and decoding them is the slow part of opening a textured 3MF — a 4K PNG
// takes about a second — so it is done in a worker of its own
// (core/textureWorker), started only for a package that holds any: whether it
// does is read off the zip's directory here, on the main thread, without
// unpacking anything. The same pass holds the package to its size limits
// (archiveLimits), so a package past them is refused before a worker starts.
//
// The package's thumbnails, under Metadata/, are not the part's.

import { unzipSync } from 'fflate'
import { ArchiveLimitError, limitedArchiveFilter, THREE_MF_LIMITS, type ArchiveLimits } from './archiveLimits'
import type { TextureImage } from './objTexture'

/** Whether a member of a 3MF is one of its texture images. */
export const isPackedTexture = (name: string): boolean => /\.(png|jpe?g)$/i.test(name) && !/^\/?metadata\//i.test(name)

/** How many texture images the package holds, read off its directory. Past
 *  the limits, ArchiveLimitError. A package that cannot be read holds none
 *  here: the mesh worker says what is wrong with it. */
export function countPackedTextures(bytes: Uint8Array, limits: ArchiveLimits = THREE_MF_LIMITS): number {
  const counted = limitedArchiveFilter((f) => isPackedTexture(f.name), limits)
  let found = 0
  try {
    // Every member is turned down once counted, so nothing is unpacked.
    unzipSync(bytes, {
      filter: (f) => {
        if (counted(f)) found++
        return false
      },
    })
  } catch (error) {
    if (error instanceof ArchiveLimitError) throw error
    return 0
  }
  return found
}

/** The texture images unpacked, by their path in the package. */
export function unpackTextures(bytes: Uint8Array, limits: ArchiveLimits = THREE_MF_LIMITS): { name: string; bytes: Uint8Array }[] {
  let packed: Record<string, Uint8Array>
  try {
    packed = unzipSync(bytes, { filter: limitedArchiveFilter((f) => isPackedTexture(f.name), limits) })
  } catch (error) {
    if (error instanceof ArchiveLimitError) throw error
    throw new Error('its texture images could not be unpacked — the file is damaged')
  }
  return Object.entries(packed).map(([name, data]) => ({ name, bytes: data }))
}

/** What a texture worker hands back: the images decoded, and those it could
 *  not decode where it runs (no OffscreenCanvas there), still packed for
 *  the page to decode. */
export interface ExtractedTextures {
  images: TextureImage[]
  packed: { name: string; bytes: Uint8Array }[]
}

/** Unpack the package's texture images and decode each with `decode`, or
 *  keep it packed where `decode` is null. An image that does not decode is
 *  left out, and the scan reads as if the package had not held it: the
 *  parser names it missing. */
export async function extractTextures(
  bytes: Uint8Array,
  limits: ArchiveLimits,
  decode: ((name: string, bytes: Uint8Array) => Promise<TextureImage>) | null,
): Promise<ExtractedTextures> {
  const out: ExtractedTextures = { images: [], packed: [] }
  for (const file of unpackTextures(bytes, limits)) {
    if (!decode) out.packed.push(file)
    else {
      const img = await decode(file.name, file.bytes).catch(() => null)
      if (img) out.images.push(img)
    }
  }
  return out
}
