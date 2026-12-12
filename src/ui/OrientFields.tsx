// SPDX-License-Identifier: AGPL-3.0-only
// Aligning the element being made to a reference plane — a coordinate plane,
// a plane element or a section: which plane, how it relates to it, and how
// far the measurement was from that relation — with a warning once it is
// further off than an aligned feature ought to be.

import { InfoDot } from './InfoDot'
import { RefSelect } from './RefSelect'
import { BASE_PLANES, basePlaneOf } from '../core/basePlanes'
import { blockedRefs, orientedDraft, useStore } from '../state/store'
import { dimensionRefsOf } from '../state/sectionModel'
import {
  ORIENT_TOLERANCE_DEG,
  relationLabel,
  type OrientRelation,
  type OrientableFit,
} from '../core/elements/orient'
import { useT } from '../i18n/react'

export function OrientFields({ fit }: { fit: OrientableFit }) {
  const draft = useStore((s) => s.draft)
  const elements = useStore((s) => s.elements)
  const sections = useStore((s) => s.sections)
  const aligned = useStore((s) => s.appliedAlignment !== null)
  const setDraftOrientRef = useStore((s) => s.setDraftOrientRef)
  const setDraftOrientRelation = useStore((s) => s.setDraftOrientRelation)
  const t = useT()
  if (!draft) return null

  // The coordinate planes, then any plane that does not build on the
  // element being edited, then the sections.
  const blocked = blockedRefs(draft.editId, elements)
  const pool = dimensionRefsOf(elements, sections)
  const planes = pool.filter((e) => e.kind === 'plane' && e.fit && !blocked.has(e.id))

  const orient = draft.orient
  const { deviationDeg, warning } = orientedDraft({ fit, orient }, pool)
  const planar = fit.kind === 'plane' || fit.kind === 'circle'
  const onBasePlane = orient !== undefined && basePlaneOf(orient.ref) !== undefined

  return (
    <div className="extend">
      <div className="g-label">
        <span>
          {t('field.orient')}
          <InfoDot title={t('field.orient.info.title')}>
            <p>{t.rich('field.orient.info.turn')}</p>
            <p>{t.rich('field.orient.info.reference')}</p>
            <p>{t('field.orient.info.changes')}</p>
            <p>{t('field.orient.info.reports', { limit: ORIENT_TOLERANCE_DEG })}</p>
          </InfoDot>
        </span>
        {orient && (
          <span data-test="orient-deviation">{t('field.orient.off', { deg: deviationDeg.toFixed(2) })}</span>
        )}
      </div>
      <RefSelect
        label={t('field.orient.reference')}
        options={[...BASE_PLANES, ...planes]}
        value={orient?.ref ?? null}
        testId="orient-ref"
        placeholder={t('field.orient.none')}
        onChange={(id) => setDraftOrientRef(id)}
      />
      {orient && (
        <label className="field">
          <span>{t(planar ? 'field.orient.planeIs' : 'field.orient.axisIs')}</span>
          <select
            data-test="orient-relation"
            value={orient.relation}
            onChange={(e) => setDraftOrientRelation(e.target.value as OrientRelation)}
          >
            {(['normal', 'inPlane'] as OrientRelation[]).map((r) => (
              <option key={r} value={r}>
                {t.words(relationLabel(fit.kind, r))}
              </option>
            ))}
          </select>
        </label>
      )}
      {onBasePlane && !aligned && (
        <p className="hint" data-test="orient-unaligned">
          {t('field.orient.unaligned')}
        </p>
      )}
      {orient && warning !== null && (
        <p className="warnnote" data-test="orient-warning">
          ⚠ {t.words(warning)}
        </p>
      )}
    </div>
  )
}
