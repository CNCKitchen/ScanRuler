// SPDX-License-Identifier: AGPL-3.0-only
// The instruction of the moment above the model, as pure functions of what
// the 3D Measure workspace holds: which slot a click would fill, what the
// marking gesture does, what to do next with an element being made, and the
// marking line of the deviation map's tools. App reads the state and shows
// the sentence; everything else the tool has to say goes to the status
// strip.

import { ALIGN_PICK_COUNT } from '../core/alignment'
import { dimensionTypeInfo, evaluateDimension } from '../core/dimensions'
import { creationMethod, type CreationMethod } from '../core/elements/construct'
import type { FitData } from '../core/types'
import type { MarkGesture } from '../state/markStore'
import { alignSlotPicks, picksItsPoints, sectionDraftReady, type AlignDraft, type DimensionDraft, type Draft, type Element, type Section, type SectionDraft } from '../state/store'
import { dimensionRefsOf, isShadow } from '../state/sectionModel'
import { markChipText } from '../ui/MarkTools'
import type { ScaleDraft } from '../state/scaleModel'
import { msg, type Words } from '../i18n'

type DraftMode = CreationMethod['mode'] | null

/** While a dimension is collecting references, which slot a viewport click
 *  would fill; a construction slot, a section or an alignment being set up
 *  invites clicks the same way. Null when nothing is waiting for one. */
export function openSlotHintOf(s: {
  draft: Draft | null
  draftMode: DraftMode
  sectionDraft: SectionDraft | null
  alignDraft: AlignDraft | null
  dimDraft: DimensionDraft | null
  elements: readonly Element[]
  /** The sections, which a dimension takes as planes. */
  sections?: readonly Section[]
  /** The Scale part box, while one of its rows collects two points. */
  scaleDraft?: ScaleDraft | null
}): Words | null {
  const { draft, draftMode, sectionDraft, alignDraft, dimDraft, elements } = s
  const scaling = s.scaleDraft
  if (!draft && scaling && scaling.pickRow !== null) {
    const row = scaling.refs[scaling.pickRow]
    const have = row?.kind === 'points' ? row.points.length : 0
    return msg(have === 0 ? 'stage.scale.firstEnd' : 'stage.scale.otherEnd', { no: have + 1 })
  }
  if (!draft && sectionDraft) {
    if (!sectionDraft.axis) return msg('stage.section.pickAxis')
    const saves = sectionDraft.editId !== undefined
    // A shadow's plane has no arrow: it is drawn in the middle of the part.
    if (isShadow(sectionDraft))
      return sectionDraftReady(sectionDraft)
        ? msg(saves ? 'stage.shadow.ready.save' : 'stage.shadow.ready.create')
        : msg('stage.shadow.tilt')
    return sectionDraftReady(sectionDraft)
      ? msg(saves ? 'stage.section.ready.save' : 'stage.section.ready.create')
      : msg('stage.section.slide')
  }
  if (!draft && alignDraft) {
    if (alignDraft.pickSlot !== null) {
      const need = ALIGN_PICK_COUNT[alignDraft.pickSlot]
      const have = alignSlotPicks(alignDraft, alignDraft.pickSlot).length
      return msg(`stage.align.pick.${alignDraft.pickSlot}`, { no: have + 1, of: need })
    }
    if (alignDraft.proposal) return msg('stage.align.proposal')
    return alignDraft.primary === null && alignDraft.primaryPicks.length === 0
      ? msg('stage.align.start')
      : msg('stage.align.more')
  }
  if (draft && draftMode === 'construct') {
    const method = creationMethod(draft.kind, draft.method)
    if (draft.pickSlot != null)
      return msg(picksItsPoints(draft) ? 'stage.construct.pointOrScan' : 'stage.construct.scan', {
        slot: method.slots[draft.pickSlot].label,
      })
    const empty = draft.refs.findIndex((r) => r === null)
    if (empty < 0) return null
    return msg('stage.construct.element', { slot: method.slots[empty].label })
  }
  if (draft || !dimDraft) return null
  const empty = dimDraft.refs.findIndex((r) => r === null)
  if (empty < 0) {
    const refs = dimensionRefsOf(elements, s.sections ?? [])
    const fits = dimDraft.refs.map((id) => refs.find((e) => e.id === id)?.fit)
    const ok =
      fits.every((f): f is FitData => f !== undefined) &&
      !evaluateDimension(dimDraft.type, fits, { anchor: dimDraft.anchor, basic: dimDraft.basic })
        .invalid
    return ok ? msg('stage.dim.ready') : null
  }
  return msg('stage.dim.element', { slot: dimensionTypeInfo(dimDraft.type).slots[empty].label })
}

