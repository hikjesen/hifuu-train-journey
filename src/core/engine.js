class Engine {
  constructor(canvas,gl) {
    this.canvas=canvas; this.gl=gl;
    const targets=this.targets=new RenderTargets(gl);
    const ctx={targets,hdr:targets.hdr,white:targets.white,black:targets.black,
      grain:createTexture2D(gl,noiseSheet(),{repeat:true})};
    this.tex={grain:ctx.grain,komorebi:ctx.white,skyPanorama:ctx.black,skyLayers:ctx.black,
      landLight:ctx.white,stars:ctx.black,exteriorColor:null,exteriorDepth:null,sceneColor:null};
    this.only=new URLSearchParams(location.search).get('only');
    this.modules=[...MODULES].sort((a,b)=>a.order-b.order);
    for(const mod of this.modules)mod.init(gl,ctx);
    // Isolation still updates services and runs both presentation passes.
    this.visible=this.modules.filter(mod=>!this.only||mod.id===this.only||mod.id==='post');
    this.exterior=[...this.visible.filter(mod=>mod.id!=='atmos'),...this.visible.filter(mod=>mod.id==='atmos')];
    this.quality=1; this.frameCount=0; this.metric=0;
  }

  draw(state,w,h,now,dt) {
    const {gl,targets,canvas,tex}=this;
    const scale=Math.min(devicePixelRatio,1.45,1970/Math.max(w,h))*this.quality;
    const width=Math.max(2,Math.round(w*scale)),height=Math.max(2,Math.round(h*scale));
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
    targets.resize(width,height);
    gl.viewport(0,0,width,height);
    const aspect=Math.max(1,w)/Math.max(1,h);
    const tangent=Math.min(Math.tan(state.fov*DEG/2),Math.tan(60*DEG)/aspect);
    const camera=cameraFrame(state.yaw,state.pitch);
    camera.eye=state.eye.map((v,i)=>v+.11*state.parallaxX*camera.r[i]+.055*state.parallaxY*camera.u[i]);
    const travel=state.t*TRAIN_SPEED;
    Object.assign(tex,{exteriorColor:targets.exteriorColor,exteriorDepth:targets.exteriorDepth,sceneColor:targets.sceneColor});
    const frame={t:state.t,dt,now,travel,cover:WORLD_API.boreCover(travel),playing:state.playing,
      viewId:state.viewId,width,height,aspect,vfov:2*Math.atan(tangent),lens:[aspect*tangent,tangent],
      camera,shift:state.shift,sky:state.sky,light:{},tex,only:this.only};
    for(const mod of this.modules)mod.update(frame);

    const exteriorCamera=cameraFrame(state.yaw+.00062*Math.sin(state.t*2.05),
      state.pitch+.00144*Math.sin(state.t*1.81));
    exteriorCamera.eye=camera.eye;
    const exteriorFrame={...frame,camera:exteriorCamera};
    gl.bindFramebuffer(gl.FRAMEBUFFER,targets.exterior);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0,0,0,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(const mod of this.exterior)mod.draw('exterior',exteriorFrame);

    targets.resolveExterior();

    gl.bindFramebuffer(gl.FRAMEBUFFER,targets.scene);
    gl.disable(gl.DEPTH_TEST);
    this.pass('exterior_post',exteriorFrame);

    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    this.pass('cabin',frame);
    this.pass('glass',frame);

    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.disable(gl.DEPTH_TEST);
    this.pass('final_post',frame);
    this.frameCount++;
  }

  pass(passId,frame) {
    for(const mod of this.visible)mod.draw(passId,frame);
  }
}
