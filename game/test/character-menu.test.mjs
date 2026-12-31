import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const menu = readFileSync(new URL('../src/game/input/menu.js', import.meta.url), 'utf8')
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
const outfits = readFileSync(new URL('../src/game/input/outfits.js', import.meta.url), 'utf8')
const graphics = readFileSync(new URL('../src/game/input/graphics-panel.js', import.meta.url), 'utf8')

test('the local Characters panel is reachable from the offline pause menu', () => {
  assert.match(menu, /tile\('characters','Characters','people'\)/)
  assert.match(main, /ui\.menu\.offer\(character,'characters'\)/)
  assert.match(outfits, /outfit-title\">Characters/)
  assert.match(outfits, /label:'Characters'/)
  assert.doesNotMatch(menu, /tile\('entry','Account'/)
})
