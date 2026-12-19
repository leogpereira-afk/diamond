import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {plans} from '../diamond3d/catalog.js';
import {orbitPlan} from '../diamond3d/media.js';
import {widePlans} from '../diamond3d/two-bedroom-wide.js';
import {tallPlans} from '../diamond3d/two-bedroom-tall.js';

const root = new URL('../', import.meta.url);
const proposal = {};
runInNewContext(readFileSync(new URL('proposta-domain.js', root), 'utf8'), proposal);

// Os WebP de um quarto foram comparados pixel a pixel com a montagem comercial
// aprovada. Para dois quartos o próprio arquivo de proposta é a imagem original.
const aprovadas = [
  ['01-1', 2048, 1024, '51c69086ef24ae40390ebb1f6f1b3b94656b0ab5717e5d88d8b9bf8558041ca6'],
  ['01-2', 946, 1663, '52ae2d19fda5a7f9f176ab8d604b29d81fecc6d7a79db77b10176979a0a13057'],
  ['02-1', 2048, 1024, '27fe1ecf2174f9c1136b9362c9cfa893c23aaf290323a6558832dc79f86523cc'],
  ['03-1', 2048, 1024, 'dcb0932dd1183e18faf6dc5d6d5d8f3b10b59ac7aa00f73679e98d890aeade25'],
  ['03-2', 2048, 1024, '96c3b8429efe831ec1cc920b4b574c2da84c4f420d5733c1788c957b4ec854e4'],
  ['04-1', 2048, 1024, 'b07c7b48bfde152bad032e3f748787c8dbb61667e739a12ec0ebbeebd7079b3f'],
  ['04-2', 2048, 1024, 'f5815e6051ad6aaa564d9232c9b8f3788d0e4d4172c43489d1ea9016bdb44df7'],
  ['05-1', 2048, 1024, 'cdccc6ee38ee939d208ac0700c0db65ba8cd54a42235875ce0d7f946df8ea829'],
  ['05-2', 2048, 1024, '2014a5b066bf9d6c0405e43355d9d9b21f6530481c91c3449ad8cd0a76c8bfe4'],
  ['06-1', 2048, 1024, 'c37df37c227c394f4417ff556a06f2eb2bc43947cc557d7959f0af47a23dc935'],
  ['06-2', 2048, 1024, '62e926aeecd0a603e38886a8c50fa1c6c5570652c95e829172db3548dbd22485'],
  ['07-1', 2048, 1024, 'ef2640e42b08d1ef75be09060bfc5a9c9288c9f57195d1b64b2532cd1cfe4227'],
  ['07-2', 981, 1604, '2bce574d0630912f55b88ef36a3cde8050d14f6a879656219bf4ac3deaef2d05'],
  ['08-1', 2048, 1024, '6db0c391e7bcb9c136aec88beda86d24ce6d2d38aa7afa6805c5cd931cf48a52'],
  ['08-2', 981, 1604, '1147be5a8eee2a966445eeb8979ebd9e5b71e1f6bd99c57b189f730d15789434'],
];

test('as 15 plantas originais conservam a identidade, o formato e as dimensões aprovadas', () => {
  assert.deepEqual(Object.keys(plans).sort(), aprovadas.map(([key]) => key).sort());
  for (const [key, width, height, digest] of aprovadas) {
    const plan = plans[key];
    const file = plan.original || proposal.DiamondProposta.urlPlantaPublicada(plan.publishedId);
    assert.ok(file, key);
    const bytes = readFileSync(new URL(file, root));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, key);
    if (key.endsWith('-1')) {
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L', key);
      const size = bytes.readUInt32LE(21);
      assert.equal((size & 0x3fff) + 1, width, key);
      assert.equal(((size >>> 14) & 0x3fff) + 1, height, key);
    } else {
      assert.equal(plan.publishedId, 'diamond-2q-' + key.slice(0, 2));
      assert.equal(bytes.toString('ascii', 12, 16), 'IHDR', key);
      assert.equal(bytes.readUInt32BE(16), width, key);
      assert.equal(bytes.readUInt32BE(20), height, key);
    }
  }
});

test('os oito finais de um quarto têm renders próprios, separados das plantas de dois quartos', () => {
  const imagens=new Set();
  for (const [key, plan] of Object.entries(plans)) {
    if (key.endsWith('-2')) {
      assert.equal(plan.render, null, key);
      continue;
    }
    const final=key.slice(0,2);
    assert.equal(plan.render, './diamond3d/media/plantas-render/'+final+'.webp', key);
    const bytes=readFileSync(new URL(plan.render, root));
    assert.equal(bytes.toString('ascii',8,12),'WEBP', key);
    assert.equal(bytes.readUInt32LE(4)+8,bytes.length, key);
    imagens.add(createHash('sha256').update(bytes).digest('hex'));
  }
  assert.equal(imagens.size,8);
});

test('cada modelo de dois quartos usa o PNG aprovado para aquele final e seu traçado nativo',()=>{
  const api={proposal:proposal.DiamondProposta},models={...widePlans,...tallPlans};
  const approved=aprovadas.filter(([key])=>key.endsWith('-2'));
  assert.deepEqual(Object.keys(models).sort(),approved.map(([key])=>key.slice(0,2)).sort());
  for(const [key,width,height] of approved){
    const final=key.slice(0,2),asset=plans[key],model=models[final],u={floor:4,final};
    assert.deepEqual([model.width,model.height],[width,height]);
    const orbit=orbitPlan(api,u,2,asset);
    assert.equal(orbit.texture,api.proposal.urlPlantaPublicada('diamond-2q-'+final));
    assert.equal(orbit.rooms,2);
    const mattresses=model.solids.filter(({polygon,kind})=>{
      if(kind!=='bed')return false;
      const area=Math.abs(polygon.reduce((a,[x,y],i)=>{const [nx,ny]=polygon[(i+1)%polygon.length];return a+x*ny-y*nx;},0))/2;
      return area/model.pixelsPerMeter**2>.6;
    });
    assert.equal(mattresses.length,2,'Dois colchões próprios no final '+final);
    assert.ok(model.solids.every(solid=>solid.height>0&&solid.polygon.length>=3));
    assert.equal(orbitPlan(api,{...u,floor:14},2,asset),null);
    assert.equal(orbitPlan(api,u,2,{fileId:'outra-planta',alternate:asset}),null);
    assert.equal(orbitPlan(api,u,2,plans[final+'-1']),null);
    assert.equal(orbitPlan({...api,portable:true},u,2,asset),null);
  }
  assert.equal(orbitPlan(api,{floor:4,final:'02'},2,plans['02-2']),null);
});
