import { describe, expect, it, vi } from 'vitest'

/**
 * Read aloud on an iPhone or iPad, whose web view has speech of its own: the
 * app's voice all the same (NibSpeechPlugin), as on the Mac and in the audio
 * Listen to your book makes, so the voice is the best installed for the
 * language of the text (lib/voices), or the one chosen.
 */

const { plugin, spoken } = vi.hoisted(() => {
  const spoken: { text: string; voice?: string }[] = []
  const plugin = {
    speak: vi.fn(({ text, voice }: { text: string; voice?: string }) => {
      spoken.push({ text, voice })
      return Promise.resolve({ finished: true })
    }),
    stop: vi.fn(() => Promise.resolve()),
    record: vi.fn(async () => ({ path: 'file:///caches/exports/Salt.m4a' })),
    stopRecording: vi.fn(() => Promise.resolve()),
    addListener: vi.fn(async () => ({ remove: async () => {} })),
    voices: vi.fn(async () => ({
      voices: [
        { id: 'samantha', name: 'Samantha', language: 'en-US', quality: 'default', personal: false },
        { id: 'zoe', name: 'Zoe', language: 'en-US', quality: 'premium', personal: false },
        { id: 'amelie', name: 'Amélie', language: 'fr-CA', quality: 'enhanced', personal: false },
      ],
    })),
    language: vi.fn(async ({ text }: { text: string }) => ({ language: /Bonjour/.test(text) ? 'fr' : 'en' })),
  }
  return { plugin, spoken }
})
vi.mock('./platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./platform')>()), nativeApp: true }))
vi.mock('@capacitor/core', async (importOriginal) => ({ ...(await importOriginal<typeof import('@capacitor/core')>()), registerPlugin: () => plugin }))
// The web view's own speech, which an iPhone's and iPad's have.
const web = { speak: vi.fn(), cancel: vi.fn() }
vi.stubGlobal('speechSynthesis', web)
vi.stubGlobal('SpeechSynthesisUtterance', class {})

const { readAloud, record } = await import('./readAloud')
const settle = () => new Promise((resolve) => setTimeout(resolve, 5))

describe('Read aloud in the app on an iPhone or iPad', () => {
  it('reads in the app’s voice, the best installed for the text’s language, not the web view’s', async () => {
    spoken.length = 0
    const onEnd = vi.fn()
    readAloud([{ text: 'The ferry left at seven.', from: 1, to: 25 }], { onSentence: () => {}, onEnd })
    await settle()
    expect(spoken).toEqual([{ text: 'The ferry left at seven.', voice: 'zoe' }])
    expect(web.speak).not.toHaveBeenCalled()
    expect(onEnd).toHaveBeenCalledWith(true)

    spoken.length = 0
    readAloud([{ text: 'Bonjour, le bateau est parti.', from: 1, to: 30 }], { onSentence: () => {}, onEnd: () => {} })
    await settle()
    expect(spoken).toEqual([{ text: 'Bonjour, le bateau est parti.', voice: 'amelie' }])
  })

  it('lets a new reading take over before the first has found its voice: the first says nothing', async () => {
    spoken.length = 0
    readAloud([{ text: 'One goes.', from: 1, to: 10 }], { onSentence: () => {}, onEnd: () => {} })
    readAloud([{ text: 'Three goes.', from: 1, to: 12 }], { onSentence: () => {}, onEnd: () => {} })
    await settle()
    expect(spoken.map(({ text }) => text)).toEqual(['Three goes.'])
  })

  it('makes Listen to your book’s audio in the same voice', async () => {
    await record('Salt.m4a', [{ say: 'The ferry left at seven.' }])
    expect(plugin.record).toHaveBeenCalledWith(expect.objectContaining({ voice: 'zoe' }))
  })
})
