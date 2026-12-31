import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setHiddenIfPresent, focusIfPresent } from '../src/game/input/dom.js'

const overlay = readFileSync(
  new URL('../src/game/input/overlay.js', import.meta.url), 'utf8'
)
const menu = readFileSync(
  new URL('../src/game/input/menu.js', import.meta.url), 'utf8'
)

test('single-player overlay tolerates the absent leaderboard button', () => {
  assert.doesNotMatch(menu, /data-do=["']board["']/)
  assert.match(
    overlay,
    /setHiddenIfPresent\(leaders,\s*!state\.board\)/
  )
  assert.match(
    overlay,
    /leaders\s*&&\s*leaders\.hidden\s*===\s*state\.board/
  )
})

test('hiding an optional missing element does not throw', () => {
  assert.equal(setHiddenIfPresent(null, true), false)

  const element = { hidden: false }
  assert.equal(setHiddenIfPresent(element, true), true)
  assert.equal(element.hidden, true)
})

test('menu focus falls back when the leaderboard element is absent', () => {
  let focused = false
  const fallback = {
    isConnected: true,
    focus(options) {
      focused = options?.preventScroll === true
    }
  }

  assert.equal(focusIfPresent(null, fallback), true)
  assert.equal(focused, true)
})
