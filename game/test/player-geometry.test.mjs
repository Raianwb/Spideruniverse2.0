import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {removeSpideruniverseWebWing} from '../scripts/player-model.mjs'
import {isSpideruniverseFaceMesh, spideruniverseFaceNodeName, mergeSpideruniverseParts, preserveSpideruniverseMaterials, spideruniverseBindMatrix} from '../src/player/atelier.js'

function part(offset, interleaved = false, indexed = true) {
  const geometry = new T.BufferGeometry()
  const positions = new Float32Array([
    offset, 0, 0,
    offset + 1, 0, 0,
    offset, 1, 0
  ])

  if (interleaved) {
    const data = new T.InterleavedBuffer(positions, 3)
    geometry.setAttribute('position', new T.InterleavedBufferAttribute(data, 3, 0))
  } else {
    geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  }

  geometry.setAttribute('normal', new T.Float32BufferAttribute([
    0, 0, 1, 0, 0, 1, 0, 0, 1
  ], 3))
  geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute([
    0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0
  ], 4))
  geometry.setAttribute('skinWeight', new T.Float32BufferAttribute([
    1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0
  ], 4))

  if (indexed) geometry.setIndex([0, 1, 2])
  return geometry
}

test('combina partes indexadas e preserva pesos do esqueleto', () => {
  const a = part(0)
  const b = part(2, true)
  const result = mergeSpideruniverseParts([a, b])

  assert.equal(result.getAttribute('position').count, 6)
  assert.equal(result.getAttribute('skinIndex').count, 6)
  assert.equal(result.getAttribute('skinWeight').count, 6)
  assert.equal(result.index.count, 6)
  assert.deepEqual(
    Array.from(result.index.array),
    [0, 1, 2, 3, 4, 5]
  )
  assert.equal(result.getAttribute('position').getX(3), 2)
})

test('suporta combinação de partes indexadas e não indexadas', () => {
  const a = part(0, false, true)
  const b = part(2, false, false)
  const result = mergeSpideruniverseParts([a, b])

  assert.equal(result.getAttribute('position').count, 6)
  assert.equal(result.index.count, 6)
})

test('informa qual parte não possui POSITION', () => {
  const invalid = new T.BufferGeometry()
  assert.throws(
    () => mergeSpideruniverseParts([invalid]),
    /Parte 1 sem POSITION válido/
  )
})


test('combina malhas com UV somente na parte texturizada', () => {
  const a = part(0)
  const b = part(2, true)
  const c = part(4)

  b.setAttribute('uv', new T.Float32BufferAttribute([
    0.1, 0.2, 0.3, 0.4, 0.5, 0.6
  ], 2))

  const result = mergeSpideruniverseParts([a, b, c])
  const uv = result.getAttribute('uv')

  assert.equal(uv.count, 9)
  assert.deepEqual(
    Array.from(uv.array.slice(0, 6)),
    [0, 0, 0, 0, 0, 0]
  )
  const expectedUV = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]
  const actualUV = Array.from(uv.array.slice(6, 12))

  assert.ok(
    actualUV.every((value, index) =>
      Math.abs(value - expectedUV[index]) < 1e-6
    ),
    `UVs divergentes: ${actualUV.join(', ')}`
  )
  assert.deepEqual(
    Array.from(uv.array.slice(12, 18)),
    [0, 0, 0, 0, 0, 0]
  )
})


