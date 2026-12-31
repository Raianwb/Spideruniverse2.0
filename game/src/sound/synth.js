// Procedural action sounds. Every sample is generated in memory with Web Audio;
// no audio file, network request or additional package is needed.

const clamp = (value, low, high) => Math.max(low, Math.min(high, value))

const profiles = {
  web:     {wave:'sawtooth', from:760, to:185, duration:.16, level:.145, noise:'highpass', cutoff:1250, noiseEnd:520, noiseLevel:.075, noiseDuration:.115},
  release: {wave:'triangle', from:260, to:1420, duration:.21, level:.115, noise:'highpass', cutoff:1750, noiseEnd:740, noiseLevel:.085, noiseDuration:.14},
  launch:  {wave:'sine', from:155, to:720, duration:.23, level:.13, noise:'bandpass', cutoff:380, noiseEnd:820, noiseLevel:.045, noiseDuration:.12},
  zip:     {wave:'square', from:520, to:105, duration:.24, level:.105, noise:'bandpass', cutoff:820, noiseEnd:210, noiseLevel:.07, noiseDuration:.18},
  dive:    {wave:'sawtooth', from:310, to:72, duration:.29, level:.075, noise:'lowpass', cutoff:980, noiseEnd:150, noiseLevel:.115, noiseDuration:.27},
  impact:  {wave:'triangle', from:128, to:38, duration:.31, level:.21, noise:'lowpass', cutoff:420, noiseEnd:115, noiseLevel:.12, noiseDuration:.22},
  ring:    {wave:'sine', from:790, to:1320, duration:.27, level:.105, noise:'highpass', cutoff:2500, noiseEnd:1700, noiseLevel:.025, noiseDuration:.1},
  pow:     {wave:'triangle', from:165, to:48, duration:.36, level:.24, noise:'bandpass', cutoff:260, noiseEnd:90, noiseLevel:.14, noiseDuration:.27},
}

export const SYNTH_EFFECTS = Object.freeze(Object.keys(profiles))

export function createSyntheticSound(context, destination) {
  if (!context?.createBuffer || !destination) throw new TypeError('Web Audio context and destination are required')

  const rate = context.sampleRate || 44100
  const noise = context.createBuffer(1, Math.ceil(rate * .42), rate)
  const samples = noise.getChannelData(0)
  // A gentle deterministic noise bed avoids a random-number loop at runtime.
  let seed = 0x51f15e
  for (let i = 0; i < samples.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    samples[i] = ((seed / 0xffffffff) * 2 - 1) * .8
  }

  const windSource = context.createBufferSource()
  const windHigh = context.createBiquadFilter()
  const windLow = context.createBiquadFilter()
  const windGain = context.createGain()
  windSource.buffer = noise
  windSource.loop = true
  windHigh.type = 'highpass'
  windHigh.frequency.value = 95
  windLow.type = 'lowpass'
  windLow.frequency.value = 720
  windGain.gain.value = 0
  windSource.connect(windHigh)
  windHigh.connect(windLow)
  windLow.connect(windGain)
  windGain.connect(destination)
  windSource.start()

  let disposed = false

  function tone(profile, strength, now) {
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    const peak = Math.max(.0001, profile.level * strength)
    oscillator.type = profile.wave
    oscillator.frequency.setValueAtTime(profile.from, now)
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, profile.to), now + profile.duration)
    envelope.gain.setValueAtTime(.0001, now)
    envelope.gain.exponentialRampToValueAtTime(peak, now + .009)
    envelope.gain.exponentialRampToValueAtTime(.0001, now + profile.duration)
    oscillator.connect(envelope)
    envelope.connect(destination)
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect() }
    oscillator.start(now)
    oscillator.stop(now + profile.duration + .015)
  }

  function noiseBurst(profile, strength, now) {
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const envelope = context.createGain()
    source.buffer = noise
    filter.type = profile.noise
    filter.frequency.setValueAtTime(profile.cutoff, now)
    filter.frequency.exponentialRampToValueAtTime(Math.max(1, profile.noiseEnd), now + profile.noiseDuration)
    envelope.gain.setValueAtTime(.0001, now)
    envelope.gain.exponentialRampToValueAtTime(Math.max(.0001, profile.noiseLevel * strength), now + .006)
    envelope.gain.exponentialRampToValueAtTime(.0001, now + profile.noiseDuration)
    source.connect(filter)
    filter.connect(envelope)
    envelope.connect(destination)
    source.onended = () => { source.disconnect(); filter.disconnect(); envelope.disconnect() }
    source.start(now)
    source.stop(now + profile.noiseDuration + .015)
  }

  function play(name, strength = 1) {
    const profile = profiles[name]
    if (!profile || disposed) return false
    const amount = clamp(Number(strength) || 0, 0, 1.4)
    if (!amount) return false
    const now = context.currentTime
    tone(profile, amount, now)
    noiseBurst(profile, amount, now)
    return true
  }

  function wind(state = {}) {
    if (disposed) return
    const speed = clamp(Number(state.speed) || 0, 0, 140)
    const aerial = ['air','jump','swing','wall','vault'].includes(state.mode)
    const diving = !!state.dive
    const movement = clamp((speed - 5) / 70, 0, 1)
    const target = .125 * movement * (aerial ? 1 : .19) * (diving ? 1.22 : 1)
    const now = context.currentTime
    windGain.gain.setTargetAtTime(target, now, .13)
    windLow.frequency.setTargetAtTime(clamp(540 + speed * 18 + (diving ? 330 : 0), 540, 2600), now, .16)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    const now = context.currentTime
    windGain.gain.cancelScheduledValues(now)
    windGain.gain.setTargetAtTime(0, now, .025)
    try { windSource.stop(now + .12) } catch { /* Already stopped. */ }
    windSource.onended = () => {
      windSource.disconnect(); windHigh.disconnect(); windLow.disconnect(); windGain.disconnect()
    }
  }

  return {play, wind, dispose}
}
