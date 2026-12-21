// SPDX-License-Identifier: AGPL-3.0-only
// A scan to try the app on, for someone with no scanner: it ships with the
// build under public/samples/, so a self-hosted copy has it too, and opens by
// the path a dropped file takes.

import { msg, MessageError } from '../i18n'

/** The file under public/samples/. */
const SAMPLE_NAME = 'fridgeBracket_01-reduced.3mf'

/** What the start page says of the sample. */
export const SAMPLE_DETAIL = msg('start.sample.detail')

/** The sample as a file to open, from where this build is served. */
export function fetchSampleScan(base: string = import.meta.env.BASE_URL): Promise<File> {
  return fetchSample(`${base.replace(/\/*$/, '/')}samples/${SAMPLE_NAME}`, SAMPLE_NAME)
}

/** A sample at `url` as a file to open, under `name` — the app's own, or the
 *  one a build that is a single workspace brings (app/focus.ts). */
export async function fetchSample(url: string, name: string): Promise<File> {
  let res: Response
  try {
    res = await fetch(url)
  } catch {
    throw new MessageError(msg('start.sample.unreachable'))
  }
  if (!res.ok) {
    const status = `${res.status} ${res.statusText}`.trimEnd() // i18n-ok: the server's own answer
    throw new MessageError(msg('start.sample.refused', { status }))
  }
  return new File([await res.arrayBuffer()], name)
}
