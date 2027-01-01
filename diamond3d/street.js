import * as T from './vendor/three.module.min.js'

// O eixo longitudinal de cada veículo é X. Os perfis compartilhados mantêm o
// custo de desenho independente da quantidade de carros estacionados.
function profile(points,depth,bevel){
  const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
  const g=new T.ExtrudeGeometry(shape,{steps:1,depth,bevelSize:bevel,bevelThickness:bevel,
    bevelEnabled:bevel>0,bevelSegments:3,curveSegments:1})
  return g.translate(0,0,-depth*.5)
}
// Uma touceira com folhas dobradas. As instâncias variam em altura e orientação.
function foliage(flowers){
  const vertices=[],colors=[]
  const triangle=(a,b,c,hex)=>{
    vertices.push(...a,...b,...c)
    const tone=new T.Color(hex)
    for(let i=0;i<3;i++)colors.push(tone.r,tone.g,tone.b)
  }
  for(let i=0;i<42;i++){
    const angle=i*2.39996
    const fill=(i+.5)/42
    const lateral=Math.cos(angle),forward=Math.sin(angle)
    const point=(r,y,s=0)=>[lateral*r+forward*s,y,forward*r-lateral*s]
    const h=.83-.43*fill+.12*Math.sin(i*11.19),r=.14+.47*fill
    const base=point(r*.16,.01)
    const fold=point(.81*r,h*.89)
    const tip=point(r,h*(1.16-.58*fill))
    const green=[0x677d2a,0x578140,0x466629,0x809235][i%4]
    for(const s of [-1,1]){
      const edge=point(.71*r,h*.72,s*.087)
      triangle(base,edge,fold,green)
      triangle(edge,tip,fold,s===1?0x9da83d:green)
    }
    if(flowers&&i%3===1){
      const x=r*lateral*.85,z=r*forward*.85,y=h*.95+.09
      const head=[x,y,z]
      const tint=[0xfe7348,0xb92216,0xe34019,0xd4261c][i%4]
      for(let k=0;k<5;k++){
        const petal=a=>[x+.079*Math.cos(a),y+.035+.05*Math.sin(4*a),z+.079*Math.sin(a)]
        triangle(head,petal(angle+1.257*k),petal(angle+1.257*(k+1)),k%2?tint:0xe43315)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  return g
}
export function streetParts(){
  const body=profile([[-2.13,.38],[-2.14,.78],[-1.94,.92],[-1.58,.98],[.72,.91],
    [1.79,.81],[2.09,.69],[2.14,.45],[2.06,.34],[1.75,.32],[-1.95,.32]],1.60,.092)
  const glazing=profile([[-1.97,.89],[-1.48,1.34],[-1.25,1.42],[-.45,1.45],
    [.26,1.4],[1.1,.87]],1.38,.063)
  const wheel=new T.CylinderGeometry(.5,.5,1,22).rotateX(Math.PI/2)
  const lampArm=new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(0,-.70,0),
    new T.Vector3(0,.36,0),new T.Vector3(0,.36,1.58)),10,.042,6,false)
  return {body,glazing,wheel,lampArm,borderPlant:foliage(true),lobbyPlant:foliage(false)}
}

export function streetDetails(box){
  // Balizadores, guia, sarjeta, bueiros e luz viária nas duas frentes do lote.
  const graphite=0x44484a
  for(const s of [-1,1]){
    box(0,-.091,s*40.89,167,.18,.23,0xdad7c9,'ground')
    box(0,-.099,s*42.22,167,.18,2.47,0xbcb7ad,'ground')
    box(0,-.167,s*40.55,167,.015,.28,0x8f8a83,'ground')
    for(let j=-7;j<=7;j++){
      const x=j*9+3.5
      if(Math.abs(x)>6){
        box(x,-.146,s*30.86,.82,.022,.32,graphite,'street')
        for(let k=0;k<8;k++)box(x+(k-3.5)*.09,-.133,s*30.86,.049,.014,.266,0x151916,'street')
      }
      if(Math.abs(x)>3 && Math.abs(Math.abs(x)-23)>4)
        box(x,-.153,s*32.89,3.8,.014,.068,0xb9b5a7,'ground')
    }
    for(const x of [-70,-42,-14,14,42,70]){
      box(x,.31,s*30,.245,.62,.245,graphite,'round')
      box(x,3.24,s*30,.114,6.48,.114,graphite,'round')
      box(x,7.15,s*30,1,1,1,graphite,'lampArm',null,s>0?0:Math.PI)
      box(x,7.51,s*31.7,.377,.123,.81,graphite,'street')
      box(x,7.438,s*31.7,.315,.048,.72,0xffefcf,'trim')
    }
    for(const k of [-1,1]){
      // Muros vizinhos com portões recuados e sebes. Garagem e passeio permanecem livres.
      for(let i=0;i<4;i++){
        const x=k*(14.35+i*14)
        box(x,1.01,s*26.69,13.76,2.02,.19,i%2?0xc6beae:0xd4d1c8,'boundary')
        box(x,2.06,s*26.69,13.8,.091,.27,0xbeb8af,'boundary')
        box(x+k*1.3,1.06,s*26.81,4.52,2.11,.12,0x56514a,'gate')
        box(x+k*1.3,2.18,s*26.88,4.93,.156,.54,0xc9c3b9,'boundary')
        box(x+k*1.3,2.08,s*27.06,1.42,.025,.067,0xffe8bb,'trim')
        box(x-k*4.02,.87,s*27.04,5.36,1.72,.62,0x526435,'hedge')
        box(x-k*4.02,.117,s*27.42,5.75,.23,.105,0x918373,'boundary')
      }
    }
  }
  function parked(x,z,heading,paint,scale=1,height=1){
    const turn=heading>0?0:Math.PI
    const part=(a,b,c,w,h,d,color,kind='street')=>{
      box(x+a*heading*scale,b*height-.174,z+c*scale,w*scale,h*height,d*scale,color,kind,null,turn)
    }
    part(0,0,0,1,1,1,paint,'body')
    part(0,0,0,1,1,1,0x263444,'glazing')
    part(-.54,1.492,0,1.53,.052,1.45,paint)
    part(-.54,1.513,0,1.21,.028,1.21,0x334352)
    part(.0,.268,0,3.78,.13,1.69,0x252626)
    part(2.208,.534,0,.052,.277,1.258,0x14191e)
    part(2.245,.455,0,.034,.108,.44,0xd9d4c7)
    part(-2.248,.57,0,.026,.114,.424,0xd9d4c7)
    for(const side of [-1,1]){
      part(-.397,1.211,side*.756,.098,.52,.024,0x1a1e22)
      part(-.4,.956,side*.859,2.63,.042,.036,0x9ea5a2)
      part(.69,.988,side*.917,.177,.103,.156,paint)
      part(-.32,.73,side*.895,.023,.425,.008,0x303635)
      for(const a of [-1.1,-.13])part(a,.82,side*.901,.194,.026,.029,0xbabeba)
      for(const axle of [-1.39,1.39]){
        part(axle,.342,side*.805,.684,.684,.252,0x141617,'wheel')
        part(axle,.342,side*.937,.476,.476,.015,0x9b9f9f,'wheel')
        part(axle,.342,side*.947,.391,.391,.012,0x29323b,'wheel')
        part(axle,.342,side*.958,.166,.166,.013,0x9b9f9f,'wheel')
      }
      part(2.163,.703,side*.598,.089,.108,.39,0xd3e7fa,'runningLight')
      part(-2.207,.77,side*.588,.073,.103,.466,0xd3231d,'runningLight')
    }
  }
  parked(-9.37,31.87,1,0xbfc5c6,1.04,1.06)
  parked(11.37,31.87,1,0x414e61)
  parked(20.17,39.56,-1,0x883730,.96,.95)
  parked(-28.18,39.56,-1,0xe5e2de)
  parked(-13.89,-31.87,-1,0xf2edda,.98)
  parked(13.8,-31.87,-1,0x525558,1.05,1.1)
  parked(28.3,-39.56,1,0x852e25)
  parked(-32.5,-39.56,1,0x3c4c55)
}

// Só os três pendentes no interior da loja recebem halos.
export function luminaires(){
  const points=[-1.75,1.65,3.64].map(x=>[x,2.49,23.73,1.76,0xffcc76])
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    vertexShader:`varying vec2 delta;varying vec3 tint;
      void main(){
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        center.xy+=position.xy*instanceMatrix[0][0];
        center.z+=instanceMatrix[0][0]*.105;
        gl_Position=projectionMatrix*center;
        delta=uv*2.-1.;tint=instanceColor;
      }`,
    fragmentShader:`varying vec2 delta;varying vec3 tint;
      void main(){
        float d=length(delta);
        float energy=1.65*exp(-d*24.)+.39*exp(-d*4.7)+.45*exp(-length(delta*vec2(1.,8.))*5.);
        gl_FragColor=vec4(tint,energy*(1.-smoothstep(.71,1.,d)));
      }`
  })
  const lights=new T.InstancedMesh(new T.PlaneGeometry(),mat,points.length)
  points.forEach(([x,y,z,size,color],i)=>{
    lights.setMatrixAt(i,new T.Matrix4().makeScale(size,size,size).setPosition(x,y,z))
    lights.setColorAt(i,new T.Color(color))
  })
  lights.frustumCulled=false
  lights.renderOrder=30
  return lights
}
