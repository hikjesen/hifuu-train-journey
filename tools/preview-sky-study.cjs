// Offline colour study. Pass a checkout (or a git archive) of the cited sky experiment.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { compileFunction } = require('node:vm');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const presets = require('../docs/sky-cycle/wallpaper-presets.json');

const radians = Math.PI / 180, tau = Math.PI * 2;
const W = 840, H = 330, t = 74, pitch = 18 * radians, fov = 37 * radians;
const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
const lerp = (a, b, f) => a + (b - a) * f;
function smooth(a, b, x) { const v = clamp((x - a) / (b - a)); return v * v * (3 - 2 * v); }
const linear = b => (b <= .04045 ? b / 12.92 : ((b + .055) / 1.055) ** 2.4);
const srgb = b => Math.round(255 * clamp(b <= .0031308 ? 12.92 * b : 1.055 * b ** (1 / 2.4) - .055));
const rgb = hex => [1, 3, 5].map(i => linear(parseInt(hex.slice(i, i + 2), 16) / 255));
const mix = (a, b, f) => a.map((v, i) => lerp(v, b[i], clamp(f)));
const scale = (a, s) => a.map(v => v * s);
const skyUv = (x, y, z) => [.5 + Math.atan2(x, -z) / tau, .5 - Math.atan2(y, Math.hypot(x, z)) / Math.PI];

async function sampleReference(ref) {
  const src = path.join(ref, 'src');
  const files = ['geometry','countryside','landlight','tunnel','atmosphere','renderer','software'];
  const code = files.map(n => fs.readFileSync(path.join(src, n + '.js'), 'utf8')).join('\n');
  const [base, layers] = await Promise.all(['horizon.jpg','sky-layers.webp'].map(n => loadImage(path.join(src, n))));
  const { SoftwareJourney, cameraFrame, cloudOffset } = compileFunction(
    code + '\nreturn { SoftwareJourney, cameraFrame, cloudOffset };', ['document','byId']
  )({ createElement: () => createCanvas(1, 1) }, id => id === 'sky-layers' ? layers : null);
  const sky = new SoftwareJourney(createCanvas(1, 1), base);
  sky.scale = .8;
  sky.resize(W, H);
  if (sky.W !== W || sky.H !== H) throw Error('Reference resolution has changed.');
  sky.focal = H / (2 * Math.tan(fov / 2));
  sky.cloudWind = cloudOffset(t);
  const cam = cameraFrame(0, pitch);
  sky.environment(cam, t * 14);
  return { sky, cam };
}

// Low frequencies describe the broad star cloud; a displaced lane separates its two lobes.
function hash(x, y, z) {
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, z) {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z);
  const u = smooth(0,1,x-a), v = smooth(0,1,y-b), w = smooth(0,1,z-c);
  const plane = k => lerp(lerp(hash(a,b,k),hash(a+1,b,k),u),lerp(hash(a,b+1,k),hash(a+1,b+1,k),u),v);
  return lerp(plane(c), plane(c+1), w);
}
function makeRidge(atlas) {
  // Optical alpha goes to zero on the terrain. Follow the highest connected opaque ground.
  const w = atlas.width, band = atlas.height / 2, ridge = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    let row = band - 1;
    while (row > 0 && (atlas.pixels[row * w + x] >>> 24) <= 4) row--;
    ridge[x] = .5 * Math.PI * (1 - (row + .5) / band);
  }
  return u => {
    const p = (u - Math.floor(u)) * w - .5, i = Math.floor(p);
    return lerp(ridge[(i + w) % w], ridge[(i + 1 + w) % w], p - i);
  };
}

function addStars(frame, transmission, cam, focal, gain) {
  let seed = 0x18bc7e53;
  function random() { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; }
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const tints = ['#DAE8FF','#C2D9FF','#FFF0CF','#F5F5FF'].map(rgb);
  for (let i = 0; i < 14200; i++) {
    const az = tau * random(), h = random(), ch = Math.sqrt(1 - h*h);
    const dir = [Math.sin(az)*ch, h, -Math.cos(az)*ch], d = dot(dir, cam.f);
    const luminosity = random() ** 4.8, tint = tints[Math.floor(random()*tints.length)];
    const bandStar = i >= 5200;
    if (d <= 0 || (bandStar && Math.abs(-.42*dir[0]+.831*dir[1]+.362*dir[2])>.145)) continue;
    const cx = W/2 + focal*dot(dir,cam.r)/d, cy = H/2 - focal*dot(dir,cam.u)/d;
    if (cx < -4 || cx > W+4 || cy < -4 || cy > H+4) continue;
    const sigma = .38 + .46 * luminosity, peak = (.037 + 2.0 * luminosity) * gain * (bandStar ? .48 : 1);
    for (let y = Math.max(0, Math.floor(cy-3)); y <= Math.min(H-1, Math.ceil(cy+3)); y++)
      for (let x = Math.max(0, Math.floor(cx-3)); x <= Math.min(W-1, Math.ceil(cx+3)); x++) {
        const p = y*W+x, r2 = (x+.5-cx)**2 + (y+.5-cy)**2;
        const core = Math.exp(-r2 / (2*sigma*sigma));
        const halo = luminosity > .85 ? .032*Math.exp(-r2/4) : 0;
        const energy = peak * transmission[p] * (core + halo);
        for (let k=0; k<3; k++) frame[3*p+k] += energy*tint[k];
      }
  }
}

