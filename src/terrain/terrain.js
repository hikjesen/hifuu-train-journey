const TERRAIN_FS=`#version 300 es
precision highp float;
out vec4 fragColor;
in vec3 vPos,vNorm,vColor;
in vec2 vUv;
uniform vec3 uEye,uSun;
uniform sampler2D uGrain;
in float vMat;
uniform vec3 uAmbient,uDirect,uHaze,uWater,uGlint;
uniform float uOrigin,uAdapt,uFogDensity;
uniform sampler2D uLandLight;
`+LINEAR_COLOR+PANORAMA+`
vec4 grain(vec2 p){return texture(uGrain,p);}
void main(){
  vec3 p=vPos, view=normalize(uEye-(p-vec3(uOrigin,0.,0.))), n=normalize(vNorm);
  if(dot(n,view)<0.)n=-n;
  vec3 c=vColor;
  float m=vMat;
  float dist=length(p-vec3(uOrigin,0.,0.)-uEye);
  float nd=max(0.,dot(n,uSun));
  if(m>9.5 && m<11.5 || m>12.5 && m<13.5){
    float closeTex=1.-smoothstep(70.,400.,dist);
    vec4 t=grain(p.xz*.052), b=grain(p.xz*.20);
    c*=.85+.26*t.r+.12*(b.g-.45)*closeTex;
    c*=texture(uLandLight,vec2((p.x+${(-LAND_LIGHT.x0).toFixed(1)})/${LAND_LIGHT.w.toFixed(1)},(${(LAND_LIGHT.z0+LAND_LIGHT.h).toFixed(1)}-p.z)/${LAND_LIGHT.h.toFixed(1)})).rgb;
    if(m>10.5){
      float spacing=m<11.5?.52:.43;
      float row=vUv.x/spacing+.038*sin(vUv.y*.27)+.27*(t.g-.5)+.17*(b.g-.5);
      float detail=clamp(1.-fwidth(row)*1.6,0.,1.);
      float ridge=.5+.5*cos(6.283185*row);
      c*=1.+detail*(.17*(ridge-.5)+.19*(b.b-.5)+.15*(t.g-.5));
      c+=vec3(.095,.07,.026)*detail*pow(ridge,4.)*(.38+.62*b.b);
    }
  }else if(m>11.5 && m<12.5){
    vec4 a=grain(vec2(p.x*.018+uClock*.001,p.z*.077)),b=grain(vec2(p.x*.052,p.z*.16-uClock*.0021));
    float fade=.32+.68*(1.-smoothstep(65.,750.,dist));
    vec3 wn=normalize(vec3((a.g+b.r-1.)*.18*fade,1.,(a.r+b.g-1.)*.14*fade));
    vec3 r=reflect(-view,wn);r.y=max(.003,r.y);
    vec3 reflected=sphereColor(r,2.);
    float f=.40+.49*pow(1.-max(dot(view,wn),0.),2.8);
    vec3 water=mix(uWater,reflected,f*(uNight>.5?.97:.85));
    c=water;
    if(uNight<.5)c+=pow(max(0.,dot(r,uSun)),78.)*(.09+.31*b.b)*uGlint;
    c*=.965+.058*a.b;
    fragColor=vec4(toLinear(c),1.);return;
  }else if(m>13.5 && m<14.5){c*=.95+.07*cos(p.x*24.+p.z*20.)/(1.+dist*.03);}
  else if(m>14.5 && m<15.5){c*=.77+.40*grain(p.xz*.52).b;}
  else if(m>16.5 && m<17.5){
    vec2 uv=vec2(p.x,atan(p.y-.8,p.z)*3.32);
    vec4 t=grain(uv*vec2(.20,.42));float joint=smoothstep(.018,.090,abs(fract(p.x/3.5)-.5)*3.5);
    c*=vec3(.52,.53,.59)*(.56+.26*t.r+.23*t.g)*(.86+.14*joint);
    float lamp=exp(-abs(mod(p.x+6.,28.)-14.)*.40)*smoothstep(-1.8,1.55,p.y);
    c+=vec3(.15,.099,.04)*lamp;
    c*=uAdapt;fragColor=vec4(toLinear(c),1.);return;
  }else if(m>17.5 && m<18.5){c*=.83+.3*grain(p.xy*.4+p.z*.13).r;}
  else if(m>18.5 && m<19.5){fragColor=vec4(toLinear(c*.94),1.);return;}
  c*=uAmbient+uDirect*nd;
  float fog=1.-exp(-max(dist-60.,0.)*uFogDensity);
  c=mix(c,uHaze,fog*.85);
  fragColor=vec4(toLinear(c),1.);
}`;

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
    const surface=buildCountryside(land);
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
      uLandLight:tex.landLight,uSun:light.sunDir,uDirect:light.sunColor,uAmbient:light.skyUp,
      uHaze:light.fogColor,uFogDensity:light.fogDensity,uAdapt:light.adapt,uWater:sky.water,uGlint:sky.glint
    });
    drawMeshes(this.gl,this.parts,frame,true);
  }
});
