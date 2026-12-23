import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { FREE_WALLPAPERS, setLook, STYLE_NAMES, STYLES, tryLook, useLook, WALLPAPER_NAMES, WALLPAPERS, type Style } from '../lib/look'
import { styleCoinsOf, STYLE_PRICE } from '../lib/market'
import type { StampMarket } from '../lib/marketActions'
import { Wallpaper } from './Wallpaper'

const CUT = 'polygon(4px 0, calc(100% - 4px) 0, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 0 calc(100% - 4px), 0 4px)'
const PIXEL = '0 -1.5px 0 var(--color-ink), 0 1.5px 0 var(--color-ink), -1.5px 0 0 var(--color-ink), 1.5px 0 0 var(--color-ink)'
const caveat: CSSProperties = { fontFamily: 'Caveat, cursive', fontSize: 18, fontWeight: 600, lineHeight: 1 }
const typed: CSSProperties = { fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: 11.5 }

/**
 * Each style's tile shows a hint of it, whatever style is in use: a little
 * card in its lines and corners (src/styles.css draws the rest), and its name
 * in its lettering.
 */
const HINTS: Record<Style, { card: CSSProperties; name?: CSSProperties }> = {
  plain: { card: { borderRadius: 4, border: '1px solid var(--color-line)' } },
  notebook: {
    card: {
      borderRadius: '1px 5px 5px 1px',
      border: '1px solid var(--color-line)',
      backgroundImage: 'linear-gradient(to right, transparent 4px, #d4573b8c 4px 5px, transparent 5px), repeating-linear-gradient(transparent 0 5px, color-mix(in srgb, var(--color-accent) 25%, transparent) 5px 6px)',
    },
    name: caveat,
  },
  typewriter: { card: { border: '1px solid color-mix(in srgb, var(--color-ink) 55%, transparent)', boxShadow: '2px 2px 0 color-mix(in srgb, var(--color-ink) 15%, transparent)' }, name: typed },
  letterpress: {
    card: { border: '1px solid var(--color-line)', outline: '1px solid var(--color-line)', outlineOffset: -4 },
    name: { fontFamily: 'var(--nib-serif)', fontVariantCaps: 'small-caps', letterSpacing: '0.04em', fontSize: 14 },
  },
  bold: { card: { border: '1.5px solid var(--color-ink)', boxShadow: '2px 2px 0 var(--color-ink)' }, name: { fontWeight: 800 } },
  sketch: { card: { border: '1.2px solid var(--color-ink)', borderRadius: '255px 15px 225px 15px / 15px 225px 15px 255px', rotate: '-3deg' }, name: caveat },
  soft: { card: { borderRadius: 7, boxShadow: '0 2px 6px color-mix(in srgb, var(--color-ink) 18%, transparent)' }, name: { fontWeight: 700 } },
  glass: {
    card: {
      borderRadius: 6,
      border: '1px solid color-mix(in srgb, var(--color-ink) 14%, transparent)',
      background: 'radial-gradient(circle at 25% 20%, color-mix(in srgb, var(--color-accent) 45%, transparent), transparent 70%), color-mix(in srgb, var(--color-paper) 60%, transparent)',
    },
  },
  blueprint: {
    card: {
      border: '1px dashed var(--color-accent)',
      backgroundImage: 'linear-gradient(color-mix(in srgb, var(--color-accent) 22%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--color-accent) 22%, transparent) 1px, transparent 1px)',
      backgroundSize: '4px 4px',
    },
    // The accent as words: its shade that reads, where the theme has one (index.css, the audit of 2026-11-29).
    name: { ...typed, color: 'var(--nib-accent-text, var(--color-accent))' },
  },
  deco: {
    card: { border: '1px solid var(--color-accent)', borderTop: '3px double var(--color-accent)', clipPath: CUT },
    name: { fontFamily: "'Poiret One', sans-serif", textTransform: 'uppercase', letterSpacing: '0.14em', fontSize: 13, WebkitTextStroke: '0.3px currentColor' },
  },
  scrapbook: { card: { borderRadius: 1, borderTop: '4px solid color-mix(in srgb, var(--color-accent) 45%, transparent)', boxShadow: '0 1px 2px color-mix(in srgb, var(--color-ink) 25%, transparent)', rotate: '3deg' } },
  index: {
    card: {
      borderRadius: 2,
      border: '1px solid var(--color-line)',
      backgroundImage: 'linear-gradient(var(--color-paper) 0 5px, #d4573bcc 5px 6px, transparent 6px), repeating-linear-gradient(transparent 0 3.5px, #4f9bd94d 3.5px 4.5px)',
    },
    name: typed,
  },
  pixel: { card: { boxShadow: PIXEL }, name: { fontFamily: "'Silkscreen', monospace", fontSize: 11.5 } },
}

