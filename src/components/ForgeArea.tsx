import type { CSSProperties } from 'react'
import { starCoins, type forgeOf } from '../lib/market'
import { bookStamp } from '../lib/rewards'
import { BOOK, RARITIES, RARITY_INKS, RARITY_NAMES } from '../lib/stampbook'
import { StampArt } from './StampArt'

/** Stars as ★, said as words. */
function Stars({ n }: { n: number }) {
  return (
    <>
      <span aria-hidden>{'★'.repeat(n)}</span>
      <span className="sr-only">{n === 1 ? '1 star' : `${n} stars`}</span>
    </>
  )
}
const repeats = (n: number) => (n === 1 ? '1 repeat' : `${n} repeats`)
const rank = (no: number) => RARITIES.indexOf(BOOK[no - 1].rarity)

/**
 * The market's Forge: each stamp a star could go on (lib/market forgeOf),
 * those with the repeats for their next star first, the rarest leading, then
 * the rest by how near they are. Forging takes the repeats, gives the stamp
 * its next look (components/StampArt) and pays its coins (starCoins).
 */
export function ForgeArea({ all, today, behind, onForge }: { all: ReturnType<typeof forgeOf>; today: string; behind: boolean; onForge: (no: number) => void }) {
  const ready = all.filter(({ spare, need }) => spare >= need).sort((a, b) => rank(b.no) - rank(a.no) || a.no - b.no)
  const near = all.filter(({ spare, need }) => spare < need).sort((a, b) => b.spare / b.need - a.spare / a.need || rank(b.no) - rank(a.no) || a.no - b.no)
  const row = ({ no, stars: had, spare, need }: (typeof all)[number], i: number) => {
    const entry = BOOK[no - 1]
    const ok = spare >= need
    const coins = starCoins(no, need)
    return (
      <li key={no} className={`nib-repeat flex items-center gap-3 ${ok ? 'nib-forge-ready' : ''}`} style={{ '--i': i } as CSSProperties}>
        <span className="nib-stamp shrink-0">
          <StampArt stamp={bookStamp(no, today)} width={34} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px]">
            {entry.name}
            {had > 0 && (
              <span className="ml-1 text-[11px] text-[#a77e08] dark:text-[#c99a1e]">
                <span className="sr-only">, </span>
                <Stars n={had} />
              </span>
            )}
          </span>
          <span className="block text-[11px] text-muted">
            <span style={{ color: entry.rarity === 'common' ? undefined : `color-mix(in srgb, ${RARITY_INKS[entry.rarity]} 65%, var(--color-ink))` }}>{RARITY_NAMES[entry.rarity]}</span>
            {ok ? ` · ${repeats(need)} for ` : ` · ${spare} of ${repeats(need)} for `}
            <Stars n={had + 1} />
            {ok && ` · +${coins.toLocaleString()}`}
          </span>
          <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-item-hover">
            <span className={`block h-full rounded-full ${ok ? 'bg-[linear-gradient(90deg,#e0a526,#f6d36b)]' : 'bg-faint'}`} style={{ width: `${Math.min(100, (100 * spare) / need)}%` }} />
          </span>
        </span>
        {ok && (
          <button
            aria-label={`Forge a star on ${entry.name}, from ${repeats(need)}, for ${coins.toLocaleString()} ${coins === 1 ? 'coin' : 'coins'}`}
            disabled={behind}
            onClick={() => onForge(no)}
            className="nib-tap shrink-0 cursor-pointer rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-paper disabled:cursor-default disabled:opacity-45"
          >
            Forge
          </button>
        )}
      </li>
    )
  }
  return (
    <div>
      <p className="text-[11.5px] leading-[1.5] text-muted">
        Put a star on a stamp with its repeats: 1 for the first, then 3, 7 and 15. Each star changes how the stamp looks, and pays twice what its repeats would sell for.
      </p>
      {all.length === 0 && <p className="mt-3 text-[12.5px] leading-[1.5] text-muted">Nothing to forge yet. A stamp you find twice can take its first star here.</p>}
      {ready.length > 0 && (
        <>
          <h3 className="mt-4 text-[12px] font-medium">Ready to forge</h3>
          <ul className="mt-2 space-y-2" aria-label="Ready to forge">
            {ready.map(row)}
          </ul>
        </>
      )}
      {near.length > 0 && (
        <>
          <h3 className="mt-4 text-[12px] font-medium">Getting there</h3>
          <ul className="mt-2 space-y-2" aria-label="Getting there">
            {near.map((one, i) => row(one, ready.length + i))}
          </ul>
        </>
      )}
    </div>
  )
}
