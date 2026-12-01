const SKY_FS=`#version 300 es
precision highp float;
out vec4 fragColor;
in vec2 vUv;`+LINEAR_COLOR+PERSPECTIVE+PANORAMA+`
void main(){vec2 s=(2.*vUv-1.)*uLens;vec3 d=normalize(uForward+s.x*uRight+s.y*uUp);
  fragColor=vec4(toLinear(sphereColor(d,0.)),1.);}`;

// Terrain water samples the same directional sky as the dome.
function skyUniforms(frame) {
  const {tex,sky,travel,t}=frame;
  return {uSky:tex.skyPanorama,uSkyLayers:tex.skyLayers,uStars:tex.stars,
    uNight:Number(frame.light.isNight),uMoon:Number(sky.moon),uTravel:travel,uClock:t,uCloudOffset:cloudOffset(t)};
}

registerModule({
  id:'atmos', order:10,
  init(gl,ctx) {
    this.gl=gl; this.ctx=ctx;
    this.shader=compileProgram(gl,SCREEN_VS,SKY_FS);
  },
  update(frame) {
    const {sky,tex,cover,travel}=frame, {gl,ctx}=this;
    if(this.preset!==sky){
      if(this.preset){
        for(const name of ['skyPanorama','skyLayers','landLight'])gl.deleteTexture(tex[name]);
        if(this.preset.night)gl.deleteTexture(tex.stars);
      }
      const image=(suffix,opts)=>createTexture2D(gl,document.getElementById(sky.id+suffix),opts);
      tex.skyPanorama=image('-panorama',{aniso:true});
      tex.skyLayers=image('-layers',{premultiply:true});
      tex.landLight=image('-ground',{aniso:true});
      tex.stars=sky.night?createTexture2D(gl,document.getElementById('starfield')):ctx.black;
      this.preset=sky;
    }
    let adaptation=0, portalExposed=0;
    for(const [start,end] of WORLD_API.bores){
      if(travel<start)continue;
      const past=travel-end;
      adaptation=Math.max(adaptation,past<0?1-Math.exp(-(travel-start)/23):Math.exp(-past/18));
      if(past>=0)portalExposed+=sky.portal*Math.exp(-past/18);
    }
    Object.assign(frame.light,{
      sunDir:sky.solar,sunColor:sky.direct,skyUp:sky.ambient,skyDown:paint(sky.palette.opposite_horizon),
      fogColor:sky.haze,fogDensity:.00072,exposure:1+portalExposed,isNight:sky.night,
      cabinLight:lerp(sky.cabin,.08,cover),adapt:.65+.97*adaptation,portalExposed
    });
  },
  draw(passId,frame) {
    if(passId!=='exterior')return;
    useProgram(this.gl,this.shader,{...cameraUniforms(frame,1.5),...skyUniforms(frame)});
    this.ctx.targets.triangle();
  }
});
