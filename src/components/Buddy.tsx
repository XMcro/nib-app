import { useEffect, useId, useRef, useState } from 'react'
import { SAY_MS, spoke, useCheer } from '../lib/cheers'
import { touchApp } from '../lib/platform'
import { NibMark } from './NibMark'
import { BuddyAsk } from './BuddyAsk'
import { Sheet } from './Sheet'
import { SmallSheet } from './SmallSheet'

/** How the buddy is moved, for a moment: perking up as it's opened or speaks, thinking as a question is typed, nodding as it answers. None, it just lives. */
export type Mood = 'perk' | 'think' | 'nod' | null

/**
 * The writing buddy (lib/buddy): the nib of the app icon (components/NibMark),
 * with two eyes and a smile in the paper's colour, so it reads in a dark theme
 * as in a light one. Alive (index.css .nib-buddy): breathing, blinking now
 * and then, and as `mood` moves it; `onSettled` once a perk or a nod is done.
 * With Nib Plus (`plus`), in its badge's colours (assets/plus-badge.png): the
 * glow round the badge, sky blue to violet, down its body and collar.
 */
export function BuddyFace({ className, mood = null, onSettled, plus = false }: { className?: string; mood?: Mood; onSettled?: () => void; plus?: boolean }) {
  // useId's characters aren't all safe in url(#…); letters and digits are.
  const glow = `nib-buddy-glow${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <NibMark
      className={`nib-buddy ${className ?? ''}`}
      data-mood={mood ?? undefined}
      data-plus={plus || undefined}
      style={plus ? { fill: `url(#${glow})` } : undefined}
      onAnimationEnd={(event) => event.target === event.currentTarget && onSettled?.()}
    >
      {plus && (
        <defs>
          <linearGradient id={glow} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={64} y2={103.4}>
            <stop offset={0} stopColor="#65aefe" />
            <stop offset={0.5} stopColor="#8097fc" />
            <stop offset={1} stopColor="#987df8" />
          </linearGradient>
        </defs>
      )}
      <g className="nib-buddy-eyes">
        <circle className="nib-buddy-eye" cx={23} cy={31} r={4.2} fill="var(--color-paper)" />
        <circle className="nib-buddy-eye" cx={41} cy={31} r={4.2} fill="var(--color-paper)" />
      </g>
      <path d="M25.5 38.5 Q32 43.5 38.5 38.5" stroke="var(--color-paper)" strokeWidth={3.2} fill="none" strokeLinecap="round" />
    </NibMark>
  )
}

/** On an iPhone or iPad, whether the cursor is in the writing: the keyboard is up, and the corner is the writing's. */
function useWritingOnTouch() {
  const [writing, setWriting] = useState(false)
  useEffect(() => {
    if (!touchApp) return
    const inText = (target: EventTarget | null) => target instanceof Element && target.closest('.ProseMirror') !== null
    const onIn = (event: FocusEvent) => setWriting(inText(event.target))
    const onOut = (event: FocusEvent) => setWriting(inText(event.relatedTarget))
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => {
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
    }
  }, [])
  return writing
}

/**
 * A cheer waiting (lib/cheers), said once the screen is clear: no card or
 * sheet up, and the corner showing. It fades by itself.
 */
function useSaying(showing: boolean) {
  const line = useCheer()
  const [text, setText] = useState<string | null>(null)
  const [going, setGoing] = useState(false)
  useEffect(() => {
    if (!line || !showing || text) return
    const timer = setInterval(() => {
      if (document.querySelector('[role="dialog"]')) return
      setText(line)
      setGoing(false)
      spoke()
    }, 1000)
    return () => clearInterval(timer)
  }, [line, showing, text])
  useEffect(() => {
    if (!text) return
    const fade = setTimeout(() => setGoing(true), SAY_MS)
    const gone = setTimeout(() => setText(null), SAY_MS + 500)
    return () => {
      clearTimeout(fade)
      clearTimeout(gone)
    }
  }, [text])
  return { text, going, quiet: () => setText(null) }
}

