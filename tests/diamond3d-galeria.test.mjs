import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {root,source} from './helpers.mjs';
import {portfolio,highResolution} from '../diamond3d/portfolio.js';
import {apartmentView} from '../diamond3d/media.js';
import {plans} from '../diamond3d/catalog.js';

const {items}=JSON.parse(source('diamond3d/hd.json'));
const base='./diamond3d/';
const hd=base+'media/hd/';
const webp=src=>{
  const file=readFileSync(new URL(src,root));
  assert.equal(file.toString('ascii',0,4),'RIFF',src);
  assert.equal(file.toString('ascii',8,12),'WEBP',src);
  assert.equal(file.readUInt32LE(4)+8,file.length,src);
  return file;
};

test('o espelho tem uma miniatura por planta ilustrada do catálogo',()=>{
  const dir=new URL('plantas/miniaturas/',root);
  const files=readdirSync(dir).filter(name=>name.endsWith('.jpg')).sort();
  assert.deepEqual(files,Object.keys(plans).map(key=>key+'.jpg').sort());
  for(const name of files){
    const image=readFileSync(new URL(name,dir));
    assert.equal(image.readUInt16BE(0),0xffd8,name);
    assert.equal(image.readUInt16BE(image.length-2),0xffd9,name);
  }
});

test('as 22 perspectivas da galeria correspondem a 22 originais distintos e identificados',()=>{
  assert.equal(items.length,22);
  assert.equal(portfolio.length,22);
  assert.equal(new Set(items.map(item=>item.id)).size,22);
  assert.equal(new Set(items.map(item=>item.source.sha256)).size,22);
  assert.deepEqual(portfolio.map(p=>p.key).sort(),items.map(item=>item.id).sort());
  for(const item of items){
    assert.match(item.source.sha256,/^[a-f0-9]{64}$/);
    assert.match(item.id,/^[a-z-]+$/);
    const image=portfolio.find(p=>p.key===item.id);
    assert.ok(image.name.trim()&&image.category.trim(),item.id);
    assert.equal(image.src,hd+item.id+'.webp');
    assert.equal(image.thumb,hd+'thumb/'+item.id+'.webp');
    assert.equal(image.src,base+item.hd.path);
    assert.equal(image.thumb,base+item.thumb.path);
  }
  assert.match(items.find(item=>item.id==='sauna').source.path,/sem pessoas/);
});

test('imagens HD, miniaturas e prévia aérea mantêm os bytes e SHA-256 do inventário',()=>{
  for(const item of items){
    for(const asset of [item.hd,item.thumb,item.preview].filter(Boolean)){
      const file=webp(base+asset.path);
      assert.equal(file.length,asset.bytes,asset.path);
      assert.equal(createHash('sha256').update(file).digest('hex'),asset.sha256,asset.path);
    }
    assert.equal(Math.max(item.thumb.width,item.thumb.height),192);
    if(item.id==='aerea'){
      assert.deepEqual([item.hd.width,item.hd.height],[4000,3000]);
      assert.deepEqual([item.preview.width,item.preview.height],[1440,1080]);
      assert.equal(item.preview.path,'media/hd/aerea-previa.webp');
    }else{
      assert.equal(item.preview,undefined);
      assert.ok(item.hd.bytes<=1200000,item.id);
    }
  }
});

test('as versões leves abrem localmente e levam ao HD correto sem substituir mídias personalizadas',()=>{
  for(const image of portfolio){
    const expected=image.key==='aerea'?hd+'aerea-previa.webp':base+'media/'+image.key+'.webp';
    assert.equal(image.fallback,expected);
    webp(image.fallback);
    assert.equal(highResolution(expected),image.src,expected);
  }
  for(const src of [undefined,'','./diamond3d/media/03-2.webp','https://example.test/entrada.webp']){
    assert.equal(highResolution(src),undefined);
  }
});

test('cada final de 01 a 08 usa sua perspectiva de um quarto do 4º ao 13º, sem reaproveitá-la em dois quartos',()=>{
  for(let n=1;n<=8;n++){
    const final=String(n).padStart(2,'0');
    const expected=new URL(base+'media/interiores/'+final+'.webp',root);
    webp(expected);
    for(let floor=4;floor<=13;floor++){
      const unit={floor,final,number:floor+final};
      const view=apartmentView(unit,1);
      assert.equal(view.src,expected.href,unit.number);
      assert.match(view.title,/1 quarto/);
      assert.equal(apartmentView(unit,2),null,unit.number);
    }
  }
});

test('loja, 1401 e 1402 não recebem uma perspectiva residencial típica',()=>{
  const exceptions=[null,{floor:0,number:'LOJA',final:''},{floor:14,number:'1401',final:'01'},{floor:14,number:'1402',final:'02'}];
  for(const unit of exceptions)for(const q of [1,2])assert.equal(apartmentView(unit,q),null);
});
