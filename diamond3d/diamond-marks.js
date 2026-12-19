import * as T from './vendor/three.module.min.js'

// Contornos lineares do PDF comercial 03_Projeto Diamond, páginas 38 e 1.
// Coordenadas dos SVGs de referência, centralizadas e divididas pela largura original.
const symbol=[
  [[-0.5,-0.247057],[-0.247053,-0.500004],[-0.001138,-0.500004],[-0.5,-0.001142]],
  [[-0.5,0.247057],[-0.5,0.001142],[-0.001138,0.500004],[-0.247053,0.500004]],
  [[0.001148,0.499996],[0.499994,0.00115],[0.499994,0.247049],[0.247047,0.499996]],
  [[0.247053,-0.499999],[0.5,-0.247053],[0.5,-0.001153],[0.001154,-0.499999]],
]
const wordmark=[
  [[0.056952,-0.032876],[0.090615,-0.066539],[0.123342,-0.066539],[0.056952,-0.000149]],
  [[0.056952,0.032883],[0.056952,0.000157],[0.123342,0.066547],[0.090615,0.066547]],
  [[0.123647,0.066546],[0.190037,0.000156],[0.190037,0.032883],[0.156374,0.066546]],
  [[0.156373,-0.066539],[0.190037,-0.032876],[0.190037,-0.000149],[0.123646,-0.066539]],
  [[-0.499084,0.066538],[-0.5,0.066538],[-0.5,-0.066546],[-0.412822,-0.066546],[-0.379158,-0.032883],[-0.379158,-0.000159],[-0.422423,-0.04342],[-0.47501,-0.04342],[-0.47501,0.043395],[-0.422406,0.043395],[-0.379158,0.000148],[-0.379158,0.032875],[-0.412822,0.066538]],
  [[0.456753,0.043395],[0.5,0.000148],[0.5,0.032875],[0.466337,0.066538],[0.378259,0.066538],[0.378259,-0.066546],[0.466337,-0.066546],[0.5,-0.032883],[0.5,-0.000156],[0.456736,-0.04342],[0.403246,-0.04342],[0.403246,0.043395]],
  [[-0.34675,-0.066546],[-0.321763,-0.066546],[-0.321763,0.066538],[-0.34675,0.066538]],
  [[-0.002927,-0.066202],[0.021799,-0.066202],[0.021799,0.018851],[-0.002927,0.043574]],
  [[-0.135452,0.066538],[-0.135452,-0.066546],[-0.110462,-0.066546],[-0.110462,0.043404],[-0.069451,0.043404],[-0.069451,-0.066546],[-0.044461,-0.066546],[-0.044461,0.043404],[-0.002754,0.043404],[-0.025897,0.066544]],
  [[0.225925,-0.066546],[0.250915,-0.066546],[0.250915,0.066538],[0.225925,0.066538]],
  [[0.317806,0.032209],[0.28347,0.066547],[0.25074,0.066547],[0.317806,-0.000518],[0.317806,-0.06654],[0.342532,-0.06654],[0.342532,0.066547],[0.317806,0.066547]],
  [[-0.197046,-0.066546],[-0.172059,-0.066546],[-0.172059,0.066538],[-0.197046,0.066538]],
  [[-0.288688,0.007458],[-0.288663,-0.066547],[-0.263939,-0.066547],[-0.263939,-0.00052],[-0.196874,0.066546],[-0.229601,0.066546]],
]

// Contornos do wordmark, página 1 de Logo Principal Domo.pdf.
function domoShapes(){
  const d=new T.Shape()
  d.moveTo(-.39283,.09509)
  d.lineTo(-.5,.09509)
  d.lineTo(-.5,-.09509)
  d.lineTo(-.39283,-.09509)
  d.bezierCurveTo(-.3404,-.09509,-.29775,-.05243,-.29775,0)
  d.bezierCurveTo(-.29775,.05243,-.3404,.09509,-.39283,.09509)
  const counter=new T.Path()
  counter.moveTo(-.40011,-.0579)
  counter.lineTo(-.45515,-.0579)
  counter.lineTo(-.45515,.0579)
  counter.lineTo(-.40011,.0579)
  counter.bezierCurveTo(-.36818,.0579,-.34221,.03193,-.34221,0)
  counter.bezierCurveTo(-.34221,-.03193,-.36818,-.0579,-.40011,-.0579)
  d.holes.push(counter)
  const m=new T.Shape()
  m.moveTo(.21432,-.09512)
  m.lineTo(.25925,-.09512)
  m.lineTo(.25925,.09512)
  m.lineTo(-.02272,.09512)
  m.lineTo(-.02272,-.09512)
  m.lineTo(.02206,-.09512)
  m.lineTo(.02206,.02727)
  m.bezierCurveTo(.02206,.04758,.03859,.06411,.05891,.06411)
  m.bezierCurveTo(.07922,.06411,.09575,.04758,.09575,.02727)
  m.lineTo(.09575,-.09512)
  m.lineTo(.14064,-.09512)
  m.lineTo(.14064,.02727)
  m.bezierCurveTo(.14064,.04758,.15717,.06411,.17748,.06411)
  m.bezierCurveTo(.19779,.06411,.21432,.04758,.21432,.02727)
  m.lineTo(.21432,-.09512)
  const rings=[-.16616,.39848].map(x=>{
    const ring=new T.Shape(),hole=new T.Path()
    ring.absarc(x,0,.10152,0,Math.PI*2,true)
    hole.absarc(x,0,.06074,0,Math.PI*2,false)
    ring.holes.push(hole)
    return ring
  })
  return [d,rings[0],m,rings[1]]
}

export function facadeMarks(){
  const group=new T.Group()
  const alloy=new T.MeshStandardMaterial({color:0x302c25,metalness:.33,roughness:.45})
  function plate(polygons){
    const shapes=polygons.map(points=>new T.Shape(points.map(([x,y])=>new T.Vector2(x,y))))
    return new T.ExtrudeGeometry(shapes,{steps:1,depth:.021,bevelEnabled:false,curveSegments:1})
  }
  const emblem=plate(symbol),name=plate(wordmark)
  const domo=new T.ExtrudeGeometry(domoShapes(),{steps:1,depth:.021,bevelEnabled:false,curveSegments:12})
  function mount(geometry,width,x,y,z,angle){
    const piece=new T.Mesh(geometry,alloy)
    piece.scale.set(width,width,1)
    piece.position.set(x,y,z)
    piece.rotation.y=angle
    piece.castShadow=true
    group.add(piece)
  }
  mount(emblem,.72,-7.188,3.62,24.91,Math.PI/2)
  mount(name,2.51,-7.188,2.87,24.91,Math.PI/2)
  mount(emblem,1.31,3.62,39.75,-21.614,Math.PI)
  mount(name,3.15,-4.9,7.48,-28.319,Math.PI)
  // A inserção aérea R03 identifica DOMO na fachada leste, a dos rasgos horizontais da escada.
  mount(name,4.12,-4.985,46.34,11.27,-Math.PI/2)
  mount(domo,3.77,4.985,46.34,11.27,Math.PI/2)
  return {
    group,
    cut(height){for(const m of group.children)m.visible=m.position.y<=height},
    dispose(){emblem.dispose();name.dispose();domo.dispose();alloy.dispose()}
  }
}
