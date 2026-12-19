import * as T from './vendor/three.module.min.js'

// A paisagem recortada em frente à câmera também deixa passar o ponteiro.
const horizonCut=45,horizonMinRadius=40
export function horizonVisible(eye,point){
  return eye.x*point.x+eye.z*point.z<=horizonCut*Math.max(Math.hypot(eye.x,eye.z),horizonMinRadius)
}

// Campos periódicos compartilhados. Os detalhes ficam em metros e os reflexos acompanham a câmera.
function fieldPixels(size,seed){
  let n=seed
  const random=()=>((n=(1664525*n+1013904223)>>>0)/4294967296)
  const pixels=new Float32Array(size*size)
  for(let grid=4;grid<=size;grid*=2){
    const knots=Float32Array.from({length:grid*grid},()=>random()-.5)
    const amp=(grid/4)**-.62
    for(let y=0;y<size;y++){
      const row=y*grid/size, y0=Math.floor(row),t=row-y0,b=t*t*(3-2*t)
      const first=y0*grid,second=(y0+1)%grid*grid
      for(let x=0;x<size;x++){
        const col=x*grid/size,l=Math.floor(col),r=(l+1)%grid,k=col-l,a=k*k*(3-2*k)
        pixels[y*size+x]+=amp*((1-b)*((1-a)*knots[first+l]+a*knots[first+r])+b*((1-a)*knots[second+l]+a*knots[second+r]))
      }
    }
  }
  return Uint8Array.from(pixels,x=>Math.max(0,Math.min(255,128+x*172)))
}
// Só a matriz de ruído é compartilhada entre visitas, independentemente do contexto WebGL.
let noisePixels
function texture(){
  const size=256
  noisePixels??=fieldPixels(size,1751)
  const tex=new T.DataTexture(noisePixels,size,size,T.RedFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipMapLinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}
export function finishes(world){
  const field=texture()
  const u={dField:{value:field},dDark:{value:0},dFilter:{value:0},dLight:{value:new T.Vector3()}}
  const back=new T.Mesh(new T.SphereGeometry(470,32,16),new T.ShaderMaterial({
    uniforms:u,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}`,
    fragmentShader:`varying vec3 ray;
    uniform sampler2D dField;uniform float dDark;uniform vec3 dLight;
    void main(){
      vec3 dir=normalize(ray);
      float h=max(dir.y,0.);
      vec2 p=dir.xz/(h+.07);
      float cloud=texture2D(dField,p*.083).r+.19*texture2D(dField,p*.384).r;
      float shine=pow(max(0.,dot(dir,dLight)),5.);
      vec3 pale=vec3(.93,.897,.835),blue=vec3(.118,.38,.698);
      vec3 day=mix(pale,blue,1.-exp(-8.1*h));
      day+=.23*shine*vec3(1.,.69,.34);
      day=mix(day,vec3(1.,.993,.974),smoothstep(.53,.975,cloud)*smoothstep(.0,.12,h)*.6);
      vec3 night=mix(vec3(.77,.496,.405),vec3(.019,.095,.234),1.-exp(-12.*h));
      night+=vec3(.065,.087,.145)*smoothstep(.42,.95,cloud)*smoothstep(.015,.095,h);
      float hills=.006+.031*texture2D(dField,dir.xz*.7).r+.007*texture2D(dField,dir.xz*3.2).r;
      float ridge=-.012+.035*texture2D(dField,dir.xz*1.32+.524).r;
      vec3 c=mix(day,night,dDark);
      vec3 haze=mix(vec3(.706,.768,.812),vec3(.137,.184,.267),dDark);
      c=mix(c,mix(vec3(.67,.748,.8),vec3(.237,.262,.382),dDark),.76*(1.-smoothstep(hills-.003,hills+.003,dir.y)));
      c=mix(c,mix(vec3(.57,.69,.753),vec3(.144,.183,.291),dDark),.68*(1.-smoothstep(ridge-.001,ridge+.001,dir.y)));
      c=mix(c,haze,1.-smoothstep(-.048,.016,dir.y));
      gl_FragColor=vec4(c,1.);
    }`
  }))
  back.frustumCulled=false;back.renderOrder=25;world.add(back)
  const glass=`
      vec3 n=normalize(dN),v=normalize(cameraPosition-dW);
      vec3 r=reflect(-v,n);
      float f=pow(1.-abs(dot(v,n)),3.);
      vec2 t=dUv;float sy=dSeed;
      float fold=sin(t.x*117.14+7.*sy)*.096+sin(t.x*66.)*.055;
      float curtains=1.-smoothstep(.015,.033,min(t.x,1.-t.x)-.31*sy);
      curtains*=smoothstep(.01,.055,t.y);
      float edge=smoothstep(.0,.08,min(min(t.x,1.-t.x),min(t.y,1.-t.y)));
      float glow=smoothstep(.60,.9,diffuseColor.r)*(1.-smoothstep(.19,.4,diffuseColor.b));
      float u=.15*(r.x+r.z)+dW.x*.013+dW.z*.014;
      float line=texture2D(dField,vec2(u,.17)).r*.16+texture2D(dField,vec2(3.*u,.57)).r*.055;
      float horizon=smoothstep(-.03,.016,r.y+.003*dW.y-line+.06);
      float clouds=texture2D(dField,vec2(u*1.7,.30+r.y*.65)).r;
      vec3 outside=mix(vec3(.017,.029,.032),vec3(.16,.314,.412),horizon)+clouds*.063;
      vec3 inside=mix(vec3(.016,.021,.026),vec3(.59,.52,.433)*(.8+fold),curtains)*(.26+sy*.74);
      vec3 glazing=mix(inside,outside,.19+f*.62+.094*sy)*(.68+.32*t.y);
      vec3 lit=mix(vec3(1.55,.89,.38),vec3(.42,.185,.053),t.y*.65+fold*.35);
      lit*=.66+.31*sy+fold+curtains*.11;
      vec3 dark=mix(vec3(.006,.018,.032)+outside*.064,lit,glow);
      vec3 coated=mix(glazing,dark,dDark);
      // A esquadria do hall usa profundidade aparente; a vitrine tem interior geométrico.
      bool lobby=dW.y<7. && dW.z>21. && dW.x< -3.3;
      if(lobby) {
        vec3 local=vec3(dW.x+5.29,dW.y,dW.z-21.78);
        vec3 depth=vec3(2.04,6.6,3.5);
        vec3 side=mix(vec3(1.),vec3(-1.),step(vec3(0.),v));
        vec3 march=side/max(abs(v),vec3(.0001));
        vec3 steps=(vec3(side.x*depth.x,v.y<0.?depth.y:0.,v.z<0.?0.:-depth.z)-local)*march;
        float reach=max(0.,min(steps.x,min(steps.y,steps.z)));
        vec3 hit=local-v*reach;
        float pane=hit.x+hit.z;
        float wood=texture2D(dField,vec2(pane*.83,hit.y*.037)).r;
        float joint=smoothstep(.444,.495,abs(fract(pane*.84)-.5));
        float floorPanel=1.-smoothstep(.014,.04,hit.y);
        vec3 panel=vec3(.474,.275,.137)*(.63+.48*wood-.36*joint);
        panel*=.69+.31*smoothstep(.0,.64,min(hit.y,depth.y-hit.y));
        panel=mix(panel,vec3(.52,.415,.31)*(.72+.18*wood),floorPanel);
        float line=exp(-abs(hit.y-depth.y+.23)*12.);
        vec3 frame=vec3(.91,.555,.203)*line;
        float mullion=(1.-smoothstep(.006,.023,abs(fract(pane*.315+.22)-.5)))*(1.-floorPanel);
        vec3 hall=(panel+frame)*(1.-.58*mullion);
        float skyBand=smoothstep(-.12,.085,r.y);
        vec3 reflected=mix(vec3(.045,.06,.071),vec3(.22,.295,.367),skyBand)*(.46+.62*clouds);
        vec3 entrance=mix(hall*.89,reflected,.35+.52*f);
        coated=mix(entrance,hall*1.73,dDark);
      }
      vec3 tint=diffuseColor.rgb;
      // As cores codificadas no atributo de instância só substituem o vidro em consulta.
      float queryFilter=lobby?0.:dFilter;
      float accented=smoothstep(.38,.56,max(tint.r,tint.g))*queryFilter;
      outgoingLight=mix(coated*(1.-.42*queryFilter),tint*(.86+.14*t.y),accented)*(.55+.45*edge);
  `
  function apply(mat,kind){
    const code={
      window:glass,
      shopglass:`vec3 v=normalize(cameraPosition-dW);
        vec3 reflected=reflect(-v,normalize(dN));
        float fresnel=pow(1.-abs(dot(v,normalize(dN))),3.);
        float skyline=texture2D(dField,vec2(reflected.x*.42+.13,.41)).r*.14-.07;
        float sky=smoothstep(skyline-.035,skyline+.038,reflected.y);
        vec3 day=mix(vec3(.085,.113,.117),vec3(.52,.65,.73),sky);
        vec3 dusk=mix(vec3(.035,.050,.065),vec3(.105,.17,.25),sky);
        outgoingLight=mix(day,dusk,dDark);
        diffuseColor.a=mix(.09+.37*fresnel,.055+.24*fresnel,dDark);`,
      shopfinish:`float grain=texture2D(dField,vec2(dW.x*.8+dW.z*.36,dW.y*.31)).r;
        float ceiling=step(3.41,dW.y);
        float grazing=.52+.48*max(0.,dot(normalize(dN),normalize(vec3(-.48,.68,.55))));
        float lamp=exp(-.38*abs(dW.z-22.))*(.42+.58*pow(max(0.,cos((dW.x-1.)*2.19)),2.));
        float back=1.-smoothstep(21.82,25.4,dW.z);
        vec3 lamps=vec3(1.,.77,.51)*(.17+.31*back+.46*lamp);
        float shelf=exp(-7.*mod(.69-dW.y+.55*6.,.55))*(1.-smoothstep(21.83,22.23,dW.z));
        vec3 local=(vec3(.56,.51,.45)+lamps)*(.46+.54*grazing);
        outgoingLight=diffuseColor.rgb*(local+vec3(.13,.115,.09)*ceiling)*(.92+.16*grain)+outgoingLight*mix(.30,.16,dDark);
        outgoingLight+=diffuseColor.rgb*(lamps*.33+vec3(.65,.33,.11)*shelf)*dDark;`,
      entryStone:`vec2 uv=dW.zy;
        float row=floor(uv.y/.37);
        vec2 tile=vec2(uv.x/.71+mod(row,2.)*.49,uv.y/.37);
        vec2 edge=min(fract(tile),1.-fract(tile));
        float mortar=1.-smoothstep(.009,.038,min(edge.x,edge.y));
        float grain=texture2D(dField,uv*1.32).r;
        float pebble=texture2D(dField,uv*4.66).r;
        float slab=texture2D(dField,floor(tile)*.127).r;
        float cone=exp(-.28*abs(dW.y-4.9))*(.76+.24*cos((dW.z-22.5)*3.02));
        outgoingLight=outgoingLight*(.60+.3*slab+.31*grain+.16*pebble-.13*mortar)
          + vec3(.76,.53,.30)*cone*(.17+.70*dDark);`,
      rail:`vec3 v=normalize(cameraPosition-dW),N=normalize(dN);
        float f=abs(dot(v,N));
        vec3 r=reflect(-v,N);
        float haze=texture2D(dField,vec2((r.x+r.z)*1.74,r.y*1.93)+dW.xz*.011).r;
        float sheen=smoothstep(-.21,.13,r.y)*(.33+.67*haze);
        vec3 sky=mix(vec3(.14,.29,.38),vec3(.008,.024,.049),dDark);
        outgoingLight=diffuseColor.rgb*(.4+.23*dUv.y)+sky*(.23+sheen*.89);
        diffuseColor.a=clamp(.42+.36*(1.-f)+sheen*.068,.42,.85);`,
      facade:`
        float band=1.-smoothstep(0.,1.28,abs(dW.y-41.04));
        float bounce=1.-smoothstep(0.,3.8,abs(dW.y-10.6));
        outgoingLight*=1.-.10*band-.155*bounce;
        outgoingLight*=.96+.08*texture2D(dField,dW.xz*.07+dW.y*.024).r;
        float crown=exp(-abs(44.27-dW.y)*1.85);
        outgoingLight+=dDark*vec3(.27,.146,.054)*crown;
        if(dW.y<8.7 && dW.z>21.65 && dW.x<0. && dN.x>.5){
          float wash=exp(-abs(dW.y-5.8)*.44)*(.68+.32*cos((dW.z-22.5)*5.76));
          outgoingLight+=vec3(.95,.58,.217)*wash*(.24+.76*dDark);
        }
      `,
      stone:`float grain=texture2D(dField,vMapUv*.49).r-.5;
         float fleck=texture2D(dField,vMapUv*4.36).r-.5;
         outgoingLight*=.946+.4*grain+.27*fleck;
         if(dW.z>21.5&&dW.y>10.){
           outgoingLight*=.7+.3*smoothstep(.0,.95,41.22-dW.y);
           float downlight=mod(41.21-dW.y,3.06);
           float spread=abs(abs(dW.x)-3.61);
           outgoingLight+=dDark*vec3(.29,.143,.053)*smoothstep(.24,.34,downlight)*exp(-1.62*downlight)*smoothstep(.0,.55,1.34-spread);
         }`,
      garden:`float lawn=texture2D(dField,dW.xz*.14).r;
        float blades=texture2D(dField,dW.xz*2.3).r;
        outgoingLight*=.52+.45*lawn+.24*blades;`,
      ground:`
        float gap=length(max(abs(dW.xz)-vec2(7.41,28.2),vec2(0.)));
        float wear=texture2D(dField,dW.xz*.096).r;
        float roadside=abs(abs(dW.z)-35.7);
        float path=abs(roadside-2.6);
        outgoingLight*=.84+.19*wear;
        outgoingLight*=.54+.46*smoothstep(-.1,2.34,gap);
        outgoingLight*=.84+.16*smoothstep(.0,1.8,path);
        if(abs(dW.z)<30.6){
          vec2 joint=abs(fract(dW.xz*1.5)-.5);
          float pavement=smoothstep(.435,.482,max(joint.x,joint.y));
          outgoingLight*=1.-pavement*.105;
        }
        float lamps=exp(-pow(abs(abs(dW.z)-30.),2.)*.118);
        float entry=exp(-abs(dW.x+5.25)*.9-abs(dW.z-27.)*.35);
        outgoingLight+=dDark*vec3(.27,.146,.07)*(lamps*.22+entry);`,
      brick:`float spill=exp(-max(0.,dW.y-3.78)*1.41)*smoothstep(3.68,3.78,dW.y);
        spill*=1.-smoothstep(4.15,5.19,abs(dW.x-.92));
        outgoingLight+=dDark*vec3(.71,.34,.109)*spill;
        outgoingLight*=.9+.14*texture2D(dField,dW.xy*.23).r;`,
      city:`
        float side=1.-step(.5,abs(dN.y));
        vec2 opening=fract(vec2(dW.x+dW.z,dW.y-.8)/vec2(2.66,3.26));
        vec2 pane=1.-smoothstep(vec2(.22,.18),vec2(.29,.24),abs(opening-.5));
        float windowMask=side*pane.x*pane.y*smoothstep(.75,1.35,dW.y);
        outgoingLight=mix(outgoingLight,outgoingLight*vec3(.65,.73,.77),windowMask);
        float occupied=step(.63,texture2D(dField,floor(vec2(dW.x+dW.z,dW.y)/vec2(2.66,3.26))*.113).r);
        outgoingLight+=dDark*windowMask*occupied*vec3(.25,.17,.085);`,
      horizon:`
        if(dot(cameraPosition.xz,dW.xz)>${horizonCut.toFixed(1)}*max(length(cameraPosition.xz),${horizonMinRadius.toFixed(1)}))discard;
        vec2 w=vec2(dW.x+dW.z+dSeed*1.85,dW.y-.62);
        vec2 grid=w/vec2(mix(1.96,2.73,dSeed),2.98);
        vec2 q=fract(grid);
        vec2 aa=max(fwidth(grid),vec2(.025));
        float win=(1.-smoothstep(.22-aa.x,.26+aa.x,abs(q.x-.5)))*(1.-smoothstep(.14-aa.y,.19+aa.y,abs(q.y-.5)));
        win*=1.-step(.5,abs(dN.y));
        float warm=smoothstep(.61,.685,texture2D(dField,floor(grid)*.0971).r);
        float aerial=smoothstep(63.,129.,length(dW.xz));
        outgoingLight*=.74+.20*dSeed-win*mix(.28,.12,aerial);
        outgoingLight+=dDark*win*warm*vec3(.53,.37,.22);`,
      leaf:`float speck=texture2D(dField,dW.xz*.53+dW.yy*.62).r;
        float tip=texture2D(dField,dW.xy*1.37+dW.zz*1.72).r;
        outgoingLight*=.35+speck*.56+.25*dN.y+.55*tip;
        outgoingLight+=vec3(.056,.047,.014)*smoothstep(.51,.91,speck)*max(.0,dN.y)*(1.-dDark);`,
      water:`outgoingLight+=vec3(.07,.13,.15)*texture2D(dField,dW.xz*1.32).r;`,
      accent:`outgoingLight=diffuseColor.rgb*(.84+1.3*dDark);`
    }[kind]
    if(!code)return
    const setup=mat.onBeforeCompile
    mat.customProgramCacheKey=()=>kind
    mat.onBeforeCompile=shader=>{
      setup.call(mat,shader)
      Object.assign(shader.uniforms,u)
      const vary='varying vec3 dW; varying vec3 dN; varying vec2 dUv; varying float dSeed;\n'
      shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        dW=(instanceMatrix*vec4(position,1.)).xyz;
        dN=normalize(mat3(instanceMatrix)*normal);
        dUv=uv;dSeed=fract(float(gl_InstanceID)*.61803399+.16);
      `)
      shader.fragmentShader=vary+'uniform sampler2D dField;uniform float dDark;uniform float dFilter;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',code+'\n#include <opaque_fragment>')
    }
  }
  return {apply,setFilter(active){u.dFilter.value=Number(active)},setLight(n,s){u.dDark.value=Number(n);u.dLight.value.copy(s)},
    dispose(){field.dispose();back.geometry.dispose();back.material.dispose()}}
}
