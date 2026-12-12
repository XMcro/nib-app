// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { NibVoice } from '../lib/voices'

/** On the Mac the voices are downloaded in System Settings, which Nib can open where they are. */

const standard: NibVoice[] = [{ id: 'samantha', name: 'Samantha', language: 'en-US', quality: 'default', personal: false, system: true }]
const { openVoiceSettings } = vi.hoisted(() => ({ openVoiceSettings: vi.fn() }))
vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), macApp: true, deviceKind: () => 'mac' }))
vi.mock('../lib/readAloud', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/readAloud')>()),
  installedVoices: async () => standard,
  sampleVoice: vi.fn(),
  openVoiceSettings,
}))

const { VoicesPanel } = await import('./VoicesPanel')
afterEach(cleanup)

describe('on the Mac, with only the standard voices for English', () => {
  it('names Read & Speak in System Settings, and opens it', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
    render(<VoicesPanel />)
    const note = await screen.findByText(/Only the standard voices are installed for English/)
    expect(note.textContent).toContain('System Settings → Accessibility → Read & Speak')
    await userEvent.click(screen.getByRole('button', { name: 'Open Read & Speak' }))
    expect(openVoiceSettings).toHaveBeenCalled()
  })
})
