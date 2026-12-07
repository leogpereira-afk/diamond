// Executar contra serve-corretores-preview com DMD_PREVIA_CARTEIRA=1 e DMD_TEST_PGLITE.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.argv[2]).href);
const origem=new URL(process.argv[4]);
if(origem.hostname!=='127.0.0.1')throw Error('Este teste só altera os dados fictícios da prévia local.');
const browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
const nome='Maria de teste',agencia='Horizonte Imóveis · demonstração',cliente='Cliente da carteira de Maria';
const login='maria.carteira',senha='senha-apenas-de-teste';
const botao=(el,name)=>el.getByRole('button',{name,exact:true});
try{
  const page=await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block',locale:'pt-BR'});
  const erros=[];page.on('pageerror',e=>erros.push(e.message));
  await page.goto(origem.href+'#/admin/corretores');
  const rede=page.locator('#cadastro-rede'),dialog=rede.getByRole('dialog');
  const linha=titulo=>rede.locator('.cr-linha').filter({has:page.getByRole('heading',{name:titulo,exact:true})});
  await botao(linha(agencia),'Ver equipe').click();
  const abrir=async()=>{
    await botao(linha(nome),'Passar para individual').click();
    await dialog.getByText('1 cliente e 1 proposta para transferir.',{exact:true}).waitFor();
  };
  await abrir();await botao(dialog,'Cancelar').click();
  await page.setViewportSize({width:390,height:844});
  await abrir();
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Diálogo maior que a tela do celular.');
  await dialog.getByLabel('Login',{exact:true}).fill(login);
  await dialog.getByLabel('Senha individual',{exact:true}).fill(senha);
  await botao(dialog,'Transferir carteira').click();
  await rede.getByText(nome+' passou para o perfil individual. Carteira transferida com 1 cliente e 1 proposta.').waitFor();
  assert.equal(await rede.getByRole('navigation',{name:'Consultar a rede'}).getByRole('button',{name:'Corretores',exact:true}).getAttribute('aria-pressed'),'true');
  await botao(linha(nome),'Gerenciar acesso').click();
  assert.equal(await dialog.getByLabel('Login',{exact:true}).inputValue(),login);
  await dialog.getByText('Carteira recebida de '+agencia,{exact:false}).waitFor();await botao(dialog,'Cancelar').click();
  await botao(rede.getByRole('navigation',{name:'Consultar a rede'}),'Imobiliárias').click();
  const equipe=rede.getByRole('region',{name:'Equipe de '+agencia,exact:true});
  if(!(await equipe.isVisible()))await botao(linha(agencia),'Ver equipe').click();
  await equipe.getByRole('heading',{name:'Pedro de teste',exact:true}).waitFor();
  assert.equal(await equipe.getByRole('heading',{name:nome,exact:true}).count(),0);

  // Um aparelho novo entra com a senha criada no próprio formulário, sem a sessão de demonstração.
  const pessoal=await browser.newContext({serviceWorkers:'block',locale:'pt-BR'});
  await pessoal.route('**/fixture.js',route=>route.fulfill({contentType:'application/javascript',body:''}));
  const portal=await pessoal.newPage();portal.on('pageerror',e=>erros.push(e.message));
  await portal.goto(origem.href+'#/login');
  await portal.getByPlaceholder('usuário',{exact:true}).fill(login);
  await portal.getByPlaceholder('senha',{exact:true}).fill(senha);
  await botao(portal,'Entrar').click();
  await portal.waitForURL('**/#/home');
  await portal.goto(origem.href+'#/clientes');
  await portal.locator('#crm-lista .lead-card').filter({hasText:cliente}).waitFor();
  assert.equal(await portal.locator('#crm-lista .lead-card').count(),1);
  await portal.getByRole('link',{name:'Minhas propostas',exact:true}).click();
  await portal.getByRole('link',{name:cliente,exact:true}).click();
  await portal.getByRole('heading',{name:cliente,exact:true}).waitFor();
  assert.equal(new URL(portal.url()).hash.split('?')[0],'#/proposta/p-carteira-maria');
  await portal.getByText(agencia,{exact:true}).waitFor();
  await portal.getByRole('link',{name:new RegExp(cliente)}).click();
  assert.equal(new URL(portal.url()).hash.split('?')[0],'#/cliente/lead-carteira-maria');
  assert.deepEqual(erros,[]);
  console.log('A transferência preservou a ficha, o cliente e a proposta original. O novo login abriu ambos em um navegador sem sessão anterior.');
}finally{await browser.close();}
