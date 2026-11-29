// SPDX-License-Identifier: AGPL-3.0-only
// A textured 3MF's images are unpacked and decoded in a worker, not on the
// page: a 4K texture held the page still for a second. A package without
// textures starts no worker, what the page reads before starting one is the
// zip's directory alone, the worker is let go once it has answered, and a
// worker that fails fails the import with a message that says so.
//
// There is no browser here: Worker is a stand-in that runs the worker's own
// extraction in this thread and answers on a timer, as a real one would.
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { scanCompanions } from '../src/app/scanFiles'
import { countPackedTextures, extractTextures, unpackTextures } from '../src/core/parsers/threemfTextures'
import type { TextureImage } from '../src/core/parsers/objTexture'
import type { TextureRequest, TextureResponse } from '../src/core/textureClient'

/** Decoding as a stand-in: the first four bytes are the one pixel. */
vi.mock('../src/core/textureDecode', () => ({
  decodesOffscreen: () => true,
  decodeImage: async (name: string, bytes: Uint8Array): Promise<TextureImage> => ({ name, width: 1, height: 1, rgba: Uint8ClampedArray.from(bytes.subarray(0, 4)) }),
}))
const { decodeImage } = await import('../src/core/textureDecode')

type Behaviour = 'extract' | 'extract-packed' | 'crash'

class FakeWorker {
  static made: FakeWorker[] = []
  static behaviour: Behaviour = 'extract'
  onmessage: ((e: { data: TextureResponse }) => void) | null = null
  onerror: ((e: { message: string; preventDefault(): void }) => void) | null = null
  onmessageerror: (() => void) | null = null
  posted: TextureRequest | null = null
  terminated = false
  constructor(readonly url: URL) {
    FakeWorker.made.push(this)
  }
  postMessage(msg: TextureRequest) {
    this.posted = msg
    const answer = (data: TextureResponse) => setTimeout(() => this.onmessage?.({ data }), 0)
    if (FakeWorker.behaviour === 'crash') {
      setTimeout(() => this.onerror?.({ message: 'out of memory', preventDefault() {} }), 0)
      return
    }
    // What textureWorker.ts does with the request.
    extractTextures(msg.bytes, msg.limits, FakeWorker.behaviour === 'extract' ? decodeImage : null).then(
      (out) => answer({ type: 'ok', ...out }),
      (error: Error) => answer({ type: 'error', limit: error.name === 'ArchiveLimitError' || /archive size limits/.test(error.message), message: error.message }),
    )
  }
  terminate() {
    this.terminated = true
  }
}

