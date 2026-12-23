import { deviceKind } from './platform'

/**
 * Where free notes are kept, said plainly (copy draft §40): in the app, without
 * a Nib Plus subscription and with sync off, the library is on this device and
 * in its own backups, and nowhere else. Said at the top of Settings → Sync &
 * backup and on its tile, and once on a device, after the third note or page
 * with words in it, as a notice (App, lib/useUnprompted); and in the welcome on
 * a new device (components/Welcome). Each names the device in hand, and where
 * it names the others, the two it isn't.
 */

const NAMES = { iphone: 'iPhone', ipad: 'iPad', mac: 'Mac' } as const
type Name = (typeof NAMES)[keyof typeof NAMES]

const here = (): Name => NAMES[deviceKind()]
const others = (device: Name) => Object.values(NAMES).filter((name) => name !== device)

/** Settings → Sync & backup, at the top. */
export function onlyHereLine(device = here()) {
  const [one, other] = others(device)
  return `Your notes are only on this ${device} and its backups. Downloading a backup is free, below. Nib Plus keeps an encrypted copy off this ${device}, and your ${one} and ${other} in step.`
}

/** The Sync & backup tile, in place of "Sync off". */
export const onlyHereTile = (device = here()) => `Only on this ${device}`

/** The notice, once on a device. */
export const onlyHereNotice = (device = here()) => `Your notes are only on this ${device} and its backups. Downloading a backup is free, in Settings.`

/** The welcome's page about Nib (components/Welcome): its title, and its point on where the notes are. */
export const yoursHere = (device = here()) => `Yours, on this ${device}`
export const keptHere = (device = here()) => ({
  title: `Kept on this ${device}`,
  line: `Your notes are only on this ${device} and its backups. Downloading a backup is free, any time, and so is Markdown export.`,
})

/** The way to Nib Plus from both. */
export const BACK_UP_WITH_PLUS = 'Back up with Nib Plus'

/** Why Nib Plus opened, from either. */
export function onlyHerePlus(device = here()) {
  const [one, other] = others(device)
  return `Nib Plus keeps an encrypted copy of your library off this ${device}, and puts it on your ${one} and ${other} too.`
}

/** Notes or pages with words in them before the notice comes. */
export const ONLY_HERE_AFTER = 3

const KEY = 'nib-only-here-said'

/** Said already on this device; or can't be kept as said, with storage off, where it would come at every launch. */
export function onlyHereSaid(): boolean {
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    return true
  }
}

export function sayOnlyHereOnce() {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // Storage off: onlyHereSaid already says it was.
  }
}
