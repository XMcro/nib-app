/** Shows a count rising from `start` to `to`, easing out, over `span` ms, after `delay`. Returns what stops it. */
export function countUp(start: number, to: number, span: number, delay: number, show: (count: number) => void): () => void {
  let frame = 0
  // Timed by the frames' own clock alone: performance.now()'s can be hours apart from it on a device that slept with Nib
  // open, and a count begun by one and read by the other showed a number far below its start, wider than its card.
  let began: number | undefined
  const wait = window.setTimeout(() => {
    frame = requestAnimationFrame(function step(now) {
      began ??= now
      // With motion off there's no span: the end at once.
      const t = span > 0 ? Math.min(1, Math.max(0, (now - began) / span)) : 1
      show(Math.round(start + (to - start) * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(step)
    })
  }, delay)
  return () => {
    window.clearTimeout(wait)
    cancelAnimationFrame(frame)
  }
}
