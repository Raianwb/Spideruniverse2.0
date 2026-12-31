import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const main = readFileSync(
  new URL('../src/main.js', import.meta.url), 'utf8'
)
const live = readFileSync(
  new URL('../src/game/live.js', import.meta.url), 'utf8'
)

test('main imports the existing course button and map panel', () => {
  assert.match(live, /export function courseButton\s*\(/)
  assert.match(live, /export function mapPanel\s*\(/)
  assert.match(
    main,
    /import\s*\{\s*courseButton\s*,\s*mapPanel\s*\}\s*from\s*['"]\.\/game\/live\.js['"]/
  )
  assert.match(main, /courseButton\(\{open:/)
  assert.match(main, /mapPanel\(\{courses:/)
})
