const CABIN_VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec3 aColor;
layout(location=3) in vec2 aUv;
layout(location=4) in float aMat;
layout(location=5) in float aAo;
out vec3 vPos,vNorm,vColor;
out vec2 vUv;
out float vAo;
flat out float vMat;
`+PERSPECTIVE+`
void main(){
  vPos=aPos; vNorm=aNorm; vColor=aColor; vUv=aUv; vMat=aMat; vAo=aAo;
  gl_Position=projectPoint(aPos);
}`;

const CABIN_FS=`#version 300 es
precision highp float;
in vec3 vPos,vNorm,vColor;
in vec2 vUv;
in float vAo;
flat in float vMat;
out vec4 fragColor;
uniform vec3 uEye,uSun,uDirect,uSkyUp,uSkyDown;
uniform float uTravel,uCabinLight,uIsNight;
uniform sampler2D uGrain,uKomorebi,uLabels;
`+LINEAR_COLOR+`
float aperture(vec3 p,vec3 sun){
  float side=sign(sun.z);
  float t=(1.52*side-p.z)/max(abs(sun.z),.001)*side;
  vec2 hit=p.xy+t*sun.xy;
  float bay=round(hit.x/2.46);
  vec2 q=abs(hit-vec2(2.46*bay,1.50))-vec2(1.034,.530);
  float edge=length(max(q,0.))+min(max(q.x,q.y),0.)-.071;
  float penumbra=.009+.023*max(t,0.);
  return (1.-smoothstep(-penumbra,penumbra,edge))*step(abs(bay),3.)*
         smoothstep(.015,.12,abs(sun.z))*step(0.,t);
}

// Each lamp fades to zero at the next fixture. Only the two flanking bulbs contribute.
void lamp(float bay,vec3 p,vec3 n,vec3 view,float gloss,inout float diffuse,inout float shine){
  vec3 delta=vec3(bay*2.46+.20,2.47,0.)-p;
  float d2=dot(delta,delta);
  vec3 l=delta*inversesqrt(max(.0001,d2));
  float power=step(abs(bay),3.)*(1.-smoothstep(.48,2.46,abs(delta.x)))/(.48+d2);
  diffuse+=power*(.16+.84*max(0.,dot(n,l)));
  shine+=power*pow(max(0.,dot(n,normalize(view+l))),gloss);
}

