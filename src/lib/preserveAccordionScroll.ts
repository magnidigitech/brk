/**
 * Keeps a clicked accordion header pinned at its current viewport Y position
 * while Framer Motion collapses/expands sibling panels above it, preventing
 * the browser from jumping to the bottom of the page.
 */
export function preserveAccordionScroll(el: HTMLElement | null, durationMs = 280) {
  if (!el || typeof window === 'undefined') return

  const initialTop = el.getBoundingClientRect().top
  const targetTop = Math.max(88, initialTop) // Keep clear of sticky navbar
  const start = performance.now()

  const tick = (now: number) => {
    if (!el.isConnected) return
    const currentTop = el.getBoundingClientRect().top
    const delta = currentTop - targetTop
    if (Math.abs(delta) > 0.5) {
      window.scrollBy({ top: delta, behavior: 'instant' as ScrollBehavior })
    }
    if (now - start < durationMs) {
      requestAnimationFrame(tick)
    }
  }

  requestAnimationFrame(tick)
}
