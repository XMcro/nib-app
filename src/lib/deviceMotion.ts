import { registerPlugin } from '@capacitor/core'
import { touchApp } from './platform'
import type { Pull } from './ribbonCloth'

/**
 * How the iPhone or iPad is held and moved (ios NibMotionPlugin), for the ribbon on a new note (components/Ribbon): which
 * way is down across the screen, and the device's own movement, only while something is watching. None on a Mac, which
 * has no sensor for it, or in a browser, whose own would ask the writer first.
 */
const sensors = registerPlugin<{
  start(): Promise<{ available: boolean }>
  stop(): Promise<void>
  addListener(event: 'motion', listener: (now: { gx: number; gy: number; ax: number; ay: number }) => void): Promise<{ remove: () => Promise<void> }>
}>('NibMotion')

/** A g of the device's own movement, as the cloth feels it (lib/ribbonCloth): its page's down is 900 points a second a second. */
const SHAKE = 2200

/** Each reading, until the returned function is called. The cloth is pushed against the way the device moves, as a hand moving it pushes. */
export function watchMotion(listener: (pull: Pull) => void): () => void {
  if (!touchApp) return () => {}
  let watching = true
  let handle: { remove: () => Promise<void> } | null = null
  void sensors
    .addListener('motion', ({ gx, gy, ax, ay }) => {
      if (watching) listener({ gx, gy, jx: -ax * SHAKE, jy: -ay * SHAKE })
    })
    .then((added) => {
      if (watching) handle = added
      else void added.remove()
    })
    // None where it isn't (a browser): the ribbon then hangs still, as on a Mac.
    .catch(() => {})
  sensors.start().catch(() => {})
  return () => {
    watching = false
    void handle?.remove()
    sensors.stop().catch(() => {})
  }
}
