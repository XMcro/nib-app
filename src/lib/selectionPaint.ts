/**
 * The chosen words, kept as a highlight of the page's own, where the app paints its own selection over the page.
 *
 * The Mac app draws a selection as an iPhone does: itself, over the page, a faint tint of the caret's colour. It
 * paints nothing of the page's `::selection`, so the owner's pick of 30 November, the chosen words inverted,
 * showed in a browser and never in the Mac app (seen there, 11 December). A highlight the page names is painted
 * by the page, though, there as anywhere: so the selection in the writing is kept as one, `nib-selection`, and
 * index.css gives it the ink and the paper. The app's tint still lies over it, and over a picture, which takes no
 * highlight.
 *
 * Only in the writing (`.nib-editor`), as the pick was, and only a selection that is all inside it. Nothing where
 * the web view knows no such highlights (before Safari 17.2): the app's tint, as it was.
 */

const NAME = 'nib-selection'

/** Keeps the highlight where the selection is from now on; returns what stops it. */
export function paintSelection(): () => void {
  if (typeof Highlight === 'undefined' || typeof CSS === 'undefined' || !CSS.highlights) return () => {}
  const highlights = CSS.highlights
  // Not in an input method's words while they're made: the app paints no selection in those, and a clause being
  // converted would show inverted if it were ever the selection.
  let composing = false
  const compose = (event: Event) => {
    composing = event.type === 'compositionstart'
    paint()
  }
  const paint = () => {
    const selection = document.getSelection()
    const range = selection && selection.rangeCount > 0 && !selection.isCollapsed ? selection.getRangeAt(0) : null
    const around = range?.commonAncestorContainer
    const within = (around instanceof Element ? around : around?.parentElement)?.closest('.nib-editor')
    if (range && within && !composing) highlights.set(NAME, new Highlight(range.cloneRange()))
    else highlights.delete(NAME)
  }
  document.addEventListener('selectionchange', paint)
  document.addEventListener('compositionstart', compose)
  document.addEventListener('compositionend', compose)
  paint()
  return () => {
    document.removeEventListener('selectionchange', paint)
    document.removeEventListener('compositionstart', compose)
    document.removeEventListener('compositionend', compose)
    highlights.delete(NAME)
  }
}
