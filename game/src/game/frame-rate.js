// Caps drawing independently of the fixed 60 Hz gameplay simulation.
export const FRAME_RATES = Object.freeze(['auto','30','60','90','120'])

export function normalizeFrameRate(value) {
  const mode = String(value ?? 'auto').trim().toLowerCase()
  return FRAME_RATES.includes(mode) ? mode : 'auto'
}

export function frameRateTarget(value) {
  const mode = normalizeFrameRate(value)
  return mode === 'auto' ? null : Number(mode)
}

export function createFrameGate(initial = 'auto') {
  let mode = normalizeFrameRate(initial)
  let next = null
  return {
    get mode() { return mode },
    setMode(value) {
      const updated = normalizeFrameRate(value)
      const changed = updated !== mode
      mode = updated
      next = null
      return changed
    },
    reset() { next = null },
    ready(now, force = false) {
      const target = frameRateTarget(mode)
      if (!target) { next = null; return true }
      const interval = 1000 / target
      if (force || next === null) {
        next = now + interval
        return true
      }
      if (now + 0.05 < next) return false
      // Keep the ideal cadence: 90 FPS on a 120 Hz display alternates
      // one- and two-refresh intervals rather than collapsing to 60 FPS.
      next += interval
      if (next < now - interval) next = now + interval
      return true
    }
  }
}