/** Marking a surface by hand has its own line — the same line the local fine
 *  fit gets, since it is the same tool set: which gesture is live, what the
 *  buttons do while it is, and the way back to the camera. Only where Escape
 *  leads and how the element is finished differ. Editing an element runs the
 *  same gestures as making one; only what Enter and Escape land on is
 *  different — a change written back, or dropped. */
export function paintHintOf(s: {
  draft: Draft | null
  painting: boolean
  markGesture: MarkGesture | null
  markStraight: boolean
  markCount: number
  editingDraft: boolean
}): Words | null {
  const { draft, painting, markGesture, markStraight, markCount, editingDraft } = s
  if (!painting) return null
  const kind = draft!.kind
  const line = markChipText(
    markGesture,
    markCount,
    msg('stage.mark.target', { kind, noun: msg(`kind.${kind}.noun`) }),
    {
      idle: msg(editingDraft ? 'stage.mark.esc.discardChanges' : 'stage.mark.esc.discardElement'),
      live: msg('stage.mark.esc.live'),
    },
    markStraight,
  )
  return draft!.status === 'ready'
    ? msg(editingDraft ? 'stage.mark.thenSave' : 'stage.mark.thenCreate', { line })
    : line
}

/** The sentence above the model while an element is being made. */
export function stageHintOf(s: {
  draft: Draft | null
  draftMode: DraftMode
  openSlotHint: Words | null
  painting: boolean
  paintHint: Words | null
  editingDraft: boolean
}): Words | null {
  const { draft, draftMode, openSlotHint, painting, paintHint, editingDraft } = s
  if (!draft || draftMode === 'construct') return openSlotHint
  if (painting) return paintHint
  const kind = draft.kind
  const noun = msg(`kind.${kind}.noun`)
  const onePoint = draftMode === 'pick' && kind === 'point'
  if (draft.picks.length === 0 && draft.status !== 'ready')
    return onePoint ? msg('stage.pick.point') : msg('stage.pick.first', { kind, noun })
  if (draft.status === 'ready')
    return msg(
      editingDraft
        ? onePoint
          ? 'stage.ready.save.move'
          : 'stage.ready.save.add'
        : onePoint
          ? 'stage.ready.create.move'
          : 'stage.ready.create.add',
    )
  return draftMode === 'pick' && draft.picks.length > 0 && draft.status === 'empty'
    ? msg('stage.pick.more', {
        kind,
        noun,
        no: draft.picks.length,
        of: creationMethod(draft.kind, draft.method).minPicks ?? 1,
      })
    : null
}

/** The same tools mark two different things in the deviation workspace: the
 *  surface a local fine fit runs on, and the region an element map is
 *  restricted to. */
export function markHintOf(s: { marking: boolean; markGesture: MarkGesture | null; markStraight: boolean; markCount: number; source: string }): Words | null {
  const { marking, markGesture, markStraight, markCount, source } = s
  return !marking
    ? null
    : markChipText(
        markGesture,
        markCount,
        msg(source === 'element' ? 'stage.mark.target.measure' : 'stage.mark.target.fit'),
        {
          idle: msg('stage.mark.esc.closes'),
          live: msg('stage.mark.esc.liveClose'),
        },
        markStraight,
      )
}
