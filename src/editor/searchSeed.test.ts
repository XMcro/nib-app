// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { JSONContent } from '@tiptap/react'
import type { Item, Kind } from '../db/db'
import { seedOf } from './searchSeed'

const para = (text: string): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const written = (kind: Kind, ...content: JSONContent[]): Item => ({ id: 'a', kind, body: { type: 'doc', content }, version: 1, createdAt: 1, updatedAt: 1 })
const note = (...lines: string[]) => written('note', ...lines.map(para))
// A library search finds: its bar opens without Replace.
const plain = { caseSensitive: false, wholeWord: false, regex: false, find: true }

describe('where a document opened from a search lands', () => {
  it('on the first match after its title, with what was typed in the find bar, counted as the bar counts', () => {
    expect(seedOf(note('The lamp', 'Nothing yet.', 'A LAMP, and a lamp.'), 'lamp')).toEqual({ words: 'lamp', ...plain, index: 1 })
    expect(seedOf(note('Title', 'out at dusk', 'a dark night'), 'dark night')).toEqual({ words: 'dark night', ...plain, index: 0 })
  })

  it('on the words as the text has them there, where the bar wouldn’t find what was typed', () => {
    expect(seedOf(note('Title', 'Le café', 'a cafe'), 'cafe')).toEqual({ words: 'café', ...plain, index: 0 })
    expect(seedOf(note('Title', 'She said don’t.'), "don't")).toEqual({ words: 'don’t', ...plain, index: 0 })
    expect(seedOf(note('Title', 'the night was dark'), 'dark night')).toEqual({ words: 'night', ...plain, index: 0 })
  })

  it('on the title, found there alone', () => {
    expect(seedOf(note('The lamp', 'Lit at dusk.'), 'lamp')).toEqual({ words: 'lamp', ...plain, index: 0 })
  })

  it('in a page as its editor holds it: a heading, a list and a table each counted in their place', () => {
    const page = written(
      'page',
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Mara' }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [para('not her')] }] },
      { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [para('Mara again')] }] }] },
    )
    expect(seedOf(page, 'mara')).toEqual({ words: 'mara', ...plain, index: 1 })
  })

  it('with what was typed, at the first, where the bar can’t see where it was found', () => {
    const linked = written('note', para('Title'), { type: 'paragraph', content: [{ type: 'noteLink', attrs: { id: 'x', title: 'Paris' } }] })
    expect(seedOf(linked, 'paris')).toEqual({ words: 'paris', ...plain, index: 0 })
  })
})
