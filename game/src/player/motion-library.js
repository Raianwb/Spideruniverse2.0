import {Quaternion} from 'three'

const ALLOWED = new Set([
  'hip','spine_01','spine_02','spine_03','neck','head',
  'shoulder_l','upperarm_l','lowerarm_l','hand_l',
  'shoulder_r','upperarm_r','lowerarm_r','hand_r'
])
const ONCE = new Set(['jump','land','roll'])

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

function prepareClip(source,bonesByName){
  const tracks=[]
  let duration=0
  for(const item of source.tracks??[]){
    const bone=bonesByName.get(item.bone)
    if(!ALLOWED.has(item.bone) || !bone || !Array.isArray(item.times) ||
       !Array.isArray(item.values) || item.times.length<2 ||
       item.values.length!==item.times.length*4)continue
    const reference=new Quaternion(
      item.values[0],item.values[1],item.values[2],item.values[3]
    ).normalize()
    tracks.push({
      bone,
      times:Float32Array.from(item.times),
      values:Float32Array.from(item.values),
      referenceInverse:reference.invert()
    })
    duration=Math.max(duration,item.times[item.times.length-1])
  }
  if(!tracks.length || duration<=0)return null
  return {name:source.name||source.role,tracks,duration,time:0,weight:0,role:source.role}
}

function sample(track,time,target,next){
  const times=track.times,values=track.values,last=times.length-1
  if(time<=times[0])return target.fromArray(values,0).normalize()
  const end=times[last]
  if(time>=end)return target.fromArray(values,last*4).normalize()
  let low=0,high=last
  while(high-low>1){
    const middle=(low+high)>>1
    if(times[middle]<=time)low=middle
    else high=middle
  }
  const alpha=(time-times[low])/(times[high]-times[low])
  target.fromArray(values,low*4).normalize()
  next.fromArray(values,high*4).normalize()
  return target.slerp(next,alpha).normalize()
}

export function motionLayer(root,bones,bank=[]){
  const bonesByName=new Map((bones??[]).filter(Boolean).map(b=>[b.name,b]))
  const clips=new Map()
  for(const source of bank??[]){
    const role=source.role
    if(!role || clips.has(role))continue
    const clip=prepareClip(source,bonesByName)
    if(clip)clips.set(role,clip)
  }
  const identity=new Quaternion()
  const sampled=new Quaternion()
  const delta=new Quaternion()
  const weighted=new Quaternion()
  const nextSample=new Quaternion()
  let current=null

  function step(action,dt,speed=0,suspended=false){
    dt=Math.max(0,Math.min(.1,Number(dt)||0))
    const nextRole=suspended?null:motionRole(action,speed)
    if(nextRole!==current){
      current=nextRole
      const entering=clips.get(current)
      if(entering)entering.time=0
    }
    const blend=1-Math.exp(-dt*8.5)

    for(const [role,clip] of clips){
      const active=role===current
      const finished=ONCE.has(role)&&clip.time>=clip.duration
      const target=active&&!finished?1:0
      clip.weight+=(target-clip.weight)*blend
      if(clip.weight<.0005)clip.weight=0
      if(clip.weight>0){
        if(ONCE.has(role))clip.time=Math.min(clip.duration,clip.time+dt)
        else clip.time=(clip.time+dt)%clip.duration
      }
    }

    // The procedural solver writes the base pose first on every frame.
    // Apply only the weighted delta from each clip's first keyframe.
    for(const clip of clips.values()){
      if(!clip.weight)continue
      for(const track of clip.tracks){
        sample(track,clip.time,sampled,nextSample)
        delta.copy(track.referenceInverse).multiply(sampled).normalize()
        weighted.copy(identity).slerp(delta,clip.weight).normalize()
        track.bone.quaternion.multiply(weighted).normalize()
      }
    }
  }

  function clear(){
    current=null
    for(const clip of clips.values()){
      clip.time=0
      clip.weight=0
    }
  }

  return {step,clear,roles:[...clips.keys()]}
}