/**
 * The buddy in its corner, bottom left, clear of the library's last line and
 * the way back to it: tapped, it opens. Over the library, which covers the
 * screen (components/Library, z-30), and under every sheet. Not drawn while
 * the writing has the keyboard on an iPhone or iPad; the App leaves it out in
 * focus mode. Now and then it has something to say (lib/cheers), just above.
 * It has two places, at one height, and glides from one to the other. Over
 * the library its button is 20 in, as a phone's round New is on its side, and
 * level with it; no round is drawn for it (the owner, 21 December). Over the
 * writing on a phone its face is in the margin, short of where the words
 * start (App's px-8), its button at the edge of the screen, or of the
 * safe area on its side: drawn from 23.6 to 48.4, it lay 16 over the words as
 * they scrolled under it (the audit of 2026-11-29, decided 30 November), and
 * at its full size in the margin it was 6 from the edge and 1 from the words
 * (the owner, 21 December). So it's smaller there, 10 from the edge and 5
 * from them. Its padding, not centring, puts it in its button: that glides.
 */
export function BuddyCorner({ onOpen, library = false, plus = false }: { onOpen: () => void; library?: boolean; plus?: boolean }) {
  const writing = useWritingOnTouch()
  const saying = useSaying(!writing)
  // It perks up as it has something to say.
  const [mood, setMood] = useState<Mood>(null)
  useEffect(() => {
    if (saying.text) setMood('perk')
  }, [saying.text])
  if (writing) return null
  const open = () => {
    saying.quiet()
    onOpen()
  }
  return (
    <>
      <div
        role="status"
        className={`fixed z-[35] ${
          library
            ? 'bottom-[calc(env(safe-area-inset-bottom)+max(3.5rem,var(--nib-foot,0px)+15px)+4rem)] left-[calc(env(safe-area-inset-left)+1.25rem)]'
            : 'bottom-[calc(env(safe-area-inset-bottom)+7.25rem)] left-[calc(env(safe-area-inset-left)+0.75rem)] phone:bottom-[calc(env(safe-area-inset-bottom)+6.75rem)]'
        }`}
      >
        {saying.text && (
          <button
            onClick={open}
            style={{ opacity: saying.going ? 0 : 1 }}
            className="nib-pop relative block max-w-[min(260px,70vw)] cursor-pointer rounded-lg border border-line bg-paper px-3 py-2 text-left text-[12.5px] leading-[1.45] text-ink shadow-[0_8px_20px_rgba(0,0,0,0.12)] transition-opacity duration-500"
          >
            {saying.text}
            <span aria-hidden className={`absolute -bottom-[5px] left-5 size-2.5 rotate-45 border-r border-b border-line bg-paper ${library ? '' : 'phone:left-1.5'}`} />
          </button>
        )}
      </div>
      <button
        aria-label="Inkwell"
        data-lands="inkwell"
        onClick={open}
        className={`nib-tap fixed z-[35] flex size-12 cursor-pointer items-center rounded-full text-ink transition-[opacity,left,padding] duration-[calc(150ms*var(--m))] hover:opacity-100 motion-reduce:transition-opacity ${
          library
            ? 'bottom-[calc(env(safe-area-inset-bottom)+max(3.5rem,var(--nib-foot,0px)+15px)+0.25rem)] left-[calc(env(safe-area-inset-left)+1.25rem)] pl-[calc(1.5rem-9.9px)]'
            : 'bottom-[calc(env(safe-area-inset-bottom)+3.75rem)] left-[calc(env(safe-area-inset-left)+0.75rem)] pl-[calc(1.5rem-12.4px)] opacity-85 phone:left-[env(safe-area-inset-left)] phone:pl-2.5'
        }`}
      >
        <BuddyFace className={`transition-[height] duration-[calc(150ms*var(--m))] motion-reduce:transition-none ${library ? 'h-[32px]' : 'h-[40px] phone:h-[28px]'}`} mood={mood} onSettled={() => setMood(null)} plus={plus} />
      </button>
    </>
  )
}

