"""Publica localmente AS FOLHAS de prova do ensaio diamond3d-maquete.py, sem acessar a rede.
Uso: python3 tests/diamond3d-folhas.py [diretório da prova]
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from base64 import b64encode
import json,sys
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[2]/'evidencias'/'maquete'
data=json.loads((root/'ensaio.json').read_text())
results=data['resultados']
assert len(results)==83 and all(u['id']==u['picked'] for u in results.values()) and not data['erros']
def photo(n):
    img=b64encode((root/'fotos'/(str(n)+'.jpg')).read_bytes()).decode()
    return f'<img alt="Maquete do Diamond · {n}" src="data:image/jpeg;base64,{img}">'
def num(n):
    return f'{n:.2f}'.replace('.',',')
def title(floor):
    return f'{floor}º andar' if floor else 'Térreo'
def block(n):
    u=results[str(n)]
    info='Acesso pela frente' if not u['floor'] else ('Esquerda' if int(n)%2 else 'Direita')+' · '+('frente' if int(n)%100<3 else 'fundos' if int(n)%100>6 else 'lateral')
    return f'''<article id="u-{n}">
       {photo(n)}
       <div><b>{n}</b><p>{info}<br>{num(u['area'])} m²<br>{u['status']}</p><strong>Toque confirmado<br>{u['picked']}</strong></div></article>'''
def plan(f):
    def row(a):
        return '<div>'+''.join(f'<a href="#u-{f*100+i}">{f*100+i}</a>' for i in (a,a+1))+'</div>'
    return '<aside><small>FUNDOS</small><figure>'+(
        '<span>Garagem<br>e acesso</span><div><i>Hall</i><a href="#u-LOJA">Loja</a></div>' if not f else
        '<span>Academia</span><span>Trabalho e gourmet</span><div class="water"><i>Lazer</i><i>Piscina</i></div><em>Circulação</em>'+row(1) if f==14 else
        row(7)+row(5)+row(3)+'<em>Circulação</em>'+row(1)
    )+'</figure><small>FRENTE</small></aside>'
html='''<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Diamond | Conferência das 83 posições</title>
<style>
*{box-sizing:border-box}html{scroll-padding-top:66px}
body{margin:0;color:#1a232b;font:15px/1.38 Arial,sans-serif;background:#e6e8e8}
nav{display:flex;gap:8px;align-items:center;background:#1b2227;padding:8px 4%;position:sticky;top:0;z-index:3;overflow:auto;color:#efff52}
nav a{display:block;padding:10px;color:white;background:#323a41;border-radius:8px;min-width:44px;text-align:center;text-decoration:none}
nav a:hover,nav a:focus{background:#efff52;color:#1a232b}
section{background:#fff;margin:24px auto;max-width:1210px;padding:30px}
header,footer{display:flex;gap:18px;align-items:center;justify-content:space-between}
header{padding-bottom:15px;border-bottom:2px solid #222}
small{font-weight:bold;letter-spacing:.12em}
h1,h2,p,figure{margin:0}
h1{font-size:32px;letter-spacing:-1px}
h2{font-size:21px}
mark{display:inline-block;background:#efff52;color:#212a2e;padding:6px 12px;font-size:13px;font-weight:bold}
main{display:grid;grid-template-columns:170px 1fr;gap:24px;margin:18px 0}
aside{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}
figure{width:100%;flex:1;border:1px solid #929899;border-bottom:5px solid #647378;padding:3px;display:flex;flex-direction:column;gap:5px;min-height:470px}
figure div{display:flex;gap:8px;flex:1}
figure span,.water{flex:1.2}
figure .water{flex:2.25}
figure .water i+i{background:#bde5e8}
figure a,figure i,figure span,figure em{display:flex;align-items:center;justify-content:center;text-decoration:none;color:#19262a;font-style:normal;font-weight:bold}
figure a,figure i{flex:1;background:#e4eceb}
figure i,figure span,figure em{background:#ecebe6;color:#596064;font-size:13px}
figure em{height:11%}
figure a:hover,figure a:focus{background:#efff52}
article:target{outline:3px solid #bdc91f}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
article{display:grid;grid-template-columns:61% 1fr;align-items:center;background:#f0f3f4;gap:10px;min-width:0}
article img{width:100%;height:auto;display:block}
article b{font-size:24px;letter-spacing:-.03em}
article p{font-size:14px;margin:4px 0 5px}
strong{color:#146443;font-size:13px}
footer{font-size:13px;border-top:1px solid #c9d0d2;color:#485059;padding-top:12px}
footer b{white-space:nowrap}
.summary{display:grid;gap:14px}
.summary img{max-width:100%;display:block}
.summary>div{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.summary>div>div{display:flex;flex-direction:column;gap:10px}
.summary article{align-self:start}
.summary p{font-size:15px}
.summary .intro{font-size:17px;line-height:1.45}
.caption{font-size:13px;color:#4e565d}
@media screen and (max-width:1020px){.grid{grid-template-columns:1fr}article{min-height:160px}.summary>div{grid-template-columns:1fr}}
@media screen and (max-width:660px){section{padding:16px;margin:12px auto}header,footer{display:block}main{grid-template-columns:1fr}figure{max-width:180px;min-height:330px}article{grid-template-columns:54% 1fr}article p{font-size:13px}.summary article p{font-size:13px}}
@page{size:330mm 241mm;margin:0}
@media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact;background:white}nav{display:none}section{max-width:none;margin:0;break-after:page}section:last-child{break-after:auto}}
</style><nav><b>DIAMOND</b>'''
floors=[0,*range(4,15)]
for f in floors:
    html+=f'<a href="#p{f}">'+(f'{f}º' if f else 'Térreo')+'</a>'
html+='</nav>'
for i,f in enumerate(floors):
    name='Térreo e loja' if f==0 else '14º andar e lazer' if f==14 else title(f)
    h=num(0 if not f else 10.62+(f-4)*3.06)
    html+=f'''<section id="p{f}"><header><div><small>DIAMOND &nbsp; / &nbsp; CONFERÊNCIA DE POSIÇÕES</small><h1>{name}</h1></div>
    <div><mark>Simulação local · Dados fictícios</mark> &nbsp; Piso +{h} m</div></header><main>{plan(f)}'''
    if f==0:
        html+=f'''<div class="summary"><h2>83 posições testadas por toque</h2>
        <p class="intro">Cada captura mostra a posição escolhida na maquete. O toque no centro da tela após o enquadramento devolveu o identificador esperado para os 82 apartamentos e a loja. A piscina abriu um ponto de lazer separado.</p>
        <div><div>{photo('geral')}<p class="caption">Perspectiva ilustrada · Frente e lateral esquerda.</p></div>
        <div>{block('LOJA')}<h2>Como conferir</h2>
        <p>Leia o esquema à esquerda com a rua principal na parte inferior. As fichas seguem a mesma ordem, dos fundos para a frente. A esquerda e a direita se referem à prancha.</p>
        <p>Os vínculos e as áreas usam o cadastro estrutural local. Os IDs e as situações comerciais são simulados. A conferência com a arquitetura responsável e o estoque vigente continua pendente.</p>
        <p class="caption">Ensaio no {data["navegador"]} · Toque emulado, movimento reduzido e rede interceptada.</p></div></div>
        <p>As cotas seguem os cortes da prancha 03 com carimbo de revisão 07. O IFC registra níveis diferentes. As fachadas, os acabamentos e o entorno são aproximações.</p></div>'''
    elif f==14:
        html+=f'''<div class="summary"><h2>Duas unidades residenciais com plantas próprias</h2>
        <div class="grid">{block(1401)}{block(1402)}</div>
        <div><div>{photo('alta')}<p class="caption">Cobertura com recorte de visualização sobre o lazer.</p></div>
        <div>{photo('piscina')}<p class="caption">O toque na água devolveu o ponto de lazer “pool”.</p></div></div>
        <p>O recorte oculta a marquise da área comum na vista superior. A área da piscina precisa de validação entre o desenho do 14º e o mapa de áreas.</p></div>'''
    else:
        html+='<div class="grid">'+''.join(block(f*100+k) for k in [7,8,5,6,3,4,1,2])+'</div>'
    html+=f'''</main><footer><span>Pranchas 01 a 03 · Esquema sem escala · Perspectivas ilustradas. A confirmação do toque verifica o vínculo no simulador.</span><b>{i+1:02d} &nbsp; / &nbsp; 12</b></footer></section>'''
html+='</html>'
(root/'index.html').write_text(html)
with sync_playwright() as p:
    with p.chromium.launch(channel='chrome',headless=True) as b:
        page=b.new_page(viewport={'width':1250,'height':910})
        page.route('**/*',lambda r:r.abort())
        page.set_content(html)
        page.emulate_media(media='print')
        print('Alturas',page.locator('section').evaluate_all('els=>els.map(e=>e.offsetHeight)'))
        assert page.locator('article').count()==83
        assert page.evaluate("Array.from(document.images).every(img=>img.complete&&img.naturalWidth>0)")
        page.pdf(path=str(root/'Diamond-conferencia-83-posicoes.pdf'),prefer_css_page_size=True,print_background=True)
        page.emulate_media(media='screen')
        page.set_viewport_size({'width':375,'height':750})
        assert page.evaluate('document.documentElement.scrollWidth<=375')
