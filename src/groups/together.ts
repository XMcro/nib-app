import { readCalendar } from '../lib/goal'
import { calendarEverywhere } from '../lib/dayWords'
import { stampFor } from '../lib/rewards'
import { localDay } from '../lib/time'
import { mondayOf } from '../lib/writingStats'
import type { GroupSprint, GroupsApi, SealedCount } from './api'
import { openIn, sealIn } from './crypto'
import type { Membership } from './index'

/**
 * Writing together in a group (worker/groups): a sprint, started with Nib Plus and joined by anyone in the group,
 * in which each member's app sends how many words it has written, never what; the week's words, each member's sent
 * and added up for "We wrote … this week"; and Inkwell's prompt of the day, the same for everyone (lib/rewards),
 * shown once the group's owner switches it on. Counts are sealed with the group's key, all at the same size.
 */

const COUNT_BYTES = 64

const sealCount = (membership: Membership, what: string, words: number) => sealIn(membership.key, what, Math.max(0, Math.round(words)), COUNT_BYTES)
async function openCount(membership: Membership, what: string, sealed: string): Promise<number | null> {
  try {
    const words = await openIn(membership.key, what, sealed)
    return typeof words === 'number' && Number.isFinite(words) && words >= 0 ? words : null
  } catch {
    return null
  }
}

/** A sprint started, `minutes` long, with Nib Plus (`jws`). */
export async function startGroupSprint(api: GroupsApi, membership: Membership, minutes: number, jws: string): Promise<GroupSprint> {
  return (await api.startSprint(membership, minutes, jws)).sprint
}

/** What this member has written in the sprint, sent. */
export async function sendSprintCount(api: GroupsApi, membership: Membership, sprint: string, words: number) {
  await api.countSprint(membership, sprint, await sealCount(membership, `sprint/${sprint}/${membership.member}`, words))
}

/** The group's sprint, under way or the last, and each member's words in it, the most first. */
export async function groupSprint(api: GroupsApi, membership: Membership): Promise<SprintNow> {
  return sprintFrom(membership, await api.sprint(membership))
}

export type SprintNow = { sprint: GroupSprint | null; counts: { member: string; words: number }[] }

/** The server's answer about a sprint (`api.sprint`, or the group's page's), its counts opened. */
export async function sprintFrom(membership: Membership, { sprint, counts }: { sprint: GroupSprint | null; counts: SealedCount[] }): Promise<SprintNow> {
  if (!sprint) return { sprint: null, counts: [] }
  const opened = await Promise.all(counts.map(async (one) => ({ member: one.member, words: await openCount(membership, `sprint/${sprint.id}/${one.member}`, one.count) })))
  return { sprint, counts: opened.filter((one): one is { member: string; words: number } => one.words !== null).sort((a, b) => b.words - a.words) }
}

/** This member's words for the week starting `week` (its Monday), sent. */
export async function sendWeek(api: GroupsApi, membership: Membership, week: string, words: number) {
  await api.countWeek(membership, week, await sealCount(membership, `week/${week}/${membership.member}`, words))
}

/** Every member's words for the week starting `week`, added up. */
export async function weekTotal(api: GroupsApi, membership: Membership, week: string): Promise<number> {
  return weekFrom(membership, week, (await api.week(membership, week)).counts)
}

/** The server's counts for a week (`api.week`, or the group's page's), opened and added up. */
export async function weekFrom(membership: Membership, week: string, counts: SealedCount[]): Promise<number> {
  let total = 0
  for (const one of counts) total += (await openCount(membership, `week/${week}/${one.member}`, one.count)) ?? 0
  return total
}

/** This week, by its Monday, and this writer's words in it on every device (lib/dayWords), as the year's stats count them. */
export function thisWeek(now = Date.now()): { week: string; words: number } {
  const week = mondayOf(now)
  const today = localDay(now)
  let words = 0
  for (const [day, count] of Object.entries(calendarEverywhere(readCalendar()))) if (day >= week && day <= today && Number.isFinite(count)) words += count
  return { week, words }
}

/** Inkwell's prompt for the day `now` is in: the day's stamp's (lib/rewards), the same for everyone. */
export const dayPrompt = (now = Date.now()) => stampFor(localDay(now)).prompt
