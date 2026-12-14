import { gsap } from 'gsap'
import type { ObjectDirective } from 'vue'

export function playWhenVisible(element: Element, animate: () => gsap.core.Animation, settle?: () => void): () => void {
  const media = gsap.matchMedia()
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const tween = animate().pause()
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect()
        tween.play()
      }
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      settle?.()
    }
  })
  return () => media.revert()
}

const cleanups = new WeakMap<Element, () => void>()

export const vSeriesReveal: ObjectDirective<Element, number | undefined> = {
  mounted(element, { value }) {
    const cleanup = playWhenVisible(element, () => {
      const timeline = gsap.timeline()
      if (element instanceof SVGSVGElement) {
        timeline.fromTo(element.querySelectorAll('path[data-series]'),
          { strokeDasharray: '1 1', strokeDashoffset: 1 },
          { strokeDashoffset: 0, autoRound: false, duration: .8, stagger: .09, ease: 'power1.inOut', clearProps: 'strokeDasharray,strokeDashoffset' })
        const marker = element.querySelector('[data-endpoint]')
        if (marker) timeline.from(marker, { opacity: 0, duration: .12, clearProps: 'opacity' })
      } else {
        timeline.from(element, { scaleX: 0, transformOrigin: 'left', duration: .55,
          ease: 'power2.out', clearProps: 'transform,transformOrigin' }, value ?? 0)
      }
      return timeline
    })
    cleanups.set(element, cleanup)
  },
  unmounted(element) {
    cleanups.get(element)?.()
    cleanups.delete(element)
  },
}