/**
 * The buddy, opened: a conversation with it (components/BuddyAsk). The whole
 * screen on a phone, as Settings is, and elsewhere a sheet of one size. It
 * stands larger at the top till something's asked, then steps up into the bar;
 * on an iPad or a Mac its topics run down the side.
 */
export function BuddyPanel({ onClose, plus = false, wrote = false, onFinish }: { onClose: () => void; plus?: boolean; wrote?: boolean; onFinish?: () => void }) {
  const heading = useId()
  // Opened, it perks up; then it's moved by what's asked (components/BuddyAsk).
  const [mood, setMood] = useState<Mood>('perk')
  // The field, ready to type in, but not on an iPhone or iPad, where the keyboard waits to be asked for. Taken by the
  // sheet once it has noted what opened it: the field's own autoFocus came first, and closing left the focus nowhere (the audit of 2026-11-29).
  const field = useRef<HTMLInputElement>(null)
  return (
    <Sheet
      aria-labelledby={heading}
      onClose={onClose}
      overlay="z-50 flex items-center justify-center bg-black/30 phone:items-stretch"
      focus={touchApp ? undefined : field}
      focusOnTouch
      className="nib-pop flex h-[min(720px,calc(100dvh-4rem))] w-[min(820px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_30px_80px_rgba(10,20,40,0.25)] phone:h-auto phone:w-full phone:rounded-none phone:border-0 phone:pt-[env(safe-area-inset-top)] phone:pr-[env(safe-area-inset-right)] phone:pb-[env(safe-area-inset-bottom)] phone:pl-[env(safe-area-inset-left)]"
    >
      <BuddyAsk
        field={field}
        onMood={setMood}
        wrote={wrote}
        onFinish={onFinish}
        head={(talking, answers, startOver) => (
          <div className={`relative flex shrink-0 border-b border-line px-4 ${talking ? 'items-center gap-2.5 py-2' : 'flex-col items-center pt-4 pb-3'}`}>
            <BuddyFace className={`shrink-0 text-ink ${talking ? 'h-[34px]' : 'h-[64px]'}`} mood={mood} onSettled={() => setMood(null)} plus={plus} />
            <div className={`min-w-0 ${talking ? 'flex-1' : 'mt-1.5 text-center'}`}>
              <h2 id={heading} className="text-[16px] font-semibold tracking-[-0.01em]">
                Inkwell
              </h2>
              <p className="text-[12px] text-muted">{answers ? `${answers.toLocaleString()} answers, on this device` : 'On this device'}</p>
            </div>
            {/* What's been said is kept while Nib is open (lib/buddy keptTalk); this clears it. */}
            {talking && (
              <button onClick={startOver} className="nib-tap cursor-pointer text-[15px] text-accent pointer-coarse:min-h-11">
                Start over
              </button>
            )}
            <button onClick={onClose} className={`nib-tap cursor-pointer text-[15px] font-semibold text-accent pointer-coarse:min-h-11 ${talking ? '' : 'absolute top-2.5 right-4'}`}>
              Done
            </button>
          </div>
        )}
      />
    </Sheet>
  )
}

/**
 * Offered once (lib/buddy): Say hello turns it on, and Not now leaves it off. Closed any other way, a tap outside or
 * Escape, it's unanswered, and offered again at a later launch (the owner's word, 14 December).
 */
export function BuddyOffer({ onAnswer, onClose, plus = false }: { onAnswer: (yes: boolean) => void; onClose: () => void; plus?: boolean }) {
  return (
    <SmallSheet
      title="Meet Inkwell?"
      picture={<BuddyFace className="h-[52px] text-ink" plus={plus} />}
      bare
      yes={{ label: 'Say hello', moment: 'inkwell', onClick: () => onAnswer(true) }}
      no={{ label: 'Not now', onClick: () => onAnswer(false) }}
      where="You can turn it off in Settings, under Features."
      onClose={onClose}
      unasked
      z="z-[57]"
    >
      <p className="mt-2">Inkwell is a small nib in the corner that answers questions about Nib and about writing, and cheers you on now and then. It’s free, and everything it does stays on this device.</p>
    </SmallSheet>
  )
}
