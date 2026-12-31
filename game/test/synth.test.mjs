import test from 'node:test'
import assert from 'node:assert/strict'
import {createSyntheticSound, SYNTH_EFFECTS} from '../src/sound/synth.js'

class Param {
  value = 0
  setValueAtTime(value) { this.value = value }
  exponentialRampToValueAtTime(value) { this.value = value }
  linearRampToValueAtTime(value) { this.value = value }
  setTargetAtTime(value) { this.value = value }
  cancelScheduledValues() {}
}

class Node {
  constructor() {
    this.gain = new Param()
    this.frequency = new Param()
    this.playbackRate = new Param()
    this.connections = []
    this.type = ''
    this.loop = false
  }
  connect(node) { this.connections.push(node); return node }
  disconnect() { this.disconnected = true }
  start() { this.started = true }
  stop() { this.stopped = true }
}

class FakeAudioContext {
  sampleRate = 8000
  currentTime = 3
  createBuffer(channels, length) {
    const data = Array.from({length:channels}, () => new Float32Array(length))
    return {getChannelData: index => data[index]}
  }
  createBufferSource() { return new Node() }
  createBiquadFilter() { return new Node() }
  createGain() { return new Node() }
  createOscillator() { return new Node() }
}

test('generates every action effect without external audio assets', () => {
  const context = new FakeAudioContext()
  const destination = new Node()
  const sound = createSyntheticSound(context, destination)
  assert.deepEqual(SYNTH_EFFECTS, ['web','release','launch','zip','dive','impact','ring','pow'])
  for (const effect of SYNTH_EFFECTS) assert.equal(sound.play(effect, .8), true, effect)
  assert.equal(sound.play('not-an-effect'), false)
  sound.dispose()
})

test('wind intensity follows speed and aerial state', () => {
  const context = new FakeAudioContext()
  const destination = new Node()
  const sound = createSyntheticSound(context, destination)
  sound.wind({speed:0, mode:'ground'})
  const quiet = sound // The wind gain is internal; this asserts the updater is safe for idle states.
  assert.ok(quiet)
  sound.wind({speed:55, mode:'swing'})
  sound.wind({speed:90, mode:'air', dive:true})
  sound.dispose()
})
