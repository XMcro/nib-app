import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Share } from '@capacitor/share'
import { count } from '../lib/counts'
import { FEEDBACK_GIFT_MIN, feedbackEarns, FeedbackError, feedbackFits, feedbackLength, giftStillOpen, rememberGifted, rememberShareGifted, sendFeedback, shareGiftStillOpen } from '../lib/feedback'
import { readJson, writeJson } from '../lib/jsonStorage'
import { deviceKind, systemVersion } from '../lib/platform'
import { FEEDBACK_MAX, FEEDBACK_MIN, type Kind } from '../lib/reported'
import { Sheet } from './Sheet'

const quiet = 'nib-tap cursor-pointer text-[12px] text-muted hover:text-ink'
const strong = 'nib-tap cursor-pointer rounded-md bg-ink px-3 py-1.5 text-[12px] font-medium text-paper disabled:opacity-50'

/**
 * A card over everything, Settings included. It takes the keyboard on a Mac
 * and gives it back when it goes; on iPhone and iPad it isn't given back, which
 * would raise the keyboard unasked, and on itself the focus raises nothing and
 * tells VoiceOver it's there.
 */
function Card({ title, onDismiss, unasked, children }: { title: string; onDismiss: () => void; unasked?: boolean; children: ReactNode }) {
  const heading = useId()
  return (
    <Sheet aria-labelledby={heading} onClose={onDismiss} unasked={unasked} z="z-[57]" top="pt-[10vh]" focusOnTouch className="nib-pop h-fit w-[min(380px,90vw)] rounded-lg border border-line bg-paper p-4">
      <h2 id={heading} className="text-[14px] font-medium">
        {title}
      </h2>
      {children}
    </Sheet>
  )
}

/**
 * Asked once (lib/feedback). Nothing is counted before a yes. Only its buttons answer it: closed any other way, a tap
 * outside or Escape, it's asked again at a later launch (the owner's word, 14 December).
 */
export function CountsAsk({ onAnswer, onClose }: { onAnswer: (yes: boolean) => void; onClose: () => void }) {
  return (
    <Card title="Help make Nib better?" onDismiss={onClose} unasked>
      <p className="mt-2 text-[12px] leading-[1.5] text-muted">
        Nib can send a daily count of which features get used, like how many times Export was used. Never your writing or your titles, and nothing that says who you are or which device it came from. You can change this in Settings.
      </p>
      <div className="mt-3 flex items-center justify-end gap-4">
        <button onClick={() => onAnswer(false)} className={quiet}>
          No thanks
        </button>
        <button onClick={() => onAnswer(true)} className={strong}>
          Send counts
        </button>
      </div>
    </Card>
  )
}

/**
 * Shown till one of its buttons is pressed, then never again, even after Nib is deleted and downloaded again (lib/feedback).
 * Closed any other way, a tap outside or Escape, it's offered again at a later launch (the owner's word, 14 December).
 */
export function FeedbackOffer({ gift, onSend, onLater, onClose }: { gift: boolean; onSend: () => void; onLater: () => void; onClose: () => void }) {
  return (
    <Card title="What should Nib do next?" onDismiss={onClose} unasked>
      <p className="mt-2 text-[12px] leading-[1.5] text-muted">
        {gift ? 'Tell us what you’d like to see in Nib, and get 2 weeks of Nib Plus for free: everything but sync.' : 'Tell us what you’d like to see in Nib. We read every message.'} You’ll always find it in Settings, under Help & about.
      </p>
      <div className="mt-3 flex items-center justify-end gap-4">
        <button onClick={onLater} className={quiet}>
          Not now
        </button>
        <button onClick={onSend} className={strong}>
          Send feedback
        </button>
      </div>
    </Card>
  )
}

/**
 * What's typed and not yet sent, kept on this device till it's sent: there the next time the form opens. Cancel,
 * after a send that failed or before one, lost it unasked (the audit of 2026-11-29). Each kind keeps its own, so
 * half an idea isn't found waiting in a bug report.
 */
const DRAFT_KEYS: Record<Kind, string> = { idea: 'nib-feedback-draft', bug: 'nib-bug-draft' }

const SYSTEM_NAMES = { iphone: 'iOS', ipad: 'iPadOS', mac: 'macOS' } as const

/**
 * Settings → Help & about → Send feedback or Report a bug, Commands, or the offer. `subscribed`: Plus already, so
 * nothing to give. A bug earns no gift, and may add the system's version and whether sync is on, only if its writer
 * ticks the box, which starts empty. One form is one kind for as long as it's open: the app gives each its own
 * (App's `key`), so what one found out, the gift among it, is never the other's.
 */
