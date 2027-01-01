import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createTraversalState, stepTraversal, releaseSwing } from '../src/game/traversal-core.js'

test('fixed-step traversal buffers a jump and enters airborne mode', () => {
  const state = createTraversalState(new Vector3(0, 0, 0))
  state.grounded = true
  stepTraversal(state, { jumpPressed: true, move: { x: 0, z: 1 } }, 1 / 60)
  assert.equal(state.grounded, false)
  assert.equal(state.mode, 'jump')
  assert.ok(state.velocity.y > 14)
  assert.ok(state.position.y > 0)
})

test('swing attachment uses a supplied real anchor and enforces rope length', () => {
  const state = createTraversalState(new Vector3(0, 8, 0))
  state.velocity.set(8, 0, 0)
  const anchor = new Vector3(0, 15, 0)
  stepTraversal(state, { swingPressed: true, move: { x: 1, z: 0 } }, 1 / 60, {
    findAnchor: () => anchor
  })
  assert.equal(state.mode, 'swing')
  assert.ok(state.anchor?.equals(anchor))
  assert.ok(state.position.distanceTo(anchor) <= state.ropeLength + 1e-4)
})

test('release detaches the web and preserves forward momentum', () => {
  const state = createTraversalState(new Vector3(0, 8, 0))
  state.anchor = new Vector3(0, 15, 0)
  state.ropeLength = 7
  state.velocity.set(12, 1, 0)
  assert.equal(releaseSwing(state, new Vector3(0, 0, 1)), true)
  assert.equal(state.anchor, null)
  assert.equal(state.mode, 'air')
  assert.ok(state.velocity.z > 3)
  assert.ok(state.velocity.x >= 12)
})

test('jump input survives a frame with no fixed simulation substep', () => {
  const state = createTraversalState(new Vector3(0, 0, 0))
  state.grounded = true
  stepTraversal(state, { jumpPressed: true }, 1 / 240)
  assert.equal(state.mode, 'air')
  assert.ok(state.jumpBuffer > 0)
  stepTraversal(state, {}, 1 / 240)
  assert.equal(state.mode, 'jump')
  assert.ok(state.velocity.y > 14)
})
