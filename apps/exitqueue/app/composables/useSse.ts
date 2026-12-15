import { onBeforeUnmount } from 'vue'
import { acquirePlanStream } from '~/utils/planStream.ts'

/** Subscribes to a Server-Sent Events stream for the component's lifetime (same-origin cookie auth). */
export function useSse(url: string, handlers: Record<string, (data: any) => void>) {
  const { source, release } = acquirePlanStream(url)
  const remove: (() => void)[] = []
  for (const [event, fn] of Object.entries(handlers)) {
    const listener = (e: Event) => {
      try {
        fn(JSON.parse((e as MessageEvent).data))
      } catch {
        // Ignore malformed frames; the next one will do.
      }
    }
    source.addEventListener(event, listener)
    remove.push(() => source.removeEventListener(event, listener))
  }
  onBeforeUnmount(() => { remove.forEach(off => off()); release() })
  return source
}
