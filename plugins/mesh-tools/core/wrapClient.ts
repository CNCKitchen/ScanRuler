// SPDX-License-Identifier: AGPL-3.0-only
// The wrap, run in its own worker (wrapWorker.ts) — or, without a browser,
// in this thread: under the tests the Worker the page would make is the
// mesh worker's stand-in. Cancel terminates the worker; the next wrap makes
// another.

import { WorkerRpc } from '../../../src/core/workerRpc'
import type { Words } from '../../../src/i18n'
import type { WrapRequest, WrapResponse } from './wrapWorker'
import { WrapMemo, type WrapResult, type WrapSettings } from './wrap'

/** What a cancelled wrap rejects with. */
export class WrapCancelled extends Error {
  constructor() {
    // i18n-ok: never shown — the session tells a cancelled wrap by its class
    super('The wrap was cancelled.')
  }
}

export class WrapClient {
  private rpc: WorkerRpc | null = null
  private nextId = 1
  private listening: { id: number; onProgress: (text: Words) => void } | null = null
  private cancelled = new Set<number>()
  /** Every wrap asked for and not yet answered: one running, the rest
   *  waiting in the worker behind it. */
  private inFlight = new Set<number>()
  /** The field kept between wraps run in this thread. */
  private memo = new WrapMemo()

  /** The wrap of these triangles — the buffers are handed over, not
   *  copied. Progress lines go to `onProgress`. */
  async run(positions: Float32Array, indices: Uint32Array, settings: WrapSettings, onProgress: (text: Words) => void): Promise<WrapResult> {
    const requestId = this.nextId++
    this.inFlight.add(requestId)
    try {
      return await this.wrap(requestId, positions, indices, settings, onProgress)
    } finally {
      this.inFlight.delete(requestId)
      this.cancelled.delete(requestId)
    }
  }

  private async wrap(requestId: number, positions: Float32Array, indices: Uint32Array, settings: WrapSettings, onProgress: (text: Words) => void): Promise<WrapResult> {
    if (typeof document === 'undefined') {
      // No page: in this thread, all at once.
      const [{ wrapMesh }, { loadSimplifier }] = await Promise.all([import('./wrap'), import('./reduce')])
      const simplifier = await loadSimplifier()
      if (this.cancelled.delete(requestId)) throw new WrapCancelled()
      return wrapMesh(positions, indices, settings, simplifier, onProgress, undefined, this.memo)
    }
    if (!this.rpc || this.rpc.dead) {
      // i18n-ok: the worker's name in a fault's own message
      this.rpc = new WorkerRpc(() => new Worker(new URL('./wrapWorker.ts', import.meta.url), { type: 'module' }), 'Wrap worker', (data) => {
        const msg = data as WrapResponse
        if (msg.type !== 'progress') return false
        if (this.listening?.id === msg.requestId) this.listening.onProgress(msg.text)
        return true
      })
    }
    this.listening = { id: requestId, onProgress }
    const request: WrapRequest = { requestId, type: 'wrap', positions, indices, settings }
    try {
      const answer = await this.rpc.request<WrapResponse>(request, [positions.buffer, indices.buffer])
      if (answer.type !== 'done') throw new Error(answer.type === 'error' ? answer.message : 'The wrap did not come back.')
      return answer.result
    } catch (e) {
      if (this.cancelled.delete(requestId)) throw new WrapCancelled()
      throw e
    } finally {
      if (this.listening?.id === requestId) this.listening = null
    }
  }

  /** Stop the wrap running, if one is, and any waiting behind it: each
   *  run rejects with WrapCancelled. */
  cancel(): void {
    for (const id of this.inFlight) this.cancelled.add(id)
    if (this.rpc) {
      this.rpc.dispose()
      this.rpc = null
    }
  }

  dispose(): void {
    this.rpc?.dispose()
    this.rpc = null
  }
}
