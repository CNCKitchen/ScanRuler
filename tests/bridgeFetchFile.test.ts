// SPDX-License-Identifier: AGPL-3.0-only
// A big file the agent's server offers by URL (binaryUrl) is fetched from
// its port and put where the run's input names it — the browser streams a
// download, where one WebSocket message of 502 MB cost its own process
// 1.4 GB more. What the server offers is checked before it is used.
import { describe, expect, it } from 'vitest'
import { fetchFile } from '../src/commands/bridge'
import type { Message } from '../src/commands/framing'

const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i & 0xff)
const served = (status = 200, body: Uint8Array = bytes) => {
  const asked: string[] = []
  const get = (async (url: string) => {
    asked.push(url)
    return new Response(status === 200 ? new Blob([body as BlobPart]) : null, { status })
  }) as unknown as typeof fetch
  return { get, asked }
}

describe('a file offered by URL', () => {
  it('is fetched from the server’s port into the input it names', async () => {
    const { get, asked } = served()
    const message: Message = { id: 1, method: 'run', name: 'project.load', input: { bytes: { size: 1000 }, discard: true }, binaryUrl: { at: 'input.bytes', url: '/scanruler-mcp/file/' + 'a'.repeat(32), size: 1000 } }
    await fetchFile(message, 7341, get)
    expect(asked).toEqual(['http://127.0.0.1:7341/scanruler-mcp/file/' + 'a'.repeat(32)])
    expect(message.binaryUrl).toBeUndefined()
    expect((message.input as { bytes: Uint8Array }).bytes).toEqual(bytes)
    expect((message.input as { discard: boolean }).discard).toBe(true)
  })

  it('is refused when it comes back another size, or not at all', async () => {
    const short = served(200, bytes.subarray(0, 10))
    await expect(fetchFile({ input: {}, binaryUrl: { at: 'input.bytes', url: '/scanruler-mcp/file/x', size: 1000 } }, 1, short.get)).rejects.toThrow(/10 bytes, not the 1000/)
    const gone = served(404)
    await expect(fetchFile({ input: {}, binaryUrl: { at: 'input.bytes', url: '/scanruler-mcp/file/x', size: 1000 } }, 1, gone.get)).rejects.toThrow(/HTTP 404/)
  })

  it('is fetched only from the server’s file path, into a plain input field', async () => {
    const { get, asked } = served()
    await expect(fetchFile({ input: {}, binaryUrl: { at: 'input.bytes', url: 'https://elsewhere.example/x', size: 1000 } }, 1, get)).rejects.toThrow(/without where it goes/)
    await expect(fetchFile({ input: {}, binaryUrl: { at: 'input.__proto__.x', url: '/scanruler-mcp/file/x', size: 1000 } }, 1, get)).rejects.toThrow(/without where it goes/)
    expect(asked).toEqual([])
  })
})
