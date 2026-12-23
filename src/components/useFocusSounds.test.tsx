// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { choose, SOUNDS, SOUNDS_PLUS, type Mix } from '../lib/focusSounds'
import { forgetTastes, SOUNDS_TASTE_MS, SOUNDS_TASTED, tasted } from '../lib/tastes'
import { useFocusSounds } from './useFocusSounds'

/** Focus sounds' sheet, its Commands row and focus mode's button (components/useFocusSounds), with the player stood in for (lib/focusSounds has its own tests). */

const at = vi.hoisted(() => ({ mixes: [] as Mix[], fail: false, listening: 0 }))
vi.mock('../lib/focusSounds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/focusSounds')>()),
  setMix: async (mix: Mix) => {
    at.mixes.push(mix)
    if (at.fail) throw new Error('offline')
  },
  listenForFocusSounds: () => {
    at.listening += 1
    return () => (at.listening -= 1)
  },
}))

const said = { tasted: 0, plus: 0 }
function Harness({ features, focusMode = true, taste = false }: { features: boolean; focusMode?: boolean; taste?: boolean }) {
  const sounds = useFocusSounds({ features, focusMode, taste, onTasted: () => (said.tasted += 1), onPlus: () => (said.plus += 1) })
  // As App's plusRow: the row itself with Plus, and without it one that asks for Plus. A row of its own making is marked.
  const rows = sounds.commands((row, reason) => [features ? row : { ...row, label: `${row.label} (${reason})` }]).map((row) => (row.badge ? { ...row, label: `${row.label} [${row.badge}]` } : row))
  return (
    <>
      {sounds.button}
      {rows.map((row) => (
        <button key={row.id} onClick={row.run}>
          {row.label}
        </button>
      ))}
      {sounds.dialog}
    </>
  )
}

const playing = () => at.mixes.at(-1)

