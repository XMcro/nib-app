import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { JSONContent } from '@tiptap/core'
import { macApp } from './platform'

/**
 * Voice notes: a meeting, or anything said aloud, recorded in Nib and turned
 * into text on the device (Apple's own speech recognition, from iOS 26 and
 * macOS 26). The recording is the app's (ios/App/App/NibRecorderPlugin): in
 * pieces of five minutes, so a long one loses at most the piece under way if
 * Nib is closed mid-sentence, and it goes on with the screen locked.
 */

/** A recording, by the id its folder has: when it began (ms) and how long it ran (seconds). */
export type Kept = { id: string; startedAt: number; seconds: number }

/** What was said, each phrase with where it starts and ends in the recording, in seconds. */
export type Said = { text: string; at: number; to: number }
export type Transcript = Kept & { segments: Said[] }

/** How far a recording has got to being text: pieces done of all, and whether Apple's speech model is being fetched first. */
export type Transcribing = { done: number; of: number; preparing: boolean }

/** What the recorder says as it goes: how long so far, how loud, and whether it's paused, by the writer, by something else (a call), or for want of room on the device. */
export type Recording = { elapsed: number; level: number; paused: boolean; interrupted?: boolean; full?: boolean }

export const recorder = registerPlugin<{
  /** Whether this device can make voice notes: iOS 26 or macOS 26, and a microphone. And the recording going now, if one is. */
  status(): Promise<{ available: boolean; recording?: Recording }>
  /** Asks for the microphone the first time, then records; rejects `denied` when it isn't allowed. */
  start(): Promise<{ id: string }>
  pause(): Promise<void>
  resume(): Promise<void>
  /** Ends it, every piece kept. */
  stop(): Promise<{ id: string; seconds: number }>
  /**
   * The recording turned into text, on the device: each piece as it closes
   * while recording, and any not done yet now, each one's text kept beside it
   * as it's done, so a long one closed partway loses none. Rejects
   * `unsupported` where this device can't, in its language, and `model` when
   * Apple's speech model couldn't be fetched.
   */
  finish(options: { id: string }): Promise<Transcript>
  /** The recordings not yet made into notes, as when Nib closed before one was. */
  left(): Promise<{ recordings: Kept[] }>
  /** The recording as one compressed audio file (AAC, .m4a) in Caches/exports, named `name`, to attach or save a copy of. */
  compress(options: { id: string; name: string }): Promise<{ path: string; size: number }>
  /** Made into a note: the recording let go of, its audio deleted from where Nib kept it. */
  discard(options: { id: string }): Promise<void>
  addListener(event: 'recording', listener: (heard: Recording) => void): Promise<PluginListenerHandle>
  addListener(event: 'transcribing', listener: (progress: Transcribing & { id: string }) => void): Promise<PluginListenerHandle>
}>('NibRecorder')

/** Said once, before the first recording, and kept in Settings. */
export const CONSENT = 'Let everyone know you’re recording. Some places require everyone’s permission.'

/** Said with it, in the reminder and in Settings → Privacy. */
export const ON_DEVICE = 'It’s turned into text on this device: nothing is sent anywhere to do it.'

const CONSENT_KEY = 'nib-voice-consent'

/** The reminder has been seen on this device. */
export function consentSeen(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === '1'
  } catch {
    return false
  }
}

export function keepConsentSeen() {
  try {
    localStorage.setItem(CONSENT_KEY, '1')
  } catch {
    // Storage off: it's said again next time.
  }
}

/** Where the microphone is allowed, on this device. */
export const MICROPHONE_DENIED = `Nib isn’t allowed to use the microphone. You can allow it in ${macApp ? 'System Settings' : 'Settings'} → Privacy & Security → Microphone.`

/** Why a recording couldn't be made into text, kept to be tried again. */
export const TRANSCRIBE_PROBLEMS: Record<string, string> = {
  model: 'Nib couldn’t get the speech model from Apple. Your recording is kept: connect to the internet and Nib will try again.',
  unsupported: 'This device can’t turn speech in its language into text. Your recording is kept.',
}
export const TRANSCRIBE_FAILED = 'Nib couldn’t turn the recording into text just then. It’s kept, to try again.'

/** A pause this long, in seconds, and what's said after it is a new paragraph. */
const PAUSE = 1.5

/** What was said in paragraphs, each with where it starts: one while the talk runs on, another after each pause. */
function paragraphsOf(segments: Said[]): { at: number; text: string }[] {
  const paragraphs: { at: number; words: string[] }[] = []
  let last: Said | null = null
  for (const segment of segments) {
    const text = segment.text.trim()
    if (!text) continue
    if (!last || segment.at - last.to >= PAUSE) paragraphs.push({ at: segment.at, words: [] })
    paragraphs[paragraphs.length - 1].words.push(text)
    last = segment
  }
  return paragraphs.map(({ at, words }) => ({ at, text: words.join(' ') }))
}

const line = (text: string, bold = false): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text, ...(bold ? { marks: [{ type: 'bold' }] } : {}) }] })

/** What was said, as a note's text: a paragraph while the talk runs on, and another after each pause. */
export function transcriptBody(segments: Said[]): JSONContent {
  const paragraphs = paragraphsOf(segments)
  return { type: 'doc', content: paragraphs.length ? paragraphs.map(({ text }) => line(text)) : [{ type: 'paragraph' }] }
}

/** How often the note marks where it is in the recording, in seconds. */
const MARK_EVERY = 300

/**
 * A voice note's note: titled with the day it was recorded (its first line,
 * as a note's title is), then when and how long, then what was said, with
 * where it is in the recording marked, in bold, every five minutes it reaches.
 */
export function voiceNoteBody(transcript: Transcript, { locale, timeZone }: { locale?: string; timeZone?: string } = {}): JSONContent {
  const began = new Date(transcript.startedAt)
  const day = began.toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric', timeZone })
  const time = began.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', timeZone })
  const content = [line(`Voice note, ${day}`), line(`Recorded at ${time} · ${formatElapsed(transcript.seconds)}`)]
  let marked = 0
  for (const { at, text } of paragraphsOf(transcript.segments)) {
    const reached = Math.floor(at / MARK_EVERY) * MARK_EVERY
    if (reached > marked) {
      content.push(line(formatElapsed(reached), true))
      marked = reached
    }
    content.push(line(text))
  }
  return { type: 'doc', content }
}

/** Seconds of a recording that, compressed (NibRecorderPlugin `compress`, about 3 KB a second), still fit as one attachment of 25 MB. */
export const ATTACH_SECONDS = 2.25 * 3600

/** "0:07", "12:34", "1:02:03". */
export function formatElapsed(seconds: number): string {
  const whole = Math.floor(seconds)
  const [h, m, s] = [Math.floor(whole / 3600), Math.floor((whole % 3600) / 60), whole % 60]
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}
