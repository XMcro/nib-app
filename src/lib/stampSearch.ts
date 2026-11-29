/**
 * Searching the Stampbook (components/Stampbook): a name found by the start
 * of each word searched, and a stamp's number as the book writes it.
 */

/** A text's words as searched: lower case, without accents or apostrophes. */
function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’‘`]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/** Whether each word of `query` begins a word of one of `texts`, in any order: "shore cr" finds Shore Crab. Nothing searched finds nothing. */
export function matches(query: string, ...texts: string[]): boolean {
  const wanted = words(query)
  if (wanted.length === 0) return false
  const have = texts.flatMap(words)
  return wanted.every((word) => have.some((one) => one.startsWith(word)))
}

/** The number of a stamp searched for, as "327", "No. 327", "#327" or "№ 327"; null for anything else. */
export function numberSearched(query: string): number | null {
  const number = query.trim().match(/^(?:no\.?\s*|#\s*|№\s*)?(\d{1,4})$/i)
  return number ? Number(number[1]) : null
}
