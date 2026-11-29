/** Whether the system asks for less motion: its query asked once, and kept as it changes. */
let reduced: MediaQueryList | null | undefined
let reducing = false
/** Customize's Motion as index.css gives it (--m), for the setting it was read under: read again only when that changes. */
let known: { setting: string | undefined; m: number } | null = null

/**
 * Index.css's motion multiplier for animations run from script: 1 by
 * default, less or none from Customize's Motion, and none when the system
 * asks for less motion, since what these animate is travel. Kept here, not
 * asked of the system and the page's style at each call: every stamp drawn
 * calls it (components/StampArt), and reading the style works it out again.
 */
export function motion(): number {
  if (reduced === undefined) {
    reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
    reducing = !!reduced?.matches
    reduced?.addEventListener?.('change', (event) => (reducing = event.matches))
  }
  if (reducing) return 0
  // Motion is an attribute on <html> (lib/look applyLook), and only it moves --m: read again when it changes.
  const setting = document.documentElement.dataset.motion
  if (known && known.setting === setting) return known.m
  const m = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--m'))
  // Not kept before the stylesheet is there to give it.
  if (Number.isNaN(m)) return 1
  known = { setting, m }
  return m
}
