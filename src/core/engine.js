// Fit the main seat to the actual film area (the player controls take height).
// Keep the upper sightline over the summit and the front ticket above the desk edge.
function windowFraming(view,aspect) {
  const wide=smooth(16/9,21/9,aspect);
  // An ultrawide desktop with the transport controls visible can have a 3:1 film area.
  const scale=(16/9+.12*wide)/clamp(aspect,16/10,3.2);
  const base=Math.tan(view.fov*DEG/2), halfHeight=base*scale;
  const upperSlope=lerp((1-view.shift[1])*base,.426,wide);
  const bottomMargin=view===CAMERA_VIEWS.window.wallpaper ? lerp(.056,.073,wide) : lerp(.008,.032,wide);
  const ticketDepth=view.eye[2]+1.19;
  const maxEyeY=.923+ticketDepth*(2*(1-bottomMargin)*halfHeight-upperSlope);
  return {aspect,view,scale,eyeOffset:Math.min(0,maxEyeY-view.eye[1]),
    shiftOffset:1-upperSlope/halfHeight-view.shift[1]};
}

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
    this.shift=[0,0];
  }

  draw(state,w,h,now,dt,windowView=CAMERA_VIEWS.window) {
    const {gl,targets,canvas,tex}=this;
    const scale=Math.min(devicePixelRatio,1.45,1970/Math.max(w,h))*this.quality;
    const width=Math.max(2,Math.round(w*scale)),height=Math.max(2,Math.round(h*scale));
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
    targets.resize(width,height);
    gl.viewport(0,0,width,height);
    const aspect=Math.max(1,w)/Math.max(1,h);
    const weight=state.windowWeight ?? Number(state.viewId==='window');
    if(this.framing?.aspect!==aspect || this.framing.view!==windowView)this.framing=windowFraming(windowView,aspect);
    const fit=this.framing;
    const tangent=Math.min(Math.tan(state.fov*DEG/2)*lerp(1,fit.scale,weight),Math.tan(60*DEG)/aspect);
    const camera=cameraFrame(state.yaw,state.pitch);
    const dx=state.parallaxX*lerp(.11,.035,weight), dy=state.parallaxY*lerp(.055,.014,weight);
    camera.eye=state.eye.map((v,i)=>v+dx*camera.r[i]+dy*camera.u[i]);
    camera.eye[1]+=weight*fit.eyeOffset;
    // Converge the head motion at the pane. The frame stays put while the desk
    // and the landscape move by different amounts on either side of the glass.
    const paneDepth=state.eye[2]+PANE_Z;
    this.shift[0]=state.shift[0]+weight*dx/(paneDepth*aspect*tangent);
    this.shift[1]=state.shift[1]+weight*(fit.shiftOffset+dy/(paneDepth*tangent));
    const travel=state.t*TRAIN_SPEED;
    Object.assign(tex,{exteriorColor:targets.exteriorColor,exteriorDepth:targets.exteriorDepth,sceneColor:targets.sceneColor});
    const frame={t:state.t,dt,now,travel,cover:WORLD_API.boreCover(travel),playing:state.playing,
      viewId:state.viewId,width,height,aspect,vfov:2*Math.atan(tangent),lens:[aspect*tangent,tangent],
      camera,shift:this.shift,sky:state.sky,light:{},tex,only:this.only};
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
