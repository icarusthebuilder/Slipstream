const streams = new Map<string, { source: EventSource; subscribers: number }>()

export function acquirePlanStream(url: string): { source: EventSource; release: () => void } {
  const stream = streams.get(url) ?? { source: new EventSource(url, { withCredentials: true }), subscribers: 0 }
  stream.subscribers++
  streams.set(url, stream)
  return { source: stream.source, release: () => {
    if (--stream.subscribers === 0) {
      stream.source.close()
      streams.delete(url)
    }
  } }
}
