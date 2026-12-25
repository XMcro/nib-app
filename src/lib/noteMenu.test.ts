import { describe, expect, it, vi } from 'vitest'
import type { Command } from '../components/CommandPalette'
import { noteMenu } from './noteMenu'

const command = (id: string, label = id, more: Partial<Command> = {}): Command => ({ id, label, run: vi.fn(), ...more })
const ids = (commands: Command[]) => noteMenu(commands, 'note').map((rows) => rows.map((row) => row.id))
const first = (commands: Command[]) => noteMenu(commands, 'note')[0][0]
const listed = (of: string[]) => first(of.map((id) => command(id))).opens?.map((row) => row.id)

const ADD = ['note-to-self', 'picture-link', 'attach', 'csv-insert']
const TOOLS = ['focus', 'goal', 'sprint', 'focus-sounds', 'style-check', 'notes-to-self']
const SHARE = ['share-draft', 'reader-notes', 'share-group', 'send-to-blog', 'submissions-here']
const EXPORTS = ['export-one', 'export-docx', 'export-pdf', 'export-html', 'export-fountain', 'export-fdx', 'save-as-audio', 'csv-export']
const MORE = ['duplicate', 'read-only', 'expiry', 'save-template', 'device-only', 'beside']
const ALONE = ['pin', 'folder', 'remind', 'find', 'read-aloud', 'read-stop', 'history', 'vault-lock', 'vault-unlock', 'archive', 'trash-this']

