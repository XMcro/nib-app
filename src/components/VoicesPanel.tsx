import { useEffect, useState } from 'react'
import { deviceKind, macApp } from '../lib/platform'
import { askPersonalVoice, installedVoices, openVoiceSettings, personalVoiceStatus, sampleVoice, type PersonalVoiceStatus } from '../lib/readAloud'
import { chooseVoice, chosenVoice, languageOf, pickVoice, QUALITY_NAMES, useChosenVoiceName, type NibVoice } from '../lib/voices'
import { Group } from './SettingsParts'

const BETTER = { premium: 0, enhanced: 1, default: 2 }

/** "English" for "en"; "American English" for "en-US". */
function named(code: string, type: 'language' = 'language'): string {
  try {
    return new Intl.DisplayNames([navigator.language], { type }).of(code) ?? code
  } catch {
    return code
  }
}

/**
 * Settings → Writing → Read aloud: the voice Nib reads in, and makes Listen to
 * your book's audio in (lib/readAloud), kept on this device. Automatic is the
 * best installed for the language of what's read (lib/voices); or one voice,
 * for its language. This device's languages first, best voices first, each
 * with a sample to hear; the rest folded below.
 */
export function VoicesPanel() {
  const [voices, setVoices] = useState<NibVoice[] | null>(null)
  const [personal, setPersonal] = useState<PersonalVoiceStatus>('unsupported')
  // Drawn again as the choice changes.
  useChosenVoiceName()
  useEffect(() => {
    let gone = false
    void Promise.all([installedVoices(), personalVoiceStatus()]).then(([found, status]) => {
      if (gone) return
      setVoices(found)
      setPersonal(status)
    })
    return () => {
      gone = true
    }
  }, [])
  if (!voices) return null

  // The system's prompt, and the voices again: a Personal Voice is listed once Nib may use it.
  async function allowPersonal() {
    const status = await askPersonalVoice()
    setVoices(await installedVoices())
    setPersonal(status)
  }

  const listed = voices.filter((voice) => !voice.personal)
  // Among all of them: a Personal Voice chosen is a choice too, though it's listed in its own place.
  const chosen = voices.find((voice) => voice.id === chosenVoice()) ?? null
  const automatic = listed.find((voice) => voice.id === pickVoice(listed, undefined, { device: navigator.language }))
  const own = [...new Set((navigator.languages.length ? navigator.languages : [navigator.language]).map(languageOf))]
  const languages = [...new Set(listed.map((voice) => languageOf(voice.language)))]
  const theirs = (language: string) =>
    listed.filter((voice) => languageOf(voice.language) === language).sort((a, b) => BETTER[a.quality] - BETTER[b.quality] || a.name.localeCompare(b.name))
  const rows = (language: string) => (
    <div role="radiogroup" aria-label={named(language)} className="overflow-hidden rounded-xl border border-line bg-paper [&>*+*]:border-t [&>*+*]:border-line">
      {theirs(language).map((voice) => (
        <VoiceRow key={voice.id} voice={voice} on={chosen?.id === voice.id} />
      ))}
    </div>
  )

  return (
    <>
      <Group foot="Apple’s voices, on this device: nothing you write is sent anywhere to be read.">
        <button
          role="radio"
          aria-checked={!chosen}
          onClick={() => chooseVoice(null)}
          className="nib-tap flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[14.5px] hover:bg-item-hover"
        >
          <Dot on={!chosen} />
          <span className="min-w-0 flex-1 leading-[1.35]">
            Automatic
            <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-muted">
              The best voice installed for the language of what’s read{automatic ? `: now ${automatic.name}${QUALITY_NAMES[automatic.quality] ? `, ${QUALITY_NAMES[automatic.quality]}` : ''}` : ''}.
            </span>
          </span>
        </button>
      </Group>
      {own
        .filter((language) => languages.includes(language))
        .map((language) => (
          <section key={language} className="mt-6">
            <h3 className="mb-2 ml-1 text-[13px] font-semibold text-muted">{named(language)}</h3>
            {rows(language)}
            {theirs(language).every((voice) => voice.quality === 'default') && <BetterVoices language={named(language)} />}
          </section>
        ))}
      {personal !== 'unsupported' && (
        <PersonalVoices status={personal} voices={voices.filter((voice) => voice.personal)} chosen={chosen?.id ?? null} onAllow={() => void allowPersonal()} />
      )}
      {languages.some((language) => !own.includes(language)) && (
        <details className="mt-6">
          <summary className="ml-1 cursor-pointer text-[13px] font-semibold text-muted">Other languages</summary>
          {languages
            .filter((language) => !own.includes(language))
            .sort((a, b) => named(a).localeCompare(named(b)))
            .map((language) => (
              <section key={language} className="mt-4">
                <h4 className="mb-2 ml-1 text-[12.5px] text-muted">{named(language)}</h4>
                {rows(language)}
              </section>
            ))}
        </details>
      )}
    </>
  )
}

