import { Vector3, MathUtils } from 'three'

const clamp = MathUtils.clamp
const UP = new Vector3(0, 1, 0)
const EPS = 1e-6

/**
 * Deterministic traversal core for Spideruniverse.
 *
 * This module owns velocity integration and movement state, never rendering.
 * The host supplies a capsule sweep against the game's existing world geometry.
 * Collision response is resolved before rope constraints so the character can
 * neither tunnel through the city nor gain energy from a web correction.
 */
export const TRAVERSAL_MODES = Object.freeze([
  'ground', 'jump', 'air', 'swing', 'dive', 'wallrun', 'wallclimb',
  'zip', 'land', 'perch'
])

export function createTraversalState(position = new Vector3()) {
  return {
    position: position.clone(),
    velocity: new Vector3(),
    mode: 'air',
    grounded: false,
    age: 0,
    jumpBuffer: 0,
    coyoteTime: 0,
    anchor: null,
    ropeLength: 0,
    ropeTension: 0,
    swingPhase: 0,
    wallNormal: new Vector3(),
    wallTime: 0,
    diveHeld: false,
    lastGroundY: position.y,
    impactSpeed: 0,
    actionSequence: 0,
    accumulator: 0
  }
}

const setMode = (state, mode) => {
  if (state.mode === mode) return
  state.mode = mode
  state.age = 0
  state.actionSequence++
}

function normalizedInput(input, target) {
  target.set(Number(input?.x) || 0, 0, Number(input?.z) || 0)
  if (target.lengthSq() > 1) target.normalize()
  return target
}

function applyGround(state, wish, input, dt, tuning) {
  const targetSpeed = input.walk ? tuning.walkSpeed : input.sprint ? tuning.sprintSpeed : tuning.runSpeed
  const target = wish.clone().multiplyScalar(targetSpeed)
  const response = wish.lengthSq() > EPS ? tuning.groundAcceleration : tuning.groundBraking
  state.velocity.x = MathUtils.damp(state.velocity.x, target.x, response, dt)
  state.velocity.z = MathUtils.damp(state.velocity.z, target.z, response, dt)
  state.velocity.y = 0
}

function applyAir(state, wish, input, dt, tuning) {
  const horizontal = new Vector3(state.velocity.x, 0, state.velocity.z)
  if (wish.lengthSq() > EPS) {
    const desired = wish.clone().multiplyScalar(tuning.airControlSpeed)
    const delta = desired.sub(horizontal).clampLength(0, tuning.airAcceleration * dt)
    state.velocity.add(delta)
  }
  state.velocity.y -= tuning.gravity * dt
  if (input.dive) {
    state.velocity.y -= tuning.gravity * (tuning.diveGravityMultiplier - 1) * dt
    state.velocity.addScaledVector(wish, tuning.diveAcceleration * dt)
    setMode(state, 'dive')
  } else if (state.mode === 'dive') {
    setMode(state, 'air')
  }
}

function applySwing(state, wish, input, dt, tuning) {
  const offset = state.position.clone().sub(state.anchor)
  const distance = Math.max(EPS, offset.length())
  const radial = offset.multiplyScalar(1 / distance)
  const tangent = state.velocity.clone().addScaledVector(radial, -state.velocity.dot(radial))
  const tangentSpeed = tangent.length()

  // Gravity is projected onto the rope tangent, producing a real pendulum arc.
  const gravity = new Vector3(0, -tuning.gravity, 0)
  const tangentialGravity = gravity.addScaledVector(radial, -gravity.dot(radial))
  state.velocity.addScaledVector(tangentialGravity, dt)

  // Pumping and steering are applied along the current tangent, not toward
  // an arbitrary world-space target. This preserves swing momentum.
  if (tangentSpeed > EPS) {
    const direction = tangent.normalize()
    const pump = clamp(input.pump ?? 0, -1, 1) * tuning.swingPumpAcceleration
    state.velocity.addScaledVector(direction, pump * dt)
  }
  if (wish.lengthSq() > EPS) {
    const side = new Vector3().crossVectors(radial, UP)
    if (side.lengthSq() > EPS) {
      side.normalize()
      const steer = clamp(wish.dot(side), -1, 1)
      state.velocity.addScaledVector(side, steer * tuning.swingSteerAcceleration * dt)
    }
  }
  // Rope length is a hard unilateral constraint; remove only outward radial
  // velocity. The host collision sweep still owns the final position.
  const predicted = state.position.clone().addScaledVector(state.velocity, dt)
  const nextOffset = predicted.sub(state.anchor)
  if (nextOffset.length() > state.ropeLength) {
    nextOffset.setLength(state.ropeLength)
    state.position.copy(state.anchor).add(nextOffset)
    const outward = state.velocity.dot(radial)
    if (outward > 0) state.velocity.addScaledVector(radial, -outward)
  }
  state.ropeTension = Math.max(0, state.velocity.dot(radial))
  state.velocity.multiplyScalar(Math.max(0, 1 - tuning.swingDrag * dt))
}

