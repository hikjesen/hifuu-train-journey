const SKY_FS=`#version 300 es
precision highp float;
out vec4 fragColor;
in vec2 vUv;`+LINEAR_COLOR+PERSPECTIVE+PANORAMA+`
void main(){vec2 s=(2.*vUv-1.)*uLens;vec3 d=normalize(uForward+s.x*uRight+s.y*uUp);
  fragColor=vec4(toLinear(sphereColor(d,0.)),1.);}`;

// Extinction coefficients are per metre; mistFloor and mistHeight are in metres.
const SKY_ATMOSPHERE = {
  gold_dawn: {
    aerialDensity:.00022, mistDensity:.00031, mistFloor:-14, mistHeight:8,
    mieColor:[1,.72,.38], mieStrength:.085, bloomThreshold:.73, bloomIntensity:.14,
    grade:{lift:[0,.0004,.0015], gamma:[1,1,1.008], gain:[1.028,1.008,.984], sat:1.015}
  },
  pink_sky: {
    aerialDensity:.00020, mistDensity:.00029, mistFloor:-14, mistHeight:9,
    mieColor:[1,.70,.68], mieStrength:.065, bloomThreshold:.68, bloomIntensity:.12,
    grade:{lift:[.0008,0,.0015], gamma:[1.006,.998,1.009], gain:[1.018,.99,1.009], sat:1.01}
  },
  starry_night: {
    aerialDensity:.000095, mistDensity:.00014, mistFloor:-14, mistHeight:6,
    mieColor:[0,0,0], mieStrength:0, bloomThreshold:.43, bloomIntensity:.11,
    grade:{lift:[0,0,.00045], gamma:[.985,.994,1.009], gain:[1.01,1,.998], sat:1.012}
  }
};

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
      ...SKY_ATMOSPHERE[sky.id],
      fogColor:sky.haze,fogDensity:.00024,exposure:1+portalExposed,isNight:sky.night,
      cabinLight:lerp(sky.cabin,.08,cover),adapt:.65+.97*adaptation,portalExposed
    });
  },
  draw(passId,frame) {
    if(passId!=='exterior')return;
    useProgram(this.gl,this.shader,{...cameraUniforms(frame,1.5),...skyUniforms(frame)});
    this.ctx.targets.triangle();
  }
});
