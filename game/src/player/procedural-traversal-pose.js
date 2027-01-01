import * as T from 'three'
import { spideruniverseRigName } from './rig.js'

const clamp = T.MathUtils.clamp
const smooth = value => { const x = clamp(value, 0, 1); return x * x * (3 - 2 * x) }
const ZERO = new T.Vector3()
const UP = new T.Vector3(0, 1, 0)

function rigKey(value) {
  return spideruniverseRigName(value).toLowerCase()
}

/**
 * Full-body procedural traversal posing for a Mixamo-compatible skeleton.
 * Bone transforms are always authored relative to the imported bind pose;
 * this prevents accumulated rotation/translation drift across frames.
 */
export function createProceduralTraversalPose(bones = [], options = {}) {
  const byName = new Map()
  for (const bone of bones) {
    if (!bone?.isBone) continue
    byName.set(rigKey(bone.name), bone)
  }
  const names = {
    hips: 'hip', spine: 'spine_01', spine1: 'spine_02', spine2: 'spine_03',
    neck: 'neck', head: 'head', leftArm: 'upperarm_l', leftForeArm: 'lowerarm_l',
    leftHand: 'hand_l', rightArm: 'upperarm_r', rightForeArm: 'lowerarm_r',
    rightHand: 'hand_r', leftUpLeg: 'upperleg_l', leftLeg: 'lowerleg_l',
    rightUpLeg: 'upperleg_r', rightLeg: 'lowerleg_r'
  }
  const joints = Object.fromEntries(Object.entries(names).map(([key, name]) => {
    const bone = byName.get(name)
    return [key, bone ? {
      bone, position: bone.position.clone(), quaternion: bone.quaternion.clone(),
      target: new T.Quaternion(), offset: new T.Quaternion()
    } : null]
  }))
  const anchorLocal = new T.Vector3()
  const velocityLocal = new T.Vector3()
  const direction = new T.Vector3()
  const euler = new T.Euler()
  const target = new T.Quaternion()
  const rate = options.response ?? 15
  let gaitPhase = 0

  function set(key, x = 0, y = 0, z = 0) {
    const joint = joints[key]
    if (!joint) return
    euler.set(x, y, z, 'XYZ')
    joint.offset.setFromEuler(euler)
    joint.target.copy(joint.quaternion).multiply(joint.offset)
  }

  function update(action = {}, dt = 1 / 60, root = null, reset = false) {
    const delta = clamp(Number(dt) || 0, 0, .1)
    const mode = action.mode ?? 'air'
    const velocity = action.velocity?.isVector3 ? action.velocity : ZERO
    velocityLocal.copy(velocity)
    if (root) {
      root.updateMatrixWorld(true)
      velocityLocal.transformDirection(root.matrixWorld.clone().invert())
      if (action.anchor?.isVector3) {
        anchorLocal.copy(action.anchor)
        root.worldToLocal(anchorLocal)
      }
    } else anchorLocal.set(0, 0, 0)

    const speed = velocity.length()
    const horizontal = Math.hypot(velocityLocal.x, velocityLocal.z)
    const falling = clamp(Math.max(0, -velocity.y) / 32, 0, 1)
    const fast = clamp(speed / 38, 0, 1)
    const swing = mode === 'swing' || !!action.anchor
    const dive = !!action.dive || mode === 'dive'
    const zip = mode === 'zip' || action.move === 'zip' || action.move === 'point'
    const airborne = !['ground', 'land', 'swim'].includes(mode)
    const grounded = mode === 'ground'
    const landing = mode === 'land'
    const walking = grounded && speed > .35
    const running = walking && speed > 5.2
    const gaitRate = clamp(speed * (running ? .82 : 1.15), .7, 17)
    gaitPhase += delta * gaitRate * (walking ? 1 : 0)
    const stride = walking ? Math.sin(gaitPhase * 2 * Math.PI) : 0
    const opposite = walking ? Math.sin(gaitPhase * 2 * Math.PI + Math.PI) : 0
    const gaitAmount = walking ? clamp(speed / 9, .12, 1) : 0

    // Torso: lean into travel, fold for a dive, and counter-arch under rope load.
    const travelPitch = Math.atan2(-velocityLocal.y, Math.max(.1, horizontal))
    set('hips', airborne ? clamp(travelPitch * .18, -.24, .32) : walking ? .025 * Math.abs(stride) : landing ? -.16 : 0, 0, airborne ? clamp(-velocityLocal.x * .012, -.2, .2) : walking ? -.035 * stride : 0)
    set('spine', dive ? -.42 - .28 * falling : swing ? .12 + fast * .16 : zip ? -.28 : airborne ? -.12 : landing ? .22 : walking ? -.035 * Math.abs(stride) : 0, 0, airborne ? clamp(-velocityLocal.x * .009, -.18, .18) : walking ? .045 * stride : 0)
    set('spine1', dive ? -.28 - .22 * falling : swing ? .18 + fast * .20 : zip ? -.18 : airborne ? -.05 : walking ? .025 * Math.abs(stride) : 0)
    set('spine2', dive ? -.12 : swing ? .10 + fast * .12 : zip ? -.10 : walking ? .018 * stride : 0)
    set('neck', dive ? .12 : swing ? -.08 : 0)
    set('head', dive ? .18 : swing ? -.04 : 0)

    if (swing && action.anchor?.isVector3 && root) {
      direction.copy(anchorLocal).normalize()
      const yaw = Math.atan2(direction.x, direction.z)
      const pitch = Math.atan2(direction.y, Math.max(.001, Math.hypot(direction.x, direction.z)))
      // Both arms reach toward the same anchor; small opposite yaw offsets
      // preserve shoulder clearance while the hands converge on the line.
      set('leftArm', -.95 - pitch * .72, yaw * .28, .48 - yaw * .18)
      set('rightArm', -.95 - pitch * .72, yaw * .28, -.48 - yaw * .18)
      set('leftForeArm', -.72, 0, -.12)
      set('rightForeArm', -.72, 0, .12)
      set('leftHand', -.12, 0, -.08)
      set('rightHand', -.12, 0, .08)
    } else if (dive) {
      set('leftArm', -.18, 0, .92 + .22 * fast)
      set('rightArm', -.18, 0, -.92 - .22 * fast)
      set('leftForeArm', -.18, 0, -.18)
      set('rightForeArm', -.18, 0, .18)
    } else if (zip) {
      set('leftArm', -.88, 0, .32)
      set('rightArm', -.88, 0, -.32)
      set('leftForeArm', -.42, 0, -.12)
      set('rightForeArm', -.42, 0, .12)
    } else if (airborne) {
      set('leftArm', -.12, 0, .82 + .18 * falling)
      set('rightArm', -.12, 0, -.82 - .18 * falling)
      set('leftForeArm', -.25, 0, -.2)
      set('rightForeArm', -.25, 0, .2)
    } else if (walking) {
      set('leftArm', -.08, 0, -.34 * stride * gaitAmount)
      set('rightArm', -.08, 0, -.34 * opposite * gaitAmount)
      set('leftForeArm', -.24 - .10 * gaitAmount, 0, -.08)
      set('rightForeArm', -.24 - .10 * gaitAmount, 0, .08)
      set('leftHand'); set('rightHand')
    } else {
      set('leftArm'); set('rightArm'); set('leftForeArm'); set('rightForeArm')
      set('leftHand'); set('rightHand')
    }

    const knee = swing ? .24 + fast * .58 : dive ? .08 + falling * .24 : airborne ? .18 + falling * .28 : landing ? .34 : walking ? .08 + .46 * Math.max(0, stride) * gaitAmount : 0
    const hipFold = swing ? .22 + fast * .22 : dive ? -.12 : airborne ? .08 : walking ? .12 * stride * gaitAmount : 0
    set('leftUpLeg', hipFold + (walking ? .48 * stride * gaitAmount : 0), 0, swing ? .08 : dive ? .18 : 0)
    set('rightUpLeg', hipFold + (walking ? .48 * opposite * gaitAmount : 0), 0, swing ? -.08 : dive ? -.18 : 0)
    set('leftLeg', -knee, 0, 0)
    set('rightLeg', -(swing ? knee : dive ? knee : airborne ? knee : landing ? knee : walking ? .08 + .46 * Math.max(0, opposite) * gaitAmount : 0), 0, 0)

    const blend = reset ? 1 : 1 - Math.exp(-rate * delta)
    for (const joint of Object.values(joints)) {
      if (!joint) continue
      joint.bone.position.lerp(joint.position, blend)
      joint.bone.quaternion.slerp(joint.target, blend)
    }
    return { mode, speed, swing, dive, zip }
  }

  function reset() {
    for (const joint of Object.values(joints)) {
      if (!joint) continue
      joint.bone.position.copy(joint.position)
      joint.bone.quaternion.copy(joint.quaternion)
      joint.target.copy(joint.quaternion)
    }
  }

  return { update, reset, joints, available: Object.keys(joints).filter(key => joints[key]) }
}
