const TREE_VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aTree; // width, height, atlas cell, phase
layout(location=2) in vec2 aUv;
uniform float uOrigin,uClock;
out vec2 vUv;
flat out float vSpecies,vPhase;
flat out vec2 vFadeRange;
out vec3 vView;
flat out vec2 vNormal;
`+PERSPECTIVE+`
void main(){
  vUv=aUv;
  vSpecies=aTree.z; vPhase=aTree.w;
  bool cover=vSpecies==3. || vSpecies==5. || vSpecies==7.;
  vFadeRange=vec2(420.,520.);
  if(cover) vFadeRange=(vSpecies==3. || aPos.z < -90.)?vec2(220.,290.):vec2(75.,135.);
  bool crossed=cover || abs(aPos.z)<=45.;
  float yaw=radians(24.)*(fract(vPhase*7.167)-.5)
            +(crossed?radians(gl_VertexID<6?34.:-34.):0.);
  vec2 along=vec2(cos(yaw),sin(yaw));
  vNormal=vec2(-along.y,along.x);
  vec3 p=aPos-vec3(uOrigin,0.,0.);
  float alongTrack=p.x;
  p.xz+=along*((vUv.x-.5)*aTree.x);
  p.y+=vUv.y*aTree.y;
  float gust=sin(uClock*(.65+.35*fract(vPhase*2.43))+vPhase);
  vec2 sway=vec2(.85,.44)*min(.24,aTree.y*.018)*gust;
  if(cover){
    float flex=vSpecies==5.?.047:.094;
    sway=flex*aTree.y*vec2(gust,.45*sin(.94*uClock+vPhase));
    float wake=smoothstep(-14.,-4.,alongTrack)*(1.-smoothstep(2.,16.,alongTrack))
              *(1.-smoothstep(6.,18.,abs(aPos.z)));
    sway+=wake*aTree.y*flex*vec2(1.3+.45*sin(alongTrack*.42),.48*sign(aPos.z));
  }
  p.xz+=sway*vUv.y*vUv.y;
  gl_Position=projectPoint(p);
  vView=p-uEye;
}`;

const TREE_FS=`#version 300 es
precision highp float;
out vec4 fragColor;
`+LINEAR_COLOR+`
uniform sampler2D uTrees;
uniform vec3 uTreeTone,uHaze,uSun,uSunColor,uSky;
uniform vec3 uForward;
uniform float uFogDensity,uNear,uIsNight;
in vec2 vUv;
flat in float vSpecies,vPhase;
flat in vec2 vFadeRange;
in vec3 vView;
flat in vec2 vNormal;
const int bayer[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
void main(){
  vec2 uv=mix(vec2(.002),vec2(.998),vUv);
  if(fract(vPhase*7.167)>.5) uv.x=1.-uv.x;
  uv=(uv+vec2(mod(vSpecies,4.),1.-floor(vSpecies*.25)))*vec2(.25,.5);
  vec4 t=texture(uTrees,uv);
  float alpha=clamp((t.a-.38)/max(fwidth(t.a),.08)+.5,0.,1.);
  float dist=length(vView);
  bool cover=vSpecies==3. || vSpecies==5. || vSpecies==7.;
  float fade=smoothstep(uNear,uNear+1.8,dot(vView,uForward))*
             (1.-smoothstep(vFadeRange.x,vFadeRange.y,dist));
  ivec2 pixel=ivec2(gl_FragCoord.xy)&ivec2(3);
  if(alpha<=0. || fade<(float(bayer[pixel.x+4*pixel.y])+.5)/16.) discard;
  float seed=fract(vPhase*5.379);
  vec3 autumn=mix(vec3(1.10,1.02,.85),vec3(1.10,.87,.77),smoothstep(.15,.65,seed));
  autumn=mix(autumn,vec3(.94,.79,.73),smoothstep(.67,.98,seed));
  if(vSpecies==4.) autumn=mix(vec3(.81,.94,.86),vec3(.97,1.02,.88),seed);
  if(cover) autumn=mix(vec3(1.),autumn,.30);
  float side=abs(dot(vNormal,uSun.xz));
  float top=smoothstep(.03,.92,vUv.y);
  vec3 lit=vec3(.57)+uSky*(.19+.10*top)+uSunColor*(.11+.14*side+.09*top);
  vec3 c=t.rgb*autumn*uTreeTone*lit*(.90+.14*fract(vPhase*3.137));
  c*=mix(cover?.80:.74,1.,smoothstep(0.,.28,vUv.y));
  float back=smoothstep(.1,.85,dot(normalize(vView),uSun));
  float rim=smoothstep(.56,.97,vUv.y)*(.38+.62*back);
  c*=mix(vec3(1.)+(.11*rim)*vec3(1.,.55,.16),vec3(.92,.96,1.),uIsNight);
  float fog=1.-exp(-max(0.,dist-28.)*uFogDensity);
  fragColor=vec4(toLinear(mix(c,uHaze,fog)),alpha);
}`;

const FOREST_BELT_VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aShade; // crown height fraction, local colour variation
uniform float uOrigin;
out vec2 vShade;
out vec3 vView;
`+PERSPECTIVE+`
void main(){
  vec3 p=aPos-vec3(uOrigin,0.,0.);
  gl_Position=projectPoint(p); vView=p-uEye; vShade=aShade;
}`;
const FOREST_BELT_FS=`#version 300 es
precision highp float;
out vec4 fragColor;
`+LINEAR_COLOR+`
uniform vec3 uHaze,uSun,uSunColor,uSky,uTreeTone;
uniform float uFogDensity;
in vec2 vShade;
in vec3 vView;
void main(){
  vec3 canopy=mix(vec3(.20,.26,.21),vec3(.38,.39,.25),vShade.y)*uTreeTone;
  float crown=smoothstep(.04,.96,vShade.x);
  vec3 lit=.58+.27*uSky+uSunColor*(.10+.10*crown*abs(uSun.z));
  float fog=1.-(.86-.035*crown)*exp(-length(vView)*uFogDensity);
  fragColor=vec4(toLinear(mix(canopy*lit*(.88+.12*crown),uHaze,fog)),1.);
}`;

function vegetationHash(n){
  const s=Math.sin(n*12.9898+78.233)*43758.5453;
  return s-Math.floor(s);
}

function vegetationSmooth(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

function vegetationNoise(x,y){
  const ix=Math.floor(x), iy=Math.floor(y);
  const fx=vegetationSmooth(0,1,x-ix), fy=vegetationSmooth(0,1,y-iy);
  const n=ix+iy*7919;
  const a=vegetationHash(n), b=vegetationHash(n+7919);
  return (a+(vegetationHash(n+1)-a)*fx)*(1-fy)+(b+(vegetationHash(n+7920)-b)*fx)*fy;
}

function vegetationTrees(waterY){
  const trees=[], singles=[0,1,2,4,6];
  for(const tree of WORLD_API.collectTrees()){
    const [x,y,z,w,h,species,phase]=tree;
    if(Math.abs(z)>400 || species===7) continue;
    if(w<=20 && species!==3 && species!==5){
      trees.push(tree);
      continue;
    }
    const count=Math.max(2,Math.ceil(w/11)), spacing=w/count;
    for(let i=0;i<count;i++){
      const seed=x*.71+z*.19+phase+i*29;
      const xx=x+(i+.5-count*.5+(vegetationHash(seed)-.5)*.54)*spacing;
      const zz=z+(vegetationHash(seed+1)-.5)*8;
      const ground=WORLD_API.heightAt(xx,zz);
      if(ground<=waterY || Math.abs(zz)>400) continue;
      const id=singles[Math.floor(vegetationHash(seed+2)*singles.length)];
      trees.push([xx,ground,zz,9+7*vegetationHash(seed+3),
        Math.min(29,Math.max(10,h))*(.83+.29*vegetationHash(seed+4)),
        id,vegetationHash(seed+5)*6.283185]);
    }
  }
  return trees;
}

function vegetationGroundCover(trees,waterY){
  const cover=[], hash=vegetationHash;
  const {heightAt,overlaps,trackLane,bores}=WORLD_API;
  const inBore=x=>bores.some(([start,end])=>x>=start-14 && x<=end+14);
  // Min width, width variation, min height, height variation (metres).
  const sizes={3:[1.3,1.1,1.4,1.1],5:[1.4,1.2,.9,.85],7:[1.1,1.1,1,.85]};
  function plant(x,z,species,seed){
    const y=heightAt(x,z), reed=species===3;
    const [width,dw,height,dh]=sizes[species];
    const w=width+dw*hash(seed+1);
    const shoulder=z< -7 && z> -21 && !reed && Math.abs(x-784)>123;
    const tip=shoulder && hash(seed+8)>.74?.32+.27*hash(seed+9):0;
    const h=height+dh*hash(seed+2)+tip;
    if(inBore(x) || overlaps(x,z,w*.5) || Math.abs(z)<5.6 ||
       Math.abs(z-trackLane(x,Math.sign(z)))<1.4+w*.5) return;
    if(y<waterY+(reed?-.12:.35) || (reed && y>waterY+.60)) return;
    cover.push([x,y,z,w,h,species,hash(seed+3)*2*Math.PI]);
  }

  for(const side of [-1,1]){
    for(let station=-525;station<3510;station+=side<0?16:47){
      const seed=station+side*137, density=vegetationNoise(station/48,side*5);
      if(inBore(station) || density<.24)continue;
      const cx=station+8*hash(seed), d=8.5+10.5*hash(seed+1);
      const extra=side<0 && Math.abs(station-784)>137 && density>.45?2:0;
      const count=Math.floor(2+7*density)+extra, shrubChance=hash(seed+2)<.30?.82:.18;
      for(let j=0;j<count;j++){
        const k=seed+j*53;
        const x=cx+(hash(k+4)-.5)*10,z=side*(d+(hash(k+5)-.5)*5.6);
        plant(x,z,hash(k+6)<shrubChance?5:7,k);
      }
    }
  }

  // Enter land from open water: the first rising edge is the front of a
  // spit where one exists, or the exposed outer shore in the next inlet.
  for(let station=455;station<1090;station+=9){
    const cx=station+hash(station+14)*5;
    let d=91;
    while(d<278 && heightAt(cx,-d)>=waterY)d+=3;
    while(d<278 && heightAt(cx,-d)<waterY)d+=3;
    if(d>=278)continue;
    for(let j=0;j<7;j++){
      const k=station*17+j*31, x=cx+(hash(k)-.5)*10;
      const dry=hash(k+1)<.18, level=waterY+(dry?.63+.54*hash(k+2):-.10+.59*hash(k+2));
      let wet=d-11,land=d+5;
      if(heightAt(x,-wet)>=level || heightAt(x,-land)<level)continue;
      for(let i=0;i<9;i++){
        const mid=(wet+land)*.5;
        if(heightAt(x,-mid)<level)wet=mid;else land=mid;
      }
      let visible=true;
      for(let depth=4;depth<land;depth+=4){
        if(heightAt(x,-depth)>1.385+(level-1.385)*depth/land){visible=false;break;}
      }
      if(visible)plant(x,-land,dry?(hash(k+3)<.52?5:7):3,k);
    }
  }

  for(const [x,,z,,,species,phase] of trees){
    if(Math.abs(z)>=42 || inBore(x))continue;
    const seed=x*.79+z*3+phase*19+species;
    if(hash(seed)>.35)continue;
    const count=hash(seed+1)<.42?2:1;
    for(let i=0;i<count;i++){
      const k=seed+i*17, angle=hash(k+2)*2*Math.PI, r=.9+1.45*hash(k+3);
      plant(x+r*Math.cos(angle),z+r*Math.sin(angle),hash(k+4)<.68?5:7,k);
    }
  }
  return cover;
}

function vegetationChunks(gl,trees){
  const quad=[0,0,1,0,0,1,0,1,1,0,1,1];
  const corners=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,corners);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([...quad,...quad]),gl.STATIC_DRAW);
  const groups=new Map();
  for(const tree of trees){
    const [x,,z,,,species]=tree;
    const near=Math.abs(z)<=45 || species===3 || species===5 || species===7;
    const key=[Math.floor(x/64),Math.floor(z/64),near].join('/');
    if(!groups.has(key)) groups.set(key,{near,rows:[]});
    groups.get(key).rows.push(tree);
  }
  const chunks=[];
  for(const {rows,near} of groups.values()){
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity,half=0;
    const values=new Float32Array(rows.length*7);
    rows.forEach((tree,i)=>{
      const [x,y,z,w,h]=tree;
      values.set(tree,i*7);
      x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y+h);
      z0=Math.min(z0,z); z1=Math.max(z1,z); half=Math.max(half,w/2);
    });
    const vao=gl.createVertexArray(), buffer=gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,values,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);
    gl.vertexAttribDivisor(0,1); gl.vertexAttribDivisor(1,1);
    gl.bindBuffer(gl.ARRAY_BUFFER,corners);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2,2,gl.FLOAT,false,8,0);
    chunks.push({vao,near,count:rows.length,x:(x0+x1)/2,y:(y0+y1)/2,z:(z0+z1)/2,
      radius:Math.hypot(x1-x0,y1-y0,z1-z0)/2+half+16});
  }
  return chunks;
}

