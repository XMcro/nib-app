/** Where a report goes: Nib's support address, as a shared draft's report does (reader/page). */
export const REPORT_TO = 'support@nibprivacy.com'
/** As much of what's reported as a report carries. */
const MOST = 3000

/**
 * A piece or a comment in a writing group reported to Nib, as a mail the writer sends from their own mail app (`href`),
 * or copies (`text`): which group and which member, by the ids Nib's server knows them by, so that the group can be
 * shut (worker/groups GROUPS_BLOCKED); and what it says only if the writer chooses to send it, since the server can't
 * read it.
 */
/** Words as they can be put in a link: half of a character that takes two (an emoji cut through, or one sealed that way) made the mark for a broken one. */
const whole = (text: string) => text.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, (found) => (found.length === 2 ? found : '\uFFFD'))

export function report({ what, name, group, member, says }: { what: 'piece' | 'comment'; name: string; group: string; member: string; says?: string }) {
  const lines = [`${what === 'piece' ? 'A piece shared' : 'A comment'} in a writing group, by ${name}.`, `Group: ${group}`, `Member: ${member}`]
  if (says !== undefined) lines.push('', 'What it says:', says.length > MOST ? `${says.slice(0, MOST)}…` : says)
  lines.push('', 'What’s wrong with it:', '')
  const text = whole(lines.join('\n'))
  return { text, href: `mailto:${REPORT_TO}?subject=${encodeURIComponent('Report in a writing group')}&body=${encodeURIComponent(text)}` }
}

/** The writer's mail app opened on a report (`report`'s `href`): the app hands a mail link to the system, as it does any link out. */
export function openMail(href: string) {
  window.location.href = href
}
