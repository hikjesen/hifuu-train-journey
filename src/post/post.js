const EXTERIOR_POST_FS=`#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uExterior;
void main(){fragColor=vec4(texture(uExterior,vUv).rgb,1.);}`;

const FINAL_POST_FS=`#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene;
uniform float uExposure;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 p=vUv*2.-1.;
  vec3 color=texture(uScene,vUv).rgb*uExposure*(1.-.032*dot(p,p));
  fragColor=vec4(pow(aces(color),vec3(1./2.2)),1.);
}`;

registerModule({
  id:'post', order:60,
  init(gl,ctx) {
    this.gl=gl; this.targets=ctx.targets;
    this.exterior=compileProgram(gl,SCREEN_VS,EXTERIOR_POST_FS);
    this.final=compileProgram(gl,SCREEN_VS,FINAL_POST_FS);
  },
  update(frame) {},
  draw(passId,frame) {
    if(passId==='exterior_post')useProgram(this.gl,this.exterior,{uExterior:frame.tex.exteriorColor});
    else if(passId==='final_post')useProgram(this.gl,this.final,{uScene:frame.tex.sceneColor,uExposure:frame.light.exposure});
    else return;
    this.targets.triangle();
  }
});
