import { onBeforeUnmount, onMounted, type Ref } from 'vue'
import { gsap } from 'gsap'
import { revealHome } from '~/utils/revealHome.ts'

type Animator = typeof gsap

function animateArtwork(gsap: Animator, root: HTMLElement): () => void {
  const card = root.querySelector<HTMLElement>('.portrait')!
  const image = card.querySelector('img')!
  const media = gsap.matchMedia()
  media.add('(hover: hover) and (pointer: fine)', () => {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    const x = gsap.quickTo(image, 'x', { duration: .32, ease: 'power2.out' })
    const y = gsap.quickTo(image, 'y', { duration: .32, ease: 'power2.out' })
    card.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return
      const bounds = card.getBoundingClientRect()
      x(((event.clientX - bounds.left) / bounds.width - .5) * 8)
      y(((event.clientY - bounds.top) / bounds.height - .5) * 8)
    }, options)
    card.addEventListener('pointerleave', () => { x(0); y(0) }, options)
    return () => controller.abort()
  })
  return () => media.revert()
}

function bindInteractions(gsap: Animator, shell: HTMLElement, signal: AbortSignal): void {
  const selector = '.metric, .queue-link, .address-form, .address-form button, tr[data-pool], .market-message button, .mobile-pool a'
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
  const animations = new WeakMap<Element, gsap.core.Tween>()
  function highlight(control: HTMLElement, active: boolean): void {
    let tween = animations.get(control)
    if (!tween) {
      let target: Element | NodeListOf<Element> = control
      let effect: gsap.TweenVars = { y: -1, filter: 'brightness(1.16)' }
      if (control.matches('.metric')) {
        target = control.querySelector('.ribbon, .orbit')!
        effect = control.matches('.impact') ? { rotation: 8 } : { skewX: 6, x: 3 }
      } else if (control.matches('.queue-link')) {
        target = control.querySelector('span')!
        effect = { x: 2, y: -2 }
      } else if (control.matches('tr')) {
        effect = { backgroundColor: '#302d36' }
      } else if (control.matches('.address-form')) {
        effect = { borderColor: '#eee6ff' }
      }
      tween = gsap.to(target, { ...effect, paused: true, duration: .18, ease: 'power2.out' })
      animations.set(control, tween)
      signal.addEventListener('abort', () => tween?.revert(), { once: true })
    }
    if (active) tween.play()
    else tween.reverse()
  }
  for (const type of ['pointerover', 'pointerout', 'focusin', 'focusout'] as const) {
    shell.addEventListener(type, event => {
      if (!(event.target instanceof Element)) return
      const pointer = event instanceof PointerEvent
      if (pointer && (!fine.matches || event.pointerType === 'touch')) return
      const entering = type === 'pointerover' || type === 'focusin'
      let control = event.target.closest<HTMLElement>(selector)
      while (control && shell.contains(control)) {
        if (!(event.relatedTarget instanceof Node && control.contains(event.relatedTarget))) {
          const retained = pointer ? control.matches(':focus-within') : fine.matches && control.matches(':hover')
          highlight(control, entering || retained)
        }
        control = control.parentElement?.closest<HTMLElement>(selector) ?? null
      }
    }, { signal })
  }
  const press = gsap.to(shell.querySelector('.address-form button'), { scale: .95, duration: .09, paused: true })
  shell.querySelector('.address-form button')?.addEventListener('pointerdown', () => press.play(), { signal })
  for (const type of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(type, () => press.reverse(), { signal })
  }
}

function bindDisclosures(gsap: Animator, root: HTMLElement, signal: AbortSignal): void {
  const moving = new Map<HTMLDetailsElement, { opening: boolean; tween: gsap.core.Tween }>()
  root.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return
    const details = event.target.closest('summary')?.closest<HTMLDetailsElement>('.mobile-pool')
    const panel = details?.querySelector<HTMLElement>('.pool-disclosure')
    if (!details || !panel) return
    event.preventDefault()
    const previous = moving.get(details)
    const opening = !(previous?.opening ?? details.open)
    const height = details.open ? panel.getBoundingClientRect().height : 0
    previous?.tween.kill()
    details.open = true
    const tween = gsap.fromTo(panel, { height }, {
      height: opening ? panel.scrollHeight : 0, duration: .18, ease: 'power2.out',
      onComplete: () => {
        details.open = opening
        panel.style.removeProperty('height')
        moving.delete(details)
      },
    })
    moving.set(details, { opening, tween })
  }, { signal })
  signal.addEventListener('abort', () => {
    for (const [details, { opening, tween }] of moving) {
      tween.kill()
      details.open = opening
      details.querySelector<HTMLElement>('.pool-disclosure')?.style.removeProperty('height')
    }
    moving.clear()
  }, { once: true })
}

export function useHomeMotion(home: Ref<HTMLElement | null>): void {
  let media: gsap.MatchMedia | undefined
  onMounted(() => {
    const root = home.value
    if (!root) return
    let playOpening = window.matchMedia('(prefers-reduced-motion: no-preference)').matches
    media = gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const controller = new AbortController()
      const stopArtwork = animateArtwork(gsap, root)
      const stopReveal = revealHome(root, playOpening)
      playOpening = false
      bindInteractions(gsap, root, controller.signal)
      bindDisclosures(gsap, root, controller.signal)
      return () => {
        controller.abort()
        stopArtwork()
        stopReveal()
      }
    })
  })
  onBeforeUnmount(() => media?.revert())
}
