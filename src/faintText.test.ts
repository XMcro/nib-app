import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/**
 * The faint colour is for rules, marks that only decorate, and what's switched off. It measures 1.6 to 2.9 to 1 on
 * the paper in every theme, where words need 4.5, and it was the colour of the Commands button, the word count,
 * placeholders and every "Plus" (the audit of 2026-11-29). Words are `text-muted`, which each theme is held to
 * 4.5 to 1 for (themes.browser.test).
 */
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sources(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.') ? [join(dir, entry.name)] : [],
  )

it('colours no words faint: only what’s switched off, and marks hidden from a screen reader', () => {
  const words: string[] = []
  for (const file of sources(join(process.cwd(), 'src'))) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, at) => {
        // Switched off: `disabled:text-faint`, or chosen by a condition (`disabled ? 'text-faint' : …`).
        const left = line.replace(/disabled:text-faint/g, '').replace(/[?:] '[^']*text-faint[^']*'/g, '')
        if (left.includes('text-faint') && !line.includes('aria-hidden')) words.push(`${file.slice(process.cwd().length + 1)}:${at + 1}`)
      })
  }
  expect(words).toEqual([])
  const css = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8')
  const faint = [...css.matchAll(/([^{}]+)\{[^{}]*\bcolor: var\(--color-faint\);[^{}]*\}/g)].map((rule) => rule[1].trim().split('\n').pop())
  expect(faint).toEqual(['.nib-editor .nib-attachment-open:disabled'])
})
