// Equirectangular coordinates are measured from the top of the source images.
// The film opens at the same sky alignment as the original still.
const SKY_WIND_HEIGHT = 7600;
function cloudOffset(time) {
  const seconds = time - 13.6;
  return [(TRAIN_SPEED - 34) * seconds / SKY_WIND_HEIGHT, 29 * seconds / SKY_WIND_HEIGHT];
}
const lunarAz = 21.5 * DEG, lunarAlt = 16.8 * DEG;
const lunarRadiusDeg = .52;
const lunar = {
  u: .5 + lunarAz / TAU, v: .5 - lunarAlt / Math.PI,
  direction: [Math.sin(lunarAz) * Math.cos(lunarAlt), Math.sin(lunarAlt), -Math.cos(lunarAz) * Math.cos(lunarAlt)],
  scaleX: 360 * Math.cos(lunarAlt) / lunarRadiusDeg, scaleY: 180 / lunarRadiusDeg
};

// Shared by the dome, star mask, reflections and far-terrain composite.
const MOUNTAIN_PROJECTION=`
uniform float uTravel;
vec2 skyUV(vec3 d){
  return vec2(fract(.5+atan(d.x,-d.z)*.159154943),.5-asin(clamp(d.y,-1.,1.))*.318309886);
}
vec2 mountainUV(vec3 d){
  // The baked summit is about 6.6 km away. Its wooded foot moves a little
  // faster, with a 0.2-degree registration adjustment confined to low relief.
  float foot=1.-smoothstep(.018,.16,d.y);
  float inverseRange=mix(1./6600.,1./4600.,foot);
  float sideways=(uTravel-166.)*inverseRange*(1.-smoothstep(.35,.62,d.y));
  return skyUV(normalize(d+length(d.xz)*vec3(sideways,.0035*foot,0.)));
}`;

const SKY_LAYERS=MOUNTAIN_PROJECTION+`
uniform sampler2D uSkyLayers;
uniform vec2 uCloudOffset;
const float margin=.00048828125;
vec2 windUV(vec3 d){
  vec3 windRay=normalize(d+vec3(uCloudOffset.x,0.,uCloudOffset.y)*max(d.y,0.));
  return skyUV(windRay);
}
vec4 skyLayer(vec2 uv,float top){
  return texture(uSkyLayers,vec2(fract(uv.x),top-clamp(uv.y,margin,.5-margin)));
}
const vec3 moonDir=vec3(${lunar.direction.map(x=>x.toFixed(10)).join(',')});
const float moonChord=${(2*Math.sin(lunarRadiusDeg*DEG/2)).toFixed(10)};
`;

const PANORAMA=SKY_LAYERS+`
uniform sampler2D uSky,uStars;
uniform int uSkyMode;
uniform float uMoon,uClock;
vec3 linearLayer(vec4 layer){
  return layer.a*toLinear(min(vec3(1.),layer.rgb/max(layer.a,.00001)));
}
float filamentHash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float filamentNoise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(filamentHash(i),filamentHash(i+vec2(1,0)),f.x),
             mix(filamentHash(i+vec2(0,1)),filamentHash(i+1.),f.x),f.y);
}
vec3 sphereColor(vec3 d,float starBlur){
  vec2 farUV=mountainUV(d);
  vec3 base=toLinear(texture(uSky,vec2(farUV.x,1.-farUV.y)).rgb);
  if(d.y<=0.)return base;
  vec4 air=skyLayer(farUV,1.);
  if(air.a<=0.)return base;
  vec2 cloudUV=windUV(d);
  vec4 ice=skyLayer(cloudUV,.5);
  vec3 skyLight=min(base,linearLayer(air));
  float clear=air.a*(1.-ice.a);
  vec3 result=base-skyLight+air.a*linearLayer(ice);
  vec3 background=(1.-ice.a)*skyLight;
  vec2 uv=skyUV(d);
  float horizon=1.-smoothstep(0.,.16,d.y);
  if(uSkyMode==2){
    float h=clamp(1.-2.*uv.y,0.,1.);
    float v=starBlur<.5?mix(.5+margin,1.-margin,h):mix(margin,.5-margin,h);
    // Each band is already filtered for its use. Keep the atlas halves isolated at the seam.
    vec3 galaxy=toLinear(textureLod(uStars,vec2(uv.x,v),0.).rgb);
    galaxy*=starBlur<.5?1.45:2.0;
    background*=1.-smoothstep(.08,.85,d.y)*vec3(.22,.16,.09);
    background+=clear*(galaxy*vec3(.93,.98,1.07)+horizon*vec3(.003,.002,.008));
  }else{
    bool pink=uSkyMode==1;
    vec3 gold=pink?vec3(1.,.61,.55):vec3(1.,.73,.39);
    float angle=1.-clamp(dot(d,uSun),-1.,1.);
    float aureole=.075*exp(-5.*angle)+.32*exp(-115.*angle)+1.42*exp(-2200.*angle);
    float facing=.5+.5*dot(d.xz,uSun.xz);
    result+=clear*(gold*aureole+horizon*mix(vec3(.024,.032,.057),gold*.14,facing*facing));

    // Move a short angular distance toward the sun in the same layer as each sample.
    vec3 toward=normalize(d+.008*uSun);
    float iceEdge=max(0.,ice.a-skyLayer(windUV(toward),.5).a);
    float airEdge=max(0.,skyLayer(mountainUV(toward),1.).a-air.a);
    float highRim=iceEdge*air.a*(1.-ice.a);
    float lowRim=airEdge*clear*(1.-air.a);
    result+=gold*(highRim+lowRim)*(.32+2.8*exp(-4.*angle));

    vec2 p=vec2(cloudUV.x*320.,cloudUV.y*1120.+24.*sin(6.283185*cloudUV.x));
    float wisps=(filamentNoise(p)-.5)*(1.-smoothstep(.3,1.,fwidth(p.y)));
    result+=gold*.052*wisps*(ice.a*clear+(1.-air.a)*clear);
  }
  if(uMoon>.5 && dot(d,moonDir)>.9982){
    vec2 moon=(uv-vec2(${lunar.u.toFixed(10)},${lunar.v.toFixed(10)}))*
              vec2(${lunar.scaleX.toFixed(8)},-${lunar.scaleY.toFixed(8)});
    float r=length(moon), aa=clamp(.5*fwidth(r),.015,.65);
    float disc=1.-smoothstep(1.-aa,1.+aa,r);
    vec2 lightward=uSkyMode==2?vec2(.80,-.60):vec2(-.96,-.28);
    // The projected terminator is a half ellipse on the sunward side.
    float x=dot(moon,lightward), y=dot(moon,vec2(-lightward.y,lightward.x));
    float shadowRadius=length(vec2(max(x,0.)/.73,y));
    float arc=max(0.,disc-(1.-smoothstep(1.-aa,1.+aa,shadowRadius)));
    vec3 earthshine=vec3(.014,.018,.028);
    float intensity=uSkyMode==2?2.15:1.15;
    vec3 halo=vec3(.028,.024,.019)*exp(-.24*r*r);
    if(uSkyMode==2)background*=1.-disc;
    result+=clear*(halo+disc*earthshine+arc*vec3(1.,.91,.77)*intensity);
  }
  return max(result+background,vec3(0.));
}
`;
