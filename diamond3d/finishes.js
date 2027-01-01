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
// Uma única textura em sRGB, orientada pelo mundo, para céu, quadras distantes e reflexos.
// O campo ilustrado ocupa 180°. A sobreposição de 6% fecha a volta sem espelhar a cidade.
const panorama=`
  uniform sampler2D dPanorama;
  uniform float dReady;
  vec3 landscapeColor(vec3 ray){
    float az=atan(ray.x,-ray.z)*.31830989;
    float x=fract(az+.40)*.94;
    float height=asin(clamp(ray.y,-1.,1.));
    float y=.383+height*mix(1.42,2.24,smoothstep(.0,.235,height));
    // A derivada do ângulo passa pela emenda de 360 graus sem borrar uma linha de pixels.
    vec2 dx=vec2(fract(dFdx(az)+.5)-.5,dFdx(y));
    vec2 dy=vec2(fract(dFdy(az)+.5)-.5,dFdy(y));
    vec3 rgb=textureGrad(dPanorama,vec2(x,y),dx,dy).rgb;
    if(x<.06){
      vec3 end=textureGrad(dPanorama,vec2(x+.94,y),dx,dy).rgb;
      rgb=mix(end,rgb,smoothstep(.0,.06,x));
    }
    float sky=smoothstep(.374,.463,y);
    vec3 air=vec3(.73,.808,.88);
    vec3 day=mix(rgb,air,(.23+.225*smoothstep(.07,.4,y))*(1.-sky));
    day*=mix(vec3(1.),vec3(.87,.96,1.065),sky*smoothstep(.42,.78,y));
    if(dDark==0.)return day;
    vec3 dusk=mix(vec3(.91,.49,.33),vec3(.095,.182,.375),1.-exp(-8.3*max(0.,y-.38)));
    dusk+=(rgb-vec3(.79,.82,.87))*vec3(.23,.27,.36);
    vec3 town=vec3(.026,.052,.104)+rgb*vec3(.206,.261,.36);
    town+=vec3(.12,.10,.12)*smoothstep(.05,.42,y);
    return mix(town,max(dusk,vec3(.017)),sky);
  }
  vec3 glassReflection(vec3 ray){
    vec3 c=landscapeColor(ray);
    return c*c*vec3(.62,.83,.98);
  }
`

