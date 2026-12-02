const CONTACT_METRES=32, CONTACT_PIXELS=128, CONTACT_STRIDE=CONTACT_PIXELS+2;
const TERRAIN_FS=`#version 300 es
precision highp float;
out vec4 fragColor;
in vec3 vPos,vNorm,vColor;
in vec2 vUv;
uniform vec3 uEye,uSun;
uniform sampler2D uGrain;
in float vMat;
uniform vec3 uSkyUp,uSkyDown,uDirect,uHaze,uWater,uGlint;
uniform float uOrigin,uAdapt,uFogDensity,uIsNight;
uniform sampler2D uLandLight,uContactPages,uContacts;
`+LINEAR_COLOR+PANORAMA+`
vec4 grain(vec2 p){return texture(uGrain,p);}
// Fade periodic detail before a pixel spans half a cycle.
float resolved(float phase){return 1.-smoothstep(.16,.50,fwidth(phase));}
float groundContact(vec2 xz){
  vec2 tile=(xz-vec2(${LAND_LIGHT.x0}.,${LAND_LIGHT.z0}.))/${CONTACT_METRES}.;
  ivec2 page=clamp(ivec2(floor(tile)),ivec2(0),textureSize(uContactPages,0)-1);
  vec2 address=round(255.*texelFetch(uContactPages,page,0).rg);
  if(address.x==0.)return 1.;
  vec2 px=(address-vec2(1.,0.))*${CONTACT_STRIDE}.+1.+fract(tile)*${CONTACT_PIXELS}.;
  return 1.-texture(uContacts,px/vec2(textureSize(uContacts,0))).r;
}
// Convert a height in metres to a slope along the receiving triangle.
vec3 reliefNormal(vec3 n,vec3 p,float h){
  vec3 dx=dFdx(p),dy=dFdy(p),a=cross(dy,n),b=cross(n,dx);
  float det=dot(dx,a);
  return normalize(n-sign(det)*(a*dFdx(h)+b*dFdy(h))/max(abs(det),.00001));
}
vec2 lakeGradient(vec2 uv){
  vec2 e=vec2(.014,0.);
  return vec2(grain(uv+e.xy).g-grain(uv-e.xy).g,
              grain(uv+e.yx).g-grain(uv-e.yx).g);
}
void main(){
  vec3 p=vPos, view=normalize(uEye-(p-vec3(uOrigin,0.,0.))), n=normalize(vNorm);
  if(dot(n,view)<0.)n=-n;
  vec3 c=vColor;
  float m=vMat;
  float dist=length(p-vec3(uOrigin,0.,0.)-uEye);
  vec3 sheen=vec3(0.);
  if((m>9.5 && m<11.5) || (m>12.5 && m<13.5) || (m>23.5 && m<26.5)){
    float closeTex=1.-smoothstep(70.,400.,dist);
    vec4 t=grain(p.xz*.052), b=grain(p.xz*.20);
    c*=.85+.26*t.r+.12*(b.g-.45)*closeTex;
    vec3 canopy=texture(uLandLight,vec2((p.x+${(-LAND_LIGHT.x0).toFixed(1)})/${LAND_LIGHT.w.toFixed(1)},(${(LAND_LIGHT.z0+LAND_LIGHT.h).toFixed(1)}-p.z)/${LAND_LIGHT.h.toFixed(1)})).rgb;
    if(m>25.5){
      float grass=smoothstep(.25,.70,b.r)*smoothstep(.28,.47,c.r);
      c=mix(c,vec3(.35,.39,.24),grass*.68)*(.80+.34*t.g);
    }else if(m>24.5){
      float edge=abs(2.*vUv.y-1.)+.26*(t.r-.5);
      float packed=1.-smoothstep(.35,1.,edge);
      float gravel=grain(p.xz*.73).g;
      c*=mix(vec3(.80,.86,.68),vec3(.95,.84,.69),packed)*(.83+.31*gravel);
      n=reliefNormal(n,p,.007*gravel-.018*packed);
    }else if(m>23.5){
      float grass=1.-smoothstep(.15,.95,abs(2.*vUv.y-1.)+.43*(b.g-.5));
      c=mix(c,c*vec3(.72,.89,.57),grass*(.50+.47*t.r));
    }else if(m>10.5){
      bool stubble=m<11.5;
      vec4 parcel=grain(p.xz*.009), fibre=grain(vUv*vec2(.74,.14));
      float damp=smoothstep(.37,.74,.57*parcel.g+.43*t.r);
      float swath=vUv.x+.79*sin(vUv.y*.103)+1.7*(parcel.r-.5)+.28*(t.g-.5);
      float row=swath/(stubble?.51:.69);
      float ridge=.5+.5*cos(6.283185*row);
      float detail=resolved(row)*closeTex, broken=smoothstep(.18,.76,fibre.g+.24*(b.r-.5));
      float straw=detail*ridge*broken;
      c*=mix(vec3(.91,.93,.86),vec3(1.08,1.03,.92),parcel.r);
      c*=mix(vec3(1.),vec3(.78,.81,.83),damp)*(.92+.16*fibre.r);
      c+=vec3(.091,.071,.030)*straw;
      n=reliefNormal(n,p,(stubble?.016:.024)*straw+.013*closeTex*(b.r-.5));
    }else{
      float apron=1.-smoothstep(3.,7.8,abs(p.z)+1.7*(t.r-.5));
      c=mix(c,vec3(.42,.40,.35)*(.74+.45*b.g),apron);
    }
    if(p.z<0. && p.x>-720. && p.x<1680.){
      float aboveWater=p.y-(-14.0);
      float gravel=grain(p.xz*.54).g;
      float wet=1.-smoothstep(-.09,.72,aboveWater+.26*(t.r-.5));
      float shingle=1.-smoothstep(.30,1.65,aboveWater+.38*(b.r-.5));
      vec3 stones=mix(vec3(.37,.36,.31),vec3(.63,.56,.46),gravel);
      c=mix(c,stones,shingle*.80)*mix(vec3(1.),vec3(.64,.70,.73),wet);
      sheen=wet*toLinear(uGlint)*.15*pow(max(0.,dot(reflect(-view,n),uSun)),38.);
    }
    c*=pow(max(canopy,vec3(.001)),vec3(1.10))*groundContact(p.xz);
  }else if(m>11.5 && m<12.5){
    vec4 wind=grain(p.xz*.008+vec2(.0007,-.0004)*uClock);
    float depth=max(0.,vUv.x);
    vec2 q=p.xz+11.*(wind.rg-.5);
    mat2 turn=mat2(.8,.6,-.6,.8);
    vec2 broad=q*.031+uClock*vec2(.0018,-.0009);
    vec2 fine=turn*(q*.073-uClock*vec2(.0031,-.0017));
    vec2 slope=.078*lakeGradient(broad)+.039*transpose(turn)*lakeGradient(fine);
    vec2 swell=vec2(.39,.92);
    slope+=.005*swell*cos(dot(q,swell)*.28+uClock*.19);
    slope*=mix(.35,1.,smoothstep(0.,4.,depth))*mix(1.,.22,uIsNight)
      *smoothstep(.009,.18,view.y)*(1.-smoothstep(65.,340.,dist));
    vec3 wn=normalize(vec3(slope.x,1.,slope.y)), r=reflect(-view,wn);
    r=normalize(vec3(r.x,max(.001,r.y),r.z));
    float fresnel=.02+.98*pow(1.-clamp(dot(wn,view),0.,1.),5.);
    vec3 deep=toLinear(mix(uWater,uSkyDown,.09))*(.92+.10*wind.r);
    float bottom=exp(-depth*1.15);
    float shingle=grain(p.xz*.54+wn.xz*.16).g;
    vec3 bed=toLinear(mix(vec3(.37,.36,.31),vec3(.58,.54,.45),shingle)*uSkyUp)*groundContact(p.xz);
    vec3 shallows=mix(deep,toLinear(vec3(.27,.39,.33)*uSkyUp),exp(-.48*depth));
    vec3 water=mix(mix(shallows,bed,bottom),sphereColor(r,1.6),fresnel*(1.-.34*bottom));
    float sunSpot=pow(max(0.,dot(r,uSun)),120.);
    water+=(1.-uIsNight)*toLinear(uGlint)*sunSpot*(.18+.68*wind.r);
    fragColor=vec4(water,1.);return;
  }else if(m>13.5 && m<14.5){
    float along=abs(n.x)>.7?p.z:p.x;
    bool roof=abs(n.y)>.18;
    float panel=along/(roof?.22:.28), seam=.5+.5*cos(6.283185*panel);
    c*=1.+resolved(panel)*(roof?.10*(seam-.5):.13*(.23-pow(seam,5.)));
    c*=.95+.10*grain(vec2(along*.70,p.y*.13)).g;
    if(vUv.y<0.)c*=1.-.12*smoothstep(-.85,-.02,vUv.y);
  }else if(m>14.5 && m<15.5){
    float shoulder=abs(p.z);
    float stone=grain(p.xz*2.8).g, coarse=grain(p.xz*.53).r;
    c*=(.78+.40*coarse)*groundContact(p.xz);
    if(shoulder<3.5){
      float grainContrast=mix(.58,.30,smoothstep(1.45,3.3,shoulder));
      c*=1.+grainContrast*(2.*stone-1.);
      float phase=p.x/.64, edge=abs(fract(phase+.5)-.5);
      float aa=clamp(fwidth(phase)*.5,.005,.19);
      float sleeper=(1.-smoothstep(.19-aa,.19+aa,edge))*resolved(phase);
      float end=1.-smoothstep(1.16,1.33,shoulder+.05*(coarse-.5));
      c=mix(c,vec3(.26,.21,.17)*(.81+.33*coarse),end*sleeper);
    }
  }
  else if(m>16.5 && m<17.5){
    vec2 uv=vec2(p.x,atan(p.y-.8,p.z)*3.32);
    vec4 t=grain(uv*vec2(.20,.42));float joint=smoothstep(.018,.090,abs(fract(p.x/3.5)-.5)*3.5);
    c*=vec3(.52,.53,.59)*(.56+.26*t.r+.23*t.g)*(.86+.14*joint);
    float lamp=exp(-abs(mod(p.x+6.,28.)-14.)*.40)*smoothstep(-1.8,1.55,p.y);
    c+=vec3(.15,.099,.04)*lamp;
    c*=uAdapt;fragColor=vec4(toLinear(c),1.);return;
  }else if(m>17.5 && m<18.5){c*=.83+.3*grain(p.xy*.4+p.z*.13).r;}
  else if(m>18.5 && m<19.5){fragColor=vec4(toLinear(c*.94),1.);return;}
  else if(m>21.5 && m<22.5){
    vec3 r=reflect(-view,n);
    vec3 glass=mix(toLinear(c)*.42,sphereColor(r,1.6),.08+.19*pow(1.-abs(dot(n,view)),5.));
    vec3 lamp=toLinear(vec3(1.085,.73,.42))*(.80+.65*c.g);
    sheen=uIsNight>.5?lamp:glass;
    c=vec3(0.);
  }else if(m>22.5 && m<23.5){
    bool end=vUv.x<0.;
    vec2 face=vUv+vec2(2.,0.);
    float radius=length(face);
    float turn=end && radius>.0001 ? atan(face.y,face.x)/6.283185 : 0.;
    float rough=grain(p.xz*1.7+p.y*.91).g;
    float layer=end?radius*7.-turn:vUv.x*16.+.3*sin(6.283185*vUv.y);
    layer+=.32*(rough-.5);
    float ridges=cos(6.283185*layer)*resolved(layer);
    vec2 straw=end?vec2(radius*2.6,turn):vec2(vUv.x*3.,vUv.y*.55);
    float fibre=grain(straw).g;
    c*=.77+.28*fibre+.12*rough+.095*ridges;
    float edge=min(abs(vUv.x-.24),abs(vUv.x-.76));
    float aa=max(.002,fwidth(vUv.x)*.5);
    float cord=(1.-smoothstep(.012-aa,.012+aa,edge))*min(1.,.015/aa);
    if(!end)c=mix(c,c*vec3(.49,.39,.29),cord);
  }else if(m>26.5 && m<27.5){
    vec2 fibre=vec2((p.x+p.z*.31)*1.4,p.y*.17);
    c*=.85+.29*grain(fibre).g;
  }else if(m>27.5 && m<28.5){
    float course=p.y/.32, along=(abs(n.x)>.65?p.z:p.x)/.73+.5*mod(floor(course),2.);
    vec2 joint=abs(fract(vec2(along,course)+.5)-.5);
    float mortar=max((1.-smoothstep(.018,.085,joint.x))*resolved(along),
                     (1.-smoothstep(.027,.12,joint.y))*resolved(course));
    c*=.88+.22*grain(p.xz*.57+p.y*.33).g-.21*mortar;
  }else if(m>28.5 && m<29.5){
    fragColor=vec4(mix(toLinear(c*uSkyUp),vec3(1.32,.60,.18),uIsNight),1.);
    return;
  }else if(m>29.5 && m<30.5){
    vec2 wood=abs(n.y)>.6?p.xz*vec2(.12,1.3):vec2((p.x+p.z)*.68,p.y*.12);
    c*=.86+.26*grain(wood).g;
  }
  vec3 sky=mix(uSkyDown,uSkyUp,n.y*.5+.5);
  c=toLinear(c)*toLinear(sky+uDirect*max(0.,dot(n,uSun)))+sheen;
  float fog=1.-exp(-max(dist-60.,0.)*uFogDensity);
  fragColor=vec4(mix(c,toLinear(uHaze),fog*.85),1.);
}`;

