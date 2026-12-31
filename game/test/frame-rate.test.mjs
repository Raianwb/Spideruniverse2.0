import assert from 'node:assert/strict'
import test from 'node:test'
import { FRAME_RATES, normalizeFrameRate, frameRateTarget, createFrameGate } from '../src/game/frame-rate.js'
import { readFileSync } from 'node:fs'

const graphicsSource = readFileSync(new URL('../src/graphics.js', import.meta.url), 'utf8')
const mainSource = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')

test('FPS selection accepts only Auto, 30, 60, 90 and 120', () => {
  assert.deepEqual(FRAME_RATES, ['auto','30','60','90','120'])
  for (const value of FRAME_RATES) assert.equal(normalizeFrameRate(value), value)
  assert.equal(normalizeFrameRate('144'), 'auto')
  assert.equal(normalizeFrameRate(null), 'auto')
  assert.equal(frameRateTarget('auto'), null)
  assert.equal(frameRateTarget('30'), 30)
  assert.equal(frameRateTarget('120'), 120)
})

test('30 FPS gate skips intervening 60/120 Hz callbacks', () => {
  const gate = createFrameGate('30')
  assert.equal(gate.ready(0), true)
  assert.equal(gate.ready(8.333), false)
  assert.equal(gate.ready(16.667), false)
  assert.equal(gate.ready(25), false)
  assert.equal(gate.ready(33.334), true)
  assert.equal(gate.ready(50.001), false)
  assert.equal(gate.ready(66.668), true)
})

test('90 FPS alternates refresh intervals on a 120 Hz callback stream', () => {
  const gate = createFrameGate('90')
  const callbacks = Array.from({length:13}, (_, index) => index * (1000 / 120))
  const draws = callbacks.filter(now => gate.ready(now))
  assert.equal(draws.length, 10)
  assert(Math.abs((draws.length - 1) / (draws.at(-1) - draws[0]) * 1000 - 90) < 1)
})

test('60 and 120 FPS caps are respected on a 120 Hz callback stream', () => {
  const callbacks = Array.from({length:13}, (_, index) => index * (1000 / 120))
  const sixty = createFrameGate('60')
  const sixtyDraws = callbacks.filter(now => sixty.ready(now))
  assert.equal(sixtyDraws.length, 7)
  assert(Math.abs((sixtyDraws.length - 1) / (sixtyDraws.at(-1) - sixtyDraws[0]) * 1000 - 60) < 1)
  const oneTwenty = createFrameGate('120')
  assert.equal(callbacks.filter(now => oneTwenty.ready(now)).length, callbacks.length)
})

test('Auto, reset and forced redraw never retain a stale deadline', () => {
  const gate = createFrameGate('30')
  assert.equal(gate.ready(100, true), true)
  assert.equal(gate.ready(116, false), false)
  gate.reset()
  assert.equal(gate.ready(117), true)
  gate.setMode('auto')
  assert.equal(gate.ready(118), true)
  assert.equal(gate.mode, 'auto')
})

test('FPS cap is connected to the live loop without changing the governor', () => {
  assert.ok(graphicsSource.includes('get fps(){'))
  assert.ok(graphicsSource.includes('selectFps,'))
  assert.ok(graphicsSource.includes('shouldDraw(now,force=false)'))
  assert.ok(graphicsSource.includes('frame(seconds,cpu,now,adapt=true)'))
  assert.ok(graphicsSource.includes('if(adapt&&governor.frame(seconds,cpu))resized()'))
  assert.ok(mainSource.includes('gfx.shouldDraw(now,refresh||resize)'))
  assert.ok(mainSource.includes('frameWork+=frame.step+frame.render'))
  assert.ok(mainSource.includes('pace.frame(span,frameWork,now,gfx.fpsTarget!==30)'))
  assert.ok(graphicsSource.includes("createGovernor(quality,{arriving:ask,waits:low,climbs:climb==='on'&&!low})"))
})
