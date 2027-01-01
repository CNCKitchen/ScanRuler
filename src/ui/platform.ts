// SPDX-License-Identifier: AGPL-3.0-only
// The platform's own name for the modifier that adds to a selection and
// carries the editor's shortcuts. Windows and Linux say Ctrl; macOS says
// Command, and there Ctrl is not a modifier the user reaches for at all —
// Ctrl+click is the system's right-click, which the browser delivers as a
// second button and never as a left click, so a pick bound to Ctrl alone
// cannot happen on a Mac. Everything that reads a modifier for a pick or
// prints one in a hint asks this module instead of naming Ctrl itself.

/** True on macOS, where the modifier is Command. Read once: the platform
 *  does not change under a running app. */
export const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)

/** The modifier written the way this platform's users read it: "⌘" on a Mac,
 *  "Ctrl" elsewhere — for a hint that names a chord. */
export const modLabel = isMac ? '⌘' : 'Ctrl'

/** The modifier held for this event: Ctrl anywhere, Command on a Mac. A pick
 *  that adds or takes away asks this, never `ctrlKey` alone. */
export const modHeld = (e?: { ctrlKey?: boolean; metaKey?: boolean } | null): boolean =>
  !!(e && (e.ctrlKey || e.metaKey))

/** Whether this is an iPhone or iPad. An iPad's browser says it is a Mac;
 *  its touch screen tells it apart, which no Mac has. */
export function isTouchApple(nav: { platform?: string; userAgent?: string; maxTouchPoints?: number }): boolean {
  if (/iPhone|iPad|iPod/.test(`${nav.platform ?? ''} ${nav.userAgent ?? ''}`)) return true
  return /^Mac/.test(nav.platform ?? '') && (nav.maxTouchPoints ?? 0) > 1
}

const onTouchApple = typeof navigator !== 'undefined' && isTouchApple(navigator)

/** The extensions iOS has a file type for, and so can filter by. */
const IOS_KNOWN = /^\.(png|jpe?g|pdf)$/

/** What a file input's `accept` should say here. iOS turns every extension
 *  into one of the system's file types and greys out the files it has none
 *  for — an STL, a PLY, a project — so a list that names such a file is left
 *  out there and every file can be picked. Whatever opens the file checks
 *  its name anyway, as it does for a dropped one. */
export function pickerAccept(accept: string, touchApple = onTouchApple): string | undefined {
  return touchApple && !accept.split(',').every((e) => IOS_KNOWN.test(e)) ? undefined : accept
}
