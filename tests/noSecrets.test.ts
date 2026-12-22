import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// No tracked file may hold a key-shaped string, and no .env file may be tracked.
// A key shape is the provider prefix followed by a long run of key characters, so
// prose and patterns that only name a prefix (this file, the docs) do not match.
// Failures report file and line only, never the matched text.

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const KEY_SHAPES: { name: string; pattern: RegExp }[] = [
  { name: 'Anthropic key', pattern: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: 'Google key', pattern: /AIza[0-9A-Za-z_-]{30,}/ },
]

function trackedFiles(): string[] {
  const out = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
  return out.split('\0').filter((file) => file !== '')
}

function isEnvFile(file: string): boolean {
  const name = basename(file)
  return /^\.env(?:\..*)?$/.test(name) && name !== '.env.example'
}

function keyHits(file: string, text: string): string[] {
  const hits: string[] = []
  text.split('\n').forEach((line, index) => {
    for (const shape of KEY_SHAPES) {
      if (shape.pattern.test(line)) hits.push(`${file}:${index + 1}: ${shape.name}`)
    }
  })
  return hits
}

describe('no secrets in the repository', () => {
  it('recognises key shapes and env files', () => {
    const filler = 'x'.repeat(40)
    expect(keyHits('a.ts', `const k = '${'sk-ant-'}${filler}'`)).toEqual(['a.ts:1: Anthropic key'])
    expect(keyHits('a.ts', `\n${'AI'}${'za'}${filler}`)).toEqual(['a.ts:2: Google key'])
    expect(keyHits('a.md', 'keys start with sk-ant- or AIza')).toEqual([])
    expect(isEnvFile('.env')).toBe(true)
    expect(isEnvFile('app/.env.local')).toBe(true)
    expect(isEnvFile('.env.example')).toBe(false)
  })

  it('finds no tracked .env file and no key-shaped string', () => {
    const files = trackedFiles()
    expect(files.length).toBeGreaterThan(0)
    expect(files.filter(isEnvFile)).toEqual([])
    const hits = files.flatMap((file) => {
      const path = join(ROOT, file)
      return existsSync(path) ? keyHits(file, readFileSync(path, 'utf8')) : []
    })
    expect(hits, hits.join('\n')).toEqual([])
  })
})
