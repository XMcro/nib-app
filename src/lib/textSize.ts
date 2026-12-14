import { deviceKind, touchApp } from './platform'

/** iOS's body text at its default size, in points. */
const BODY = 17
/** Twice the default: the first two Larger Accessibility Sizes in full (28 and 33 points), the three above held there. They go on to three times (53), where on a phone Notes runs into Commands above the writing, and the library's chips outgrow their height. */
const MOST = 2

/** The narrowest iPhone's width in points: as narrow as Nib is laid out for. */
const NARROWEST = 320

/**
 * iOS's Larger Text, for Nib's own words: its buttons, rows and sheets. They're
 * set in px, which a root font size doesn't move and a text size adjustment
 * does, and the system's body font says how large iOS is set. Not the writing,
 * which has Customize's size, or the fields, 16 points on touch already
 * (index.css). Nothing on a Mac, which doesn't have the setting, or at iOS's
 * default size or below it. An iPad's web view, a desktop one, ignores the
 * adjustment: there the whole page is drawn larger instead (`enlarge`).
 */
export function followLargerText() {
  if (!touchApp) return
  const probe = document.createElement('span')
  probe.hidden = true
  probe.style.font = '-apple-system-body'
  // Or it reads as scaled by what this sets, and grows each time it's read.
  probe.style.setProperty('-webkit-text-size-adjust', '100%')
  document.body.append(probe)
  const pad = deviceKind() === 'ipad'
  const viewport = pad ? document.querySelector<HTMLMetaElement>('meta[name="viewport"]') : null
  const asBuilt = viewport?.content ?? ''
  const follow = () => {
    const asked = parseFloat(getComputedStyle(probe).fontSize) / BODY
    if (pad) return viewport && enlarge(viewport, asBuilt, asked)
    const scale = Math.min(asked, MOST)
    if (scale > 1) document.documentElement.style.setProperty('-webkit-text-size-adjust', `${Math.round(scale * 100)}%`)
    else document.documentElement.style.removeProperty('-webkit-text-size-adjust')
  }
  follow()
  // Changed in Settings while Nib was away.
  document.addEventListener('visibilitychange', follow)
  // A window made narrower has less room to grow in, and one made wider more.
  if (pad) window.addEventListener('resize', follow)
}

/**
 * An iPad's page drawn larger by `asked`, all of it: laid out that much
 * narrower and scaled up to fill the same window, as the viewport asks, which
 * is what Safari's own text size does to a page there. Held at that scale, so
 * a pinch can't leave it. Never more than twice, as on an iPhone, nor so much
 * that the page is left narrower than the narrowest iPhone: a narrow Slide
 * Over or Split View window grows less, or not at all. The writing grows with
 * the rest, since it's the page that's larger; its own size is Customize's.
 * The keyboard's place, told in the window's points, is turned into this measure where it's used (lib/keyboard).
 */
function enlarge(viewport: HTMLMetaElement, asBuilt: string, asked: number) {
  // The window's width in points: the page's own, by the scale it's drawn at now.
  const points = window.innerWidth * (window.visualViewport?.scale ?? 1)
  const scale = Math.round(Math.max(1, Math.min(asked, MOST, points / NARROWEST)) * 100) / 100
  const content = scale > 1 ? `initial-scale=${scale}, minimum-scale=${scale}, maximum-scale=${scale}, viewport-fit=cover` : asBuilt
  if (viewport.content === content) return
  viewport.content = content
  drawnAt = scale
  // For the loading screen's nib, which stays the launch screen's size in points (index.html).
  if (scale > 1) document.documentElement.style.setProperty('--nib-page-scale', String(scale))
  else document.documentElement.style.removeProperty('--nib-page-scale')
  // No resize is fired for it: said once the page has been laid out anew, and again in case that took longer.
  const say = () => window.dispatchEvent(new Event(SCALED))
  requestAnimationFrame(say)
  setTimeout(say, 300)
}

let drawnAt = 1

/** The scale an iPad's page is drawn at for Larger Text (`enlarge`), 1 anywhere else: how many of the window's points one of the page's px takes. */
export const pageScale = () => drawnAt

/** Fired on the window when `pageScale` has changed. */
export const SCALED = 'nibscale'