describe('the ••• menu', () => {
  it('has only what Commands offers, in its own order and groups, and none that’s empty', () => {
    expect(ids([command('trash-this'), command('new-note'), command('pin', 'Pin this'), command('find')])).toEqual([['pin', 'find'], ['trash-this']])
    expect(ids([])).toEqual([])
  })

  it('has the rest in lists of their own, in order, whatever order Commands has them in', () => {
    for (const list of [ADD, TOOLS, SHARE, EXPORTS, MORE]) expect(listed(list.toReversed())).toEqual(list)
    expect(ids([...ADD, ...TOOLS, ...SHARE, ...EXPORTS, ...MORE, ...ALONE].map((id) => command(id)))).toEqual([
      ['pin', 'folder', 'remind', 'find'],
      ['read-aloud', 'read-stop', 'add', 'tools'],
      ['share', 'export', 'history', 'more'],
      ['vault-lock', 'vault-unlock', 'archive', 'trash-this'],
    ])
  })

  it('has one alone in the menu itself, with no list to open for it', () => {
    expect(ids([command('focus', 'Focus mode'), command('share-draft', 'Share a draft…'), command('duplicate')])).toEqual([['focus'], ['share-draft', 'duplicate']])
  })

  it('has what ends focus mode or a note’s being read-only a press away, and what begins them in their lists', () => {
    expect(ids([command('focus', 'Leave focus mode'), command('goal'), command('sprint')])).toEqual([['focus', 'tools']])
    expect(listed(['focus', 'goal', 'sprint'])).toEqual(['focus', 'goal', 'sprint'])
    expect(ids([command('read-only', 'Allow editing'), command('duplicate'), command('expiry')])).toEqual([['read-only'], ['more']])
    expect(listed(['duplicate', 'read-only'])).toEqual(['duplicate', 'read-only'])
  })

  it('says what each does, and the other way for one already done', () => {
    const said = (label: string, id: string) => noteMenu([command(id, label)], 'page')[0][0]
    expect(said('Pin this', 'pin')).toMatchObject({ name: 'Pin', what: 'Keep it at the top of your pages.' })
    expect(said('Unpin this', 'pin')).toMatchObject({ name: 'Unpin', what: 'Let it go back to its place in your pages.' })
    expect(said('Move to the archive', 'archive')).toMatchObject({ name: 'Move to the archive', what: 'Put it away without deleting it.' })
    expect(said('Take out of the archive', 'archive')).toMatchObject({ name: 'Take out of the archive', what: 'Put it back with your pages.' })
    expect(said('Leave focus mode', 'focus')).toMatchObject({ name: 'Leave focus mode', what: 'Bring everything else back.' })
    expect(said('Change reminder…', 'remind')).toMatchObject({ name: 'Change reminder…', what: 'Pick another time, or take it off.' })
    expect(said('Stop checking style', 'style-check').what).toBe('Take its marks off your words.')
    expect(said('Change the goal…', 'goal').what).toBe('Change the words or the day, or take it off.')
    expect(said('Change expiry date…', 'expiry').what).toBe('Pick another day, or take it off.')
    expect(said('Sync to my other devices again', 'device-only').what).toBe('Put it on your other devices again.')
    expect(said('Close the document beside', 'beside').what).toBe('Give this one all the room.')
  })

  it('has the first few in a word, and a line only under what a name in the menu itself doesn’t say', () => {
    const all = [...ADD, ...TOOLS, ...SHARE, ...EXPORTS, ...MORE, ...ALONE].map((id) => command(id))
    const rows = noteMenu(all, 'note')
    expect(rows[0].map((row) => row.short)).toEqual(['Pin', 'Folder', 'Remind me', 'Find'])
    expect(first([command('pin', 'Unpin this'), command('remind', 'Change reminder…')])).toMatchObject({ short: 'Unpin' })
    expect(noteMenu([command('remind', 'Change reminder…')], 'note')[0][0].short).toBe('Reminder')
    expect(rows.slice(1).flat().filter((row) => row.short)).toEqual([])
    expect(rows.flat().filter((row) => !row.plain).map((row) => row.id)).toEqual(['add', 'tools', 'more'])
    // In a list, every one has its line; one alone in place of its list is as that list's row was.
    expect(rows.flat().flatMap((row) => row.opens ?? []).filter((row) => row.plain)).toEqual([])
    expect(['focus', 'duplicate', 'share-draft', 'export-one'].map((id) => first([command(id)]).plain)).toEqual([false, false, true, true])
  })

  it('has every row said, and pictured but for the formats, with Plus’s mark, the shortcut and what it runs as Commands has them', () => {
    const all = [...ADD, ...TOOLS, 'sprint-end', ...SHARE, ...EXPORTS, ...MORE, ...ALONE].map((id) => command(id, id, { badge: 'Plus', hint: '⌘F' }))
    const rows = noteMenu(all, 'note').flat()
    const every = rows.flatMap((row) => row.opens ?? [row])
    expect(every).toHaveLength(all.length)
    for (const row of every) {
      expect(row.name, row.id).toBeTruthy()
      expect(row.what, row.id).toMatch(/\.$/)
      if (!EXPORTS.includes(row.id)) expect(row.icon, row.id).toBeTruthy()
      expect(row).toMatchObject({ badge: 'Plus', hint: '⌘F', run: all.find((each) => each.id === row.id)!.run })
    }
    for (const row of rows) expect(row.icon, row.id).toBeTruthy()
  })

  it('says what a list has on one line, the first two of more than three', () => {
    const what = (of: string[]) => first(of.map((id) => command(id))).what
    expect(what(['picture-link', 'attach'])).toBe('A picture or a file.')
    expect(what(['picture-link', 'attach', 'csv-insert'])).toBe('A picture, a file or a table.')
    expect(what(ADD)).toBe('A note to self, a picture and more.')
    expect(what(['focus', 'goal', 'sprint'])).toBe('Focus mode, goals and sprints.')
    expect(what(TOOLS)).toBe('Focus mode, goals and more.')
    expect(what(MORE)).toBe('Duplicate, read-only and more.')
  })

  it('marks a list as Plus’s only where all of it is', () => {
    const plus = { badge: 'Plus' }
    expect(first([command('picture-link', '', plus), command('attach', '', plus)]).badge).toBe('Plus')
    expect(first([command('focus'), command('goal', '', plus)]).badge).toBeUndefined()
  })

  it('has one Export for all it exports as, which it names', () => {
    expect(first([command('export-one')])).toMatchObject({ id: 'export', name: 'Export', what: 'Save a copy as Markdown.', run: expect.any(Function) })
    const many = first([command('export-html'), command('export-one'), command('export-docx', 'Word', { badge: 'Plus' })])
    expect(many).toMatchObject({ id: 'export', name: 'Export…', what: 'Save a copy as Markdown, Word or HTML.' })
    expect(first(['export-one', 'export-docx', 'export-pdf', 'export-html', 'save-as-audio'].map((id) => command(id))).what).toBe('Save a copy as Word, PDF and more.')
    expect(many.opens!.map((row) => [row.name, row.badge])).toEqual([
      ['Markdown', undefined],
      ['Word', 'Plus'],
      ['HTML', undefined],
    ])
  })
})
