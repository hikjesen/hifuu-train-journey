const EXTERIOR_POST_FS=`#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform highp sampler2D uExterior,uExteriorDepth,uSkyPanorama;
uniform vec3 uFogColor,uSun,uMieColor;
uniform float uAerialDensity,uMistDensity,uMistFloor,uMistHeight,uMieStrength,uCover;
`+LINEAR_COLOR+PERSPECTIVE+MOUNTAIN_PROJECTION+`
void main(){
  vec4 scene=texture(uExterior,vUv);
  float d=texture(uExteriorDepth,vUv).r;
  if(d>=.99999){fragColor=scene;return;}
  const float farPlane=2600.;
  float z=(2.*uNear*farPlane)/(farPlane+uNear-(2.*d-1.)*(farPlane-uNear));
  vec2 s=(2.*vUv-1.-uShift)*uLens;
  vec3 offset=z*(uForward+s.x*uRight+s.y*uUp);
  float bank=abs(uEye.z+offset.z);
  if(uCover>=1. && bank<=380.){fragColor=scene;return;}
  float dist=length(offset), worldY=uEye.y+offset.y;
  vec3 ray=offset/dist;
  float mist=exp(-max(worldY-uMistFloor,0.)/uMistHeight);
  float fog=(1.-exp(-dist*(uAerialDensity+uMistDensity*mist)))*(1.-uCover);
  float azimuth=fract(.5+atan(ray.x,-ray.z)/6.28318530718);
  vec3 horizon=toLinear(textureLod(uSkyPanorama,vec2(azimuth,.515),0.).rgb);
  vec3 air=mix(horizon,toLinear(uFogColor),.47);
  air+=uMieColor*uMieStrength*pow(max(dot(ray,uSun),0.),14.);
  vec3 color=mix(scene.rgb,air,fog);
  // Use cross-track distance so looking along a nearby field or a tunnel
  // never replaces it with the mountains. The mesh ends beyond 940 m.
  if(bank>380.){
    float crest=smoothstep(-.008,.030,offset.y/bank);
    float edge=smoothstep(380.,900.,bank);
    float join=edge+(1.-edge)*.78*crest*smoothstep(380.,475.,bank);
    vec2 uv=mountainUV(ray);
    vec3 foot=toLinear(textureLod(uSkyPanorama,vec2(uv.x,1.-uv.y),0.).rgb);
    color=mix(color,foot,join);
  }
  fragColor=vec4(color,scene.a);
}`;

const BLOOM_EXTRACT_FS=`#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform highp sampler2D uScene;
uniform float uThreshold;
vec3 highlight(vec2 uv){
  vec3 color=texture(uScene,uv).rgb;
  float brightness=dot(color,vec3(.2126,.7152,.0722));
  float knee=.16*uThreshold;
  float soft=clamp(brightness-uThreshold+knee,0.,2.*knee);
  float excess=max(brightness-uThreshold,soft*soft/(4.*knee));
  return color*(excess/max(brightness,.0001));
}
void main(){
  // Each bilinear tap covers a 2x2 footprint. Threshold before averaging.
  vec2 px=1./vec2(textureSize(uScene,0));
  vec3 sum=highlight(vUv+vec2(-px.x,-px.y))+highlight(vUv+vec2(px.x,-px.y))
          +highlight(vUv+vec2(-px.x,px.y))+highlight(vUv+px);
  fragColor=vec4(sum*.25,1.);
}`;

const BLOOM_BLUR_FS=`#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform highp sampler2D uSource;
uniform vec2 uStep;
void main(){
  // Nine Gaussian weights combined into five bilinear taps.
  vec3 color=.227027*texture(uSource,vUv).rgb;
  color+=.316216*(texture(uSource,vUv-1.384615*uStep).rgb+texture(uSource,vUv+1.384615*uStep).rgb);
  color+=.070270*(texture(uSource,vUv-3.230769*uStep).rgb+texture(uSource,vUv+3.230769*uStep).rgb);
  fragColor=vec4(color,1.);
}`;