void main(){
  if(vMat==21.){
    vec2 a=abs(vUv);
    float edge=pow(a.x,4.)+pow(a.y,4.);
    fragColor=vec4(vec3(1.-vAo*(1.-smoothstep(.16,1.,edge))),1.);
    return;
  }
  vec3 p=vPos,view=normalize(uEye-p),n=normalize(vNorm);
  if(dot(n,view)<0.)n=-n;
  float nv=clamp(dot(n,view),0.,1.),rim=1.-nv;
  vec2 uv=abs(n.x)>.65?p.zy:(abs(n.y)>.65?p.xz:p.xy);
  vec3 color=vColor;
  float m=vMat,gloss=32.,coat=0.;
  bool metal=m==2.,cloth=m==3.,matte=m==7.||m==9.||m==20.;
  if(m==1.){
    vec3 grain=texture(uGrain,uv*vec2(.43,2.8)).rgb;
    float pore=texture(uGrain,uv*vec2(.73,8.6)+grain.r*.017).g;
    color*=.81+.21*grain.g+.17*pore;
    gloss=mix(32.,88.,pore); coat=.12;
  }else if(metal){
    color*=.94+.09*texture(uGrain,uv*vec2(1.4,12.)).b;
    gloss=124.;
  }else if(cloth){
    color*=.87+.21*texture(uGrain,uv*3.7).b;
  }else if(m==8.){
    color*=.74+.37*texture(uGrain,p.xz*1.9).b;
  }else if(m==9.){
    color*=.92+.15*texture(uGrain,uv*vec2(15.,1.)).g;
  }else if(m==20.){
    color=texture(uLabels,vUv).rgb;
  }else if(m==4.||m==5.){
    coat=m==4.?.08:.018;
  }
  vec3 albedo=toLinear(color);
  float day=clamp(uCabinLight,0.,1.);
  float lamps=(1.-smoothstep(.08,.96,day))*mix(.86,1.,uIsNight);
  float reach=exp(-.62*max(0.,p.z+1.52));
  vec3 sky=uSkyUp*vec3(.88,.98,1.10);
  vec3 bounce=uSkyDown*vec3(1.10,.79,.56);
  float toward=clamp(.46+.36*n.y-.31*n.z,0.,1.);
  vec3 ambient=mix(bounce,sky,reach*toward)*(.52+.44*reach);
  ambient=ambient*(.22+.78*day)+vec3(.083,.049,.028)*lamps;

  vec2 komoUv = vec2(fract((uTravel + p.x) / 3024.0), clamp((p.z + 1.52) / 3.04, 0.0, 1.0));
  float komo = texture(uKomorebi, komoUv).r;
  vec3 sun=normalize(uSun);
  float beam=day*aperture(p,sun)*komo*mix(.65,1.,reach);
  vec3 direct=uDirect*beam;
  float lampDiffuse=0.,lampShine=0.;
  if(lamps>.001){
    float bay=floor((p.x-.20)/2.46);
    lamp(bay,p,n,view,gloss,lampDiffuse,lampShine);
    lamp(bay+1.,p,n,view,gloss,lampDiffuse,lampShine);
  }
  vec3 bulb=vec3(1.65,.95,.49)*lamps;
  vec3 diffuse=ambient*vAo+(direct*max(dot(n,sun),0.)+bulb*lampDiffuse)*mix(.72,1.,vAo);
  if(matte)diffuse=mix(diffuse,ambient*vAo,.19);
  vec3 lit=albedo*diffuse;
  if(coat>0.||metal){
    vec3 reflected=reflect(-view,n);
    float cool=reach*smoothstep(-.40,.85,-reflected.z+.30*reflected.y);
    vec3 env=mix(bounce,sky,cool)*day+bulb*.15;
    vec3 spec=direct*pow(max(dot(n,normalize(view+sun)),0.),gloss)+bulb*lampShine;
    float fresnel=pow(rim,5.);
    if(metal){
      vec3 tint=mix(albedo,vec3(1.),.10+.64*fresnel);
      lit=lit*.26+tint*(env*(.32+.54*cool)*vAo+spec*1.7);
    }else{
      lit+=coat*(.24+.76*fresnel)*env*vAo+coat*spec;
    }
  }else if(cloth){
    lit+=sqrt(albedo)*pow(1.0-nv,3.0)*(.24*ambient+.085*(direct+bulb*lampDiffuse))*vAo;
  }else if(m==6.){
    lit+=vec3(2.45,1.65,.88)*lamps;
  }
  fragColor=vec4(lit,1.);
}`;

// Bake a 10 cm local occlusion field once. Rasterizing just the inflated furniture
// bounds keeps the per-vertex pass independent of the number of seats and props.
function cabinAoBuffers(parts,occluders) {
  const nx=181,ny=31,nz=35,plane=nx*ny,field=new Float32Array(plane*nz);
  for(let k=0;k<nz;k++){
    const z=Math.abs((k-17)*.1);
    const roof=2.582-.225*(z/1.52)**3;
    for(let j=0;j<ny;j++){
      const y=(j-2)*.1;
      const floorShade=.19*Math.max(0,1-Math.abs(y)/.46);
      const roofShade=.13*Math.max(0,1-Math.abs(roof-y)/.34);
      const wallShade=.20*Math.max(0,1-Math.abs(1.47-z)/.43);
      const opening=Math.min(1,Math.max(0,Math.min(y-.899,2.101-y)/.18));
      const row=k*plane+j*nx;
      for(let i=0;i<nx;i++){
        const x=(i-90)*.1,bay=Math.round(x/2.46);
        const clear=Math.min(1,Math.max(0,(1.105-Math.abs(x-bay*2.46))/.17));
        field[row+i]=1-floorShade-roofShade-wallShade*(1-opening*clear);
      }
    }
  }
  for(const [x0,y0,z0,x1,y1,z1] of occluders){
    const radius=.26, start=Math.max(0,Math.floor((x0-radius)*10)+90);
    const end=Math.min(nx-1,Math.ceil((x1+radius)*10)+90);
    for(let k=Math.max(0,Math.floor((z0-radius)*10)+17);k<=Math.min(nz-1,Math.ceil((z1+radius)*10)+17);k++){
      const z=(k-17)*.1,dz=Math.max(0,z0-z,z-z1);
      for(let j=Math.max(0,Math.floor((y0-radius)*10)+2);j<=Math.min(ny-1,Math.ceil((y1+radius)*10)+2);j++){
        const y=(j-2)*.1,dy=Math.max(0,y0-y,y-y1),row=k*plane+j*nx;
        for(let i=start;i<=end;i++){
          const x=(i-90)*.1,dx=Math.max(0,x0-x,x-x1);
          const weight=Math.max(0,1-(dx*dx+dy*dy+dz*dz)/(radius*radius));
          field[row+i]-=.20*weight*weight;
        }
      }
    }
  }
  const buffers=[];
  for(const {values} of parts.values()){
    const ao=new Float32Array(values.length/12);
    for(let v=0,i=0;v<ao.length;v++,i+=12){
      const x=clamp(values[i]*10+90,0,nx-1.001),y=clamp(values[i+1]*10+2,0,ny-1.001),z=clamp(values[i+2]*10+17,0,nz-1.001);
      const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
      const a=x-ix,b=y-iy,c=z-iz,lo=ix+nx*iy+plane*iz,hi=lo+plane;
      const w00=(1-a)*(1-b),w10=a*(1-b),w01=(1-a)*b,w11=a*b;
      const near=field[lo]*w00+field[lo+1]*w10+field[lo+nx]*w01+field[lo+nx+1]*w11;
      const far=field[hi]*w00+field[hi+1]*w10+field[hi+nx]*w01+field[hi+nx+1]*w11;
      ao[v]=Math.max(.35,near+c*(far-near));
    }
    buffers.push(ao);
  }
  return buffers;
}

registerModule({
  id:'cabin', order:40,
  init(gl) {
    this.gl=gl;
    this.shader=compileProgram(gl,CABIN_VS,CABIN_FS);
    const labels=new LabelSheet(),room=new Geometry(labels);
    const {occluders,shadowVertices}=buildCarriage(room);
    const ao=cabinAoBuffers(room.parts,occluders);
    this.labels=createTexture2D(gl,labels.canvas,{aniso:true});
    this.parts=createMeshBuffers(gl,room.parts,12,0);
    this.parts.forEach(({vao},index)=>{
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,ao[index],gl.STATIC_DRAW);
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5,1,gl.FLOAT,false,4,0);
    });
    this.shadowVao=gl.createVertexArray();
    this.shadowCount=shadowVertices.length/7;
    gl.bindVertexArray(this.shadowVao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(shadowVertices),gl.STATIC_DRAW);
    for(const [attribute,size,offset] of [[0,3,0],[3,2,3],[5,1,5],[4,1,6]]){
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute,size,gl.FLOAT,false,28,offset*4);
    }
    gl.bindVertexArray(null);
  },
  update(frame) {},
  draw(passId,frame) {
    if(passId!=='cabin')return;
    const {light,tex}=frame,gl=this.gl;
    useProgram(gl,this.shader,{...cameraUniforms(frame,.06),uSun:light.sunDir,
      uDirect:light.sunColor,uSkyUp:light.skyUp,uSkyDown:light.skyDown,uTravel:frame.travel,
      uCabinLight:light.cabinLight,uIsNight:light.isNight?1:0,
      uGrain:tex.grain,uLabels:this.labels,uKomorebi:tex.komorebi});
    drawMeshes(gl,this.parts,frame,false);
    const blending=gl.isEnabled(gl.BLEND),write=gl.getParameter(gl.DEPTH_WRITEMASK);
    const factors=[gl.BLEND_SRC_RGB,gl.BLEND_DST_RGB,gl.BLEND_SRC_ALPHA,gl.BLEND_DST_ALPHA]
      .map(key=>gl.getParameter(key));
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ZERO,gl.SRC_COLOR,gl.ZERO,gl.ONE);
    gl.depthMask(false);
    gl.bindVertexArray(this.shadowVao);
    gl.drawArrays(gl.TRIANGLES,0,this.shadowCount);
    gl.depthMask(write);
    gl.blendFuncSeparate(...factors);
    if(!blending)gl.disable(gl.BLEND);
  }
});
