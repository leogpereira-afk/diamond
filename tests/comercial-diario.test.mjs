import test from 'node:test';
import assert from 'node:assert/strict';
import '../comercial-domain.js';
import {backend} from './helpers.mjs';
const D=globalThis.DiamondComercialDomain;
const base={data:'2026-12-02',responsavel:'Coordenação de teste'};
test('diário conta corretores únicos e usa a data efetiva de realização',()=>{
  const dados=[
    ...['a','b'].map(id=>({...base,id,tipo:'contato',estado:'Contatado',corretorId:'p1'})),
    {...base,tipo:'evento',estado:'Realizado',realizadoEm:'2026-12-09'},
    {...base,tipo:'evento',estado:'Agendado'},
    {...base,tipo:'evento',estado:'Cancelado'}
  ];
  const r=D.indicadores(dados,'2026-12-01','2026-12-06','2026-12-06',[{id:'p1'}]);
  assert.equal(r.contatados.length,1);assert.equal(r.agendadas.length,1);assert.equal(r.realizadas.length,0);
  assert.deepEqual(D.periodo('2027-01-01','semana'),['2026-12-28','2027-01-03']);
  assert.deepEqual(D.periodo('2028-02-28','mes'),['2028-02-01','2028-02-29']);
  assert.equal(D.dia('2026-12-05T01:00:00Z'),'2026-12-04');
});
test('conflito de agenda aceita horários adjacentes, outro responsável e o próprio evento',()=>{
  const original={...base,id:'123',tipo:'evento',estado:'Agendado',hora:'10:00',fimHora:'11:00'};
  assert.equal(D.conflito([original],{...original}),false);
  assert.equal(D.conflito([original],{...original,id:'234',hora:'10:30'}),true);
  assert.equal(D.conflito([original],{...original,id:'234',hora:'11:00',fimHora:'11:30'}),false);
  assert.equal(D.conflito([original],{...original,id:'234',responsavel:'Outro'}),false);
});
test('origens e retornos conciliam IDs, preservam origens desconhecidas e descartam encerrados',()=>{
  const leads=[{id:'l',cliente:'Nome repetido',origemComercial:'Google',estagio:'novo',proximoContato:'2026-12-01'},{id:'x',cliente:'Nome repetido',estagio:'fechado',proximoContato:'2026-12-01'}];
  const s=D.origens(leads,[{id:'p',leadId:'l'},{id:'rascunho',leadId:'l'}],[{status:'Vendido',clienteId:'x'},{status:'Reservado',clienteId:'l'}],[{tipo:'origem',leadId:'l',canal:'Evento'}],new Map([['p','2026-12-01']]));
  assert.deepEqual(s.find(x=>x.canal==='Evento'),{canal:'Evento',leads:1,propostas:1,vendas:0});
  assert.equal(s.find(x=>x.canal==='Não informada').vendas,1);
  assert.deepEqual(D.retornos([],leads,[]).map(x=>x.id),['l']);
});
test('origem capturada no CRM sobrevive à gravação de um cliente antigo',async()=>{
  const b=backend(), lead={id:'lead-123',cliente:'Cliente fictício',primeiroContato:'2026-12-01',origemComercial:'Site'};
  assert.equal((await b.request('upsertLead',{lead},'admin')).lead.origemComercial,'Site');
  const antigo={...lead};delete antigo.origemComercial;
  assert.equal((await b.request('upsertLead',{lead:antigo},'admin')).lead.origemComercial,'Site');
});