function vegetationVisible(chunk,frame){
  const {eye,r,u,f}=frame.camera;
  const x=chunk.x-frame.travel-eye[0], y=chunk.y-eye[1], z=chunk.z-eye[2];
  const dot=axis=>x*axis[0]+y*axis[1]+z*axis[2];
  const depth=dot(f), radius=chunk.radius;
  const side=dot(r), up=dot(u);
  const lx=frame.lens[0]*(1-Math.sign(side)*frame.shift[0]);
  const ly=frame.lens[1]*(1-Math.sign(up)*frame.shift[1]);
  return depth+radius>=1.5 && depth-radius<=2600 &&
    Math.abs(side)<=depth*lx+radius*Math.hypot(1,lx) &&
    Math.abs(up)<=depth*ly+radius*Math.hypot(1,ly);
}

function vegetationBelts(gl,waterY){
  const vertices=[];
  for(const side of [-1,1]) for(const depth of [430,620]){
    const seed=depth+side*79;
    function sample(x){
      const stand=vegetationNoise(x/83,seed), fold=vegetationNoise(x/181,seed+3);
      const z=side*(depth+48*(fold-.5)+14*Math.sin(x/69+seed));
      const ground=WORLD_API.heightAt(x,z);
      const crown=.70*vegetationNoise(x/10,seed+1)+.30*vegetationNoise(x/4,seed+2);
      const cover=vegetationSmooth(.23,.62,.73*stand+.27*fold);
      const room=Math.max(0,1.35+Math.abs(z)*FOOTHILL_SLOPE-ground);
      const height=Math.min(18,room)*cover*(.51+.24*stand+.25*crown);
      return {x,z,ground,top:ground+height,tone:.15+.45*stand+.33*crown};
    }
    function vertex(p,top){
      vertices.push(p.x,top?p.top:p.ground-4,p.z,top,p.tone);
    }
    let prev=sample(-650);
    for(let x=-650;x<3650;x+=14){
      const end=Math.min(3650,x+14);
      for(let j=1;j<=4;j++){
        const p=sample(x+(end-x)*j/4);
        if(prev.ground>waterY && p.ground>waterY && (prev.top>prev.ground || p.top>p.ground)){
          vertex(prev,0); vertex(p,0); vertex(prev,1);
          vertex(prev,1); vertex(p,0); vertex(p,1);
        }
        prev=p;
      }
    }
  }
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
  return {vao,count:vertices.length/5};
}

