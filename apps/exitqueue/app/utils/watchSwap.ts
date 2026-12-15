import type { SwapProgress } from '@eq/shared'
import { api } from './client.ts'
import { acquirePlanStream } from './planStream.ts'

export function watchSwap(planId: string, signature: string, update: (status: SwapProgress) => void): () => void {
  const { source, release } = acquirePlanStream('/api/v1/plans/' + planId + '/events')
  const controller = new AbortController()
  let delay = 5000
  let timer: ReturnType<typeof setTimeout> | undefined
  let reading = false
  let resync = false
  let revision = 0
  const cancelTimer = () => { clearTimeout(timer); timer = undefined }
  function schedule(): void {
    if (controller.signal.aborted || timer !== undefined) return
    timer = setTimeout(() => { timer = undefined; void snapshot() }, delay)
    delay = Math.min(delay * 2, 60000)
  }
  async function snapshot(): Promise<void> {
    if (reading || controller.signal.aborted) return
    reading = true
    const version = revision
    try {
      const status = await api<SwapProgress>(`/plans/${planId}/swaps/${signature}`, { signal: controller.signal })
      if (!controller.signal.aborted && version === revision) update(status)
      if (source.readyState !== EventSource.OPEN) schedule()
    } catch { schedule() }
    finally {
      reading = false
      if (resync) { resync = false; void snapshot() }
    }
  }
  function onOpen(): void {
    cancelTimer()
    delay = 5000
    if (reading) { revision++; resync = true }
    else void snapshot()
  }
  function onProgress(event: Event): void {
    const status: SwapProgress = JSON.parse((event as MessageEvent).data)
    if (status.signature !== signature) return
    revision++
    update(status)
  }
  source.addEventListener('hello', onOpen)
  source.addEventListener('error', schedule)
  source.addEventListener('swap.progress', onProgress)
  if (source.readyState === EventSource.OPEN) void snapshot()
  else schedule()
  return () => {
    controller.abort()
    cancelTimer()
    source.removeEventListener('hello', onOpen)
    source.removeEventListener('error', schedule)
    source.removeEventListener('swap.progress', onProgress)
    release()
  }
}
