import test from 'node:test'
import assert from 'node:assert/strict'
import {streetDetails,streetParts,luminaires} from '../diamond3d/street.js'
import {facadeMarks} from '../diamond3d/diamond-marks.js'
import {architecture,manifest} from '../diamond3d/architecture.js'
import {nightGlass} from '../diamond3d/scene.js'

test('veículos ficam no asfalto sem ocupar o acesso à loja ou à garagem',()=>{
  const cars=[]
  streetDetails((x,y,z,w,h,d,color,kind,id)=>{
    assert.equal(id??null,null,'a rua não recebe o ID de um apartamento')
    assert.ok([x,y,z,w,h,d].every(Number.isFinite))
    if(kind==='body')cars.push({x,z,w,d})
  })
  assert.ok(cars.some(c=>c.z<0)&&cars.some(c=>c.z>0))
  for(const {x,z,w,d} of cars){
    assert.ok(Math.abs(z)-d>=30.6&&Math.abs(z)+d<=40.8)
    assert.ok(Math.abs(x)-w*2.25>7)
  }
})

test('geometrias da rua têm limites válidos e luzes respeitam o teste de profundidade',()=>{
  for(const geometry of Object.values(streetParts())){
    geometry.computeBoundingSphere()
    assert.ok(geometry.boundingSphere.radius>0&&Number.isFinite(geometry.boundingSphere.radius))
    geometry.dispose()
  }
  const lighting=luminaires()
  assert.equal(lighting.material.depthTest,true)
  assert.equal(lighting.material.depthWrite,false)
  assert.ok(lighting.count>0)
  lighting.dispose()
  lighting.geometry.dispose()
  lighting.material.dispose()
})

test('somente a loja recebe luzes fixas e as marcas ficam sem emissão',()=>{
  const marks=facadeMarks()
  try{
    assert.ok(marks.group.children.every(m=>m.material.emissive.getHex()===0))
    const lights=[]
    const collect=(x,y,z,w,h,d,color,kind,n)=>{if(kind==='accent')lights.push(n)}
    architecture(collect,manifest())
    streetDetails(collect)
    assert.ok(lights.length>0)
    assert.deepEqual([...new Set(lights)],['LOJA'])
  }finally{marks.dispose()}
})

test('as janelas acendem só para vendas confirmadas, independentemente dos filtros',()=>{
  for(const filter of [false,true])for(const match of [true,false]){
    assert.equal(nightGlass({status:'Vendido'},filter,match),0xffc679)
    for(const unit of [undefined,{status:'Em atualização'},{status:'Reservado'},{status:'Disponível'},{status:'Disponível',pending:true}]){
      const color=nightGlass(unit,filter,match)
      assert.ok((color>>16)<(color&255),'o vidro sem venda se mantém frio')
    }
  }
})
