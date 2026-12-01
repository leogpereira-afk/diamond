// Uso: node tests/medir-carregamento-comercial.mjs /caminho/do/checkout antes|depois resultado.json
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
import {writeFileSync} from 'node:fs';
const [dir,tag,destino]=process.argv.slice(2);
if(!dir||!['antes','depois'].includes(tag)||!destino)throw Error('Informe o checkout, a etapa e o arquivo JSON de saída.');
const {criarServidorVendas}=await import(pathToFileURL(join(resolve(dir),'tests/serve-vendas-preview.mjs')).href);
const {server,base}=criarServidorVendas(8892);
await new Promise(r=>server.listen(8892,'127.0.0.1',r));
let browser;
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
 const results=[];
 for(const [profile,width,kbps,cpu] of [['desktop',1366,9000,1],['celular',390,3200,3]]) {
   for(const [route,sel] of [['home','#f-busca'],['admin/corretores','.gestao-corretores'],['admin/historico','.ht-btn'],...(tag==='antes'?[]:[['comercial','.gc-toolbar'],['admin/corretores?ranking=1','.rede-ranking .rede-pessoa']])]) {
    for(let round=0;round<3;round++){
     const ctx=await browser.newContext({viewport:{width,height:870},serviceWorkers:'block'});
     await ctx.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
     const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
     await cdp.send('Network.enable');
     await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:60,downloadThroughput:kbps*125,uploadThroughput:kbps*125});
     await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
     await page.goto(base+'/#/'+route,{waitUntil:'commit'});
     await page.locator(sel).first().waitFor({timeout:20000});
     const cold=await page.evaluate(()=>performance.now());
     await page.waitForTimeout(350);
     const fallback=route==='home'?'admin/historico':'home';
     await page.evaluate(hash=>location.hash='#/'+hash,fallback);
     await page.locator(fallback==='home'?'#f-busca':'.ht-btn').first().waitFor();
     await page.evaluate(hash=>{window.beg=performance.now();location.hash='#/'+hash},route);
     await page.locator(sel).first().waitFor();
     const warm=await page.evaluate(()=>performance.now()-window.beg);
     results.push({profile,route,cold:Math.round(cold),warm:Math.round(warm)});
     await ctx.close();
    }
    console.log(profile,route,results.slice(-3));
   }
 }
 writeFileSync(destino,JSON.stringify(results));
} finally {await browser?.close();server.close();}
