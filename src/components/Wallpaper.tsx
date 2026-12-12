import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { Wallpaper as Id } from '../lib/look'

/**
 * Nib's own drawings (scripts/wallpapers.mjs, in src/assets/wallpapers), each
 * loaded the first time it's shown and kept after. Only these files are ever
 * put in the page here: nothing a writer types or opens.
 */
const DRAWINGS = import.meta.glob<string>('../assets/wallpapers/*.html', { query: '?raw', import: 'default' })
const loaded = new Map<string, string>()

/**
 * A wallpaper (lib/look), filling the nearest positioned box behind what's
 * in it (index.css `.nib-wallpaper`): behind the library, or in a tile in
 * Settings. Each copy's ids are its own, so a tile's waves never borrow
 * another copy's pattern.
 */
export function Wallpaper({ id }: { id: Exclude<Id, 'none'> }) {
  const own = useId().replace(/[^a-z0-9]/gi, '')
  const [, setLoaded] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const drawing = loaded.get(id)
  useEffect(() => {
    if (loaded.has(id)) return
    let live = true
    DRAWINGS[`../assets/wallpapers/${id}.html`]?.()
      .then((markup) => {
        loaded.set(id, markup)
        if (live) setLoaded((count) => count + 1)
      })
      // Not drawn this time (offline before it was ever cached): the library is as it always was.
      .catch(() => {})
    return () => {
      live = false
    }
  }, [id])
  // The page turns text into HTML only in a DOMParser document, where nothing
  // runs or loads (lib/trustedTypes): drawn there, then moved in.
  useLayoutEffect(() => {
    if (!box.current || !drawing) return
    const parsed = new DOMParser().parseFromString(drawing.replaceAll('nib-wp-', `nib-wp-${own}-`), 'text/html')
    box.current.replaceChildren(...parsed.body.childNodes)
  }, [drawing, own])
  if (!drawing) return null
  return <div ref={box} aria-hidden className="nib-wallpaper" data-wallpaper={id} />
}
