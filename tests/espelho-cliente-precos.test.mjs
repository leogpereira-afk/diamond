import test from 'node:test';
import assert from 'node:assert/strict';
import {backend,store} from './helpers.mjs';

function base(){
  const b=backend();
  b.table('cfg').set('cfg',{cliente:{precos:false},tabelaId:'t-1'});
  b.table('cfg').get('usuarios').push({usuario:'parceiro',papel:'corretor',ativo:true,hash:'fake'});
  b.table('unidades').clear();
  for(const [i,status] of ['Disponível','Vendido','Reservado'].entries()){
    const unidade=String(403+i),id='u-'+unidade;
    b.table('unidades').set(id,{
      id,unidade,area:40,andar:4,status,fotoId:'planta',qtdVagas:1,atualizadoEm:'2026-12-18T10:00:00Z',
      precoVersao:'t-1',precoBase:300000,desconto:.10,valorNegociado:270000,
      precoTabelaOrigem:{precoBase:280000},precoTabelaReferencia:{precoBase:275000},
      obs:'interno',vendedorNome:'Equipe interna',compradorNome:'Pessoa fictícia'
    });
  }
  return b;
}

test('cliente com preços ocultos recebe apenas dados do espelho e a versão para sincronização',async()=>{
  const b=base();
  const res=await b.request('list',{cliente:{precos:true}},'cliente');
  assert.equal(res.status,200);
  assert.equal(res.total,3);
  for(const u of res.unidades){
    assert.deepEqual(Object.keys(u).sort(),
      ['id','unidade','area','andar','status','fotoId','qtdVagas','atualizadoEm','precoVersao','precoRestrito'].sort());
    assert.equal(u.precoRestrito,true);
    assert.equal(u.precoVersao,'t-1');
  }
});

test('cliente com preços liberados vê somente os valores das disponíveis, inclusive na configuração antiga',async()=>{
  const b=base();
  for(const cliente of [{precos:true},undefined]){
    b.table('cfg').get('cfg').cliente=cliente;
    const res=await b.request('list',{},'cliente');
    const livre=res.unidades.find(u=>u.status==='Disponível');
    assert.equal(livre.precoBase,300000);
    assert.equal(livre.desconto,.10);
    assert.equal(livre.precoRestrito,undefined);
    for(const u of res.unidades){
      for(const k of ['precoTabelaOrigem','precoTabelaReferencia','valorNegociado','obs','compradorNome','vendedorNome'])assert.equal(u[k],undefined,k);
      if(u!==livre){
        assert.equal(u.precoBase,undefined);
        assert.equal(u.desconto,undefined);
        assert.equal(u.precoRestrito,true);
      }
    }
  }
});

test('a restrição de cliente preserva os demais perfis, os dados originais e a paginação',async()=>{
  const b=base();
  const res=await b.request('list',{after:'u-403'},'cliente');
  assert.deepEqual(res.unidades.map(u=>u.id),['u-404','u-405']);
  assert.equal((await b.request('list',{},null)).status,403);
  for(const user of ['parceiro','domo','admin']){
    const {unidades}=await b.request('list',{},user);
    assert.equal(unidades.find(u=>u.id==='u-403').precoBase,300000);
    assert.equal(unidades.find(u=>u.id==='u-405').precoBase,user==='parceiro'?undefined:300000);
  }
  assert.equal(b.table('unidades').get('u-403').valorNegociado,270000);
});

test('ocultar e liberar preços renova o espelho mesmo sem nova revisão da tabela',async()=>{
  const b=base();
  const {s,mem}=store(async(_,opts)=>{
    const data=JSON.parse(opts.body),r=await b.request(data.action,data,'cliente');
    return {ok:r.status===200,status:r.status,json:async()=>r};
  });
  s.setUser({usuario:'cliente',papel:'cliente',senhaHash:'fake'},true);
  mem.set('dv_unidades',JSON.stringify([{id:'u-403',precoBase:320000,precoVersao:'t-1',atualizadoEm:'2099-01-01T00:00:00Z'}]));
  await s.pull();
  assert.equal(s.status().estado,'ok');
  assert.equal(s.unidadePorId('u-403').precoBase,undefined);
  assert.equal(s.unidadePorId('u-403').precoRestrito,true);
  Object.assign(b.table('cfg').get('cfg'),{cliente:{precos:true},atualizadoEm:'2026-12-18T11:00:00Z'});
  await s.pull();
  assert.equal(s.getCfg().cliente.precos,true);
  assert.equal(s.unidadePorId('u-403').precoBase,300000);
  assert.equal(s.unidadePorId('u-403').precoRestrito,undefined);
  assert.equal(s.unidadePorId('u-404').precoRestrito,true);
});
