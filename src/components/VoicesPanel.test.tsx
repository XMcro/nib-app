// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { NibVoice } from '../lib/voices'

/** Settings → Writing → Read aloud: the voice Nib reads in, chosen on this device (lib/voices). */

const installed: NibVoice[] = [
  { id: 'samantha', name: 'Samantha', language: 'en-US', quality: 'default', personal: false, system: true },
  { id: 'zoe', name: 'Zoe', language: 'en-US', quality: 'premium', personal: false },
  { id: 'daniel', name: 'Daniel', language: 'en-GB', quality: 'enhanced', personal: false },
  { id: 'amelie', name: 'Amélie', language: 'fr-CA', quality: 'enhanced', personal: false },
]
type Status = 'notDetermined' | 'denied' | 'unsupported' | 'authorized'
const { sampleVoice, openVoiceSettings, listed, personal, askPersonalVoice } = vi.hoisted(() => {
  const personal = { status: 'unsupported' as Status, after: 'authorized' as Status, made: [] as NibVoice[] }
  const listed = { voices: null as NibVoice[] | null }
  return {
    sampleVoice: vi.fn(),
    openVoiceSettings: vi.fn(),
    listed,
    personal,
    // As the system does: the prompt answered, and a Personal Voice listed once Nib may use it.
    askPersonalVoice: vi.fn(async () => {
      personal.status = personal.after
      if (personal.status === 'authorized') listed.voices = [...(listed.voices ?? []), ...personal.made]
      return personal.status
    }),
  }
})
vi.mock('../lib/readAloud', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/readAloud')>()),
  installedVoices: async () => listed.voices ?? installed,
  sampleVoice,
  openVoiceSettings,
  personalVoiceStatus: async () => personal.status,
  askPersonalVoice,
}))

const { VoicesPanel } = await import('./VoicesPanel')
const { chosenVoice } = await import('../lib/voices')

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
  vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US')
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  sampleVoice.mockClear()
  askPersonalVoice.mockClear()
  listed.voices = null
  Object.assign(personal, { status: 'unsupported', after: 'authorized', made: [] })
})

describe('choosing the voice Nib reads in', () => {
  it('starts on Automatic, saying which voice that is now, with this device’s languages’ voices best first', async () => {
    render(<VoicesPanel />)
    const automatic = await screen.findByRole('radio', { name: /^Automatic/ })
    expect(automatic.getAttribute('aria-checked')).toBe('true')
    expect(automatic.textContent).toContain('Zoe, Premium')
    const english = screen.getByRole('radiogroup', { name: 'English' })
    expect(within(english).getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      expect.stringMatching(/^Zoe.*Premium/),
      expect.stringMatching(/^Daniel.*Enhanced/),
      expect.stringMatching(/^Samantha/),
    ])
    // Others' languages wait, folded, below.
    expect(screen.getByText('Other languages')).toBeTruthy()
    expect(screen.getByRole('radio', { name: /^Amélie/, hidden: true })).toBeTruthy()
  })

  it('keeps the voice chosen on this device, and Automatic gives the choice back', async () => {
    render(<VoicesPanel />)
    await userEvent.click(await screen.findByRole('radio', { name: /^Daniel/ }))
    expect(screen.getByRole('radio', { name: /^Daniel/ }).getAttribute('aria-checked')).toBe('true')
    expect(chosenVoice()).toBe('daniel')
    await userEvent.click(screen.getByRole('radio', { name: /^Automatic/ }))
    expect(chosenVoice()).toBeNull()
  })

  it('plays a sample in a voice without choosing it', async () => {
    render(<VoicesPanel />)
    await userEvent.click(await screen.findByRole('button', { name: 'Play a sample of Zoe' }))
    expect(sampleVoice).toHaveBeenCalledWith(installed[1])
    expect(chosenVoice()).toBeNull()
  })
})

describe('when a language this device reads in has only the standard voices', () => {
  const standard: NibVoice[] = [
    { id: 'samantha', name: 'Samantha', language: 'en-US', quality: 'default', personal: false, system: true },
    { id: 'fred', name: 'Fred', language: 'en-US', quality: 'default', personal: false },
    { id: 'amelie', name: 'Amélie', language: 'fr-CA', quality: 'enhanced', personal: false },
  ]

  it('says so, and where on an iPhone to download a better one', async () => {
    listed.voices = standard
    render(<VoicesPanel />)
    const note = await screen.findByText(/Only the standard voices are installed for English/)
    expect(note.textContent).toContain('Settings → Accessibility → Spoken Content → Voices')
    expect(note.textContent).toContain('iPhone')
    expect(screen.queryByRole('button', { name: /Read & Speak/ })).toBeNull()
  })

  it('says nothing of it where a better voice is installed', async () => {
    render(<VoicesPanel />)
    await screen.findByRole('radio', { name: /^Automatic/ })
    expect(screen.queryByText(/Only the standard voices/)).toBeNull()
  })
})

describe('a Personal Voice', () => {
  const mine: NibVoice = { id: 'mine', name: 'My Voice', language: 'en-US', quality: 'premium', personal: true }

  it('is explained, and asked for only when the writer chooses it, then listed to choose', async () => {
    Object.assign(personal, { status: 'notDetermined', made: [mine] })
    listed.voices = [...installed]
    render(<VoicesPanel />)
    expect(await screen.findByRole('heading', { name: 'Personal Voice' })).toBeTruthy()
    expect(screen.getByText(/A voice that sounds like you/).textContent).toContain('Settings → Accessibility → Personal Voice')
    expect(askPersonalVoice).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Use my Personal Voice' }))
    expect(askPersonalVoice).toHaveBeenCalledOnce()
    await userEvent.click(await screen.findByRole('radio', { name: /^My Voice/ }))
    expect(chosenVoice()).toBe('mine')
    expect(screen.getByRole('radio', { name: /^My Voice/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: /^Automatic/ }).getAttribute('aria-checked')).toBe('false')
    // Not among the voices of the language: only in its own place.
    expect(within(screen.getByRole('radiogroup', { name: 'English' })).queryByRole('radio', { name: /^My Voice/ })).toBeNull()
  })

  it('says where to make one when Nib may use it but there’s none', async () => {
    Object.assign(personal, { status: 'notDetermined', made: [] })
    render(<VoicesPanel />)
    await userEvent.click(await screen.findByRole('button', { name: 'Use my Personal Voice' }))
    expect((await screen.findByText(/No Personal Voice is on this iPhone yet/)).textContent).toContain('Settings → Accessibility → Personal Voice')
  })

  // Refused, or (Apple's header says, and a Mac with none made answers so unasked) not to be had on this device.
  it('says where to allow it when it was refused or can’t be had, asking nothing', async () => {
    Object.assign(personal, { status: 'denied' })
    render(<VoicesPanel />)
    const note = await screen.findByText(/Nib can’t read in a Personal Voice on this iPhone yet/)
    expect(note.textContent).toContain('If you’ve made one, you can let Nib use it in Settings → Accessibility → Personal Voice')
    expect(screen.queryByRole('button', { name: 'Use my Personal Voice' })).toBeNull()
  })

  it('isn’t offered where the device has none to give', async () => {
    render(<VoicesPanel />)
    await screen.findByRole('radio', { name: /^Automatic/ })
    expect(screen.queryByRole('heading', { name: 'Personal Voice' })).toBeNull()
  })
})