function renderStudy(ref, preset) {
  const { sky, cam } = ref, atlas = sky.weather, ridgeAt = makeRidge(atlas);
  const night = preset.id === 'starry_night', reference = preset.id === 'pink_sky';
  const col = Object.fromEntries(Object.entries(preset.palette).map(([name, hex]) => [name, rgb(hex)]));
  const baseRock = rgb(night ? '#101D30' : '#344352'), midRock = rgb(night ? '#24354D' : '#8A6469');
  const gold = rgb('#FFC05A'), copper = rgb('#CE795E'), amber = rgb('#FFAE42');
  const galaxy = rgb('#A7BBFF'), coldSnow = rgb(night ? '#627F9C' : '#A4A3BB');
  const frame = new Float32Array(W*H*3), starT = new Float32Array(W*H);
  const canvas = createCanvas(W,H), ctx = canvas.getContext('2d'), pixels = ctx.createImageData(W,H);
  for (let y=0; y<H; y++) for (let x=0; x<W; x++) {
    const p = y*W+x, original = sky.env[p];
    const base = [original&255, (original>>>8)&255, (original>>>16)&255];
    if (reference) { pixels.data.set([...base,255],4*p); continue; }
    const dx=(x+.5-W/2)/sky.focal, dy=(H/2-y-.5)/sky.focal;
    const ray=cam.f.map((v,i)=>v+dx*cam.r[i]+dy*cam.u[i]);
    const norm=Math.hypot(...ray), [rx,ry,rz]=ray.map(v=>v/norm);
    const alt=Math.asin(ry), az=Math.atan2(rx,-rz);
    const [u,v]=skyUv(rx+(t*14-166)*.000060*(1-smooth(.35,.62,ry)),ry,rz);
    const [cu,cv]=skyUv(rx+sky.cloudWind[0]*Math.max(ry,0),ry,rz+sky.cloudWind[1]*Math.max(ry,0));
    const farAlt=(.5-v)*Math.PI, above=smooth(-.0018,.0018,farAlt-ridgeAt(u));
    const T=(atlas.optics(u,v)>>>24)/255, ice=(atlas.cirrus(cu,cv)>>>24)/255;
    const facing=.5+.5*Math.cos(az-preset.sun_az_deg*radians);
    const height=smooth(0,night?.63:.79,Math.max(0,alt));
    let air=mix(mix(col.opposite_horizon,col.solar_horizon,night?.34:.24+.75*facing**2),col.zenith,
                night?.40+.60*height:.09+.87*height);
    if (night) {
      const latitude=Math.asin(clamp(-.42*rx+.831*ry+.362*rz,-1,1));
      const coarse=noise(12*rx+27,12*ry+48,12*rz+37), fine=noise(62*rx+3,62*ry+9,62*rz-6);
      const band=Math.exp(-((latitude/.135)**2)), lane=Math.exp(-(((latitude+.007+(coarse-.5)*.06)/.029)**2));
      const stream=band*(.026+.47*coarse*coarse+.18*fine)*(1-.89*lane)*preset.galaxy_gain;
      air=air.map((a,i)=>a+stream*galaxy[i]);
    } else {
      const low=Math.exp(-(((alt-.17)/.155)**2));
      air=mix(air,gold,.70*low*facing**1.6);
    }
    const towardsSun=(atlas.optics(u+.0035,v-.002)>>>24)/255;
    const rim=clamp((towardsSun-T)*3);
    const lum=(.2126*base[0]+.7152*base[1]+.0722*base[2])/255;
    const daylight=clamp(.04+.43*facing+.49*T+.45*rim+.67*(lum-.46));
    let lowCloud=mix(col.cloud_shadow,col.sunlit_cloud,.17+.26*T);
    if (!night) {
      lowCloud=mix(col.cloud_shadow,copper,smooth(.05,.37,daylight));
      lowCloud=mix(lowCloud,amber,smooth(.32,.65,daylight));
      lowCloud=mix(lowCloud,col.sunlit_cloud,smooth(.59,.93,daylight));
    }
    const highCloud=mix(col.cloud_shadow,col.sunlit_cloud,night?.53:.72+.28*facing);
    const atmosphere=mix(mix(air,highCloud,1-(1-ice)**(night?1:1.5)),lowCloud,1-T);
    // Retain the surveyed relief for the composition study; production relighting uses surface normals.
    const snow=smooth(.44,.78,lum)*smooth(.55,.88,(base[2]+14)/(base[0]+14));
    let ground=mix(baseRock,midRock,smooth(.13,.61,lum));
    const snowLight=mix(coldSnow,col.snow_lit,night?.64:.23+.68*facing);
    ground=mix(ground,scale(snowLight,.32+.68*smooth(.4,.91,lum)),snow);
    frame.set(mix(ground,atmosphere,above),3*p);
    starT[p]=above*T*(1-ice)*smooth(.015,.22,alt);
  }
  if (!reference) {
    if (night) addStars(frame,starT,cam,sky.focal,preset.star_gain);
    for(let p=0;p<W*H;p++){
      for(let k=0;k<3;k++) pixels.data[4*p+k]=srgb(frame[3*p+k]);
      pixels.data[4*p+3]=255;
    }
  }
  ctx.putImageData(pixels,0,0);
  return canvas;
}

