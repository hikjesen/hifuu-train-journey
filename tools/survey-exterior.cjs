// Offline survey of the shipped Canvas 2D renderer. Nothing here is bundled into the film.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { compileFunction } = require('node:vm');

const root = path.join(__dirname, '..');
const width = 768, height = 432;
const views = [['right', 0], ['left', Math.PI]];
const sheetTimes = [13.6, 36, 56, 74, 94, 116, 132, 140, 148, 172, 182, 202];
const irregularTimes = [5.6, 13.6, 108.5, 109.4, 112.9, 207, 207.5, 215.5];
// Each crop fits inside its own pane. Keep it fixed across all positions.
const cropsBySide = {
  right: { x: 0.122, y: 0.075, width: 0.756, height: 0.843 },
  left: { x: 0.25, y: 0.21, width: 0.50, height: 0.558 },
};
const sites = [
  ['field-channel', 412, -49], ['long-spit', 720, -174],
  ['short-spit-crest', 1040, -172], ['short-spit-toe', 1040, -176],
  ['farm-crossing', 1330, 52], ['birch-opening', 1958, -55],
  ['summit-foreground', 2562, -45], ['farmyard', 2640, 75], ['portal-approach', 2848, -28],
];
const sources = ['geometry', 'local-sky', 'atmosphere', 'carriage', 'countryside', 'tunnel', 'reflections', 'renderer', 'software'];

function loadRenderer(createCanvas, images, Path2D) {
  const source = sources.map(name => fs.readFileSync(path.join(root, 'src', name + '.js'), 'utf8')).join('\n');
  // Keep the production functions in one scope, as in the assembled HTML.
  const load = compileFunction(source + '\nreturn {SoftwareJourney,prepareSkyPresets};', ['document', 'byId', 'Path2D']);
  return load({ createElement: () => createCanvas(1, 1) }, id => images[id], Path2D);
}

function selectSurfaces(patches) {
  const water = [], crops = [];
  for (const patch of patches) {
    const wet = [], farm = [], vertices = patch.data;
    for (let offset = 0; offset < vertices.length; offset += 36) {
      const material = vertices[offset + 11];
      if (material === 12) wet.push(...vertices.subarray(offset, offset + 36));
      if (material === 11 || material === 13) farm.push(...vertices.subarray(offset, offset + 36));
    }
    if (wet.length) water.push({ ...patch, data: Float32Array.from(wet) });
    if (farm.length) crops.push({ ...patch, data: Float32Array.from(farm) });
  }
  return { water, crops };
}

// Field UVs are a rotation of world XZ. This distinguishes small clipped
// parcels beside a ditch from the straw props that share their material.
function sampleGround(patches, x, z) {
  let ground = -Infinity, water = -Infinity, material;
  for (const patch of patches) {
    if (Math.hypot(x - patch.x, z - patch.z) > patch.rad) continue;
    const v = patch.data;
    for (let i = 0; i < v.length; i += 36) {
      const mat = v[i + 11];
      if (![10, 11, 12, 13, 15].includes(mat)) continue;
      const dx = x - v[i], dz = z - v[i + 2];
      const ax = v[i + 12] - v[i], az = v[i + 14] - v[i + 2];
      const bx = v[i + 24] - v[i], bz = v[i + 26] - v[i + 2];
      const det = ax * bz - az * bx;
      const parcel = (mat === 11 || mat === 13) &&
        Math.abs(Math.hypot(v[i + 9], v[i + 10]) - Math.hypot(v[i], v[i + 2])) < .01;
      if (Math.abs(det) < (mat === 10 || parcel ? .001 : 10)) continue;
      const a = (dx * bz - dz * bx) / det, b = (ax * dz - az * dx) / det;
      if (a < -1e-7 || b < -1e-7 || a + b > 1 + 1e-7) continue;
      const y = v[i + 1] + a * (v[i + 13] - v[i + 1]) + b * (v[i + 25] - v[i + 1]);
      if (mat === 12) water = Math.max(water, y);
      else if (y > ground) { ground = y; material = mat; }
    }
  }
  if (!Number.isFinite(ground)) throw new Error('Missing ground at ' + x + ', ' + z);
  return { ground, water, material };
}

