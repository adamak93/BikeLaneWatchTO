/* A content file, parsed. Each file is loaded and parsed once, then kept, so going back to a page shows
 * its text straight away. Problems with a file are logged (the checks fail on them too).
 */
import { useEffect, useReducer } from 'react'
import { loadContent } from '../content'
import { parse, type ParseResult } from '../lib/markdown'

const done = new Map<string, ParseResult | Error>()
const loading = new Map<string, Promise<void>>()

function load(path: string): Promise<void> {
  let p = loading.get(path)
  if (!p) {
    p = loadContent(path).then(
      (text) => {
        const result = parse(text, `content/${path}`)
        if (result.problems.length) console.warn(`Content problems:\n${result.problems.join('\n')}`)
        done.set(path, result)
      },
      (e: unknown) => {
        console.error(`content/${path} failed to load`, e)
        done.set(path, e instanceof Error ? e : new Error(String(e)))
      },
    )
    loading.set(path, p)
  }
  return p
}

/** The parsed file ("info/08-privacy.section.md"), an Error if it couldn't load, or undefined while it loads. */
export function useContent(path: string): ParseResult | Error | undefined {
  const [, loaded] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (done.has(path)) return
    let live = true
    load(path).then(() => { if (live) loaded() })
    return () => { live = false }
  }, [path])
  return done.get(path)
}
