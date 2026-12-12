import type { GroupsApi } from './api'
import { groupFrom, type Membership, type Opened } from './index'
import { piecesFrom } from './pieces'
import { sprintFrom, weekFrom, type SprintNow } from './together'

/**
 * A group's page, all of it, from one request (worker/group `page`): the group and who's in it, what it wrote in the
 * week starting `week`, its sprint, and its pieces. Asked for one by one, the page took four signed requests to open
 * and as many again after anything done on it, and showed who had joined only when it was opened again (build 64,
 * 12 December). Asked again as the page stays open (components/GroupsPanel), it's all as it is now.
 */
export type GroupPage = { group: Opened; week: number; sprint: SprintNow; pieces: Awaited<ReturnType<typeof piecesFrom>> }

const listOf = <T>(list: T[] | undefined): T[] => (Array.isArray(list) ? list : [])

export async function openPage(api: GroupsApi, membership: Membership & { blocked?: string[] }, week: string): Promise<GroupPage> {
  const read = await api.page(membership, week)
  const [group, total, sprint, pieces] = await Promise.all([
    groupFrom(membership, read),
    weekFrom(membership, week, listOf(read.week)),
    sprintFrom(membership, { sprint: read.sprint ?? null, counts: listOf(read.counts) }),
    piecesFrom(membership, read.pieces),
  ])
  return { group, week: total, sprint, pieces }
}
