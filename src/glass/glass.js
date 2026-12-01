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
uniform sampler2D uPeople,uGrain,uExterior;
uniform float uMirrorGain,uInteriorLight,uSunlit;
`+LINEAR_COLOR+`
void main(){
  vec3 ray=normalize(hit-uEye);
  float fresnel=.04+.96*pow(1.-abs(ray.z),5.);
  vec2 atImage=uEye.xy+ray.xy*((${COMPANION_IMAGE_Z}-uEye.z)/ray.z);
  vec2 uv=(atImage-vec2(${COMPANIONS.left},${COMPANIONS.bottom}))/vec2(${COMPANIONS.width},${COMPANIONS.height});
  vec4 people=texture(uPeople,uv);
  float silhouette=people.a*float(all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.))));
  vec3 outside=texelFetch(uExterior,ivec2(gl_FragCoord.xy),0).rgb;
  float exteriorLight=dot(outside,vec3(.2126,.7152,.0722));
  float reflected=fresnel*uInteriorLight;
  float visibility=reflected/(reflected+(1.-fresnel)*exteriorLight+.008);
  float mirror=uMirrorGain*silhouette*visibility*${COMPANIONS.strength};
  float grain=texture(uGrain,hit.xy).b;
  float dust=uSunlit*smoothstep(.86,.99,grain)*pow(max(dot(ray,uSun),0.),8.)*.005;
  // Premultiplied transmission loss and light reflected at the glass surface.
  fragColor=vec4(toLinear(people.rgb)*mirror+vec3(.9,.79,.65)*dust,mirror+.024*fresnel+dust);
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
    const {light}=frame;
    useProgram(gl,this.shader,{...cameraUniforms(frame,.06),uPeople:this.people,uGrain:frame.tex.grain,
      uExterior:frame.tex.exteriorColor,uSun:light.sunDir,uSunlit:light.isNight?0:1-frame.cover,
      uInteriorLight:light.cabinLight*light.adapt,uMirrorGain:lerp(light.isNight?.14:.006,.90,tunnel)});
    const blend=gl.isEnabled(gl.BLEND), depthWrite=gl.getParameter(gl.DEPTH_WRITEMASK);
    const factors=[gl.BLEND_SRC_RGB,gl.BLEND_DST_RGB,gl.BLEND_SRC_ALPHA,gl.BLEND_DST_ALPHA].map(p=>gl.getParameter(p));
    const equations=[gl.getParameter(gl.BLEND_EQUATION_RGB),gl.getParameter(gl.BLEND_EQUATION_ALPHA)];
    try {
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.TRIANGLES,0,6);
    } finally {
      gl.blendFuncSeparate(...factors);
      gl.blendEquationSeparate(...equations);
      if(!blend)gl.disable(gl.BLEND);
      gl.depthMask(depthWrite);
    }
  }
});
