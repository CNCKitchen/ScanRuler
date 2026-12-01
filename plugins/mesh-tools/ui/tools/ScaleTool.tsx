// SPDX-License-Identifier: AGPL-3.0-only
// Smart scale: the part scaled, every wall the scale takes under a limit
// thickened back to it — a model drawn at 1:10 printed at 1:40. The scale is
// a factor, or the size the part is to have along X, Y or Z — the same in
// every direction either way.

import { useShallow } from 'zustand/react/shallow'
import { useLength } from '../../../../src/app/useUnits'
import { InfoDot } from '../../../../src/ui/InfoDot'
import { NumberField, NumberInput, useFieldUnits } from '../../../../src/ui/NumberField'
import { AXIS_COLORS } from '../../../../src/viewer/axisGizmo'
import type { GrowSide } from '../../core/smartScale'
import { factorText, useMeshTools } from '../../state/meshStore'

const SIDES: { id: GrowSide; label: string; title: string }[] = [
  {
    id: 'hidden',
    label: 'Keep the outside',
    title: 'A wall grows on the face that is more hidden — the inside of a hollow body, the back of a panel — so the part looks from outside as it did, only smaller',
  },
  {
    id: 'both',
    label: 'Both sides',
    title: 'A wall grows half on each face, the middle of it where it was',
  },
]

const AXES = ['X', 'Y', 'Z'] as const
/** Each axis in the colour the view's axis cross draws it in. */
const AXIS_INK = (['x', 'y', 'z'] as const).map((a) => `#${AXIS_COLORS[a].toString(16).padStart(6, '0')}`)

export function ScaleTool({ ready, busy, onScale }: { ready: boolean; busy: boolean; onScale: () => void }) {
  // Only what the panel reads: the whole store would render it again on
  // every write to it.
  const m = useMeshTools(
    useShallow((s) => ({
      editing: s.editing,
      scaleFactor: s.scaleFactor,
      scaleMinWall: s.scaleMinWall,
      scaleMinTopBottom: s.scaleMinTopBottom,
      scaleGrow: s.scaleGrow,
      scaleSize: s.scaleSize,
      setScaleFactor: s.setScaleFactor,
      setScaleMinWall: s.setScaleMinWall,
      setScaleMinTopBottom: s.setScaleMinTopBottom,
      setScaleGrow: s.setScaleGrow,
    })),
  )
  const len = useLength()
  const u = useFieldUnits('length', undefined)
  const size = m.scaleSize

  return (
    <div className="group" data-test="scale-tool">
      <div className="sec-head">
        Smart scale
        <InfoDot title="Scaling a part, its walls kept printable">
          <p>
            A model drawn at one scale printed at another: a 1:10 model at 1:40 is a quarter the size,
            and so is every wall of it — a sheet that printed well at {len.fmt(1.2, 1)} comes out a
            quarter as thick, too thin for any nozzle. Smart scale scales the part and then thickens
            what the scale took under a limit back to the limit, and nothing else.
          </p>
          <p>
            Each wall is measured across each triangle of the part as scaled. It ends as the scale left
            it if that is thick enough; at the limit if the scale took it under. A wall that was{' '}
            <b>thinner than the limit before the scale</b> — a fine detail, drawn so — is not made
            thicker than it was: it keeps its thickness.
          </p>
          <p>
            The <b>wall</b> limit holds across a wall that stands, the <b>top/bottom</b> limit across
            one that lies — a slicer prints the one as perimeters and the other as layers; across a
            slope, the limit is between the two.
          </p>
          <p>
            <b>Keep the outside</b> grows each wall on its more hidden face — the inside of a hollow
            body, the back of a panel — so the part looks from outside as it did. Where both faces are
            as much in view, each takes half. <b>Both sides</b> always grows half each way. A wall never
            grows into more than about half the gap in front of it, so two walls do not run together and
            a slot stays open. The part must be closed. <b>Ctrl+Z</b> puts it back.
          </p>
        </InfoDot>
      </div>

      <NumberField
        label="Scale"
        testId="scale-factor"
        value={Number(m.scaleFactor.toPrecision(6))}
        step={0.05}
        min={0.001}
        unit="×"
        disabled={busy}
        onCommit={m.setScaleFactor}
        hint="The factor the part is scaled by, the same in every direction — 0.25 takes a 1:10 model to 1:40."
      />
      <div className="field">
        <span>
          Size, {len.word()}
          <InfoDot title="Size">
            <p>The part's size along X, Y and Z once scaled. Type one and the other two follow: the part is scaled the same in every direction.</p>
          </InfoDot>
        </span>
        <span className="scale-xyz">
          {AXES.map((axis, k) => (
            <span key={axis} className="scale-axis" style={{ borderColor: AXIS_INK[k] }} title={`Size along ${axis}`}>
              <b style={{ color: AXIS_INK[k] }}>{axis}</b>
              <NumberInput
                value={size ? Number((size[k] * m.scaleFactor).toPrecision(6)) : null}
                text={u.text}
                step={u.step(1)}
                min={u.min(0.001)}
                data-test={`scale-size-${axis.toLowerCase()}`}
                disabled={busy || !size || !(size[k] > 0)}
                onCommit={(typed) => {
                  if (typed === null || !size || !(size[k] > 0)) return
                  const v = u.read(typed)
                  if (Number.isFinite(v) && v > 0) m.setScaleFactor(v / size[k])
                }}
              />
            </span>
          ))}
        </span>
      </div>

      <NumberField
        label="Thinnest wall"
        testId="scale-min-wall"
        value={m.scaleMinWall}
        step={0.1}
        min={0}
        kind="length"
        disabled={busy}
        onCommit={m.setScaleMinWall}
        hint={`The thinnest a standing wall ends, as printed — two lines of a ${len.fmt(0.4, 1)} nozzle are ${len.fmt(0.8, 1)}. 0 thickens no wall.`}
      />
      <NumberField
        label="Thinnest top/bottom"
        testId="scale-min-top-bottom"
        value={m.scaleMinTopBottom}
        step={0.1}
        min={0}
        kind="length"
        disabled={busy}
        onCommit={m.setScaleMinTopBottom}
        hint={`The thinnest a lying wall — a top, a bottom, a floor — ends: three layers of ${len.fmt(0.2, 1)} are ${len.fmt(0.6, 1)}.`}
      />

      <div className="moderow scale-sides" role="radiogroup" aria-label="Which face of a wall grows">
        {SIDES.map((x) => (
          <button
            key={x.id}
            role="radio"
            aria-checked={m.scaleGrow === x.id}
            className={m.scaleGrow === x.id ? 'on' : undefined}
            data-test={`scale-grow-${x.id}`}
            disabled={busy}
            onClick={() => m.setScaleGrow(x.id)}
            title={x.title}
          >
            {x.label}
          </button>
        ))}
      </div>

      <button className="primary block" data-test="scale-run" data-confirm={1} disabled={!ready || busy} onClick={onScale}>
        {m.editing ? (
          <>
            <span className="spinner" />
            Scaling…
          </>
        ) : (
          `Scale ${factorText(m.scaleFactor)}`
        )}
      </button>
    </div>
  )
}