test('valida as seis malhas do GLB real do Miles Morales', async () => {
  const { readFileSync } = await import('node:fs')
  const { spideruniverseRigName } = await import('../src/player/rig.js')

  const file = readFileSync(
    new URL('../models/SpideruniversePlayer.glb', import.meta.url)
  )

  assert.equal(file.toString('ascii', 0, 4), 'glTF')
  assert.equal(file.readUInt32LE(4), 2)

  const jsonLength = file.readUInt32LE(12)
  const doc = JSON.parse(file.toString('utf8', 20, 20 + jsonLength))
  const binHeader = 20 + jsonLength

  assert.ok(file.toString('ascii', binHeader + 4, binHeader + 7) === 'BIN')
  const binLength = file.readUInt32LE(binHeader)
  const binStart = binHeader + 8
  const binary = file.subarray(binStart, binStart + binLength)
  const view = new DataView(binary.buffer, binary.byteOffset, binary.byteLength)

  const types = {
    5120: { size: 1, Array: Int8Array, read: (v, o) => v.getInt8(o) },
    5121: { size: 1, Array: Uint8Array, read: (v, o) => v.getUint8(o) },
    5122: { size: 2, Array: Int16Array, read: (v, o) => v.getInt16(o, true) },
    5123: { size: 2, Array: Uint16Array, read: (v, o) => v.getUint16(o, true) },
    5125: { size: 4, Array: Uint32Array, read: (v, o) => v.getUint32(o, true) },
    5126: { size: 4, Array: Float32Array, read: (v, o) => v.getFloat32(o, true) }
  }

  const sizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }

  function accessor(index) {
    const item = doc.accessors[index]
    assert.ok(item, `Accessor ${index} ausente`)
    assert.equal(item.sparse, undefined, `Accessor ${index} usa dados sparse`)

    const type = types[item.componentType]
    const itemSize = sizes[item.type]
    const bufferView = doc.bufferViews[item.bufferView]

    assert.ok(type && itemSize && bufferView, `Accessor ${index} inválido`)

    const start = (bufferView.byteOffset ?? 0) + (item.byteOffset ?? 0)
    const stride = bufferView.byteStride ?? itemSize * type.size
    const output = new type.Array(item.count * itemSize)

    for (let i = 0; i < item.count; i++) {
      for (let c = 0; c < itemSize; c++) {
        output[i * itemSize + c] = type.read(
          view,
          start + i * stride + c * type.size
        )
      }
    }

    return {
      array: output,
      itemSize,
      normalized: Boolean(item.normalized)
    }
  }

  const names = {
    POSITION: 'position',
    NORMAL: 'normal',
    TEXCOORD_0: 'uv',
    JOINTS_0: 'skinIndex',
    WEIGHTS_0: 'skinWeight'
  }

  const meshNodes = doc.nodes
    .map((node, index) => ({ ...node, nodeIndex: index }))
    .filter(node => Number.isInteger(node.mesh))

  assert.equal(meshNodes.length, 6, 'O GLB deve conter seis partes')
  assert.ok(meshNodes.every(node => node.skin === 0),
    'As seis partes devem compartilhar o mesmo esqueleto')

  const webWingNode = meshNodes.find(node => node.name === 'Object_16')
  assert.ok(webWingNode, 'O nó da membrana deve existir no GLB original')
  assert.equal(doc.meshes[webWingNode.mesh].name, 'Object_5',
    'O SkinnedMesh tem o nome Object_5, diferente do nó Object_16')
  const wingPrimitive = doc.meshes[webWingNode.mesh].primitives[0]
  assert.equal(doc.accessors[wingPrimitive.attributes.POSITION].count, 1483)
  assert.equal(doc.skins[0].joints.length, 169)

  for (const nodeName of ['Object_9', 'Object_13']) {
    const eyeNode = meshNodes.find(node => node.name === nodeName)
    assert.ok(eyeNode, `Malha branca da lente ausente: ${nodeName}`)
    const eyePrimitive = doc.meshes[eyeNode.mesh].primitives[0]
    assert.equal(eyePrimitive.material, 0,
      `A lente ${nodeName} deve manter o material branco original`)
  }
  assert.equal(doc.materials[0]?.pbrMetallicRoughness?.baseColorFactor, undefined,
    'O material branco das lentes usa o fator branco padrão do glTF')

  const geometries = []

  for (const node of meshNodes) {
    const primitives = doc.meshes[node.mesh].primitives
    assert.equal(primitives.length, 1, `Malha ${node.name} inesperada`)

    const primitive = primitives[0]
    const geometry = new T.BufferGeometry()
    const material = doc.materials?.[primitive.material]
    const hasBaseColorTexture = Boolean(
      material?.pbrMetallicRoughness?.baseColorTexture
    )

    for (const [sourceName, index] of Object.entries(primitive.attributes)) {
      if (sourceName === 'TEXCOORD_0' && !hasBaseColorTexture) continue
      const decoded = accessor(index)
      const targetName = names[sourceName] ?? sourceName

      geometry.setAttribute(
        targetName,
        new T.BufferAttribute(
          decoded.array,
          decoded.itemSize,
          decoded.normalized
        )
      )
    }

    assert.ok(primitive.indices !== undefined, `Índices ausentes em ${node.name}`)
    const indices = accessor(primitive.indices)
    geometry.setIndex(new T.BufferAttribute(indices.array, 1))

    geometries.push(geometry)
  }

  assert.equal(
    geometries.filter(g => g.getAttribute('uv')).length,
    1,
    'O teste deve reproduzir UV somente na malha com material texturizado'
  )

  const expectedVertices = geometries.reduce(
    (sum, g) => sum + g.getAttribute('position').count, 0
  )
  const expectedIndices = geometries.reduce(
    (sum, g) => sum + g.index.count, 0
  )

  const merged = mergeSpideruniverseParts(geometries)
  const position = merged.getAttribute('position')
  const skinIndex = merged.getAttribute('skinIndex')
  const skinWeight = merged.getAttribute('skinWeight')

  assert.equal(position.count, expectedVertices)
  assert.equal(merged.index.count, expectedIndices)
  assert.equal(skinIndex.count, expectedVertices)
  assert.equal(skinWeight.count, expectedVertices)

  assert.ok(position.array.every(Number.isFinite),
    'A posição contém valores inválidos')
  assert.ok(skinWeight.array.every(Number.isFinite),
    'Os pesos do esqueleto contêm valores inválidos')

  const jointCount = doc.skins[0].joints.length
  assert.equal(jointCount, 169)

  for (let i = 0; i < skinIndex.array.length; i++) {
    const vertex = Math.floor(i / 4)
    const weight = skinWeight.array[i]

    if (weight > 0) {
      assert.ok(
        skinIndex.array[i] < jointCount,
        `Junta inválida no vértice ${vertex}`
      )
    }
  }

  let maxIndex = 0
  for (const value of merged.index.array) {
    if (value > maxIndex) maxIndex = value
  }

  assert.ok(maxIndex < expectedVertices, 'Índice ultrapassa os vértices')
  assert.ok(merged.boundingBox, 'Bounding box não foi calculada')
  assert.ok(merged.boundingSphere, 'Bounding sphere não foi calculada')

  for (const geometry of geometries) geometry.dispose()
  merged.dispose()
})


