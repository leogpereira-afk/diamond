import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from '../diamond3d/vendor/three.module.min.js'
import {finishes} from '../diamond3d/finishes.js'

function view(t){
  const scene=new T.Scene()
  const materials=finishes(scene)
  const uniforms=scene.children[0].material.uniforms
  const load=t.mock.method(T.TextureLoader.prototype,'load',()=>{})
  const update=t.mock.fn()
  assert.equal(load.mock.callCount(),0)
  assert.equal(uniforms.dReady.value,0)
  return {materials,uniforms,load,update}
}

for(const size of [2048,4096]){
  test('horizonte '+size+' compartilha uma textura local entre céu e vidros e a libera ao fechar',t=>{
    const {materials,uniforms,load,update}=view(t)
    materials.loadHorizon(size,update)
    assert.equal(load.mock.callCount(),1)
    const [url,ready]=load.mock.calls[0].arguments
    const file=readFileSync(new URL(url))
    assert.equal(file.toString('ascii',8,12),'WEBP')
    assert.equal(file.indexOf(Buffer.from('VP8 ')),12)
    assert.equal(file.readUInt16LE(26)&0x3fff,size)
    assert.ok(file.length<(size===2048?200000:700000))
    assert.equal(uniforms.dReady.value,0)
    const texture=new T.Texture()
    const dispose=t.mock.method(texture,'dispose')
    ready(texture)
    assert.equal(update.mock.callCount(),1)
    assert.equal(uniforms.dReady.value,1)
    for(const kind of ['window','rail','shopglass','ground']){
      const mat=new T.MeshBasicMaterial()
      materials.apply(mat,kind)
      const shader={uniforms:{},vertexShader:'',fragmentShader:'#include <common>'}
      mat.onBeforeCompile(shader)
      assert.equal(shader.uniforms.dPanorama.value,texture)
      assert.equal(shader.uniforms.dReady,uniforms.dReady)
      mat.dispose()
    }
    materials.dispose()
    assert.equal(dispose.mock.callCount(),1)
  })
}

test('fechar durante o carregamento descarta a resposta sem redesenhar a maquete',t=>{
  const {materials,uniforms,load,update}=view(t)
  materials.loadHorizon(2048,update)
  materials.dispose()
  const late=new T.Texture()
  const dispose=t.mock.method(late,'dispose')
  load.mock.calls[0].arguments[1](late)
  assert.equal(update.mock.callCount(),0)
  assert.equal(uniforms.dReady.value,0)
  assert.equal(dispose.mock.callCount(),1)
})
