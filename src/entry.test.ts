import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * What the app's first script holds: every file main.tsx reaches by a plain
 * `import` or `export … from`, as the build follows them. A file reached only
 * by `import()` waits in a chunk of its own until it's asked for. Types are
 * left out, as the build leaves them.
 */
function entry(): Set<string> {
  const reached = new Set<string>()
  const go = (file: string) => {
    if (reached.has(file)) return
    reached.add(file)
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)
    for (const statement of source.statements) {
      const from =
        ts.isImportDeclaration(statement) && !statement.importClause?.isTypeOnly ? statement.moduleSpecifier
        : ts.isExportDeclaration(statement) && !statement.isTypeOnly ? statement.moduleSpecifier
        : undefined
      if (!from || !ts.isStringLiteral(from) || !from.text.startsWith('.')) continue
      const path = join(dirname(file), from.text)
      const found = [path, `${path}.ts`, `${path}.tsx`, join(path, 'index.ts'), join(path, 'index.tsx')].find((one) => /\.(m?js|tsx?)$/.test(one) && existsSync(one))
      if (found) go(found)
    }
  }
  go('src/main.tsx')
  return new Set([...reached].map((file) => relative('src', file)))
}

describe('what Nib loads as it starts', () => {
  // Docs/audit-2026-11-25.md, Low: 2,023 KB, with the Market, the Stampbook, the Forge and the pack in it, opened only now and then.
  it('leaves out the Market, the Stampbook, the Forge and the pack, loaded the first time they’re opened', () => {
    const first = entry()
    // What was looked for is there to be found.
    expect(first.size).toBeGreaterThan(200)
    expect(first).toContain('components/Library.tsx')
    for (const later of ['components/Market.tsx', 'components/Stampbook.tsx', 'components/ForgeRoom.tsx', 'components/ForgeScene.tsx', 'components/ForgeArea.tsx', 'components/Pack.tsx']) {
      expect(first, later).not.toContain(later)
    }
  })
})
