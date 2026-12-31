import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { secondaryMotion } from '../src/player/secondary-motion.js'

function rig() {
  const names = ['spine_01','spine_02','spine_03','neck','head',
    'shoulder_l','upperarm_l','lowerarm_l','upperleg_l','lowerleg_l',
    'shoulder_r','upperarm_r','lowerarm_r','upperleg_r','lowerleg_r']
  return { joints: Object.fromEntries(names.map(name => [name,{b:{quaternion:new THREE.Quaternion()}}])) }
}

test('secondary motion adds finite inertial follow-through to the existing pose', () => {
  const skeleton = rig()
  const update = secondaryMotion(skeleton)
  update(1/60,{mode:'ground',velocity:new THREE.Vector3(0,0,0)},0,true)
  update(1/60,{mode:'air',velocity:new THREE.Vector3(12,3,22),age:.08},.12,false)
  update(1/60,{mode:'swing',move:'swing',hand:1,tension:1.1,
    velocity:new THREE.Vector3(24,8,31),age:.12},.2,false)
  const changed = Object.values(skeleton.joints).some(({b}) => Math.abs(b.quaternion.x)+Math.abs(b.quaternion.y)+Math.abs(b.quaternion.z)>1e-5)
  assert.equal(changed,true)
  for (const {b} of Object.values(skeleton.joints)) {
    assert.ok(Number.isFinite(b.quaternion.x))
    assert.ok(Number.isFinite(b.quaternion.y))
    assert.ok(Number.isFinite(b.quaternion.z))
    assert.ok(Number.isFinite(b.quaternion.w))
    assert.ok(Math.abs(b.quaternion.length()-1)<1e-5)
  }
})

test('secondary motion preserves the anchor-loaded arm IK and counterbalances with the free arm', () => {
  const skeleton = rig()
  const update = secondaryMotion(skeleton)
  const loadedPose = new THREE.Quaternion().setFromEuler(new THREE.Euler(.61,-.24,.17))
  skeleton.joints.shoulder_l.b.quaternion.copy(loadedPose)
  skeleton.joints.upperarm_l.b.quaternion.copy(loadedPose)
  skeleton.joints.lowerarm_l.b.quaternion.copy(loadedPose)
  const before = ['shoulder_l','upperarm_l','lowerarm_l'].map(name =>
    skeleton.joints[name].b.quaternion.clone())
  const action = {mode:'swing',move:'swing',hand:1,tension:1.2,
    velocity:new THREE.Vector3(26,7,34),age:.2}
  update(1/60,action,.15,true)
  for (let i=0;i<12;i++) update(1/60,action,.15,false)
  for (const [i,name] of ['shoulder_l','upperarm_l','lowerarm_l'].entries()) {
    assert.ok(skeleton.joints[name].b.quaternion.angleTo(before[i])<1e-8,
      name+' must retain the anchor-driven IK pose')
  }
  assert.ok(skeleton.joints.upperarm_r.b.quaternion.angleTo(
    new THREE.Quaternion())>.03,'free arm should receive counterbalance')
})

test('secondary motion safely handles reset and missing action', () => {
  const update = secondaryMotion(rig())
  assert.doesNotThrow(() => update(0,null,0,true))
  assert.doesNotThrow(() => update(1/60,{mode:'ground'},0,false))
})
