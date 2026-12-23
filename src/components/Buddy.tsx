import { useEffect, useId, useRef, useState } from 'react'
import { SAY_MS, spoke, useCheer } from '../lib/cheers'
import { touchApp } from '../lib/platform'
import { NibMark } from './NibMark'
import { BuddyAsk } from './BuddyAsk'
import { Sheet } from './Sheet'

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
 * On a phone its face sits in the margin, short of where the writing starts
 * (App's px-8), with its button at the edge of the screen, or of the safe
 * area on its side: drawn from 23.6 to 48.4, it lay 16 over the words as they
 * scrolled under it (the audit of 2026-11-29, decided 30 November).
 */
export function BuddyCorner({ onOpen, plus = false }: { onOpen: () => void; plus?: boolean }) {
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
      <div role="status" className="fixed bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] left-[calc(env(safe-area-inset-left)+0.75rem)] z-[35]">
        {saying.text && (
          <button
            onClick={open}
            style={{ opacity: saying.going ? 0 : 1 }}
            className="nib-pop relative block max-w-[min(260px,70vw)] cursor-pointer rounded-lg border border-line bg-paper px-3 py-2 text-left text-[12.5px] leading-[1.45] text-ink shadow-[0_8px_20px_rgba(0,0,0,0.12)] transition-opacity duration-500"
          >
            {saying.text}
            <span aria-hidden className="absolute -bottom-[5px] left-5 size-2.5 rotate-45 border-r border-b border-line bg-paper phone:left-1.5" />
          </button>
        )}
      </div>
      <button
        aria-label="Inkwell"
        onClick={open}
        className="nib-tap fixed bottom-[calc(env(safe-area-inset-bottom)+3rem)] left-[calc(env(safe-area-inset-left)+0.75rem)] z-[35] flex size-12 cursor-pointer items-center justify-center rounded-full text-ink opacity-85 transition-opacity hover:opacity-100 phone:left-[env(safe-area-inset-left)] phone:justify-start phone:pl-1.5"
      >
        <BuddyFace className="h-[40px]" mood={mood} onSettled={() => setMood(null)} plus={plus} />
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
  const heading = useId()
  return (
    <Sheet aria-labelledby={heading} onClose={onClose} unasked z="z-[57]" top="pt-[10vh]" focusOnTouch className="nib-pop h-fit w-[min(380px,90vw)] rounded-lg border border-line bg-paper p-4">
      <div className="flex items-start gap-3">
        <BuddyFace className="h-[52px] shrink-0 text-ink" plus={plus} />
        <div className="min-w-0 flex-1">
          <h2 id={heading} className="text-[14px] font-medium">
            Meet Inkwell?
          </h2>
          <p className="mt-2 text-[12px] leading-[1.5] text-muted">
            Inkwell is a small nib in the corner that answers questions about Nib and about writing, and cheers you on now and then. It’s free, and everything it does stays on this device. You can turn it off in Settings, under Features.
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-4">
        <button onClick={() => onAnswer(false)} className="nib-tap cursor-pointer text-[12px] text-muted hover:text-ink">
          Not now
        </button>
        <button onClick={() => onAnswer(true)} className="nib-tap cursor-pointer rounded-md bg-ink px-3 py-1.5 text-[12px] font-medium text-paper">
          Say hello
        </button>
      </div>
    </Sheet>
  )
}
