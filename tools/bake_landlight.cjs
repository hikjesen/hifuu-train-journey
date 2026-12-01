// Offline only. Usage: node tools/bake_landlight.cjs (requires @napi-rs/canvas).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {compileFunction} = require('node:vm');
const {createCanvas} = require('@napi-rs/canvas');
const root = path.resolve(__dirname, '..');
const presets = require('../src/sky-presets.json');
const names = ['config/world','core/math','core/geometry','atmos/calendar','terrain/countryside','landlight'];
const source = names.map(n => fs.readFileSync(path.join(root,'src',n+'.js'),'utf8')).join('\n');
const {buildCountryside,makeLandLight,prepareSkyPresets} = compileFunction(source+
  '\nreturn {buildCountryside,makeLandLight,prepareSkyPresets};',['document'])({
    createElement: () => createCanvas(1,1)
  });
const trees = [];
const discard = () => {};
buildCountryside({tri:discard,vtri:discard,quad:discard,box:discard,cyl:discard,sphere:discard,
  tree:(...args)=>trees.push(args)});
(async () => {
  for (const preset of prepareSkyPresets(presets)) {
    const plate=makeLandLight(trees,preset);
    execFileSync('magick',['png:-','-strip','-define','webp:lossless=true',path.join(root,'src',preset.id+'-ground.webp')],
      {input:await plate.encode('png')});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
