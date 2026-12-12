// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { Transcript } from './voiceNotes'

/** A voice note being recorded and turned into text (lib/voiceNotes): the app's recorder (NibRecorderPlugin), as the page drives it. */

const transcript: Transcript = { id: 'rec-1', startedAt: Date.UTC(2026, 10, 27, 16, 53), seconds: 754, segments: [{ text: 'We agreed to move the launch.', at: 1.2, to: 3.4 }] }
const { recorder, tell } = vi.hoisted(() => {
  const listeners = new Map<string, ((said: never) => void)[]>()
  const recorder = {
    status: vi.fn(async (): Promise<{ available: boolean; recording?: { elapsed: number; level: number; paused: boolean } }> => ({ available: true })),
    start: vi.fn(async () => ({ id: 'rec-1' })),
    pause: vi.fn(async () => {}),
    resume: vi.fn(async () => {}),
    stop: vi.fn(async () => ({ id: 'rec-1', seconds: 754 })),
    finish: vi.fn(async (_: { id: string }): Promise<Transcript> => {
      throw new Error('set in the test')
    }),
    left: vi.fn(async () => ({ recordings: [] as { id: string; startedAt: number; seconds: number }[] })),
    discard: vi.fn(async () => {}),
    addListener: vi.fn(async (event: string, listener: (said: never) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener])
      return { remove: async () => void listeners.set(event, (listeners.get(event) ?? []).filter((one) => one !== listener)) }
    }),
  }
  const tell = (event: string, said: unknown) => (listeners.get(event) ?? []).forEach((listener) => listener(said as never))
  return { recorder, tell }
})
vi.mock('./platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./platform')>()), nativeApp: true }))
vi.mock('@capacitor/core', async (importOriginal) => ({ ...(await importOriginal<typeof import('@capacitor/core')>()), registerPlugin: () => recorder }))

const { useVoiceNote, voiceLimit } = await import('./useVoiceNote')
const { formatElapsed, CONSENT } = await import('./voiceNotes')

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  recorder.finish.mockImplementation(async () => transcript)
  recorder.left.mockImplementation(async () => ({ recordings: [] }))
})

const hook = (limit: number | null = null) => {
  const setNotice = vi.fn()
  const view = renderHook(() => useVoiceNote(setNotice, limit))
  return { ...view, setNotice }
}

/** Commands offering New voice note, and it started (the reminder seen already). */
async function recording(limit: number | null = null) {
  localStorage.setItem('nib-voice-consent', '1')
  const view = hook(limit)
  await waitFor(() => expect(view.result.current.commands).toHaveLength(1))
  await act(async () => view.result.current.commands[0].run())
  return view
}

describe('a voice note', () => {
  it('is offered in Commands only where this device can make one', async () => {
    const { result } = hook()
    await waitFor(() => expect(result.current.commands.map((row) => row.label)).toEqual(['New voice note']))
    recorder.status.mockResolvedValueOnce({ available: false })
    const elsewhere = hook()
    await act(async () => {})
    expect(elsewhere.result.current.commands).toEqual([])
  })

  it('first says to let everyone know, once, and records only when the writer goes on', async () => {
    const { result } = hook()
    await waitFor(() => expect(result.current.commands).toHaveLength(1))
    act(() => result.current.commands[0].run())
    expect(result.current.consenting).toBe(true)
    expect(recorder.start).not.toHaveBeenCalled()
    expect(CONSENT).toBe('Let everyone know you’re recording. Some places require everyone’s permission.')
    await act(async () => result.current.agree())
    expect(recorder.start).toHaveBeenCalledOnce()
    expect(result.current.recording).toEqual({ elapsed: 0, level: 0, paused: false })

    // Not again.
    await act(async () => void (await result.current.stop()))
    act(() => result.current.putOff())
    act(() => result.current.commands[0].run())
    await waitFor(() => expect(recorder.start).toHaveBeenCalledTimes(2))
    expect(result.current.consenting).toBe(false)
  })

  it('shows the time and the level as the recorder tells them, paused or not, and why it paused for something else', async () => {
    const { result } = await recording()
    act(() => tell('recording', { elapsed: 65.4, level: 0.3, paused: false }))
    expect(result.current.recording).toEqual({ elapsed: 65.4, level: 0.3, paused: false })
    await act(async () => result.current.pause())
    expect(recorder.pause).toHaveBeenCalled()
    act(() => tell('recording', { elapsed: 66, level: 0, paused: true, interrupted: true }))
    expect(result.current.recording).toMatchObject({ paused: true, interrupted: true })
    await act(async () => result.current.resume())
    expect(recorder.resume).toHaveBeenCalled()
    expect(result.current.recording).toEqual({ elapsed: 66, level: 0, paused: false })
    // Paused with no room left, and gone on.
    act(() => tell('recording', { elapsed: 70, level: 0, paused: true, full: true }))
    await act(async () => result.current.resume())
    expect(result.current.recording).toEqual({ elapsed: 70, level: 0, paused: false })
    // While one is being made, there's no other to start.
    expect(result.current.commands).toEqual([])
  })

  // The check of the picks: the recorder now refuses to go on unless Nib is in front, and the bar said it was
  // recording all the same.
  it('stays paused, and says so, when the recorder won’t go on', async () => {
    const { result, setNotice } = await recording()
    await act(async () => result.current.pause())
    recorder.resume.mockRejectedValueOnce(Object.assign(new Error('Nib isn’t in front.'), { code: 'away' }))
    await act(async () => result.current.resume())
    expect(setNotice).toHaveBeenCalledWith('Nib couldn’t go on recording just then.')
    expect(result.current.recording).toMatchObject({ paused: true })
  })

  it('says where to allow the microphone when it isn’t allowed, and records nothing', async () => {
    localStorage.setItem('nib-voice-consent', '1')
    recorder.start.mockRejectedValueOnce(Object.assign(new Error('No microphone.'), { code: 'denied' }))
    const { result, setNotice } = hook()
    await waitFor(() => expect(result.current.commands).toHaveLength(1))
    await act(async () => result.current.commands[0].run())
    expect(setNotice).toHaveBeenCalledWith('Nib isn’t allowed to use the microphone. You can allow it in Settings → Privacy & Security → Microphone.')
    expect(result.current.recording).toBeNull()
  })
})