async function main() {
  const [refDir, outputPath] = process.argv.slice(2);
  if (!refDir || !outputPath) {
    throw Error('Usage: node tools/preview-sky-study.cjs EXPERIMENT_CHECKOUT OUTPUT.webp');
  }
  const ref = await sampleReference(refDir);
  const margin = 28, rowHeight = H + 60;
  const plate = createCanvas(W + margin * 2, presets.length * rowHeight + 206);
  const ctx = plate.getContext('2d');
  ctx.fillStyle = '#172126';
  ctx.fillRect(0, 0, plate.width, plate.height);

  function label(value, x, y, size, color = '#E9ECE6', align = 'left') {
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.font = size + 'px "Noto Sans CJK SC", sans-serif';
    ctx.fillText(value, x, y);
  }
  const hour = n => String(n).padStart(2, '0') + ':00';
  const captionColor = '#B6CAC8';
  label('秘封列车壁纸  /  三种完整旅程的天空', margin, 40, 23);
  label('三幅均取列车第 74 秒，使用同一山脊与云位。行首时间为电脑本地时间。', margin, 70, 15, captionColor);

  presets.forEach((preset, i) => {
    const y = 84 + i * rowHeight;
    const nextDay = preset.endLocalHour < preset.startLocalHour ? '次日 ' : '';
    const span = hour(preset.startLocalHour) + ' – ' + nextDay + hour(preset.endLocalHour);
    const note = preset.id === 'pink_sky' ? '现有粉色天空参考' : '设计色稿';
    label(span + '    ' + preset.label, margin, y + 24, 19);
    label(note, plate.width - margin, y + 24, 14, captionColor, 'right');
    ctx.drawImage(renderStudy(ref, preset), margin, y + 36);
  });

  const barY = 84 + presets.length * rowHeight;
  label('电脑本地时间  /  从今天清晨到次日清晨', margin, barY + 13, 14, captionColor);
  let x = margin;
  for (const preset of presets) {
    const hours = (preset.endLocalHour - preset.startLocalHour + 24) % 24;
    const width = W * hours / 24;
    ctx.fillStyle = preset.id === 'pink_sky' ? preset.palette.sunlit_cloud : preset.palette.solar_horizon;
    ctx.fillRect(x, barY + 26, width, 9);
    label(hour(preset.startLocalHour), x, barY + 52, 12);
    label(preset.label + ' · ' + hours + ' 小时', x + width / 2, barY + 75, 14, '#E9ECE6', 'center');
    x += width;
  }
  label('次日 ' + hour(presets[0].startLocalHour), margin + W, barY + 52, 12, '#E9ECE6', 'right');
  label('每种天空都覆盖完整的 3 分 36 秒。列车到达终点后，在当前时段继续循环。', margin, barY + 102, 13, captionColor);
  fs.writeFileSync(outputPath, await plate.encode('webp', 90));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
