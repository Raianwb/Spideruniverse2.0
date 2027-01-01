// Faithful procedural port of SpiderMan-main/game/flight_style.gd.
const NAMES=['float','cruise','race','skim','sink','plunge','pike','rise','climb','flare','bank','cut','spiral','chandelle','brake','lift']
const BODY=[
  [.29,.15,-.12,.10],[-.09,.28,.18,-.09],[-.19,.17,.10,.14],[.16,.34,-.26,-.18],
  [-.25,.29,.21,-.09],[-.36,.14,-.12,-.21],[-.14,.42,.35,.16],[.22,.20,-.25,.15],
  [.32,.12,.14,-.16],[.46,.34,-.34,.19],[.08,.38,.28,-.14],[-.16,.68,.49,.11],
  [-.24,.53,.32,-.22],[.32,.54,.29,.13],[.48,-.24,-.36,-.22],[.33,.43,-.32,.18]
]
const DURATIONS=[2.25,2.12,1.48,1.32,1.62,1.18,1.38,1.58,1.52,.86,1.36,.84,1.12,1.22,1.02,.94]
const WINGS=[
  [[1,.22,.36],[1,-.16,.44],[.82,-.16,-.5],[.54,-.33,-.86]],
  [[.57,.14,-.89],[.37,-.13,-1],[.56,.13,-.89],[.37,-.13,-1]],
  [[.88,-.56,-.22],[.46,-.4,.77],[1,.52,.08],[.95,.32,-.26]],
  [[.59,.38,.82],[.21,.06,1],[.78,.16,-.63],[.81,-.37,-.41]],
  [[.98,.61,-.06],[.78,-.66,.29],[.98,.61,-.06],[.78,-.66,.29]],
  [[.64,-.1,-.83],[.36,-.78,-.34],[1,.02,.12],[1,.1,.24]],
  [[.74,.16,.7],[.62,-.16,.84],[.74,.16,.7],[.62,-.16,.84]],
  [[1,-.33,-.14],[.88,-.32,-.48],[1,-.33,-.14],[.88,-.32,-.48]]
]
const LEGS=[
  [[.08,.08,.06,0],[.08,.08,.06,0]],
  [[.84,.43,1.08,.28],[.08,.14,.12,0]],
  [[.43,.25,1.14,.07],[.43,.25,1.14,.07]],
  [[.24,.61,.38,.04],[.13,.36,.12,0]],
  [[.12,.16,.15,0],[.9,.31,.96,.39]],
  [[.27,.12,.48,-.2],[.56,.24,.81,.15]]
]
const ARM_SET=[
  [4,0,7,2,6],[0,7,3,1,4],[1,5,3,7,0],[2,5,0,3,7],
  [7,0,4,5,2],[1,6,3,5,7],[1,5,3,0,6],[6,4,0,3,7],
  [4,6,3,0,2],[4,7,2,0,6],[2,5,0,3,4],[5,2,1,3,0],
  [5,1,2,3,7],[2,3,0,6,4],[4,6,7,2,0],[6,4,3,2,0]
]
const LEG_SET=[
  [2,1,3,4],[0,1,5,4],[0,5,1,4],[1,3,4,5],
  [3,5,1,2],[0,3,5,4],[0,1,4,5],[1,4,2,3],
  [2,1,4,5],[3,2,4,1],[1,5,4,3],[1,4,5,0],
  [0,4,1,5],[1,4,3,2],[2,3,1,4],[3,1,4,2]
]
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const mix=(a,b,t)=>a+(b-a)*t
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const vecMix=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))

export function chooseFlightPath(v={},action={},turn=0,cutTime=0) {
  const pace=Math.hypot(Number(v.x)||0,Number(v.y)||0,Number(v.z)||0)
  const horizontal=Math.hypot(Number(v.x)||0,Number(v.z)||0)
  const pitchPose=Number.isFinite(action.pitch_pose)?action.pitch_pose:
    Number.isFinite(action.pitchPose)?action.pitchPose:Math.atan2(Number(v.y)||0,Math.max(1,horizontal))
  const clearance=Number.isFinite(action.floor_distance)?action.floor_distance:
    Number.isFinite(action.clearance)?action.clearance:Infinity
  if((action.thermal??0)>.15)return 'lift'
  if((action.pullout??0)>.19)return 'flare'
  if(clearance<4&&pace>18)return 'skim'
  const steer=Math.abs(turn)
  if(steer>.22){
    if(pitchPose<-.27)return 'spiral'
    if(pitchPose>.26)return 'chandelle'
    if(cutTime>0||steer>.72)return 'cut'
    return 'bank'
  }
  if(pitchPose<-.68)return 'pike'
  if(pitchPose<-.28)return 'plunge'
  if(pitchPose>.54)return 'climb'
  if(pitchPose>.14||(Number(v.y)||0)>5)return 'rise'
  if((Number(v.y)||0)<-12)return 'sink'
  if(pace>48)return 'race'
  if(pace<24)return 'float'
  return 'cruise'
}

