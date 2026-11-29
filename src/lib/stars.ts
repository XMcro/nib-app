import { createContext } from 'react'

/**
 * The stars the writer has put on each stamp of the book, by number (lib/market
 * starsOf), for the app to hand every drawing of a stamp (components/StampArt):
 * one that says how many it has goes by that instead. None outside the app.
 */
export const Stars = createContext<ReadonlyMap<number, number>>(new Map())
