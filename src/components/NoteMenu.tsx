import { useState, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import type { Kind } from '../db/db'
import { noteMenu, type MenuIcon, type MenuRow } from '../lib/noteMenu'
import { shortcut, showsShortcuts } from '../lib/platform'
import type { Command } from './CommandPalette'
import { DropList, DropRow, DropTile, DropTiles, type DropAt } from './DropList'

/** How wide the menu is where it drops from a button or a pointer. */
export const MENU_WIDTH = 320

/** Three dots, in a row: a note's or page's own menu, over it and on its card. */
export function Dots() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <circle cx="3" cy="8" r="1.35" />
      <circle cx="8" cy="8" r="1.35" />
      <circle cx="13" cy="8" r="1.35" />
    </svg>
  )
}

/**
 * A note's or page's ··· menu (lib/noteMenu): what can be done with it, the
 * most wanted side by side at its top, then a row for each of the rest. Over
 * the open one, its last row is Commands, all of them (`onAll`); a card's has
 * none, as Commands are the open one's. A row that opens a list opens it in the
 * same place, and back.
 */
export function NoteMenu({ at, kind, title, commands, onAll, onClose }: { at: DropAt; kind: Kind; title: string; commands: Command[]; onAll?: () => void; onClose: () => void }) {
  // The list open, by the row that opens it, or the one come back from. A key pressed there goes on from the list's first
  // row, and back to its row; pressed by a pointer, the menu itself has the keyboard, as when it opened: a row given it
  // was drawn with a ring round it on a phone (the check of 23 December).
  const [{ list, from, keyed }, setPlace] = useState<{ list?: string; from?: string; keyed?: boolean }>({})
  const go = (event: MouseEvent<HTMLElement>, place: { list?: string; from?: string }) => {
    const keyed = event.detail === 0
    if (!keyed) event.currentTarget.closest<HTMLElement>('[role="dialog"]')?.focus()
    setPlace({ ...place, keyed })
  }
  const groups = noteMenu(commands, kind)
  const open = groups.flat().find((row) => row.id === list && row.opens)
  // Gone first, handing the keyboard back to its button (Sheet useFocusBack): what's run may take that with it, as a card trashed does.
  const done = (run?: () => void) => {
    flushSync(onClose)
    run?.()
  }
  // One on its own would be a button as wide as the menu: it's a row.
  const tiles = !open && groups[0]?.length > 1 && groups[0].every((one) => one.short) ? groups[0] : []
  const listing = open ? [open.opens!] : tiles.length ? groups.slice(1) : groups
  let i = tiles.length ? 1 : 0
  const row = ({ id, name, what, plain, icon, badge, hint, run, opens }: MenuRow, first: boolean) => (
    <DropRow
      key={id}
      data-row={id}
      i={i++}
      icon={icon && ICONS[icon]}
      name={name}
      what={plain ? undefined : what}
      // Still there to a pointer resting on it, and to a screen reader.
      title={plain ? what : undefined}
      first={first}
      autoFocus={keyed && (open ? i === 1 : id === from)}
      onClick={(event) => (opens ? go(event, { list: id }) : done(run))}
    >
      {badge && <span className="shrink-0 text-[10.5px] text-muted">{badge}</span>}
      {hint && showsShortcuts && <span className="shrink-0 font-mono text-[11px] text-muted touch-only:hidden">{hint}</span>}
      {opens && <Chevron />}
    </DropRow>
  )
  const listed = open?.name.replace('…', '')
  return (
    <DropList
      at={at}
      label={listed ?? `${kind === 'note' ? 'Note' : 'Page'} menu`}
      width={MENU_WIDTH}
      onClose={onClose}
      heading={
        open ? (
          <button onClick={(event) => go(event, { from: open.id })} className="nib-tap flex w-full cursor-pointer items-center gap-1 text-left hover:text-ink">
            <span className="rotate-180">
              <Chevron />
            </span>
            {open.id === 'export' ? 'Export as' : listed}
          </button>
        ) : (
          title
        )
      }
    >
      {tiles.length > 0 && (
        <DropTiles>
          {tiles.map(({ id, name, short, what, icon, hint, run }) => (
            <DropTile key={id} data-row={id} icon={ICONS[icon!]} name={name} short={short!} title={hint && showsShortcuts ? `${what} ${hint}` : what} onClick={() => done(run)} />
          ))}
        </DropTiles>
      )}
      {listing.map((group, at) => group.map((one, place) => row(one, at > 0 && place === 0)))}
      {onAll && !open && row({ id: 'all', name: 'All commands', what: 'Search everything Nib can do.', plain: true, icon: 'all', hint: shortcut('K'), run: onAll }, true)}
    </DropList>
  )
}

const Chevron = () => (
  <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted">
    <path d="M9 6l6 6-6 6" />
  </svg>
)

const drawn = (shapes: ReactNode) => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {shapes}
  </svg>
)

