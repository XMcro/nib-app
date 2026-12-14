import { useEffect, useRef } from 'react'
import { readJson, writeJson } from '../lib/jsonStorage'
import type { Sprint, SprintDone } from '../lib/sprint'
import { groupsApi, type GroupSprint, type GroupsApi } from './api'
import { readGroups } from './store'
import { sendSprintCount } from './together'

/**
 * A group's sprint this writer joined (components/GroupsPanel): kept here, and counted by Nib's own sprint
 * (lib/sprint), started to end when the group's does. What's written in it is sent to the group as it grows, every
 * so often, and once more as it ends; then it's let go of. Only the number, sealed (groups/together).
 */

const KEY = 'nib-group-sprint'
/** How often, at most, a growing count is sent. */
const EVERY_MS = 20_000

type Joined = { group: string; sprint: string; endsAt: number }

export const joinedSprint = (): Joined | null => readJson<Joined | null>(KEY, null)

export function joinSprint(group: string, sprint: GroupSprint) {
  writeJson(KEY, { group, sprint: sprint.id, endsAt: sprint.endsAt } satisfies Joined)
}

function letGo() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing kept.
  }
}

let defaultApi: GroupsApi | undefined

/** Nib's own sprint (lib/sprint `useSprint`): under way, or just done. */
export function useGroupSprint(sprint: Sprint | null, done: SprintDone | null, api: GroupsApi = (defaultApi ??= groupsApi())) {
  const lastSent = useRef({ words: -1, at: 0 })

  async function send(words: number, joined = joinedSprint()) {
    const membership = joined && readGroups()[joined.group]
    if (!joined || !membership || membership.left !== undefined) return
    lastSent.current = { words, at: Date.now() }
    await sendSprintCount(api, membership, joined.sprint, words).catch((error: unknown) => console.warn('Nib: could not send the sprint’s count to the group', error))
  }

  const written = sprint?.written ?? null
  useEffect(() => {
    if (written === null || !joinedSprint() || written === lastSent.current.words) return
    const wait = Math.max(0, lastSent.current.at + EVERY_MS - Date.now())
    const timer = setTimeout(() => void send(written), wait)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [written])

  const final = done?.written ?? null
  useEffect(() => {
    const joined = joinedSprint()
    if (final === null || !joined) return
    // Let go of now, not once sent: a sprint joined straight after (App `joinGroupSprint`) is kept, and isn't let go of.
    letGo()
    void send(final, joined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [final])
}
