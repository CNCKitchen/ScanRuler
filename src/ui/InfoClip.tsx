// SPDX-License-Identifier: AGPL-3.0-only
// A clip in an ⓘ card: a few seconds of the tool in use, silent and looping,
// with a line under it saying what is being done. Some things are shown
// faster than they are said.
//
// A clip costs nothing until it is asked for. It is a file of its own, not
// part of the bundle, and nothing fetches it before the cursor reaches the
// dot. From then on one <video> element per clip is kept and moved into
// whichever card shows it: it starts loading while the cursor is still on its
// way to the click, the card opens on a clip that is already playing, and a
// card opened a second time does not load anything again.
//
// The frame has the clip's proportions from the start, so the card is its
// final size before the first byte arrives and is placed once.
//
// A clip is made from a screen recording with scripts/make-clip.swift.

import { useLayoutEffect, useRef, useState } from 'react'

export type Clip = {
  /** The clip's address: what importing the .mp4 gives. */
  src: string
  /** Its size in pixels, for the frame's proportions. */
  width: number
  height: number
  /** What the clip shows, in a sentence, under it. */
  caption: string
}

/** The one player of each clip, by its address. */
const players = new Map<string, HTMLVideoElement>()

function player(src: string): HTMLVideoElement {
  let v = players.get(src)
  if (!v) {
    v = document.createElement('video')
    // Muted before anything else: only a muted clip may start by itself.
    v.muted = true
    v.loop = true
    v.playsInline = true
    v.disablePictureInPicture = true
    v.preload = 'auto'
    v.src = src
    players.set(src, v)
  }
  return v
}

/** Start loading a clip that is about to be asked for. */
export function warmClip(clip: Clip) {
  player(clip.src)
}

const stillOnly = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function InfoClip({ clip }: { clip: Clip }) {
  const frameRef = useRef<HTMLDivElement>(null)
  // A clip that cannot be had (offline, a build without it) leaves the card
  // as it was before clips: the words alone.
  const [lost, setLost] = useState(false)

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const v = player(clip.src)
    const onError = () => {
      // Not kept, so the next card asks again.
      players.delete(clip.src)
      setLost(true)
    }
    v.addEventListener('error', onError)
    if (v.error) onError()
    // Where motion is not wanted the clip waits on its first frame, with the
    // keys to play it.
    const still = stillOnly()
    v.controls = still
    frame.appendChild(v)
    if (!still) v.play().catch(() => {})
    return () => {
      v.removeEventListener('error', onError)
      v.pause()
      v.currentTime = 0
      v.remove()
    }
  }, [clip.src])

  if (lost) return null
  return (
    <figure className="infoclip">
      <div ref={frameRef} className="infoclip-frame" style={{ aspectRatio: `${clip.width} / ${clip.height}` }} />
      <figcaption>{clip.caption}</figcaption>
    </figure>
  )
}
