import { icon } from './ink.js'

export const CAMERA_PRESETS = Object.freeze([
  {id:'near',name:'Perto',zoom:4.15},
  {id:'medium',name:'Médio',zoom:4.65},
  {id:'far',name:'Longe',zoom:6.4}
])
const STORAGE_KEY = 'spideruniverse-camera-distance'

export function normalizeCameraPreset(value) {
  return CAMERA_PRESETS.some(preset => preset.id === value) ? value : 'near'
}
export function cameraPreset(value) {
  return CAMERA_PRESETS.find(preset => preset.id === normalizeCameraPreset(value))
}
export function readCameraPreset(storage) {
  try {
    const target = storage ?? globalThis.localStorage
    return normalizeCameraPreset(target?.getItem(STORAGE_KEY))
  } catch {
    return 'near'
  }
}
export function writeCameraPreset(value, storage) {
  const mode = normalizeCameraPreset(value)
  try {
    const target = storage ?? globalThis.localStorage
    target?.setItem(STORAGE_KEY, mode)
  } catch { /* Camera controls remain usable when storage is unavailable. */ }
  return mode
}
export function cameraButton({current = () => 'near', select = () => {}} = {}) {
  const node = document.createElement('button')
  node.type = 'button'
  node.className = 'camera-preset'
  node.innerHTML = icon('auto') + '<span></span>'
  function paint() {
    const preset = cameraPreset(current())
    node.dataset.cameraPreset = preset.id
    node.querySelector('span').textContent = preset.name
    node.setAttribute('aria-label', 'Distância da câmera: ' + preset.name + '. Toque para alternar.')
    node.title = 'Câmera: ' + preset.name
  }
  node.addEventListener('click', () => {
    const index = CAMERA_PRESETS.findIndex(preset => preset.id === normalizeCameraPreset(current()))
    const next = CAMERA_PRESETS[(index + 1) % CAMERA_PRESETS.length]
    select(next.id)
    paint()
  })
  paint()
  return {node, paint}
}
