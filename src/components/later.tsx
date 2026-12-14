import { useEffect, useState, type ComponentType } from 'react'

/** How to load each one made, for `loadAll`. */
const made: (() => Promise<unknown>)[] = []

/** Every one made loaded now, for tests of what's in them: each then draws at once, the first time too. */
export const loadAll = () => Promise.all(made.map((load) => load()))

/**
 * A component whose code is loaded the first time it's drawn, not at launch:
 * nothing in its place till the code has come, then the component, at once
 * every time after. Not React's lazy and Suspense: they hold back what's come
 * for up to 300 ms the first time, so a fallback doesn't flash, and here
 * there's none to flash: the Market would open a third of a second late.
 * Asked for again the next time it's drawn, if the code couldn't be had.
 */
export function later<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  let loaded: ComponentType<Props> | undefined
  let loading: Promise<ComponentType<Props>> | undefined
  const start = () =>
    (loading ??= load().then(
      (component) => (loaded = component),
      (error) => {
        loading = undefined
        throw error
      },
    ))
  made.push(start)
  /** `onUnloaded`: the code not had. Drawn with nothing in its place, it may be holding back what's waiting behind it (the audit of 12 December). */
  return function Later({ onUnloaded, ...props }: Props & { onUnloaded?: () => void }) {
    const [Loaded, setLoaded] = useState(() => loaded)
    useEffect(() => {
      if (Loaded) return
      let live = true
      void start().then(
        (component) => live && setLoaded(() => component),
        (error: unknown) => {
          if (!onUnloaded) throw error
          if (live) onUnloaded()
        },
      )
      return () => {
        live = false
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [Loaded])
    return Loaded ? <Loaded {...(props as Props)} /> : null
  }
}
