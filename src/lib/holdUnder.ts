import { touchApp } from './platform'

/** What's over the library and the writing now (a sheet, the letter from the mailbox), the newest last. */
export const up: object[] = []

const told = new Set<() => void>()
/**
 * Told as anything comes up or goes: the features button's list (components/BarFeatures) goes for any other, and a
 * count gone up waits for the last to go (lib/moments).
 */
export function onUp(listener: () => void) {
  told.add(listener)
  return () => void told.delete(listener)
}

const inField = (element: Element | null) => element instanceof HTMLElement && (element.isContentEditable || element.matches('input, textarea, select'))

/**
 * The library and the writing (App's [data-under-sheets]) out of reach of Tab
 * and VoiceOver while a sheet or the letter is over them, and back with the
 * last of them to go. Not with a field in them holding the iPhone or iPad
 * keyboard, as inert would take its focus and drop it.
 */
export function holdUnder(over: object) {
  const under = document.querySelector('[data-under-sheets]')
  up.push(over)
  told.forEach((listener) => listener())
  if (!(touchApp && under?.contains(document.activeElement) && inField(document.activeElement))) under?.setAttribute('inert', '')
  return () => {
    up.splice(up.indexOf(over), 1)
    if (up.length === 0) under?.removeAttribute('inert')
    told.forEach((listener) => listener())
  }
}
