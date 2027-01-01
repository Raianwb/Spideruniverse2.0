import * as T from 'three'
import { cuttingTable, isSpideruniverseFaceMesh } from './atelier.js'
import { movement } from './movement.js'
import { spool } from './tailor.js'
import { bindWebSocket, updateWebSocket } from './web-socket.js'
import { hairSpring } from './hair.js'
import { cut } from './cut.js'
import { print } from './print.js'
import { denim, redye } from './denim.js'
import { dusk, outfit, dress } from './wardrobe.js'
import { layers, depth } from './layers.js'
import { droplets } from './wet.js'
import { wallContacts } from './climb.js'
import { cadence, poseHold } from './cadence.js'
import { director } from './phases.js'
import { figureShadows } from './shade.js'
import { bounded } from './bounded.js'
import { createTraversalAnimationGraph } from './traversal-animation-graph.js'
import { createProceduralTraversalPose } from './procedural-traversal-pose.js'
import { dance } from './dance.js'

const u = value => ({value})

// Release the temporary cutting patterns and scan geometry before play.
// `sewn` is the figure already cut from this model elsewhere (cut.js).
function assemble(asset, uniforms, look, sewn = null) {
  const table = cuttingTable(asset)
  const scanMaterial = (Array.isArray(table.source.material)
    ? table.source.material.find(material => material?.map)
    : table.source.material)
  uniforms.scan = u(scanMaterial?.map ?? new T.Texture())
  const nativeModel = !look || Object.keys(look).length === 0
  const actor = nativeModel
    ? table.source
    : table.finish(layers(uniforms, look.portrait, look.accent), sewn ?? cut(table, look))
  if (nativeModel) {
    // The original Miles Morales GLB is the visible character, not just the
    // cutting scan used to fabricate Rook. Preserve its PBR materials and rig.
    actor.name = 'MilesMorales'
    const vertices = actor.geometry.getAttribute('position').count
    actor.geometry.setAttribute('pigment',
      new T.Float32BufferAttribute(new Float32Array(vertices * 4), 4))
    actor.userData.parts = new Uint8Array(vertices)
    actor.userData.accent = null
  } else {
    if (look.accent) accent(actor, look.accent)
    actor.customDepthMaterial = depth(uniforms)
  }
  actor.castShadow = true

  // Legacy weighted cuff points remain available for hand gesture trails.
  const exits = [1,-1].map(side => {
    const {p,w} = spool(table,side)
    const sockets = []
    for(let i=0; i<w.length; i+=2){
      const index = table.index[w[i]]
      // spool() returns points in the character's bind space. Convert
      // through the inverse of the bone's bind-world matrix, not the
      // skinning inverseBindMatrix (which is mesh-local and may include
      // a different GLB node transform).
      const worldToBoneBind = table.bind[index].clone().invert()
      const point = p.clone().multiplyScalar(.001).applyMatrix4(worldToBoneBind)
      sockets.push({point,bone:table.bones[index],weight:w[i+1]})
    }
    return sockets
  })
  // A web cable is rigidly attached to the firing hand's cuff eyelet.
  // Do not blend this point between lowerarm and hand: that makes the
  // rendered line slide when the wrist rotates under load.
  const webExits = [1,-1].map(side => {
    const {p} = spool(table,side)
    const name = side > 0 ? 'hand_l' : 'hand_r'
    const index = table.index[name]
    if (!Number.isInteger(index)) throw new Error('Web shooter hand bone missing: '+name)
    return bindWebSocket(p,table.bones[index],table.bind[index])
  })
  return { actor, bones:table.bones, bind:table.bind, exits, webExits, nativeModel }
}

// A person's own colour on the jacket's turquoise details (Rook keeps hers).
// The parts are listed so a new outfit can paint them again after dyeing.
const pool = [0x3c,0xde,0xd3]
function accent(actor, hex) {
  const pigment = actor.geometry.getAttribute('pigment').array
  const own = [hex>>16,hex>>8&255,hex&255].map(v=>v/255), at = []
  for (let i = 0; i < pigment.length; i += 4) {
    if (pool.every((v,k) => Math.abs(pigment[i+k]*255-v) < .5)) {
      at.push(i)
      pigment.set(own,i)
    }
  }
  actor.userData.accent = {at, own}
}