describe('a voice note turned into text', () => {
  it('is turned into text once it’s stopped, showing how far it has got, and is then ready to be a note', async () => {
    let answer: (transcript: Transcript) => void = () => {}
    recorder.finish.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    const { result } = await recording()
    await act(async () => void result.current.stop())
    expect(recorder.finish).toHaveBeenCalledWith({ id: 'rec-1' })
    expect(result.current.recording).toBeNull()
    expect(result.current.transcribing).toEqual({ done: 0, of: 0, preparing: false })
    act(() => tell('transcribing', { id: 'rec-1', done: 0, of: 3, preparing: true }))
    expect(result.current.transcribing).toEqual({ done: 0, of: 3, preparing: true })
    act(() => tell('transcribing', { id: 'rec-1', done: 2, of: 3, preparing: false }))
    expect(result.current.transcribing).toEqual({ done: 2, of: 3, preparing: false })
    // Nothing new to start meanwhile.
    expect(result.current.commands).toEqual([])

    await act(async () => answer(transcript))
    expect(result.current.ready).toEqual(transcript)
    expect(result.current.transcribing).toBeNull()
    expect(result.current.commands).toEqual([])

    // Made into a note: the recording let go of, whatever became of its audio.
    await act(async () => result.current.settle())
    expect(recorder.discard).toHaveBeenCalledWith({ id: 'rec-1' })
    expect(result.current.ready).toBeNull()
  })

  it('kept when its note is put off, to be offered again', async () => {
    const { result } = await recording()
    await act(async () => void result.current.stop())
    act(() => result.current.putOff())
    expect(result.current.ready).toBeNull()
    expect(recorder.discard).not.toHaveBeenCalled()
  })

  it('keeps the recording when it can’t be turned into text, saying why, to be tried again', async () => {
    recorder.finish.mockRejectedValueOnce(Object.assign(new Error('Offline.'), { code: 'model' }))
    const { result, setNotice } = await recording()
    await act(async () => void result.current.stop())
    expect(setNotice).toHaveBeenCalledWith(expect.objectContaining({ text: 'Nib couldn’t get the speech model from Apple. Your recording is kept: connect to the internet and Nib will try again.' }))
    expect(result.current.ready).toBeNull()
    expect(recorder.discard).not.toHaveBeenCalled()
    expect(result.current.transcribing).toBeNull()
  })

  // The audit of 2026-11-29: one that couldn't be made into text was offered again at every launch, and nothing in Nib
  // could delete it.
  it('can be deleted, from what says it couldn’t be turned into text, and only when asked', async () => {
    recorder.left.mockResolvedValueOnce({ recordings: [{ id: 'rec-0', startedAt: transcript.startedAt, seconds: 1834 }] })
    recorder.finish.mockRejectedValueOnce(Object.assign(new Error('No recognizer.'), { code: 'unsupported' }))
    const { result, setNotice } = hook()
    await waitFor(() => expect(result.current.left).not.toBeNull())
    await act(async () => void result.current.finishLeft())
    expect(setNotice).toHaveBeenCalledWith({ text: 'This device can’t turn speech in its language into text. Your recording is kept.', action: { label: 'Delete it', run: expect.any(Function) } })
    expect(recorder.discard).not.toHaveBeenCalled()
    const [[{ action }]] = setNotice.mock.calls as [[{ action: { run: () => void } }]]
    act(() => action.run())
    expect(recorder.discard).toHaveBeenCalledWith({ id: 'rec-0' })
  })

  it('offers to finish a recording left when Nib closed, once Nib is open again, and does it when asked', async () => {
    recorder.left.mockResolvedValueOnce({ recordings: [{ id: 'rec-0', startedAt: transcript.startedAt, seconds: 1834 }] })
    const { result } = hook()
    await waitFor(() => expect(result.current.left).toEqual({ id: 'rec-0', startedAt: transcript.startedAt, seconds: 1834 }))
    await act(async () => void result.current.finishLeft())
    expect(recorder.finish).toHaveBeenCalledWith({ id: 'rec-0' })
    expect(result.current.ready).toEqual(transcript)
    expect(result.current.left).toBeNull()
  })

  it('asks again another time when it’s put off', async () => {
    recorder.left.mockResolvedValueOnce({ recordings: [{ id: 'rec-0', startedAt: transcript.startedAt, seconds: 1834 }] })
    const { result } = hook()
    await waitFor(() => expect(result.current.left).not.toBeNull())
    act(() => result.current.later())
    expect(result.current.left).toBeNull()
    expect(recorder.finish).not.toHaveBeenCalled()
    expect(recorder.discard).not.toHaveBeenCalled()
  })
})

