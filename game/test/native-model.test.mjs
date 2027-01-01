import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { isSpideruniverseFaceMesh, isSpideruniverseWebWing, setSpideruniverseFaceDoubleSided, spideruniverseFaceNodeName } from '../src/player/atelier.js'
import { webReach } from '../src/game/motion/hooks.js'
import { chooseFlightPath, flightStyle } from '../src/player/flight-style.js'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const player = read('../src/player/index.js')
const main = read('../src/main.js')

test('o jogador padrão usa a malha original do Miles Morales', () => {
  assert.match(player, /const nativeModel = !look \|\| Object\.keys\(look\)\.length === 0/)
  assert.match(player, /const actor = nativeModel\s*\? table\.source\s*:/)
  assert.match(player, /actor\.name = 'MilesMorales'/)
  assert.match(player, /if \(nativeModel\) \{ worn = set; return \}/)
})

test('falhas no loop de frames são exibidas sem repetição infinita', () => {
  const start = main.indexOf('  function paint(now)')
  const end = main.indexOf('  requestAnimationFrame(paint)\n}', start)
  assert.ok(start >= 0 && end > start)
  const paint = main.slice(start, end)
  assert.match(paint, /try\s*\{/)
  assert.match(paint, /catch\s*\(error\)/)
  assert.match(paint, /frameError = true/)
  assert.match(paint, /failed\(/)
})


const rig = read('../src/player/rig.js')
const acrobat = read('../src/player/acrobat.js')
const render = read('../src/render/index.js')
const motor = read('../src/game/motor.js')
const atelier = read('../src/player/atelier.js')

test('o rig reconhece a quarta falange exigida pelo solver acrobático', () => {
  assert.match(rig, /\(\[1234\]\)/)
  assert.match(rig, /finger\[3\] === '4'/)
  assert.match(rig, /_end_\$\{side\}/)
  assert.match(acrobat, /joints\[name\];joint\?\.parent/)
  assert.match(acrobat, /middle_end/)
})

test('a leitura do pai do personagem não quebra quando o topo do rig falta', () => {
  assert.match(player, /bones\.find\(b => b && !b\.parent\?\.isBone\) \?\? bones\.find\(Boolean\)/)
  assert.match(player, /parent\?\.matrixWorld/)
  assert.match(player, /new T\.Matrix4\(\)/)
})

test('o modelo PBR recebe luz ambiente e direcional na cena', () => {
  assert.match(render, /new T\.HemisphereLight/)
  assert.match(render, /new T\.DirectionalLight/)
  assert.match(render, /characterKey\.position\.copy\(u\.sun\.value\)/)
})

test('a velocidade padrão foi reduzida e a corrida continua disponível', () => {
  assert.ok(motor.includes("PHYSICS_VERSION = '3.1'"))
  assert.match(motor, /input\.walk \? 2\.0 : input\.run \? 17\.4 : 3\.2/)
})


test('o movimento dos pedestres usa swing e não uma variável global inexistente', () => {
  const sidewalkPose = read('../src/world/sidewalk/pose.js')
  assert.match(sidewalkPose, /turn=s\*\(\.446-\.14\*swing-\.117\*manner\)/)
  assert.doesNotMatch(sidewalkPose, /\bspideruniverse\b/)
})

test('o Miles nativo usa geometria original no passe solar de sombras', () => {
  assert.ok(player.includes('actor.castShadow = true'))
  assert.ok(player.includes('asset.scene.traverse(object =>'))
  assert.ok(player.includes('isSpideruniverseFaceMesh(object)'))
  assert.ok(player.includes('object.castShadow = true'))
  assert.ok(player.includes('figureShadows.add(actor)'))
  assert.ok(!player.includes('figureShadows.add(object)'))
})

test('identifica a membrana pelo nome efetivo da malha e pelo nó pai', () => {
  assert.match(atelier, /meshName === 'Object_5'/)
  assert.match(atelier, /nodeName === 'Object_16'/)
  assert.match(atelier, /position\?\.count === 1483/)
  assert.match(atelier, /object\?\.skeleton\?\.bones\?\.length === 169/)

  const wing = {
    name: 'Object_5',
    parent: {name:'Object_16'},
    geometry: {getAttribute: () => ({count:1483})},
    skeleton: {bones:Array(169)}
  }
  assert.equal(isSpideruniverseWebWing(wing), true)

  const nodeNamedWing = {
    name: 'Object_16',
    parent: {name:'Scene'},
    geometry: {getAttribute: () => ({count:1483})},
    skeleton: {bones:Array(169)}
  }
  assert.equal(isSpideruniverseWebWing(nodeNamedWing), true)
  assert.match(atelier, /excluded\.push\(object\)/)
  assert.match(atelier, /for \(const object of excluded\) object\.removeFromParent\(\)/)
})

test('preserva as duas malhas brancas das lentes do Miles', () => {
  for (const [name,parentName] of [['Object_1','Object_9'],['Object_3','Object_13']]) {
    const whiteLens = {
      name,
      parent: {name:parentName},
      geometry: {getAttribute: () => ({count:221})},
      skeleton: {bones:Array(169)}
    }
    assert.equal(isSpideruniverseWebWing(whiteLens), false,
      `${name} deve permanecer como lente branca`)
  }
})


test('identifica as quatro peças faciais pelos nomes reais de nó e malha do GLTF', () => {
  const pairs = [
    ['Object_7','Object_0'],
    ['Object_9','Object_1'],
    ['Object_11','Object_2'],
    ['Object_13','Object_3']
  ]
  for (const [nodeName,meshName] of pairs) {
    const loaded = {name:nodeName,geometry:{name:meshName}}
    assert.equal(spideruniverseFaceNodeName(loaded),nodeName)
    assert.equal(isSpideruniverseFaceMesh(loaded),true)
    // Three.js r180 sets Object3D.name from the glTF node name.
    assert.equal(isSpideruniverseFaceMesh({name:nodeName}),true,
      'nome real do nó GLTF '+nodeName)
    assert.equal(isSpideruniverseFaceMesh({name:meshName}),true,
      'fallback pelo nome da geometria '+meshName)
  }
  for (const name of ['Object_4','Object_5','MilesMorales']) {
    assert.equal(isSpideruniverseFaceMesh({name,geometry:{name}}),false)
  }
  assert.match(atelier, /const faceMeshes = \[\]/)
  assert.match(atelier, /faceMeshes\.map\(spideruniverseFaceNodeName\)/)
  assert.match(atelier, /const missingFaceMeshes = \['Object_7','Object_9','Object_11','Object_13'\]/)
  assert.match(atelier, /if \(isSpideruniverseFaceMesh\(object\)\) \{\s*faceMeshes\.push\(object\)/)
  assert.match(atelier, /const rigMeshes = \[\.\.\.meshes, \.\.\.faceMeshes\]/)
  assert.match(atelier, /if \(meshes\.length === 1\) return source/)
  assert.match(atelier, /face pieces remain separate siblings under asset\.scene/i)
})

test('as peças faciais usam renderização DoubleSide como no Sketchfab', () => {
  const front = {side:T.FrontSide,needsUpdate:false}
  const back = {side:T.BackSide,needsUpdate:false}
  const object = {material:[front,back]}
  assert.equal(setSpideruniverseFaceDoubleSided(object),2)
  assert.equal(front.side,T.DoubleSide)
  assert.equal(back.side,T.DoubleSide)
  assert.equal(front.needsUpdate,true)
  assert.equal(back.needsUpdate,true)
})


test('a teia usa alcance próximo e limitado em alta velocidade', () => {
  assert.equal(webReach(0),60)
  assert.equal(webReach(50),72)
  assert.ok(webReach(50) < 94 + 50*.36)
})

test('os perfis de voo portados do arquivo Godot selecionam trajetórias', () => {
  assert.equal(chooseFlightPath({x:10,y:0,z:4},{},0),'float')
  assert.equal(chooseFlightPath({x:60,y:0,z:0},{},0),'race')
  assert.equal(chooseFlightPath({x:80,y:-18,z:0},{},0),'sink')
  assert.equal(chooseFlightPath({x:80,y:-36,z:0},{pitch_pose:-.4},0),'plunge')
  assert.equal(chooseFlightPath({x:24,y:0,z:0},{clearance:2},0),'skim')
  const animator=flightStyle()
  const pose=animator.step({x:60,y:0,z:0},{},0,.30,false)
  assert.equal(pose.name,'race')
  assert.equal(pose.upper.length,2)
  assert.equal(pose.fore.length,2)
  assert.equal(pose.thigh.length,2)
  assert.equal(pose.shin.length,2)
  assert.ok(pose.arms>0)
  assert.ok(pose.legs>0)
})

test('a câmera inicia mais perto e impede zoom que corte as pernas', () => {
  const cameraSource=read('../src/game/camera.js')
  assert.match(cameraSource,/focus:4\.65/)
  assert.match(cameraSource,/state\.zoom\?\?4\.65,4\.15,9\.5/)
  assert.match(cameraSource,/zoom=clamp\(zoom\+change,4\.15,9\.5\)/)
  assert.match(cameraSource,/const want=max\(4\.15,max\(/)
  assert.match(cameraSource,/setZoom\(value\)/)
  assert.match(cameraSource,/selectedZoom=clamp\(Number\.isFinite\(numeric\)\?numeric:4\.65,4\.15,9\.5\)/)
  assert.match(cameraSource,/\.56\*wide\+close\*1\.31\)\*flight/)
})

test('o menu offline oferece Characters e Graphics sem Account online', () => {
  const menuSource=read('../src/game/input/menu.js')
  const mainSource=read('../src/main.js')
  const graphicsSource=read('../src/game/input/graphics-panel.js')
  assert.doesNotMatch(menuSource,/tile\('entry','Account'/)
  assert.match(menuSource,/tile\('characters','Characters','people'\)/)
  assert.match(menuSource,/tile\('graphics','Graphics','gauge'\)/)
  assert.match(menuSource,/name:'Day\/Night'/)
  assert.match(mainSource,/ui\.menu\.offer\(character,'characters'\)/)
  assert.match(mainSource,/ui\.menu\.offer\(graphicsPanel\(/)
  for(const mode of ["id:'auto'","id:'high'","id:'low'"])assert.ok(graphicsSource.includes(mode))
  assert.match(graphicsSource,/data-quality="\$\{item\.id\}"/)
})

test('a escolha de gráficos é guardada no modo local', () => {
  const source=read('../src/graphics.js')
  assert.match(source,/select:selectMode/)
  assert.match(source,/stored\(local,modeKey,next==='auto'\?null:next\)/)
})

test('o corpo e as quatro peças faciais usam o passe solar original', () => {
  assert.ok(player.includes('actor.castShadow = true'))
  assert.ok(player.includes('asset.scene.traverse(object =>'))
  assert.ok(player.includes('if (!object.isSkinnedMesh || object === actor) return'))
  assert.ok(player.includes('isSpideruniverseFaceMesh(object)'))
  assert.ok(player.includes('object.castShadow = true'))
  assert.ok(player.includes('figureShadows.add(actor)'))
  assert.ok(!player.includes('figureShadows.add(object)'))
})
