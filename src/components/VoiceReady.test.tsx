// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { VoiceReady } from './VoiceReady'

/** Once a voice note is text: lock it or not, and what becomes of the recording, asked each time. */

afterEach(cleanup)

const shown = (props: Partial<Parameters<typeof VoiceReady>[0]> = {}) => {
  const handlers = { onMake: vi.fn(), onSaveCopy: vi.fn(), onLater: vi.fn(), onPlus: vi.fn() }
  render(<VoiceReady seconds={754} words={1820} plus {...handlers} {...props} />)
  return handlers
}
const radio = (name: RegExp) => screen.getByRole('radio', { name })

describe('a voice note ready to be a note', () => {
  it('says how long and how many words, and with Plus, makes the note with the recording attached unless told otherwise', async () => {
    const { onMake } = shown()
    expect(screen.getByRole('dialog').textContent).toContain('12:34 recorded, 1,820 words.')
    expect(radio(/^Attach it to the note/).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(radio(/^Delete it/))
    await userEvent.click(screen.getByRole('button', { name: 'Make the note' }))
    expect(onMake).toHaveBeenCalledWith({ lock: false, keep: 'delete' })
  })

  it('saves a copy as often as asked, without making the note', async () => {
    const { onSaveCopy, onMake } = shown()
    await userEvent.click(screen.getByRole('button', { name: 'Save a copy…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save a copy…' }))
    expect(onSaveCopy).toHaveBeenCalledTimes(2)
    expect(onMake).not.toHaveBeenCalled()
  })

  it('locked, can’t keep the recording, and says why', async () => {
    const { onMake } = shown()
    await userEvent.click(screen.getByRole('switch', { name: /^Lock the note/ }))
    expect(radio(/^Attach it to the note/).getAttribute('aria-disabled')).toBe('true')
    expect(radio(/^Delete it/).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('dialog').textContent).toContain('A locked note can’t hold the recording.')
    await userEvent.click(screen.getByRole('button', { name: 'Make the note' }))
    expect(onMake).toHaveBeenCalledWith({ lock: true, keep: 'delete' })
  })

  it('without Plus, deletes it unless Plus is taken, and offers Plus for attaching and locking', async () => {
    const { onPlus, onMake } = shown({ plus: false })
    expect(radio(/^Delete it/).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(radio(/^Attach it to the note/))
    expect(onPlus).toHaveBeenCalledWith('attach')
    await userEvent.click(screen.getByRole('switch', { name: /^Lock the note/ }))
    expect(onPlus).toHaveBeenCalledWith('lock')
    await userEvent.click(screen.getByRole('button', { name: 'Make the note' }))
    expect(onMake).toHaveBeenCalledWith({ lock: false, keep: 'delete' })
  })

  it('too long to attach, says so', () => {
    shown({ seconds: 3 * 3600 })
    expect(radio(/^Attach it to the note/).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('dialog').textContent).toContain('Too long to attach: save a copy instead.')
  })

  it('can wait: the recording is kept, and offered again', async () => {
    const { onLater, onMake } = shown()
    await userEvent.click(screen.getByRole('button', { name: 'Later' }))
    expect(onLater).toHaveBeenCalled()
    expect(onMake).not.toHaveBeenCalled()
  })
})
