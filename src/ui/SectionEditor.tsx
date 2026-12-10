// SPDX-License-Identifier: AGPL-3.0-only
// The box a section is made or edited in: whether it is a cut or a shadow,
// what to cut across — an element, or one of the scan's coordinate planes —
// the offset along its direction, typed here or dragged on the part, the
// tilt the gizmo's rings have given it, a shadow's play and tolerance, and
// what the cut produces. Renders nothing without a section draft.

import { describeShadow } from '../core/section/shadow'
import { useLength } from '../app/useUnits'
import { typedFigure, useFieldUnits } from './NumberField'
import { cutSummary } from '../core/section/slice'
import {
  isRadialRef,
  isWorldAxis,
  SECTION_REF_KINDS,
  sectionRefName,
  tiltOf,
  WORLD_AXES,
  worldPlaneName,
  type SectionRef,
} from '../core/section/frame'
import { AVERAGE_DENSITY_DEFAULT, AVERAGE_DENSITY_MAX, AVERAGE_DENSITY_MIN, AVERAGE_SAMPLES_MAX, BAND_WIDTH_DEFAULT } from '../core/section/average'
import { averageParams, isAveraged, isShadow, shadowParams, type SectionKind } from '../state/sectionModel'
import { sectionDraftColorOf, sectionDraftReady, useStore } from '../state/store'
import { InfoDot } from './InfoDot'
import { NameField, providersFor } from './RefSelect'
import { tintStyle } from './tint'

/** What a section or a cut can go along, as a select's options: the
 *  coordinate planes, then the elements on offer. */