export function flightStyle() {
  const visits=Array(NAMES.length).fill(0)
  let path=-1,elapsed=0,duration=1,signSide=1,armBank=0,legBank=0
  let body=[0,0,0,0],upper=[[0,0,0],[0,0,0]],fore=[[0,0,0],[0,0,0]]
  let thigh=[[0,0,0],[0,0,0]],shin=[[0,0,0],[0,0,0]]
  let arms=0,legs=0,previousBank=0,cutTime=0

  function clear(){
    visits.fill(0);path=-1;elapsed=0;duration=1;signSide=1;armBank=0;legBank=0
    body=[0,0,0,0];upper=[[0,0,0],[0,0,0]];fore=[[0,0,0],[0,0,0]]
    thigh=[[0,0,0],[0,0,0]];shin=[[0,0,0],[0,0,0]]
    arms=0;legs=0;previousBank=0;cutTime=0
  }
  function begin(next,turn,pace){
    path=next;elapsed=0
    const n=visits[path]
    visits[path]=(n+1)%20
    armBank=ARM_SET[path][n%5]
    legBank=LEG_SET[path][n%4]
    signSide=Math.abs(turn)>.18?Math.sign(turn):(n%2===0?1:-1)
    duration=DURATIONS[path]*mix(1.16,.81,smoothstep(14,74,pace))
  }
  function sample(dt){
    elapsed+=dt
    const t=clamp(elapsed/duration,0,1)
    const press=smoothstep(.035,.29,t)*(1-smoothstep(.57,1,t))
    const counter=Math.sin(Math.PI*smoothstep(0,.19,t))
    const settle=Math.sin(Math.PI*smoothstep(.58,1,t))
    const target=BODY[path].map((value,i)=>value*[
      press-.24*counter,
      signSide*(press-.26*settle),
      signSide*(press-.36*counter),
      press-.38*settle
    ][i])
    const follow=1-Math.exp(-dt*10.5)
    body=vecMix(body,target,follow)
    const load=smoothstep(.025,.29,t)*(1-smoothstep(.7,1,t))
    const drive=smoothstep(.12,.49,t)*(1-smoothstep(.76,1,t))
    arms=mix(arms,load*.94,follow)
    legs=mix(legs,drive*.98,follow)
    for(let i=0;i<2;i++){
      const lead=(i===1)===(signSide>0)
      const j=lead?0:2
      const k=LEGS[legBank][lead?0:1]
      const lag=Math.sin(Math.PI*smoothstep(lead?.04:.17,.86,t))
      const a=WINGS[armBank][j].slice()
      const b=WINGS[armBank][j+1].slice()
      a[1]+=.26*(lag-counter)
      b[2]+=.35*(settle-lag)
      upper[i]=vecMix(upper[i],a,follow)
      fore[i]=vecMix(fore[i],b,follow)
      thigh[i]=vecMix(thigh[i],[k[1],-k[0],-1+k[3]+k[0]*.57*lag],follow)
      shin[i]=vecMix(shin[i],[.09,k[2]*(.7+.4*lag),-1+k[2]*.68],follow)
    }
    return {
      name:NAMES[path],body:body.slice(),upper:upper.map(v=>v.slice()),fore:fore.map(v=>v.slice()),
      thigh:thigh.map(v=>v.slice()),shin:shin.map(v=>v.slice()),arms,legs,side:signSide,
      elapsed,duration,press,load,drive
    }
  }
  function step(v,action,turn,dt,brake=false){
    dt=Math.max(0,Number(dt)||0)
    const pace=Math.hypot(Number(v.x)||0,Number(v.y)||0,Number(v.z)||0)
    if(Math.abs(turn)>.34&&turn*previousBank<-.08)cutTime=.52
    cutTime=Math.max(0,cutTime-dt)
    if(Math.abs(turn)>.32)previousBank=turn
    else if(Math.abs(Number(action.bank??turn))<.1)previousBank=0
    const next=brake?'brake':chooseFlightPath(v,action,turn,cutTime)
    const nextIndex=NAMES.indexOf(next)
    if(path<0||elapsed>=duration||(elapsed>.18&&(nextIndex!==path||(Math.abs(turn)>.3&&turn*signSide<0)))){
      begin(nextIndex,turn,pace)
    }
    return sample(dt)
  }
  return {step,clear}
}
