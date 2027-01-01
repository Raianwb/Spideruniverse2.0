import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('default mission is a timed sequence of speed rings with split HUD', () => {
  const route = read('../src/game/routes/course.js')
  const hud = read('../src/game/routes/hud.js')
  const logic = read('../src/game/routes.js')
  const block = route.match(/export const rings = \[([\s\S]*?)\n\]/)?.[1]
  assert.ok(block, 'default speed-ring mission must be defined')
  assert.equal((block.match(/\[[^\[\]\n]+\]/g) || []).length, 17)
  assert.match(route, /export const windows = \{novice:\[60,90\],expert:\[40,50\]\}/)
  assert.match(route, /export const legs = /)
  assert.match(hud, /\.watch\s*\{/)
  assert.match(hud, /\.split/)
  assert.match(logic, /run\.elapsed/)
  assert.match(logic, /news\.push\(\{type:'pass'/)
})

test('swing animation articulates both arms and legs through the remapped rig', () => {
  const acrobat = read('../src/player/acrobat.js')
  const movement = read('../src/player/movement.js')
  const rig = read('../src/player/rig.js')
  assert.match(acrobat, /function swing\(age,v,action,beat,righting\)/)
  assert.match(acrobat, /function arm\(side,\.\.\.angles\)/)
  assert.match(acrobat, /function leg\(side,frame,lift,open,out,knee,point,bank=0\)/)
  assert.match(acrobat, /pull\(h,anchor,lastBend\)/)
  assert.match(acrobat, /leg\(foot,base,/)
  assert.match(acrobat, /leg\(-foot,base,/)
  assert.match(movement, /import \{ acrobat \} from '\.\/acrobat\.js'/)
  assert.match(acrobat, /else if\(mode==='swing'\)/)
  assert.match(acrobat, /swing\(age,v,action,beat,righting\)/)
  assert.match(rig, /upperarm_l/)
  assert.match(rig, /lowerleg_r/)
})

test('web cable starts at the rigid hand-bone socket selected by the swing motor', () => {
  const player = read('../src/player/index.js')
  const socket = read('../src/player/web-socket.js')
  const fiber = read('../src/game/fiber.js')
  assert.match(player, /side > 0 \? 'hand_l' : 'hand_r'/)
  assert.match(player, /bindWebSocket\(p,table\.bones\[index\],table\.bind\[index\]\)/)
  assert.match(player, /worldToBoneBind = table\.bind\[index\]\.clone\(\)\.invert\(\)/)
  assert.match(player, /applyMatrix4\(worldToBoneBind\)/)
  assert.doesNotMatch(player, /bindWebSocket\(p,table\.bones\[index\],actor\.skeleton\.boneInverses/)
  assert.match(player, /updateWebSocket\(webExits\[i\],webSockets\[i\]\)/)
  assert.match(socket, /applyMatrix4\(exit\.bone\.matrixWorld\)/)
  assert.match(fiber, /player\.webSockets\?\.\[i\]/)
  assert.match(fiber, /reels\[i\]\.step\(t,dt,outlet,anchor/)
})

test('synthesized sounds are connected to live player actions and ring passes', () => {
  const main = read('../src/main.js')
  const sound = read('../src/sound.js')
  const synth = read('../src/sound/synth.js')
  for (const cue of ["synth('web'", "synth('release'", "synth('launch'", "synth('zip'", "synth('dive'", "synth('impact'", "synth('ring'"]) {
    assert.ok(main.includes(cue), `missing game event ${cue}`)
  }
  assert.match(sound, /createSyntheticSound/)
  assert.match(synth, /createBufferSource/)
  assert.match(synth, /function wind\(state/)
})

test('ground locomotion has differentiated walk and sprint arm follow-through', () => {
  const movement = read('../src/player/movement.js')
  assert.match(movement, /const armSnap=sin\(phase/)
  assert.match(movement, /move\*\(\.035\+\.055\*run\)\*armSnap/)
  assert.match(movement, /run\*\(\.105\+\.095\*dash\)/)
  assert.match(movement, /\.035\*run\*armSnap/)
})

test('web release has a timed recoil and free-arm recovery in the air', () => {
  const acrobat = read('../src/player/acrobat.js')
  assert.match(acrobat, /const recoil=toss\*\(1-open\)/)
  assert.match(acrobat, /h\*13\*recoil/)
  assert.match(acrobat, /10\*recoil\)\)\.multiply\(yaw/)
  assert.match(acrobat, /\+18\*recoil/)
  assert.match(acrobat, /beat\.origin==='release' && beat\.age<\.46/)
})


test('free flight has stronger gravity, lower terminal drift and heavier steering', () => {
  const motor = read('../src/game/motor.js')
  assert.match(motor, /export const G = 27\.5/)
  assert.match(motor, /AIR_LEAN = 9\.5, AIR_TURN = \.58/)
  assert.match(motor, /G\*\(1-\.28\*hang\)/)
  assert.match(motor, /const terminal = dive \? 96 : 92/)
})

test('character rendering adds a controlled cool rim light', () => {
  const render = read('../src/render/index.js')
  assert.match(render, /Spideruniverse cool character rim/)
  assert.match(render, /characterRim\.intensity = \.62-\.18\*night/)
})
