'use strict';
// Compare the same camera path and raster on this machine. Only the control film
// substitutes the pre-survey countryside, so its lighting and camera stay matched.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const root = path.resolve(__dirname,'..');
const samples = [...new Set([...Array.from({length:70},(_,i)=>3+i*3),13.6,74,94,95,96,110.8,113.85,132,140,148,178,184,203])].sort((a,b)=>a-b);
const cases = [['original-parcels','pink_sky'],['current','pink_sky'],['current','gold_dawn'],['current','starry_night']];
const quantile = (sorted,p) => +sorted[Math.ceil(p*sorted.length)-1].toFixed(2);

async function loadPage(browser,file,mode) {
  const page = await browser.newPage({viewport:{width:640,height:360},offline:true});
  await page.addInitScript(mode=>{
    window.requestAnimationFrame=()=>1;
    if(mode==='canvas') {
      const native=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl')?null:native.call(this,type,...args);};
    }
  },mode);
  await page.goto(pathToFileURL(file).href+'?wallpaper=1');
  await page.waitForFunction(()=>document.getElementById('loading').hidden,null,{polling:100,timeout:45000});
  if(await page.evaluate(()=>Boolean(renderer.gl)) !== (mode==='webgl'))throw Error('Wrong renderer '+mode);
  return page;
}
async function measure(page,preset,times) {
  return page.evaluate(({preset,times})=>{
    const sample = new Uint8Array(4), gl = renderer.gl;
    const drain = () => {if(gl) gl.readPixels(2,2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,sample);};
    const draw = t => {
      state.t=t;
      state.yaw=t>=92&&t<=98 || t===189 ? Math.PI : WINDOW_SEAT.yaw;
      renderer.draw(state,640,360,window.benchmarkTick+=40);
    };
    // start() has already drawn with the live clock. Keep simulated ticks after it.
    window.benchmarkTick ??= performance.now();
    const firstFrame = renderer.frame;
    if(gl) renderer.quality=1; else renderer.scale=.8;
    state.sky=skyCalendar.find(s=>s.id===preset); state.playing=true;
    draw(13.6);drain(); // Exclude the one-time image decode and texture upload.
    if(renderer.canvas.width!==640 || renderer.canvas.height!==360)throw Error('Benchmark raster changed');
    const durations=[];
    for(const t of times){const start=performance.now();draw(t);drain();durations.push(performance.now()-start);}
    if(renderer.frame!==firstFrame+1+times.length || renderer.canvas.width!==640 || renderer.canvas.height!==360) {
      throw Error('A benchmark frame was skipped or drawn at a different raster');
    }
    if(gl && gl.getError())throw Error('WebGL error');
    return durations;
  },{preset,times});
}

(async()=>{
  const [output,only]=process.argv.slice(2);
  if(!output || (only && !['webgl','canvas'].includes(only)))throw Error('Usage: node tools/benchmark-wallpaper.cjs OUTPUT.json [webgl|canvas]');
  const current=path.join(root,'dist/index.html'), html=await fs.readFile(current,'utf8');
  const cells=await fs.readFile(path.join(root,'src/countryside.js'),'utf8');
  if(!html.includes(cells))throw Error('Rebuild dist/index.html before benchmarking');
  const original=execFileSync('git',['show','ead91c14:src/countryside.js'],{cwd:root,encoding:'utf8'});
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'hifuu-benchmark-'));
  try{
    const control=path.join(dir,'control.html');
    await fs.writeFile(control,html.replace(cells,()=>original));
    const args=['--disable-dev-shm-usage'];
    if(process.env.SOFTWARE_GL==='1')args.push('--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader');
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args});
    try{
      const report={browser:browser.version(),raster:[640,360],softwareGL:process.env.SOFTWARE_GL==='1',rounds:3,frames:samples.length,results:{}};
      for(const mode of only?[only]:['webgl','canvas']){
        const pages={'original-parcels':await loadPage(browser,control,mode),current:await loadPage(browser,current,mode)};
        const batches=cases.map(()=>[]);
        for(let round=-1;round<report.rounds;round++){
          const order=round===1?[3,2,1,0]:(round===2?[2,0,3,1]:[0,1,2,3]);
          for(const index of order){
            const [land,sky]=cases[index], times=round===-1?samples.filter((_,i)=>i%3===0):samples;
            const frameTimes=await measure(pages[land],sky,times);
            if(round>=0)batches[index].push(...frameTimes);
          }
        }
        const rows=cases.map(([land,sky],i)=>{
          const sorted=batches[i].sort((a,b)=>a-b);
          return {land,sky,n:sorted.length,median_ms:quantile(sorted,.5),p95_ms:quantile(sorted,.95)};
        });
        report.results[mode]=rows;
        for(const p of Object.values(pages))await p.close();
        await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');
        console.log(mode,JSON.stringify(rows));
      }
    }finally{await browser.close();}
  }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
