// First, before React's scheduler loads and chooses how to run its work (lib/immediate).
import './lib/immediate.ts'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
// Customize's serif (lib/look). Only fetched once something is set in it.
import '@fontsource-variable/literata'
import '@fontsource-variable/literata/wght-italic.css'
// The styles' own lettering (src/styles.css), Latin only: anything else is drawn in Nib's usual fonts.
import '@fontsource/caveat/latin-600.css'
import '@fontsource/caveat/latin-ext-600.css'
import '@fontsource/poiret-one/latin-400.css'
import '@fontsource/poiret-one/latin-ext-400.css'
import '@fontsource/silkscreen/latin-400.css'
import '@fontsource/silkscreen/latin-ext-400.css'
import './index.css'
import './styles.css'
import { App } from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { download } from './lib/download.ts'
import { count, sendCounts } from './lib/counts.ts'
import { sweepExports } from './lib/exportFile.ts'
import { keepFilesSwept } from './lib/fileUse.ts'
import { countLaunch } from './lib/feedback.ts'
import { firstUse } from './lib/review.ts'
import { restoreFromMirror } from './lib/mirror.ts'
import { startMacWindow } from './lib/macWindow.ts'
import { macApp, nativeApp } from './lib/platform.ts'
import { paintSelection } from './lib/selectionPaint.ts'
import { keepStoragePersistent } from './lib/storage.ts'
import { followLargerText } from './lib/textSize.ts'
import { installTrustedTypes } from './lib/trustedTypes.ts'
import { warmUp } from './lib/pictureText.ts'

// Before anything can turn text into HTML: the page's policy wants one named (lib/trustedTypes).
installTrustedTypes()

// The offline copy (vite-plugin-pwa's sw.js), in a built page: registered here, as its registerSW.js
// did, since the page's policy runs only the scripts its own inline ones load (lib/csp).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const register = () => void navigator.serviceWorker.register('/sw.js', { scope: '/' })
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register)
}

// iOS's Larger Text, before the first thing is drawn in it.
followLargerText()

// The Mac app draws a selection itself, and faintly: the chosen words are painted by the page as well.
if (macApp) paintSelection()

// Its window has no title bar: Nib's top row makes room for the Mac's three buttons, and moves the window.
if (macApp) startMacWindow()

// Before anything renders, and deliberately not awaited: nothing on screen
// depends on the answer, but the writing does.
void keepStoragePersistent()

// Exports are the writing in the clear (lib/exportFile): any a crash kept from
// going, go now.
if (nativeApp) void sweepExports().catch((error: unknown) => console.warn('Nib: could not clear old exports', error))

// Awaited, unlike the above: if iOS cleared the web view's database, the
// library has to be back before the app shows an empty list or starts a draft.
// A failure here must not stop the app opening on whatever is still there; the
// file is then left alone for the session (see lib/mirror).
if (nativeApp) {
  await restoreFromMirror().catch((error: unknown) => console.error('Nib: restore from the app’s file failed', error))
}

// Files no document uses any more (lib/fileUse): looked for once a day, a couple of minutes in. After the library is
// back (above): looked for in a library iOS had just emptied, every one would seem unused.
keepFilesSwept()

// A launch, for what Nib asks at which (lib/feedback); and any finished day's counts, for a writer who said yes.
// And Vision readied a little after, so the first picture pasted isn't kept waiting for its words (lib/pictureText).
if (nativeApp) {
  countLaunch()
  // The first use on this device, for the review's first week (lib/review).
  firstUse()
  count('opened')
  void sendCounts()
  warmUp()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary save={download}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
