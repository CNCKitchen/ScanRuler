// SPDX-License-Identifier: AGPL-3.0-only
// Reading a file in, short of putting it in place: the scan or the reference
// handed to the worker and built for the viewport, the image decoded, each
// held as prepared until its import commits it. A project prepares all its
// members before committing any, so one that fails leaves the session as it
// was; and busy and errors are reported for the import as a whole
// (runImport), not member by member.

import type { MeshWorkerClient, LoadedScan, LoadedNominal } from '../core/workerClient'
import type { CreaseSetting } from '../core/geometry/crease'
import type { Rigid } from '../core/deviation/rigid'
import type { SceneManager } from '../viewer/SceneManager'
import { grayscaleOf } from '../core/flat/edgeClient'
import { assertImageDecodable, imagePixelsPerMm } from '../core/flat/image'
import { isPdf, pdfScan, type PdfScan } from '../core/flat/pdf'
import { isModelFile, isReferenceFile, isTextureFile, saysOwnUnits } from '../core/formats'
import type { MeshUnits } from '../core/meshUnits'
import { useStore } from '../state/store'
import { ImportQueue, type PreparedView } from './importQueue'
import type { SourceFiles } from './project'
import { companionBytes, companionsOf, scanCompanions } from './scanFiles'
import { keptSource } from '../core/sourceFile'

export interface PreparedScan {
  id: number
  mesh: LoadedScan
  source: NonNullable<SourceFiles['scan']>
  view: PreparedView
}
export interface PreparedNominal {
  id: number
  mesh: LoadedNominal
  source: NonNullable<SourceFiles['reference']>
  view: PreparedView
}
export interface PreparedImage {
  source: NonNullable<SourceFiles['image']>
  bitmap: ImageBitmap
  gray: ReturnType<typeof grayscaleOf>
  meta: ReturnType<typeof imagePixelsPerMm>
  /** How many pages the file has: a PDF's first is the one opened. */
  pages: number
}

/** Busy/error reporting belongs to the whole import, not its individual
 *  members. Failures preserve the session and its previous status message. */
export function runImport(
  queue: ImportQueue,
  statusText: string,
  job: () => Promise<void>,
  shouldStart: () => boolean = () => true,
): Promise<void> {
  return queue.run(async () => {
    if (!shouldStart()) return
    const previousStatus = useStore.getState().statusText
    useStore.setState({ busy: true, errorText: null, statusText })
    try {
      await job()
    } catch (e) {
      useStore.setState({ statusText: previousStatus, errorText: e instanceof Error ? e.message : String(e) })
    } finally {
      useStore.setState({ busy: false })
    }
  })
}

/** What a model prepared without a viewport puts on screen: nothing. */
const NO_VIEW: PreparedView = { commit() {}, dispose() {} }

/** `given` is what the file's coordinates are in; the worker reads it in
 *  millimetres, and the source remembers the units so a project or a worker
 *  restart reads the same bytes the same way. A 3MF or a GLB says its own
 *  units, and the worker reads them there, so it is taken as it is whatever
 *  `given` says. The files that came with a textured OBJ (see scanFiles) are kept
 *  in the source beside it, and the part wears the colours they give it —
 *  or that a 3MF's or a GLB's packed images give it. Without a viewport — a test, a
 *  headless run — the model goes to the worker alone. */
export async function prepareScan(client: MeshWorkerClient, scene: SceneManager | null, file: File, crease: CreaseSetting, transform?: Rigid, given: MeshUnits = 'mm', scale = 1): Promise<PreparedScan> {
  if (!isModelFile(file.name)) throw new Error(isTextureFile(file.name)
    ? `${file.name} is part of a textured scan — open it together with its OBJ (pick or drop the OBJ, the .mtl and the image at once, or drop their folder).`
    : 'Unsupported file type — use STL, PLY, OBJ, 3MF, GLB or STEP.')
  const units = saysOwnUnits(file.name) ? 'mm' : given // units-ok: a 3MF or GLB is read in millimetres, a MeshUnits id
  const buffer = await file.arrayBuffer()
  const extras = await companionBytes(companionsOf(file))
  // A copy of the bytes is kept, or for a large scan the file itself (see
  // core/sourceFile): the buffer goes to the worker.
  const source = { name: file.name, file: keptSource(file, buffer), units, ...(scale !== 1 ? { scale } : {}), ...(extras.length > 0 ? { companions: extras } : {}) }
  const companions = await scanCompanions(file.name, new Uint8Array(buffer), extras)
  const { id, mesh } = await client.prepareScan(file.name, buffer, crease, transform, units, companions, scale)
  try {
    const view = scene ? scene.prepareMesh(mesh.positions, mesh.indices, mesh.normals, mesh.wireSlots, mesh.copyOf, mesh.colors ?? null) : NO_VIEW
    return { id, mesh, source, view }
  } catch (e) {
    await client.discardImport([id])
    throw e
  }
}

export async function prepareNominal(client: MeshWorkerClient, scene: SceneManager | null, file: File, given: MeshUnits = 'mm'): Promise<PreparedNominal> {
  if (!isReferenceFile(file.name)) throw new Error('Unsupported file type — use STL, PLY, OBJ, 3MF, GLB or STEP.')
  const units = saysOwnUnits(file.name) ? 'mm' : given // units-ok: a 3MF or GLB is read in millimetres, a MeshUnits id
  const buffer = await file.arrayBuffer()
  const source = { name: file.name, file: keptSource(file, buffer), units }
  const { id, mesh } = await client.prepareNominal(file.name, buffer, units)
  try {
    const view = scene ? scene.prepareNominal(mesh.positions, mesh.indices, mesh.normals, mesh.wireSlots) : NO_VIEW
    return { id, mesh, source, view }
  } catch (e) {
    await client.discardImport([id])
    throw e
  }
}

/** A flatbed scan: a PNG or JPEG, whose header says its dpi, or a PDF, whose
 *  page says how large the scan on it is drawn (see core/flat/pdf). Either
 *  way it is decoded upside down, the document frame being y-up (see
 *  FlatScene.setImage). */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const pdf = isPdf(bytes) ? pdfScan(file.name, bytes) : null
  if (!pdf) assertImageDecodable(file.name, bytes)
  else if (pdf.pixels.kind === 'jpeg') assertImageDecodable(file.name, pdf.pixels.bytes)
  const meta = pdf ? pdf.pxPerMm : imagePixelsPerMm(bytes)
  const bitmap = pdf ? await pdfBitmap(pdf) : await createImageBitmap(file, { imageOrientation: 'flipY' })
  try {
    return { source: { name: file.name, bytes }, bitmap, gray: grayscaleOf(bitmap), meta, pages: pdf?.pages ?? 1 }
  } catch (e) {
    bitmap.close()
    throw e
  }
}

/** The scan a PDF holds, standing as it does on its page. */
async function pdfBitmap(pdf: PdfScan): Promise<ImageBitmap> {
  const source = pdf.pixels.kind === 'jpeg'
    ? new Blob([pdf.pixels.bytes as BlobPart], { type: 'image/jpeg' })
    : new ImageData(pdf.pixels.data as ImageDataArray, pdf.width, pdf.height)
  if (!pdf.turn) return createImageBitmap(source, { imageOrientation: 'flipY' })
  const stored = await createImageBitmap(source)
  try {
    const canvas = new OffscreenCanvas(pdf.turn.width, pdf.turn.height)
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(...pdf.turn.matrix)
    ctx.drawImage(stored, 0, 0)
    return await createImageBitmap(canvas, { imageOrientation: 'flipY' })
  } finally {
    stored.close()
  }
}
