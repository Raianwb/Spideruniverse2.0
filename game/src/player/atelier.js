import * as T from 'three'
import { spideruniverseRigName } from './rig.js'

export const V = (x, y, z) => new T.Vector3(x, y, z)
export const Y = V(0, 1, 0), X = V(1, 0, 0), Z = V(0, 0, 1)
export const {sin, cos, PI, abs, max, min, pow, sqrt} = Math
export const TAU = 2 * PI
export const mix = (a, b, u) => a + (b - a)*u
export const sat = x => max(0, min(1, x))
export function smooth(a, b, x) {
  const u = sat((x - a)/(b - a))
  return u*u*(3 - 2*u)
}
export const signed = (a, power) => Math.sign(a)*pow(abs(a), power)
export const point = a => a.isVector3 ? a : V(...a)
export function rng(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0)/4294967296)
}

// Paint groups, shared by the tailoring tools and the stage lighting.
export const CLOTH = 0, INK = 1, METAL = 2, RIB = 3, COIL = 4, STROKE = 5
export const FACE = 6, HAND = 7, DENIM = 8, JACKET = 9, HOOD = 10, PRINT = 11, LEATHER = 12
export const ribbon = (a,b,t) => [a,1-sat(t),b,sat(t)]



// Combina geometrias do GLB, validando os atributos antes de os acessar.
// Suporta BufferAttribute, InterleavedBufferAttribute e índices mistos.
export function mergeSpideruniverseParts(geometries) {
  if (!Array.isArray(geometries) || !geometries.length) {
    throw new Error('Nenhuma geometria válida foi fornecida.')
  }

  const positions = geometries.map((geometry, i) => {
    const position = geometry?.getAttribute?.('position')
    if (!position || !Number.isInteger(position.count) || position.count < 1) {
      throw new Error(`Parte ${i + 1} sem POSITION válido.`)
    }
    return position
  })

  // Use the union of attributes: the optimized GLB may retain UVs only
  // on the textured mesh. Missing UVs are safely initialized to (0, 0).
  const names = [...new Set(
    geometries.flatMap(geometry => Object.keys(geometry.attributes ?? {}))
  )].sort()

  const required = ['position', 'normal', 'skinIndex', 'skinWeight']
  for (const name of required) {
    for (let i = 0; i < geometries.length; i++) {
      if (!geometries[i].getAttribute(name)) {
        throw new Error(`Atributo obrigatório ${name} ausente na parte ${i + 1}.`)
      }
    }
  }

  const references = Object.fromEntries(
    names.map(name => [
      name,
      geometries.map(g => g.getAttribute(name)).find(Boolean)
    ])
  )

  const vertexCounts = positions.map(position => position.count)
  const totalVertices = vertexCounts.reduce((a, b) => a + b, 0)
  const merged = new T.BufferGeometry()

  for (const name of names) {
    const first = references[name]
    const itemSize = first.itemSize
    const ArrayType = first.array.constructor
    const output = new ArrayType(totalVertices * itemSize)
    let outputOffset = 0

    for (let part = 0; part < geometries.length; part++) {
      const attr = geometries[part].getAttribute(name)
      const count = vertexCounts[part]

      if (!attr) {
        if (name !== 'uv') {
          throw new Error(
            `Atributo ${name} ausente na parte ${part + 1}; somente UV pode faltar.`
          )
        }

        // Typed arrays start at zero: default UV (0, 0) for this part.
        outputOffset += count * itemSize
        continue
      }

      if (attr.count !== count ||
          attr.itemSize !== itemSize ||
          attr.normalized !== first.normalized ||
          !attr.array ||
          attr.array.constructor !== ArrayType) {
        throw new Error(
          `Atributo ${name} incompatível na parte ${part + 1}.`
        )
      }

      const source = attr.array
      const stride = attr.isInterleavedBufferAttribute
        ? attr.data.stride
        : attr.itemSize
      const base = attr.isInterleavedBufferAttribute ? attr.offset : 0

      for (let i = 0; i < attr.count; i++) {
        for (let c = 0; c < itemSize; c++) {
          output[outputOffset++] = source[i * stride + base + c]
        }
      }
    }

    merged.setAttribute(
      name,
      new T.BufferAttribute(output, itemSize, first.normalized)
    )
  }

  const totalIndices = geometries.reduce(
    (sum, geometry, i) => sum + (geometry.index?.count ?? vertexCounts[i]),
    0
  )
  const indices = new Uint32Array(totalIndices)
  let indexOffset = 0
  let vertexOffset = 0

  for (let i = 0; i < geometries.length; i++) {
    const geometry = geometries[i]

    if (geometry.index) {
      for (let j = 0; j < geometry.index.count; j++) {
        const value = geometry.index.getX(j)
        if (!Number.isInteger(value) || value < 0 || value >= vertexCounts[i]) {
          throw new Error(`Índice inválido na parte ${i + 1}.`)
        }
        indices[indexOffset++] = value + vertexOffset
      }
    } else {
      for (let j = 0; j < vertexCounts[i]; j++) {
        indices[indexOffset++] = j + vertexOffset
      }
    }

    vertexOffset += vertexCounts[i]
  }

  merged.setIndex(new T.BufferAttribute(indices, 1))
  merged.setDrawRange(0, totalIndices)
  merged.computeBoundingBox()
  merged.computeBoundingSphere()

  return merged
}

