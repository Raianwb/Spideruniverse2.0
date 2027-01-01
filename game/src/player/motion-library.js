import * as T from 'three'

const ALLOWED = new Set([
  'hip','spine_01','spine_02','spine_03','neck','head',
  'shoulder_l','upperarm_l','lowerarm_l','hand_l',
  'shoulder_r','upperarm_r','lowerarm_r','hand_r'
])

export function motionRole(action,speed=0){
  if(!action)return null
  const move=action.move
  if(action.anchor || action.dive || (Number.isFinite(action.releaseAge)&&action.releaseAge<1.2) ||
     move==='zip' || move==='point' || move==='corner' ||
     move==='perch' || action.mode==='swing')return null
  if(move==='wallrun' || action.runWall)return 'run'
  if(action.mode==='jump')return 'jump'
  if(action.mode==='air')return action.velocity?.y < -2 ? 'fall' : 'jump'
  if(action.mode==='land')return move==='roll' ? 'roll' : 'land'
  if(action.mode==='wall' || action.mode==='vault')return 'climb'
  if(action.mode==='ground'){
    if(move==='skid')return null
    if(speed<.75)return 'idle'
    if(speed<6.5)return 'walk'
    return 'run'
  }
  return null
}

function additiveClip(source){
  const tracks=[]
  for(const item of source.tracks??[]){
    if(!ALLOWED.has(item.bone) || !Array.isArray(item.times) ||
       !Array.isArray(item.values) || item.times.length<2 ||
       item.values.length!==item.times.length*4)continue
    tracks.push(new T.QuaternionKeyframeTrack(
      item.bone+'.quaternion',
      Float32Array.from(item.times),
      Float32Array.from(item.values)
    ))
  }
  if(!tracks.length)return null
  const clip=new T.AnimationClip(
    'Spideruniverse_'+String(source.name||source.role),
    Number.isFinite(source.duration)?source.duration:-1,
    tracks,
    T.AdditiveAnimationBlendMode
  )
  T.AnimationUtils.makeClipAdditive(clip,0)
  return clip
}

export function motionLayer(root,bones,bank=[]){
  const names=new Set((bones??[]).filter(Boolean).map(b=>b.name))
  const selected=new Map()
  for(const source of bank??[]){
    const role=source.role
    if(!role || selected.has(role))continue
    const clip=additiveClip(source)
    if(!clip || clip.tracks.some(track=>!names.has(track.name.split('.')[0])))continue
    selected.set(role,clip)
  }

  const mixer=new T.AnimationMixer(root)
  const actions=new Map()
  const weights=new Map()
  for(const [role,clip] of selected){
    const action=mixer.clipAction(clip)
    const once=['jump','land','roll'].includes(role)
    action.setLoop(once?T.LoopOnce:T.LoopRepeat,once?1:Infinity)
    action.clampWhenFinished=once
    action.enabled=false
    action.setEffectiveWeight(0)
    actions.set(role,action)
    weights.set(role,0)
  }

  let current=null
  function step(action,dt,speed=0,suspended=false){
    dt=Math.max(0,Math.min(.1,Number(dt)||0))
    const next=suspended?null:motionRole(action,speed)
    if(next!==current){
      current=next
      const entering=actions.get(next)
      if(entering){
        entering.reset()
        entering.enabled=true
        entering.setEffectiveWeight(0)
        entering.play()
      }
    }
    const blend=1-Math.exp(-dt*8.5)
    for(const [role,animation] of actions){
      const prior=weights.get(role)||0
      const weight=prior+(Number(role===current)-prior)*blend
      weights.set(role,weight)
      animation.enabled=weight>.0005 || role===current
      animation.setEffectiveWeight(weight)
      if(weight<=.0005 && role!==current && animation.isRunning()){
        animation.stop()
        weights.set(role,0)
      }
    }
    mixer.update(dt)
  }

  function clear(){
    mixer.stopAllAction()
    current=null
    for(const role of weights.keys())weights.set(role,0)
  }

  return {step,clear,roles:[...actions.keys()]}
}
