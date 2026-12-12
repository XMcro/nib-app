import type * as Core from '@capacitor/core'

/**
 * For tests of Read aloud in the app: the app's voice (ios/App/App/NibSpeechPlugin,
 * which Read aloud speaks in there, lib/readAloud) handing each sentence to the
 * page's speechSynthesis, which the test stands in for, as it is when called.
 * No voices to choose from: the system's own reads. As a test's
 * `vi.mock('@capacitor/core', async (original) => (await import('./speech.test.helper')).withAppVoice(await original()))`.
 */
export function withAppVoice(real: typeof Core): typeof Core {
  const speech = {
    speak: ({ text, rate }: { text: string; rate: number }) =>
      new Promise<{ finished: boolean }>((resolve) => {
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.rate = rate
        utterance.onend = () => resolve({ finished: true })
        utterance.onerror = () => resolve({ finished: false })
        speechSynthesis.speak(utterance)
      }),
    stop: async () => speechSynthesis.cancel(),
    voices: async () => ({ voices: [] }),
    language: async () => ({}),
  }
  return { ...real, registerPlugin: ((name: string, ...rest: never[]) => (name === 'NibSpeech' ? speech : real.registerPlugin(name, ...rest))) as typeof real.registerPlugin }
}
