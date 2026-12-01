'use strict';

const assert = require('node:assert/strict');
const presets = require('../docs/sky-cycle/wallpaper-presets.json');

function coversHour(preset, hour) {
  const { startLocalHour, endLocalHour } = preset;
  if (startLocalHour < endLocalHour) return hour >= startLocalHour && hour < endLocalHour;
  return hour >= startLocalHour || hour < endLocalHour;
}

const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {compileFunction} = require('node:vm');
const select = compileFunction(readFileSync(join(__dirname,'../src/local-sky.js'),'utf8') +
  '\nreturn skyAtLocalDate;')();
const wallpaperSkyAt = date => select(presets,date);

function checkSchedule() {
  const dawn = 'gold_dawn', pink = 'pink_sky', stars = 'starry_night';
  const local = (hour, minute = 0, second = 0, millisecond = 0) =>
    new Date(2026, 6, 16, hour, minute, second, millisecond);

  assert.equal(presets.length, 3);
  for (let hour = 0; hour < 24; hour++) {
    assert.equal(presets.filter(preset => coversHour(preset, hour)).length, 1);
  }
  const counts = new Map();
  for (let seconds = 0; seconds < 24 * 3600; seconds++) {
    const date = local(0, 0, seconds);
    const id = wallpaperSkyAt(date).id;
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  assert.deepEqual(counts, new Map([[dawn, 4 * 3600], [pink, 9 * 3600], [stars, 11 * 3600]]));

  for (const [hour, before, after] of [[6, stars, dawn], [10, dawn, pink], [19, pink, stars], [24, stars, stars]]) {
    assert.equal(wallpaperSkyAt(local(hour, 0, 0, -1)).id, before);
    assert.equal(wallpaperSkyAt(local(hour)).id, after);
  }

  // Record the exact elapsed second of each change during uninterrupted route loops.
  function changesDuring(start, duration) {
    const changes = [];
    for (let elapsed = 0; elapsed < duration; elapsed++) {
      const id = wallpaperSkyAt(new Date(start.getTime() + elapsed * 1000)).id;
      if (!changes.length || changes[changes.length - 1][1] !== id) changes.push([elapsed, id]);
    }
    return changes;
  }
  const lapSeconds = 216;
  for (const [start, id] of [[local(8), dawn], [local(14), pink], [local(23, 59), stars]]) {
    assert.deepEqual(changesDuring(start, 3 * lapSeconds), [[0, id]]);
  }
  for (const [hour, before, after] of [[6, stars, dawn], [10, dawn, pink], [19, pink, stars]]) {
    assert.deepEqual(changesDuring(local(hour, -2), lapSeconds), [[0, before], [120, after]]);
  }
  // The second read may follow a paused frame, sleep, or a backward clock adjustment.
  assert.deepEqual([local(18, 50), local(21, 10), local(8)].map(date => wallpaperSkyAt(date).id),
                   [pink, stars, dawn]);
}

if (require.main === module) {
  checkSchedule();
  console.log('Passed: 24 local hours, 3 complete routes repeated, all boundaries, midnight and clock jumps.');
}

module.exports = { wallpaperSkyAt };