// Keep each imported primitive's original material and index range when
// the six skinned parts are merged into one draw-ready mesh.
export function preserveSpideruniverseMaterials(meshes, geometries, merged) {
  if (meshes.length !== geometries.length) throw new Error('Quantidade de malhas e geometrias incompatível.')
  const materials = []
  const materialIndex = material => {
    let index = materials.indexOf(material)
    if (index < 0) { index = materials.length; materials.push(material) }
    return index
  }
  let offset = 0
  for (const [i, mesh] of meshes.entries()) {
    const geometry = geometries[i]
    const slots = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const count = geometry.index?.count ?? geometry.getAttribute('position')?.count ?? 0
    const groups = geometry.groups?.length ? geometry.groups : [{start:0,count,materialIndex:0}]
    for (const group of groups) {
      const material = slots[group.materialIndex] ?? slots[0]
      if (!material) throw new Error(`Material ausente na parte ${i + 1} do modelo.`)
      if (!Number.isInteger(group.start) || !Number.isInteger(group.count) ||
          group.start < 0 || group.count < 0 || group.start + group.count > count) {
        throw new Error(`Grupo de material inválido na parte ${i + 1} do modelo.`)
      }
      merged.addGroup(offset + group.start, group.count, materialIndex(material))
    }
    offset += count
  }
  if (!materials.length) throw new Error('Modelo sem materiais renderizáveis.')
  return materials
}

export function spideruniverseBindMatrix(bindMatrix, relativeTransform) {
  return bindMatrix.clone().multiply(relativeTransform.clone().invert())
}

// The imported Miles Morales file uses a Mixamo skeleton and six skinned mesh parts.
// Combine the parts before the procedural tailoring pass and map the Mixamo joints
// to the stable names used by Spideruniverse's movement, rope and outfit systems.
// The GLB node is Object_16; its mesh definition is Object_5.
// GLTFLoader may assign the SkinnedMesh the mesh name, not the node name.
export function isSpideruniverseWebWing(object) {
  const position = object?.geometry?.getAttribute?.('position')
  const meshName = object?.name
  const nodeName = object?.parent?.name
  const identity = meshName === 'Object_5' ||
    meshName === 'Object_16' ||
    nodeName === 'Object_16'
  return identity &&
    position?.count === 1483 &&
    object?.skeleton?.bones?.length === 169
}

// GLTFLoader's Object3D.name comes from the glTF NODE, while
// BufferGeometry.name comes from the glTF MESH. These are different names
// in this asset: Object_7 -> Object_0, Object_9 -> Object_1,
// Object_11 -> Object_2, Object_13 -> Object_3.
const SPIDERUNIVERSE_FACE_NODES = Object.freeze({
  Object_7:'Object_0',
  Object_9:'Object_1',
  Object_11:'Object_2',
  Object_13:'Object_3'
})

export function spideruniverseFaceNodeName(object) {
  const nodeName = object?.name
  const meshName = object?.geometry?.name
  for (const [node, mesh] of Object.entries(SPIDERUNIVERSE_FACE_NODES)) {
    if (nodeName === node || nodeName === mesh || meshName === mesh) return node
  }
  return null
}

export function isSpideruniverseFaceMesh(object) {
  return spideruniverseFaceNodeName(object) !== null
}

