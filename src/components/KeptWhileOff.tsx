import { useRef } from 'react'
import { keptSaid, type Kept } from '../lib/keptOff'
import { Coin } from './Coin'
import { Sheet } from './Sheet'

/**
 * Stamps turned on again (lib/features): what Nib collected quietly while they
 * were off (lib/keptOff), said once. It's all in the Stampbook and the coins
 * already, so this only says so, and opens the Stampbook.
 */
export function KeptWhileOff({ kept, onStampbook, onClose }: { kept: Kept; onStampbook: () => void; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null)
  return (
    <Sheet label="Kept while Stamps was off" onClose={onClose} top="pt-[14vh]" focus={closeButton} focusOnTouch className="nib-pop h-fit w-[min(340px,90vw)] rounded-lg border border-line bg-paper p-5">
      <div aria-hidden className="mx-auto w-fit">
        <Coin size={44} />
      </div>
      <h2 className="mt-4 text-center text-[15px] font-medium">Kept while Stamps was off</h2>
      <p className="mt-1.5 text-center text-[12.5px] leading-[1.5] text-muted">{`Nib went on collecting for you: ${keptSaid(kept)}. It’s all in your Stampbook and your coins now.`}</p>
      <div className="mt-4 flex items-center gap-4">
        {kept.stamps > 0 && (
          <button
            onClick={() => {
              onClose()
              onStampbook()
            }}
            className="nib-tap cursor-pointer text-[12px] text-muted hover:text-ink"
          >
            Stampbook
          </button>
        )}
        <span className="flex-1" />
        <button ref={closeButton} onClick={onClose} className="nib-tap cursor-pointer rounded-md bg-ink px-3 py-1.5 text-[12px] font-medium text-paper">
          Close
        </button>
      </div>
    </Sheet>
  )
}
