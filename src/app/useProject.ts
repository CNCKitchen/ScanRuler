// SPDX-License-Identifier: AGPL-3.0-only
// Saving the session as a project and opening one: the data half is in
// ./project, the archive in core/project. What is left here is the order
// things have to happen in on load — scan, its alignment, reference, image,
// then the stores, then everything that is measured rather than stored.

import { english, msg, sentences, t, wordsOf, type Message, type Words } from '../i18n'
import { meshUnitsOf } from '../core/meshUnits'
import { useRef, type RefObject } from 'react'
import type { ElementKind } from '../core/types'
import type { MeshWorkerClient } from '../core/workerClient'
import type { SceneManager } from '../viewer/SceneManager'
import { useStore } from '../state/store'
import { creaseSetting } from '../core/geometry/crease'
import { useDeviation } from '../state/deviationStore'
import { useThickness } from '../state/thicknessStore'
import { useFlat } from '../state/flatStore'
import { forgetKeptParts, keepUnownedParts, projectSections } from './projectSections'
import { ProjectClient, ProjectTooLargeError } from '../core/project/projectClient'
import { isProjectName, PROJECT_EXTENSION, projectStem, rigidFromJson, startsAsProject } from '../core/project/manifest'
import { saveFile } from './exports'
import { projectSaveName } from './projectRevisions'
import { usePrefs } from '../state/prefsStore'
import {
  blankManifest,
  prepareProjectState,
  collectProject,
  projectHasContent,
  readAs,
  sessionIsDirty,
  type SourceFiles,
} from './project'
import { APP_VERSION } from '../version'
import { useRecovery } from './useRecovery'
import type { PackedProject } from '../commands/host'
import type { ImportQueue } from './importQueue'
import { prepareScan, prepareNominal, prepareImage, runImport, runImportDone, type PreparedScan, type PreparedNominal, type PreparedImage } from './imports'
import { bundleFiles } from './scanFiles'
import { MemoryFile } from '../core/sourceFile'
import { identityRigid, rigidInvert } from '../core/deviation/rigid'
import { HeldCloudCache, storedProject } from './heldCloud'
import { pluginBusy } from '../commands/activity'

/** A project by its name: `.scanruler`, or that with a count a browser
 *  put after it (isProjectName). */
export const isProjectFile = (name: string) => isProjectName(name)

/** A project by what it holds, for a file whose name says nothing a project
 *  or a model would: a renamed or oddly saved project still opens. */
export const holdsProject = async (file: File): Promise<boolean> => {
  try {
    return startsAsProject(new Uint8Array(await file.slice(0, 64).arrayBuffer()))
  } catch {
    return false
  }
}

/** The status line's word on the elements whose surface was not found
 *  again on opening — their saved fits stand; null when there are none. */
export function lostSurfaces(lost: readonly { name: string; failed: Words | null }[]): Message | null {
  if (lost.length === 0) return null
  const names: Words[] = lost.map((j) => j.name)
  const list = names.length === 1
    ? names[0]
    : msg('project.list.and', { head: names.slice(0, -1).reduce((a, b) => msg('project.list.comma', { a, b })), last: names[names.length - 1] })
  return msg('project.lostSurfaces', { n: lost.length, names: list, why: lost[0].failed ?? '' })
}

