import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { bindWebSocket, updateWebSocket } from '../src/player/web-socket.js'

test('cuff outlet converts character bind space through the bone bind matrix', () => {
  const root = new THREE.Group()
  const forearm = new THREE.Bone()
  const hand = new THREE.Bone()
  forearm.position.set(.12, .82, -.04)
  hand.position.set(.015, .19, .035)
  root.add(forearm)
  forearm.add(hand)
  root.updateMatrixWorld(true)

  // spool() returns the cuff point in character bind space, not mesh-local
  // skinning space. Capture the actual bone-local -> character-bind matrix.
  const cuffInBindSpace = new THREE.Vector3(.018, .027, .061).applyMatrix4(hand.matrixWorld)
  const boneBindMatrix = hand.matrixWorld.clone()
  // Deliberately different mesh inverse-bind matrix: the old implementation
  // incorrectly used this and silently misplaced the wrist outlet.
  const meshInverseBind = new THREE.Matrix4().makeTranslation(-.7, .3, .2)
  assert.ok(meshInverseBind.elements.some((value,i)=>Math.abs(value-boneBindMatrix.clone().invert().elements[i])>.01))

  const exit = bindWebSocket(cuffInBindSpace.clone().multiplyScalar(1000), hand, boneBindMatrix)
  const socket = updateWebSocket(exit)
  assert.ok(socket.distanceTo(cuffInBindSpace) < 1e-6)

  root.position.set(3.2, 1.1, -4.6)
  root.rotation.y = .43
  forearm.rotation.z = -.38
  hand.rotation.x = .29
  root.updateMatrixWorld(true)
  updateWebSocket(exit, socket)

  const expected = exit.point.clone().applyMatrix4(hand.matrixWorld)
  assert.ok(socket.distanceTo(expected) < 1e-6)
  assert.ok(socket.distanceTo(cuffInBindSpace) > .01)
})

test('web socket rejects an unbound or malformed outlet', () => {
  assert.throws(() => updateWebSocket(null), /not been bound/)
})