describe('a recording still going when the page comes back', () => {
  // The audit of 2026-11-29: iOS ends the web page under a long recording, or the error screen reloads it, and the
  // app's recorder goes on. The page that comes back knew nothing of it: no bar, no Stop, and no limit.
  it('is shown again, with its time, and can be stopped and made a note', async () => {
    recorder.status.mockImplementationOnce(async () => ({ available: true, recording: { elapsed: 412.6, level: 0.1, paused: false } }))
    const { result } = hook()
    await waitFor(() => expect(result.current.recording).toEqual({ elapsed: 412.6, level: 0.1, paused: false }))
    // No other can be started while it's going, and what the recorder says of it is taken up again.
    expect(result.current.commands).toEqual([])
    act(() => tell('recording', { elapsed: 413, level: 0.4, paused: false }))
    expect(result.current.recording).toEqual({ elapsed: 413, level: 0.4, paused: false })
    await act(async () => result.current.stop())
    expect(recorder.stop).toHaveBeenCalledOnce()
    await waitFor(() => expect(result.current.ready).toEqual(transcript))
  })

  it('still stops at fifteen minutes without Nib Plus, at once if it’s past them', async () => {
    recorder.status.mockImplementationOnce(async () => ({ available: true, recording: { elapsed: 2_000, level: 0.1, paused: false } }))
    const { setNotice } = hook(900)
    await waitFor(() => expect(recorder.stop).toHaveBeenCalledOnce())
    expect(setNotice).toHaveBeenCalledWith('Without Nib Plus a voice note stops at 15 minutes. With Plus it goes on as long as you like.')
  })

  // The check of the 29 November fixes: Plus reads as off until the App Store answers, and the recorder answers first.
  it('isn’t stopped at the free limit before the App Store has said whether there’s Plus', async () => {
    expect(voiceLimit({ known: false, features: false }, 900)).toBeNull()
    expect(voiceLimit({ known: true, features: true }, 900)).toBeNull()
    expect(voiceLimit({ known: true, features: false }, 900)).toBe(900)
    recorder.status.mockImplementationOnce(async () => ({ available: true, recording: { elapsed: 2_400, level: 0.1, paused: false } }))
    const setNotice = vi.fn()
    const { result, rerender } = renderHook(({ entitled }) => useVoiceNote(setNotice, voiceLimit(entitled, 900)), { initialProps: { entitled: { known: false, features: false } } })
    await waitFor(() => expect(result.current.recording).not.toBeNull())
    expect(recorder.stop).not.toHaveBeenCalled()
    // With Plus, it goes on; without, it stops once that's known.
    rerender({ entitled: { known: true, features: true } })
    expect(recorder.stop).not.toHaveBeenCalled()
    rerender({ entitled: { known: true, features: false } })
    await waitFor(() => expect(recorder.stop).toHaveBeenCalledOnce())
  })

  it('isn’t made up where none is going', async () => {
    const { result } = hook()
    await waitFor(() => expect(result.current.commands).toHaveLength(1))
    expect(result.current.recording).toBeNull()
  })
})

describe('a voice note without Nib Plus', () => {
  it('stops at fifteen minutes by itself, saying why, and is made into text as any stopped one is', async () => {
    const { result, setNotice } = await recording(900)
    act(() => tell('recording', { elapsed: 899.5, level: 0.2, paused: false }))
    expect(recorder.stop).not.toHaveBeenCalled()
    await act(async () => tell('recording', { elapsed: 900.1, level: 0.2, paused: false }))
    await waitFor(() => expect(recorder.stop).toHaveBeenCalledOnce())
    expect(setNotice).toHaveBeenCalledWith('Without Nib Plus a voice note stops at 15 minutes. With Plus it goes on as long as you like.')
    await waitFor(() => expect(result.current.ready).toEqual(transcript))
  })

  it('goes on past it with Plus', async () => {
    await recording(null)
    await act(async () => tell('recording', { elapsed: 3600, level: 0.2, paused: false }))
    expect(recorder.stop).not.toHaveBeenCalled()
  })
})

describe('the time a recording has run', () => {
  it('reads as a clock: minutes and seconds, and hours once there are any', () => {
    expect(formatElapsed(7.9)).toBe('0:07')
    expect(formatElapsed(754)).toBe('12:34')
    expect(formatElapsed(3723)).toBe('1:02:03')
  })
})
