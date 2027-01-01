// Unidades em metros. Plano de referência: prancha 02, rev. 07, de trás para a rua.
// Eixo longitudinal z = 0 no centro da torre, -z no topo da folha. Sem georreferenciamento.
export const W = 9.95, D = 43.145, X = W/2, Z = D/2, H = 3.06, L4 = 10.62, R = 41.22
export const layout = [
  // [final, lado (-x = ímpar), início/fim medidos do fundo, eixo da plataforma, janelas menores]
  [7,-1,0,9.075,5.15,[[2,1.2],[7.72,1.2]]],
  [8, 1,0,9.075,5.15,[[2,1.2],[7.72,1.2]]],
  [5,-1,9.075,19.575,15.65,[[11.55,1.4],[13.25,.5]]],
  [6, 1,9.075,19.575,15.65,[[11.55,1.4],[13.25,.5]]],
  [3,-1,19.575,30.075,23.45,[[25.85,.5],[27.65,1.4]]],
  [4, 1,19.575,30.075,23.45,[[25.85,.5],[27.65,1.4]]],
  [1,-1,34.765,D,38.65,[[36.2,1.4],[41.45,1.4]]],
  [2, 1,37.575,D,null,[]],
]
export const exceptions = [
  [1,-1,34.765,D,null,[[36.24,1.4],[41,1.85]]],
  [2, 1,37.575,D,null,[[38.8,1.4],[41.45,1.65]]]
]
export function manifest(){
  const cells = new Map()
  for(let floor=4;floor<=14;floor++){
    const y = L4+(floor-4)*H
    for(const [end,s,a,b,d,windows] of (floor===14?exceptions:layout)){
      const number = String(100*floor+end)
      const front=end<3, back=end>6, side=s*X
      const mid=(a+b)/2-Z
      const anchor = front ? [s*3.55,y+1.4,Z+.5] : [side,y+1.36,d-Z]
      const azimuth=front ? 180-s*24 : s<0 ? 264 : 96
      const volumes = [[s*X/2,y+1.51,mid,X,3.02,b-a]]
      if(front) volumes.push([s*3.6,y+1.34,Z+.6,2.5,2.91,1.2])
      if(d) volumes.push([s*(X+.35),y+1.38,d-Z,.71,2.96,2.77])
      cells.set(number,{number,floor,end,s,y,a,b,d,windows,front,back,mid,anchor,azimuth,volumes})
    }
  }
  cells.set('LOJA',{number:'LOJA',floor:0,anchor:[1.05,1.63,27.64],azimuth:194,volumes:[[.93,1.81,25,8.1,3.64,5.28]]})
  return cells
}

const ivory=0xfcfaf7, white=0xfffbf1, cement=0xdbdad7, stone=0x66666a,
      shade=0x554f4a, metal=0x282c2f, oak=0xbe895a, smoke=0x58737e
