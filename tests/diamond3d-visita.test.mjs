import test from 'node:test';
import assert from 'node:assert/strict';
import {chapters,guideChoice,lastChapter,showable} from '../diamond3d/visita.js';
import {portfolio} from '../diamond3d/portfolio.js';
import {tours} from '../diamond3d/catalog.js';
const apt=(id,fields={})=>({id,final:id.slice(-2),floor:Math.floor(Number(id)/100),
  ready:true,status:'Disponível',pending:false,match:true,...fields});

test('Roteiro usa o acervo e leva às duas fontes oficiais do Diamond',()=>{
  assert.equal(chapters[lastChapter].label,'Plantas');
  const assets=new Set(portfolio.map(item=>item.key));
  for(const c of chapters){
    assert.ok(assets.has(c.key));
    if(c.extra)assert.ok(assets.has(c.extra[0]));
  }
  const walks=chapters.filter(c=>c.walk!=null).map(c=>[c.label,tours[c.walk].url]);
  assert.deepEqual(walks,[['Apartamento','https://domodiamond1.netlify.app/'],['Rooftop','https://domodiamond2.netlify.app/']]);
});

test('A comparação só oferece unidades típicas livres, atualizadas e dentro do filtro',()=>{
  const allowed=apt('403',{base:null});
  assert.ok(showable(allowed));
  for(const u of [apt('1401'),apt('LOJA',{floor:0}),apt('1209'),apt('503',{pending:true}),
      apt('603',{match:false}),apt('703',{ready:false}),apt('803',{status:'Reservado'}),apt('903',{status:'Vendido'})]){
    assert.ok(!showable(u));
  }
  const choice=guideChoice([apt('703'),apt('401'),allowed],{final:'03'});
  assert.equal(choice.unit,allowed);
  assert.deepEqual(choice.options.map(o=>o.id),['403','703']);
});

test('Venda durante a visita não troca silenciosamente a unidade ou o final',()=>{
  const units=[apt('403'),apt('503'),apt('604')];
  const guide={id:'503',final:'03'};
  assert.equal(guideChoice(units,guide).unit.id,'503');
  units[1].status='Vendido';
  const next=guideChoice(units,guide);
  assert.equal(next.unit,null);
  assert.equal(next.final,'03');
  assert.deepEqual(next.options.map(u=>u.id),['403']);
  assert.equal(guideChoice([],{final:'08'}).unit,null);
});