beforeEach(() => {
  at.mixes = []
  at.fail = false
  said.tasted = said.plus = 0
  forgetTastes()
  for (const sound of SOUNDS) choose(sound, { on: false, volume: 0.6 })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('focus sounds, for the writer (components/useFocusSounds)', () => {
  it('without Plus: its row asks for Plus, focus mode has no button, and nothing listens or plays', () => {
    render(<Harness features={false} />)
    expect(screen.getByRole('button', { name: `Focus sounds… (${SOUNDS_PLUS})` })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /focus sounds$/ })).toBeNull()
    expect(at.listening).toBe(0)
    expect(at.mixes).toEqual([{}])
  })

  it('opens from Commands, plays a sound as it’s turned on, at its volume as that’s moved, and pauses', async () => {
    render(<Harness features focusMode={false} />)
    expect(screen.queryByRole('button', { name: 'Play focus sounds' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Focus sounds…' }))
    expect(screen.getByRole('button', { name: 'Play' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('slider', { name: 'Rain volume' }).hasAttribute('disabled')).toBe(true)

    await userEvent.click(screen.getByRole('checkbox', { name: 'Rain' }))
    await waitFor(() => expect(playing()).toEqual({ rain: 0.6 }))
    fireEvent.change(screen.getByRole('slider', { name: 'Rain volume' }), { target: { value: '0.3' } })
    await userEvent.click(screen.getByRole('checkbox', { name: 'Typewriter keys' }))
    await waitFor(() => expect(playing()).toEqual({ rain: 0.3, typewriter: 0.6 }))

    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await waitFor(() => expect(playing()).toEqual({}))
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(playing()).toEqual({ rain: 0.3, typewriter: 0.6 }))
  })

  it('in focus mode, its button plays and pauses what’s chosen, or with nothing chosen opens the sheet', async () => {
    render(<Harness features />)
    await userEvent.click(screen.getByRole('button', { name: 'Play focus sounds' }))
    expect(screen.getByRole('dialog', { name: 'Focus sounds' })).toBeTruthy()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Fire' }))
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))

    await userEvent.click(screen.getByRole('button', { name: 'Pause focus sounds' }))
    await waitFor(() => expect(playing()).toEqual({}))
    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Play focus sounds' }))
    await waitFor(() => expect(playing()).toEqual({ fire: 0.6 }))
  })

  it('keeps the choice for next time, playing nothing until asked', async () => {
    const { unmount } = render(<Harness features />)
    await userEvent.click(screen.getByRole('button', { name: 'Play focus sounds' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Café' }))
    await waitFor(() => expect(playing()).toEqual({ cafe: 0.6 }))
    unmount()

    at.mixes = []
    render(<Harness features />)
    expect(at.mixes).toEqual([{}])
    await userEvent.click(screen.getByRole('button', { name: 'Play focus sounds' }))
    await waitFor(() => expect(playing()).toEqual({ cafe: 0.6 }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('stops when Plus ends, and says when one couldn’t be played', async () => {
    choose('rain', { on: true })
    const { rerender } = render(<Harness features />)
    await userEvent.click(screen.getByRole('button', { name: 'Play focus sounds' }))
    await waitFor(() => expect(playing()).toEqual({ rain: 0.6 }))
    rerender(<Harness features={false} />)
    await waitFor(() => expect(playing()).toEqual({}))
    expect(at.listening).toBe(0)

    at.fail = true
    rerender(<Harness features />)
    await userEvent.click(screen.getByRole('button', { name: 'Focus sounds…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t play one of the sounds')
  })

  describe('a taste of them without Plus (lib/tastes)', () => {
    const minute = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

    it('opens from its row, marked as Plus’s, says what it is, and plays what’s turned on, keys and all', () => {
      vi.useFakeTimers()
      render(<Harness features={false} taste />)
      fireEvent.click(screen.getByRole('button', { name: 'Focus sounds… [Plus]' }))
      expect(screen.getByRole('status').textContent).toBe('Focus sounds are part of Nib Plus. Here is a minute of them, to hear what they’re like.')
      expect(screen.queryByRole('button', { name: /focus sounds$/ })).toBeNull() // focus mode's button is Plus's
      fireEvent.click(screen.getByRole('checkbox', { name: 'Rain' }))
      expect(playing()).toEqual({ rain: 0.6 })
      expect(at.listening).toBe(1)
      expect(tasted('sounds')).toBe(false)
    })

    it('stops after a minute of playing, says so in the sheet and offers Plus there; nothing plays again', async () => {
      vi.useFakeTimers()
      render(<Harness features={false} taste />)
      fireEvent.click(screen.getByRole('button', { name: 'Focus sounds… [Plus]' }))
      fireEvent.click(screen.getByRole('checkbox', { name: 'Rain' }))
      await minute(SOUNDS_TASTE_MS - 1)
      expect(playing()).toEqual({ rain: 0.6 })
      await minute(1)
      expect(playing()).toEqual({})
      expect(at.listening).toBe(0)
      expect(tasted('sounds')).toBe(true)
      expect(screen.getByRole('status').textContent).toBe(SOUNDS_TASTED)
      expect(screen.queryByRole('button', { name: 'Play' })).toBeNull()
      expect(screen.getByRole('checkbox', { name: 'Rain' }).hasAttribute('disabled')).toBe(true)
      expect(said.tasted).toBe(0) // said in the sheet, which is open

      fireEvent.click(screen.getByRole('button', { name: 'Nib Plus' }))
      expect(said.plus).toBe(1)
      expect(screen.queryByRole('dialog')).toBeNull()
      // And its row asks for Plus, as before there was a taste.
      expect(screen.getByRole('button', { name: `Focus sounds… (${SOUNDS_PLUS})` })).toBeTruthy()
    })

    it('counts only the time they play: paused, the minute waits', async () => {
      vi.useFakeTimers()
      render(<Harness features={false} taste />)
      fireEvent.click(screen.getByRole('button', { name: 'Focus sounds… [Plus]' }))
      fireEvent.click(screen.getByRole('checkbox', { name: 'Fire' }))
      await minute(40_000)
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
      await minute(10 * 60_000)
      expect(tasted('sounds')).toBe(false)
      fireEvent.click(screen.getByRole('button', { name: 'Play' }))
      await minute(19_999)
      expect(playing()).toEqual({ fire: 0.6 })
      await minute(1)
      expect(playing()).toEqual({})
      expect(tasted('sounds')).toBe(true)
    })

    it('waits while Nib is off the screen, where they’re silent: the minute is of what was heard (the review of 16 December)', async () => {
      vi.useFakeTimers()
      const seen = vi.spyOn(document, 'visibilityState', 'get')
      const show = (state: DocumentVisibilityState) => {
        seen.mockReturnValue(state)
        fireEvent(document, new Event('visibilitychange'))
      }
      try {
        render(<Harness features={false} taste />)
        fireEvent.click(screen.getByRole('button', { name: 'Focus sounds… [Plus]' }))
        fireEvent.click(screen.getByRole('checkbox', { name: 'Fire' }))
        await minute(30_000)
        show('hidden')
        await minute(10 * 60_000)
        expect(tasted('sounds')).toBe(false)
        show('visible')
        await minute(29_999)
        expect(tasted('sounds')).toBe(false)
        await minute(1)
        expect(tasted('sounds')).toBe(true)
        expect(playing()).toEqual({})
      } finally {
        seen.mockRestore()
      }
    })

    it('is not what plays on when Plus ends: they stop, and the taste is still to be had', async () => {
      choose('rain', { on: true })
      const { rerender } = render(<Harness features taste />)
      await userEvent.click(screen.getByRole('button', { name: 'Play focus sounds' }))
      await waitFor(() => expect(playing()).toEqual({ rain: 0.6 }))
      rerender(<Harness features={false} taste />)
      await waitFor(() => expect(playing()).toEqual({}))
      expect(tasted('sounds')).toBe(false)
      expect(screen.getByRole('button', { name: 'Focus sounds… [Plus]' })).toBeTruthy()
    })

    it('with the sheet shut when the minute ends, says so once, outside it', async () => {
      vi.useFakeTimers()
      render(<Harness features={false} taste />)
      fireEvent.click(screen.getByRole('button', { name: 'Focus sounds… [Plus]' }))
      fireEvent.click(screen.getByRole('checkbox', { name: 'Café' }))
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      await minute(SOUNDS_TASTE_MS)
      expect(playing()).toEqual({})
      expect(said.tasted).toBe(1)
      await minute(SOUNDS_TASTE_MS)
      expect(said.tasted).toBe(1)
    })

    it('is had once until Nib is closed: a new window’s row asks for Plus; and where Plus isn’t sold there is none', () => {
      vi.useFakeTimers()
      const first = render(<Harness features={false} taste />)
      fireEvent.click(screen.getByRole('button', { name: 'Focus sounds… [Plus]' }))
      fireEvent.click(screen.getByRole('checkbox', { name: 'Rain' }))
      act(() => void vi.advanceTimersByTime(SOUNDS_TASTE_MS))
      first.unmount()
      render(<Harness features={false} taste />)
      expect(screen.getByRole('button', { name: `Focus sounds… (${SOUNDS_PLUS})` })).toBeTruthy()
      cleanup()

      forgetTastes()
      render(<Harness features={false} />)
      fireEvent.click(screen.getByRole('button', { name: `Focus sounds… (${SOUNDS_PLUS})` }))
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('with Plus there is no taste: no line, no minute', async () => {
      vi.useFakeTimers()
      render(<Harness features taste focusMode={false} />)
      fireEvent.click(screen.getByRole('button', { name: 'Focus sounds…' }))
      expect(screen.queryByRole('status')).toBeNull()
      fireEvent.click(screen.getByRole('checkbox', { name: 'Rain' }))
      await minute(5 * SOUNDS_TASTE_MS)
      expect(playing()).toEqual({ rain: 0.6 })
      expect(tasted('sounds')).toBe(false)
    })
  })
})
