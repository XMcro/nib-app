import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import type { JSONContent } from '@tiptap/react'
import { docOf } from '../editor/bookFind'
import { nativeApp } from './platform'
import { chosenVoice, languageOf, pickVoice, SAMPLES, type NibVoice } from './voices'

/**
 * Read aloud: the writing read back a sentence at a time, on the device. In
 * the app, on iPhone, iPad and Mac alike, it's the app's voice
 * (ios/App/App/NibSpeechPlugin): the one chosen in Settings, or the best
 * installed for the language of the text (lib/voices). On the web, the
 * browser's own speech (speechSynthesis), in its voice.
 *
 * And with Nib Plus, in the app, the same voice saved as audio instead
 * (`record`): a document, or a whole book, to proofread by ear away from the
 * screen.
 */

/** A sentence to read, and where it is in the document. */
export type Sentence = { text: string; from: number; to: number }

const segmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' })
// A title or short form that a sentence doesn't end at, though the segmenter thinks so.
const SHORT = /(?:^|\s)(?:Mr|Mrs|Ms|Mx|Dr|Prof|St|Mt|vs|e\.g|i\.e)\.\s*$/

/**
 * The sentences between `from` and `to`, a paragraph at a time: headings,
 * list items, quotes and table cells too. Footnotes and pictures aren't read,
 * nor are notes to self, which aren't in the text.
 */
export function sentencesIn(doc: PMNode, from = 0, to = doc.content.size): Sentence[] {
  const found: Sentence[] = []
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true
    const start = pos + 1
    // A space for each footnote or line break, so places in it are places in the document.
    const text = node.textBetween(0, node.content.size, undefined, ' ')
    let open: number | null = null
    for (const { segment, index } of segmenter.segment(text)) {
      const begin: number = open ?? index
      const end = index + segment.length
      open = SHORT.test(segment) && end < text.length ? begin : null
      if (open !== null) continue
      const a = Math.max(start + begin, from)
      const b = Math.min(start + end, to)
      const piece = text.slice(a - start, b - start)
      const words = piece.trim()
      if (a >= b || !/[\p{L}\p{N}]/u.test(words)) continue
      const lead = piece.length - piece.trimStart().length
      found.push({ text: words, from: a + lead, to: a + lead + words.length })
    }
    return false
  })
  return found
}

/**
 * What Read aloud reads: the words selected, or else from the start of the
 * sentence the caret is in to the end. With nothing after the caret, as when
 * the writer has just finished, the whole document. Not what is in `away`:
 * the lines folded out of sight (editor/fold), which are passed over.
 */
export function toRead(doc: PMNode, selection: { from: number; to: number; empty: boolean }, away: { from: number; to: number }[] = []): Sentence[] {
  const showing = (sentences: Sentence[]) => sentences.filter((sentence) => !away.some((gone) => sentence.from >= gone.from && sentence.from < gone.to))
  if (!selection.empty) return showing(sentencesIn(doc, selection.from, selection.to))
  const all = showing(sentencesIn(doc))
  const here = all.findIndex((sentence) => sentence.to > selection.from)
  return here < 0 ? all : all.slice(here)
}

/** A taste has this many words at least, where there are as many: a title alone is no taste of being read to. */
export const TASTE_WORDS = 15

/**
 * A taste of what `toRead` gave, without Nib Plus (lib/tastes): whole
 * paragraphs from where it starts, to the end of the first that brings it to
 * TASTE_WORDS. So one paragraph, or a title and short lines with the paragraph after them.
 */
export function tasteOf(doc: PMNode, sentences: Sentence[]): Sentence[] {
  const taste: Sentence[] = []
  let words = 0
  let end = -1
  for (const sentence of sentences) {
    if (sentence.from >= end) {
      if (words >= TASTE_WORDS) break
      end = doc.resolve(sentence.from).end()
    }
    taste.push(sentence)
    words += sentence.text.split(/\s+/).filter(Boolean).length
  }
  return taste
}

/** How a sentence's speaking ended: read to its end, cut short (paused, stopped), or the voice failed. */
type Spoken = 'end' | 'cut' | 'failed'
/** Speaks a sentence, in `voice` where it can be asked for (the app's): the system's own without one. */
type Voice = { speak(text: string, rate: number, then: (how: Spoken) => void, voice?: string): void; cancel(): void }

// Held while it's spoken, or the browser can collect it before it has finished.
const speaking = new Set<SpeechSynthesisUtterance>()
const webVoice: Voice = {
  speak(text, rate, then) {
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = rate
    utterance.onend = () => {
      speaking.delete(utterance)
      then('end')
    }
    utterance.onerror = (event) => {
      speaking.delete(utterance)
      then(event.error === 'interrupted' || event.error === 'canceled' ? 'cut' : 'failed')
    }
    speaking.add(utterance)
    speechSynthesis.speak(utterance)
  },
  cancel: () => speechSynthesis.cancel(),
}

