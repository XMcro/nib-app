import { describe, expect, it } from 'vitest'
import { transcriptBody, voiceNoteBody } from './voiceNotes'

const said = (text: string, at: number, to: number) => ({ text, at, to })

describe('a transcript in a note', () => {
  it('runs on in a paragraph while the talk does, and starts another where it paused', () => {
    const body = transcriptBody([said('We agreed to move the launch.', 0.4, 3.1), said('It will be in March.', 3.4, 5.0), said('Next, the budget.', 7.2, 9.0)])
    expect(body).toEqual({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'We agreed to move the launch. It will be in March.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Next, the budget.' }] },
      ],
    })
  })

  it('leaves out what was heard as nothing, and is one empty paragraph when nothing was said', () => {
    expect(transcriptBody([said('  ', 0, 1), said('Hello.', 1, 2)]).content).toEqual([{ type: 'paragraph', content: [{ type: 'text', text: 'Hello.' }] }])
    expect(transcriptBody([])).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
  })
})

describe('a voice note’s note', () => {
  const transcript = {
    id: 'rec-1',
    startedAt: Date.UTC(2026, 10, 27, 16, 53),
    seconds: 754,
    segments: [said('We agreed to move the launch.', 0.4, 3.1), said('Next, the budget.', 299.0, 302.0), said('After a pause, the shipping.', 305.0, 309.0), said('Last thing.', 640.0, 642.0)],
  }

  it('is titled with the day, says when it was recorded and how long, and marks every five minutes where they fall', () => {
    const body = voiceNoteBody(transcript, { locale: 'en-US', timeZone: 'UTC' })
    const lines = (body.content ?? []).map((block) => (block.content ?? []).map((text) => text.text).join(''))
    expect(lines[0]).toBe('Voice note, Friday, November 27')
    expect(lines[1]).toMatch(/^Recorded at 4:53\sPM · 12:34$/)
    expect(lines.slice(2)).toEqual(['We agreed to move the launch.', 'Next, the budget.', '5:00', 'After a pause, the shipping.', '10:00', 'Last thing.'])
    // The marks stand out from what was said.
    expect(body.content![4].content![0].marks).toEqual([{ type: 'bold' }])
  })

  it('marks no five minutes in a short one', () => {
    const body = voiceNoteBody({ ...transcript, seconds: 40, segments: [said('Short.', 1, 2)] }, { locale: 'en-US', timeZone: 'UTC' })
    expect((body.content ?? []).length).toBe(3)
  })
})
