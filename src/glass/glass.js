const GLASS_VS=`#version 300 es
precision highp float;
out vec3 hit;
`+PERSPECTIVE+`
void main(){
  int corners[6]=int[6](0,1,2,0,2,3);
  int i=corners[gl_VertexID];
  hit=vec3(i==0||i==3?${WINDOW_RECT.xMin}:${WINDOW_RECT.xMax},
           i<2?${WINDOW_RECT.yMin}:${WINDOW_RECT.yMax},${WINDOW_RECT.z});
  gl_Position=projectPoint(hit);
}`;
const GLASS_FS=`#version 300 es
precision highp float;
in vec3 hit;
out vec4 fragColor;
uniform vec3 uEye,uSun;
uniform sampler2D uPeople,uGrain;
uniform float uMirrorGain;
`+LINEAR_COLOR+`
void main(){
  vec3 ray=normalize(hit-uEye);
  float fresnel=.04+.96*pow(1.-abs(ray.z),5.);
  vec2 atImage=uEye.xy+ray.xy*((${COMPANION_IMAGE_Z}-uEye.z)/ray.z);
  vec2 uv=(atImage-vec2(${COMPANIONS.left},${COMPANIONS.bottom}))/vec2(${COMPANIONS.width},${COMPANIONS.height});
  vec4 people=texture(uPeople,uv);
  float silhouette=people.a*float(all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.))));
  float mirror=uMirrorGain*silhouette*(.24+fresnel)*${COMPANIONS.strength};
  float grain=texelFetch(uGrain,ivec2(gl_FragCoord.xy)%textureSize(uGrain,0),0).b;
  float dust=smoothstep(.985,1.,grain)*pow(max(dot(ray,uSun),0.),5.)*.006;
  // Premultiplied transmission loss and light reflected at the glass surface.
  fragColor=vec4(toLinear(people.rgb)*mirror+vec3(.9,.79,.65)*dust,mirror+fresnel*.22+dust);
}`;

registerModule({
  id:'glass', order:50,
  init(gl,ctx) {
    this.gl=gl; this.vao=ctx.targets.fullscreenVAO;
    this.shader=compileProgram(gl,GLASS_VS,GLASS_FS);
    this.people=createTexture2D(gl,makeCompanionReflection());
  },
  update(frame) {},
  draw(passId,frame) {
    if(passId!=='glass')return;
    const {gl}=this;
    const tunnel=smooth(COMPANIONS.coverStart,COMPANIONS.coverFull,frame.cover);
    useProgram(gl,this.shader,{...cameraUniforms(frame,.06),uPeople:this.people,uGrain:frame.tex.grain,
      uSun:frame.light.sunDir,uMirrorGain:Math.max(tunnel,frame.light.isNight?.55:0)});
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES,0,6);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }
});