function surveySites(renderer) {
  const at = (x, z) => sampleGround(renderer.patches, x, z);
  const rows = ['site,x_m,z_m,abeam_s,ground_y_m,lake_plane_y_m,submerged,grade_pct,ground_material'];
  for (const [id, x, z] of sites) {
    const { ground, water, material } = at(x, z);
    const dx = at(x + 3, z).ground - at(x - 3, z).ground;
    const dz = at(x, z + 3).ground - at(x, z - 3).ground;
    const grade = 100 * Math.hypot(dx, dz) / 6;
    rows.push([id, x, z, (x / 14).toFixed(2), ground.toFixed(2), Number.isFinite(water) ? water.toFixed(2) : '',
      water > ground, grade.toFixed(1), material].join(','));
  }
  return rows.join('\n') + '\n';
}

function measureWindow(renderer, landscape, basis, t, layers, probe) {
  const finalDepth = renderer.depth;
  const labels = new Uint8Array(finalDepth.length);
  // Replay each group through the real rasterizer. Only its frontmost matching
  // depth owns a pixel in the full frame. A card owns depth at alpha > 0.48.
  for (const [label, patches, stands] of layers) {
    probe.patches = patches;
    probe.stands = stands;
    probe.depth.fill(0);
    landscape.call(probe, t, basis);
    for (let i = 0; i < labels.length; i++) {
      if (probe.depth[i] > 0 && probe.depth[i] === finalDepth[i]) labels[i] = label;
    }
  }
  const counts = [0, 0, 0, 0, 0];
  let pixels = 0, nearVegetation = 0;
  for (let i = 0; i < finalDepth.length; i++) {
    if ((renderer.shell[i] >>> 24) > 16) continue;
    pixels++;
    const label = finalDepth[i] === 0 ? 0 : (labels[i] || 4);
    counts[label]++;
    if (label === 3 && finalDepth[i] > 1 / 50) nearVegetation++;
  }
  if (!pixels) throw new Error('The selected window has no transparent pixels.');
  return [pixels, ...counts.concat(nearVegetation).map(n => (100 * n / pixels).toFixed(2))];
}

function formatTime(t) {
  const minutes = String(Math.floor(t / 60)).padStart(2, '0');
  const seconds = (t % 60).toFixed(1).padStart(4, '0');
  return minutes + ':' + seconds;
}

function makeSheet(createCanvas, times) {
  const w = 392, h = 246, left = 18, gap = 12, header = 61, row = h + 38;
  const sheet = createCanvas(left * 2 + w * 2 + gap, header + row * times.length + 4);
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#1d2526';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = '#efe8d8';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Mt. Asahidake side  /  -Z', left, 31);
  ctx.fillText('Opposite side  /  +Z', left + w + gap, 31);
  ctx.fillStyle = '#bbcac4';
  ctx.font = '12px sans-serif';
  ctx.fillText('Fixed seat  /  57 deg  /  fixed crop per window', left, 51);
  ctx.font = '15px monospace';
  times.forEach((t, i) => {
    const x = Number((14 * t).toFixed(1));
    ctx.fillText(formatTime(t) + '     ' + x + ' m', left, header + i * row + 19);
  });
  return {
    sheet,
    add(source, t, side) {
      const index = times.indexOf(t), crop = cropsBySide[side];
      if (index < 0) return;
      ctx.drawImage(source, source.width * crop.x, source.height * crop.y,
        source.width * crop.width, source.height * crop.height,
        side === 'right' ? left : left + w + gap, header + index * row + 25, w, h);
    },
  };
}

