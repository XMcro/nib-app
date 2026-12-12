import { useEffect, useEffectEvent, useState } from 'react'
import type { Command } from '../components/CommandPalette'
import type { Notice } from './notices'
import { nativeApp } from './platform'
import {
  consentSeen,
  keepConsentSeen,
  MICROPHONE_DENIED,
  recorder,
  TRANSCRIBE_FAILED,
  TRANSCRIBE_PROBLEMS,
  type Kept,
  type Recording,
  type Transcribing,
  type Transcript,
} from './voiceNotes'

/** Said when a recording stops at the limit without Nib Plus. */
export const LIMIT_REACHED = 'Without Nib Plus a voice note stops at 15 minutes. With Plus it goes on as long as you like.'

/**
 * Where a voice note stops by itself: at `limit` seconds without Nib Plus, and nowhere with it, or until the App
 * Store has said which. Plus reads as off until it answers, and a recording found again as the page loads (below)
 * is found sooner: a subscriber's long one was stopped as if it were free (the check of the 29 November fixes).
 */
export const voiceLimit = (entitled: { known: boolean; features: boolean }, limit: number): number | null => (entitled.known && !entitled.features ? limit : null)

/**
 * A voice note from Commands (lib/voiceNotes): the reminder to let everyone
 * know, the first time; then recording, paused and resumed, and stopped,
 * by itself at `limit` seconds where there is one (without Nib Plus); then
 * turned into text on the device, and `ready` to be made into a note
 * (components/VoiceReady), the recording let go of once it is (`settle`). A
 * recording left when Nib closed is offered again as Nib opens (`left`). The
 * bars are App's (components/RecordingBar), from `recording` and `transcribing`.
 */
export function useVoiceNote(setNotice: (notice: string | Notice) => void, limit: number | null) {
  const [available, setAvailable] = useState(false)
  const [consenting, setConsenting] = useState(false)
  const [recording, setRecording] = useState<Recording | null>(null)
  const [transcribing, setTranscribing] = useState<Transcribing | null>(null)
  const [left, setLeft] = useState<Kept | null>(null)
  const [ready, setReady] = useState<Transcript | null>(null)

  useEffect(() => {
    if (!nativeApp) return
    let live = true
    recorder
      .status()
      .then(({ available, recording }) => {
        if (!live) return
        setAvailable(available)
        // One still going that this page didn't start: the page was loaded again under it (iOS ended it during a long
        // recording, or the error screen's Reload), and the app's recorder went on. Shown again, so it can be stopped,
        // and stops at the limit: unseen, it recorded until Nib was closed (the audit of 2026-11-29).
        if (recording) setRecording((was) => was ?? recording)
      })
      .catch(() => {})
    // One left when Nib last closed: offered, the oldest first.
    recorder
      .left()
      .then(({ recordings }) => live && setLeft(recordings[0] ?? null))
      .catch(() => {})
    // Caught as they're made: where there's no recorder (tests, a browser) a listener rejects at once.
    const listening = [
      recorder.addListener('recording', (heard) => live && setRecording((was) => (was ? heard : was))).catch(() => null),
      recorder.addListener('transcribing', ({ done, of, preparing }) => live && setTranscribing((was) => (was ? { done, of, preparing } : was))).catch(() => null),
    ]
    return () => {
      live = false
      for (const one of listening) void one.then((handle) => handle?.remove())
    }
  }, [])

  async function start() {
    try {
      await recorder.start()
      setRecording({ elapsed: 0, level: 0, paused: false })
    } catch (error) {
      setNotice((error as { code?: unknown }).code === 'denied' ? MICROPHONE_DENIED : 'Nib couldn’t start recording just then.')
    }
  }

  function begin() {
    if (consentSeen()) void start()
    else setConsenting(true)
  }

  /**
   * Recording `id` made into text, ready to be a note. Kept, and why said, when it can't be, with the recording
   * deleted if the writer asks: one that never could be was offered again at every launch, and nothing in Nib could
   * delete it (the audit of 2026-11-29).
   */
  async function finish(id: string) {
    setTranscribing({ done: 0, of: 0, preparing: false })
    try {
      setReady(await recorder.finish({ id }))
    } catch (error) {
      const code = (error as { code?: unknown }).code
      setNotice({ text: (typeof code === 'string' && TRANSCRIBE_PROBLEMS[code]) || TRANSCRIBE_FAILED, action: { label: 'Delete it', run: () => void recorder.discard({ id }).catch(() => {}) } })
    } finally {
      setTranscribing(null)
    }
  }

  async function stop() {
    try {
      const { id } = await recorder.stop()
      setRecording(null)
      await finish(id)
    } catch {
      setRecording(null)
      setNotice('Nib couldn’t finish the recording.')
    }
  }

  // At the limit, without Nib Plus: stopped, once, and made into text as any is.
  const atLimit = useEffectEvent(() => {
    setNotice(LIMIT_REACHED)
    void stop()
  })
  const reached = limit !== null && recording !== null && recording.elapsed >= limit
  useEffect(() => {
    if (reached) atLimit()
  }, [reached])

  return {
    /** Voice notes can be made on this device. */
    available,
    consenting,
    ready,
    /** Made into a note: the recording let go of, its audio with it. */
    settle: async () => {
      if (!ready) return
      setReady(null)
      await recorder.discard({ id: ready.id }).catch(() => {})
    },
    /** Not made into a note now: kept, and offered again the next time Nib opens. */
    putOff: () => setReady(null),
    recording,
    transcribing,
    /** A recording not yet made into a note, from before Nib last closed. */
    left,
    /** Gone on from the reminder: it isn't said again on this device. */
    agree: async () => {
      keepConsentSeen()
      setConsenting(false)
      await start()
    },
    decline: () => setConsenting(false),
    pause: async () => {
      await recorder.pause().catch(() => {})
      setRecording((was) => was && { ...was, paused: true })
    },
    resume: async () => {
      // Shown as going on only once it is: refused (Nib not in front), it's paused still, and the bar says so.
      try {
        await recorder.resume()
        setRecording((was) => was && { elapsed: was.elapsed, level: was.level, paused: false })
      } catch {
        setNotice('Nib couldn’t go on recording just then.')
      }
    },
    stop,
    finishLeft: async () => {
      if (!left) return
      const { id } = left
      setLeft(null)
      await finish(id)
    },
    /** Not now: offered again the next time Nib opens. */
    later: () => setLeft(null),
    /** New voice note, where this device can make one, and none is being made, turned into text, or waiting to be a note. */
    commands: available && !recording && !transcribing && !ready ? ([{ id: 'voice-note', label: 'New voice note', run: begin }] satisfies Command[]) : [],
  }
}