function vegetationKomorebi(gl,trees){
  const w=2048,h=64,metres=LOOP_LENGTH/w;
  const density=new Float32Array(w*h);
  // Oblique light from the main window. Project crowns in world metres before
  // sampling the floor from sill to aisle, so the texture scrolls with travel.
  const lightSlope=.22;
  for(const [x,,z,width,height,species] of trees){
    const distance=-z;
    if(distance<5 || distance>95 || species===7) continue;
    const reach=.30+.70*(1-vegetationSmooth(12,95,distance));
    const strength=reach*vegetationSmooth(1,9,height);
    const projected=x+lightSlope*(distance-PANE_Z);
    for(let j=0;j<h;j++){
      const aisle=(j+.5)/h;
      const centre=projected+aisle*lightSlope*3.1;
      const radius=width*(.55+.08*aisle)+1.5+distance*.024;
      const lo=Math.max(0,Math.ceil((centre-radius)/metres-.5));
      const hi=Math.min(w-1,Math.floor((centre+radius)/metres-.5));
      for(let i=lo;i<=hi;i++){
        const offset=((i+.5)*metres-centre)/radius;
        const falloff=1-offset*offset;
        density[j*w+i]+=strength*falloff*falloff;
      }
    }
  }
  const pixels=new Uint8Array(w*h*4);
  const clearings=[13.6,74,180].map(t=>t*TRAIN_SPEED);
  for(let i=0;i<w;i++){
    const x=(i+.5)*metres;
    let bore=0;
    for(const [entry,exit] of WORLD_API.bores)
      bore=Math.max(bore,vegetationSmooth(entry-7,entry+3,x)*(1-vegetationSmooth(exit-3,exit+7,x)));
    const openDistance=Math.min(...clearings.map(centre=>Math.abs(x-centre)));
    const canopyGain=.12+.88*vegetationSmooth(10,37,openDistance);
    for(let j=0;j<h;j++){
      const v=(j+.5)/h;
      const column=x+2.8*v;
      const warp=vegetationNoise(column/19,v*2.2);
      const leaves=.43*vegetationNoise(column/8+warp,v*3.2)+
                   .57*vegetationNoise(column/3.7,v*5.1+warp);
      const shadow=(1-Math.exp(-3.8*density[j*w+i]))*canopyGain;
      const direct=.98-shadow*(.06+.68*vegetationSmooth(.27,.73,leaves));
      const light=direct*(1-bore)+.035*bore;
      const k=4*(j*w+i);
      pixels[k]=pixels[k+1]=pixels[k+2]=Math.round(light*255);
      pixels[k+3]=255;
    }
  }
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  return texture;
}

