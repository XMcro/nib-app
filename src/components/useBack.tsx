import { useEffect, useState } from 'react'
import type { Item } from '../db/db'
import { shortcut } from '../lib/platform'
import { shownTitle } from '../lib/vault'
import type { Command } from './CommandPalette'

/** How many links followed one after another Back goes back along. */
const MOST = 20

/** A link followed, from the document open then to the one it went to. */
type Followed = { from: string; to: string }

/**
 * Back, after following a link (App's followLink): the documents left by
 * following links, this session, gone back to one at a time, each where it
 * was left (lib/places). Offered while the document open is the one the last
 * link went to; one opened any other way ends the way back. In Commands, with
 * ⌃⌘← and the Mac's Go → Back, and on touch a quiet button by the way to the
 * library, named for where it goes.
 */
export function useBack({ activeId, documents, open }: {
  activeId: string | null
  /** What can be gone back to: not what's gone since, nor what's in the trash. */
  documents: Item[]
  /** Opens a document, as the library does. */
  open: (id: string) => void
}) {
  const [followed, setFollowed] = useState<Followed[]>([])
  // Another document opened, not by the last link: the way back ends there.
  useEffect(() => setFollowed((now) => (now.length > 0 && now.at(-1)!.to !== activeId ? [] : now)), [activeId])

  const last = followed.at(-1)
  const to = last?.to === activeId ? documents.find((item) => item.id === last!.from) : undefined
  const title = to && shownTitle(to)

  /** Back, if there's somewhere to go back to: says whether there was. */
  function goBack(): boolean {
    if (!to) return false
    setFollowed((now) => now.slice(0, -1))
    open(to.id)
    return true
  }

  return {
    /** A link is being followed from the document `from`, open now, to `next`. */
    follow: (from: string, next: string) => setFollowed((now) => [...now, { from, to: next }].slice(-MOST)),
    goBack,
    commands: (): Command[] => (to ? [{ id: 'back', label: `Back to ${title}`, hint: shortcut('←', { control: true }), run: () => void goBack() }] : []),
    // Shown only to a coarse pointer, as Commands is: a keyboard has ⌃⌘←.
    button: to && (
      <button
        onClick={() => void goBack()}
        aria-label={`Back to ${title}`}
        className="nib-tap hidden cursor-pointer items-center gap-1 rounded-md py-1 pr-1.5 pl-1 text-[12px] text-muted hover:text-ink pointer-coarse:flex"
      >
        <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 14L4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </svg>
        {/* Beside the library's way back and the folder, on a phone: what fits of its name. */}
        <span className="max-w-[20vw] truncate">{title}</span>
      </button>
    ),
  }
}
