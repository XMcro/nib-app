import type { ReactNode } from 'react'
import badge from '../assets/plus-badge.png'
import blue from '../assets/icons/blue.png'
import green from '../assets/icons/green.png'
import ink from '../assets/icons/ink.png'
import paperIcon from '../assets/icons/paper.png'
import rose from '../assets/icons/rose.png'
import vellumIcon from '../assets/icons/vellum.png'
import sageIcon from '../assets/icons/sage.png'
import lilacIcon from '../assets/icons/lilac.png'
import emberIcon from '../assets/icons/ember.png'
import tideIcon from '../assets/icons/tide.png'
import merlotIcon from '../assets/icons/merlot.png'
import nibPlusIcon from '../assets/icons/nib-plus.png'
import inkwellIcon from '../assets/icons/inkwell.png'
import { touchApp } from '../lib/platform'
import { PLUS_WHY, PRIVACY_URL, perMonth, TERMS_URL, type Entitlement } from '../lib/plus'
import { THEMES } from '../lib/plusThemes'
import { usePurchase } from '../lib/usePurchase'
import { GROUPS } from './plusGroups'
import { Sheet } from './Sheet'

/**
 * Nib Plus, when something of it is asked for without it (App askPlus), or
 * once free days of it have ended (lib/upsell): what it is, shown rather than
 * listed, and the way to buy it there and then. Billing in Settings stays
 * the place to manage it. A bottom sheet on a phone; on a wide screen, the
 * looks on one side and the price on the other. In the badge's own colours
 * (index.css .nib-plus-night, .nib-plus-rim, .nib-plus-glow): graphite, and the
 * glow round its rim, sky blue to violet.
 */

/**
 * What Plus gives: Settings → Nib Plus's six groups (plusGroups), each with
 * the names of its parts, in place of a list of its own here, which had
 * drifted from them (copy draft §40). An icon for each group, by its name.
 */
const GROUP_ICONS: Record<string, ReactNode> = {
  'On every device': (
    <>
      <rect x="2" y="5" width="13" height="9" rx="1.5" />
      <path d="M1 17.5h15" />
      <rect x="17" y="8" width="6" height="12" rx="1.5" />
    </>
  ),
  'Your book': (
    <>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" />
      <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M9.5 7.5h5" />
    </>
  ),
  'Sharing and publishing': <path d="M21 3L3 10.5l7.5 3 3 7.5zM10.5 13.5L15 9" />,
  'Writing and revising': (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M12 4v16M6 8.5h3M15 8.5h3" />
    </>
  ),
  'Your writing days': (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4M9 15.5l2 2 4-4" />
    </>
  ),
  'Your look': (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.9-.6-1.3-.6-2.2 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.7 17 3 12 3z" />
      <circle cx="7.5" cy="11.5" r="1" />
      <circle cx="10" cy="7.5" r="1" />
      <circle cx="14.5" cy="7.5" r="1" />
    </>
  ),
}

const LOOKS = ['Serif and mono fonts', '8 accents', 'A theme of your own', 'Highlight colours', 'Indented paragraphs', 'Focus dimming', 'Your own toolbar', 'Saved looks']

const ICONS = [
  { label: 'Ink', src: ink },
  { label: 'Paper', src: paperIcon },
  { label: 'Blue', src: blue },
  { label: 'Green', src: green },
  { label: 'Rose', src: rose },
  { label: 'Vellum', src: vellumIcon },
  { label: 'Sage', src: sageIcon },
  { label: 'Lilac', src: lilacIcon },
  { label: 'Ember', src: emberIcon },
  { label: 'Tide', src: tideIcon },
  { label: 'Merlot', src: merlotIcon },
  { label: 'Nib Plus', src: nibPlusIcon },
  { label: 'Inkwell', src: inkwellIcon },
]

