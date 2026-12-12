// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import * as items from '../db/items'
import { forgetPlace, keepPlace, placeOf } from './places'

const at = (anchor: number, scroll = 0, head = anchor) => ({ anchor, head, scroll })

beforeEach(() => localStorage.clear())

describe('where each document was left, on this device', () => {
  it('is a document’s own, and none for one with no id yet', () => {
    keepPlace('a', at(40, 1200))
    keepPlace('b', at(3, 0, 9))
    expect(placeOf('a')).toEqual(at(40, 1200))
    expect(placeOf('b')).toEqual(at(3, 0, 9))
    expect(placeOf('c')).toBeNull()
    expect(placeOf(null)).toBeNull()
  })

  it('goes when it’s forgotten', () => {
    keepPlace('a', at(40, 1200))
    forgetPlace('a')
    expect(placeOf('a')).toBeNull()
    expect(localStorage.getItem('nib-places')).toBe('{}')
  })

  it('is kept for three hundred documents, the ones longest left alone going first', () => {
    for (let n = 0; n < 300; n++) keepPlace(`doc-${n}`, at(n))
    keepPlace('doc-0', at(7))
    keepPlace('one more', at(1))
    expect(placeOf('doc-0')).toEqual(at(7))
    expect(placeOf('doc-1')).toBeNull()
    expect(placeOf('doc-2')).toEqual(at(2))
    expect(Object.keys(JSON.parse(localStorage.getItem('nib-places')!))).toHaveLength(300)
  })

  it('reads as none when what is stored is not one', () => {
    for (const stored of ['nonsense', '[]', '{"a":7}', '{"a":{"anchor":"1","head":1,"scroll":0}}', '{"a":{"anchor":-1,"head":1,"scroll":0}}', '{"a":{"anchor":1,"head":1}}']) {
      localStorage.setItem('nib-places', stored)
      expect(placeOf('a')).toBeNull()
    }
  })

  it('goes when the document is deleted for good, from the trash', async () => {
    await db.items.clear()
    const id = await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tides' }] }] })
    keepPlace(id, at(4, 0))
    await items.remove(id)
    // In the trash it's still where it was left, to be put back to.
    expect(placeOf(id)).toEqual(at(4, 0))
    await items.purge(id)
    expect(placeOf(id)).toBeNull()
  })
})