export function finishes(world){
  const field=texture()
  const u={dField:{value:field},dDark:{value:0},dFilter:{value:0},dLight:{value:new T.Vector3()},
    dPanorama:{value:null},dReady:{value:0}}
  let disposed=false
  function loadHorizon(width,refresh){
    const url=new URL('./media/horizonte-'+width+'.webp',import.meta.url)
    // Enquanto carrega ou se falhar, mantém o horizonte procedural, inclusive sem rede.
    new T.TextureLoader().load(url.href,tex=>{
      if(disposed){tex.dispose();return}
      u.dPanorama.value=tex
      u.dReady.value=1
      refresh()
    })
  }
  const back=new T.Mesh(new T.SphereGeometry(470,32,16),new T.ShaderMaterial({
    uniforms:u,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}`,
    fragmentShader:`varying vec3 ray;
    uniform sampler2D dField;uniform float dDark;uniform vec3 dLight;
    ${panorama}
    void main(){
      vec3 dir=normalize(ray);
      vec3 panoramaColor=vec3(0.);
      if(dReady>.5){
        // Calcule as derivadas da textura antes de separar céu e horizonte.
        panoramaColor=landscapeColor(dir);
        if(dir.y<.155){gl_FragColor=vec4(panoramaColor,1.);return;}
      }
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
      if(dReady>.5)c=mix(panoramaColor,c,smoothstep(.155,.28,dir.y));
      gl_FragColor=vec4(c,1.);
    }`
  }))
  back.frustumCulled=false;back.renderOrder=25;world.add(back)
  const glass=`
      vec3 n=normalize(dN),v=normalize(cameraPosition-dW);
      vec3 r=reflect(-v,n);
      float f=pow(1.-abs(dot(v,n)),3.);
      vec2 t=dUv;float sy=dSeed;
      float fold=(sin(t.x*117.14+7.*sy)*.096+sin(t.x*66.)*.055)*(1.-smoothstep(.018,.09,fwidth(t.x)));
      float curtains=1.-smoothstep(.015,.033,min(t.x,1.-t.x)-.31*sy);
      curtains*=smoothstep(.01,.055,t.y);
      float edge=smoothstep(.0,.08,min(min(t.x,1.-t.x),min(t.y,1.-t.y)));
      float glow=step(.999,diffuseColor.r);
      float u=.15*(r.x+r.z)+dW.x*.013+dW.z*.014;
      float line=texture2D(dField,vec2(u,.17)).r*.16+texture2D(dField,vec2(3.*u,.57)).r*.055;
      float horizon=smoothstep(-.03,.016,r.y+.003*dW.y-line+.06);
      float clouds=texture2D(dField,vec2(u*1.7,.30+r.y*.65)).r;
      vec3 outside=mix(vec3(.017,.029,.032),vec3(.16,.314,.412),horizon)+clouds*.063;
      if(dReady>.5){
        r.y+=.0018*dW.y+.012*(sy-.5);
        outside=mix(outside,glassReflection(normalize(r)),.82);
      }
      vec3 inside=mix(vec3(.016,.021,.026),vec3(.59,.52,.433)*(.8+fold),curtains)*(.26+sy*.74);
      vec3 glazing=mix(inside,outside,.19+f*.42+.094*sy+.22*dReady)*(.60+.40*t.y);
      // Profundidade da verga e da esquadria refletida no vidro.
      float reveal=1.-.38*exp(-14.*(1.-t.y))-.19*exp(-25.*min(t.x,1.-t.x));
      glazing*=reveal;
      glazing+=vec3(.10,.147,.179)*smoothstep(.64,.79,fract(t.x*.64+t.y*.18+sy))*.34;
      vec3 lit=mix(vec3(1.55,.89,.38),vec3(.42,.185,.053),t.y*.65+fold*.35);
      lit*=.66+.31*sy+fold+curtains*.11;
      vec3 dark=mix((vec3(.006,.016,.038)+outside*.17)*reveal*mix(.28,1.,step(.006,diffuseColor.r)),lit*reveal,glow);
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
        if(dReady>.5)reflected=mix(reflected,outside,.68);
        vec3 entrance=mix(hall*.89,reflected,.35+.52*f);
        coated=mix(entrance,reflected*.16+panel*.036,dDark);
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
        if(dReady>.5)outgoingLight=mix(outgoingLight,glassReflection(reflected),.73);
        float reflection=texture2D(dField,vec2(reflected.x*.33,reflected.y*.72)).r;
        outgoingLight+=vec3(.39,.50,.64)*(.21+reflection)*smoothstep(.18,.96,dUv.y);
        diffuseColor.a=mix(.16+.37*fresnel,.086+.24*fresnel,dDark);`,
      shopfinish:`float grain=texture2D(dField,vec2(dW.x*.8+dW.z*.36,dW.y*.31)).r;
        float ceiling=step(3.41,dW.y);
        float grazing=.52+.48*max(0.,dot(normalize(dN),normalize(vec3(-.48,.68,.55))));
        float lamp=exp(-.38*abs(dW.z-22.))*(.42+.58*pow(max(0.,cos((dW.x-1.)*2.19)),2.));
        float back=1.-smoothstep(21.82,25.4,dW.z);
        vec3 lamps=vec3(1.,.77,.51)*(.17+.31*back+.46*lamp);
        float shelf=exp(-7.*mod(.69-dW.y+.55*6.,.55))*(1.-smoothstep(21.83,22.23,dW.z));
        vec3 local=(vec3(.56,.51,.45)+lamps)*(.46+.54*grazing);
        outgoingLight=diffuseColor.rgb*(local+vec3(.13,.115,.09)*ceiling)*(.92+.16*grain)+outgoingLight*mix(.30,.16,dDark);
        outgoingLight+=diffuseColor.rgb*(lamps*.33+vec3(.65,.33,.11)*shelf)*dDark;
        float pool=exp(-.93*pow(abs(abs(dW.x-.5)-2.25),2.)-.27*pow(abs(dW.z-24.4),2.));
        float floorLight=step(dW.y,.11)*max(0.,dN.y);
        float wallLight=exp(-1.12*abs(dW.z-21.72));
        outgoingLight*=.70+.24*grain+.19*grazing;
        outgoingLight+=vec3(1.,.59,.226)*(.23+.77*dDark)*(pool*floorLight*.82+.62*wallLight*shelf);
        if(dW.y>2.48 && dW.y<2.57 && dW.z>23.51 && dW.z<23.95)
          outgoingLight+=vec3(1.,.65,.31)*(.52+2.*dDark);
        if(dW.x< -3.31){
          float lobby=exp(-.094*pow(abs(dW.z-24.5),2.));
          outgoingLight=mix(diffuseColor.rgb*(.54+grain*.22)+vec3(1.,.67,.29)*lobby*.12,diffuseColor.rgb*vec3(.076,.092,.135),dDark);
        }`,
      entryStone:`vec2 uv=dW.zy;
        float row=floor(uv.y/.37);
        vec2 tile=vec2(uv.x/.71+mod(row,2.)*.49,uv.y/.37);
        vec2 edge=min(fract(tile),1.-fract(tile));
        float mortar=1.-smoothstep(.009,.038,min(edge.x,edge.y));
        float grain=texture2D(dField,uv*1.32).r;
        float pebble=texture2D(dField,uv*4.66).r;
        float slab=texture2D(dField,floor(tile)*.127).r;
        float down=max(0.,6.66-dW.y);
        float beam=abs(fract((dW.z-22.5)/1.09+.5)-.5);
        float cone=exp(-.26*down)*(.42+.95*exp(-beam*beam/(.008+.026*down)));
        float relief=.22+.68*slab+.56*grain+.35*pebble-.25*mortar;
        float wash=exp(-abs(dW.y-1.06)*1.24)*(.67+.28*cos(dW.z*6.));
        outgoingLight=(outgoingLight+vec3(.99,.576,.224)*(cone+wash)*(.20*(1.-dDark)))*relief;`,
      rail:`vec3 v=normalize(cameraPosition-dW),N=normalize(dN);
        float f=abs(dot(v,N));
        vec3 r=reflect(-v,N);
        float haze=texture2D(dField,vec2((r.x+r.z)*1.74,r.y*1.93)+dW.xz*.011).r;
        float sheen=smoothstep(-.21,.13,r.y)*(.33+.67*haze);
        vec3 sky=mix(vec3(.14,.29,.38),vec3(.008,.024,.049),dDark);
        if(dReady>.5)sky=mix(sky,glassReflection(r),.66);
        float lip=smoothstep(.935,.99,dUv.y);
        outgoingLight=diffuseColor.rgb*(.24+.17*dUv.y)+sky*(.36+sheen*.83)+vec3(.20,.27,.31)*lip*(1.-.66*dDark);
        diffuseColor.a=clamp(.37+.39*(1.-f)+sheen*.068,.37,.84);`,
      facade:`
        float band=1.-smoothstep(0.,1.28,abs(dW.y-41.04));
        float bounce=1.-smoothstep(0.,3.8,abs(dW.y-10.6));
        outgoingLight*=1.-.10*band-.155*bounce;
        vec2 stucco=vec2(dW.x+dW.z,dW.y);
        float dust=texture2D(dField,stucco*.72).r;
        outgoingLight*=.90+.09*dust+.10*texture2D(dField,stucco*.064).r;
        // Sombra de contato junto às lajes, ao passeio e ao recuo da cobertura.
        if(dW.y<8.7 && abs(dN.x)>.5){
          float joint=abs(fract(dW.z*.42)-.5);
          outgoingLight*=1.-.52*exp(-1.46*max(0.,dW.y))-.12*smoothstep(.477,.5,joint);
        }
        if(dW.y>10.62 && dW.y<41.22 && abs(dN.x)>.5){
          float under=mod(41.22-dW.y,3.06);
          float alcove=min(abs(dW.z-1.8775),abs(dW.z+5.9225));
          alcove=min(alcove,abs(dW.z+16.4225));
          if(dW.x<0.)alcove=min(alcove,abs(dW.z-17.0775));
          outgoingLight*=1.-.51*exp(-under*2.46)*(1.-smoothstep(1.18,2.22,alcove));
        }
        if(dW.y<8.7 && dW.z>21.65 && dW.x<0. && dN.x>.5){
          float wash=exp(-abs(dW.y-5.8)*.44)*(.68+.32*cos((dW.z-22.5)*5.76));
          outgoingLight+=vec3(.95,.58,.217)*wash*.24*(1.-dDark);
        }
      `,
      stone:`float grain=texture2D(dField,vMapUv*.49).r-.5;
         float fleck=texture2D(dField,vMapUv*4.36).r-.5;
         vec2 tile=vec2(dW.x+dW.z,dW.y)*vec2(1.28,2.56);
         tile.x+=mod(floor(tile.y),2.)*.5;
         float piece=texture2D(dField,floor(tile)*.075).r;
         float seam=1.-smoothstep(.0,.034,min(abs(fract(tile.x)-.5),abs(fract(tile.y)-.5)));
         outgoingLight*=.84+.35*piece+.53*grain+.38*fleck-.1*seam;
         if(dW.y>10. && dW.y<41.22 && abs(dN.x)>.5){
           float drop=mod(41.22-dW.y,3.06);
           outgoingLight*=1.-.53*exp(-2.9*drop);
         }
         if(dW.z>21.5&&dW.y>10.){
           outgoingLight*=.7+.3*smoothstep(.0,.95,41.22-dW.y);
         }`,
      garden:`float lawn=texture2D(dField,dW.xz*.14).r;
        float blades=texture2D(dField,dW.xz*2.3).r;
        outgoingLight*=.52+.45*lawn+.24*blades;`,
      borderPlant:`outgoingLight*=1.+.08*dDark;`,
      lobbyPlant:`outgoingLight+=diffuseColor.rgb*vec3(1.78,1.21,.41)*(.25*(1.-dDark))*(.8+.43*dN.y);`,
      blocks:`
        float side=1.-step(.5,abs(dN.y));
        float grain=texture2D(dField,dW.xz*.15+.013*dW.y).r;
        outgoingLight*=.81+.22*grain-.31*exp(-1.6*dW.y);
        float span=dW.x+dW.z+.36*dSeed;
        vec2 opening=abs(fract(vec2(span*.306,(dW.y-.14)*.31))-.5);
        vec2 pane=1.-smoothstep(vec2(.166,.17),vec2(.19,.21),opening);
        float win=side*pane.x*pane.y*smoothstep(.8,1.,dW.y)*smoothstep(.02,.14,dUv.y)*(1.-smoothstep(.84,.98,dUv.y));
        float frame=smoothstep(.013,.034,opening.x);
        outgoingLight*=1.-.15*side*exp(-16.*(1.-dUv.y));
        vec3 room=mix(vec3(.046,.074,.09),vec3(.006,.019,.041),dDark);
        outgoingLight=mix(outgoingLight,room,win*frame*.88);`,
      roofs:`
        float ridge=texture2D(dField,vec2(dW.x*1.1,dW.z*3.3)+dW.yy*.63).r;
        float tile=.5+.5*cos(dW.z*28.);
        outgoingLight*=.75+.29*ridge+.115*tile*(1.-smoothstep(.045,.2,fwidth(dW.z)));`,
      ground:`
        float gap=length(max(abs(dW.xz)-vec2(7.41,28.2),vec2(0.)));
        vec2 p=dW.xz;
        float z=abs(p.y);
        float roadside=abs(z-35.7);
        float wear=texture2D(dField,p*vec2(.031,.23)).r;
        float grit=texture2D(dField,mat2(.37,.13,-.56,1.12)*p).r;
        float grain=texture2D(dField,mat2(.87,-1.29,2.65,1.76)*p).r;
        float closeUp=1.-smoothstep(.025,.1,length(fwidth(p)));
        float gritFine=mix(.5,fract(52.982*fract(dot(floor(p*61.),vec2(.06711,.00584)))),closeUp);
        float rough=.45+wear*.34+grit*.39+grain*.38;
        outgoingLight*=.52+.48*smoothstep(-.1,2.34,gap);
        float shop=1.-smoothstep(3.68,5.95,abs(p.x-.94));
        float front=.56*shop*exp(-.59*abs(p.y-27.62));
        if(roadside>=5.06){
          vec2 q=p*vec2(1.42,2.25);
          q.x+=mod(floor(q.y),2.)*.5;
          vec2 joint=min(fract(q),1.-fract(q));
          float slab=texture2D(dField,floor(q)*.073).r;
          float seam=1.-smoothstep(.0,.028,min(joint.x,joint.y));
          seam*=1.-smoothstep(.08,.34,fwidth(p.x));
          outgoingLight*=.59+.19*slab+.31*rough-.29*seam;
          outgoingLight+=dDark*vec3(1.,.56,.21)*front*(.74+.19*slab-.36*seam);
        }else{
          float tire=abs(abs(roadside-2.02)-.76);
          float track=exp(-4.55*tire);
          float curb=1.-smoothstep(4.5,5.,roadside);
          outgoingLight*=rough*(.70+.30*curb-.18*track)*(.72+.56*gritFine);
          // Reflexos alongados e interrompidos pelos agregados do asfalto.
          vec2 toEye=normalize(cameraPosition.xz-p+vec2(.0001));
          float shear=sign(p.y)*toEye.x/(.27+abs(toEye.y));
          float reflected=p.x-shear*(z-30.5)*.69+(.5-grit)*.96;
          float strip=.41*exp(-.12*pow(abs(reflected-.91),2.));
          float reflectedEntry=strip*exp(-.37*abs(p.y-30.44));
          float breakup=.12+1.45*smoothstep(.32,.86,grit*.45+grain*.27+gritFine*.28);
          outgoingLight+=dDark*vec3(.71,.43,.18)*breakup*reflectedEntry*.52;
          outgoingLight+=vec3(.053,.063,.074)*pow(1.-abs(normalize(cameraPosition-dW).y),5.)*grit*(1.-.72*dDark);
        }`,
      brick:`float spill=exp(-max(0.,dW.y-3.78)*1.41)*smoothstep(3.68,3.78,dW.y);
        spill*=1.-smoothstep(4.15,5.19,abs(dW.x-.92));
        outgoingLight+=vec3(.98,.52,.19)*(.09+.91*dDark)*spill*texture2D(map,vMapUv).r*max(0.,dN.z);
        outgoingLight*=.78+.23*texture2D(dField,dW.xy*.23).r+.18*texture2D(dField,dW.xy*2.7).r;`,
      body:`
        float sheen=pow(1.-abs(dot(normalize(cameraPosition-dW),normalize(dN))),3.);
        outgoingLight+=vec3(.19,.25,.32)*(.1+.62*sheen)*max(.0,dN.y+.35);`,
      glazing:`
        float t=texture2D(dField,vec2(dW.x*.17+dW.z*.32,dW.y*.40)).r;
        outgoingLight+=vec3(.087,.127,.149)*(.75+t)*(.23+.82*max(.0,dN.y))*(1.-.72*dDark);`,
      gate:`outgoingLight*=.64+.29*abs(sin(dW.y*28.));`,
      boundary:`outgoingLight*=.71+.29*texture2D(dField,dW.xy*.5).r;`,
      hedge:`float shrub=texture2D(dField,dW.xy*1.28+dSeed).r;
        float speck=texture2D(dField,dW.xy*4.66).r;
        if(dN.z!=0. && dUv.y>.935+.066*shrub)discard;
        outgoingLight*=.17+.90*shrub+.8*speck;`,
      soffit:`
        float intensity=pow(abs(cos(dW.z*.435)),6.);
        outgoingLight+=vec3(.81,.46,.19)*.14*(1.-dDark)*(.34+.66*intensity);`,
      city:`
        float side=1.-step(.5,abs(dN.y));
        vec2 opening=fract(vec2(dW.x+dW.z,dW.y-.8)/vec2(2.66,3.26));
        vec2 pane=1.-smoothstep(vec2(.22,.18),vec2(.29,.24),abs(opening-.5));
        float windowMask=side*pane.x*pane.y*smoothstep(.75,1.35,dW.y);
        outgoingLight=mix(outgoingLight,outgoingLight*vec3(.65,.73,.77),windowMask);`,
      horizon:`
        if(dot(cameraPosition.xz,dW.xz)>${horizonCut.toFixed(1)}*max(length(cameraPosition.xz),${horizonMinRadius.toFixed(1)}))discard;
        vec2 w=vec2(dW.x+dW.z+dSeed*1.85,dW.y-.62);
        vec2 grid=w/vec2(mix(1.96,2.73,dSeed),2.98);
        vec2 q=fract(grid);
        vec2 aa=max(fwidth(grid),vec2(.025));
        float win=(1.-smoothstep(.22-aa.x,.26+aa.x,abs(q.x-.5)))*(1.-smoothstep(.14-aa.y,.19+aa.y,abs(q.y-.5)));
        win*=1.-step(.5,abs(dN.y));
        float aerial=smoothstep(63.,129.,length(dW.xz));
        outgoingLight*=.74+.20*dSeed-win*mix(.28,.12,aerial);`,
      leaf:`vec2 patchUv=dW.xz+dW.yy*vec2(.67,1.07);
        float speck=texture2D(dField,patchUv*.68).r;
        float tip=texture2D(dField,patchUv*2.35).r;
        float bud=texture2D(dField,patchUv*5.31).r;
        float rim=1.-abs(dot(dN,normalize(cameraPosition-dW)));
        if(rim>.5 && tip+.47*bud<.61*rim)discard;
        float sunlit=smoothstep(.14,.83,.41*speck+.36*tip+.23*bud+.19*dN.y);
        outgoingLight*=.21+sunlit*.84+.23*dN.y+.28*(bud-.5);
        outgoingLight+=vec3(.074,.062,.012)*sunlit*max(.0,dN.y)*(1.-dDark);`,
      palm:`
        float rib=cos(dUv.x*144.+dUv.y*22.);
        float central=1.-smoothstep(.02,.13,abs(dUv.y-.5));
        float edge=abs(dUv.y-.5);
        if(edge>.37+.112*rib)discard;

        outgoingLight*=.84+.24*dUv.y+.29*rib+.24*central;`,
      round:`
        if(abs(dW.x)<9.2 && abs(dW.z)>28.9 && dW.y<6.){
          float ring=sin(dW.y*69.)*.14+sin(dW.y*34.)*.11;
          outgoingLight*=.91+ring;
        }`,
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
      if(['ground','window','shopglass','rail'].includes(kind)){
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+panorama)
      }
      if(kind==='ground')shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
        #include <fog_fragment>
        if(dReady>.5){
          vec3 sight=normalize(dW-cameraPosition);
          float range=dot(dW.xz,sight.xz);
          float blend=smoothstep(35.,51.,range)*(1.-smoothstep(.247,.337,-sight.y));
          gl_FragColor.rgb=mix(gl_FragColor.rgb,landscapeColor(sight),blend);
        }`)
    }
  }
  return {apply,loadHorizon,setFilter(active){u.dFilter.value=Number(active)},setLight(n,s){u.dDark.value=Number(n);u.dLight.value.copy(s)},
    dispose(){disposed=true;u.dPanorama.value?.dispose();field.dispose();back.geometry.dispose();back.material.dispose()}}
}