// box(x,y,z,width,height,depth,color, material?, commercialNumber?, rotationY?)
export function architecture(box,cells){
  function windowAt(side,x,y,z,w,h,n){
    const sx=side?Math.sign(x):0, sz=side?0:Math.sign(z)
    function part(offset,depth,center,width,height,color,m='trim',dy=0){
      box(x+sx*offset+(side?0:center),y+dy,z+sz*offset+(side?center:0),side?depth:width,height,side?width:depth,color,m,n)
    }
    part(.032,.087,0,w+.15,h+.15,shade)
    part(.079,.053,0,w+.09,h+.09,metal)
    part(.116,.035,0,w,h,smoke,'window')
    if(w>.9)part(.142,.039,0,.046,h,metal)
    for(const v of [-1,1])part(.125,.092,v*(w/2+.022),.052,h+.052,metal)
    part(.113,.126,0,w+.12,.042,metal,'trim',h/2+.023)
    part(.072,.21,0,w+.18,.052,cement,'trim',-h/2-.085)
  }
  // Volume típico. A escada e os dois elevadores permanecem fora do estoque.
  box(0,(L4+R)/2,0,W,R-L4,D,ivory,'facade')
  box(0,(L4+R)/2,Z+.018,W-.17,R-L4,.057,stone,'stone')
  box(0,L4-.14,0,W+.18,.29,D+.21,cement,'soffit')
  for(const s of [-1,1]){
    box(s*1.05,(L4+R)/2,Z+.058,.52,R-L4,.04,ivory)
    box(s*(X-.1),(L4+R)/2,Z+.58,.18,R-L4,1.31,ivory)
    box(s*(X+.017),(L4+R)/2,10.6,.055,R-L4,4.68,cement)
  }
  for (const c of cells.values()){
    if(c.number==='LOJA')continue
    const {s,y,d,front,back,number:n,windows,floor}=c
    const top=floor===14
    const side=(q,h,w,height)=>windowAt(true,s*X,y+h,q-Z,w,height,n)
    for(const [q,w] of windows)side(q,w<.8?1.94:1.55,w,w<.8?.5:1.2)
    if(d){
      box(s*(X+.034),y+H/2,d-Z,.076,H,2.57,0x939397,'stone',n)
      side(d,1.47,2,1.7)
      box(s*(X+.34),y+.085,d-Z,.82,.38,2.75,cement,'facade',n)
      box(s*(X+.347),y+.304,d-Z,.78,.066,2.62,metal,'trim',n)
      box(s*(X+.72),y+.53,d-Z,.043,.42,2.65,smoke,'rail',n)
      box(s*(X+.72),y+.76,d-Z,.07,.045,2.7,metal,'trim',n)
      for(const t of [-1,1]){
        box(s*(X+.383),y+.543,d-Z+t*1.307,.67,.414,.044,smoke,'rail',n)
        box(s*(X+.383),y+.76,d-Z+t*1.307,.752,.045,.063,metal,'trim',n)
        box(s*(X+.72),y+.53,d-Z+t*1.307,.048,.44,.054,metal,'trim',n)
        box(s*(X+.46),y-.113,d-Z+t*.75,.086,.024,.086,0xffecc6,'trim',n)
      }
    }
    if(front){
      const bx=s*3.61
      windowAt(false,bx,y+1.2,Z,top?1.83:1.3,2.22,n)
      if(!top)windowAt(false,s*1.05,y+1.9,Z,.46,.49,n)
      box(bx,y-.057,Z+.595,2.54,.34,1.24,ivory,'facade',n)
      box(bx,y-.245,Z+.595,2.19,.043,.92,oak,'trim',n)
      box(bx,y-.27,Z+.595,2.12,.024,.85,0xe6d5bf,'trim',n)
      for(const t of [-1,1]){
        box(bx+t*.73,y-.29,Z+.585,.076,.022,.076,0xffe3a3,'trim',n)
        box(bx+t*1.2,y+.61,Z+1.165,.062,1.044,.072,metal,'trim',n)
      }
      box(bx,y+.6,Z+1.165,2.45,1,.044,0x658a98,'rail',n)
      box(bx,y+1.134,Z+1.165,2.55,.076,.085,metal,'trim',n)
      box(s*2.38,y+.6,Z+.615,.042,1,1.125,0x658a98,'rail',n)
      box(s*2.38,y+1.134,Z+.6,.076,.076,1.18,metal,'trim',n)
      if(s<0 && !top)box(-X,y+.56,Z-.81,.11,1.22,3.75,ivory,'trim',n)
    }
    if(back){
      if(s<0)box(-1.25,y+1.67,-Z-.032,7.46,1.32,.068,stone,'stone')
      windowAt(false,s*.93,y+1.82,-Z,.5,.5,n)
    }
  }
  for(let floor=4;floor<=13;floor++){
    const y=L4+(floor-4)*H
    windowAt(true,X,y+1.5,11.72,1.4,1.2)
    box(X+.04,y+1.34,14.72,.1,1.45,5.86,stone,'stone')
  }
  // Duas residências, lazer com piscina em L, academia e caixa d'água.
  box(0,R-.055,0,W+.25,.27,D+.28,white)
  box(0,R+1.5,15.04,W,3,13.065,ivory,'facade')
  box(0,R+1.5,-14.325,W,3,14.495,ivory,'facade')
  for(const s of [-1,1])box(s*W/4,R+1.68,Z+.027,W/2-.09,2.54,.081,smoke,'window',s<0?'1401':'1402')
  box(0,R+1.81,-Z-.027,W-.12,1.93,.081,smoke,'window')
  for(let x=-4.8;x<=4.82;x+=1.2)for(const s of [-1,1])box(x,R+1.76,s*(Z+.086),.053,2.38,.052,metal)
  for (const s of [-1,1]){
    box(s*X,R+.55,0,.18,1.2,D,ivory)
    for(const z of [-19.8,-17.15,-13.6,-9.85])windowAt(true,s*X,R+1.96,z,2.05,1.34)
    for(const z of [-6.9,-1.86,3.24,8.28])box(s*(X-.102),R+1.52,z,.19,3,.28,ivory)
    box(s*(X-.08),R+1.24,.62,.065,.08,15.51,metal)
    box(s*(X-.08),R+1.9,.62,.071,.08,15.51,metal)
    for(let j=0;j<28;j++)box(s*(X-.08),R+1.53,-6.96+.564*j,.04,.72,.04,metal)
    if(s<0)for(const z of [-14.33,15.04]){
      box(0,44.19,z,W+.3,.32,z<0?14.71:13.51,white)
    }
  }
  for(let i=0;i<=9;i++)box(-4.88+i*1.083,44.15,Z+1.04,.139,.34,2.17,ivory)
  box(0,44.15,Z+2.13,W,.34,.155,ivory)
  box(-2.06,44.19,.62,5.98,.32,15.65,white,'canopy')
  for(let i=0;i<7;i++)box(.98,44.19-i*.105,2.53+i*.58,.2,.16,5.6-i*.58,ivory,'canopy')
  box(0,46.17,11.27,W,3.9,5.12,ivory,'facade')
  box(3.54,46.17,14.63,2.86,3.9,1.71,ivory,'facade')
  box(0,48.09,11.27,W+.12,.08,5.24,cement)
  box(0,R+.155,.64,9.85,.16,15.55,0xd5b392,'deck')
  box(2.91,R+.69,.85,3.89,.93,13.32,cement)
  box(2.95,R+1.17,-3.41,3.68,.08,4.48,0x29b9c7,'water','pool')
  box(4.02,R+1.17,2.94,1.54,.08,8.25,0x29b9c7,'water','pool')
  box(2.006,R+1.17,2.94,2.14,.08,8.25,oak,'deck')
  for(let i=0;i<4;i++){
    box(2.1,R+1.27,-.35+i*1.65,1.67,.14,.72,white,'trim')
    box(1.36,R+1.39,-.35+i*1.65,.26,.19,.72,ivory,'trim')
    const x=i%2?-1.8:-3.27, z=-5+i*2.86
    box(x,R+.586,z,.16,.75,.16,metal)
    box(x,R+1,z,1.3,.098,1.3,white,'round')
    box(x,R+1.1,z,.18,.16,.18,cement,'round')
    box(x,R+1.25,z,.32,.22,.32,0x82954a,'leaf')
    for(const e of [-1,1])for(const s of [-1,1]){
      box(x+e*.81,R+.45,z+s*.45,.09,.48,.08,shade)
      box(x+e*.81,R+.69,z+s*.45,.43,.12,.44,oak)
      box(x+e*1.01,R+.88,z+s*.45,.06,.39,.44,oak)
    }
  }
  // Embasamento e loja. A fachada principal está em +z.
  box(0,3.64,-3.32,14.63,7.28,49.79,cement,'facade')
  box(0,7.275,-.34,14.92,.21,55.79,shade)
  for(const s of [-1,1]){
    box(s*7.37,4.34,-.28,.2,8.68,55.96,0xdad8d0,'facade')
    box(s*7.48,4.34,17.48,.045,8.68,20.6,0xa8a6a3,'stone')
    box(s*7.36,8.68,-.28,.235,.055,56.02,white)
    for(let z=-20;z<=22;z+=7.21){
      box(s*2.48,8.94,z,.4,3.23,.74,ivory,'soffit')
      box(s*4.18,10.29,z,.13,.039,1.16,0xffe2ac,'trim')
    }
    for(let z=-24;z<=23;z+=2.52)box(s*5.2,7.396,z,3.87,.015,.079,0xf5d988)
    box(s*3.93,1.43,-28.26,5.81,2.83,.11,metal)
    for(let i=0;i<15;i++)box(s*3.93,.19+i*.18,-28.34,5.85,.09,.081,shade)
  }
  box(0,5.75,-28.234,14.68,5.85,.12,ivory)
  box(0,5.17,-28.33,14.68,.56,.12,shade)
  box(0,4.87,-28.39,14.58,.046,.035,0xffdaa2,'trim')
  box(2.07,6.19,24.51,10.68,4.87,6.23,0xcdbaa7,'brick')
  box(6.22,1.88,24.51,2.21,3.82,6.23,0xcdbaa7,'brick')
  // A parede de pedra do hall recebe a marca em relevo, pelo lado interno.
  box(-7.235,3.28,24.64,.08,6.56,6.16,0xc7b7a1,'entryStone')
  // O vão original tem 8,23 m. A pele de vidro fica à frente de um recuo real de seis metros.
  box(.9,1.50,27.602,8.23,2.96,.018,0xffffff,'shopglass','LOJA')
  box(.9,.052,24.58,8.24,.10,6.30,0xd3c5b3,'shopfinish','LOJA')
  box(.9,3.56,24.59,8.23,.16,6.26,0xa77551,'shopfinish','LOJA')
  box(.9,1.79,21.65,8.23,3.54,.14,0xb99874,'shopfinish','LOJA')
  for(const x of [-3.253,5.073])box(x,1.79,24.59,.09,3.54,6.26,0xcab396,'shopfinish','LOJA')
  for(const x of [-1.86,1.12,4.10])box(x,3.47,24.63,.035,.023,4.87,0xffe2ab,'accent','LOJA')
  box(.92,.077,27.77,8.34,.07,.28,0xb6aaa0,'shopfinish','LOJA')
  box(.94,3.36,27.81,1.72,.47,.018,white,'store','LOJA')
  box(.92,3.36,27.59,8.31,.76,.39,metal,'trim','LOJA')
  box(.92,3.76,27.72,8.35,.052,.2,0xffd48a,'accent','LOJA')
  box(.92,.128,27.69,8.35,.105,.2,0x353639,'trim','LOJA')
  for(let i=0;i<5;i++)for(const x of [-6.91,-3.77])
    box(x,6.61,22.5+i*1.09,.088,.064,.088,0xffe9b6,'trim')
  for(const x of [-3.19,-1.7,-.55,.52,1.59,3.30,5.01]){
    box(x,1.49,27.635,.047,2.97,.068,metal,'trim','LOJA')
  }
  box(.52,2.48,27.645,2.16,.042,.068,metal,'trim','LOJA')
  for(const x of [.43,.61])box(x,1.07,27.68,.022,.57,.043,0xa79782,'trim','LOJA')
  box(.97,5.57,27.67,8.55,1.7,.14,metal)
  for(let i=-4;i<=4;i++)box(.97,5.57+i*.166,27.78,8.49,.068,.21,0x6e4530)
  for(let i=0;i<=6;i++)box(-3.29+i*1.42,5.57,27.9,.06,1.72,.07,metal)
  box(-5.29,7.065,24.6,4.02,.73,6.23,stone,'stone')
  box(-5.29,6.668,24.6,4.02,.086,6.23,oak,'deck')
  box(-5.29,.028,24.67,3.98,.052,6.21,0xbfb29f,'shopfinish')
  for(let k=0;k<21;k++)box(-7.14+.186*k,6.612,24.61,.15,.058,6.18,0x835234,'soffit')
  for(const x of [-6.93,-3.73])box(x,.068,24.73,.026,.019,5.96,0xffdb98,'trim')
  box(-5.29,8.51,27.58,4.02,.064,.064,metal)
  for(let j=0;j<25;j++)box(-7.25+j*.163,7.963,27.58,.036,1.1,.044,metal)
  box(-5.29,3.3,21.68,4.11,6.6,.19,smoke,'window')
  for(const y of [2.45,4.23])box(-5.29,y,21.8,4.11,.08,.09,metal)
  for(const x of [-6.61,-5.29,-3.97])box(x,3.26,21.8,.08,6.54,.09,metal)
  box(0,-.09,-.3,15,.18,56.1,ivory)
}

