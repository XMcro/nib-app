import { useEffect, useEffectEvent } from 'react'
import { deviceKind, hasMod, showsShortcuts, touchApp } from './platform'
import { sheetUp } from './quiet'

/** Keys that still work with ⌘ or ⌃ on iPhone (see `ignore` below). */
const TEXT_EDITING = /^(Key[ACVXZ]|Arrow\w+|Backspace|Delete|Home|End|PageUp|PageDown|(Meta|Control|Shift|Alt)\w*)$/

/** The iPad app, where Nib's own shortcuts work with a keyboard (the owner's decision of 30 November). */
const iPad = touchApp && deviceKind() === 'ipad'

/**
 * Keys the on-screen keyboard hasn't, so only a keyboard sends them, as it
 * alone sends ⌘, ⌥ or ⌃ held down. Not Tab: the larger iPads' on-screen
 * keyboard has one. Nor a letter, or Return, which both type.
 */
const ONLY_A_KEYBOARD = /^(Escape|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Home|End|PageUp|PageDown)$/

/** The keyboard shortcuts, the hints that name them, and where they're turned off. */
export function useShortcuts({ toggleLibrary, startNew, togglePalette, toggleFocus, find, searchLibrary, back, tab }: {
  toggleLibrary: () => void
  startNew: () => void
  togglePalette: () => void
  toggleFocus: () => void
  find: () => void
  searchLibrary: () => void
  /** Back after following a link (components/useBack), saying whether there was somewhere to go: with nowhere, a browser's ⌘[ is its own. */
  back: () => boolean
  /**
   * Runs a tab's command by its id in the palette, and says whether there was one to run: with none, the key is left to do what it does.
   * On an iPad, the commands the Mac's menu has a key for that nothing else here runs, by the same ids.
   */
  tab: (id: 'tab-new' | 'tab-next' | 'tab-previous' | 'new-note' | 'new-page' | 'export-one' | 'format-indent' | 'format-outdent') => boolean
}) {
  // No keyboard support on iPhone: a key pressed with ⌘ or ⌃ does nothing
  // there, neither Nib's shortcuts nor the editor's nor the web view's own
  // (its ⌘B bolds). Caught first, on the way down. The system's text editing
  // stays: copy, cut, paste, undo, select all, moving and deleting. On an iPad
  // they all reach the page, as in a browser, and Nib's own do what they do.
  useEffect(() => {
    if (!touchApp || iPad) return
    const ignore = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || TEXT_EDITING.test(event.code)) return
      event.stopImmediatePropagation()
      event.preventDefault()
    }
    window.addEventListener('keydown', ignore, true)
    return () => window.removeEventListener('keydown', ignore, true)
  }, [])

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // Only a hardware keyboard sends a modifier; the one on screen never
    // does, nor on an iPad Escape or an arrow. From then on the shortcut hints
    // are worth showing on touch too, and a field's ring (index.css). In the
    // iPad app till it's closed, not for good: its keyboard comes and goes.
    if (showsShortcuts && (event.metaKey || event.ctrlKey || event.altKey || (iPad && ONLY_A_KEYBOARD.test(event.key))) && !('keys' in document.documentElement.dataset)) {
      document.documentElement.dataset.keys = ''
      try {
        if (!iPad) localStorage.setItem('nib-keys', '1')
      } catch {
        // Private mode: the hints still show for this session.
      }
    }
    // ⌃Tab on every platform, as in a browser: the next tab, and with Shift the one before.
    if (event.code === 'Tab' && event.ctrlKey && !event.metaKey && !event.altKey && !sheetUp() && tab(event.shiftKey ? 'tab-previous' : 'tab-next')) return event.preventDefault()
    if (!hasMod(event)) return
    // Under a sheet these would change what's behind it, unseen, as the Mac's menu would (App). Commands looks for itself.
    if (sheetUp() && event.code !== 'KeyK') return
    // `code` rather than `key`: on macOS, Option+N is a dead key.
    if (event.code === 'Backslash') {
      event.preventDefault()
      toggleLibrary()
    } else if (event.code === 'KeyN' && event.altKey) {
      event.preventDefault()
      startNew()
    } else if (iPad && event.code === 'KeyN') {
      // The Mac's, which its menu runs there: on an iPad no browser has ⌘N.
      if (tab(event.shiftKey ? 'new-page' : 'new-note')) event.preventDefault()
    } else if (iPad && event.code === 'KeyE' && event.shiftKey && !event.altKey) {
      if (tab('export-one')) event.preventDefault()
    } else if (iPad && (event.code === 'BracketRight' || event.code === 'BracketLeft') && !event.shiftKey && !event.altKey) {
      if (tab(event.code === 'BracketRight' ? 'format-indent' : 'format-outdent')) event.preventDefault()
    } else if (iPad && event.code === 'KeyS' && event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault()
      toggleLibrary()
    } else if (event.code === 'KeyK') {
      event.preventDefault()
      togglePalette()
      // On an iPad a sheet leaves the focus where it was (components/Sheet), and
      // what was typed for Commands went into the writing under it. Drawn by now.
      if (iPad) requestAnimationFrame(() => document.querySelector<HTMLElement>('[role="dialog"][aria-label="Commands"] input')?.focus())
    } else if (event.code === 'KeyF' && event.shiftKey) {
      event.preventDefault()
      toggleFocus()
    } else if (event.code === 'KeyF' && event.altKey) {
      event.preventDefault()
      searchLibrary()
    } else if (event.code === 'KeyF') {
      event.preventDefault()
      find()
    } else if (event.code === 'KeyT' && !event.shiftKey && !event.altKey) {
      if (tab('tab-new')) event.preventDefault()
    } else if (event.code === 'ArrowLeft' && event.ctrlKey && !event.shiftKey && !event.altKey) {
      // ⌃⌘←: ⌘← alone is the start of the line.
      if (back()) event.preventDefault()
    }
  })

  useEffect(() => {
    // On iPhone and iPad nothing names a shortcut, even for someone who had a
    // keyboard attached under 1.0, when one keypress turned the hints on for
    // good: on an iPad, not till a key shows there's a keyboard this time.
    if (touchApp) {
      delete document.documentElement.dataset.keys
      try {
        localStorage.removeItem('nib-keys')
      } catch {
        // Storage off: nothing was remembered.
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