test('preserva os materiais e grupos originais do GLB', () => {
  const a = part(0), b = part(2, false, true)
  const suit = {name:'Miles suit'}, mask = {name:'Miles mask'}
  a.addGroup(0, 3, 0)
  b.addGroup(0, 3, 1)
  const merged = mergeSpideruniverseParts([a,b])
  const materials = preserveSpideruniverseMaterials(
    [{material:suit},{material:[suit,mask]}], [a,b], merged
  )
  assert.deepEqual(materials,[suit,mask])
  assert.deepEqual(merged.groups,[
    {start:0,count:3,materialIndex:0},
    {start:3,count:3,materialIndex:1}
  ])
  a.dispose(); b.dispose(); merged.dispose()
})

test('compensa a transformação local na bind matrix do modelo combinado', () => {
  const bind = new T.Matrix4().makeTranslation(1,2,3)
  const relative = new T.Matrix4().makeScale(2,3,4)
  assert.ok(spideruniverseBindMatrix(bind,relative).equals(
    bind.clone().multiply(relative.clone().invert())
  ))
})


test('remove Object_16 do GLB original, preserva lentes e bytes da textura', async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const file = fileURLToPath(new URL('../models/SpideruniversePlayer.glb', import.meta.url))
  const doc = await io.read(file)
  const texturesBefore = doc.getRoot().listTextures().map(texture =>
    Buffer.from(texture.getImage() ?? [])
  )

  const result = removeSpideruniverseWebWing(doc)
  assert.deepEqual(result,{nodeName:'Object_16',meshName:'Object_5',vertexCount:1483})

  const nodes = doc.getRoot().listNodes()
  const wing = nodes.find(node => node.getName() === 'Object_16')
  assert.ok(wing)
  assert.equal(wing.getMesh(),null)
  assert.equal(wing.getSkin(),null)

  for (const [nodeName,meshName] of [['Object_9','Object_1'],['Object_13','Object_3']]) {
    const eye = nodes.find(node => node.getName() === nodeName)
    assert.equal(eye?.getMesh()?.getName(),meshName)
    assert.equal(eye.getMesh().listPrimitives()[0].getMaterial()?.getName(),'material_0')
  }

  const texturesAfter = doc.getRoot().listTextures().map(texture =>
    Buffer.from(texture.getImage() ?? [])
  )
  assert.equal(texturesAfter.length,texturesBefore.length)
  for (let i=0;i<texturesBefore.length;i++) {
    assert.deepEqual(texturesAfter[i],texturesBefore[i],
      'A remoção da geometria não pode modificar os bytes da textura original.')
  }

  const packSource = readFileSync(new URL('../scripts/pack.mjs',import.meta.url),'utf8')
  assert.ok(packSource.indexOf('removeSpideruniverseWebWing(doc)') <
    packSource.indexOf('split(await encode(doc))'))
})

