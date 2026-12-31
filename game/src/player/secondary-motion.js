import * as T from 'three'

const clamp = T.MathUtils.clamp
const damp = (a,b,k,dt) => a + (b-a) * (1-Math.exp(-k*dt))
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a))
const qx = new T.Quaternion(), qy = new T.Quaternion(), qz = new T.Quaternion()
const axisX = new T.Vector3(1,0,0), axisY = new T.Vector3(0,1,0), axisZ = new T.Vector3(0,0,1)

// Small inertial corrections layered over the authored/procedural action poses.
// The root remains owned by the physics motor; this module only adds secondary
// follow-through to the existing skeleton and never changes collision state.
export function secondaryMotion(rig) {
  const {joints} = rig
  const previous = new T.Vector3(), local = new T.Vector3(), accel = new T.Vector3()
  const state = { roll:0, pitch:0, yaw:0, recoil:0, wall:0, dive:0, swing:0 }
  const targets = { roll:0, pitch:0, yaw:0, recoil:0, wall:0, dive:0, swing:0 }
  let lastYaw = 0, seeded = false

  function add(name, x=0, y=0, z=0, weight=1) {
    const bone = joints[name]?.b
    if (!bone || weight <= 0) return
    qx.setFromAxisAngle(axisX, x*weight)
    qy.setFromAxisAngle(axisY, y*weight)
    qz.setFromAxisAngle(axisZ, z*weight)
    bone.quaternion.multiply(qy).multiply(qx).multiply(qz).normalize()
  }

  return function update(dt, action, rootYaw, reset=false) {
    if (!action || !dt) {
      if (reset) { seeded=false; for (const key of Object.keys(state)) state[key]=0 }
      return
    }
    const step = clamp(dt, 0, .05)
    const velocity = action.velocity || local.set(0,0,0)
    local.copy(velocity).applyAxisAngle(axisY, -rootYaw)
    if (!seeded || reset) {
      previous.copy(local); lastYaw=rootYaw; seeded=true
      accel.set(0,0,0)
    } else {
      accel.subVectors(local, previous).multiplyScalar(1/Math.max(.001,step))
      previous.copy(local)
    }
    const yawRate = step ? wrap(rootYaw-lastYaw)/step : 0
    lastYaw = rootYaw
    const mode = action.mode || 'ground'
    const move = action.move || ''
    const speed = local.length()
    const tension = clamp(action.tension ?? 0, 0, 1.5)
    const wall = mode==='wall' || move==='wallrun'
    const dive = !!action.dive
    const zip = move==='zip' || move==='point' || move==='launch'
    const landing = mode==='land'
    const lateral = clamp(accel.x/34,-1,1)
    const longitudinal = clamp(accel.z/42,-1,1)

    targets.roll = clamp(-lateral*.105 - clamp(yawRate/5,-1,1)*.075,-.17,.17)
    targets.pitch = clamp(-longitudinal*.055,-.09,.09)
    targets.yaw = clamp(-yawRate*.018,-.10,.10)
    targets.recoil = landing ? clamp((action.impact||0)/48,0,1) : zip ? .42 : 0
    targets.wall = wall ? 1 : 0
    targets.dive = dive ? 1 : 0
    targets.swing = mode==='swing' ? clamp(.32+tension*.48,0,1) : 0

    for (const key of Object.keys(state)) state[key]=damp(state[key],targets[key],key==='wall'||key==='dive'?10:14,step)
    const r=state.roll, p=state.pitch, y=state.yaw
    const brace=state.recoil
    const wallWeight=state.wall, diveWeight=state.dive, swingWeight=state.swing
    const wind = Math.sin((action.age||0)*8.5)*.012*clamp(speed/24,0,1)

    // Torso counter-rotation: shoulders lag behind the hips on hard turns,
    // then settle without a one-frame snap when the player changes direction.
    add('spine_01', p*.35 + brace*.055, y*.18, r*.32)
    add('spine_02', p*.55 - diveWeight*.035, y*.34, r*.58)
    add('spine_03', p*.75 + wind - diveWeight*.045, y*.48, r*.72)
    add('neck', -p*.28, -y*.42, -r*.24)
    add('head', -p*.34, -y*.58, -r*.32)

    // Shoulder/forearm follow-through, kept subtle so the primary web pose
    // remains readable. A loaded web arm is stabilised; the free arm trails.
    for (const side of [1,-1]) {
      const suffix=side>0?'_l':'_r'
      const loaded = mode==='swing' && (action.hand||1)===side
      const armLoad = loaded ? 1-swingWeight*.72 : 1
      const lag = r*side*.22 + y*side*.16
      add('shoulder'+suffix, -diveWeight*.035 + wallWeight*.035, lag*.25, lag*.55, armLoad)
      add('upperarm'+suffix, -wind*.45 - diveWeight*.025, lag*.18, lag*.38, armLoad)
      add('lowerarm'+suffix, brace*.075 + (zip ? .035 : 0), -lag*.12, -lag*.16, armLoad)
      add('upperleg'+suffix, -brace*.035 + diveWeight*.025, -lag*.08, -r*side*.08)
      add('lowerleg'+suffix, brace*.07 + diveWeight*.035, 0, 0)
    }
  }
}
