import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {distance,measure,directions,catalogue,filterPlaces} from '../diamond3d/nearby.js'
const file=name=>JSON.parse(readFileSync(new URL('../diamond3d/'+name+'.json',import.meta.url)))
const source=file('locais'),rows=catalogue(source)
test('distâncias geodésicas aproximadas e arredondamento em português',()=>{
  assert.ok(Math.abs(distance([0,0],{lat:0,lon:1})-111195)<1)
  assert.equal(distance([-16,-43],{lat:-16,lon:-43}),0)
  assert.equal(measure(475),'500 m')
  assert.equal(measure(985),'1,0 km')
  assert.equal(measure(1720),'1,7 km')
  assert.equal(measure(rows.find(p=>p.osm==='node/13323286869').m),'500 m')
})
test('mapa, origem e destinos correspondentes em ordem de distância',()=>{
  const map=file('malha')
  assert.deepEqual(source.origin,map.origin)
  assert.match(map.attribution,/OpenStreetMap/)
  assert.equal(Object.keys(map.layers).length,6)
  for(const layer of Object.values(map.layers))assert.match(layer,/^M[- 0-9MZ]+$/)
  assert.equal(rows.length,21)
  assert.equal(new Set(rows.map(p=>p.osm)).size,rows.length)
  rows.forEach((p,i)=>{
    assert.ok(p.m>0&&p.m<3500&&(!i||p.m>=rows[i-1].m))
    assert.ok(Math.abs(Math.hypot(p.x,p.y)-p.m)<3)
    const link=new URL(directions(source.origin,p))
    assert.equal(link.origin+link.pathname,'https://www.google.com/maps/dir/')
    assert.equal(link.searchParams.get('origin'),source.origin.join(','))
    assert.equal(link.searchParams.get('destination'),[p.lat,p.lon].join(','))
  })
})
test('busca por serviço, rua e nome, inclusive sem acento e por categoria',()=>{
  assert.equal(filterPlaces(rows,'all','FARMACIA')[0].name,'Drogarias Minas Brasil')
  assert.equal(filterPlaces(rows,'saude','universitario hospital').length,1)
  assert.equal(filterPlaces(rows,'all','olimpio prates').length,1)
  assert.equal(filterPlaces(rows,'ensino','farmácia').length,0)
  assert.equal(filterPlaces(rows,'all','').length,rows.length)
})
