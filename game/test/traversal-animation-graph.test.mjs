import test from 'node:test'
import assert from 'node:assert/strict'
import { AnimationClip, NumberKeyframeTrack, Object3D } from 'three'
import { createTraversalAnimationGraph } from '../src/player/traversal-animation-graph.js'

const clip = (name) => new AnimationClip(name, 1, [
  new NumberKeyframeTrack('hips.position', [0, 1], [0, 0, 0, 0, 1, 0]),
  new NumberKeyframeTrack('spine.quaternion', [0, 1], [0, 0, 0, 1, 0, .2, 0, .98])
])

test('animation graph maps traversal modes to full-body clip roles', () => {
  const root = new Object3D()
  const graph = createTraversalAnimationGraph(root, [
    clip('Idle'), clip('Running'), clip('Swinging'), clip('Falling'),
    clip('Swing To Land'), clip('Wall Run')
  ])
  assert.ok(graph.roles.includes('idle'))
  assert.ok(graph.roles.includes('run'))
  assert.ok(graph.roles.includes('swing'))
  assert.ok(graph.roles.includes('swingEnter'))
  assert.equal(graph.update({ mode: 'ground' }, 1 / 60, 9), 'run')
  assert.equal(graph.update({ mode: 'swing' }, 1 / 60, 30), 'swingEnter')
  assert.equal(graph.update({ mode: 'swing' }, .1, 30), 'swingEnter')
  for (let i = 0; i < 12; i++) graph.update({ mode: 'swing' }, .1, 30)
  assert.equal(graph.current(), 'swing')
  assert.equal(graph.update({ mode: 'wall', move: 'wallrun' }, 1 / 60, 20), 'wallrun')
})

test('animation graph strips root translation tracks', () => {
  const root = new Object3D()
  const graph = createTraversalAnimationGraph(root, [clip('Idle')])
  assert.ok(graph.roles.includes('idle'))
  graph.update({ mode: 'ground' }, 1 / 60, 0)
  assert.doesNotThrow(() => graph.reset())
})