/**
 * A grid as a row to swipe along on a phone, out to the screen's edges, each tile stopping at the left one.
 * Settings → Look's tray (themes, styles, wallpapers): the page above it stays in view.
 */
export const SWIPE =
  'phone:-mx-5 phone:grid-flow-col phone:grid-cols-none phone:snap-x phone:scroll-px-5 phone:overflow-x-auto phone:overscroll-x-contain phone:px-5 phone:pb-1 phone:[scrollbar-width:none] phone:*:snap-start'

const Lock = () => (
  <svg role="img" aria-label="Nib Plus" width="9" height="11" viewBox="0 0 9 11" fill="none" className="shrink-0 text-muted">
    <path d="M2 4.6V3a2.5 2.5 0 0 1 5 0v1.6" stroke="currentColor" strokeWidth="1" />
    <rect x=".5" y="4.6" width="8" height="5.9" rx="1.5" stroke="currentColor" strokeWidth="1" />
  </svg>
)

/**
 * Settings' styles (lib/look), under the themes: the shape of things, where a
 * theme is their colour. Plain is free; the rest are Nib Plus, or kept for good
 * one at a time with the coins that buy Plus's days (lib/market STYLE_PRICE),
 * in the app, where there are coins. What shows chosen is what is drawn.
 * One of Plus's tapped without it is tried on (lib/trying): drawn till Nib
 * closes, with the coins' offer under the tiles where there are coins.
 */
/** Why Nib Plus opened, for one of its styles. */
const stylePlus = (style: Style) => `${STYLE_NAMES[style]} is one of the Nib Plus styles.`

