const PERSPECTIVE=`
uniform vec3 uRight,uUp,uForward,uEye;
uniform vec2 uLens;
uniform vec2 uShift;
uniform float uNear;
vec4 projectPoint(vec3 p){
  vec3 v=p-uEye;float z=dot(v,uForward);
  return vec4(dot(v,uRight)/uLens.x + uShift.x*z, dot(v,uUp)/uLens.y + uShift.y*z, ((2600.+uNear)*z-5200.*uNear)/(2600.-uNear), z);
}
`;
const MESH_VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec3 aColor;
layout(location=3) in vec2 aUv;
layout(location=4) in float aMat;
uniform float uOrigin;
out vec3 vPos,vNorm,vColor;out vec2 vUv;out float vMat;
`+PERSPECTIVE+`
void main(){vPos=aPos;vNorm=aNorm;vColor=aColor;vUv=aUv;vMat=aMat;
  vec3 p=aPos-vec3(uOrigin,0.,0.);gl_Position=projectPoint(p);}`;

const LINEAR_COLOR = `vec3 toLinear(vec3 rgb){return pow(max(rgb,vec3(0.)),vec3(2.2));}`;
const SCREEN_VS = `#version 300 es
out vec2 vUv;
void main(){
  vec2 corner=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  vUv=corner*.5+.5;
  gl_Position=vec4(corner,1.,1.);
}`;

function compileProgram(gl, vs, fs) {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER,vs], [gl.FRAGMENT_SHADER,fs]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  const uniforms = [];
  for (let i=0; i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS); i++) {
    const {name,type} = gl.getActiveUniform(program,i);
    uniforms.push({name,type,location:gl.getUniformLocation(program,name)});
  }
  return {program, uniforms};
}

function useProgram(gl, shader, values) {
  gl.useProgram(shader.program);
  let unit=0;
  for (const {name,type,location} of shader.uniforms) {
    const value=values[name];
    switch (type) {
      case gl.SAMPLER_2D:
        gl.activeTexture(gl.TEXTURE0+unit);
        gl.bindTexture(gl.TEXTURE_2D,value);
        gl.uniform1i(location,unit++);
        break;
      case gl.FLOAT: gl.uniform1f(location,value); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(location,value); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(location,value); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(location,value); break;
      case gl.INT: gl.uniform1i(location,value); break;
    }
  }
}

function cameraUniforms(frame, near) {
  const {eye,f,r,u}=frame.camera;
  return {uEye:eye,uForward:f,uRight:r,uUp:u,uLens:frame.lens,uShift:frame.shift || [0, 0],uNear:near};
}

function createTexture2D(gl, source, {repeat=false, aniso=false, premultiply=false}={}) {
  const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const w=source.naturalWidth||source.width, h=source.naturalHeight||source.height;
  if (Math.max(w,h)>limit) {
    const scale=limit/Math.max(w,h), small=document.createElement('canvas');
    small.width=Math.max(1,Math.floor(w*scale)); small.height=Math.max(1,Math.floor(h*scale));
    small.getContext('2d').drawImage(source,0,0,small.width,small.height);
    source=small;
  }
  const tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,premultiply);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,source);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D,axis,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
  const ext=aniso && gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return tex;
}

function createMeshBuffers(gl, partsMap, stride, padRadius) {
  const parts=[], layout=stride===9?[3,4,2]:[3,3,3,2,1];
  for (const {values} of partsMap.values()) {
    let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity,zmin=Infinity,zmax=-Infinity;
    for(let i=0;i<values.length;i+=stride){
      xmin=Math.min(xmin,values[i]); xmax=Math.max(xmax,values[i]);
      ymin=Math.min(ymin,values[i+1]); ymax=Math.max(ymax,values[i+1]);
      zmin=Math.min(zmin,values[i+2]); zmax=Math.max(zmax,values[i+2]);
    }
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(values),gl.STATIC_DRAW);
    let offset=0;
    layout.forEach((size,index)=>{
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,size,gl.FLOAT,false,stride*4,offset*4);
      offset+=size;
    });
    parts.push({vao,count:values.length/stride,x:(xmin+xmax)/2,y:(ymin+ymax)/2,z:(zmin+zmax)/2,
      r:Math.hypot(xmax-xmin,ymax-ymin,zmax-zmin)/2+padRadius});
  }
  partsMap.clear();
  gl.bindVertexArray(null);
  return parts;
}

function drawMeshes(gl,parts,frame,cull) {
  const {f,r,eye}=frame.camera, shiftX=frame.shift?.[0] || 0;
  const leftSlope=(1+shiftX)*frame.lens[0], rightSlope=(1-shiftX)*frame.lens[0];
  const leftNormal=Math.hypot(1,leftSlope), rightNormal=Math.hypot(1,rightSlope);
  for (const part of parts) {
    if(cull){
      const dx=part.x-frame.travel-eye[0], dy=part.y-eye[1], dz=part.z-eye[2], rad=part.r+48;
      const ahead=f[0]*dx+f[1]*dy+f[2]*dz, side=r[0]*dx+r[1]*dy+r[2]*dz;
      // Reject only spheres wholly outside a clip plane. Vertical shift leaves the side planes fixed.
      if(ahead < -rad || ahead > 2600+rad ||
         -side-leftSlope*ahead > rad*leftNormal || side-rightSlope*ahead > rad*rightNormal)continue;
    }
    gl.bindVertexArray(part.vao);
    gl.drawArrays(gl.TRIANGLES,0,part.count);
  }
}

class RenderTargets {
  constructor(gl) {
    this.gl=gl;
    this.hdr=!!gl.getExtension('EXT_color_buffer_float');
    this.format=this.hdr?gl.RGBA16F:gl.RGBA8;
    this.samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
    this.fullscreenVAO=gl.createVertexArray();
    const solid=value=>{
      const tex=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([value,value,value,255]));
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      return tex;
    };
    this.white=solid(255);
    this.black=solid(0);
    this.textures=[]; this.buffers=[]; this.fbos=[];
  }

  resize(width,height) {
    if(width===this.width && height===this.height)return;
    const gl=this.gl;
    for(const tex of this.textures)gl.deleteTexture(tex);
    for(const rb of this.buffers)gl.deleteRenderbuffer(rb);
    for(const fb of this.fbos)gl.deleteFramebuffer(fb);
    this.width=width; this.height=height;
    this.textures=[]; this.buffers=[]; this.fbos=[];
    const framebuffer=()=>{
      const fb=gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb); this.fbos.push(fb);
      return fb;
    };
    const renderbuffer=(attachment,format,samples)=>{
      const rb=gl.createRenderbuffer();
      this.buffers.push(rb); gl.bindRenderbuffer(gl.RENDERBUFFER,rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,width,height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,rb);
    };
    const texture=(attachment,format,filter)=>{
      const tex=gl.createTexture();
      this.textures.push(tex); gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texStorage2D(gl.TEXTURE_2D,1,format,width,height);
      for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,filter);
      for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,tex,0);
      return tex;
    };
    const check=name=>{
      const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if(status!==gl.FRAMEBUFFER_COMPLETE)throw Error(name+' framebuffer incomplete: '+status.toString(16));
    };
    this.exterior=framebuffer();
    renderbuffer(gl.COLOR_ATTACHMENT0,this.format,this.samples);
    renderbuffer(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24,this.samples);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE && this.hdr){
      this.hdr=false; this.format=gl.RGBA8; this.width=0; this.height=0;
      return this.resize(width,height);
    }
    check('exterior');
    this.resolve=framebuffer();
    this.exteriorColor=texture(gl.COLOR_ATTACHMENT0,this.format,gl.LINEAR);
    this.exteriorDepth=texture(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24,gl.NEAREST);
    check('resolve');
    this.scene=framebuffer();
    this.sceneColor=texture(gl.COLOR_ATTACHMENT0,this.format,gl.LINEAR);
    renderbuffer(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24,0);
    check('scene');
  }

  resolveExterior() {
    const {gl,width:w,height:h}=this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,this.exterior);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.resolve);
    for(const mask of [gl.COLOR_BUFFER_BIT,gl.DEPTH_BUFFER_BIT])
      gl.blitFramebuffer(0,0,w,h,0,0,w,h,mask,gl.NEAREST);
  }

  triangle() {
    this.gl.bindVertexArray(this.fullscreenVAO);
    this.gl.drawArrays(this.gl.TRIANGLES,0,3);
  }
}
