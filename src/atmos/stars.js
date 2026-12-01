const STAR_VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aDirection;
layout(location=1) in vec2 aPhotometry;
uniform float uPixelScale,uMaxPointSize,uClock;
flat out vec3 vRadiance;
flat out float vSize,vSigma,vBright;
`+PERSPECTIVE+`
vec3 stellarColor(float bv){
  // Linear RGB anchors along the blackbody locus, from B through A, G, K and M.
  vec3 blueWhite=mix(vec3(.60,.74,1.),vec3(.93,.96,1.),smoothstep(-.4,.15,bv));
  vec3 gold=mix(blueWhite,vec3(1.,.89,.72),smoothstep(.15,.82,bv));
  return mix(gold,vec3(1.,.67,.46),smoothstep(.82,1.85,bv));
}
void main(){
  vec3 d=normalize(aDirection);
  gl_Position=projectPoint(uEye+d*100.);
  gl_Position.z=gl_Position.w;
  float mag=aPhotometry.x;
  float flux=exp2(-1.25*(mag-2.5));
  float peak=6.2*flux/(1.+flux);
  vBright=1.-smoothstep(.8,2.2,mag);
  vSigma=mix(.58,1.15,1.-smoothstep(.5,4.5,mag))*uPixelScale;
  vSize=min(uMaxPointSize,ceil(7.5*vSigma+3.*vBright*uPixelScale));
  gl_PointSize=vSize;

  float mass=1./sqrt(max(d.y,0.)*max(d.y,0.)+.0036);
  vec3 extinction=exp(-max(0.,mass-1.)*vec3(.038,.047,.060));
  float phase=dot(d,vec3(715.,419.,931.));
  float flicker=.66*sin(.93*uClock+phase)+.34*sin(1.81*uClock+2.3*phase);
  float scintillation=1.+mix(.074,.018,smoothstep(.02,.62,d.y))*flicker;
  vRadiance=stellarColor(aPhotometry.y)*peak*extinction*scintillation;
}`;

const STAR_FS=`#version 300 es
precision highp float;
flat in vec3 vRadiance;
flat in float vSize,vSigma,vBright;
uniform vec4 uViewport;
uniform float uMoon;
out vec4 fragColor;
`+PERSPECTIVE+SKY_LAYERS+`
void main(){
  vec2 p=(gl_PointCoord-.5)*vSize/vSigma;
  float core=exp(-.5*dot(p,p));
  vec2 ab=abs(p);
  float rays=.024*vBright*exp(-.58*max(ab.x,ab.y)-4.*min(ab.x,ab.y));
  if(core+rays<.001)discard;
  vec2 uv=(gl_FragCoord.xy-uViewport.xy)/uViewport.zw;
  vec2 s=(2.*uv-1.-uShift)*uLens;
  vec3 d=normalize(uForward+s.x*uRight+s.y*uUp);
  if(d.y<=0.)discard;
  float clear=skyLayer(mountainUV(d),1.).a*(1.-skyLayer(windUV(d),.5).a);
  if(uMoon>.5){
    float aa=clamp(max(uLens.x/uViewport.z,uLens.y/uViewport.w),.015*moonChord,.65*moonChord);
    clear*=smoothstep(moonChord-aa,moonChord+aa,length(d-moonDir));
  }
  fragColor=vec4(vRadiance*(core+rays)*clear,0.);
}`;

class StarFieldRenderer {
  init(gl) {
    this.gl=gl;
    const catalog=typeof STAR_CATALOG !== 'undefined' ? STAR_CATALOG : null;
    if(!catalog || !catalog.count)return;
    const bytes=Uint8Array.from(atob(catalog.data),c=>c.charCodeAt(0));
    if(bytes.length!==catalog.count*8)return;
    const records=new DataView(bytes.buffer), vertices=new Float32Array(catalog.count*5);
    for(let i=0;i<catalog.count;i++){
      const offset=i*8, dst=i*5;
      for(let axis=0;axis<3;axis++)vertices[dst+axis]=records.getInt16(offset+axis*2,true)/32767;
      vertices[dst+3]=bytes[offset+6]/255*8-1.5;
      vertices[dst+4]=bytes[offset+7]/255*2.4-.4;
    }
    this.shader=compileProgram(gl,STAR_VS,STAR_FS);
    this.maxSize=gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
    const vao=gl.getParameter(gl.VERTEX_ARRAY_BINDING), buffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    this.vao=gl.createVertexArray();
    try {
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
      this.count=catalog.count;
    } finally {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    }
  }

  draw(uniforms) {
    if(!this.count)return;
    const gl=this.gl;
    const blend=gl.isEnabled(gl.BLEND), depth=gl.isEnabled(gl.DEPTH_TEST);
    const depthMask=gl.getParameter(gl.DEPTH_WRITEMASK), depthFunc=gl.getParameter(gl.DEPTH_FUNC);
    const blendFunc=[gl.BLEND_SRC_RGB,gl.BLEND_DST_RGB,gl.BLEND_SRC_ALPHA,gl.BLEND_DST_ALPHA]
      .map(key=>gl.getParameter(key));
    const equations=[gl.getParameter(gl.BLEND_EQUATION_RGB),gl.getParameter(gl.BLEND_EQUATION_ALPHA)];
    const program=gl.getParameter(gl.CURRENT_PROGRAM), vao=gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const viewport=gl.getParameter(gl.VIEWPORT), active=gl.getParameter(gl.ACTIVE_TEXTURE);
    // uSkyLayers is the star program's sole sampler. useProgram binds it on unit zero.
    gl.activeTexture(gl.TEXTURE0);
    const texture=gl.getParameter(gl.TEXTURE_BINDING_2D);
    try {
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE,gl.ONE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      useProgram(gl,this.shader,{...uniforms,uViewport:new Float32Array(viewport),
        uPixelScale:Math.max(.95,Math.min(2.5,viewport[3]/1080)),uMaxPointSize:this.maxSize});
      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.POINTS,0,this.count);
    } finally {
      gl.bindVertexArray(vao);
      gl.useProgram(program);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.activeTexture(active);
      gl.depthMask(depthMask);
      gl.depthFunc(depthFunc);
      if(!depth)gl.disable(gl.DEPTH_TEST);
      gl.blendFuncSeparate(...blendFunc);
      gl.blendEquationSeparate(...equations);
      if(!blend)gl.disable(gl.BLEND);
    }
  }
}