export function UpgradeDialog({
  reason,
  offered,
  onEntitlement,
  onClose,
}: {
  /** Why it opened, when something asked for Plus: the free folders used up, say. */
  reason?: string
  /**
   * Come up of its own accord (lib/upsell), and called as its own buttons answer it, Close, Not now, Get Nib Plus or
   * Restore purchases: a tap outside it or
   * Escape closes it unanswered, and in its first second a tap outside reaches nothing (the owner's word, 14 December).
   */
  offered?: () => void
  onEntitlement: (entitlement: Entitlement) => void
  onClose: () => void
}) {
  const { products, load, list, monthly, yearly, selected, saving, setChosen, busy, message, subscribe, restore } = usePurchase(onEntitlement)
  const answer = () => {
    offered?.()
    onClose()
  }
  const trialDays = selected?.trialDays

  const link = 'nib-tap cursor-pointer text-muted underline-offset-2 hover:text-ink hover:underline disabled:cursor-default'

  return (
    <Sheet
      aria-labelledby="nib-plus-title"
      onClose={onClose}
      unasked={offered !== undefined}
      overlay="z-50 flex items-center justify-center bg-black/40 backdrop-blur-[3px] phone:items-end"
      focusOnTouch
      className="nib-pop nib-plus-sheet nib-wide-sheet relative flex max-h-[calc(100dvh-2rem)] w-[min(520px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[18px] bg-paper text-ink shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_30px_80px_rgba(10,20,40,0.3)] lg:max-h-[min(740px,calc(100dvh-2rem))] lg:w-[min(960px,calc(100vw-2rem))] lg:flex-row phone:max-h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] phone:w-full phone:rounded-b-none phone:pr-[env(safe-area-inset-right)] phone:pl-[env(safe-area-inset-left)]"
    >
      <button onClick={answer} aria-label="Close" className="nib-tap absolute top-2 right-2 z-10 flex size-11 cursor-pointer items-center justify-center phone:right-[calc(env(safe-area-inset-right)+0.5rem)]">
        <span className="flex size-[30px] items-center justify-center rounded-full bg-white/12 text-white lg:bg-item-hover lg:text-muted">
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <path d="M2 2l8 8M10 2l-8 8" />
          </svg>
        </span>
      </button>

      {/* The wide screen's left side: a look of one's own. */}
      <div className="nib-plus-night hidden w-[360px] shrink-0 flex-col gap-5 overflow-y-auto px-8 pt-7 pb-8 lg:flex">
        <div className="flex items-center gap-4">
          <img src={badge} alt="" className="size-[72px] rounded-[16px] shadow-[0_12px_36px_rgba(128,151,252,0.45)]" />
          <div>
            <div className="text-[21px] font-semibold tracking-[-0.015em]">Nib Plus</div>
            <div className="mt-0.5 text-[12.5px] text-[#9a9cab]">For iPhone, iPad and Mac</div>
          </div>
        </div>
        <Looks />
        <div>
          <div className="text-[13px] font-semibold">Make Nib entirely yours</div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {LOOKS.map((look) => (
              <span key={look} className="rounded-full border border-white/12 bg-white/6 px-2.5 py-1 text-[11.5px] text-[#dde2ff]">
                {look}
              </span>
            ))}
          </div>
        </div>
        {touchApp ? (
          <Icons night />
        ) : (
          <div>
            <div className="text-[13px] font-semibold">Fourteen more themes</div>
            <div className="mt-2 grid grid-cols-5 gap-2">
              {THEMES.map((theme) => (
                <div key={theme.label} className="flex flex-col gap-1.5">
                  <div className="flex h-10 items-center justify-center gap-1.5 rounded-lg text-[14px] font-semibold shadow-[0_0_0_1px_rgba(255,255,255,0.12)]" style={{ background: theme.paper, color: theme.ink }}>
                    Aa
                    <span className="h-1 w-3.5 rounded-sm" style={{ background: theme.accent }} />
                  </div>
                  <span className="text-center text-[10.5px] text-[#9a9cab]">{theme.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {/* Narrower: the looks as a band across the top, the badge on its edge. */}
          {/* No grab bar on a phone: the sheet can't be pulled down, and Close is there (the audit of 2026-11-29). */}
          {/* Shorter on a short screen (an iPhone SE), so what it was opened for is in view above the price. Shorter with a
              reason on any phone, so the heading under it is too: below two lines of reason its second line met the price,
              half gone in the fade (the hand test of 16 December). By 18 px more since the why below it took a line more. */}
          <div className={`nib-plus-night relative h-[214px] lg:hidden ${reason ? 'phone:h-[122px] [@media(max-height:700px)]:h-[122px]' : '[@media(max-height:700px)]:h-[140px]'}`}>
            <div className={`absolute top-[22px] left-1/2 origin-top -translate-x-1/2 scale-[0.8] [@media(max-height:700px)]:top-[10px] [@media(max-height:700px)]:scale-[0.52] ${reason ? 'phone:top-[10px] phone:scale-[0.52]' : ''}`}>
              <Looks bare />
            </div>
            <img src={badge} alt="" className="absolute -bottom-9 left-1/2 size-[72px] -translate-x-1/2 rounded-[16px] shadow-[0_0_0_4px_var(--color-paper),0_10px_28px_rgba(128,151,252,0.45)]" />
          </div>

          <div className="flex flex-col items-center px-6 pt-[52px] text-center lg:items-start lg:px-10 lg:pt-9 lg:text-left">
            {reason && <p className="mb-3 rounded-lg bg-plus-wash px-3 py-2 text-[13px] leading-[1.45] text-plus-ink lg:mr-8">{reason}</p>}
            {/* Under a reason on a 5.4-inch iPhone it gives its room to the heading, which met the price there: the button says it (the owner's pick, 16 December). */}
            {trialDays ? <span className={`mb-3 rounded-full bg-plus-wash px-2.5 py-1 text-[12px] font-semibold text-plus-ink ${reason ? '[@media(max-width:389px)_and_(min-height:701px)_and_(max-height:820px)]:hidden' : ''}`}>Free for {trialDays} days</span> : null}
            <h2 id="nib-plus-title" className="text-[27px] leading-[1.12] font-bold tracking-[-0.025em] lg:max-w-[400px] lg:text-[30px]">
              Write anywhere. Make it entirely yours.
            </h2>
            <p className="mt-2.5 text-[15px] leading-[1.45] text-muted lg:max-w-[420px] lg:text-[14.5px]">
              Your whole library on every device, encrypted so only you can read it, and every tool Nib has to give.
            </p>
          </div>

          {touchApp && (
            <div className="px-6 pt-6 lg:hidden">
              <Icons />
            </div>
          )}

          <ul aria-label="What Nib Plus gives" className="grid gap-x-5 gap-y-4 px-6 pt-6 pb-6 sm:grid-cols-2 lg:px-10 lg:pt-6">
            {GROUPS.map((group) => (
              <li key={group.name} className="flex items-start gap-3">
                <span className="flex size-[34px] shrink-0 items-center justify-center rounded-[9px] bg-[#1d1d23] text-[#8fa3fd] shadow-[inset_0_0_0_1px_rgba(128,151,252,0.28)] lg:size-8">
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    {GROUP_ICONS[group.name]}
                  </svg>
                </span>
                <span>
                  <span data-group className="block text-[14px] font-semibold lg:text-[13.5px]">
                    {group.name}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-[1.45] text-muted lg:text-[12.5px]">{group.items.map(({ name, only }) => (only ? `${name}, ${only}` : name)).join(' · ')}</span>
                </span>
              </li>
            ))}
          </ul>
          {/* Says there's more below where the price cuts it off. */}
          <div aria-hidden="true" className="pointer-events-none sticky bottom-0 -mt-8 h-8 bg-linear-to-t from-paper" />
        </div>

        <div className="shrink-0 border-t border-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:border-t-0 lg:px-10 lg:pt-5 lg:pb-6">
          {/* Why it's there, with the price rather than above it in what scrolls, where a reason or a small phone left it under the plans (copy draft §40). */}
          <p className="mb-3 text-center text-[12px] leading-[1.45] text-muted lg:text-left">{PLUS_WHY}</p>
          {products === 'loading' ? (
            <p className="py-6 text-center text-[13px] text-muted">Checking the App Store…</p>
          ) : products === 'unreachable' ? (
            <p className="py-6 text-center text-[13px] text-muted">
              Couldn’t reach the App Store.{' '}
              <button onClick={load} className={link}>
                Try again
              </button>
            </p>
          ) : list.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted">Nib Plus isn’t available yet.</p>
          ) : (
            <>
              <div role="radiogroup" aria-label="Plan" className="grid grid-cols-2 gap-2.5 pt-1.5">
                {[yearly, monthly]
                  .filter((product) => product !== undefined)
                  .map((product) => {
                    const active = product.id === selected?.id
                    const year = product.period === 'year'
                    const month = year ? perMonth(product) : null
                    return (
                      <button
                        key={product.id}
                        role="radio"
                        aria-checked={active}
                        onClick={() => setChosen(product.id)}
                        className={`nib-tap relative flex cursor-pointer flex-col gap-0.5 rounded-[14px] border-[1.5px] px-3.5 py-3 text-left transition-[border-color,background-color,box-shadow] duration-150 ${
                          active ? 'border-[#8097fc] bg-[#8097fc]/8 shadow-[0_0_0_3px_rgba(128,151,252,0.2)]' : 'border-line hover:bg-item-hover'
                        }`}
                      >
                        <span className="text-[13px] font-semibold">{year ? 'Yearly' : 'Monthly'}</span>
                        <span className="text-[17px] font-bold tracking-[-0.01em]">
                          {product.displayPrice}
                          <span className="text-[12px] font-normal text-muted"> / {product.period}</span>
                        </span>
                        <span className="text-[12px] text-muted">{year ? (month ? `Just ${month} a month` : 'Billed once a year') : 'Cancel any time'}</span>
                        {year && (
                          <span className="nib-plus-glow absolute -top-2.5 right-3 rounded-full px-2 py-0.5 text-[10.5px] font-semibold">
                            {saving > 0 ? `Save ${saving}%` : 'Best value'}
                          </span>
                        )}
                      </button>
                    )
                  })}
              </div>
              <button
                onClick={() => {
                  offered?.()
                  void subscribe()
                }}
                disabled={busy || !selected}
                className="nib-tap nib-plus-rim mt-3.5 h-[52px] w-full cursor-pointer rounded-[14px] text-[16px] font-semibold disabled:cursor-default disabled:opacity-60 lg:h-[50px] lg:rounded-xl lg:text-[15px]"
              >
                {trialDays ? `Try it free for ${trialDays} days` : 'Get Nib Plus'}
              </button>
              {selected && (
                <p className="mt-2 text-center text-[11.5px] leading-[1.45] text-muted">
                  {trialDays ? `Free for ${trialDays} days, then ${selected.displayPrice} a ${selected.period}. ` : `${selected.displayPrice} a ${selected.period}. `}
                  Renews automatically until you cancel, at least a day before it renews, in your App Store account settings.
                </p>
              )}
            </>
          )}

          {message && (
            <p role="status" className="mt-2 text-center text-[12px] leading-[1.5] text-ink">
              {message}
            </p>
          )}

          <div className="mt-3 flex items-center justify-center gap-4 text-[11.5px] lg:justify-between">
            <button onClick={answer} className={`${link} hidden lg:block`}>
              Not now
            </button>
            <span className="flex gap-4">
              <button
                onClick={() => {
                  offered?.()
                  void restore()
                }}
                disabled={busy}
                className={link}
              >
                Restore purchases
              </button>
              <a href={TERMS_URL} target="_blank" rel="noreferrer" className={link}>
                Terms of Use
              </a>
              <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={link}>
                Privacy Policy
              </a>
            </span>
          </div>
        </div>
      </div>
    </Sheet>
  )
}

/** The same page in three looks Plus opens up, fanned like cards. Pictures, so hidden from screen readers but for their label. */
function Looks({ bare = false }: { bare?: boolean }) {
  const card = 'absolute rounded-[10px] box-border overflow-hidden'
  const title = 'mb-[7px] text-[10.5px] font-semibold leading-[1.25]'
  return (
    <div role="img" aria-label="The same page in three looks: Alien Pink, Literata justified, and a theme of your own with focus dimming" className="flex flex-col gap-2.5 [-webkit-text-size-adjust:100%]">
      <div aria-hidden="true" className="relative h-[236px] w-[296px] text-[8.5px] leading-[1.6]">
        <div className={`${card} top-7 left-0 h-[190px] w-[148px] -rotate-8 bg-[#0a1722] p-3.5 text-[#e5e5e5] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_10px_24px_rgba(0,0,0,0.4)]`}>
          <div className={title}>The Lighthouse Keeper</div>
          Every evening at six, Mara climbed the ninety-one steps with <span className="rounded-[2px] bg-[#5b2240] px-px">a tin of oil</span> and a
          notebook. The light did not need her. It had been automatic for <span className="text-[#ff5a9f] underline">eleven years</span>.
        </div>
        <div className={`${card} top-7 left-[148px] h-[190px] w-[148px] rotate-8 bg-[#f6efe6] p-3.5 text-[#2e2622] shadow-[0_10px_24px_rgba(46,38,34,0.18)]`}>
          <div className={`${title} text-[#9b3d5a]`}>The Lighthouse Keeper</div>
          <span className="opacity-30">Every evening at six, Mara climbed the ninety-one steps.</span> The light did not need her.{' '}
          <span className="opacity-30">It had been automatic for eleven years. She went anyway.</span>
        </div>
        <div className={`${card} top-1 left-[70px] h-[206px] w-[156px] bg-white px-[15px] py-4 text-justify font-['Literata_Variable',Georgia,serif] text-[9px] leading-[1.65] text-[#1a1a1a] hyphens-auto shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_16px_34px_rgba(24,68,118,0.22)]`}>
          <div className={`${title} text-left text-[12px]`}>The Lighthouse Keeper</div>
          <p>Every evening at six, Mara climbed the ninety-one steps with a tin of oil and a notebook.</p>
          <p className="indent-[1.5em]">The light did not need her. It had been automatic for eleven years. She went anyway.</p>
        </div>
      </div>
      {!bare && (
        <div aria-hidden="true" className="grid grid-cols-3 text-center text-[10.5px] text-[#9a9cab]">
          <span>Alien Pink</span>
          <span>Literata, justified</span>
          <span>Your own, dimmed</span>
        </div>
      )}
    </div>
  )
}

/** Alternate app icons: iPhone and iPad only, where Customize can change them. `night`, on the graphite side. */
function Icons({ night = false }: { night?: boolean }) {
  return (
    <div>
      <div className="text-[13px] font-semibold lg:text-left">Pick your app icon</div>
      {/* Their names stay the size they are, as under the icons on the Home Screen: five to a row of a 320-point phone,
          they ran into each other from 170% text (the audit of 2026-11-29). */}
      <div className="mt-2.5 grid grid-cols-5 gap-2.5 [-webkit-text-size-adjust:100%]">
        {ICONS.map((icon) => (
          <div key={icon.label} className={`flex flex-col items-center gap-1.5 text-[11px] ${night ? 'text-[#9a9cab]' : 'text-muted'}`}>
            <img src={icon.src} alt="" className="aspect-square w-full max-w-[52px] rounded-[22%] shadow-[0_0_0_1px_rgba(0,0,0,0.06)]" />
            {icon.label}
          </div>
        ))}
      </div>
    </div>
  )
}