/**
 * A Personal Voice: a voice that sounds like the writer, which they make in
 * the system's settings. Nib asks to read in it only when they choose it here
 * (lib/readAloud askPersonalVoice); allowed, theirs are listed to choose.
 */
function PersonalVoices({ status, voices, chosen, onAllow }: { status: PersonalVoiceStatus; voices: NibVoice[]; chosen: string | null; onAllow: () => void }) {
  const device = macApp ? 'Mac' : deviceKind() === 'ipad' ? 'iPad' : 'iPhone'
  const where = macApp ? 'System Settings → Accessibility → Personal Voice' : 'Settings → Accessibility → Personal Voice'
  const words = 'mx-1 mt-2 max-w-[62ch] text-[12.5px] leading-[1.55] text-muted'
  return (
    <section className="mt-6">
      <h3 className="mb-2 ml-1 text-[13px] font-semibold text-muted">Personal Voice</h3>
      {status === 'authorized' && voices.length > 0 ? (
        <>
          <div role="radiogroup" aria-label="Personal Voice" className="overflow-hidden rounded-xl border border-line bg-paper [&>*+*]:border-t [&>*+*]:border-line">
            {voices.map((voice) => (
              <VoiceRow key={voice.id} voice={voice} on={chosen === voice.id} />
            ))}
          </div>
          <p className={words}>Read in on this {device}: Nib sends nothing anywhere.</p>
        </>
      ) : status === 'authorized' ? (
        <p className={words}>No Personal Voice is on this {device} yet. Make one in {where}, and it will be here to choose.</p>
      ) : status === 'denied' ? (
        // Refused, or, Apple says, not to be had on this device: true either way.
        <p className={words}>
          Nib can’t read in a Personal Voice on this {device} yet. If you’ve made one, you can let Nib use it in {where}.
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-paper px-4 py-3">
          <p className="text-[13.5px] leading-[1.5]">
            A voice that sounds like you, which you make on this {device} in {where}. Nib can read your writing in it, on this {device}, once you allow it.
          </p>
          <button onClick={onAllow} className="nib-tap mt-2 cursor-pointer text-[14.5px] font-medium text-accent">
            Use my Personal Voice
          </button>
        </div>
      )}
    </section>
  )
}

/**
 * Only the standard voices for a language this device reads in: where the
 * better ones are, free from Apple. On an iPhone or iPad Nib can't open the
 * place (an app may open only its own settings there), so it's named; on the
 * Mac, System Settings opens at it.
 */
function BetterVoices({ language }: { language: string }) {
  return (
    <div className="mx-1 mt-2 max-w-[62ch] text-[12.5px] leading-[1.55] text-muted">
      <p>
        Only the standard voices are installed for {language}. Enhanced and Premium voices sound more natural, and Apple gives them free:{' '}
        {macApp
          ? 'in System Settings → Accessibility → Read & Speak, where the system voice is chosen, download one.'
          : `on this ${deviceKind() === 'ipad' ? 'iPad' : 'iPhone'}, go to Settings → Accessibility → Spoken Content → Voices, choose ${language} and download one.`}{' '}
        Nib reads in it from then on.
      </p>
      {macApp && (
        <button onClick={openVoiceSettings} className="nib-tap mt-2 cursor-pointer font-medium text-accent">
          Open Read & Speak
        </button>
      )}
    </div>
  )
}

function VoiceRow({ voice, on }: { voice: NibVoice; on: boolean }) {
  const quality = QUALITY_NAMES[voice.quality]
  return (
    <div className="flex min-h-12 items-center">
      <button role="radio" aria-checked={on} onClick={() => chooseVoice(voice)} className="nib-tap flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-4 text-left text-[14.5px] hover:bg-item-hover">
        <Dot on={on} />
        <span className="min-w-0 flex-1 leading-[1.35]">
          {voice.name}
          <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-muted">
            {named(voice.language)}
            {quality ? ` · ${quality}` : ''}
          </span>
        </span>
      </button>
      <button aria-label={`Play a sample of ${voice.name}`} onClick={() => sampleVoice(voice)} className="nib-tap flex size-12 shrink-0 cursor-pointer items-center justify-center text-muted hover:text-ink">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
          <path d="M4.5 3.2v9.6L12.5 8z" fill="currentColor" />
        </svg>
      </button>
    </div>
  )
}

/** A radio's mark. */
function Dot({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={`flex size-[18px] shrink-0 items-center justify-center rounded-full border ${on ? 'border-accent' : 'border-line'}`}>
      {on && <span className="size-2.5 rounded-full bg-accent" />}
    </span>
  )
}
