import assert from 'node:assert/strict'
import test from 'node:test'
import { CAMERA_PRESETS, cameraPreset, normalizeCameraPreset, readCameraPreset, writeCameraPreset } from '../src/game/input/camera-presets.js'
import { readFileSync } from 'node:fs'

const cameraSource = readFileSync(new URL('../src/game/camera.js', import.meta.url), 'utf8')

test('camera presets respect the existing safe distance range', () => {
  assert.deepEqual(CAMERA_PRESETS.map(preset => preset.id), ['near','medium','far'])
  assert.equal(cameraPreset('near').zoom, 4.15)
  assert.equal(cameraPreset('medium').zoom, 4.65)
  assert(cameraPreset('far').zoom > cameraPreset('medium').zoom)
  assert.match(cameraSource, /state\.zoom\?\?4\.65,4\.15,9\.5/)
  assert.match(cameraSource, /zoom=clamp\(zoom\+change,4\.15,9\.5\)/)
  assert.match(cameraSource, /const want=max\(4\.15,max\(/)
  assert.match(cameraSource, /setZoom\(value\)/)
  assert.match(cameraSource, /selectedZoom=clamp\(Number\.isFinite\(numeric\)\?numeric:4\.65,4\.15,9\.5\)/)
})

test('camera preset storage safely defaults and validates values', () => {
  const values = new Map()
  const storage = {getItem:key => values.get(key) ?? null, setItem:(key,value) => values.set(key,value)}
  assert.equal(readCameraPreset(storage), 'near')
  assert.equal(writeCameraPreset('far', storage), 'far')
  assert.equal(readCameraPreset(storage), 'far')
  assert.equal(writeCameraPreset('unknown', storage), 'near')
  assert.equal(normalizeCameraPreset('unknown'), 'near')
  assert.equal(readCameraPreset({getItem(){throw new Error('blocked')}}), 'near')
})
