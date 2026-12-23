import { useState } from 'react'
import type { JSONContent } from '@tiptap/react'
import type { Revision } from '../db/db'
import { describeLength } from '../lib/stats'
import { plainText } from '../lib/text'
import { momentOf } from '../lib/time'
import { Comparison } from './Comparison'

/**
 * A document's versions, newest first, every one of them: a writer's own
 * drafts, to read and restore whole, with Nib Plus or without. One opened is
 * compared with the text as it is now, with Plus; without it, it's shown as
 * it was.
 */

const COMPARE_PLUS = 'Comparing a version with the text as it is now, and bringing back one paragraph of it, are part of Nib Plus. Reading an earlier version and restoring it whole are free.'

export function HistoryPanel({
  revisions,
  times = revisions.map((revision) => revision.createdAt),
  onMore,
  now,
  version,
  onBack,
  onRestore,
  onBringBack,
  onPlus,
  compares,
  readOnly,
}: {
  /** The newest, as many as have been read: the rest are read as the list is scrolled to its end (lib/useHistory). */
  revisions: Revision[]
  /** When every version was made, newest first. */
  times?: number[]
  /** The list has been scrolled to the end of those read. */
  onMore?: () => void
  /** The document's text as stored, which a version is compared with. The newest version, if not given. */
  now?: JSONContent
  /** The document's version as stored: the version a save here made at it is the current one (Revision `version`). */
  version?: number
  onBack: () => void
  onRestore: (revision: Revision) => void
  /** One paragraph of `revision` brought back: the text to store, worked out from `basis`, the text it was compared with. */
  onBringBack: (revision: Revision, basis: JSONContent, body: JSONContent) => void
  /** Comparing asked for without it: Plus, saying why. */
  onPlus: (reason: string) => void
  /** Plus's features are open: a version opened is compared with now. */
  compares: boolean
  readOnly?: boolean
}) {
  const [comparing, setComparing] = useState<string | null>(null)
  // The current is the one a save here made at the version as stored, first, wherever its time puts it: one from a
  // device whose clock ran fast is stamped ahead of it, and sat on top as "Current", which can't be opened. With
  // none, as after another device's edit, it's the newest.
  const current = version === undefined ? -1 : revisions.findIndex((revision) => revision.version === version)
  const ordered = current > 0 ? [revisions[current], ...revisions.slice(0, current), ...revisions.slice(current + 1)] : revisions
  const shown = ordered
  const compared = shown.find((revision, index) => index > 0 && revision.id === comparing)

  if (compared) {
    const basis = now ?? ordered[0].body
    return (
      <Comparison
        then={compared.body}
        now={basis}
        at={compared.createdAt}
        onBack={() => setComparing(null)}
        onRestore={() => onRestore(compared)}
        onBringBack={(body) => onBringBack(compared, basis, body)}
        readOnly={readOnly}
        plain={!compares}
        onPlus={() => onPlus(COMPARE_PLUS)}
      />
    )
  }

  return (
    <div
      onScroll={(event) => {
        const box = event.currentTarget
        if (revisions.length < times.length && box.scrollHeight - box.scrollTop - box.clientHeight < 600) onMore?.()
      }}
      className="nib-swap flex flex-1 flex-col overflow-y-auto"
    >
      {/* Room above Back on touch, inside what scrolls, for a finger's 44 points (the audit of 2026-11-29). */}
      <div className="flex items-center justify-between px-4 pb-2 pointer-coarse:pt-[13px]">
        <button onClick={onBack} className="nib-tap cursor-pointer text-[11px] text-muted hover:text-ink">
          ← Back
        </button>
        <span className="text-[11px] text-muted">History</span>
      </div>

      {revisions.length === 0 ? (
        <div className="px-4 py-[22px] text-[12px] text-muted">
          No earlier versions yet. Nib keeps them as you write.
        </div>
      ) : (
        <div className="flex flex-col gap-px px-2">
          <ol aria-label="Versions" className="flex flex-col gap-px">
            {shown.map((revision, index) => {
              const when = (
                <>
                  {/* Its day and time: "last week" was twenty saves alike (the audit of 2026-12-12). */}
                  <div className="text-[13px] leading-[1.35]">{index === 0 ? 'Current' : momentOf(revision.createdAt)}</div>
                  <div className="mt-[3px] text-[11px] text-muted">{describeLength(plainText(revision.body))}</div>
                </>
              )
              return (
                <li key={revision.id} className="shrink-0">
                  {/* The text on screen: nothing to compare it with. */}
                  {index === 0 ? (
                    <div className="px-2 py-[9px]">{when}</div>
                  ) : (
                    <button
                      onClick={() => setComparing(revision.id)}
                      className="block w-full cursor-pointer rounded-md px-2 py-[9px] text-left hover:bg-item-hover"
                    >
                      {when}
                    </button>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </div>
  )
}