const DEFAULT_TUNING = Object.freeze({
  gravity: 29,
  walkSpeed: 3.2,
  runSpeed: 8.5,
  sprintSpeed: 17,
  groundAcceleration: 18,
  groundBraking: 25,
  airControlSpeed: 12,
  airAcceleration: 9,
  diveGravityMultiplier: 1.75,
  diveAcceleration: 11,
  swingPumpAcceleration: 32,
  swingSteerAcceleration: 22,
  swingDrag: .10,
  jumpVelocity: 15.5,
  swingJumpVelocity: 8,
  maxSpeed: 92,
  fixedStep: 1 / 120,
  maxSubsteps: 12,
  capsuleRadius: .42,
  capsuleHeight: 1.85
})

/**
 * Step the traversal state. sweepCapsule(from, displacement, radius, height)
 * returns { position, normal, grounded, groundY } or null when unobstructed.
 * Optional findAnchor(origin, direction, reach) returns a real world anchor.
 */
export function stepTraversal(state, input = {}, dt = 1 / 60, environment = {}, overrides = {}) {
  const tuning = { ...DEFAULT_TUNING, ...overrides }
  const frame = clamp(Number(dt) || 0, 0, .1)
  state.accumulator = Math.min(state.accumulator + frame, tuning.fixedStep * tuning.maxSubsteps)
  const wish = normalizedInput(input.move, new Vector3())
  const steps = Math.min(tuning.maxSubsteps, Math.floor(state.accumulator / tuning.fixedStep))
  for (let i = 0; i < steps; i++) {
    const h = tuning.fixedStep
    state.age += h
    state.jumpBuffer = input.jumpPressed ? .12 : Math.max(0, state.jumpBuffer - h)
    state.coyoteTime = state.grounded ? .11 : Math.max(0, state.coyoteTime - h)

    if (input.swingPressed && !state.anchor && environment.findAnchor) {
      const found = environment.findAnchor(state.position, input.aimDirection, input.webReach ?? 90)
      if (found?.isVector3 || found?.point?.isVector3) {
        state.anchor = (found.isVector3 ? found : found.point).clone()
        state.ropeLength = clamp(state.position.distanceTo(state.anchor), 5, tuning.webMaximumLength ?? 90)
        setMode(state, 'swing')
      }
    }
    if (input.releaseWeb && state.anchor) {
      state.anchor = null
      state.ropeLength = 0
      setMode(state, 'air')
    }

    if (state.grounded) {
      if (state.jumpBuffer > 0 && state.coyoteTime > 0) {
        state.velocity.y = tuning.jumpVelocity
        state.grounded = false
        state.jumpBuffer = state.coyoteTime = 0
        setMode(state, 'jump')
      } else {
        applyGround(state, wish, input, h, tuning)
      }
    } else if (state.anchor) {
      applySwing(state, wish, input, h, tuning)
    } else {
      applyAir(state, wish, input, h, tuning)
    }

    state.velocity.clampLength(0, tuning.maxSpeed)
    const displacement = state.velocity.clone().multiplyScalar(h)
    const hit = environment.sweepCapsule?.(
      state.position, displacement, tuning.capsuleRadius, tuning.capsuleHeight
    )
    if (hit?.position?.isVector3) {
      state.position.copy(hit.position)
      if (hit.normal?.isVector3) {
        const into = state.velocity.dot(hit.normal)
        if (into < 0) state.velocity.addScaledVector(hit.normal, -into)
      }
      const landed = hit.grounded === true
      if (landed) {
        state.impactSpeed = Math.max(0, -state.velocity.y)
        state.velocity.y = 0
        state.grounded = true
        state.lastGroundY = hit.groundY ?? state.position.y
        state.anchor = null
        state.ropeLength = 0
        setMode(state, 'land')
      }
    } else {
      state.position.add(displacement)
      state.grounded = false
      if (state.mode === 'land') setMode(state, 'air')
    }

    if (state.anchor) {
      const rope = state.position.clone().sub(state.anchor)
      const distance = rope.length()
      if (distance > state.ropeLength) {
        rope.setLength(state.ropeLength)
        state.position.copy(state.anchor).add(rope)
        const radial = rope.normalize()
        const outward = state.velocity.dot(radial)
        if (outward > 0) state.velocity.addScaledVector(radial, -outward)
      }
    }
    if (state.mode === 'land' && state.age > .22) setMode(state, 'ground')
  }
  state.accumulator -= steps * tuning.fixedStep
  return state
}

export function releaseSwing(state, forward = new Vector3(), tuning = {}) {
  if (!state.anchor) return false
  const direction = forward.clone().setY(0)
  if (direction.lengthSq() > EPS) direction.normalize()
  state.velocity.addScaledVector(direction, tuning.releaseForward ?? 4)
  state.velocity.y += tuning.releaseLift ?? 3
  state.anchor = null
  state.ropeLength = 0
  setMode(state, 'air')
  return true
}
