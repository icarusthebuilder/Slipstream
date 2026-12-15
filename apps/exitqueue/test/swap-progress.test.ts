import { afterEach, expect, it, vi } from 'vitest'
import { acquirePlanStream } from '../app/utils/planStream.ts'
import { watchSwap } from '../app/utils/watchSwap.ts'

class TestStream extends EventTarget {
  static OPEN = 1
  readyState = 0
  close = vi.fn()
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('shares one stream, reads only the order on reconnect, and backs off while offline', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('EventSource', TestStream)
  const status = { signature: 'test-signature', stage: 'submitted', note: null }
  const fetch = vi.fn(async () => Response.json(status))
  vi.stubGlobal('fetch', fetch)
  const page = acquirePlanStream('/api/v1/plans/test/events')
  const stream = page.source as unknown as TestStream
  const update = vi.fn()
  const stop = watchSwap('test', status.signature, update)
  try {
    stream.readyState = TestStream.OPEN
    stream.dispatchEvent(new Event('hello'))
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0]).toContain('/api/v1/plans/test/swaps/test-signature')
    stream.readyState = 0
    stream.dispatchEvent(new Event('error'))
    await vi.advanceTimersByTimeAsync(15_000)
    expect(fetch).toHaveBeenCalledTimes(3)
    stream.readyState = TestStream.OPEN
    stream.dispatchEvent(new Event('hello'))
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetch).toHaveBeenCalledTimes(4)
    const filled = { ...status, stage: 'filled' }
    stream.dispatchEvent(new MessageEvent('swap.progress', { data: JSON.stringify(filled) }))
    expect(update).toHaveBeenLastCalledWith(filled)
  } finally { stop(); page.release() }
  expect(stream.close).toHaveBeenCalledTimes(1)
})
