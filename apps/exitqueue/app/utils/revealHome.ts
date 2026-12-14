import { gsap } from 'gsap'

const openingCues = [
  ['.portrait', .05],
  ['.portrait-copy h1', .16],
  ['.portrait-copy > p:not([role])', .22],
  ['.portrait-copy form', .28],
  ['.liquidity', .19],
  ['.ribbon', .27],
  ['.impact', .27],
  ['.orbit', .35],
  ['.markets > :first-child', .4],
  ['.pool-list', .45],
  ['thead', .49],
  ['.quote, .queue-link', .38],
  ['.market-message, .markets > .text-center, #lookup-error, .markets > p', .45],
  ['tr[data-pool], .mobile-pool', .53],
] as const

export function revealHome(shell: HTMLElement, playOpening: boolean): () => void {
  const visited = new WeakSet<HTMLElement>()
  const pending = new Map<HTMLElement, number>()
  const animating = new Map<HTMLElement, gsap.core.Tween>()
  const context = gsap.context(() => {}, shell)
  const opening = gsap.timeline({ defaults: { ease: 'power2.out' } })
  const started = performance.now()
  const elapsed = (): number => (performance.now() - started) / 1000

  function reveal(element: HTMLElement, delay: number, initial: boolean): void {
    pending.delete(element)
    viewport.unobserve(element)
    context.add(() => {
      const tween = gsap.to(element, {
        opacity: 1, y: 0, duration: .48, ease: 'power2.out',
        clearProps: 'opacity,transform',
        onComplete: () => { animating.delete(element) },
      })
      animating.set(element, tween)
      if (initial) opening.add(tween, delay)
      else tween.delay(delay)
    })
  }

  const viewport = new IntersectionObserver(entries => {
    let rowIndex = 0
    for (const entry of entries) {
      const element = entry.target as HTMLElement
      if (!entry.isIntersecting || !pending.has(element)) continue
      const stagger = element.matches('[data-pool], .mobile-pool') ? Math.min(.24, rowIndex++ * .045) : 0
      reveal(element, stagger, false)
    }
  })

  function scan(initial: boolean): void {
    for (const [selector, cue] of openingCues) {
      let rowIndex = 0
      for (const element of shell.querySelectorAll<HTMLElement>(selector)) {
        if (visited.has(element)) continue
        visited.add(element)
        if ((!playOpening && initial) || element.contains(document.activeElement)) continue
        const bounds = element.getBoundingClientRect()
        if (!bounds.width) continue
        context.add(() => gsap.set(element, { opacity: 0, y: element.matches('header') ? -6 : 12 }))
        if (bounds.bottom <= 0 || bounds.top >= innerHeight) {
          pending.set(element, cue)
          viewport.observe(element)
          continue
        }
        const stagger = element.matches('[data-pool], .mobile-pool') ? Math.min(.24, rowIndex++ * .045) : 0
        reveal(element, (initial ? cue : Math.max(0, cue - elapsed())) + stagger, initial)
      }
    }
  }

  function finishFocused(event: FocusEvent): void {
    if (!(event.target instanceof Element)) return
    for (let node: HTMLElement | null = event.target as HTMLElement; node && node !== shell; node = node.parentElement) {
      if (pending.has(node)) reveal(node, 0, false)
      animating.get(node)?.progress(1)
    }
  }

  scan(true)
  if (playOpening) {
    opening.from(shell.querySelector('.portrait img'), { scale: 1.025, duration: .6, ease: 'power2.out' }, .05)
  }
  const changes = new MutationObserver(() => {
    for (const node of pending.keys()) {
      if (shell.contains(node)) continue
      pending.delete(node)
      viewport.unobserve(node)
    }
    scan(false)
  })
  changes.observe(shell, { childList: true, subtree: true })
  shell.addEventListener('focusin', finishFocused)
  return () => {
    changes.disconnect()
    viewport.disconnect()
    shell.removeEventListener('focusin', finishFocused)
    opening.revert()
    context.revert()
  }
}
