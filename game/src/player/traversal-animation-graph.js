import { AnimationMixer, LoopOnce, LoopRepeat, MathUtils } from 'three'

const clamp = MathUtils.clamp
const canonical = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')
const aliases = {
  idle: ['idle', 'breathingidle'],
  walk: ['walking', 'walk', 'startwalking'],
  run: ['running', 'run'],
  jump: ['jumping', 'jumping1', 'runningjump', 'runningtakeoff'],
  fall: ['falling', 'flying'],
  swingEnter: ['startswinging', 'webcatch', 'jumpingtohanging'],
  swing: ['swinging', 'swinging1', 'swinga', 'swingb'],
  release: ['flipkick', 'stylishflip', 'frontflip'],
  land: ['swingtoland', 'fallingtolanding', 'softland'],
  roll: ['fallingtoroll', 'runtorolling', 'quickrolltorun'],
  wallrun: ['wallrun', 'wallrunledge'],
  wallclimb: ['lowcrawl', 'runningcrawl', 'wallcrawl'],
  zip: ['webcatch', 'webzip'],
  perch: ['malecrouchpose', 'perch']
}
const ONCE = new Set(['jump', 'swingEnter', 'release', 'land', 'roll'])
const LOOP = new Set(['idle', 'walk', 'run', 'fall', 'swing', 'wallrun', 'wallclimb', 'zip', 'perch'])

function isUsableClip(clip) {
  return !!clip &&
    typeof clip.name === 'string' &&
    Number.isFinite(clip.duration) &&
    Array.isArray(clip.tracks) &&
    typeof clip.clone === 'function'
}

function findClip(clips, names) {
  const wanted = names.map(canonical)
  return clips.find(clip => wanted.includes(canonical(clip.name))) ?? null
}

export function createTraversalAnimationGraph(root, sourceClips = [], options = {}) {
  if (!root?.isObject3D) throw new TypeError('Animation graph requires a Three.js character root.')
  const clips = (Array.isArray(sourceClips) ? sourceClips : []).filter(isUsableClip)
  const mixer = new AnimationMixer(root)
  const library = new Map()
  const actions = new Map()
  const fade = clamp(options.fadeSeconds ?? .16, .04, .5)
  const rootNames = new Set(['root', 'armature', 'scene', 'mixamorigroot', 'hipsroot'])

  for (const [role, names] of Object.entries(aliases)) {
    const clip = findClip(clips, names)
    if (!clip || library.has(role)) continue
    const safeTracks = clip.tracks.filter(track => {
      const path = String(track.name).split('.').at(-1)
      const node = String(track.name).split('.')[0]
      return path !== 'position' && path !== 'scale' && !rootNames.has(canonical(node))
    })
    if (!safeTracks.length) continue
    const safe = clip.clone()
    safe.tracks = safeTracks
    library.set(role, safe)
    const action = mixer.clipAction(safe)
    action.enabled = true
    action.clampWhenFinished = ONCE.has(role)
    action.setLoop(ONCE.has(role) ? LoopOnce : LoopRepeat, ONCE.has(role) ? 1 : Infinity)
    action.setEffectiveWeight(0)
    actions.set(role, action)
  }

  // If the imported set has no dedicated entry animation, reuse a separate
  // copy of the swing clip as a one-shot transition instead of falling back
  // to idle when the player first attaches to a web.
  if (!actions.has('swingEnter') && actions.has('swing')) {
    const entry = library.get('swing').clone()
    entry.name = `${entry.name || 'Swing'}__entry`
    library.set('swingEnter', entry)
    const action = mixer.clipAction(entry)
    action.enabled = true
    action.clampWhenFinished = true
    action.setLoop(LoopOnce, 1)
    action.setEffectiveWeight(0)
    actions.set('swingEnter', action)
  }

  let current = null
  let previous = null
  let clock = 0
  let pendingLanding = false
  let previousMode = null
  let swingEntryActive = false

  function choose(action = {}, speed = 0, enteringSwing = false) {
    const mode = action.mode ?? 'air'
    const move = action.move
    if (mode === 'swing') return enteringSwing ? 'swingEnter' : 'swing'
    if (mode === 'zip' || move === 'zip' || move === 'point') return 'zip'
    if (mode === 'wall' || mode === 'vault') return move === 'wallrun' ? 'wallrun' : 'wallclimb'
    if (mode === 'land') return move === 'roll' ? 'roll' : 'land'
    if (mode === 'jump') return 'jump'
    if (mode === 'air') return action.dive ? 'fall' : (action.velocity?.y ?? 0) < -2 ? 'fall' : 'jump'
    if (mode === 'ground') {
      if (move === 'roll') return 'roll'
      if (move === 'wallrun') return 'wallrun'
      if (speed > 6) return 'run'
      if (speed > .55) return 'walk'
      return 'idle'
    }
    if (mode === 'perch') return 'perch'
    return 'idle'
  }

  function play(role) {
    if (!role || !actions.has(role)) role = actions.has('idle') ? 'idle' : null
    if (role === current) return
    previous = current
    current = role
    const next = role ? actions.get(role) : null
    const old = previous ? actions.get(previous) : null
    if (next) {
      next.reset()
      next.enabled = true
      next.setEffectiveTimeScale(1)
      next.setEffectiveWeight(1)
      if (old && old !== next) next.crossFadeFrom(old, fade, true)
      next.play()
    }
    if (old && !next) old.fadeOut(fade)
  }

  function update(action, dt, speed = 0) {
    const delta = clamp(Number(dt) || 0, 0, .1)
    clock += delta
    const mode = action?.mode ?? 'air'
    const enteringSwing = mode === 'swing' && previousMode !== 'swing'
    if (enteringSwing) swingEntryActive = actions.has('swingEnter')
    if (mode !== 'swing') swingEntryActive = false

    const entryAction = actions.get('swingEnter')
    if (swingEntryActive && current === 'swingEnter' && entryAction &&
        entryAction.time >= entryAction.getClip().duration - .03) {
      swingEntryActive = false
    }

    const landed = previousMode !== null && previousMode !== 'ground' && previousMode !== 'land' && (mode === 'land' || mode === 'ground') && (action?.impact ?? 0) > 0
    if (landed) pendingLanding = true
    const role = pendingLanding ? (action?.move === 'roll' ? 'roll' : 'land') : choose(action, speed, swingEntryActive)
    play(role)
    const active = current ? actions.get(current) : null
    if (active && LOOP.has(current)) {
      const rate = current === 'run' ? clamp(speed / 8.5, .72, 1.55)
        : current === 'walk' ? clamp(speed / 3.2, .7, 1.5)
        : current === 'swing' ? clamp(1 + (action?.velocity?.y ?? 0) / 65, .72, 1.3)
        : 1
      active.setEffectiveTimeScale(rate)
    }
    mixer.update(delta)
    if (pendingLanding && active && active.time >= active.getClip().duration - .03) pendingLanding = false
    previousMode = mode
    return current
  }

  function reset() {
    mixer.stopAllAction()
    for (const action of actions.values()) action.reset().setEffectiveWeight(0)
    current = previous = previousMode = null
    pendingLanding = false
    swingEntryActive = false
    clock = 0
  }

  return { update, reset, mixer, roles: [...library.keys()], current: () => current }
}
