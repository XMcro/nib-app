import { buddyAsked } from './buddy'
import { invitationsAsked, invitationsHere } from './invitationSwitch'
import { countsAnswer } from './counts'
import { cardToOffer } from './yearCard'
import { keychain } from './keychain'
import { writeJson } from './jsonStorage'
import { CANT_REACH } from './notices'
import { deviceKind, nativeApp } from './platform'
import { FEEDBACK_MAX, FEEDBACK_MIN, type BugDetails, type Kind } from './reported'
import { SERVER } from './server'
import { within } from '../sync/api'
import { featureOn } from './features'

/**
 * Feedback, kept on Nib's server until it's read (worker/feedback), and what
 * Nib asks unprompted: once, on the second launch, whether it may send counts
 * (lib/counts); once, from the third, for feedback, with two weeks of Plus's
 * features for the first message. The offer and the gift are remembered in the
 * Keychain, which outlives the app, so deleting and downloading Nib again
 * brings neither back (NibKeychainPlugin's lasting entries). The two weeks
 * for a first share of Nib with a friend are remembered the same way, apart.
 * The answer about counts lives with the app, and goes with it.
 */

const LAUNCHES_KEY = 'nib-launches'
export const ASK_COUNTS_AT = 2
export const OFFER_FEEDBACK_AT = 3
/** A launch after feedback's: a writer who updates has passed both, and meets the writing buddy at the next launch. */
export const OFFER_BUDDY_AT = 4
/** A launch after Inkwell's: invitations (lib/invitations) asked on their own, as promotional notifications are (App Store guideline 4.5.4). */
export const OFFER_INVITATIONS_AT = 5
const OFFERED = 'feedback-offered'
const GIFTED = 'feedback-gifted'
const SHARE_GIFTED = 'share-gifted'

export function launches(): number {
  const n = Number(localStorage.getItem(LAUNCHES_KEY))
  return Number.isInteger(n) && n > 0 ? n : 0
}

/** Once, as Nib starts. Storage full, the launch goes uncounted: it runs before the app draws, so a throw here would leave it blank. */
export function countLaunch() {
  writeJson(LAUNCHES_KEY, launches() + 1)
}

/** Whether it's been recorded on this device, ever. Unknown counts as yes: better not to ask than to ask twice. */
const happened = (key: string) =>
  keychain
    .get({ key, lasting: true })
    .then(({ value }) => value !== null)
    .catch(() => true)

const remember = (key: string) => keychain.set({ key, value: '1', lasting: true }).catch((error: unknown) => console.warn('Nib: could not remember', key, error))

export const rememberOffered = () => remember(OFFERED)
export const rememberGifted = () => remember(GIFTED)
export const giftStillOpen = async () => nativeApp && !(await happened(GIFTED))
export const rememberShareGifted = () => remember(SHARE_GIFTED)
export const shareGiftStillOpen = async () => nativeApp && !(await happened(SHARE_GIFTED))

/**
 * What's due to be asked at this launch, at most one. After counts, in
 * December, the year's card (lib/yearCard), once a year: it can't wait for
 * January as the rest can. Last, the writing buddy (lib/buddy), once, with
 * nothing else to ask.
 */
export async function askDue(): Promise<'counts' | 'card' | 'feedback' | 'buddy' | 'invitations' | null> {
  const n = launches()
  if (n >= ASK_COUNTS_AT && countsAnswer() === null) return 'counts'
  if (featureOn('dailyGoal') && cardToOffer(Date.now())) return 'card'
  if (n >= OFFER_FEEDBACK_AT && !(await happened(OFFERED))) return 'feedback'
  if (n >= OFFER_BUDDY_AT && !buddyAsked()) return 'buddy'
  if (n >= OFFER_INVITATIONS_AT && invitationsHere && !invitationsAsked()) return 'invitations'
  return null
}

export const feedbackLength = (text: string) => [...text.trim()].length
export const feedbackFits = (text: string) => feedbackLength(text) >= FEEDBACK_MIN && feedbackLength(text) <= FEEDBACK_MAX
/**
 * What a first message runs to, in characters, to earn the two weeks: a shorter one is sent without them, and they're
 * left to give (the owner's decision on the audit of 2026-11-29, Medium 5). Decided here, as the gift is, not by the server.
 */
export const FEEDBACK_GIFT_MIN = 200
export const feedbackEarns = (text: string) => feedbackLength(text) >= FEEDBACK_GIFT_MIN

export class FeedbackError extends Error {}

/** Most a refusal's words run to; past it, or not words, the app says its own. */
const MOST_REFUSAL = 300

/**
 * Why the server refused, in its words (worker/feedback): too many from here, the day's limit for everyone met, or
 * the inbox full until it's read. The app used to tell the second as too many from here and the third as a little
 * while. Read only so far, as every answer is (sync/api `within`).
 */
async function refusal(response: Response): Promise<string | null> {
  try {
    const { error } = JSON.parse(new TextDecoder().decode(await within(response, MOST_REFUSAL * 4 + 32))) as { error?: unknown }
    const words = typeof error === 'string' ? error.trim() : ''
    return words && [...words].length <= MOST_REFUSAL ? words : null
  } catch {
    return null
  }
}

/** Resolves once the server has kept it; throws a FeedbackError saying what to tell the writer. */
export async function sendFeedback(text: string, kind: Kind = 'idea', details: BugDetails | null = null) {
  // A bug has its own address (worker/feedback's BUGS_PATH): a server that doesn't know it yet keeps nothing and says 404.
  const response = await fetch(`${SERVER}/v1/feedback${kind === 'bug' ? '/bugs' : ''}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: text.trim(), device: deviceKind(), version: __APP_VERSION__, ...(kind === 'bug' && details ? { details } : {}) }),
  }).catch(() => null)
  if (!response) throw new FeedbackError(CANT_REACH)
  // Before the server's own words are read: a server from before bugs has no such address, and kept nothing.
  if (kind === 'bug' && response.status === 404) throw new FeedbackError('Bug reports can’t be taken just yet. Your words are still here: please try again later.')
  if (response.status === 429) throw new FeedbackError((await refusal(response)) ?? 'Too many messages from here today. Please try again tomorrow.')
  if (response.status === 503) throw new FeedbackError((await refusal(response)) ?? 'That didn’t send. Please try again in a little while.')
  // A short one, refused by a server from before short ones were taken (worker/feedback, deployed first; until it is,
  // the line it holds is the 200 that now earns the two weeks): trying again in a little while wouldn't send it.
  if (kind === 'idea' && response.status === 400 && !feedbackEarns(text)) throw new FeedbackError(`That didn’t send: for now, a message needs ${FEEDBACK_GIFT_MIN} characters or more. Add a little and send it again.`)
  if (!response.ok) throw new FeedbackError('That didn’t send. Please try again in a little while.')
}