export function FeedbackDialog({ kind = 'idea', subscribed, synced = false, onGift, onClose }: { kind?: Kind; subscribed: boolean; synced?: boolean; onGift: () => number | null; onClose: () => void }) {
  const bug = kind === 'bug'
  const draft = DRAFT_KEYS[kind]
  const os = bug ? systemVersion() : null
  const [withDetails, setWithDetails] = useState(false)
  const detailsLine = os && `${SYSTEM_NAMES[deviceKind()]} ${os}, sync ${synced ? 'on' : 'off'}`
  const [text, setText] = useState(() => {
    const kept = readJson<unknown>(draft, '')
    return typeof kept === 'string' ? kept : ''
  })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [done, setDone] = useState<{ until: number | null } | null>(null)
  const [gift, setGift] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const counted = useId()
  const went = useId()

  useEffect(() => {
    count(bug ? 'bug_opened' : 'feedback_opened')
    field.current?.focus()
    let live = true
    if (!bug) void giftStillOpen().then((open) => live && setGift(open && !subscribed))
    return () => {
      live = false
    }
  }, [subscribed, bug])

  async function send() {
    setBusy(true)
    setMessage('')
    try {
      await sendFeedback(text, kind, withDetails && os ? { os, sync: synced } : null)
    } catch (error) {
      setMessage(error instanceof FeedbackError ? error.message : 'That didn’t send. Please try again in a little while.')
      setBusy(false)
      return
    }
    count(bug ? 'bug_sent' : 'feedback_sent')
    writeJson(draft, '')
    // Short of 200, sent without the two weeks, which are left to give (the owner's decision on the audit of 2026-11-29, Medium 5).
    // Never for a bug, whatever this form had found out before it was one.
    const earned = !bug && gift && feedbackEarns(text)
    const until = earned ? onGift() : null
    if (earned) void rememberGifted()
    setDone({ until })
    setBusy(false)
  }

  // Not with words in the box: a stray tap or Escape shouldn't lose them.
  const leave = () => {
    if (done || !text.trim()) onClose()
  }

  if (done) {
    const until = done.until && new Date(done.until).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })
    return (
      <Card title="Thank you" onDismiss={onClose}>
        <p className="mt-2 text-[12px] leading-[1.5] text-muted" role="status">
          {until ? `Your message is on its way. Nib Plus is open until ${until}, everything but sync.` : bug ? 'Your report is on its way. Thanks for helping fix it.' : 'Your message is on its way.'}
        </p>
        <div className="mt-3 flex justify-end">
          <button onClick={onClose} className={strong}>
            Done
          </button>
        </div>
      </Card>
    )
  }

  const typed = feedbackLength(text)
  return (
    <Card title={bug ? 'Report a bug' : 'Send feedback'} onDismiss={leave}>
      <p className="mt-2 text-[12px] leading-[1.5] text-muted">
        {bug
          ? 'What went wrong, and what were you doing just before?'
          : gift
            ? `What would you like to see in Nib? Your first message of ${FEEDBACK_GIFT_MIN} characters or more earns 2 weeks of Nib Plus, everything but sync.`
            : 'What would you like to see in Nib?'}
      </p>
      <textarea
        ref={field}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          writeJson(draft, event.target.value)
        }}
        rows={4}
        aria-label={bug ? 'What went wrong' : 'Your feedback'}
        // Too long said to be wrong, and a message that didn't go heard from the field too (the audit of 2026-11-29).
        aria-invalid={typed > FEEDBACK_MAX || undefined}
        aria-describedby={message ? `${counted} ${went}` : counted}
        className="mt-2 w-full resize-none rounded-md border border-line bg-transparent px-2 py-1.5 text-[13px] leading-[1.45] text-ink outline-none focus:border-muted pointer-coarse:text-[16px]"
      />
      {/* While the two weeks are to give, which side of 200 it's on, with the count and before it's sent (the owner's decision on the audit of 2026-11-29, Medium 5). */}
      <p id={counted} className="mt-1 text-right text-[11px] text-muted tabular-nums">
        {typed < FEEDBACK_MIN
          ? `${typed} of at least ${FEEDBACK_MIN} characters`
          : typed > FEEDBACK_MAX
            ? `${typed.toLocaleString()} characters: that’s over ${FEEDBACK_MAX.toLocaleString()}`
            : gift && !bug && typed < FEEDBACK_GIFT_MIN
              ? `${typed} of ${FEEDBACK_GIFT_MIN} characters for the 2 weeks of Plus`
              : gift && !bug
                ? `${typed.toLocaleString()} characters, enough for the 2 weeks of Plus`
                : `${typed.toLocaleString()} characters`}
      </p>
      {bug && detailsLine && (
        <label className="mt-2 flex cursor-pointer items-start gap-2 text-[12px] leading-[1.4] text-muted pointer-coarse:min-h-11 pointer-coarse:items-center">
          <input type="checkbox" checked={withDetails} onChange={(event) => setWithDetails(event.target.checked)} className="mt-0.5 pointer-coarse:mt-0" />
          <span>
            Add system details: <span className="text-ink">{detailsLine}</span>
          </span>
        </label>
      )}
      <p className="mt-1.5 text-[11px] leading-[1.4] text-muted">
        Sent to Nib’s server with your kind of device and Nib’s version, and nothing about who you are.{bug ? ' None of your notes go with it unless you paste them in.' : ''} To hear back, include a way to reach you.
      </p>
      {message && (
        <p id={went} role="alert" className="mt-2 text-[12px] text-ink">
          {message}
        </p>
      )}
      <div className="mt-3 flex items-center justify-end gap-4">
        <button onClick={onClose} className={quiet}>
          Cancel
        </button>
        <button disabled={busy || !feedbackFits(text)} onClick={() => void send()} className={strong}>
          {busy ? 'Sending…' : 'Send'}
        </button>
      </div>
    </Card>
  )
}

