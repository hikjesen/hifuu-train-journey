'use strict';
// Development-only playback test. The shipping HTML has no test hooks or dependencies.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const out = process.argv[2], only = process.argv[3];
if (!out || (only && !['webgl', 'canvas'].includes(only))) {
  throw Error('Usage: node tools/replay-wallpaper.cjs OUTPUT_DIRECTORY [webgl|canvas]');
}
const film = pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href;
const modes = only ? [only] : ['webgl', 'canvas'];
const clocks = [[8, 0, 'gold_dawn'], [14, 0, 'pink_sky'], [23, 59, 'starry_night']];
const captures = [0, 6, 13.6, 29.4, 51.4, 74, 92, 94, 95, 96, 98, 110.8, 113, 113.85,
  132, 140, 148, 178, 180, 182, 184, 188.6, 203, 207, 215.5];
const leftViews = [92, 94, 95, 96, 98, 188.6];
const timeline = [...new Set([...Array.from({length:217}, (_, i) => i), ...captures])].sort((a,b) => a-b);

// Supply a local wall clock and drive the actual animation callback independently.
// The browser's load, canvas, shader compilation and image decoding remain native.
function installClock({mode, hour, minute}) {
  const NativeDate = Date;
  const clock = window.replayClock = {date: new Date(2026,10,30,hour,minute).getTime(), tick: 1000, hidden: false};
  window.Date = class extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [clock.date])); }
    static now() { return clock.date; }
  };
  window.requestAnimationFrame = callback => { clock.frame = callback; return 1; };
  Object.defineProperty(document, 'hidden', {get: () => clock.hidden, configurable:true});
  if (mode === 'canvas') {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.includes('webgl') ? null : original.call(this, type, ...args);
    };
  }
}