// Ambientação ilustrativa em três planos de exposição, criada ao aproximar do térreo.
export function shopFittings(piece){
  const walnut=0x896044, brass=0xb59c77, dark=0x453e37, ivory=0xece0c8
  const tints=[0xc29c69,0xe7d5b3,0x80917b,0xb68561,0xa8a49a]
  function shelf(x,width){
    piece(x,1.49,21.82,width,2.68,.13,0x83664d)
    for(const side of [-1,1])piece(x+side*(width/2-.03),1.50,22.02,.045,2.70,.43,brass)
    piece(x,.39,22.04,width,.53,.49,walnut)
    for(let row=0;row<4;row++){
      const y=.69+.55*row
      piece(x,y,22.06,width,.047,.51,walnut)
      piece(x,y-.027,22.23,width-.12,.012,.022,0xffd395)
      for(let j=0;j<5;j++){
        const px=x+(j-2)*(width-.37)/5
        const h=.14+.045*((j+row*2)%4)
        piece(px,y+.028+h/2,22.06,.16,h,.155,tints[(row*3+j)%5],j%2?'box':'round')
        if(!(j%2))piece(px,y+.035+h,22.06,.084,.057,.084,brass,'round')
      }
    }
  }
  shelf(-1.85,1.98);shelf(1.03,2.60);shelf(3.96,1.57)
  // Contraste sob os pés e apoios recuados deixam o piso visível entre as peças.
  for(const [x,z,w,h] of [[-1.72,25.30,1.77,.87],[2.67,24.50,2.48,.97]]){
    piece(x,.112,z,w-.30,.02,.66,0x9a8977)
    for(const s of [-1,1])piece(x+s*(w/2-.22),h/2+.07,z,.11,h-.10,.56,dark)
    piece(x,h,z,w,.09,.84,walnut)
    piece(x,h+.055,z,w-.035,.025,.81,ivory)
    for(let j=0;j<3;j++){
      const k=.68+j*.23,px=x+(j-1)*.30
      piece(px,h+.068+.135*k,z-.09,.21*k,.27*k,.21*k,tints[j+1],'round')
      piece(px,h+.068+.29*k,z-.09,.11*k,.06*k,.11*k,tints[j+1],'round')
    }
  }
  for(const x of [-1.75,1.65,3.64]){
    piece(x,3.05,23.73,.018,.85,.018,dark)
    piece(x,2.67,23.73,.22,.15,.22,brass,'round')
    piece(x,2.59,23.73,.38,.065,.38,dark,'round')
    piece(x,2.53,23.73,.31,.072,.31,0xffe3ac,'round')
  }
}
