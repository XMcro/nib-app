import { useSyncExternalStore } from 'react'

/**
 * The voices Read aloud and Listen to your book can read in: the ones Apple
 * installs on the device, Premium and Enhanced ones among them once they've
 * been downloaded in Settings → Accessibility → Spoken Content → Voices, and
 * a Personal Voice the writer has made. As the app lists them
 * (ios/App/App/NibSpeechPlugin), on the device: nothing about them, nor the
 * writing read, leaves it.
 */
export type NibVoice = {
  /** The system's own name for it, to ask for it by. */
  id: string
  name: string
  /** As "en-US": the language and where it's spoken. */
  language: string
  quality: 'default' | 'enhanced' | 'premium'
  /** A Personal Voice: read in only when it's the one chosen. */
  personal: boolean
  /** The system's own for its language: the one Spoken Content reads it in. */
  system?: boolean
}

const BETTER = { premium: 2, enhanced: 1, default: 0 }

/** "en" of "en-US". */
export const languageOf = (code: string) => code.toLowerCase().split(/[-_]/)[0]

/**
 * The voice to read `language` in: the one chosen, while it speaks it;
 * otherwise the best installed for it, Premium, then Enhanced, then the
 * standard one; among voices as good, the system's own for the language, then
 * the one in the device's own accent.
 * In the device's language when the text's couldn't be told. None when
 * nothing installed speaks it: the system's own reads then.
 */
export function pickVoice(voices: NibVoice[], language: string | undefined, { chosen, device }: { chosen?: string | null; device?: string } = {}): string | undefined {
  const wanted = languageOf(language ?? device ?? 'en')
  const speaks = voices.filter((voice) => languageOf(voice.language) === wanted)
  const mine = speaks.find((voice) => voice.id === chosen)
  if (mine) return mine.id
  const accent = (device ?? '').toLowerCase()
  return speaks
    .filter((voice) => !voice.personal)
    .sort(
      (a, b) =>
        BETTER[b.quality] - BETTER[a.quality] ||
        Number(b.system ?? false) - Number(a.system ?? false) ||
        Number(b.language.toLowerCase() === accent) - Number(a.language.toLowerCase() === accent),
    )[0]?.id
}

const CHOSEN_KEY = 'nib-reading-voice'

/** The voice chosen in Settings on this device, by the system's name for it and its own; none, Automatic. */
type Chosen = { id: string; name: string }

function readChosen(): Chosen | null {
  try {
    const kept = JSON.parse(localStorage.getItem(CHOSEN_KEY) ?? 'null') as unknown
    return kept && typeof kept === 'object' && typeof (kept as Chosen).id === 'string' && typeof (kept as Chosen).name === 'string' ? (kept as Chosen) : null
  } catch {
    return null
  }
}

let chosen = readChosen()
const listeners = new Set<() => void>()

/** The voice chosen in Settings on this device, or none: the best installed, then. */
export const chosenVoice = (): string | null => chosen?.id ?? null

/** Chooses `voice` on this device, or none for Automatic. */
export function chooseVoice(voice: NibVoice | null) {
  chosen = voice ? { id: voice.id, name: voice.name } : null
  try {
    if (chosen) localStorage.setItem(CHOSEN_KEY, JSON.stringify(chosen))
    else localStorage.removeItem(CHOSEN_KEY)
  } catch {
    // Storage off: the choice holds till Nib closes.
  }
  for (const listener of listeners) listener()
}

/** The chosen voice's name, or none for Automatic: for Settings' row, as it changes. */
export const useChosenVoiceName = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    () => chosen?.name ?? null,
  )

/** How good a voice is, in the words Apple's Spoken Content settings use; none for the standard one. */
export const QUALITY_NAMES: Record<NibVoice['quality'], string | null> = { premium: 'Premium', enhanced: 'Enhanced', default: null }

/**
 * A voice's sample, in its own language: the first line of a story. Other
 * languages hear the voice say its own name.
 */
export const SAMPLES: Record<string, string> = {
  en: 'The lighthouse stood at the end of the long road.',
  fr: 'Le phare se dressait au bout de la longue route.',
  de: 'Der Leuchtturm stand am Ende der langen Straße.',
  es: 'El faro se alzaba al final del largo camino.',
  it: 'Il faro sorgeva alla fine della lunga strada.',
  pt: 'O farol erguia-se no fim da longa estrada.',
  nl: 'De vuurtoren stond aan het eind van de lange weg.',
  sv: 'Fyren stod vid slutet av den långa vägen.',
  ja: '灯台は長い道の果てに立っていた。',
  zh: '灯塔矗立在漫长道路的尽头。',
  ko: '등대는 긴 길 끝에 서 있었다.',
}