async function replay(page, {mode, preset}) {
  const dir = path.resolve(out, mode, preset);
  await fs.mkdir(dir, {recursive:true});
  await page.exposeFunction('saveReviewFrame', async (id, jpeg) => {
    await fs.writeFile(path.join(dir, id+'.jpg'), Buffer.from(jpeg.split(',')[1], 'base64'));
  });
  return page.evaluate(async ({timeline, captures, leftViews, preset}) => {
    const ensure = (condition, message) => { if (!condition) throw Error(message); };
    const clock = window.replayClock, startDate = clock.date;
    const screen = document.createElement('canvas');
    screen.width = stage.clientWidth; screen.height = stage.clientHeight;
    const ctx = screen.getContext('2d', {willReadFrequently:true});
    function pose(yaw = WINDOW_SEAT.yaw, pitch = WINDOW_SEAT.pitch) {
      state.yaw = state.targetYaw = yaw; state.pitch = state.targetPitch = pitch;
    }
    function advance(delta, wallTime) {
      clock.tick += delta; clock.date = wallTime; lastInput = clock.tick;
      clock.frame(clock.tick);
      if (renderer.gl) ensure(renderer.gl.getError() === 0, 'WebGL error at '+state.t);
    }
    function snapshot() {
      ctx.drawImage(renderer.canvas, 0, 0, screen.width, screen.height);
      const blackout = Number(byId('blackout').style.opacity);
      if (blackout) {
        ctx.fillStyle = 'rgba(0,0,0,'+blackout+')';
        ctx.fillRect(0, 0, screen.width, screen.height);
      }
    }
    function sample(x, y) {
      const a = ctx.getImageData(Math.floor(x*screen.width),Math.floor(y*screen.height),8,8).data;
      const rgb = [0,0,0];
      for(let i=0;i<a.length;i+=4)for(let c=0;c<3;c++)rgb[c]+=a[i+c]/64;
      return rgb.map(Math.round);
    }
    const pair = () => [sample(.74,.22), sample(.80,.63)];
    const distance = (a,b) => Math.hypot(...a.map((v,i)=>v-b[i]));
    const local = (h,m=0,s=0,ms=0) => new Date(2026,10,30,h,m,s,ms).getTime();

    ensure(state.t === 13.6 && state.sky.id === preset && renderer.preset === state.sky, 'Wrong first frame');
    ensure(document.documentElement.classList.contains('wallpaper'), 'Wallpaper preview did not open');
    jump(0);
    const probes = {};
    let previous = 0;
    for (const t of timeline) {
      pose(leftViews.includes(t) ? Math.PI : WINDOW_SEAT.yaw);
      advance((t-previous)*1000, startDate+t*1000);
      ensure(Math.abs(state.t-t%216)<1e-7 && state.sky.id===preset && state.playing, 'Route discontinuity at '+t);
      previous = t;
      if (!captures.includes(t)) continue;
      snapshot();
      if ([0, 110.8, 113, 113.85, 215.5].includes(t)) {
        probes[t] = {cover:boreCover(t*14), blackout:Number(byId('blackout').style.opacity), sky:sample(.74,.22)};
      }
      await window.saveReviewFrame(String(t), screen.toDataURL('image/jpeg',.87));
    }
    ensure(probes[0].blackout===1 && probes[215.5].blackout===1 && state.t<1e-7, 'Loop blackout');
    ensure(probes['110.8'].cover===1 && probes['113.85'].cover===0, 'Short tunnel coverage');

    // Exercise the ordinary pause and range inputs, then change the wall clock only.
    byId('play').click(); byId('seek').value=74; byId('seek').dispatchEvent(new Event('input'));
    pose();
    const boundarySamples = {};
    for (const [hour, before, after] of [[6,'starry_night','gold_dawn'],[10,'gold_dawn','pink_sky'],
                                        [19,'pink_sky','starry_night'],[24,'starry_night','starry_night']]) {
      advance(40,local(hour,0,0,-1)); snapshot(); const old=pair(), previousPreset=renderer.preset;
      ensure(state.sky.id===before && renderer.preset===state.sky,'Before boundary '+hour);
      // Only 1 ms apart to exercise the software frame limiter.
      advance(1,local(hour)); snapshot(); const current=pair();
      ensure(state.t===74 && !state.playing && state.yaw===WINDOW_SEAT.yaw && state.fov===WINDOW_SEAT.fov,'Paused pose changed');
      ensure(state.sky.id===after && renderer.preset===state.sky,'Stale sky at '+hour);
      if (before===after) {
        ensure(previousPreset===renderer.preset && current.every((rgb,i)=>distance(rgb,old[i])<3),'Midnight changed the scene');
      } else {
        ensure(current.every((rgb,i)=>distance(rgb,old[i])>9),'Sky or lake failed to repaint at '+hour+': '+JSON.stringify([old,current]));
      }
      boundarySamples[hour] = {before:old,after:current};
    }
    advance(40,local(18,50)); byId('play').click(); const held=state.t;
    clock.hidden=true; document.dispatchEvent(new Event('visibilitychange'));
    advance(700000,local(21,10)); ensure(state.t===held,'Advanced while hidden');
    clock.hidden=false; document.dispatchEvent(new Event('visibilitychange'));
    advance(16,local(21,10));
    ensure(state.playing && state.t===held && state.sky.id==='starry_night' && renderer.preset===state.sky,'First wake frame');
    advance(40,local(8)); ensure(state.sky.id==='gold_dawn' && Math.abs(state.t-held-.04)<1e-8,'Clock correction reset route');
    const hostPosition=state.t;
    wallpaperPropertyListener.setPaused(true);
    advance(60000,local(14)); ensure(state.t===hostPosition,'Host pause advanced the route');
    wallpaperPropertyListener.setPaused(false); advance(16,local(14));
    ensure(state.playing && state.t===hostPosition && renderer.preset.id==='pink_sky','Host resume');
    advance(7200000,local(21));
    ensure(state.t===hostPosition && renderer.preset.id==='starry_night','System sleep without a visibility event');
    // The 10:00 boundary changes the sky mid-journey. Noon keeps the pink one.
    jump(0); advance(0,local(9,58));
    for(let s=1;s<=120;s++) {
      advance(1000,local(9,58,s));
      ensure(state.sky.id===(s<120?'gold_dawn':'pink_sky') && Math.abs(state.t-s)<1e-7,'Moving boundary '+s);
    }
    advance(40,local(11,59,59,999));
    const noonPreset=renderer.preset, noonPosition=state.t;
    advance(1,local(12));
    ensure(noonPreset.id==='pink_sky' && renderer.preset===noonPreset &&
      Math.abs(state.t-noonPosition-.001)<1e-7,'Noon interrupted playback');
    const pixels=renderer.canvas.width+'x'+renderer.canvas.height;
    return {preset, positions:timeline.length, captures:captures.length, pixels, probes, boundarySamples};
  }, {timeline,captures,leftViews,preset});
}

(async () => {
  const args = ['--disable-dev-shm-usage'];
  if (process.env.SOFTWARE_GL==='1') args.push('--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader');
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,args});
  try {
    for (const mode of modes) for (const [hour, minute, preset] of clocks) {
      const context = await browser.newContext({viewport:{width:640,height:360},timezoneId:'Asia/Shanghai',offline:true});
      try {
        const page = await context.newPage(), errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('request', r => { if (/^https?:/.test(r.url())) errors.push('Network request '+r.url()); });
        await page.addInitScript(installClock, {mode,hour,minute});
        await page.goto(film+'?wallpaper=1');
        await page.waitForFunction(() => document.getElementById('loading').hidden, null, {polling:100,timeout:45000});
        assert.equal(await page.evaluate(()=>renderer.constructor.name), mode==='webgl'?'JourneyRenderer':'SoftwareJourney');
        const report = await replay(page,{mode,preset});
        assert.deepEqual(errors,[]);
        await fs.writeFile(path.join(out,mode,preset,'report.json'),JSON.stringify(report,null,2)+'\n');
        console.log(mode, preset, report.positions, 'positions, seam, midnight, moving/paused boundary and wake OK');
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
