import { touchApp } from './platform'

/**
 * What an empty list says (copy draft §40, approved 14 December): that it's empty, and how to put something in it.
 * A button is pressed with Tap on an iPhone or iPad, and with Click on a Mac and in a browser.
 */
export const press = (touch = touchApp) => (touch ? 'Tap' : 'Click')

/** Where in the library: all of them, a folder or a category by its name, the archive, or the templates. */
export type EmptyPlace = { all: true } | { named: string } | { archive: true } | { templates: true }

/**
 * What the library's New button is on a phone: a pen and no words (components/Library), so the line names the pen
 * there, and New note or New page where the button says it (the owner's word, 14 December).
 */
export const THE_PEN = 'the pen'

/** The library's notes or pages, with nothing in them where it's showing; `button`, what the New button shows. */
export function emptyLibrary(kind: 'note' | 'page', shown: EmptyPlace, touch = touchApp, button = `New ${kind}`): string {
  const add = `${press(touch)} ${button}`
  if ('templates' in shown) return `No ${kind} templates yet. ${add} to make one, or choose More… → Save as template in a ${kind}’s ••• menu.`
  if ('archive' in shown) return `No ${kind}s in the archive yet. To put one away here, choose Move to the archive in its ••• menu.`
  if ('named' in shown) return `No ${kind}s in ${shown.named} yet. ${add} to start one here.`
  return kind === 'note' ? `No notes yet. ${add} to jot one down.` : `No pages yet. ${add} to start writing one out.`
}

/** A search that found nothing. Fewer words only helps where there were more than one: it finds what has them all. */
export const noMatches = (words: number) => (words > 1 ? 'No matches. Try fewer words: Nib finds only what has them all.' : 'No matches.')