const nibSpeech = registerPlugin<{
  speak(options: { text: string; rate: number; voice?: string }): Promise<{ finished: boolean }>
  stop(): Promise<void>
  /** `pieces` as an .m4a named `name` in Caches/exports (lib/exportFile), telling `recording` how far it has got. Answers its place. */
  record(options: { name: string; pieces: Piece[]; rate: number; voice?: string }): Promise<{ path: string }>
  /** The voices installed on this device (lib/voices), novelty ones left out. */
  voices(): Promise<{ voices: NibVoice[] }>
  /** The language `text` is in, as "en", worked out on the device; none when it can't be told. */
  language(options: { text: string }): Promise<{ language?: string }>
  /** On the Mac, System Settings at Read & Speak, where voices are downloaded. Elsewhere it can't, and rejects. */
  openVoices(): Promise<void>
  /** Whether Nib may read in a Personal Voice; with `ask`, the system asks the writer (once). */
  personalVoice(options: { ask: boolean }): Promise<{ status: PersonalVoiceStatus }>
  stopRecording(): Promise<void>
  addListener(event: 'recording', listener: (progress: { done: number; of: number }) => void): Promise<PluginListenerHandle>
}>('NibSpeech')
// The app's (ios/App/App/NibSpeechPlugin): the Mac's web view has no speech of
// its own, and an iPhone's or iPad's can't be asked for a voice's quality, nor
// read in a Personal Voice.
const appVoice: Voice = {
  speak(text, rate, then, voice) {
    nibSpeech.speak({ text, rate, ...(voice ? { voice } : {}) }).then(
      ({ finished }) => then(finished ? 'end' : 'cut'),
      () => then('failed'),
    )
  },
  cancel: () => void nibSpeech.stop().catch(() => {}),
}

const voice = (): Voice | null => (nativeApp ? appVoice : typeof speechSynthesis !== 'undefined' ? webVoice : null)

/**
 * The app's voice for `text`: the one chosen, or the best installed for its
 * language (lib/voices). None on the web, or when the app can't say: the
 * system's own reads then.
 */
async function voiceFor(text: string): Promise<string | undefined> {
  if (!nativeApp) return undefined
  try {
    const [{ voices }, { language }] = await Promise.all([nibSpeech.voices(), nibSpeech.language({ text: text.slice(0, 2000) })])
    return pickVoice(voices, language, { chosen: chosenVoice(), device: navigator.language })
  } catch {
    return undefined
  }
}

/** The voices installed on this device, for Settings to choose from (lib/voices). None on the web. */
export async function installedVoices(): Promise<NibVoice[]> {
  if (!nativeApp) return []
  try {
    return (await nibSpeech.voices()).voices
  } catch {
    return []
  }
}

/** A line read in `voice`, at Read aloud's speed, cutting short any sample still being read. */
export function sampleVoice(voice: NibVoice) {
  void nibSpeech
    .stop()
    .then(() => nibSpeech.speak({ text: SAMPLES[languageOf(voice.language)] ?? voice.name, rate: savedRate(), voice: voice.id }))
    .catch(() => {})
}

/** Whether Nib may read in the writer's Personal Voice: not asked yet, refused, allowed, or not on this device. */
export type PersonalVoiceStatus = 'notDetermined' | 'denied' | 'authorized' | 'unsupported'

/** Where Nib stands with the Personal Voice, asking nothing. */
export async function personalVoiceStatus(): Promise<PersonalVoiceStatus> {
  if (!nativeApp) return 'unsupported'
  try {
    return (await nibSpeech.personalVoice({ ask: false })).status
  } catch {
    return 'unsupported'
  }
}

/** The system's prompt to let Nib read in the Personal Voice, shown once: only when the writer chooses it. */
export async function askPersonalVoice(): Promise<PersonalVoiceStatus> {
  try {
    return (await nibSpeech.personalVoice({ ask: true })).status
  } catch {
    return 'unsupported'
  }
}

/** On the Mac, System Settings where better voices are downloaded (components/VoicesPanel). */
export const openVoiceSettings = () => void nibSpeech.openVoices().catch(() => {})

/** The reading begun last: one begun before it, still finding its voice, says nothing. */
let latest: object | null = null

/** Whether this device can read aloud. */
export const canReadAloud = voice() !== null

export type Reader = { pause(): void; resume(): void; stop(): void; setRate(rate: number): void }

/** The speeds the reading bar steps through, slower and faster: 1 is the voice's own. */
export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2]
const RATE_KEY = 'nib-reading-rate'

/** The speed last chosen on this device. */
export function savedRate(): number {
  try {
    const rate = Number(localStorage.getItem(RATE_KEY))
    return RATES.includes(rate) ? rate : 1
  } catch {
    return 1
  }
}