export function useProject({
  sources,
  clientRef,
  sceneRef,
  elementScope,
  imports,
  commitScan,
  commitNominal,
  commitImage,
  runEdgeDetect,
  runFit,
  runDeviation,
  runThickness,
}: {
  sources: RefObject<SourceFiles>
  clientRef: RefObject<MeshWorkerClient | null>
  sceneRef: RefObject<SceneManager | null>
  elementScope: RefObject<Uint32Array | null>
  imports: ImportQueue
  commitScan: (scan: PreparedScan | null) => void
  commitNominal: (nominal: PreparedNominal | null) => void
  commitImage: (image: PreparedImage | null) => void
  runEdgeDetect: () => Promise<void>
  /** Resolves to why the fit failed, or null. */
  runFit: (id: number, kind: ElementKind, seeds: number[], selection?: Uint32Array, regionsOnly?: boolean) => Promise<string | null>
  runDeviation: () => Promise<void>
  runThickness: () => Promise<void>
}) {
  const projectClient = useRef<ProjectClient | null>(null)
  const previousName = useRef<string | undefined>(undefined)
  const previousProjectFileName = useRef<string | undefined>(undefined)
  const saving = useRef(false)
  const client = () => (projectClient.current ??= new ProjectClient())
  const capture = () => collectProject(sources.current, elementScope.current, APP_VERSION)
  // A cloud thinned as it was read, or too large to pack, goes into a
  // project or a checkpoint as the points the worker holds: in the frame of
  // its file, the alignment put on again on opening, as Cloud Tools writes
  // an edit.
  const heldCloud = useRef<HeldCloudCache | null>(null)
  heldCloud.current ??= new HeldCloudCache((alignment) => {
    const s = useStore.getState()
    return clientRef.current!.heldCloud(
      alignment ? rigidInvert(alignment) : identityRigid(),
      sceneRef.current?.scanFileColors() ?? null,
      // i18n-ok: the PLY header's own comment, a file format's words
      `${s.fileName ?? 'scan'} as held by ScanRuler`,
    )
  })
  const stored = (snapshot: ReturnType<typeof capture>) => storedProject(snapshot, sources, useStore.getState(), heldCloud.current!)
  const recovery = useRecovery(capture, () => imports.busy || useStore.getState().busy, (file) => openProjectDone(file, true), async (snapshot) => (await stored(snapshot))?.project ?? null)

  /** The session as a project file, and the session marked saved — what
   *  Save Project downloads and project.save hands back. One past `maxBytes`
   *  is refused, and the session stays unsaved. `write` takes the file where
   *  it goes and says the name it went under. */
  const packProject = (maxBytes = Infinity, write?: (packed: { name: string; parts: Uint8Array[] }) => string) => imports.run(async (): Promise<PackedProject> => {
    const store = useStore.getState()
    if (!projectHasContent(sources.current)) return { error: english(msg('project.nothingToSave')) }
    store.setError(null)
    useStore.setState({ busy: true, statusText: msg('project.saving') })
    try {
      const snapshot = capture()
      // Nothing changes the scan while this runs in the import queue.
      const { project: saved, word: heldWord } = (await stored(snapshot)) ?? { project: snapshot, word: null }
      // Given up in the worker once past maxBytes, not built whole first.
      let parts: Uint8Array[]
      try {
        parts = await client().pack(saved.manifest, saved.members, Number.isFinite(maxBytes) ? maxBytes : undefined)
      } catch (e) {
        if (!(e instanceof ProjectTooLargeError)) throw e
        useStore.setState({ busy: false, statusText: '' })
        return { tooLarge: e.size }
      }
      const size = parts.reduce((sum, part) => sum + part.byteLength, 0)
      const stem = projectStem(store.projectName, store.fileName, useFlat.getState().imageName)
      const savedName = write?.({ name: `${stem}.${PROJECT_EXTENSION}`, parts })
      // The session as captured, not as packed: it is what later captures
      // are compared with.
      recovery.markSaved(snapshot)
      useStore.setState({
        busy: false,
        statusText: sentences([
          savedName
            ? msg('project.saved.as', { name: savedName, size: (size / 1e6).toFixed(1) })
            : msg('project.saved', { size: (size / 1e6).toFixed(1) }),
          ...(heldWord ? [heldWord] : []),
        ]),
      })
      return { name: `${stem}.${PROJECT_EXTENSION}`, parts, size }
    } catch (e) {
      if (projectClient.current?.dead) projectClient.current = null
      useStore.setState({ busy: false, statusText: '' })
      const error = msg('project.saveFailed', { why: wordsOf(e) })
      store.setError(error)
      return { error: english(error) }
    }
  })

  const saveProject = async () => {
    if (saving.current) return
    if (!projectHasContent(sources.current)) {
      useStore.getState().setError(msg('project.nothingToSave'))
      return
    }
    saving.current = true
    try {
      const store = useStore.getState()
      const projectFileName = `${projectStem(store.projectName, store.fileName, useFlat.getState().imageName)}.${PROJECT_EXTENSION}`
      // Numbered unless that is switched off in Settings: then the name is
      // the project's own each time, and the revision reached is left where
      // it stands for when numbering is switched on again.
      const numbered = usePrefs.getState().saveRevisions
      const name = projectSaveName(projectFileName, previousName.current, previousProjectFileName.current, numbered)
      await packProject(Infinity, ({ parts }) => {
        // A Blob of the parts, never one buffer: blob storage takes it to
        // disk as the download needs it, and nothing reads it back here.
        saveFile(name, new Blob(parts as BlobPart[], { type: 'application/zip' }))
        if (numbered) {
          previousName.current = name
          previousProjectFileName.current = projectFileName
        }
        return name
      })
    } catch (error) {
      useStore.getState().setError(msg('project.saveFailed', { why: wordsOf(error) }))
    } finally { saving.current = false }
  }

  /** A workspace's own machinery at work on the scan (registerBusy): a
   *  project is not put under it, as a scan is not (scanImport). Asked at the
   *  head of the import queue, so it sees work started while this waited. */
  const pluginRefuses = (what: 'open' | 'new'): boolean => {
    const busy = pluginBusy()
    if (busy) useStore.getState().setError(msg(what === 'open' ? 'project.pluginBusy.open' : 'project.pluginBusy.new', { busy }))
    return busy !== null
  }

  /** Open a project in place of the session — after asking, when there is
   *  work to lose, unless the caller has settled that (`settled`). */
  const openProject = (file: File, recovered = false, settled = false) => openProjectDone(file, recovered, settled).then(() => {})

  /** openProject, resolving to whether the project was opened: not when it
   *  was declined or refused, nor when it failed (shown as the error). */
  const openProjectDone = (file: File, recovered = false, settled = false) => runImportDone(imports, msg('project.reading'), async () => {
    const meshClient = clientRef.current!
    let scan: PreparedScan | null = null
    let nominal: PreparedNominal | null = null
    let image: PreparedImage | null = null
    let committed = false
    try {
      const { manifest, members } = await client().unpack(file)
      const applyState = prepareProjectState(manifest, members)
      const memberFile = (member: string, name: string) => {
        const bytes = members.get(member)
        if (!bytes) throw new Error(`Project is missing ${member}.`)
        // Not copied: a MemoryFile's reads are copies, so what goes to a
        // worker is never the member's own buffer.
        return new MemoryFile(bytes, name)
      }
      // Check every referenced member before allocating candidate geometry.
      const scanFile = manifest.scan && memberFile(manifest.scan.member, readAs(manifest.scan.fileName, manifest.scan.member))
      // The files that came with it, under the names they came under.
      const companions = (manifest.scan?.companions ?? []).map((c) => memberFile(c.member, c.fileName))
      const ref = manifest.deviation.reference
      const nominalFile = ref && memberFile(ref.member, ref.fileName)
      const img = manifest.flat.image
      const imageFile = img && memberFile(img.member, img.fileName)
      const alignment = manifest.scan?.appliedAlignment ? rigidFromJson(manifest.scan.appliedAlignment) : null
      if (alignment && (alignment.r.length !== 9 || alignment.t.length !== 3 || ![...alignment.r, ...alignment.t].every(Number.isFinite))) {
        throw new Error('Malformed project: scan alignment.')
      }
      const scope = manifest.deviation.scope ? Uint32Array.from(manifest.deviation.scope) : null
      // Preparation never changes stores, original bytes, the viewport, or
      // the worker's current scan/reference. Any member may still fail here.
      // A member saved in other units is read in millimetres from them again,
      // the way it was when it came in; the manifest checked the value.
      // A cloud the app held and wrote is read as it is: thinned already.
      const held = manifest.scan?.heldCloud === true
      if (scanFile) scan = await prepareScan(meshClient, sceneRef.current!, bundleFiles([scanFile, ...companions])!, creaseSetting(useStore.getState()), alignment ?? undefined, meshUnitsOf(manifest.scan?.units) ?? 'mm', manifest.scan?.scale ?? 1, held ? undefined : manifest.scan?.maxPoints) // units-ok: the file's own units, an id
      if (scan && held) scan.source.held = true
      if (nominalFile) nominal = await prepareNominal(meshClient, sceneRef.current!, nominalFile, meshUnitsOf(ref?.units) ?? 'mm') // units-ok: the file's own units, an id
      if (imageFile) image = await prepareImage(imageFile)

      await meshClient.commitImport({ scan: scan?.id ?? null, nominal: nominal?.id ?? null })
      commitScan(scan)
      commitNominal(nominal)
      commitImage(image)
      committed = true
      // The scan keeps the name it was opened under, whatever the file it
      // is now kept as.
      useStore.setState({ appliedAlignment: alignment, ...(manifest.scan ? { fileName: manifest.scan.fileName } : {}) })
      elementScope.current = scope
      applyState()
      useDeviation.setState((s) => ({ scopeVersion: s.scopeVersion + 1 }))
      // What of the project no section here owns is kept, to be written back.
      const unowned = keepUnownedParts(manifest, members)
      void runEdgeDetect()

      // What the sections keep in the archive's own files, back in place —
      // before anything is measured, which may be measured on it.
      const present = projectSections().filter((s) => manifest[s.key] !== undefined)
      for (const section of present) await section.restore?.(manifest[section.key], { manifest, members })

      // ---- everything measured rather than stored ----
      const jobs: Promise<{ name: string; failed: string | null }>[] = []
      for (const el of useStore.getState().elements) {
        if (el.source.type !== 'fitted') continue
        // The fit as saved stands: only the surface it was measured on is
        // read again. Fitted anew it can land elsewhere, and what was built
        // on it moves with no edit (one without a saved fit is fitted).
        jobs.push(runFit(el.id, el.kind, el.source.seeds, el.source.selection, true).then((failed) => ({ name: el.name, failed })))
      }
      // A surface not found again leaves its element's saved fit standing:
      // the project is open, and the status says which. Its message is not
      // the error of the open.
      const lost = (await Promise.all(jobs)).filter((j) => j.failed !== null)
      if (lost.some((j) => j.failed === useStore.getState().errorText)) useStore.setState({ errorText: null })
      if (manifest.scan && manifest.deviation.align && useDeviation.getState().nominalName) {
        await runDeviation()
      }
      if (manifest.scan && manifest.thickness.measured) await runThickness()
      for (const section of present) await section.remeasure?.(manifest[section.key], { manifest, members })
      useThickness.setState({ probes: manifest.thickness.probes })
      useDeviation.setState({ probes: manifest.deviation.probes })

      sceneRef.current?.frameAll()
      const lostNote = lostSurfaces(lost)
      useStore.setState({
        busy: false,
        statusText: sentences([
          msg('project.opened', { name: file.name }),
          ...(lostNote ? [lostNote] : []),
          ...(unowned.length > 0 ? [msg('project.unowned')] : []),
        ]),
      })
      if (recovered) recovery.restored()
      else recovery.markSaved(capture())
      // Recovery files have synthetic names, not the last user-saved revision.
      previousName.current = recovered ? undefined : file.name
      const store = useStore.getState()
      previousProjectFileName.current = recovered ? undefined : `${projectStem(store.projectName, store.fileName, useFlat.getState().imageName)}.${PROJECT_EXTENSION}`
    } catch (e) {
      if (projectClient.current?.dead) projectClient.current = null
      throw e
    } finally {
      scan?.view.dispose()
      nominal?.view.dispose()
      if (!committed) image?.bitmap.close()
      await meshClient.discardImport([scan?.id, nominal?.id].filter((id): id is number => id !== undefined))
    }
  }, () => !pluginRefuses('open') && (settled || !sessionIsDirty() || window.confirm(t('project.confirmOpen'))))

  /** Start a new project in place of the session: the scan, the reference
   *  and the image closed, every measurement and every workspace's work let
   *  go, the settings back to the app's own and the name taken off — what
   *  opening an empty project does, in the workspace on screen. After
   *  asking, when there are changes not saved, unless the caller has
   *  settled that (`settled`). */
  const newProject = (settled = false) => runImport(imports, msg('project.starting'), async () => {
    const applyState = prepareProjectState(blankManifest(APP_VERSION))
    await clientRef.current!.commitImport({ scan: null, nominal: null })
    commitScan(null)
    commitNominal(null)
    commitImage(null)
    useStore.setState({ appliedAlignment: null })
    elementScope.current = null
    applyState()
    useDeviation.setState((s) => ({ scopeVersion: s.scopeVersion + 1 }))
    forgetKeptParts()
    sceneRef.current?.frameAll()
    useStore.setState({ busy: false, statusText: msg('project.new') })
    recovery.markSaved(capture())
    previousName.current = undefined
    previousProjectFileName.current = undefined
  }, () => !pluginRefuses('new') && (settled || !recovery.dirty || window.confirm(t('project.confirmNew'))))

  return { saveProject, packProject, openProject, newProject, recovery }
}
