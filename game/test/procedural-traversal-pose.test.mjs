import test from 'node:test'
import assert from 'node:assert/strict'
import { Bone, Group, Vector3 } from 'three'
import { createProceduralTraversalPose } from '../src/player/procedural-traversal-pose.js'

function mixamoRig() {
  const root = new Group()
  const names = [
    'mixamorig:Hips', 'mixamorig:Spine', 'mixamorig:Spine1', 'mixamorig:Spine2',
    'mixamorig:Neck', 'mixamorig:Head', 'mixamorig:LeftArm', 'mixamorig:LeftForeArm',
    'mixamorig:LeftHand', 'mixamorig:RightArm', 'mixamorig:RightForeArm',
    'mixamorig:RightHand', 'mixamorig:LeftUpLeg', 'mixamorig:LeftLeg',
    'mixamorig:RightUpLeg', 'mixamorig:RightLeg'
  ]
  const bones = names.map(name => { const bone = new Bone(); bone.name = name; root.add(bone); return bone })
  return { root, bones }
}

test('procedural traversal pose resolves the standard Mixamo bone names', () => {
  const { bones } = mixamoRig()
  const pose = createProceduralTraversalPose(bones)
  for (const name of ['hips', 'spine', 'spine1', 'spine2', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'])
    assert.ok(pose.joints[name], `missing procedural joint: ${name}`)
})

test('swing pose changes the torso and limbs, then blends back to bind pose', () => {
  const { root, bones } = mixamoRig()
  const pose = createProceduralTraversalPose(bones, { response: 20 })
  const leftArm = pose.joints.leftArm.bone
  const bind = pose.joints.leftArm.quaternion.clone()
  const action = {
    mode: 'swing',
    anchor: new Vector3(0, 12, 8),
    velocity: new Vector3(18, 5, 4)
  }
  for (let i = 0; i < 30; i++) pose.update(action, 1 / 60, root)
  assert.ok(leftArm.quaternion.angleTo(bind) > .1)
  assert.ok(pose.joints.leftLeg.bone.quaternion.angleTo(pose.joints.leftLeg.quaternion) > .05)
  const grounded = { mode: 'ground', velocity: new Vector3() }
  for (let i = 0; i < 90; i++) pose.update(grounded, 1 / 60, root)
  assert.ok(leftArm.quaternion.angleTo(bind) < .02)
})

test('dive pose opens the arms and folds the torso according to fall speed', () => {
  const { root, bones } = mixamoRig()
  const pose = createProceduralTraversalPose(bones)
  const bind = pose.joints.rightArm.quaternion.clone()
  for (let i = 0; i < 30; i++) pose.update({
    mode: 'dive', dive: true, velocity: new Vector3(0, -28, 5)
  }, 1 / 60, root)
  assert.ok(pose.joints.rightArm.bone.quaternion.angleTo(bind) > .1)
  assert.equal(pose.update({ mode: 'dive', dive: true, velocity: new Vector3(0, -28, 5) }, 1 / 60, root).dive, true)
})
