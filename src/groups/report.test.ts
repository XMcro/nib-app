import { describe, expect, it } from 'vitest'
import { report, REPORT_TO } from './report'

/** A piece or a comment in a writing group reported to Nib, as a mail from the writer's own mail app. */

const body = (href: string) => decodeURIComponent(new URL(href).searchParams.get('body')!)

describe('a report', () => {
  it('goes to Nib’s support address, saying which group and which member, so Nib can act on it', () => {
    const { href, text } = report({ what: 'comment', name: 'Ben', group: 'G'.repeat(22), member: 'b'.repeat(32) })
    expect(href.startsWith(`mailto:${REPORT_TO}?`)).toBe(true)
    expect(new URL(href).searchParams.get('subject')).toBe('Report in a writing group')
    expect(body(href)).toBe(text)
    expect(text).toContain('A comment in a writing group, by Ben.')
    expect(text).toContain(`Group: ${'G'.repeat(22)}`)
    expect(text).toContain(`Member: ${'b'.repeat(32)}`)
    expect(text).not.toContain('What it says')
    expect(text.endsWith('What’s wrong with it:\n')).toBe(true)
  })

  it('carries what it says only when the writer chooses, a long piece cut short', () => {
    expect(report({ what: 'comment', name: 'Ben', group: 'g', member: 'm', says: 'something unkind' }).text).toContain('What it says:\nsomething unkind')
    const long = report({ what: 'piece', name: 'Ben', group: 'g', member: 'm', says: 'word '.repeat(2000) }).text
    expect(long).toContain('A piece shared in a writing group, by Ben.')
    expect(long.length).toBeLessThan(3300)
    expect(long).toContain('…')
  })
})

// The second check of the 29 November fixes: a piece cut in the middle of an emoji, or one made with half of one in
// it, made the mail's link impossible to write, and Report took the whole app to its error screen.
describe('a report of words that aren’t well-formed', () => {
  it('is still a mail that can be opened, the broken character put right', () => {
    const says = `${'a'.repeat(2999)}😀 and the rest`
    const cut = report({ what: 'piece', name: 'Ben', group: 'g', member: 'm', says })
    expect(decodeURIComponent(cut.href)).toContain(`${'a'.repeat(2999)}\uFFFD…`)
    const lone = report({ what: 'comment', name: 'Be\uD83Dn', group: 'g', member: 'm', says: 'half \uDE00 of one' })
    expect(decodeURIComponent(lone.href)).toContain('half \uFFFD of one')
    expect(lone.text).toContain('Be\uFFFDn')
    // And one that's whole is left as it is.
    expect(report({ what: 'piece', name: 'Ben', group: 'g', member: 'm', says: 'well 😀 formed' }).text).toContain('well 😀 formed')
  })
})
