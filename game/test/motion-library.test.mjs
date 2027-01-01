import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {motionLayer,motionRole} from '../src/player/motion-library.js'

test('seleciona animações pelo estado físico sem substituir o balanço procedural',()=>{
  assert.equal(motionRole({mode:'ground'},0),'idle')
  assert.equal(motionRole({mode:'ground'},3),'walk')
  assert.equal(motionRole({mode:'ground'},12),'run')
  assert.equal(motionRole({mode:'jump'},0),'jump')
  assert.equal(motionRole({mode:'air',velocity:{y:-12}},0),'fall')
  assert.equal(motionRole({mode:'land',move:'roll'},0),'roll')
  assert.equal(motionRole({mode:'land'},0),'land')
  assert.equal(motionRole({mode:'air',move:'wallrun',velocity:{y:0}},20),'run')
  assert.equal(motionRole({mode:'swing',anchor:{x:1,y:2,z:3}},30),null)
  assert.equal(motionRole({mode:'air',anchor:{x:1,y:2,z:3}},30),null)
  assert.equal(motionRole({mode:'air',releaseAge:.2,velocity:{y:-8}},20),null)
})

test('mistura clips de forma aditiva e não anima o root físico',()=>{
  const root=new T.Group()
  const hip=new T.Bone();hip.name='hip'
  const spine=new T.Bone();spine.name='spine_01'
  root.add(hip);hip.add(spine)
  const bank=[{
    name:'Walking',role:'walk',duration:1,
    tracks:[
      {bone:'hip',times:[0,1],values:[0,0,0,1,0,.15,0,.9887]},
      {bone:'spine_01',times:[0,1],values:[0,0,0,1,.12,0,0,.9928]}
    ]
  }]
  const layer=motionLayer(root,[hip,spine],bank)
  const original=root.position.clone()
  for(let i=0;i<30;i++)layer.step({mode:'ground'},1/60,3)
  assert.ok(Math.abs(spine.quaternion.y)>0.005)
  assert.deepEqual(root.position.toArray(),original.toArray())
  layer.step({mode:'swing',anchor:{x:0,y:5,z:0}},1/60,24)
  layer.clear()
  assert.deepEqual(root.position.toArray(),original.toArray())
})

test('biblioteca vazia preserva a animação procedural sem lançar erro',()=>{
  const root=new T.Group()
  const bone=new T.Bone();bone.name='hip';root.add(bone)
  const layer=motionLayer(root,[bone],[])
  assert.doesNotThrow(()=>layer.step({mode:'ground'},1/60,0))
  assert.doesNotThrow(()=>layer.step({mode:'air',velocity:{y:-8}},1/60,18))
})