// Work in local space with the feet on the floor and forward along +Z.
// `look` is a person other than Rook: their face, skin, hair and painted
// features (see people/). Without one, the player is Rook. `sewn`, if
// given, is their figure cut already (cut.js, away()).
export function makePlayer(asset, shared = {}, look = {}, sewn = null) {
  const root = new T.Group()
  root.name = 'Miles Morales'
  root.add(asset.scene)
  // A person may stand a little taller or shorter: the drawn figure only.
  if (look.height) asset.scene.scale.setScalar(look.height)
  const uniforms = {
    sun:u(new T.Vector3(.26,.225,-.94).normalize()), paint:u(1), wind:u(.65),
    night:u(0), lit:u(1), time:u(0), ...shared,
    art:u(print()), twill:u(denim()),
    look:u(new T.Vector4()), motion:u(new T.Vector4()), recognition:u(new T.Vector3()),
    flow:u(new T.Vector3()), curlLag:u(new T.Vector3()), damp:u(new T.Vector2(-1e4,0))
  }
  const {actor,bones,bind,exits,webExits,nativeModel} = assemble(asset,uniforms,look,sewn)
  // Procedural Rook uses a simplified shadow; native Miles uses the solar actor pass.
  if (nativeModel) {
    // The solar_actor pass traverses player.root and includes meshes with
    // castShadow=true. Keep the original body and four eye meshes at full
    // geometry resolution; do not send them through the simplified atlas.
    asset.scene.traverse(object => {
      if (!object.isSkinnedMesh || object === actor) return
      if (!isSpideruniverseFaceMesh(object)) return
      object.castShadow = true
    })
  } else {
    figureShadows.add(actor)
  }
  const feet = [new T.Vector3(), new T.Vector3()]
  const eyes = new T.Vector3()
  const table = {bones,bind}
  const animate = movement({table,root,uniforms,feet,eyes})
  const proceduralTraversalPose = createProceduralTraversalPose(bones)
  let proceduralActive = false
  // Authored clips, when supplied by the character asset, take ownership of
  // the complete skeleton pose after the legacy procedural solver has updated
  // gameplay metadata. The motor remains the sole owner of world translation.
  const traversalGraph = asset.animations?.length
    ? createTraversalAnimationGraph(root, asset.animations, { fadeSeconds: .18 })
    : null
  const groove = dance(table.rig)
  // Miles's hair is already part of the GLB and follows its imported rig.
  const follow = nativeModel ? ()=>{} : hairSpring(table,root)
  const hold = poseHold(bones)
  const direct = director()
  const bounds = bounded({table,root,feet,eyes})
  const wrists = [new T.Vector3(), new T.Vector3()]
  const webSockets = [new T.Vector3(), new T.Vector3()]
  const where = new T.Vector3()
  const draft = new T.Vector3()
  const up = new T.Vector3(0,1,0)
  let spray
  const player={root,update,wear,feet,eyes,wrists,webSockets,action:null,limits:null,wallContacts:wallContacts(table),cadence,pace:hold.pace,
    get outfit(){return worn},
    toggleDance:groove.toggle,playDance:groove.play,get danceName(){return groove.current},
    get dancing(){return groove.active},get travel(){return groove.travel},
    flipDance:groove.flip,pattern}
  // An outfit repaints the colours as cut, once, when it changes. The
  // first change keeps a copy of them; until then the figure is untouched.
  let worn = dusk, cut = null
  function wear(set) {
    if (typeof set === 'string') set = outfit(set)
    set ||= dusk
    if (set === worn) return
    // The imported Miles costume is authored in the GLB, not the procedural wardrobe.
    if (nativeModel) { worn = set; return }
    const pigment = actor.geometry.getAttribute('pigment')
    cut ??= pigment.array.slice()
    dress(pigment.array,cut,actor.userData.parts,set)
    const own = actor.userData.accent
    if (own) for (const i of own.at) pigment.array.set(own.own,i)
    pigment.needsUpdate = true
    if (set.trousers !== worn.trousers) redye(uniforms.twill.value,set)
    worn = set
  }
  // What others drawn as this person share with this one (crowd/actors.js):
  // the tailored mesh, its colours as cut, the rig's bind pose, the wrist
  // sockets, and the uniforms, with the frame the skeleton hangs in.
  function pattern() {
    root.updateMatrixWorld(true)
    const top = bones.find(b => b && !b.parent?.isBone) ?? bones.find(Boolean)
    const parent = top?.parent
    const hang = parent?.matrixWorld
      ? root.matrixWorld.clone().invert().multiply(parent.matrixWorld)
      : new T.Matrix4()
    cut ??= actor.geometry.getAttribute('pigment').array.slice()
    return { mesh:actor, bones, bind, exits, webExits, uniforms, hang, cut, parts:actor.userData.parts, accent:actor.userData.accent }
  }
  // The offline capture build can measure the rig between replayed ticks.
  if(typeof __CAPTURE__!=='undefined' && __CAPTURE__) {
    player.bones=bones
    player.bind=bind
    player.uniforms=uniforms
    globalThis.rook=player
  }
  function update(t,dt,speed,reset,action) {
    player.action=action
    // The solvers read the motor's state through one place: see phases.js.
    action=direct(action,dt,reset)
    bounds.restore()
    hold.restore()
    animate(t,dt,speed,reset,action)
    // G: dance in place. Any step, jump or swing hands the figure back.
    const dancing=groove(dt,!action || action.mode==='ground',speed,reset)
    if(dancing) root.updateMatrixWorld(true)
    follow(dt,reset,uniforms.curlLag.value)
    // A dance holds the whole figure between drawings: the hips move on every
    // beat, and a body held above live hips would shake against them. Only
    // a glide keeps its feet live, as they slide along the floor. The tick
    // the dance hands the motor its half turn is a new drawing: a held pose
    // would face the old way for a frame.
    const still=dancing && !groove.travel
    if(hold.apply(t,dt,reset,action,feet.stunt || (groove.turned ? 'turn' : still ? 'dance' : null))) root.updateMatrixWorld(true)
    // All ordinary locomotion states use the same procedural Mixamo rig:
    // idle, walk, run, jump, fall, swing, dive, zip, wall and landing.
    // Authored full-body clips are deliberately bypassed here so their
    // rotations cannot overwrite the new poses. Dance keeps its own solver.
    const proceduralMode = !!action && !dancing && action.mode !== 'swim'
    if (reset) {
      proceduralTraversalPose.reset()
      traversalGraph?.reset()
      proceduralActive = false
    } else if (proceduralMode) {
      if (!proceduralActive) traversalGraph?.reset()
      proceduralTraversalPose.update(action, dt, root, false)
      proceduralActive = true
    } else {
      if (proceduralActive) proceduralTraversalPose.update(action, dt, root, false)
      if (traversalGraph && dancing) traversalGraph.update(action, dt, speed)
      proceduralActive = false
    }
    // Last, so whatever pose was drawn or held, it stays out of the walls.
    if(player.limits) bounds.apply(dt,reset,action,player.limits)
    // Refresh after all pose, hold and limit passes. The rope and character
    // must read the exact same final hand transform for this frame.
    root.updateMatrixWorld(true)
    const velocity = action?.velocity || where.set(0,0,speed).applyAxisAngle(up,root.rotation.y)
    draft.lerp(velocity,reset ? 1 : 1-Math.exp(-dt*13))
    uniforms.flow.value.copy(draft).applyAxisAngle(up,-root.rotation.y)
    for(let i=0; i<2; i++) {
      wrists[i].setScalar(0)
      for(const {point,bone,weight} of exits[i]){
        wrists[i].addScaledVector(where.copy(point).applyMatrix4(bone.matrixWorld),weight)
      }
      updateWebSocket(webExits[i],webSockets[i])
    }
    feet.stroke=0
    if(action?.mode==='swim' || spray?.active || (reset && spray)) {
      spray ??= droplets(root,bones,feet,uniforms)
      spray.update(t,dt,reset,action)
    }
  }
  player.traversalAnimationGraph = traversalGraph
  return player
}