const ICONS: Record<MenuIcon, ReactNode> = {
  // The cards' own pin (Library PinIcon), at this size.
  pin: drawn(<path d="M8.5 3.5h7M9.5 3.5V9c0 2.6-1.4 4-3.2 4.7h11.4C15.9 13 14.5 11.6 14.5 9V3.5M12 13.7V21" />),
  folder: drawn(<path d="M3.5 7.5V6A1.5 1.5 0 0 1 5 4.5h4.2l2 2.5H19a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V7.5" />),
  bell: drawn(
    <>
      <path d="M6 16.5c1.2-1.4 1.5-3 1.5-6a4.5 4.5 0 0 1 9 0c0 3 .3 4.6 1.5 6z" />
      <path d="M10 19.5a2.2 2.2 0 0 0 4 0" />
    </>,
  ),
  find: drawn(
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
    </>,
  ),
  speaker: drawn(
    <>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
    </>,
  ),
  focus: drawn(
    <>
      <path d="M4 8.5V5.5A1.5 1.5 0 0 1 5.5 4h3M15.5 4h3A1.5 1.5 0 0 1 20 5.5v3M20 15.5v3a1.5 1.5 0 0 1-1.5 1.5h-3M8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3" />
      <path d="M8.5 10.5h7M8.5 13.5h4.5" />
    </>,
  ),
  share: drawn(<path d="M12 14.5V3.5M8 7l4-3.5L16 7M7 11H5.5v9h13v-9H17" />),
  export: drawn(<path d="M12 3.5v11M8 11l4 3.5 4-3.5M5 16.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-2.5" />),
  history: drawn(
    <>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5L4.5 8.8M4.5 4.5v4.3h4.3" />
      <path d="M12 8v4.3l3 1.8" />
    </>,
  ),
  copy: drawn(
    <>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="1.8" />
      <path d="M15.5 8.5V5.8A1.8 1.8 0 0 0 13.7 4H5.8A1.8 1.8 0 0 0 4 5.8v7.9a1.8 1.8 0 0 0 1.8 1.8h2.7" />
    </>,
  ),
  lock: drawn(
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="1.8" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>,
  ),
  pen: drawn(<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16zM13.5 6.5l4 4" />),
  all: drawn(
    <>
      <path d="M4 6.5h16M4 11.5h8M4 16.5h6" />
      <circle cx="16" cy="15.5" r="3" />
      <path d="M18.2 17.7l2.3 2.3" />
    </>,
  ),
  add: drawn(<path d="M12 5v14M5 12h14" />),
  note: drawn(
    <>
      <path d="M5 4.5h14v9.5l-5.5 5.5H5z" />
      <path d="M19 14h-5.5v5.5M8.5 9h7M8.5 12.5h3.5" />
    </>,
  ),
  picture: drawn(
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="1.8" />
      <circle cx="8.5" cy="9.5" r="1.6" />
      <path d="M4 17.5l5-4.5 3.5 3 3.5-3.5 4.5 4" />
    </>,
  ),
  clip: drawn(<path d="M18.5 11l-7 7a4.2 4.2 0 0 1-6-6l7.5-7.5a2.9 2.9 0 0 1 4.1 4.1L9.8 16a1.5 1.5 0 0 1-2.2-2.1l6.4-6.4" />),
  table: drawn(
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="1.5" />
      <path d="M3.5 9.7h17M3.5 14.3h17M10 9.7V19" />
    </>,
  ),
  tools: drawn(<path d="M4 7.5h9M17.5 7.5H20M4 16.5h2.5M11 16.5h9M15.2 5.2v4.6M8.8 14.2v4.6" />),
  goal: drawn(
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.6" />
    </>,
  ),
  clock: drawn(
    <>
      <circle cx="12" cy="13.5" r="7" />
      <path d="M12 10v3.5l2.3 1.6M10 3.5h4" />
    </>,
  ),
  sounds: drawn(<path d="M4 10.5v3M8 7.5v9M12 4.5v15M16 8.5v7M20 10.5v3" />),
  style: drawn(<path d="M4.5 16.5L8.7 6l4.2 10.5M6 13h5.4M14 17.5l2.3 2.5 4.2-5.5" />),
  list: drawn(<path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.3 6.5h.01M4.3 12h.01M4.3 17.5h.01" />),
  readers: drawn(<path d="M5.5 5h13A1.5 1.5 0 0 1 20 6.5v8a1.5 1.5 0 0 1-1.5 1.5H12l-4.5 3.8V16h-2A1.5 1.5 0 0 1 4 14.5v-8A1.5 1.5 0 0 1 5.5 5zM8 9h8M8 12h5" />),
  group: drawn(
    <>
      <circle cx="9" cy="9" r="3" />
      <path d="M3.5 18.5c.4-3 2.6-4.5 5.5-4.5s5.1 1.5 5.5 4.5M15.5 6.3a3 3 0 0 1 0 5.4M17 14.3c2 .5 3.2 2 3.5 4.2" />
    </>,
  ),
  blog: drawn(
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M4 12h16M12 4c5 5 5 11 0 16M12 4c-5 5-5 11 0 16" />
    </>,
  ),
  sent: drawn(<path d="M20 4.5L3.5 10.8l6.3 3.4 3.4 6.3zM9.8 14.2L20 4.5" />),
  more: drawn(
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" />
    </>,
  ),
  calendar: drawn(
    <>
      <rect x="4" y="5.5" width="16" height="14" rx="1.8" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>,
  ),
  template: drawn(
    <>
      <path d="M6.5 3.5h11v17h-11z" strokeDasharray="2.6 2.4" />
      <path d="M9.5 8.5h5M9.5 12h5" />
    </>,
  ),
  device: drawn(
    <>
      <rect x="7" y="3.5" width="10" height="17" rx="2.2" />
      <path d="M11 17.5h2" />
    </>,
  ),
  beside: drawn(
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="1.8" />
      <path d="M12 5v14M15 9.5h2.5M15 12.5h2.5" />
    </>,
  ),
  archive: drawn(
    <>
      <rect x="3.5" y="4.5" width="17" height="4.5" rx="1" />
      <path d="M5 9v9a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 18V9M10 12.5h4" />
    </>,
  ),
  trash: drawn(<path d="M4 6.5h16M9 6.5V4.5h6v2M6 6.5l.8 12a1.5 1.5 0 0 0 1.5 1.5h7.4a1.5 1.5 0 0 0 1.5-1.5l.8-12M10 10.5v5.5M14 10.5v5.5" />),
}
