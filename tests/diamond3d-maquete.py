"""Prova isolada de seleção 3D. Requer Python 3.9+, Playwright e Chrome local.
Uso: python3 tests/diamond3d-maquete.py [diretório de saída]
Não carrega a aplicação nem seus serviços. Serve em memória apenas as dependências listadas.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, sys, csv, gzip, platform

project = Path(__file__).resolve().parents[1]
source = project / 'diamond3d'
dest = Path(sys.argv[1]) if len(sys.argv)>1 else project.parent/'evidencias'/'maquete'
dest.mkdir(exist_ok=True,parents=True)
shots=dest/'fotos'
shots.mkdir(exist_ok=True)
modules=['scene.js','architecture.js','finishes.js','diamond-marks.js','section.js','section-plans.js','section-materials.js',
         'vendor/three.module.min.js','vendor/three.core.min.js']
base='http://127.0.0.1/'
traffic=[]
errors=[]
def router(route):
    r=route.request
    traffic.append((r.method,r.url))
    if r.method=='GET' and r.url==base:
        return route.fulfill(content_type='text/html',body='<style>body{margin:0}main{width:100vw;height:100vh}</style><main></main>')
    file_url=r.url.partition('?')[0]
    if r.method=='GET' and file_url in [base+x for x in modules]:
        return route.fulfill(path=str(source/file_url[len(base):]),content_type='text/javascript')
    errors.append('Requisição fora da simulação isolada')
    route.abort()

def fixture():
    # Mesmo conjunto estrutural e distribuição fictícia usados pela prévia. Nenhum status ou valor lido.
    seed=json.loads((project/'supabase/functions/dmd-api/seed-units.json').read_text())
    demo=[]
    for i,row in enumerate(seed):
        n=row['unidade']
        status='Disponível' if n in ['402','403','404','1401','1402','LOJA'] else 'Vendido' if i%4==0 else 'Reservado' if i%7==0 else 'Disponível'
        demo.append(dict(id='u-'+n,number=n,floor=row['andar'],area=row['area'],status=status,match=True))
    return demo

units=fixture()
assert len(units)==len(set(u['id'] for u in units))==83
expected=['LOJA']+[str(100*f+e) for f in range(4,15) for e in range(1,3 if f==14 else 9)]
assert sorted(expected)==sorted(u['number'] for u in units)
results={}
with sync_playwright() as playwright:
    with playwright.chromium.launch(channel='chrome',headless=True,args=['--enable-unsafe-swiftshader']) as browser:
        version=browser.version
        print('Chrome',version,flush=True)
        page=browser.new_page(viewport={'width':540,'height':300},reduced_motion='reduce',has_touch=True)
        page.route('**/*',router)
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
        page.goto(base)
        cells=page.evaluate("""async units=>{
            const {createScene}=await import('/scene.js')
            const {manifest}=await import('/architecture.js')
            window.picks=[]
            window.units=units
            window.start=()=>{
              window.view=createScene(document.querySelector('main'),{
                onPick:id=>picks.push(id),onError:e=>console.error(e),onMove:c=>window.cam=c})
              view.set({units})
            }
            window.flush=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
            start()
            await flush()
            return Object.fromEntries(manifest())
        }""",units)
        assert set(cells)==set(expected)
        for n in expected:
            c=cells[n]
            u=next(v for v in units if v['number']==n)
            assert c['floor']==u['floor']
            if n!='LOJA':
                pos=int(n[-1])
                # Referência independente do código da maquete: mapa de áreas, prancha 03.
                assert c['s']==(-1 if pos%2 else 1)
                assert c['front']==(pos<=2) and c['back']==(pos>=7)
                assert abs(c['y']-(10.62+3.06*(int(n)//100-4)))<.001
                band=[(13,22),(-2.1,8.6),(-12.6,-1.95),(-21.6,-12.35)][(pos-1)//2]
                assert band[0]<c['mid']<band[1]
            uid=u['id']
            camera=page.evaluate("""async id=>{
              picks.length=0
              view.set({selected:id})
              if(!view.focus(id))throw Error(id)
              await flush()
              return cam
            }""",uid)
            page.touchscreen.tap(270,150)
            picks=page.evaluate('picks.slice()')
            expected_picks=[] if u['status']=='Vendido' else [uid]
            assert picks==expected_picks,(n,u['status'],picks,camera)
            page.screenshot(path=str(shots/(n+'.jpg')),type='jpeg',quality=88)
            results[n]=dict(u,camera=camera,picked=picks[0] if picks else None)
            if n.endswith('08') or n in ['LOJA','1402']:print('Última unidade testada',n,flush=True)
        def check(js,expected):
            page.evaluate("async()=>{picks.length=0;"+js+"; await flush()}")
            page.touchscreen.tap(270,150)
            actual=page.evaluate('picks.slice()')
            assert actual==expected,(js,actual,expected)
        check("view.set({selected:null});view.focus('pool')",['pool'])
        # Mesma mira, em lados opostos. Não propagar toque após filtragem ou para vizinho oculto.
        check("view.setCamera({x:0,y:11.96,z:1.88,distance:37,azimuth:270,elevation:1})",['u-403'])
        check("view.setCamera({azimuth:90})",['u-404'])
        # A unidade vendida continua na frente da 403. O toque não atravessa a fachada.
        check("view.set({units:units.map(u=>u.number==='404'?{...u,status:'Vendido'}:u)})",[])
        check("view.set({units:units.map(u=>({...u,match:u.number==='403'}))})",[])
        check("view.set({units,available:true})",['u-404'])
        check("view.set({available:false});view.setCamera({x:0,y:5,z:2,distance:24,azimuth:270,elevation:1})",[])
        check("view.setCamera({x:0,y:46,z:11,distance:26,azimuth:270,elevation:1})",[])
        check("view.setCamera({x:0,y:27,z:10,distance:26,azimuth:270,elevation:1})",[])
        page.evaluate("view.focus('u-403');picks.length=0")
        page.mouse.move(100,150)
        page.mouse.down()
        page.mouse.move(270,150,steps=6)
        page.mouse.up()
        assert page.evaluate('picks.length')==0
        page.evaluate('view.reset()')
        page.evaluate('flush()')
        before=page.evaluate('view.getCamera()')
        cdp=page.context.new_cdp_session(page)
        for stage,spread in [('touchStart',40),('touchMove',110),('touchEnd',0)]:
            cdp.send('Input.dispatchTouchEvent',dict(type=stage,touchPoints=[dict(x=270+i*spread,y=150,id=i+1) for i in [-1,1]] if spread else []))
        assert page.evaluate('picks.length')==0
        exterior=page.evaluate('view.getCamera()')
        assert exterior['distance']<before['distance']
        # A pinça externa não entra no pavimento. O corte explícito aceita foco
        # somente no seu andar e devolve ao enquadramento que o usuário criou.
        page.evaluate("view.set({sectionFloor:8})")
        assert page.evaluate("view.focus('u-803') && !view.focus('u-403')")
        page.evaluate("view.setCamera({azimuth:121,elevation:68,x:1.3,z:-2.4});view.zoom(1.6)")
        cut_camera=page.evaluate('view.getCamera()')
        page.evaluate("view.set({sectionFloor:14})")
        roof_camera=page.evaluate('view.getCamera()')
        for field in ['azimuth','elevation','distance','x','z']:
            assert abs(roof_camera[field]-cut_camera[field])<.0001, field
        assert abs(roof_camera['y']-cut_camera['y']-6*3.06)<.0001
        assert page.evaluate("view.focus('u-1401')")
        left=page.evaluate('view.getCamera()')
        assert page.evaluate("view.focus('u-1402') && !view.focus('u-803')")
        right=page.evaluate('view.getCamera()')
        assert (left['x'],left['z'])!=(right['x'],right['z'])
        assert left['azimuth']==right['azimuth']==roof_camera['azimuth']
        page.evaluate("view.set({sectionFloor:null})")
        assert page.evaluate('view.getCamera()')==exterior
        # Toque interrompe a órbita e o próximo comando explícito deve retomá-la.
        page.emulate_media(reduced_motion='no-preference')
        page.evaluate('view.set({spin:true})')
        page.evaluate('flush()')
        page.mouse.click(15,15)
        page.evaluate('view.set({spin:true})')
        start=page.evaluate('view.getCamera().azimuth')
        page.wait_for_function('a=>Math.abs(view.getCamera().azimuth-a)>.03',arg=start,timeout=4000)
        page.evaluate('view.set({spin:false})')
        page.emulate_media(reduced_motion='reduce')
        page.evaluate('flush()')
        page.set_viewport_size({'width':1000,'height':740})
        page.evaluate('flush()')
        def snap(name,js):
            page.evaluate('async()=>{'+js+'; await flush()}')
            page.screenshot(path=str(shots/(name+'.jpg')),type='jpeg',quality=90)
            return page.evaluate('view.getCamera()')
        home=snap('geral',"view.reset()")
        assert snap('noite','view.set({night:true})')==home
        assert snap('livres','view.set({night:false,available:true})')==home
        snap('frente','view.set({available:false});view.setCamera({azimuth:180})')
        snap('esquerda','view.setCamera({azimuth:270})')
        snap('direita','view.setCamera({azimuth:90})')
        snap('fundos','view.setCamera({azimuth:0})')
        snap('piscina',"view.focus('pool')")
        snap('alta',"view.setCamera({azimuth:90,elevation:82,distance:72,x:0,y:43,z:0})")
        snap('entorno',"view.reset();view.set({surroundings:true})")
        # Verificação de desmontagem e recriação com render efetivo.
        for i in range(10):
            count=page.evaluate("""async()=>{
              view.destroy()
              if(document.querySelector('canvas'))throw Error('Canvas residual')
              start()
              await flush()
              return document.querySelectorAll('canvas').length
            }""")
            assert count==1
        page.evaluate('view.destroy()')
        assert not errors, errors

report=dict(navegador='Chrome '+version,plataforma=platform.platform(),tipo='Headless com toque emulado e movimento reduzido',
    acoes=['83 posições tocadas; vendidas bloqueadas, demais unidades selecionáveis','piscina','403 e 404 em faces opostas','venda e filtro sem propagação','garagem, técnica e núcleo sem vínculo',
           'giro reativado após pausa por toque','arraste sem toque residual','pinça sem toque residual e com zoom','câmera preservada em Noite e Livres','ângulo, zoom e foco mantidos entre o 8º e o 14º andar','10 desmontagens e recriações, um canvas por entrada'],
    requisicoes=traffic,erros=errors,bytes=sum((source/f).stat().st_size for f in modules),
    gzip=sum(len(gzip.compress((source/f).read_bytes())) for f in modules),resultados=results)
(dest/'ensaio.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
with (dest/'vinculos.csv').open('w',encoding='utf-8-sig') as f:
    wr=csv.writer(f,delimiter=';')
    wr.writerow(['Unidade','ID fictício','Retorno do toque','Andar','Lado no desenho','Eixo do foco x','Eixo do foco y','Eixo do foco z','Cota do piso (m)','Situação fictícia'])
    for n,r in results.items():
        c=cells[n]
        wr.writerow([n,r['id'],r['picked'],r['floor'],'Frente' if n=='LOJA' else 'Esquerda' if c['s']==-1 else 'Direita',*[round(i,3) for i in c['anchor']],round(c.get('y',0),2),r['status']])
print('83 posições, filtros, gestos, oclusões, piscina, luz, 10 entradas e saídas. Sem erros.',flush=True)
