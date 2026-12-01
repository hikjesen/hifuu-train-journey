const CABIN_FS=`#version 300 es
precision highp float;
out vec4 fragColor;
in vec3 vPos,vNorm,vColor;
in vec2 vUv;
uniform vec3 uEye,uSun;
uniform sampler2D uGrain;
in float vMat;
uniform sampler2D uKomorebi,uLabels;
uniform float uCabinLight;
uniform vec3 uDirect;
`+LINEAR_COLOR+`
vec4 grain(vec2 p){return texture(uGrain,p);}
void main(){
  vec3 p=vPos, view=normalize(uEye-p), n=normalize(vNorm);
  if(dot(n,view)<0.)n=-n;
  vec3 c=vColor;
  float m=vMat;
  float varnish=0., spec=0.;
  if(m>.5 && m<1.5){
    // The grain follows the longest joinery rather than the screen.
    vec2 uv=abs(n.x)>.65?p.zy:p.xy;
    if(abs(n.y)>.65)uv=p.xz;
    vec4 w=grain(uv*vec2(.43,2.8)), f=grain(uv*vec2(.73,8.6)+w.r*.017);
    c*=.84+.18*w.g+.19*f.g+.11*(w.b-.5);
    varnish=.17;
  }else if(m<2.5 && m>1.5){spec=.70;varnish=.44;c*=.94+.09*grain(p.xy*vec2(1.4,12.)+p.z).b;}
  else if(m<3.5 && m>2.5){
    vec2 uv=abs(n.x)>.55?p.zy:(abs(n.y)>.65?p.xz:p.xy);
    vec3 t=grain(uv*3.7).rgb;float fold=.93+.12*t.r;
    c*=fold*(.945+.105*t.b);varnish=.075;
  }else if(m>3.5 && m<4.5){c*=.95+.08*grain(p.xy*2.1+p.z).r;varnish=.09;}
  else if(m>4.5 && m<5.5){c*=.93+.10*grain(p.xy*7.+p.z).b;varnish=.08;}
  else if(m>7.5 && m<8.5){c*=.73+.39*grain(p.xz*1.9).b;}
  else if(m>8.5 && m<9.5){c*=.88+.22*grain(p.xy*vec2(15.,1.)+p.z).g;}
  else if(m>19.5){c=texture(uLabels,vUv).rgb;}
  vec3 sun=uSun;
  float d=dot(n,sun);
  float hemi=.79+.12*n.y+.11*max(-n.z,0.);
  float below=.77+.23*smoothstep(-.06,.94,p.y);
  float face=.83+.13*dot(n,normalize(vec3(-.42,.72,-.54)));
  float endShade=1.-.09*smoothstep(6.,8.6,abs(p.x));
  // Broad sky fill, warm reflected floor light and direct raking evening light.
  vec3 lit=c*hemi*face*below*endShade*vec3(1.03,.995,.975);
  float windowLight=exp(-.65*(p.z+1.52))*texture(uKomorebi,p.xz*.12).r;
  lit+=c*uDirect*max(0.,d)*windowLight;
  vec3 h=normalize(sun+view);
  lit+=vec3(.69,.48,.28)*pow(max(dot(h,n),0.),spec>.4?58.:27.)*(varnish+spec*.9);
  lit+=vec3(.35,.29,.23)*varnish*pow(1.-max(dot(n,view),0.),3.);
  vec3 night=c*vec3(.49,.325,.225)*(.77+.26*n.y)*(.78+.22*cos(p.x*2.55));
  if(m>5.5 && m<6.5){lit=c*1.06;night=c*vec3(1.07,.93,.75);}
  c=mix(night,lit,uCabinLight);
  fragColor=vec4(toLinear(c),1.);
}`;

registerModule({
  id:'cabin', order:40,
  init(gl) {
    this.gl=gl;
    this.shader=compileProgram(gl,MESH_VS,CABIN_FS);
    const labels=new LabelSheet(), room=new Geometry(labels);
    buildCarriage(room);
    this.labels=createTexture2D(gl,labels.canvas,{aniso:true});
    this.parts=createMeshBuffers(gl,room.parts,12,0);
  },
  update(frame) {},
  draw(passId,frame) {
    if(passId!=='cabin')return;
    const {light,tex}=frame;
    useProgram(this.gl,this.shader,{...cameraUniforms(frame,.06),uOrigin:0,uSun:light.sunDir,
      uDirect:light.sunColor,uCabinLight:light.cabinLight,uGrain:tex.grain,uLabels:this.labels,uKomorebi:tex.komorebi});
    drawMeshes(this.gl,this.parts,frame,false);
  }
});
