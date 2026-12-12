// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { momentOf } from '../lib/time'
import { RecordingBar, VoiceLeft } from './RecordingBar'

afterEach(cleanup)

describe('the bar while a voice note is recorded', () => {
  it('says it’s recording, for how long, with Pause and Stop', async () => {
    const onPause = vi.fn()
    const onStop = vi.fn()
    render(<RecordingBar recording={{ elapsed: 754, level: 0.4, paused: false }} onPause={onPause} onResume={vi.fn()} onStop={onStop} />)
    const bar = screen.getByRole('toolbar', { name: 'Recording a voice note' })
    expect(bar.textContent).toContain('Recording')
    expect(bar.textContent).toContain('12:34')
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(onPause).toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(onStop).toHaveBeenCalled()
  })

  it('without Nib Plus, shows the time against the fifteen minutes it may run', () => {
    render(<RecordingBar recording={{ elapsed: 754, level: 0.4, paused: false }} limit={900} onPause={vi.fn()} onResume={vi.fn()} onStop={vi.fn()} />)
    expect(screen.getByRole('toolbar', { name: 'Recording a voice note' }).textContent).toContain('12:34 of 15:00')
  })

  it('says it’s paused, and why when something else paused it, with Resume', async () => {
    const onResume = vi.fn()
    render(<RecordingBar recording={{ elapsed: 66, level: 0, paused: true, interrupted: true }} onPause={vi.fn()} onResume={onResume} onStop={vi.fn()} />)
    const bar = screen.getByRole('toolbar', { name: 'Recording a voice note' })
    expect(bar.textContent).toContain('Paused')
    expect(screen.getByRole('status').textContent).toBe('Paused: another app is using the microphone.')
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(onResume).toHaveBeenCalled()
  })

  it('says it paused when there was no more room, and that what’s recorded is kept', () => {
    render(<RecordingBar recording={{ elapsed: 2710, level: 0, paused: true, full: true }} onPause={vi.fn()} onResume={vi.fn()} onStop={vi.fn()} />)
    expect(screen.getByRole('status').textContent).toBe('Paused: there’s no room on this device for more. What’s recorded so far is kept.')
  })
})

describe('a voice note left to finish', () => {
  it('says when it was recorded and how long, that it isn’t a note yet, and that nothing is lost', async () => {
    const startedAt = Date.now() - 60_000
    const onFinish = vi.fn()
    render(<VoiceLeft left={{ id: 'rec-0', startedAt, seconds: 3468 }} onFinish={onFinish} onLater={vi.fn()} />)
    const sheet = screen.getByRole('dialog')
    expect(sheet.textContent).toContain(`${momentOf(startedAt)} · 57:48`)
    expect(sheet.textContent).toContain('It isn’t a note yet. Nothing of it is lost.')
    await userEvent.click(screen.getByRole('button', { name: 'Make it a note' }))
    expect(onFinish).toHaveBeenCalled()
  })
})