export function PlaneRefOptions({ options }: { options: readonly { id: number; name: string }[] }) {
  return (
    <>
      <optgroup label="Coordinate planes">
        {WORLD_AXES.map((a) => (
          <option key={a} value={a}>
            {worldPlaneName(a)}
          </option>
        ))}
      </optgroup>
      {options.length > 0 && (
        <optgroup label="Elements">
          {options.map((el) => (
            <option key={el.id} value={el.id}>
              {el.name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  )
}

export function SectionEditor({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void
  onConfirm: () => void
}) {
  const draft = useStore((s) => s.sectionDraft)
  const elements = useStore((s) => s.elements)
  const sections = useStore((s) => s.sections)
  const color = useStore(sectionDraftColorOf)
  const setRef = useStore((s) => s.setSectionDraftRef)
  const setOffset = useStore((s) => s.setSectionDraftOffset)
  const setName = useStore((s) => s.setSectionDraftName)
  const setKind = useStore((s) => s.setSectionDraftKind)
  const setShadow = useStore((s) => s.setSectionDraftShadow)
  const setAverage = useStore((s) => s.setSectionDraftAverage)
  // The lengths typed here are held in millimetres and typed in the units
  // shown.
  const len = useLength()
  const u = useFieldUnits('length', undefined)

  if (draft === null) return null

  const edited = draft.editId !== undefined ? sections.find((x) => x.id === draft.editId) : undefined
  const options = providersFor(['plane', 'axis'], elements, undefined, SECTION_REF_KINDS)
  const summary = draft.cut ? cutSummary(draft.cut) : null
  const ready = sectionDraftReady(draft)
  const orphan = draft.axis !== null && draft.ref === null
  const tilt = draft.frame ? tiltOf(draft.refDir, draft.frame.normal) : 0
  const refName = sectionRefName(draft.ref, elements)
  const radial = isRadialRef(draft.ref) ? draft.ref : null
  const shadow = isShadow(draft)
  const kind: SectionKind = draft.kind ?? 'cut'
  const params = shadowParams(draft)
  const shape = shadow && draft.cut?.shadow ? draft.cut.shadow : null
  const averaged = isAveraged(draft)
  const avg = averageParams(draft)
  // The figures of the average on screen, once the cut in hand is for the
  // plane and the band the draft now names.
  const average = averaged && draft.status === 'ready' ? (draft.cut?.average ?? null) : null
  const words = shape ? describeShadow(shape, len.units) : null
  const shownOffset = u.text(round(draft.offset))
  // The density is read per centimetre, or per inch where lengths are shown
  // in inches; it is held per centimetre.
  const perUnit = len.units === 'in' ? 2.54 : 1
  const densityWord = len.units === 'in' ? 'in' : 'cm'
  const shownDensity = (perCm: number): string => String(Math.round(perCm * perUnit * 100) / 100)
  const shownLen = (mm: number): string => u.text(mm)

  const hint = !draft.axis
    ? shadow
      ? 'Choose the plane to project onto — click an element or one of the XY, YZ, XZ planes in the viewport, or pick it above. The scan is seen along the plane’s normal.'
      : 'Choose what to cut across — click an element or one of the XY, YZ, XZ planes in the viewport, or pick it above. The plane runs across an element’s direction: a plane’s normal, the axis of a cylinder, cone or line, a circle’s normal.'
    : orphan
      ? 'The element this was cut along has gone; the plane stays where it was. Slide or tilt it with the gizmo, or choose another element to move it.'
      : shadow
        ? 'The scan’s outline seen along the plane’s normal — its widest extent, every indentation filled — drawn in the middle of the part. Tilt the plane with the rings to look from another way.'
        : averaged
          ? 'Slide the plane with the arrow, tilt it with a ring, and drag either of the two small arrows on the edge of the sheet to widen or narrow the band, then create.'
          : 'Slide the plane along its direction — drag the arrow, type the offset, or click the scan where it should cut — and tilt it by dragging one of the rings, then create.'

  return (
    <div className="draftbox" style={{ borderLeftColor: color }} data-test="section-editor">
      <div className="sec-head">
        <span className="dot" style={{ background: color }} />
        {edited ? `Edit ${edited.name}` : 'New section'}
        <InfoDot title="Sections">
          <p>
            A section is the scan cut with a plane. It becomes a <b>source in the 2D Measure
            workspace</b>, listed there beside the flatbed image: the cut’s edges lie on the
            sheet at true size, ready to be snapped to, fitted and measured exactly like a
            scan image’s edges. There are three kinds — a cut, a band and a shadow — each
            described below.
          </p>
          <h4>Placing the plane</h4>
          <p>
            The plane is taken <b>across an element’s direction</b> — a plane’s normal, the
            axis of a cylinder, cone or line, a circle’s normal — or across one of the scan’s
            <b> coordinate axes</b>: while nothing is chosen, the XY, YZ and XZ planes are
            offered through the part’s centre, and clicking one takes it. The plane is moved
            along its direction by the offset. Zero cuts through the element’s own centre — for
            a face that is the face itself, so offset into the part to cut through its walls —
            and for a coordinate plane the offset is the plane’s coordinate on that axis.
          </p>
          <p>
            The gizmo on the plane <b>slides</b> it by the arrow and <b>tilts</b> it by the two
            rings, each about one of the sheet’s own axes through the point the gizmo sits on. A
            tilted plane is recorded with its tilt off what it was taken across; <b>Square</b>{' '}
            turns it back. A <b>click on the scan</b> slides the plane, direction and tilt kept,
            to pass through the point clicked.
          </p>
          <p>
            The plane is fixed when the section is created. Re-fitting or deleting the element
            it was cut along leaves the section where it is; a datum alignment moves it with
            the part.
          </p>
          <h4>Cut</h4>
          <p>
            The scan where the plane passes through it: the edges of the one line of triangles
            the plane meets, with the scan’s noise along that line in them.
          </p>
          <h4>Band</h4>
          <p>
            Where the part is a straight extrusion about the plane — a wall, a boss, a slot
            running through — a band reads the noise down. It takes cuts on planes evenly spaced
            across its <b>width</b>, half on each side of the plane — {len.fmt(BAND_WIDTH_DEFAULT, 0)}{' '}
            wide by default — at the <b>samples per {densityWord}</b> asked for, a plane every
            half millimetre by default, as close as is worth cutting: nearer planes read the
            same scan noise again.
          </p>
          <p>
            The band is drawn as two dashed sheets with a handle on each, which drag it wider or
            narrower in round steps; the samples’ cuts lie faint between them, and are averaged
            onto the plane: each point of the cut moves to the mean of where the samples cross
            beside it, on a surface facing the same way. The average is what is created,
            measured and exported. How far the samples scatter about it is shown: the scan’s
            noise on an extrusion, more where the shape changes along the normal — a fillet, a
            taper, a feature that ends — which is where to narrow the width.
          </p>
          <h4>Shadow</h4>
          <p>
            The whole scan projected along the plane’s normal onto it — the outline the part
            casts, its widest extent with every indentation filled, where a cut is only what one
            plane passes through. It is what a straight-walled bin, a foam cutout or a pocket for
            the part is drawn from: on the 2D sheet, then out as DXF.
          </p>
          <p>
            The outline is read as lines and arcs, the way a sketch is drawn, to the{' '}
            <b>tolerance</b>, and always lies outside the part: at least the <b>play</b> and at
            most the play plus twice the tolerance outside its exact silhouette. A positive play
            is clearance; a negative one, a press fit. Where two lines meet turning by less than{' '}
            <b>Round below</b> (30° by default) the corner is rounded by an arc tangent to both,
            so a faceted curve comes out smooth; a sharper corner stays sharp, and 0 keeps them all.
          </p>
        </InfoDot>
      </div>

      {draft.editId !== undefined && (
        <NameField value={draft.name ?? ''} testId="section-name" onChange={setName} />
      )}

      <div className="field">
        <span id="section-kind-label">Kind</span>
        <div className="keys" role="radiogroup" aria-labelledby="section-kind-label">
          {(['cut', 'band', 'shadow'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              className={kind === k ? 'on' : undefined}
              data-test={`section-kind-${k}`}
              title={
                k === 'cut'
                  ? 'The scan where the plane passes through it'
                  : k === 'band'
                    ? 'Cuts across a band either side of the plane, averaged onto it — the scan’s noise read down on a wall, a boss or a slot'
                    : 'The whole scan projected along the plane’s normal onto it — its outline'
              }
              onClick={() => setKind(k)}
            >
              {k === 'cut' ? 'Cut' : k === 'band' ? 'Band' : 'Shadow'}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span>{shadow ? 'Project onto' : 'Cut along'}</span>
        <select
          data-test="section-ref"
          value={isRadialRef(draft.ref) ? 'radial' : (draft.ref ?? '')}
          onChange={(e) => setRef(parseRef(e.target.value))}
        >
          <option value="">{orphan ? '(deleted element)' : 'Select…'}</option>
          {/* A plane through an axis is made by command; here it is kept,
              or swapped for one of the others. */}
          {radial && <option value="radial">{refName ?? 'Through an axis'}</option>}
          <PlaneRefOptions options={options} />
        </select>
      </label>

      {radial && (
        <label className="field">
          <span>Angle (°)</span>
          <input
            type="number"
            step="any"
            data-test="section-angle"
            key={round(radial.angleDeg)}
            defaultValue={round(radial.angleDeg)}
            onBlur={(e) => {
              // Text left as shown commits nothing: the field rounds the
              // angle, and tabbing through it would re-cut the plane there.
              // Nor does an emptied field or a typo.
              const v = typedFigure(e.target)
              if (v !== null && e.target.value !== String(round(radial.angleDeg))) setRef({ ...radial, angleDeg: v })
              e.target.value = String(round(radial.angleDeg))
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </label>
      )}

      {/* A shadow has no offset to give: it is the same outline anywhere
          along the normal, and is drawn in the middle of the part. */}
      {!shadow && (
        <>
          <label className="field">
            {/* A plane still square to a coordinate axis has a coordinate, not an
                offset: its Z is what the field holds. */}
            <span>{isWorldAxis(draft.ref) && tilt === 0 ? `${draft.ref.toUpperCase()} (${u.word})` : `Offset (${u.word})`}</span>
            <input
              type="number"
              step="any"
              data-test="section-offset"
              disabled={!draft.axis}
              title="Where the plane lies along its normal, which is where it cuts the part"
              // Re-keyed on the value, so a grip dragged in the viewport types
              // itself into the field.
              key={shownOffset}
              defaultValue={shownOffset}
              onBlur={(e) => {
                // Text left as it was shown commits nothing: in inches it is
                // rounded, and committing it back would move the plane.
                const typed = typedFigure(e.target)
                if (e.target.value !== shownOffset && typed !== null) setOffset(u.read(typed))
                e.target.value = shownOffset
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
          {/* A band's own fields: its width, dragged on the part too, and how
              densely it is cut. */}
          {averaged && (
          <label className="field">
            <span>Band width ({u.word})</span>
            <input
              type="number"
              step="any"
              min="0"
              data-test="section-band-width"
              disabled={!draft.axis}
              title="The full width of the band the cuts are averaged across, half on each side of the cutting plane — or drag either of its handles on the part"
              key={`band-${shownLen(avg.band)}`}
              defaultValue={shownLen(avg.band)}
              onBlur={(e) => {
                const typed = typedFigure(e.target)
                if (typed !== null && typed > 0 && e.target.value !== shownLen(avg.band)) setAverage({ band: u.read(typed) })
                e.target.value = shownLen(averageParams(useStore.getState().sectionDraft ?? {}).band)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
          )}
          {averaged && (
            <label className="field">
              <span>Samples per {densityWord}</span>
              <input
                type="number"
                step="any"
                min={shownDensity(AVERAGE_DENSITY_MIN)}
                max={shownDensity(AVERAGE_DENSITY_MAX)}
                data-test="section-density"
                title={`How densely the band is cut: ${shownDensity(AVERAGE_DENSITY_DEFAULT)} a ${densityWord} by default, a plane every ${len.fmt(10 / AVERAGE_DENSITY_DEFAULT, 1)}. Closer planes read the same scan noise again and add nothing; at most ${AVERAGE_SAMPLES_MAX} planes are cut.`}
                key={`dens-${shownDensity(avg.perCm)}`}
                defaultValue={shownDensity(avg.perCm)}
                onBlur={(e) => {
                  const v = typedFigure(e.target)
                  if (v !== null && v > 0 && e.target.value !== shownDensity(avg.perCm)) setAverage({ perCm: v / perUnit })
                  e.target.value = shownDensity(averageParams(useStore.getState().sectionDraft ?? {}).perCm)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
              />
            </label>
          )}
          {averaged && (
            <p className="hint" data-test="section-band-planes">
              {avg.samples} planes, {len.fmt(avg.spacing, 2)} apart, {len.fmt(avg.half, 2)} each side of the cut.
            </p>
          )}
        </>
      )}

      {shadow && (
        <>
          <label className="field">
            <span>Play ({u.word})</span>
            <input
              type="number"
              step="any"
              data-test="section-play"
              title="How far outside the part the outline lies: positive is clearance, negative a press fit"
              key={`play-${shownLen(params.play)}`}
              defaultValue={shownLen(params.play)}
              onBlur={(e) => {
                const typed = typedFigure(e.target)
                if (typed !== null && e.target.value !== shownLen(params.play)) setShadow({ play: u.read(typed) })
                e.target.value = shownLen(shadowParams(useStore.getState().sectionDraft ?? {}).play)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
          <label className="field">
            <span>Tolerance ({u.word})</span>
            <input
              type="number"
              step="any"
              min="0"
              data-test="section-tolerance"
              title="How closely the lines and arcs follow the outline; it is traced on cells of half of it"
              key={`tol-${shownLen(params.tolerance)}`}
              defaultValue={shownLen(params.tolerance)}
              onBlur={(e) => {
                const typed = typedFigure(e.target)
                if (typed !== null && e.target.value !== shownLen(params.tolerance) && typed > 0) setShadow({ tolerance: u.read(typed) })
                e.target.value = shownLen(shadowParams(useStore.getState().sectionDraft ?? {}).tolerance)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
          <label className="field">
            <span>Round below (°)</span>
            <input
              type="number"
              step="any"
              min="0"
              max="180"
              data-test="section-smooth"
              title="Corners where the outline turns by less than this are rounded; sharper ones stay sharp. 0 keeps every corner sharp."
              key={`smooth-${params.smoothDeg}`}
              defaultValue={params.smoothDeg}
              onBlur={(e) => {
                const v = typedFigure(e.target)
                if (v !== null && v >= 0) setShadow({ smoothDeg: v })
                e.target.value = String(shadowParams(useStore.getState().sectionDraft ?? {}).smoothDeg)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
          <label className="checkrow">
            <input
              type="checkbox"
              data-test="section-extrude"
              checked={params.extrude}
              onChange={(e) => setShadow({ extrude: e.target.checked })}
            />
            <span title="A block through the part along the plane’s normal, drawn here and written to the STEP file as a solid">
              Extrude to the part’s thickness
            </span>
          </label>
        </>
      )}

      {tilt > 0 && (
        <div className="field">
          <span>Tilt</span>
          <span className="tilt" data-test="section-tilt">
            {tilt.toFixed(1)}°{refName ? ` off ${refName}` : ''}
            {draft.ref !== null && (
              <button
                type="button"
                data-test="section-square"
                title="Turn the plane square to what it was taken across again"
                onClick={() => setRef(draft.ref)}
              >
                Square
              </button>
            )}
          </span>
        </div>
      )}

      <p className="hint" data-test="section-hint">
        {hint}
      </p>

      <div className="dro">
        <div className="dro-label">
          <span>{shadow ? 'Shadow' : averaged ? 'Band' : 'Cut'}</span>
          {shadow
            ? words && <span data-test="section-band">{words.band}</span>
            : summary && <span data-test="section-points">{summary.points.toLocaleString('en-US')} points</span>}
        </div>
        <div
          className={
            'dro-window ' +
            draft.status +
            (draft.status === 'slicing' ? ' working' : draft.status === 'failed' ? ' alarm' : '')
          }
          data-test="section-status"
        >
          {draft.status === 'empty' && (
            <b style={{ fontSize: 12, fontWeight: 400, color: 'var(--dim)' }}>No element chosen</b>
          )}
          {draft.status === 'slicing' && (
            <b>
              <span className="spinner" />
              {shadow ? 'Projecting…' : 'Cutting…'}
            </b>
          )}
          {draft.status === 'failed' && <b>{draft.message ?? 'Failed'}</b>}
          {draft.status === 'ready' &&
            (shadow && words && summary && summary.chains > 0 ? (
              <b className="tinted" style={tintStyle(color, { fontSize: 13 })} data-test="section-shadow-readout">
                {words.loops} · {words.area}
              </b>
            ) : summary && summary.chains > 0 ? (
              <b className="tinted" style={tintStyle(color, { fontSize: 13 })}>
                {summary.chains} edge chain{summary.chains === 1 ? '' : 's'}
              </b>
            ) : (
              <b style={{ fontSize: 12, fontWeight: 400, color: 'var(--dim)' }}>
                {shadow ? 'The scan casts no shadow on this plane' : 'The plane misses the scan'}
              </b>
            ))}
        </div>
        {average && summary && summary.chains > 0 && (
          <p className="hint" data-test="section-average-readout">
            Averaged over {average.samples.length} cuts across a {len.fmt(average.width * 2, 2)} band: the samples lie{' '}
            {len.fmt(average.spread, 3)} off the average, root mean square
            {average.matched < 0.95
              ? `, and only ${Math.round(average.matched * 100)}% of the cut was found on every plane — the part changes shape across the band, so narrow it.`
              : '.'}
          </p>
        )}
        {shape?.widened && draft.status === 'ready' && (
          <p className="hint" data-test="section-shadow-cell">
            A part this size is traced on {len.fmt(shape.cell, 2)} cells, not{' '}
            {len.fmt(shape.tolerance / 2, 2)}: features narrower than that may close.
          </p>
        )}
        {shape && params.extrude && draft.status === 'ready' && shape.loops.length > 0 && (
          <p className="hint" data-test="section-extrude-height">
            A block {len.fmt(shape.extent.max - shape.extent.min, 2)} high, through the part from
            its lowest point to its highest — exported as a solid with STEP as Solids &amp; faces.
          </p>
        )}
      </div>

      <button
        className="primary block"
        data-test="create-section"
        disabled={!ready}
        onClick={onConfirm}
      >
        {edited ? 'Save changes' : 'Create section'}
      </button>
      <div className="toolrow">
        <button data-test="cancel-section" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}

/** The select's value back into a reference: an axis letter, an element id,
 *  or nothing. The plane through an axis is never chosen afresh here — it
 *  is only the one the draft already has. */
function parseRef(value: string): SectionRef | null {
  if (value === '' || value === 'radial') return null
  if (isWorldAxis(value)) return value
  return Number(value)
}

/** Three decimals is a micrometre — past what a grip dragged across the
 *  screen means, and enough for anything typed. */
function round(v: number): number {
  return Math.round(v * 1000) / 1000
}