async function main() {
  const [outDir, seat] = process.argv.slice(2);
  if (!outDir || seat && seat !== '--survey-seat') throw new Error('Usage: node tools/survey-exterior.cjs OUTPUT_DIRECTORY [--survey-seat]');
  const {createCanvas, loadImage, Path2D} = require('@napi-rs/canvas');
  fs.mkdirSync(outDir, { recursive: true });
  const images={};
  for(const [id,file] of Object.entries({'pink_sky-panorama':'horizon.jpg','pink_sky-layers':'sky-layers.webp',
    'pink_sky-ground':'pink_sky-ground.webp', cabin:'cabin.webp'})){
    const source=(seat && id==='cabin') ? require('node:child_process').execFileSync('git',
      ['show','ead91c1:src/cabin.webp'],{cwd:root,maxBuffer:2000000}) : path.join(root,'src',file);
    images[id]=await loadImage(source);
  }
  const {SoftwareJourney,prepareSkyPresets}=loadRenderer(createCanvas,images,Path2D);
  const preset=prepareSkyPresets(require('../docs/sky-cycle/wallpaper-presets.json')).find(p=>p.moon);
  const canvas=createCanvas(1,1),renderer=new SoftwareJourney(canvas);
  if(seat)renderer.eye=[0,1.49,-.26]; // Same aperture and optical centre as the 232-view planning survey.
  // The production resizer multiplies this size range by 1.25; hold the raster fixed.
  renderer.scale = 0.8;
  const landscape = renderer.landscape;
  let frameBasis;
  renderer.landscape = function (t, basis) {
    frameBasis = basis;
    landscape.call(this, t, basis);
  };
  const { water, crops } = selectSurfaces(renderer.patches);
  const layers = [[1, crops, []], [2, water, []], [3, [], renderer.stands]];
  const probe = Object.create(renderer);
  probe.out = new Uint32Array(width * height);
  probe.depth = new Float32Array(width * height);
  const triangles = renderer.patches.reduce((sum, part) => sum + part.data.length / 36, 0);
  const cards = renderer.stands.reduce((sum, part) => sum + part.data.length / 7, 0);
  const regular = Array.from({ length: 108 }, (_, i) => i * 2);
  const times = [...new Set([...regular, ...irregularTimes, ...sheetTimes])].sort((a, b) => a - b);
  const first = makeSheet(createCanvas, sheetTimes.slice(0, 5)), last = makeSheet(createCanvas, sheetTimes.slice(5));
  const rows = ['time_s,x_m,side,bore_cover,aperture_px,panorama_pct,crop_pct,water_pct,vegetation_pct,other_mesh_pct,near_vegetation_pct'];
  let tick = 0;
  for (const t of times) {
    for (const [side, yaw] of views) {
      renderer.draw({ t, yaw, pitch: 0, fov: 57, playing: false, motion:true, sky:preset }, width, height, ++tick * 40);
      if (renderer.W !== width || renderer.H !== height || renderer.travel !== 14 * t) {
        throw new Error('The survey resolution or the route speed has changed. Recalibrate the baseline.');
      }
      const measured = measureWindow(renderer, landscape, frameBasis, t, layers, probe);
      rows.push([t, renderer.travel.toFixed(1), side, renderer.cover.toFixed(3), ...measured].join(','));
      first.add(canvas, t, side);
      last.add(canvas, t, side);
    }
  }
  fs.writeFileSync(path.join(outDir, 'samples.csv'), rows.join('\n') + '\n');
  fs.writeFileSync(path.join(outDir, 'sites.csv'), surveySites(renderer));
  fs.writeFileSync(path.join(outDir, 'windows-01.webp'), await first.sheet.encode('webp', 84));
  fs.writeFileSync(path.join(outDir, 'windows-02.webp'), await last.sheet.encode('webp', 84));
  console.log(times.length + ' positions, ' + tick + ' views, ' + triangles + ' exterior triangles and ' + cards + ' vegetation cards in the full world.');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