const FINAL_POST_FS=`#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform highp sampler2D uScene,uBloom;
uniform vec3 uLift,uGamma,uGain;
uniform float uExposure,uBloomIntensity,uSat,uClock;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec3 hdr=texture(uScene,vUv).rgb+texture(uBloom,vUv).rgb*uBloomIntensity;
  vec3 color=aces(max(hdr*uExposure,vec3(0.)));
  color=pow(max(color+uLift*(1.-color),vec3(0.)),1./uGamma)*uGain;
  float luma=dot(color,vec3(.2126,.7152,.0722));
  color=mix(vec3(luma),color,uSat);
  vec2 p=2.*vUv-1.;
  color*=1.-.055*smoothstep(.25,2.,dot(p,p));
  vec2 pixel=gl_FragCoord.xy+vec2(37.,17.)*mod(floor(uClock*24.),251.);
  float grain=fract(52.9829189*fract(dot(pixel,vec2(.06711056,.00583715))))-.5;
  color+=.007*grain*sqrt(clamp(luma,0.,1.));
  fragColor=vec4(pow(clamp(color,0.,1.),vec3(1./2.2)),1.);
}`;

function createBloomTarget(gl){
  const texture=gl.createTexture(), fbo=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return {texture,fbo};
}

registerModule({
  id:'post', order:60,
  init(gl,ctx) {
    this.gl=gl; this.targets=ctx.targets;
    this.exterior=compileProgram(gl,SCREEN_VS,EXTERIOR_POST_FS);
    this.extract=compileProgram(gl,SCREEN_VS,BLOOM_EXTRACT_FS);
    this.blur=compileProgram(gl,SCREEN_VS,BLOOM_BLUR_FS);
    this.final=compileProgram(gl,SCREEN_VS,FINAL_POST_FS);
    this.bloomA=createBloomTarget(gl);
    this.bloomB=createBloomTarget(gl);
  },
  resizeBloom(frame) {
    const {gl}=this, width=Math.max(1,Math.ceil(frame.width/4)), height=Math.max(1,Math.ceil(frame.height/4));
    // RenderTargets can fall back to RGBA8 on its first multisample allocation.
    const hdr=this.targets.hdr;
    if(width===this.bloomWidth && height===this.bloomHeight && hdr===this.bloomHDR)return;
    for(const {texture,fbo} of [this.bloomA,this.bloomB]){
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,hdr?gl.RGBA16F:gl.RGBA8,width,height,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Bloom framebuffer incomplete');
    }
    this.bloomWidth=width; this.bloomHeight=height; this.bloomHDR=hdr;
  },
  update(frame) {},
  draw(passId,frame) {
    const {gl,targets}=this, {light,tex}=frame;
    if(passId==='exterior_post'){
      useProgram(gl,this.exterior,{...cameraUniforms(frame,1.5),uExterior:tex.exteriorColor,
        uExteriorDepth:tex.exteriorDepth,uSkyPanorama:tex.skyPanorama,uFogColor:light.fogColor,
        uSun:light.sunDir,uMieColor:light.mieColor,uMieStrength:light.mieStrength,
        uAerialDensity:light.aerialDensity,uMistDensity:light.mistDensity,
        uMistFloor:light.mistFloor,uMistHeight:light.mistHeight,uCover:frame.cover,uTravel:frame.travel});
      targets.triangle();
      return;
    }
    if(passId!=='final_post')return;
    this.resizeBloom(frame);
    const {bloomA,bloomB,bloomWidth,bloomHeight}=this;
    gl.viewport(0,0,bloomWidth,bloomHeight);
    gl.bindFramebuffer(gl.FRAMEBUFFER,bloomA.fbo);
    useProgram(gl,this.extract,{uScene:tex.sceneColor,uThreshold:light.bloomThreshold});
    targets.triangle();
    gl.bindFramebuffer(gl.FRAMEBUFFER,bloomB.fbo);
    useProgram(gl,this.blur,{uSource:bloomA.texture,uStep:[1/bloomWidth,0]});
    targets.triangle();
    gl.bindFramebuffer(gl.FRAMEBUFFER,bloomA.fbo);
    useProgram(gl,this.blur,{uSource:bloomB.texture,uStep:[0,1/bloomHeight]});
    targets.triangle();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,frame.width,frame.height);
    const {lift,gamma,gain,sat}=light.grade;
    useProgram(gl,this.final,{uScene:tex.sceneColor,uBloom:bloomA.texture,uBloomIntensity:light.bloomIntensity,
      uExposure:light.exposure,uLift:lift,uGamma:gamma,uGain:gain,uSat:sat,uClock:frame.t});
    targets.triangle();
  }
});