// Bake only occupied 32 m tiles, with a one-texel gutter for bilinear filtering.
// Contact darkening is sampled on the receiving surface, including sloped fields and ruts.
function bakeGroundContacts(gl,stamps){
  const {x0,z0,w,h}=LAND_LIGHT, cols=Math.ceil(w/CONTACT_METRES), rows=Math.ceil(h/CONTACT_METRES);
  const scale=CONTACT_PIXELS/CONTACT_METRES, tiles=new Map();
  for(const {x,z,rx,rz,strength,angle,core} of stamps){
    const co=Math.cos(angle),si=Math.sin(angle);
    const dx=Math.abs(co)*rx+Math.abs(si)*rz, dz=Math.abs(si)*rx+Math.abs(co)*rz;
    const xMin=Math.floor((x-dx-x0)*scale)-1,xMax=Math.ceil((x+dx-x0)*scale)+1;
    const zMin=Math.floor((z-dz-z0)*scale)-1,zMax=Math.ceil((z+dz-z0)*scale)+1;
    for(let tz=Math.max(0,Math.floor(zMin/CONTACT_PIXELS));tz<=Math.min(rows-1,Math.floor(zMax/CONTACT_PIXELS));tz++){
      for(let tx=Math.max(0,Math.floor(xMin/CONTACT_PIXELS));tx<=Math.min(cols-1,Math.floor(xMax/CONTACT_PIXELS));tx++){
        const key=tz*cols+tx;
        if(!tiles.has(key))tiles.set(key,new Uint8Array(CONTACT_STRIDE*CONTACT_STRIDE));
        const tile=tiles.get(key), xBase=tx*CONTACT_PIXELS-1,zBase=tz*CONTACT_PIXELS-1;
        for(let iz=Math.max(0,zMin-zBase);iz<=Math.min(CONTACT_STRIDE-1,zMax-zBase);iz++){
          const Z=z0+(zBase+iz+.5)/scale-z;
          for(let ix=Math.max(0,xMin-xBase);ix<=Math.min(CONTACT_STRIDE-1,xMax-xBase);ix++){
            const X=x0+(xBase+ix+.5)/scale-x;
            const u=Math.max(0,Math.abs(X*co+Z*si)/rx-core)/(1-core);
            const v=Math.max(0,Math.abs(Z*co-X*si)/rz-core)/(1-core);
            const f=Math.max(0,1-u*u-v*v), index=iz*CONTACT_STRIDE+ix;
            tile[index]=Math.max(tile[index],Math.round(255*strength*f*f*(3-2*f)));
          }
        }
      }
    }
  }
  const across=Math.max(1,Math.ceil(Math.sqrt(tiles.size))), down=Math.max(1,Math.ceil(tiles.size/across));
  const width=across*CONTACT_STRIDE, height=down*CONTACT_STRIDE;
  const pages=new Uint8Array(cols*rows*2), atlas=new Uint8Array(width*height);
  let slot=0;
  for(const [key,tile] of tiles){
    const tx=slot%across,tz=Math.floor(slot/across);
    pages[key*2]=tx+1; pages[key*2+1]=tz;
    for(let i=0;i<CONTACT_STRIDE;i++)
      atlas.set(tile.subarray(i*CONTACT_STRIDE,(i+1)*CONTACT_STRIDE),(tz*CONTACT_STRIDE+i)*width+tx*CONTACT_STRIDE);
    slot++;
  }
  const bound=gl.getParameter(gl.TEXTURE_BINDING_2D), align=gl.getParameter(gl.UNPACK_ALIGNMENT);
  function upload(w,h,data,format,internal,filter){
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,internal,w,h,0,format,gl.UNSIGNED_BYTE,data);
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,filter);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    return texture;
  }
  try{
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    return {pages:upload(cols,rows,pages,gl.RG,gl.RG8,gl.NEAREST),
      atlas:upload(width,height,atlas,gl.RED,gl.R8,gl.LINEAR)};
  }finally{gl.pixelStorei(gl.UNPACK_ALIGNMENT,align);gl.bindTexture(gl.TEXTURE_2D,bound);}
}

