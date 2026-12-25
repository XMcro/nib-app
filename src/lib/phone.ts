import { useSyncExternalStore } from 'react'

/** Where Nib shows one thing at a time, over the whole screen: the `phone:` variant (index.css). */
const phoneQuery = typeof matchMedia === 'function' ? matchMedia('(max-width: 639px), (pointer: coarse) and (max-height: 500px)') : null
const onPhoneChange = (tell: () => void) => {
  phoneQuery?.addEventListener('change', tell)
  return () => phoneQuery?.removeEventListener('change', tell)
}

/** Whether it's laid out for a phone now. */
export const onPhone = () => phoneQuery?.matches ?? false

/** The same, kept up to date as the window changes. */
export const usePhone = () => useSyncExternalStore(onPhoneChange, onPhone)