export function StyleTiles({ plus, market, buying = true, onPlus }: { plus: boolean; market?: StampMarket; /** Stamps are on (lib/features): off, a style kept is still kept, and none is offered for coins. */ buying?: boolean; /** Nib Plus, saying why (copy draft §40). */ onPlus: (reason: string) => void }) {
  const shown = useLook().style
  const kept = market?.styles ?? []
  const [asking, setAsking] = useState<Style | null>(null)
  const [unbought, setUnbought] = useState(false)
  // Under all thirteen tiles, out of sight on a phone: brought into view at each tap that asks (the same tile again too), and as it grows.
  const offer = useRef<HTMLDivElement>(null)
  const [asked, setAsked] = useState(0)
  useEffect(() => {
    if (asked) offer.current?.scrollIntoView({ block: 'nearest' })
  }, [asked, unbought])
  const coins = market ? styleCoinsOf(market.received, market.trades) : 0
  const short = STYLE_PRICE - coins

  return (
    <>
      {/* On a phone, two rows to swipe along, so the page above them stays in view (Settings → Look). */}
      <div role="radiogroup" aria-label="Styles" className={`grid auto-rows-fr grid-cols-[repeat(auto-fill,minmax(min(100%,9.375rem),1fr))] gap-2 ${SWIPE} phone:auto-cols-[min(100%,9.375rem)] phone:grid-rows-2`}>
        {STYLES.map((style) => {
          const locked = style !== 'plain' && !plus && !kept.includes(style)
          return (
            <button
              key={style}
              role="radio"
              aria-checked={style === shown}
              aria-label={`${STYLE_NAMES[style]}${locked ? ', Nib Plus' : kept.includes(style) && !plus ? ', kept' : ''}`}
              onClick={() => {
                setUnbought(false)
                if (!locked) {
                  setAsking(null)
                  setLook({ style })
                } else {
                  tryLook('style', style, STYLE_NAMES[style], stylePlus(style))
                  if (!market || !buying) return
                  setAsking(style)
                  setAsked((was) => was + 1)
                }
              }}
              className={`nib-tap flex cursor-pointer items-center gap-2.5 rounded-lg border bg-paper px-3 py-2.5 text-left pointer-coarse:min-h-11 ${style === shown || style === asking ? 'border-accent' : 'border-line'}`}
            >
              <span aria-hidden className="h-[14px] w-[20px] shrink-0 bg-paper" style={HINTS[style].card} />
              <span className="flex-1 text-[13px] leading-tight text-ink" style={HINTS[style].name}>
                {STYLE_NAMES[style]}
              </span>
              {locked && <Lock />}
            </button>
          )
        })}
      </div>
      {asking && market && (
        <div ref={offer} role="group" aria-label={`${STYLE_NAMES[asking]}, Nib Plus`} className="mt-2 rounded-lg bg-item-hover px-4 py-3 text-[13px] leading-[1.5]">
          <p>
            {STYLE_NAMES[asking]} is a Nib Plus style. Keep it for good for {STYLE_PRICE.toLocaleString()} coins, or have every style with Nib Plus.
          </p>
          {short > 0 && (
            <p className="mt-1 text-muted">
              {short.toLocaleString()} more {short === 1 ? 'coin' : 'coins'} to go{market.points > coins ? ': coins from codes buy packs and re-rolls, not styles' : ''}.
            </p>
          )}
          {unbought && <p className="mt-1 text-muted">It couldn’t be bought: the coins have gone meanwhile, or this device’s date is behind.</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              disabled={short > 0}
              onClick={() => {
                if (!market.buyStyle(asking)) return setUnbought(true)
                setLook({ style: asking })
                setAsking(null)
              }}
              className="nib-tap cursor-pointer rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-paper disabled:cursor-default disabled:opacity-45"
            >
              Keep it · {STYLE_PRICE.toLocaleString()}
            </button>
            <button onClick={() => onPlus(stylePlus(asking))} className="nib-tap cursor-pointer rounded-md border border-line px-2.5 py-1 text-[12px] hover:bg-paper">
              Nib Plus
            </button>
            <button onClick={() => setAsking(null)} className="nib-tap cursor-pointer text-[12px] text-muted hover:text-ink">
              Not now
            </button>
          </div>
        </div>
      )}
    </>
  )
}

/**
 * Settings' wallpapers (lib/look), under the styles: each tile the picture
 * itself, small, in the theme in use. None and Ridgeline are free; the rest
 * are Nib Plus, and tried on without it (lib/trying). What shows chosen is
 * what is drawn.
 */
export function WallpaperTiles({ plus }: { plus: boolean }) {
  const shown = useLook().wallpaper
  return (
    <>
      <div role="radiogroup" aria-label="Wallpapers" className={`grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.375rem),1fr))] gap-2 ${SWIPE} phone:auto-cols-[min(100%,9.375rem)]`}>
        {WALLPAPERS.map((wallpaper) => {
          const locked = !plus && !FREE_WALLPAPERS.includes(wallpaper)
          return (
            <button
              key={wallpaper}
              role="radio"
              aria-checked={wallpaper === shown}
              aria-label={`${WALLPAPER_NAMES[wallpaper]}${locked ? ', Nib Plus' : ''}`}
              onClick={() => (locked ? tryLook('wallpaper', wallpaper, WALLPAPER_NAMES[wallpaper], `${WALLPAPER_NAMES[wallpaper]} is one of the Nib Plus wallpapers.`) : setLook({ wallpaper }))}
              className={`nib-tap flex cursor-pointer flex-col gap-1.5 rounded-lg border bg-paper p-1.5 text-left ${wallpaper === shown ? 'border-accent' : 'border-line'}`}
            >
              {/* Drawn three times the tile's size and shrunk, so it looks as on a small window: its moons and stamps have a smallest size, too big for a tile. */}
              <span aria-hidden className="relative isolate block aspect-[16/10] w-full overflow-hidden rounded-[5px] border border-line bg-shell">
                {wallpaper !== 'none' && (
                  <span className="absolute top-0 left-0 isolate block h-[300%] w-[300%] origin-top-left scale-[33.333%]">
                    <Wallpaper id={wallpaper} />
                  </span>
                )}
              </span>
              <span className="flex w-full items-center gap-2 px-1.5 pb-0.5 text-[13px] leading-tight text-ink">
                <span className="flex-1">{WALLPAPER_NAMES[wallpaper]}</span>
                {locked && <Lock />}
              </span>
            </button>
          )
        })}
      </div>
      <p className="mt-1.5 ml-1 text-[12.5px] leading-[1.5] text-muted">Behind the library, in the theme’s colours.</p>
    </>
  )
}
