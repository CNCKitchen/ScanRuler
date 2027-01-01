// SPDX-License-Identifier: AGPL-3.0-only
// The coordinate frame at zero as rows heading a list, as a CAD browser keeps
// its Origin over the bodies: one folded row with an eye for the lot, and
// opened, the XY, XZ and YZ planes and the axis arrows, each with its own eye.
// The same switches as the corner gizmo's right-click menu and view.set — see
// state/originStore. While something being made asks for a plane, the group
// opens and a plane's row fills it when clicked (state/originPick).

import { basePlaneOf } from '../core/basePlanes'
import { WORLD_AXES, type WorldAxis } from '../core/section/frame'
import { useT } from '../i18n/react'
import { anyPlaneShown, basePlaneIdOf, useOrigin } from '../state/originStore'
import type { OriginPick } from '../state/originPick'
import { Icon } from './icons'

/** The planes in the order a CAD browser lists them: the floor first. */
const PLANE_ROWS: readonly WorldAxis[] = ['z', 'y', 'x']

/** The colour of the axis a plane zeroes, as the corner gizmo has it. */
const AXIS_COLOR = Object.fromEntries(WORLD_AXES.map((a) => [a, basePlaneOf(basePlaneIdOf(a))!.color])) as Record<WorldAxis, string>

export function OriginGroup({
  pick = null,
  planeTitle,
}: {
  /** What a plane row's click fills now, or null while nothing asks. */
  pick?: OriginPick | null
  /** What a plane's row says on hover while nothing asks for a plane. */
  planeTitle?: (name: string) => string
}) {
  const planes = useOrigin((s) => s.planes)
  const axes = useOrigin((s) => s.axes)
  const folded = !useOrigin((s) => s.open)
  const origin = useOrigin.getState
  // Open on its planes while one is asked for: they are what can be clicked.
  const open = !folded || pick !== null
  const t = useT()
  const anyShown = anyPlaneShown(planes) || axes

  return (
    <div className="origin" data-test="origin">
      <div className={'kv originrow' + (anyShown ? '' : ' ghost')} data-test="origin-head" title={t('origin.title')}>
        <button
          className="x fold"
          data-test="origin-fold"
          aria-expanded={open}
          disabled={pick !== null}
          title={t(open ? 'origin.fold' : 'origin.unfold')}
          onClick={() => origin().setOpen(folded)}
        >
          {open ? '▾' : '▸'}
        </button>
        <span className="kind">
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
            <path d="M3 13V3" stroke={AXIS_COLOR.z} strokeWidth="1.6" />
            <path d="M3 13h10" stroke={AXIS_COLOR.x} strokeWidth="1.6" />
            <path d="M3 13l5.5-5.5" stroke={AXIS_COLOR.y} strokeWidth="1.6" />
          </svg>
        </span>
        <span className="name">{t('origin.name')}</span>
        <b>0, 0, 0</b>
        <button
          className={'x eye' + (anyShown ? '' : ' off')}
          data-test="origin-visible"
          title={t(anyShown ? 'origin.hide' : 'origin.show')}
          onClick={() => {
            if (anyShown) {
              origin().setPlanes(false)
              origin().setAxes(false)
            } else origin().setPlanes(true)
          }}
        >
          <Icon name={anyShown ? 'eye' : 'eyeOff'} size={14} />
        </button>
      </div>
      {open && (
        <div className="originrows">
          {PLANE_ROWS.map((axis) => {
            const shown = planes[axis]
            const name = t(`plane.${axis}`)
            const takes = pick?.takes(axis) ?? false
            const picked = pick?.picked(axis) ?? false
            return (
              <div
                key={axis}
                className={'kv planerow' + (shown ? '' : ' ghost') + (takes ? ' takes' : '') + (picked ? ' sel' : '')}
                data-test="plane-row"
                data-axis={axis}
                title={takes ? t.words(pick!.title(axis)) : planeTitle ? planeTitle(name) : t('origin.plane.title', { name })}
                onClick={takes ? (e) => !(e.target as Element).closest('button') && pick!.pick(axis) : undefined}
              >
                <span className="dot plane" style={{ background: AXIS_COLOR[axis] }} />
                <span className="name">{name}</span>
                <b>{axis.toUpperCase()} = 0</b>
                <button
                  className={'x eye' + (shown ? '' : ' off')}
                  data-test="plane-visible"
                  title={t(shown ? 'origin.plane.hide' : 'origin.plane.show', { name })}
                  onClick={() => origin().setPlane(axis, !shown)}
                >
                  <Icon name={shown ? 'eye' : 'eyeOff'} size={14} />
                </button>
              </div>
            )
          })}
          <div className={'kv axesrow' + (axes ? '' : ' ghost')} data-test="axes-row" title={t('origin.axes.title')}>
            <span className="dot axes" />
            <span className="name">{t('origin.axes')}</span>
            <b>+X +Y +Z</b>
            <button
              className={'x eye' + (axes ? '' : ' off')}
              data-test="axes-visible"
              title={t(axes ? 'origin.axes.hide' : 'origin.axes.show')}
              onClick={() => origin().setAxes(!axes)}
            >
              <Icon name={axes ? 'eye' : 'eyeOff'} size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