registerModule({
  id:'vegetation', order:30,
  init(gl,ctx){
    this.gl=gl;
    this.shader=compileProgram(gl,TREE_VS,TREE_FS);
    this.beltShader=compileProgram(gl,FOREST_BELT_VS,FOREST_BELT_FS);
    this.atlas=createAlphaCoverageTexture(gl,makeTreeAtlas());
    const waterY=WORLD_API.waterLevel ?? -14;
    const trees=vegetationTrees(waterY);
    this.komorebi=vegetationKomorebi(gl,trees);
    const cover=vegetationGroundCover(trees,waterY);
    const plants=trees.concat(cover);
    this.chunks=vegetationChunks(gl,plants);
    this.belts=vegetationBelts(gl,waterY);
    const near=plants.reduce((n,plant)=>n+Number(Math.abs(plant[2])<=45),0);
    this.stats={nearInstances:near,midInstances:plants.length-near,groundCover:cover.length,farInstances:0,
      chunks:this.chunks.length,beltTriangles:this.belts.count/3};
    console.info('[vegetation]',this.stats);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER,null);
  },
  update(frame){frame.tex.komorebi=this.komorebi;},
  draw(passId,frame){
    if(passId!=='exterior') return;
    const gl=this.gl, light=frame.light;
    const uniforms={...cameraUniforms(frame,1.5),uOrigin:frame.travel,uTreeTone:frame.sky.tree,
      uSun:light.sunDir,uSunColor:light.sunColor,uSky:light.skyUp,uHaze:light.fogColor,
      uFogDensity:light.fogDensity};
    const cull=gl.isEnabled(gl.CULL_FACE);
    const coverage=gl.isEnabled(gl.SAMPLE_ALPHA_TO_COVERAGE);
    try{
      gl.disable(gl.CULL_FACE);
      useProgram(gl,this.beltShader,uniforms);
      gl.bindVertexArray(this.belts.vao);
      gl.drawArrays(gl.TRIANGLES,0,this.belts.count);
      useProgram(gl,this.shader,{...uniforms,uTrees:this.atlas,uClock:frame.t,uIsNight:light.isNight?1:0});
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      for(const chunk of this.chunks){
        if(!vegetationVisible(chunk,frame)) continue;
        gl.bindVertexArray(chunk.vao);
        gl.drawArraysInstanced(gl.TRIANGLES,0,chunk.near?12:6,chunk.count);
      }
    }finally{
      gl.bindVertexArray(null);
      if(!coverage)gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      if(cull)gl.enable(gl.CULL_FACE);
    }
  }
});