/** Nib's page in the App Store, as the shared-draft page links to it (src/reader/page.ts). */
const APP_STORE = 'https://apps.apple.com/app/nib-private-notes/id6815422995'

/**
 * Settings → Help & about → Share Nib with a friend, or Commands: Nib's App
 * Store page in the share sheet. The sheet says only whether a share was
 * made, not whether anyone got it, so that's what earns the two weeks, once
 * (lib/feedback), on from any free days running (lib/market). `subscribed`:
 * Plus already, and `given`: in the trades already, from another device, so
 * nothing to give.
 */
export function ShareNibDialog({ subscribed, given, onGift, onClose }: { subscribed: boolean; given: boolean; onGift: () => number | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [done, setDone] = useState<{ until: number | null } | null>(null)
  const [gift, setGift] = useState(false)

  useEffect(() => {
    let live = true
    void shareGiftStillOpen().then((open) => live && setGift(open && !subscribed && !given))
    return () => {
      live = false
    }
  }, [subscribed, given])

  async function share() {
    setBusy(true)
    setMessage('')
    try {
      await Share.share({ title: 'Nib', text: 'Nib, a quiet place to write: no account, no ads, no tracking.', url: APP_STORE })
    } catch (error) {
      // Closed without sharing rejects too: the writer's choice, and nothing earned.
      if (!/cancel/i.test(String(error))) setMessage('That didn’t share. Please try again.')
      setBusy(false)
      return
    }
    // Asked again now, not as the card opened: Share can be pressed before that answer's come.
    const giving = !subscribed && !given && (await shareGiftStillOpen())
    const until = giving ? onGift() : null
    // Another device's two weeks remembered here too, or Nib downloaded again here would give them again before the trades come back.
    if (giving || given) void rememberShareGifted()
    setDone({ until })
    setBusy(false)
  }

  if (done) {
    const until = done.until && new Date(done.until).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })
    return (
      <Card title="Thank you" onDismiss={onClose}>
        <p className="mt-2 text-[12px] leading-[1.5] text-muted" role="status">
          {until ? `Thank you for sharing Nib. Nib Plus is open until ${until}, everything but sync.` : 'Thank you for sharing Nib.'}
        </p>
        <div className="mt-3 flex justify-end">
          <button onClick={onClose} className={strong}>
            Done
          </button>
        </div>
      </Card>
    )
  }

  return (
    <Card title="Share Nib with a friend" onDismiss={onClose}>
      <p className="mt-2 text-[12px] leading-[1.5] text-muted">{gift ? 'Send a friend Nib’s page in the App Store, and get 2 weeks of Nib Plus for free: everything but sync.' : 'Send a friend Nib’s page in the App Store.'}</p>
      {message && (
        <p role="alert" className="mt-2 text-[12px] text-ink">
          {message}
        </p>
      )}
      <div className="mt-3 flex items-center justify-end gap-4">
        <button onClick={onClose} className={quiet}>
          Cancel
        </button>
        <button disabled={busy} onClick={() => void share()} className={strong}>
          Share…
        </button>
      </div>
    </Card>
  )
}
