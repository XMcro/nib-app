import { nibWindow } from './keyboard'

/**
 * The Mac window, which has no title bar: Nib's own top row is the top of the window, and macOS's three buttons
 * (close, minimise, full screen) stand in it at the left (ios/App/App/NibWindowPlugin.swift, MacWindow).
 *
 * What a title bar did is the row's now. Pressed where there is nothing else to press, it moves the window, and
 * twice, does what the Mac does with a title bar pressed twice. The rest of it is pressed as anything in the page is:
 * the app holds the window still while the pointer is up there, or a drag across the words in search moved the window
 * and chose nothing.
 */

/** As tall as the library's header, the taller of the rows. */
const ROW = 56

/** What a press is for before it is for the window: anything to press, and words, to write in or to choose. */
const PRESSED = 'a, button, input, select, textarea, label, summary, [role="button"], [tabindex="0"], .nib-editor'

/** Keeps room for the buttons (index.css, --nib-buttons) and moves the window. Once, at start, in the Mac app. Returns a stop function. */
export function startMacWindow(): () => void {
  const root = document.documentElement
  // Full screen has no buttons, and nowhere to move to.
  let full = false
  const set = (on: boolean) => {
    full = on
    root.toggleAttribute('data-window-buttons', !on)
  }
  const onFullScreen = (event: Event) => {
    const { on } = event as Event & { on?: boolean }
    set(on === true)
  }
  const onPress = (event: MouseEvent) => {
    // WebKit has presses of its own making, at -1 and -1, among a Mac app's: nobody's.
    if (full || event.button !== 0 || event.clientY < 0 || event.clientY >= ROW) return
    if (!(event.target instanceof Element) || event.target.closest(PRESSED)) return
    // The caret and the chosen words stay where they are, as they do for a press on any title bar.
    event.preventDefault()
    // Beside a sheet it would close it, with whatever was being written on it. Features closes, as a menu does: it opens
    // from this row, and its button pressed again is this press.
    const sheet = event.target.closest('.nib-overlay')
    if (sheet && !sheet.querySelector('.nib-features')) event.stopPropagation()
    nibWindow.moveWindow({ twice: event.detail === 2 }).catch(() => {})
  }
  set(false)
  window.addEventListener('nibfullscreen', onFullScreen)
  window.addEventListener('mousedown', onPress, true)
  // Opened in full screen, as it was left: before the page was listening.
  let stopped = false
  nibWindow.fullScreen().then(
    ({ on }) => {
      if (on && !stopped) set(true)
    },
    () => {},
  )
  return () => {
    stopped = true
    window.removeEventListener('nibfullscreen', onFullScreen)
    window.removeEventListener('mousedown', onPress, true)
    root.removeAttribute('data-window-buttons')
  }
}
