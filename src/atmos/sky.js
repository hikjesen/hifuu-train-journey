const SKY_FS=`#version 300 es
precision highp float;
out vec4 fragColor;
in vec2 vUv;
uniform vec3 uSun;`+LINEAR_COLOR+PERSPECTIVE+PANORAMA+`
void main(){
  vec2 s=(2.*vUv-1.-uShift)*uLens; vec3 d=normalize(uForward+s.x*uRight+s.y*uUp);
  fragColor=vec4(sphereColor(d,0.),1.);}`;

// Extinction coefficients are per metre; mistFloor and mistHeight are in metres.
const SKY_ATMOSPHERE = {
  gold_dawn: {
    aerialDensity:.00022, mistDensity:.00031, mistFloor:-14, mistHeight:8,
    mieColor:[1,.72,.38], mieStrength:.085, bloomThreshold:.90, bloomIntensity:.105,
    grade:{lift:[0,.0004,.0015], gamma:[1,1,1.006], gain:[1.012,1.002,.987], sat:1.01}
  },
  pink_sky: {
    aerialDensity:.00020, mistDensity:.00029, mistFloor:-14, mistHeight:9,
    mieColor:[1,.70,.68], mieStrength:.065, bloomThreshold:.86, bloomIntensity:.10,
    grade:{lift:[.0007,0,.0012], gamma:[1.003,1,1.006], gain:[1.009,.995,1.005], sat:1.005}
  },
  starry_night: {
    aerialDensity:.000095, mistDensity:.00014, mistFloor:-14, mistHeight:6,
    mieColor:[0,0,0], mieStrength:0, bloomThreshold:.64, bloomIntensity:.095,
    grade:{lift:[0,0,.0003], gamma:[.992,.998,1.004], gain:[1,1,1.006], sat:1.008}
  }
};

// Terrain water samples the same directional sky as the dome.
function skyUniforms(frame) {
  const {tex,sky,travel,t}=frame;
  return {uSky:tex.skyPanorama,uSkyLayers:tex.skyLayers,uStars:tex.stars,
    uSun:frame.light.sunDir,uSkyMode:frame.light.isNight?2:(sky.id==='pink_sky'?1:0),
    uMoon:Number(sky.moon || frame.light.isNight),uTravel:travel,uClock:t,uCloudOffset:cloudOffset(t)};
}

registerModule({
  id:'atmos', order:10,
  init(gl,ctx) {
    this.gl=gl; this.ctx=ctx;
    this.shader=compileProgram(gl,SCREEN_VS,SKY_FS);
    this.stars=new StarFieldRenderer();
    this.stars.init(gl);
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
      ...SKY_ATMOSPHERE[sky.id],
      fogColor:sky.haze,fogDensity:.00024,exposure:1+portalExposed,isNight:sky.night,
      cabinLight:lerp(sky.cabin,.08,cover),adapt:.65+.97*adaptation,portalExposed
    });
  },
  draw(passId,frame) {
    if(passId!=='exterior')return;
    const uniforms={...cameraUniforms(frame,1.5),...skyUniforms(frame)};
    useProgram(this.gl,this.shader,uniforms);
    this.ctx.targets.triangle();
    if(frame.light.isNight)this.stars.draw(uniforms);
  }
});
