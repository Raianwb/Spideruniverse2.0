import {execFileSync} from 'node:child_process'
import {readFileSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {basename,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {spideruniverseRigName} from '../src/player/rig.js'

const archive=process.argv[2]
if(!archive)throw new Error('Uso: node scripts/prepare-motion-bank.mjs <arquivo.zip>')
const expected='64ca5ab4a92c9da079c5e88ca509391b0a58a24ccf2a1307b16e2f0fc6b23ffc'
const archiveBytes=readFileSync(archive)
const digest=createHash('sha256').update(archiveBytes).digest('hex')
if(digest!==expected)throw new Error('SHA-256 do pacote CC0 não corresponde ao release oficial: '+digest)

function parseGlb(bytes,label){
  if(bytes.length<20 || bytes.readUInt32LE(0)!==0x46546c67 || bytes.readUInt32LE(4)!==2)
    throw new Error('GLB inválido: '+label)
  let offset=12,json=null,bin=null
  while(offset+8<=bytes.length){
    const length=bytes.readUInt32LE(offset),type=bytes.readUInt32LE(offset+4)
    const start=offset+8,end=start+length
    if(end>bytes.length)throw new Error('Chunk GLB truncado: '+label)
    if(type===0x4e4f534a)json=JSON.parse(bytes.toString('utf8',start,end).replace(/\0+$/,'').trim())
    else if(type===0x004e4942)bin=bytes.subarray(start,end)
    offset=end
  }
  if(!json || !bin)throw new Error('GLB sem chunks JSON/BIN: '+label)
  return {json,bin}
}

const COMPONENTS={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16}
const TYPES={
  5120:{size:1,read:(v,o)=>v.getInt8(o),signed:true},
  5121:{size:1,read:(v,o)=>v.getUint8(o),unsigned:true},
  5122:{size:2,read:(v,o)=>v.getInt16(o,true),signed:true},
  5123:{size:2,read:(v,o)=>v.getUint16(o,true),unsigned:true},
  5125:{size:4,read:(v,o)=>v.getUint32(o,true),unsigned:true},
  5126:{size:4,read:(v,o)=>v.getFloat32(o,true)}
}
function accessor(doc,bin,index){
  const a=doc.accessors?.[index]
  const view=doc.bufferViews?.[a?.bufferView]
  const type=TYPES[a?.componentType]
  if(!a || !view || !type || a.sparse)throw new Error('Accessor de animação não suportado: '+index)
  const components=COMPONENTS[a.type]
  if(!components)throw new Error('Tipo de accessor desconhecido: '+a.type)
  const stride=view.byteStride??components*type.size
  const start=(view.byteOffset??0)+(a.byteOffset??0)
  const data=new DataView(bin.buffer,bin.byteOffset,bin.byteLength)
  const values=new Array(a.count*components)
  let at=0
  for(let i=0;i<a.count;i++)for(let c=0;c<components;c++){
    let value=type.read(data,start+i*stride+c*type.size)
    if(a.normalized && type.signed)value=Math.max(value/(2**(type.size*8-1)-1),-1)
    else if(a.normalized && type.unsigned)value=value/(2**(type.size*8)-1)
    values[at++]=value
  }
  return {values,type:a.type}
}

const allowed=new Set([
  'hip','spine_01','spine_02','spine_03','neck','head',
  'shoulder_l','upperarm_l','lowerarm_l','hand_l',
  'shoulder_r','upperarm_r','lowerarm_r','hand_r'
])
function boneName(value){
  const mapped=spideruniverseRigName(value)
  if(allowed.has(mapped))return mapped
  const tail=String(value??'').split(/[|/:\\]/).pop().replace(/[_ .-]?\d+$/,'')
  const key=tail.replace(/[^a-z0-9]/gi,'').toLowerCase()
  const aliases={
    hips:'hip',pelvis:'hip',spine:'spine_01',spine1:'spine_02',spine2:'spine_03',
    neck:'neck',head:'head',
    leftshoulder:'shoulder_l',rightshoulder:'shoulder_r',
    leftarm:'upperarm_l',leftupperarm:'upperarm_l',leftforearm:'lowerarm_l',leftlowerarm:'lowerarm_l',lefthand:'hand_l',
    rightarm:'upperarm_r',rightupperarm:'upperarm_r',rightforearm:'lowerarm_r',rightlowerarm:'lowerarm_r',righthand:'hand_r'
  }
  return aliases[key]??null
}
function roleFor(name){
  const n=String(name).toLowerCase().replace(/[_-]+/g,' ')
  if(/roll|tumble/.test(n))return 'roll'
  if(/land|landing/.test(n))return 'land'
  if(/walk/.test(n))return 'walk'
  if(/sprint|run/.test(n))return 'run'
  if(/jump|hop|take.?off/.test(n))return 'jump'
  if(/fall|airborne|in air/.test(n))return 'fall'
  if(/climb/.test(n))return 'climb'
  if(/idle|breath|stand/.test(n))return 'idle'
  return null
}
function readAnimation(doc,bin,animation,sourceFile,targetNames){
  const tracks=[]
  let duration=0
  for(const channel of animation.channels??[]){
    if(channel.target?.path!=='rotation')continue
    const node=doc.nodes?.[channel.target.node]
    const bone=boneName(node?.name)
    if(!bone || !targetNames.has(bone))continue
    const sampler=animation.samplers?.[channel.sampler]
    if(!sampler)continue
    const input=accessor(doc,bin,sampler.input)
    const output=accessor(doc,bin,sampler.output)
    if(input.type!=='SCALAR' || output.type!=='VEC4')continue
    const times=input.values
    if(times.length<2)continue
    const cubic=sampler.interpolation==='CUBICSPLINE' && output.values.length===times.length*12
    if(!cubic && output.values.length!==times.length*4)continue
    const origin=times[0],normalizedTimes=times.map(v=>v-origin),values=[]
    for(let i=0;i<times.length;i++){
      const base=(cubic?i*3+1:i)*4
      const x=output.values[base],y=output.values[base+1],z=output.values[base+2],w=output.values[base+3]
      const length=Math.hypot(x,y,z,w)||1
      values.push(x/length,y/length,z/length,w/length)
    }
    tracks.push({bone,times:normalizedTimes,values})
    duration=Math.max(duration,normalizedTimes.at(-1))
  }
  if(tracks.length<5)return null
  const displayName=animation.name||basename(sourceFile,'.glb')
  return {
    name:displayName,
    source:sourceFile,
    role:roleFor(displayName+' '+basename(sourceFile,'.glb')),
    duration,
    tracks,
    matchedTracks:tracks.length
  }
}

const player=parseGlb(readFileSync(resolve('models/SpideruniversePlayer.glb')),'SpideruniversePlayer.glb')
const targetSkin=player.json.skins?.[0]
if(!targetSkin)throw new Error('O modelo Miles não contém Skin para retargeting.')
const targetNames=new Set(targetSkin.joints.map(index=>spideruniverseRigName(player.json.nodes?.[index]?.name??'')).filter(Boolean))
const required=['hip','spine_01','spine_02','spine_03','neck','head','shoulder_l','upperarm_l','lowerarm_l','hand_l','shoulder_r','upperarm_r','lowerarm_r','hand_r']
const missing=required.filter(name=>!targetNames.has(name))
if(missing.length)throw new Error('Rig do Miles sem juntas necessárias: '+missing.join(', '))

const entries=execFileSync('unzip',['-Z1',archive],{encoding:'utf8'}).split(/\r?\n/).filter(name=>/\.glb$/i.test(name))
if(!entries.length)throw new Error('O pacote CC0 não contém GLBs.')
const clips=[]
for(const entry of entries){
  const bytes=execFileSync('unzip',['-p',archive,entry],{maxBuffer:64*1024*1024})
  const {json,bin}=parseGlb(bytes,entry)
  for(const animation of json.animations??[]){
    const clip=readAnimation(json,bin,animation,entry,targetNames)
    if(clip)clips.push(clip)
  }
}
if(!clips.length)throw new Error('Nenhuma animação do pacote possui canais compatíveis com o esqueleto do Miles.')
const roles=['idle','walk','run','jump','fall','land','roll','climb']
const counts=Object.fromEntries(roles.map(role=>[role,clips.filter(clip=>clip.role===role).length]))
const requiredRoles=['idle','walk','run','jump','land','roll']
const absent=requiredRoles.filter(role=>!counts[role])
if(absent.length)throw new Error('Faltam animações-base compatíveis: '+absent.join(', ')+'; detectadas: '+JSON.stringify(counts))
const output={
  schema:1,
  source:'KinemIQ Free Game Animations v1.0',
  license:'CC0-1.0',
  attribution:'Motion library by Quaternius (Universal Animation Library), retargeted/exported by KinemIQ. CC0 1.0.',
  sha256:digest,
  clipCount:clips.length,
  roles:counts,
  clips
}
const destination=resolve('src/assets/animations/cc0')
rmSync(destination,{recursive:true,force:true})
mkdirSync(destination,{recursive:true})
writeFileSync(resolve(destination,'motion-bank.json'),JSON.stringify(output))
console.log('CC0 clips retargeted:',clips.length)
console.log('Roles:',JSON.stringify(counts))
console.log('Motion bank bytes:',Buffer.byteLength(JSON.stringify(output)))