// A world-space canopy query, backed by the same placements as the visible cards.
function canopyMask(trees) {
  const cells=new Map(), cellSize=32;
  for(const [x,,z,width,,species] of trees){
    if(species===7)continue; // grass
    const radius=width*.5, crown={x,z,radius};
    for(let i=Math.floor((x-radius)/cellSize);i<=Math.floor((x+radius)/cellSize);i++){
      for(let j=Math.floor((z-radius)/cellSize);j<=Math.floor((z+radius)/cellSize);j++){
        const key=i+','+j;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(crown);
      }
    }
  }
  return (x,z)=>{
    const crowns=cells.get(Math.floor(x/cellSize)+','+Math.floor(z/cellSize));
    let mask=0;
    if(crowns)for(const c of crowns){
      mask=Math.max(mask,1-smooth(.55,1,Math.hypot(x-c.x,z-c.z)/c.radius));
    }
    return mask;
  };
}

registerModule({
  id:'terrain', order:20,
  init(gl) {
    this.gl=gl;
    this.shader=compileProgram(gl,MESH_VS,TERRAIN_FS);
    const land=new Geometry(null,true), trees=[];
    land.tree=(...placement)=>trees.push(placement);
    const {contacts,...surface}=buildCountryside(land);
    this.contacts=bakeGroundContacts(gl,contacts);
    buildTunnels(land);
    this.parts=createMeshBuffers(gl,land.parts,12,6);
    Object.assign(WORLD_API,surface,{treeMask:canopyMask(trees),boreCover,collectTrees:()=>trees});
  },
  update(frame) {},
  draw(passId,frame) {
    if(passId!=='exterior')return;
    const {tex,sky,light}=frame;
    useProgram(this.gl,this.shader,{
      ...cameraUniforms(frame,1.5),...skyUniforms(frame),uOrigin:frame.travel,uGrain:tex.grain,
      uLandLight:tex.landLight,uContactPages:this.contacts.pages,uContacts:this.contacts.atlas,
      uSun:light.sunDir,uDirect:light.sunColor,
      uSkyUp:light.skyUp,uSkyDown:light.skyDown,uIsNight:light.isNight?1:0,
      uHaze:light.fogColor,uFogDensity:light.fogDensity,uAdapt:light.adapt,uWater:sky.water,uGlint:sky.glint
    });
    drawMeshes(this.gl,this.parts,frame,true);
  }
});