test('mantém as quatro malhas originais dos olhos no rosto do GLB', async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const file = fileURLToPath(new URL('../models/SpideruniversePlayer.glb', import.meta.url))
  const doc = await io.read(file)
  const nodes = doc.getRoot().listNodes()

  const expected = [
    ['Object_7','Object_0','HEAD.001'],
    ['Object_9','Object_1','material_0'],
    ['Object_11','Object_2','HEAD.001'],
    ['Object_13','Object_3','material_0']
  ]
  for (const [nodeName,meshName,materialName] of expected) {
    const node = nodes.find(item => item.getName() === nodeName)
    assert.ok(node, 'Nó facial ausente: '+nodeName)
    assert.equal(node.getMesh()?.getName(),meshName)
    assert.ok(node.getSkin(), 'A peça facial precisa continuar esquelética: '+nodeName)
    const primitive = node.getMesh().listPrimitives()[0]
    assert.ok(primitive.getAttribute('POSITION')?.getCount() > 0)
    assert.equal(primitive.getMaterial()?.getName(),materialName)
    assert.equal(primitive.getMaterial()?.getDoubleSided(),true,
      'O GLB original declara as peças faciais como DoubleSide.')
    const runtimeObject = {name:nodeName,geometry:{name:meshName}}
    assert.equal(spideruniverseFaceNodeName(runtimeObject),nodeName)
    assert.equal(isSpideruniverseFaceMesh(runtimeObject),true)
  }

  const atelier = readFileSync(new URL('../src/player/atelier.js',import.meta.url),'utf8')
  for (const mapping of [
    "Object_7:'Object_0'",
    "Object_9:'Object_1'",
    "Object_11:'Object_2'",
    "Object_13:'Object_3'"
  ]) {
    assert.ok(atelier.includes(mapping), 'Mapeamento facial ausente: '+mapping)
  }
  assert.ok(atelier.includes('material.side = T.DoubleSide'))
  assert.ok(atelier.includes('if (isSpideruniverseFaceMesh(object))'))
})