// The source GLB declares doubleSided=true for the eye materials. Keep the
// Sketchfab "Single Sided OFF" behavior even if a runtime material is rebuilt.
export function setSpideruniverseFaceDoubleSided(object) {
  const materials = Array.isArray(object?.material) ? object.material : [object?.material]
  let changed = 0
  for (const material of materials) {
    if (!material) continue
    material.side = T.DoubleSide
    material.needsUpdate = true
    changed++
  }
  return changed
}

function prepareSpideruniverseScan(asset) {
  asset.scene.updateMatrixWorld(true)

  const meshes = []
  const faceMeshes = []
  const excluded = []
  const invalid = []

  asset.scene.traverse(object => {
    if (!object.isSkinnedMesh) return

    const position = object.geometry?.getAttribute?.('position')
    const isWebWing = isSpideruniverseWebWing(object)
    if (isWebWing) {
      excluded.push(object)
      return
    }
    if (!position || !Number.isInteger(position.count) || position.count < 1) {
      const attrs = Object.keys(object.geometry?.attributes ?? {}).join(', ')
      invalid.push(`${object.name || 'malha sem nome'} [${attrs || 'sem atributos'}]`)
      return
    }
    if (isSpideruniverseFaceMesh(object)) {
      faceMeshes.push(object)
      return
    }
    meshes.push(object)
  })

  // Remove it after traversal so sibling nodes are not skipped.
  for (const object of excluded) object.removeFromParent()

  if (invalid.length) {
    console.warn('[Spideruniverse] Malhas esqueléticas sem POSITION ignoradas:', invalid)
  }

  if (!meshes.length) {
    throw new Error('O modelo não contém nenhuma malha esquelética com POSITION válido.')
  }

  const faceNames = new Set(faceMeshes.map(spideruniverseFaceNodeName))
  const missingFaceMeshes = ['Object_7','Object_9','Object_11','Object_13']
    .filter(name => !faceNames.has(name))
  if (missingFaceMeshes.length) {
    throw new Error('Malhas faciais originais ausentes (nós GLTF): ' + missingFaceMeshes.join(', '))
  }

  // Match the Sketchfab viewer setting "Single Sided OFF": both sides render.
  for (const face of faceMeshes) setSpideruniverseFaceDoubleSided(face)

  // The largest textured body mesh supplies the original colour map.
  const hasTexture = mesh =>
    (Array.isArray(mesh.material) ? mesh.material : [mesh.material])
      .some(material => material?.map)

  const source = meshes.find(hasTexture) ??
    [...meshes].sort((a, b) =>
      b.geometry.getAttribute('position').count -
      a.geometry.getAttribute('position').count
    )[0]

  const bones = source.skeleton?.bones
  if (!bones?.length) {
    throw new Error('O modelo escolhido não contém um esqueleto válido.')
  }

  const mappedNames = bones.map(bone => spideruniverseRigName(bone.name))

  // Every part must use the same joint order. Face meshes are checked but
  // deliberately kept separate to preserve their original head bind pose.
  const rigMeshes = [...meshes, ...faceMeshes]
  for (const [i, mesh] of rigMeshes.entries()) {
    const otherBones = mesh.skeleton?.bones ?? []
    const otherNames = otherBones.map(bone => spideruniverseRigName(bone.name))

    if (otherNames.length !== mappedNames.length ||
        otherNames.some((name, j) => name !== mappedNames[j])) {
      throw new Error(
        `Esqueleto incompatível na parte ${i + 1} (${mesh.name || 'sem nome'}): ` +
        'a ordem das juntas não corresponde à malha principal.'
      )
    }
  }

  for (const [i, bone] of bones.entries()) {
    bone.name = mappedNames[i]
  }

  const required = [
    'root','hip','spine_01','spine_02','spine_03','neck','head',
    'shoulder_l','upperarm_l','lowerarm_l','hand_l',
    'shoulder_r','upperarm_r','lowerarm_r','hand_r',
    'upperleg_l','lowerleg_l','foot_l','ball_l',
    'upperleg_r','lowerleg_r','foot_r','ball_r',
    ...['thumb','index','middle','ring','pinky'].flatMap(name =>
      ['l','r'].flatMap(side => [1,2,3].map(n => `${name}_0${n}_${side}`)))
  ]

  const names = new Set(mappedNames)
  const missing = required.filter(name => !names.has(name))
  if (missing.length) {
    throw new Error('Rig Mixamo incompatível; juntas ausentes: ' + missing.join(', '))
  }

  // Keep the body SkinnedMesh exactly as GLTFLoader created it. The four
  // face pieces remain separate siblings under asset.scene and use their
  // original node transforms and shared head skeleton.
  if (meshes.length === 1) return source

  const sceneInverse = asset.scene.matrixWorld.clone().invert()
  const geometries = meshes.map((mesh, i) => {
    const geometry = mesh.geometry.clone()
    const position = geometry.getAttribute('position')

    if (!position || !position.count) {
      geometry.dispose()
      throw new Error(
        `A parte ${i + 1} (${mesh.name || 'sem nome'}) perdeu POSITION durante a cópia.`
      )
    }

    const relative = sceneInverse.clone().multiply(mesh.matrixWorld)
    geometry.applyMatrix4(relative)
    return geometry
  })

  let geometry, materials
  try {
    geometry = mergeSpideruniverseParts(geometries)
    materials = preserveSpideruniverseMaterials(meshes, geometries, geometry)
  } catch (error) {
    geometry?.dispose()
    throw error
  } finally {
    for (const item of geometries) item.dispose()
  }

  if (!geometry.getAttribute('position')?.count) {
    geometry.dispose()
    throw new Error('A geometria combinada ficou sem vértices.')
  }

  const merged = new T.SkinnedMesh(geometry, materials)
  merged.name = 'SpideruniversePlayerMesh'
  const sourceRelative = sceneInverse.clone().multiply(source.matrixWorld)
  merged.bind(source.skeleton, spideruniverseBindMatrix(source.bindMatrix, sourceRelative))

  for (const mesh of meshes) mesh.removeFromParent()
  asset.scene.add(merged)
  asset.scene.updateMatrixWorld(true)

  return merged
}

