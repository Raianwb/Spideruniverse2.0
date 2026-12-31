import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { bindWebSocket, updateWebSocket } from '../src/player/web-socket.js'

test('web socket follows the animated hand bone instead of a weighted forearm-hand midpoint', () => {
  const root = new THREE.Group()
  root.position.set(3.2, 1.1, -4.6)
  root.rotation.y = .43
  const forearm = new THREE.Bone()
  const hand = new THREE.Bone()
  forearm.position.set(.12, .82, -.04)
  hand.position.set(.015, .19, .035)
  root.add(forearm)
  forearm.add(hand)
  root.updateMatrixWorld(true)

  const eyeletInBindSpace = new THREE.Vector3(.018, .027, .061).applyMatrix4(hand.matrixWorld)
  const inverseBind = hand.matrixWorld.clone().invert()
  const exit = bindWebSocket(eyeletInBindSpace.clone().multiplyScalar(1000), hand, inverseBind)
  const socket = updateWebSocket(exit)

  assert.ok(socket.distanceTo(eyeletInBindSpace) < 1e-6)

  forearm.rotation.z = -.38
  hand.rotation.x = .29
  root.updateMatrixWorld(true)
  updateWebSocket(exit, socket)

  const expected = exit.point.clone().applyMatrix4(hand.matrixWorld)
  assert.ok(socket.distanceTo(expected) < 1e-6)
  assert.ok(socket.distanceTo(eyeletInBindSpace) > .01)
})

test('web socket rejects an unbound or malformed outlet', () => {
  assert.throws(() => updateWebSocket(null), /not been bound/)
})
