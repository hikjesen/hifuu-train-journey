const TREE_VS=`#version 300 es
precision highp float;layout(location=0) in vec3 aPos;layout(location=1) in vec4 aTree;layout(location=2) in vec2 aUv;
uniform float uOrigin;out vec2 vUv;out float vSpecies,vPhase,vDist;
`+PERSPECTIVE+`
void main(){vec3 base=aPos-vec3(uOrigin,0.,0.);
  vec2 lateral=base.xz-uEye.xz;vec2 right=normalize(vec2(-lateral.y,lateral.x)+vec2(.00001,0.));
  vec3 p=base+vec3(right.x,0.,right.y)*(aUv.x-.5)*aTree.x+vec3(0.,aUv.y*aTree.y,0.);
  gl_Position=projectPoint(p);vUv=aUv;vSpecies=aTree.z;vPhase=aTree.w;vDist=length(base-uEye);}
`;
const TREE_FS=`#version 300 es
precision highp float;
out vec4 fragColor;
`+LINEAR_COLOR+`uniform float uFogDensity;
uniform sampler2D uTrees;uniform vec3 uTreeTone,uHaze;in vec2 vUv;in float vSpecies,vPhase,vDist;
void main(){
  vec2 uv=mix(vec2(.002),vec2(.998),vUv);
  if(fract(vPhase*7.167)>.5)uv.x=1.-uv.x;
  uv=vec2((uv.x+mod(vSpecies,4.))*.25,(uv.y+1.-floor(vSpecies*.25))*.5);
  vec4 t=texture(uTrees,uv);
  float alpha=clamp((t.a-.34)/max(fwidth(t.a),.08)+.5,0.,1.);
  if(alpha<=0.)discard;
  float depthTone=.85+.16*vUv.y;
  vec3 c=t.rgb*depthTone*(.89+.17*fract(vPhase*3.137));
  float f=1.-exp(-max(0.,vDist-28.)*uFogDensity);
  c=mix(c*uTreeTone,uHaze,f*.90);
  fragColor=vec4(toLinear(c),alpha);
}`;

registerModule({
  id:'vegetation', order:30,
  init(gl,ctx) {
    this.gl=gl; this.komorebi=ctx.white;
    this.shader=compileProgram(gl,TREE_VS,TREE_FS);
    this.atlas=createTexture2D(gl,makeTreeAtlas(),{aniso:true});
    const geometry=new Geometry(null);
    for(const tree of WORLD_API.collectTrees())geometry.tree(...tree);
    this.trees=createMeshBuffers(gl,geometry.trees,9,65);
  },
  update(frame) { frame.tex.komorebi=this.komorebi; },
  draw(passId,frame) {
    if(passId!=='exterior')return;
    const {gl}=this;
    useProgram(gl,this.shader,{...cameraUniforms(frame,1.5),uOrigin:frame.travel,
      uTrees:this.atlas,uTreeTone:frame.sky.tree,uHaze:frame.light.fogColor,uFogDensity:frame.light.fogDensity});
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    drawMeshes(gl,this.trees,frame,true);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
});