export function saveRate(rate: number) {
  try {
    localStorage.setItem(RATE_KEY, String(rate))
  } catch {
    // Storage off: the speed holds for this reading.
  }
}

/**
 * Reads the sentences one after another, saying which is being read. Paused,
 * it starts that sentence again on resuming: each is spoken on its own, and
 * cutting one short is the same in every browser where pausing isn't.
 * `onEnd` says whether it read to the end (false: the voice failed).
 */
export function readAloud(
  sentences: Sentence[],
  { rate = 1, onSentence, onEnd }: { rate?: number; onSentence: (index: number) => void; onEnd: (finished: boolean) => void },
): Reader {
  const speech = voice()!
  let index = 0
  let stopped = false
  // The sentence now being spoken: what a cut-short one reports afterwards doesn't count.
  let current: object | null = null
  const reading = {}
  latest = reading
  // The voice, found once for the whole reading, in the language of what's read.
  let found: string | undefined
  let finding: Promise<void> | null = nativeApp
    ? voiceFor(sentences.map((sentence) => sentence.text).join(' ')).then((id) => {
        found = id
        finding = null
      })
    : null

  function end(finished: boolean) {
    stopped = true
    current = null
    onEnd(finished)
  }

  function speak() {
    if (index >= sentences.length) return end(true)
    const turn = {}
    current = turn
    onSentence(index)
    if (finding) return void finding.then(() => current === turn && latest === reading && say(turn))
    say(turn)
  }

  function say(turn: object) {
    speech.speak(
      sentences[index].text,
      rate,
      (how) => {
        if (current !== turn || how === 'cut') return
        if (how === 'failed') {
          speech.cancel()
          return end(false)
        }
        index += 1
        speak()
      },
      found,
    )
  }

  speech.cancel()
  speak()
  return {
    pause() {
      current = null
      speech.cancel()
    },
    resume() {
      if (!stopped && !current) speak()
    },
    stop() {
      stopped = true
      current = null
      speech.cancel()
    },
    // At once: the sentence being read starts again at the new speed.
    setRate(next) {
      rate = next
      if (!current) return
      current = null
      speech.cancel()
      speak()
    },
  }
}

/** What a recording says, in order: a sentence, or a pause in seconds. */
export type Piece = { say: string } | { pause: number }

/** The pause between one document and the next: a breath before the next chapter's title. */
const BETWEEN = 1.5

/**
 * What a recording of `bodies` says: a document, or a book's in order (its
 * title page, each part's name, its chapters), each read as Read aloud reads
 * it, from its first line, its title. All of it, folded or not, with a pause
 * between one and the next.
 */
export function piecesOf(bodies: JSONContent[]): Piece[] {
  const pieces: Piece[] = []
  for (const body of bodies) {
    const said = sentencesIn(docOf(body)).map((sentence) => ({ say: sentence.text }))
    if (said.length === 0) continue
    if (pieces.length > 0) pieces.push({ pause: BETWEEN })
    pieces.push(...said)
  }
  return pieces
}

/** A recording stopped before it was done (stopRecording). */
export class RecordingStopped extends Error {}

/** Another recording was already being made: one at a time. */
export class RecordingBusy extends Error {}

/** Why the Plus sheet opened, when audio was asked for without it. */
export const AUDIO_PLUS = 'Saving your writing as audio, to listen to away from the screen, is part of Nib Plus.'

/**
 * `pieces` as audio in the system's voice, at Read aloud's speed (savedRate):
 * an .m4a named `name`, made by the app (ios/App/App/NibSpeechPlugin) on
 * iPhone, iPad and Mac alike. `onProgress` hears how much is done, 0 to 1.
 * Answers its place, to be handed over (lib/exportFile handOverFile).
 * Stopped, it throws RecordingStopped; with another being made, RecordingBusy.
 */
export async function record(name: string, pieces: Piece[], onProgress?: (done: number) => void): Promise<string> {
  const listening = onProgress ? await nibSpeech.addListener('recording', ({ done, of }) => onProgress(of > 0 ? done / of : 0)) : null
  try {
    // In Read aloud's voice for what it says.
    const said = pieces.flatMap((piece) => ('say' in piece ? [piece.say] : [])).join(' ')
    const chosen = await voiceFor(said)
    const { path } = await nibSpeech.record({ name, pieces, rate: savedRate(), ...(chosen ? { voice: chosen } : {}) })
    return path
  } catch (error) {
    const code = (error as { code?: unknown }).code
    if (code === 'stopped') throw new RecordingStopped()
    if (code === 'busy') throw new RecordingBusy()
    throw error
  } finally {
    await listening?.remove()
  }
}

/** Ends the recording being made, if there is one: nothing of it is kept. */
export const stopRecording = (): Promise<void> => nibSpeech.stopRecording().catch(() => {})