beforeEach(() => {
  FakeWorker.made = []
  FakeWorker.behaviour = 'extract'
  vi.stubGlobal('Worker', FakeWorker)
  // The page can decode images; nothing here should need it to.
  vi.stubGlobal('createImageBitmap', () => {
    throw new Error('decoded on the page')
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const RELS = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'
const MODEL = '<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object></resources><build><item objectid="1"/></build></model>'

/** A texture's bytes: its "pixel" first, then enough to deflate. */
const SKIN = Uint8Array.from({ length: 4096 }, (_, i) => (i < 4 ? [200, 100, 50, 255][i] : (i * 7) % 251))

function pack(extra: Record<string, Uint8Array> = {}): Uint8Array {
  return zipSync({ '_rels/.rels': strToU8(RELS), '3D/3dmodel.model': strToU8(MODEL), ...extra }, { level: 9 })
}

/** The package with one member's deflated data broken, its directory whole. */
function broken(zip: Uint8Array, member: string): Uint8Array {
  const out = zip.slice()
  const view = new DataView(out.buffer)
  for (let i = 0; i + 30 <= out.length; i++) {
    if (view.getUint32(i, true) !== 0x04034b50) continue
    const nameLength = view.getUint16(i + 26, true)
    const name = new TextDecoder().decode(out.subarray(i + 30, i + 30 + nameLength))
    // A deflate block of type 3, which does not exist.
    if (name === member) out[i + 30 + nameLength + view.getUint16(i + 28, true)] = 0xff
  }
  return out
}

describe('what the page reads of a 3MF before any worker', () => {
  it('counts the texture images off the directory, thumbnails left out', () => {
    expect(countPackedTextures(pack())).toBe(0)
    expect(countPackedTextures(pack({ 'Metadata/thumbnail.png': SKIN }))).toBe(0)
    expect(countPackedTextures(pack({ '3D/Textures/skin.png': SKIN, 'Metadata/thumbnail.png': SKIN }))).toBe(1)
    expect(countPackedTextures(new Uint8Array([1, 2, 3]))).toBe(0)
  })

  it('unpacks nothing to count: a texture whose data is broken still counts', () => {
    const zip = broken(pack({ '3D/Textures/skin.png': SKIN }), '3D/Textures/skin.png')
    expect(countPackedTextures(zip)).toBe(1)
    expect(() => unpackTextures(zip)).toThrow(/could not be unpacked/)
  })
})

describe('a 3MF’s textures', () => {
  it('start no worker when the package has none', async () => {
    expect(await scanCompanions('plain.3mf', pack({ 'Metadata/thumbnail.png': SKIN }), [])).toBeUndefined()
    expect(FakeWorker.made).toHaveLength(0)
  })

  it('are refused past the size limits before a worker starts', async () => {
    const limits = { members: 10, entryBytes: 1 << 20, totalBytes: 1000 }
    await expect(scanCompanions('large.3mf', pack({ '3D/Textures/skin.png': SKIN }), [], limits)).rejects.toThrow(/supported archive size limits/)
    expect(FakeWorker.made).toHaveLength(0)
  })

  it('are unpacked and decoded in a worker, which is let go once it has answered', async () => {
    const zip = pack({ '3D/Textures/skin.png': SKIN })
    const got = await scanCompanions('skin.3mf', zip, [])
    expect(FakeWorker.made).toHaveLength(1)
    const [worker] = FakeWorker.made
    expect(worker.url.pathname).toMatch(/textureWorker\.ts$/)
    expect(Array.from(worker.posted!.bytes)).toEqual(Array.from(zip))
    expect(worker.terminated).toBe(true)
    expect(got?.images.map((i) => [i.name, Array.from(i.rgba)])).toEqual([['3D/Textures/skin.png', [200, 100, 50, 255]]])
  })

  it('are decoded on the page when the worker could not, as it hands them back packed', async () => {
    FakeWorker.behaviour = 'extract-packed'
    const got = await scanCompanions('skin.3mf', pack({ '3D/Textures/skin.png': SKIN }), [])
    expect(got?.images.map((i) => Array.from(i.rgba))).toEqual([[200, 100, 50, 255]])
    expect(FakeWorker.made[0].terminated).toBe(true)
  })

  it('fail the import, saying why, when the worker stops', async () => {
    FakeWorker.behaviour = 'crash'
    await expect(scanCompanions('skin.3mf', pack({ '3D/Textures/skin.png': SKIN }), [])).rejects.toThrow(
      /textures in this 3MF could not be read: the worker reading them stopped \(out of memory\)\. The file was not opened\./,
    )
    expect(FakeWorker.made[0].terminated).toBe(true)
  })

  it('fail the import when a texture cannot be unpacked', async () => {
    const zip = broken(pack({ '3D/Textures/skin.png': SKIN }), '3D/Textures/skin.png')
    await expect(scanCompanions('skin.3mf', zip, [])).rejects.toThrow(/textures in this 3MF could not be read: its texture images could not be unpacked — the file is damaged/)
    expect(FakeWorker.made[0].terminated).toBe(true)
  })

  it('are left out where nothing can decode an image, with no worker started', async () => {
    vi.stubGlobal('createImageBitmap', undefined)
    expect(await scanCompanions('skin.3mf', pack({ '3D/Textures/skin.png': SKIN }), [])).toBeUndefined()
    expect(FakeWorker.made).toHaveLength(0)
  })
})
