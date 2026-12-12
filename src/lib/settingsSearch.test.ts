import { describe, expect, it } from 'vitest'
import { searchSettings, settingsIndex, type SettingsHas } from './settingsSearch'

const WEB: SettingsHas = { app: false, mac: false, touch: false, feedback: false, share: false, rate: false, winter: false, sync: true, voice: false }
const PHONE: SettingsHas = { app: true, mac: false, touch: true, feedback: true, share: true, rate: true, winter: false, sync: true, voice: true }
const MAC: SettingsHas = { app: true, mac: true, touch: false, feedback: true, share: true, rate: true, winter: false, sync: true, voice: true }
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

  it('the reminder before a voice note only where one can be made', () => {
    expect(find(PHONE, 'recording')).toContain('Before you record')
    expect(find(MAC, 'meeting')).toContain('Before you record')
    expect(names({ ...PHONE, voice: false })).not.toContain('Before you record')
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

  it('nothing for nothing typed', () => {
    expect(find(PHONE, '')).toEqual([])
    expect(find(PHONE, '   ')).toEqual([])
  })

  it('a place first, then names that start with what’s typed', () => {
    const found = find(PHONE, 'sync')
    expect(found[0]).toBe('Sync & backup')
    expect(found.slice(1)).toEqual(['Sync', 'Sync code', 'Sync now', 'Sync only when I ask'])
  })

  it('by the other words someone might use, and every word typed', () => {
    expect(find(PHONE, 'face id')).toEqual(['Lock Nib'])
    expect(find(PHONE, 'bear')).toEqual(['Import notes'])
    expect(find(PHONE, 'typewriter')).toContain('Keep the line I’m writing mid-screen, always')
    expect(find(PHONE, 'dark')).toEqual(expect.arrayContaining(['Dark', 'Gruvbox Dark']))
    expect(find(PHONE, 'export word')[0]).toBe('Export as Word')
  })

  it('without minding case, accents or a curly apostrophe', () => {
    expect(find(PHONE, 'CLICHES')).toEqual(['Clichés'])
    expect(find(PHONE, "i'm writing")).toContain('Keep the line I’m writing mid-screen, always')
  })

  it('where each is: every page it names is one Settings has', () => {
    const pages = new Set(['look', 'writing', 'goals', 'billing', 'backup', 'data', 'privacy', 'help', 'sync', 'voices'])
    for (const entry of settingsIndex(MAC)) expect(pages.has(entry.page), entry.label).toBe(true)
  })
})
