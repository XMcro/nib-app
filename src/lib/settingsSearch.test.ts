import { describe, expect, it } from 'vitest'
import { searchSettings, settingsIndex, type SettingsHas } from './settingsSearch'

const WEB: SettingsHas = { app: false, mac: false, touch: false, feedback: false, share: false, rate: false, winter: false, sync: true, voice: false, stamps: true }
const PHONE: SettingsHas = { app: true, mac: false, touch: true, feedback: true, share: true, rate: true, winter: false, sync: true, voice: true, stamps: true }
const MAC: SettingsHas = { app: true, mac: true, touch: false, feedback: true, share: true, rate: true, winter: false, sync: true, voice: true, stamps: true }
const names = (has: SettingsHas) => settingsIndex(has).map((entry) => entry.label)
const find = (has: SettingsHas, typed: string) => searchSettings(settingsIndex(has), typed).map((entry) => entry.label)

describe('the settings search finds', () => {
  it('only what this copy of Nib shows', () => {
    for (const appOnly of ['Goals', 'Privacy', 'Lock Nib', 'Backup to a folder', 'Your blog', 'Export as Word', 'Style check', 'Restore purchases']) {
      expect(names(WEB)).not.toContain(appOnly)
      expect(names(PHONE)).toContain(appOnly)
    }
    expect(names(MAC)).toContain('Open Nib at login')
    expect(names(PHONE)).not.toContain('Open Nib at login')
    expect(names(PHONE)).toContain('App icon')
    expect(names(MAC)).not.toContain('App icon')
    expect(names(WEB)).not.toContain('Send feedback')
    expect(names(PHONE)).toContain('Send feedback')
    expect(names(WEB)).not.toContain('Share Nib with a friend')
    expect(find(PHONE, 'invite')).toContain('Share Nib with a friend')
    expect(find(MAC, 'recommend')).toContain('Share Nib with a friend')
    expect(find(PHONE, 'free gift')).toContain('Share Nib with a friend')
    expect(names(WEB)).not.toContain('Rate Nib on the App Store')
    for (const typed of ['rate', 'review', 'stars', 'rating']) expect(find(PHONE, typed)).toContain('Rate Nib on the App Store')
    expect(find(MAC, 'write a review')).toContain('Rate Nib on the App Store')
    expect(names(PHONE)).not.toContain('Winter')
    expect(names({ ...PHONE, winter: true })).toContain('Winter')
  })

  it('each feature by its name and what it’s called elsewhere, in Features', () => {
    for (const has of [WEB, PHONE, MAC]) {
      expect(searchSettings(settingsIndex(has), 'features')[0]).toMatchObject({ label: 'Features', page: 'features', place: true })
      expect(find(has, 'manuscript')).toContain('Books')
      expect(find(has, 'script')).toContain('Screenplays')
      expect(find(has, 'checklist')).toContain('To-dos')
      expect(find(has, 'tasks')).toContain('To-dos')
    }
  })

  it('the reminder before a voice note only where one can be made', () => {
    expect(find(PHONE, 'recording')).toContain('Before you record')
    expect(find(MAC, 'meeting')).toContain('Before you record')
    expect(names({ ...PHONE, voice: false, stamps: true })).not.toContain('Before you record')
    expect(names(WEB)).not.toContain('Before you record')
  })

  // Found in the audit of 25 November: with sync off, Sync shows neither, and a search for them landed on its heading.
  it('Sync now and Sync only when I ask only with sync on', () => {
    for (const has of [WEB, PHONE, MAC]) {
      expect(names({ ...has, sync: false })).not.toContain('Sync now')
      expect(names({ ...has, sync: false })).not.toContain('Sync only when I ask')
      expect(names({ ...has, sync: false })).toContain('Sync code')
      expect(names(has)).toEqual(expect.arrayContaining(['Sync now', 'Sync only when I ask']))
    }
  })

  // "inbox", a reason to have Plus, and "turn off sync" found nothing (the audit of 2026-12-12).
  it('what Sync has with it on: the inbox, signed sync, and the ways to change or end it', () => {
    const typed: [string, string][] = [
      ['inbox', 'Inbox'],
      ['signed', 'Require signed sync'],
      ['turn off sync', 'Turn off sync on this device'],
      ['delete', 'Delete everything on the server'],
      ['fetch again', 'Fetch everything again'],
      ['change code', 'Change the sync code'],
    ]
    for (const [words, label] of typed) {
      expect(find(PHONE, words)).toContain(label)
      expect(find({ ...PHONE, sync: false }, words)).not.toContain(label)
      expect(searchSettings(settingsIndex(PHONE), words).find((entry) => entry.label === label)?.page).toBe('sync')
    }
    // A new code is made only in the app.
    expect(names(WEB)).not.toContain('Change the sync code')
    expect(find(WEB, 'inbox')).toContain('Inbox')
  })

  // The audit of 12 December (U13): a switch for them, in Goals, where the rewards are: the app's.
  it('the day’s coins and pack coming up by themselves, in Goals, only in the app', () => {
    const label = 'Today’s coins and pack as Nib opens'
    for (const typed of ['coins', 'pack', 'stamps', 'rewards', 'pop up']) expect(find(PHONE, typed)).toContain(label)
    expect(searchSettings(settingsIndex(MAC), 'coins').find((entry) => entry.label === label)?.page).toBe('goals')
    expect(names(WEB)).not.toContain(label)
  })

  // Stamps (lib/features): the switch is found in the app, on or off; what's only there with stamps on, only then.
  it('Stamps in Features in the app, and the pack’s reminder and the day’s cards only with stamps on', () => {
    const off = { ...PHONE, stamps: false }
    expect(searchSettings(settingsIndex(off), 'stamps')[0]).toMatchObject({ label: 'Stamps', page: 'features' })
    expect(find(off, 'stampbook')).toEqual(['Stamps'])
    expect(names(off)).not.toContain('Daily reminder')
    expect(names(off)).not.toContain('Today’s coins and pack as Nib opens')
    expect(names(off)).toContain('Invitations to write')
    expect(names(PHONE)).toContain('Daily reminder')
    expect(names(PHONE)).toContain('Today’s coins and pack as Nib opens')
    expect(names(WEB)).not.toContain('Stamps')
  })

  // Every feature a switch (lib/features): each found in Features by what a writer would call it, where this copy has it.
  it('each feature’s switch in Features, and its own rows only while it’s on', () => {
    for (const [typed, label] of [['voice', 'Voice notes'], ['sprint', 'Sprints and goals'], ['tabs', 'Tabs and side by side'], ['wordpress', 'Your blog'], ['streak', 'Daily goal'], ['rain', 'Focus sounds']] as const) {
      expect(searchSettings(settingsIndex(PHONE), typed).some((found) => found.label === label && found.page === 'features'), typed).toBe(true)
    }
    // A browser has no switch for what only the app has.
    for (const label of ['Voice notes', 'Sprints and goals', 'Writing groups', 'Your blog']) expect(settingsIndex(WEB).some((entry) => entry.page === 'features' && entry.label === label), label).toBe(false)
    // And From Nib's two, the ribbon and the letters, which were Writing's and Help & about's (the owner's word on build 76).
    expect(settingsIndex(WEB).filter((entry) => entry.page === 'features' && !entry.place).map((entry) => entry.label)).toEqual(['Books', 'Screenplays', 'To-dos', 'Templates', 'Inkwell', 'Notes to self', 'A ribbon on new notes', 'A letter when Nib updates'])
    // Inkwell's switch is Features' alone: Help & about showed the same one again (the owner's word on build 77).
    for (const has of [PHONE, WEB]) expect(searchSettings(settingsIndex(has), 'inkwell').filter((found) => found.label === 'Inkwell').map((found) => found.page)).toEqual(['features'])
    expect(searchSettings(settingsIndex(PHONE), 'buddy').some((found) => found.label === 'Inkwell' && found.page === 'features')).toBe(true)
    for (const [typed, label] of [['ribbon', 'A ribbon on new notes'], ['mailbox', 'A letter when Nib updates']] as const) {
      expect(searchSettings(settingsIndex(PHONE), typed).filter((found) => found.label === label).map((found) => found.page), typed).toEqual(['features'])
    }

    const off = { ...PHONE, off: ['dailyGoal', 'styleCheck', 'groups', 'blog'] as const }
    for (const label of ['Daily goal', 'Your year', 'Books and folders']) expect(settingsIndex(off).some((entry) => entry.page === 'goals' && entry.label === label), label).toBe(false)
    expect(settingsIndex(off).some((entry) => entry.page === 'writing' && entry.label === 'Style check')).toBe(false)
    expect(settingsIndex(off).some((entry) => entry.page === 'data' && ['Your blog', 'Writing groups'].includes(entry.label))).toBe(false)
    expect(settingsIndex(PHONE).some((entry) => entry.page === 'data' && entry.label === 'Writing groups')).toBe(true)
    // The Mac has no invitations (lib/invitationSwitch), and no Goals at all with nothing in it.
    expect(names(MAC)).not.toContain('Invitations to write')
    expect(names({ ...MAC, goals: false })).not.toContain('Goals')
  })

  it('nothing for nothing typed', () => {
    expect(find(PHONE, '')).toEqual([])
    expect(find(PHONE, '   ')).toEqual([])
  })

  it('a place first, then names that start with what’s typed', () => {
    const found = find(PHONE, 'sync')
    expect(found[0]).toBe('Sync & backup')
    expect(found.slice(1, 5)).toEqual(['Sync', 'Sync code', 'Sync now', 'Sync only when I ask'])
  })

  it('by the other words someone might use, and every word typed', () => {
    expect(find(PHONE, 'face id')).toEqual(['Lock Nib'])
    expect(find(PHONE, 'bear')).toEqual(['Import notes'])
    expect(find(PHONE, 'typewriter')).toContain('Keep the line I’m writing mid-screen, always')
    expect(find(PHONE, 'dark')).toEqual(expect.arrayContaining(['Dark', 'Gruvbox Dark']))
    expect(find(PHONE, 'export word')[0]).toBe('Export as Word')
  })

  it('whose copyright Nib is, by the name or by asking', () => {
    for (const has of [WEB, PHONE, MAC]) {
      expect(find(has, 'copyright')).toEqual(['Copyright'])
      expect(find(has, 'andrew neitsch')).toEqual(['Copyright'])
      expect(find(has, 'who makes nib')).toEqual(['Copyright'])
    }
  })

  it('without minding case, accents or a curly apostrophe', () => {
    expect(find(PHONE, 'CLICHES')).toEqual(['Clichés'])
    expect(find(PHONE, "i'm writing")).toContain('Keep the line I’m writing mid-screen, always')
  })

  it('where each is: every page it names is one Settings has', () => {
    const pages = new Set(['look', 'writing', 'features', 'goals', 'billing', 'backup', 'data', 'privacy', 'help', 'sync', 'voices'])
    for (const entry of settingsIndex(MAC)) expect(pages.has(entry.page), entry.label).toBe(true)
  })
})
