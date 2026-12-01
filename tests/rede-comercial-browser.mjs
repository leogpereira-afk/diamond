// Executar com os caminhos do módulo Playwright e do executável local do Chrome.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.argv[2]).href);
const arquivo=nome=>fileURLToPath(new URL('../'+nome,import.meta.url));
const browser=await chromium.launch({headless:true,executablePath:process.argv[3]||undefined});
try {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const html='<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width"><title>Rede sintética</title><div id="rede"></div><select id="autor"></select></html>';
 await page.route('**/*',r=>r.request().url().split('#')[0]==='https://diamond.test/'?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await page.goto('https://diamond.test/#/admin/corretores');
 await page.evaluate(()=>{
 const nav=[],exemplos=new Map(),usuarios=[{usuario:'eq',nome:'Exemplo',papel:'corretor',corretores:[{nome:'Pessoa Fictícia'}]}];
 window.consultas=nav;
 window.STORE={
   getUsuarios:()=>[],getUser:()=>({usuario:'teste',papel:'admin'}),getUnidades:()=>[],getPropostas:()=>[],
   listEnvios:async()=>[{propostaId:'p-rede',firstView:'2026-11-07T12:00:00Z'}],
   api:async(action,{after}={})=>{
     if(action==='getCfg')return {usuarios};
     if(action==='listPropostas') {
       if(window.falharPropostas)throw Error('Falha sintética');
       return after?{propostas:[{id:'p-rede',corretor:'Pessoa Fictícia',corretorUsuario:'eq',unidade:'X'}]}:{propostas:[],nextAfter:'p-anterior'};
     }
     if(action==='list')return {unidades:[{id:'u-X',unidade:'X',status:'Vendido',vendedorNome:'Pessoa Fictícia',vendedorUsuario:'eq'}]};
     throw Error('Consulta inesperada');
   }
 };
 window.ComercialStore={listar:async(tipo)=>{nav.push(tipo);return [...exemplos.values()].filter(r=>!tipo||r.tipo===tipo);},salvar:async obj=>{exemplos.set(obj.id,obj);return obj;},podeAcessar:()=>true};
 });
 await page.addScriptTag({path:arquivo('rede-domain.js')});await page.addScriptTag({path:arquivo('rede.js')});await page.addStyleTag({path:arquivo('rede.css')});
 await page.evaluate(()=>DiamondRede.render(document.querySelector('#rede')));
 const rede=page.getByRole('button',{name:'Rede comercial',exact:true});
 const busca=page.getByLabel('Buscar corretor');
 assert.equal(await rede.getAttribute('aria-expanded'),'false');
 assert.ok(!await busca.isVisible());
 assert.ok(!await page.getByRole('heading',{name:'Ranking de corretores'}).isVisible());
 assert.ok(await page.getByRole('button',{name:'Cadastrar imobiliária'}).isVisible());
 assert.equal(await page.evaluate(()=>window.consultas.length),0);
 await page.getByRole('button',{name:'Cadastrar corretor'}).click();
 const nome=page.getByRole('textbox',{name:'Nome',exact:true});
 await nome.fill('Rascunho de cadastro');
 assert.equal(await rede.getAttribute('aria-expanded'),'true');
 await rede.click();
 assert.ok(!await nome.isVisible());
 await rede.click();
 assert.equal(await nome.inputValue(),'Rascunho de cadastro');
 await page.getByRole('button',{name:'Cancelar'}).click();
 await rede.click();
 await rede.focus();
 await rede.press('Enter');
 assert.equal(await rede.getAttribute('aria-expanded'),'true');
 await busca.fill('Fictícia');
 await rede.press('Space');
 assert.equal(await rede.getAttribute('aria-expanded'),'false');
 assert.ok(!await busca.isVisible());
 await rede.press('Enter');
 assert.equal(await busca.inputValue(),'Fictícia');
 await busca.fill('');
 const antigo=page.locator('.rede-pessoa summary').filter({hasText:'Pessoa Fictícia'});
 assert.match(await antigo.innerText(),/1 registradas · 1 enviadas · 1 vendas/);
 await page.evaluate(async()=>{window.falharPropostas=true;await DiamondRede.render(document.querySelector('#rede'));});
 assert.match(await antigo.innerText(),/— registradas · — enviadas · 1 vendas/);
 assert.match(await page.locator('.rede-ranking [role="status"]').innerText(),/Propostas indisponíveis/);
 await page.evaluate(()=>{window.falharPropostas=false;});
 await page.getByRole('button',{name:'Atualizar resultados'}).click();
 await page.waitForFunction(()=>document.querySelector('.rede-pessoa summary')?.textContent.includes('1 enviadas'));
 await page.evaluate(()=>{const btn=document.createElement('button');btn.id='envio';document.body.append(btn);DiamondRede.confirmarEnvio(btn,{id:'p-teste'});window.confirm=()=>true;});
 await page.locator('#envio').click();await page.getByText('Envio confirmado').waitFor();
 assert.equal(await page.evaluate(()=>window.consultas.at(-1)),'envio');
 const pixel=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('2d');g.fillStyle='#888';g.fillRect(0,0,16,16);return c.toDataURL('image/png').split(',')[1];});
 const foto={name:'foto-sintetica.png',mimeType:'image/png',buffer:Buffer.from(pixel,'base64')};
 await page.getByRole('button',{name:'Cadastrar corretor'}).click();
 await page.getByRole('textbox',{name:'Nome',exact:true}).fill('Agente Sintético');await page.getByLabel('Instagram').fill('@perfil.exemplo');await page.getByLabel('Foto',{exact:true}).setInputFiles(foto);
 await page.getByRole('button',{name:'Salvar ficha'}).click();
 await page.getByText('Agente Sintético',{exact:true}).waitFor();
 await page.locator('summary').filter({hasText:'Agente Sintético'}).click();
 assert.equal(await page.getByRole('link',{name:'@perfil.exemplo'}).getAttribute('href'),'https://www.instagram.com/perfil.exemplo/');
 await page.getByRole('button',{name:'Cadastrar imobiliária'}).click();
 await page.getByRole('textbox',{name:'Nome',exact:true}).fill('Agência Sintética');await page.getByLabel('Endereço').fill('Endereço de teste');await page.getByLabel('Nome do responsável').fill('Pessoa de teste');await page.getByLabel('Foto',{exact:true}).setInputFiles(foto);
 await page.getByRole('button',{name:'Salvar ficha'}).click();
 const fichaAgente=page.locator('.rede-pessoa').filter({hasText:'Agente Sintético'});
 const editarAgente=fichaAgente.getByRole('button',{name:'Editar ficha',exact:true});
 if(!await editarAgente.isVisible())await fichaAgente.locator('summary').click();
 await editarAgente.click();
 await page.getByLabel('Vínculo').selectOption({label:'Agência Sintética'});
 await page.getByRole('button',{name:'Salvar ficha'}).click();await page.locator('summary').filter({hasText:'Agente Sintético'}).filter({hasText:'Agência Sintética'}).waitFor();
 const lista=await page.evaluate(async()=>{const lista=[];await DiamondRede.preencherAutores(document.querySelector('#autor'),lista);return lista;});
 assert.equal(lista[0].nome,'Agente Sintético');assert.equal(lista[0].empresa,'Agência Sintética');
 assert.equal(await page.locator('img.rede-avatar').count(),2);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=396));
 await page.goto('https://diamond.test/#/admin/corretores?ranking=1');
 await page.evaluate(()=>DiamondRede.render(document.querySelector('#rede')));
 await antigo.waitFor();
 assert.equal(await rede.getAttribute('aria-expanded'),'true');
 console.log('Rede móvel validada com dados sintéticos: recolhimento por teclado, conservação da busca, cadastro, fotos, vínculo, autoria, ranking, indisponibilidade e recuperação.');
} finally {await browser.close();}
