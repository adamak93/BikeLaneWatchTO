/* The Cloudflare Worker imports some of the app's files (worker/index.js → src/…). Those, and everything
 * they import, must run without a browser: no window, document, localStorage, import.meta.env and so on.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { ROOT, SRC } from './helpers'

const BROWSER_ONLY = ['window', 'document', 'location', 'navigator', 'localStorage', 'sessionStorage', 'history',
  'matchMedia', 'requestAnimationFrame', 'alert', 'prompt', 'confirm', 'HTMLElement', 'Element', 'Image']

/** The code without comments and quoted strings, so 'where|location' or a comment naming `window` don't count. */
const codeOnly = (s: string) => s
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:\\])\/\/.*$/gm, '$1')
  .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, "''")

/** Uses of browser-only things in one file's source. */
function browserOnlyUses(source: string): string[] {
  const code = codeOnly(source)
  const found = BROWSER_ONLY.filter((name) => new RegExp(`(?<![\\w$.])${name}\\b(?!\\s*:)`).test(code))
  if (/import\.meta\.(env|glob|hot)/.test(code)) found.push('import.meta.env/glob/hot (Vite only)')
  return found
}

const importsOf = (source: string) =>
  [...source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm)].map((m) => m[1])

function resolve(from: string, spec: string): string {
  const base = path.resolve(path.dirname(from), spec)
  for (const f of [base, `${base}.ts`, path.join(base, 'index.ts')]) if (fs.existsSync(f) && fs.statSync(f).isFile()) return f
  throw new Error(`${path.relative(ROOT, from)}: can't find "${spec}"`)
}

describe('code the Worker shares with the app', () => {
  // What the Worker imports from src/, read from worker/*.js.
  const workerFiles = fs.readdirSync(path.join(ROOT, 'worker')).filter((f) => f.endsWith('.js')).map((f) => path.join(ROOT, 'worker', f))
  const entries = workerFiles.flatMap((w) => importsOf(fs.readFileSync(w, 'utf8')).filter((s) => s.startsWith('../src/')).map((s) => resolve(w, s)))

  it('the checker catches browser-only code', () => {
    expect(browserOnlyUses(fs.readFileSync(path.join(SRC, 'utils', 'share.ts'), 'utf8'))).toContain('navigator')
    expect(browserOnlyUses("const x = { location: 1 }; const re = 'where|location' // window")).toEqual([])
  })

  it('uses no browser-only code', () => {
    expect(entries.map((f) => path.relative(ROOT, f)), 'expected the Worker to import config.ts and the Bluesky reader').toEqual(
      expect.arrayContaining(['src/constants/config.ts', 'src/lib/bluesky/reader.ts']),
    )
    const seen = new Set<string>()
    const problems: string[] = []
    const visit = (file: string, via: string) => {
      if (seen.has(file)) return
      seen.add(file)
      const rel = path.relative(ROOT, file)
      if (!file.endsWith('.ts') || file.endsWith('.d.ts')) { problems.push(`${rel} (imported by ${via}): only plain .ts files, no .tsx, CSS or assets`); return }
      const source = fs.readFileSync(file, 'utf8')
      for (const use of browserOnlyUses(source)) problems.push(`${rel} (imported by ${via}) uses ${use}`)
      for (const spec of importsOf(source)) {
        if (!spec.startsWith('.')) { problems.push(`${rel} imports the package "${spec}": the Worker only shares plain code from src/`); continue }
        visit(resolve(file, spec), rel)
      }
    }
    for (const e of entries) visit(e, 'worker/')
    expect(problems, problems.join('\n')).toEqual([])
  })
})
