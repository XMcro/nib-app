import { describe, expect, it } from 'vitest'
import { pickVoice, type NibVoice } from './voices'

const voice = (id: string, language: string, quality: NibVoice['quality'], personal = false): NibVoice => ({ id, name: id, language, quality, personal })

const installed = [
  voice('samantha', 'en-US', 'default'),
  voice('ava', 'en-US', 'enhanced'),
  voice('zoe', 'en-US', 'premium'),
  voice('daniel', 'en-GB', 'enhanced'),
  voice('thomas', 'fr-FR', 'default'),
  voice('amelie', 'fr-CA', 'enhanced'),
  voice('mine', 'en-US', 'premium', true),
]

describe('the voice Read aloud reads in', () => {
  it('is the best installed for the language of the text: Premium, then Enhanced, then the standard one', () => {
    expect(pickVoice(installed, 'en')).toBe('zoe')
    expect(pickVoice(installed, 'fr')).toBe('amelie')
    expect(pickVoice(installed.filter((one) => one.id !== 'zoe'), 'en-US')).toBe('ava')
    expect(pickVoice([voice('samantha', 'en-US', 'default')], 'en')).toBe('samantha')
  })

  it('among voices as good, is the system’s own for the language, the one Spoken Content reads in', () => {
    const standard = [voice('fred', 'en-US', 'default'), { ...voice('daniel', 'en-GB', 'default'), system: true }, voice('samantha', 'en-US', 'default')]
    expect(pickVoice(standard, 'en', { device: 'en-US' })).toBe('daniel')
    // A better one installed is better still.
    expect(pickVoice([...standard, voice('ava', 'en-US', 'enhanced')], 'en')).toBe('ava')
  })

  it('among voices as good, is the one in the device’s own accent', () => {
    const both = [voice('ava', 'en-US', 'enhanced'), voice('daniel', 'en-GB', 'enhanced')]
    expect(pickVoice(both, 'en', { device: 'en-GB' })).toBe('daniel')
    expect(pickVoice(both, 'en', { device: 'en-US' })).toBe('ava')
  })

  it('is the voice chosen, while the text is in its language; otherwise the best for the text’s', () => {
    expect(pickVoice(installed, 'en', { chosen: 'daniel' })).toBe('daniel')
    expect(pickVoice(installed, 'fr', { chosen: 'daniel' })).toBe('amelie')
    // A choice no longer installed is passed over.
    expect(pickVoice(installed, 'en', { chosen: 'gone' })).toBe('zoe')
  })

  it('is a Personal Voice only when that is the one chosen', () => {
    expect(pickVoice([voice('mine', 'en-US', 'premium', true), voice('samantha', 'en-US', 'default')], 'en')).toBe('samantha')
    expect(pickVoice(installed, 'en', { chosen: 'mine' })).toBe('mine')
  })

  it('is in the device’s language when the text’s can’t be told, and none when nothing speaks it, so the system’s own reads', () => {
    expect(pickVoice(installed, undefined, { device: 'fr-FR' })).toBe('amelie')
    expect(pickVoice(installed, 'ja')).toBeUndefined()
  })
})