// Recover the artist's metric cutting table from either the archived or the packed rig.
// All the patterns below use millimetres in bind space. Only this boundary knows about
// Draco-style position normalisation, mesh scale and the rig's native bone order.
export function cuttingTable(asset) {
  const source = prepareSpideruniverseScan(asset)
  const {bones, boneInverses} = source.skeleton
  const index = Object.fromEntries(bones.map((b,i) => [b.name, i]))
  const packed = boneInverses[index.root].clone().invert()
  const s = V().setFromMatrixScale(packed).x
  const offset = V().setFromMatrixPosition(packed)
  const position = new T.Matrix4().makeScale(s,s,s).setPosition(offset)
  const inverses = boneInverses.map(m => m.clone().multiply(position))
  const bind = inverses.map(m => m.clone().invert())
  const joint = name => V().setFromMatrixPosition(bind[index[name]]).multiplyScalar(1000)
  const table = position.clone().invert()
  function vertex(i) {
    const attrs = source.geometry.attributes
    return V().fromBufferAttribute(attrs.position,i).applyMatrix4(source.bindMatrix).applyMatrix4(table).multiplyScalar(1000)
  }

  const pos = [], norm = [], idx = [], ir = [], wt = [], pigment = [], uv = [], brush = []
  const hasNormal = []
  const seams = []
  // The part of the figure each vertex belongs to, for recolouring (wardrobe.js).
  const parts = []
  let part = 0
  const wear = which => { part = which }
  function put(p, bindTo, colour, group = CLOTH, st = [0,0], extra = [0,0], normal = null) {
    p = point(p)
    const id = pos.length/3
    pos.push(.001*p.x,.001*p.y,.001*p.z)
    if(typeof bindTo === 'string' || typeof bindTo === 'number') {
      ir.push(index[bindTo] ?? bindTo,0,0,0)
      wt.push(1,0,0,0)
    } else {
      for(let k=0; k<8; k+=2) {
        ir.push(index[bindTo[k]] ?? bindTo[k] ?? 0)
        wt.push(bindTo[k+1] ?? 0)
      }
    }
    pigment.push((colour>>16)/255, (colour>>8 & 255)/255, (colour & 255)/255, group)
    parts.push(part)
    uv.push(...st)
    brush.push(extra[0], extra[1], extra[2]??0, extra[3]??0)
    if(normal) hasNormal.push([id,normal])
    return id
  }
  const tri = (a,b,c) => idx.push(a,b,c)

  // Rows run bottom to top. A cylindrical panel starts at the centre front,
  // rounds the left side and passes the centre back at u = 1/2.
  function panel(cols, rows, sample, {reverse = false, closed = false} = {}) {
    let last = []
    for(let j=0; j<=rows; j++) {
      const row = []
      for(let i=0; i<=cols; i++) {
        row[i] = sample(i/cols,j/rows,i,j)
        if(!i || !j) continue
        const a = last[i-1], b = last[i], c = row[i], d = row[i-1]
        if(reverse) idx.push(a,d,b, b,d,c)
        else idx.push(a,b,d, b,c,d)
      }
      if(closed) seams.push(row[0],row[cols])
      last = row
    }
  }

  function ellipsoid(center,radii,weights,col,group = CLOTH,{n=18,m=12,shape,q,extra}={}) {
    center = point(center)
    radii = point(radii)
    panel(n,m,(u,v,i,j) => {
      const a = u*TAU, b = PI*(v-.5)
      const p = V(cos(b)*sin(a),sin(b),cos(b)*cos(a)).multiply(radii)
      if(q) p.applyQuaternion(q)
      if(shape) shape(p,a,b,i,j)
      p.add(center)
      return put(p,weights,col,group,[u,v],typeof extra === 'function'?extra(p,a,b):extra)
    },{closed:true})
  }

  // Parallel-transported strips keep cords, piping and flyaway hairs from
  // flipping where the path crosses the zenith. The colour may change along
  // the cord: `col(p, v, j)`, with v from 0 at its start to 1 at its end.
  function cord(points,width,weights,col,group = CLOTH,{n=6,axis,flat=1,extra}={}) {
    const path = points.map(point)
    let right = axis ? axis.clone() : null
    let front, w
    panel(n,path.length-1,(u,v,i,j) => {
      if(!i) {
        const t = path[min(path.length-1,j+1)].clone().sub(path[max(0,j-1)]).normalize()
        if(!right) right = abs(t.x) < .7 ? X.clone() : Y.clone()
        front = right.clone().cross(t).normalize()
        right = t.clone().cross(front).normalize()
        w = Array.isArray(width) ? width[j] : width
      }
      const p = path[j].clone().addScaledVector(right,w*sin(TAU*u)).addScaledVector(front,w*flat*cos(TAU*u))
      const skin = typeof weights==='function' ? weights(p,v,j) : weights
      const tint = typeof col==='function' ? col(p,v,j) : col
      return put(p,skin,tint,group,[u,v],typeof extra==='function'?extra(p,v,j):extra)
    },{closed:true})
  }

  // Everything cut so far as one geometry, its normals joined across each
  // closed seam, with the part each vertex belongs to.
  function sew() {
    const geometry = new T.BufferGeometry()
    const floats = (key,data,size) => geometry.setAttribute(key,new T.Float32BufferAttribute(data,size))
    floats('position',pos,3)
    floats('pigment',pigment,4)
    floats('brush',brush,4)
    floats('uv',uv,2)
    floats('skinWeight',wt,4)
    geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(ir,4))
    geometry.setIndex(idx)
    geometry.computeVertexNormals()
    const normal = geometry.getAttribute('normal')
    const a = V(), b = V()
    for(let i=0; i<seams.length; i+=2) {
      const l = seams[i], r = seams[i+1]
      a.fromBufferAttribute(normal,l).add(b.fromBufferAttribute(normal,r)).normalize()
      normal.setXYZ(l,a.x,a.y,a.z)
      normal.setXYZ(r,a.x,a.y,a.z)
    }
    for(const [id,p] of hasNormal) normal.setXYZ(id,p.x,p.y,p.z)
    return {geometry, parts:Uint8Array.from(parts)}
  }

  // The figure, in place of the scan: what was sewn here, or elsewhere
  // from the same model (player/cut.js).
  function finish(material, {geometry, parts} = sew()) {
    const skin = new T.SkinnedMesh(geometry,material)
    skin.name = 'Rook'
    skin.userData.parts = parts
    skin.frustumCulled = false
    skin.bind(new T.Skeleton(bones,inverses),new T.Matrix4())
    source.removeFromParent()
    asset.scene.add(skin)
    return skin
  }

  // Every point cut so far, in millimetres: what later pieces must clear.
  const cut = () => Array.from({length:pos.length/3},(_,i) => V(pos[3*i],pos[3*i+1],pos[3*i+2]).multiplyScalar(1000))

  return {source,bones,index,bind,joint,vertex,put,tri,panel,ellipsoid,cord,wear,sew,finish,cut}
}
