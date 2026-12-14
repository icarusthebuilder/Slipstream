import { gsap } from 'gsap'
import { watch, type Ref } from 'vue'

export function usePageReveal(root: Ref<HTMLElement | null>): void {
  watch(root, (page, _, cleanup) => {
    if (!page) return
    const media = gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const targets = [...page.querySelectorAll<HTMLElement>('[data-reveal]')]
      const tweens = new Map(targets.map((target, index) => [
        target, gsap.from(target, { opacity: 0, y: 14, duration: .52, ease: 'power2.out',
          delay: Math.min(index * .045, .24), paused: true, clearProps: 'opacity,transform' }),
      ]))
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          tweens.get(entry.target as HTMLElement)?.play()
          observer.unobserve(entry.target)
        }
      })
      for (const target of targets) observer.observe(target)
      const showFocused = () => {
        for (const [element, tween] of tweens) {
          if (element.contains(document.activeElement)) tween.progress(1)
        }
      }
      showFocused()
      page.addEventListener('focusin', showFocused)
      return () => {
        observer.disconnect()
        page.removeEventListener('focusin', showFocused)
      }
    })
    cleanup(() => media.revert())
  }, { flush: 'post' })
}
