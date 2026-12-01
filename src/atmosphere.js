// Equirectangular coordinates are measured from the top of the source images.
// The film opens at the same sky alignment as the original still.
const SKY_WIND_HEIGHT = 7600;
function cloudOffset(time) {
  const seconds = time - 13.6;
  return [(TRAIN_SPEED - 34) * seconds / SKY_WIND_HEIGHT, 29 * seconds / SKY_WIND_HEIGHT];
}
const solarAz = -42.8 * DEG, solarAlt = 7.7 * DEG;
const lunarAz = 19.2 * DEG, lunarAlt = 19.65 * DEG;
const lunar = {
  u: .5 + lunarAz / TAU, v: .5 - lunarAlt / Math.PI,
  direction: [Math.sin(lunarAz) * Math.cos(lunarAlt), Math.sin(lunarAlt), -Math.cos(lunarAz) * Math.cos(lunarAlt)],
  scaleX: 360 * Math.cos(lunarAlt) / .37, scaleY: 180 / .37,
  east: Math.cos(solarAlt) * Math.sin(solarAz - lunarAz),
  up: Math.sin(solarAlt) * Math.cos(lunarAlt) -
      Math.cos(solarAlt) * Math.sin(lunarAlt) * Math.cos(solarAz - lunarAz),
  depth: -(Math.sin(solarAlt) * Math.sin(lunarAlt) +
      Math.cos(solarAlt) * Math.cos(lunarAlt) * Math.cos(solarAz - lunarAz))
};

function mixSkyTexels(a, b, fraction) {
  if (a === b) return a;
  const weight = Math.round(fraction * 256), rest = 256 - weight;
  // The empty byte between each pair of channels holds the fractional bits.
  // Both pairs round exactly as four independent 8-bit linear blends.
  const pair = 0x00ff00ff, round = 0x00800080;
  const rb = (a & pair) * rest + (b & pair) * weight + round;
  const ga = ((a >>> 8) & pair) * rest + ((b >>> 8) & pair) * weight + round;
  return ((rb >>> 8 & pair) | (ga & 0xff00ff00)) >>> 0;
}

// Star plates are opaque RGB. Use the unused alpha byte to mark footprints
// that need interpolation. If all four corners share the upper seven bits of
// every channel, a single texel is within one 8-bit level of the filtered one.
function readStarPlate(image, width) {
  const plate = readPlate(image, width);
  const {w, h, data} = plate;
  for (let y = 0; y < h; y++) {
    const row = y * w, next = Math.min(y + 1, h - 1) * w;
    for (let x = 0; x < w; x++) {
      const right = (x + 1) & (w - 1), index = row + x, color = data[index];
      const difference = (color ^ data[row + right]) | (color ^ data[next + x]) | (color ^ data[next + right]);
      if (!(difference & 0xfefefe)) data[index] = color & 0xffffff;
    }
  }
  return plate;
}

function sampleStars(field, u, v) {
  const x = u * field.w - .5, y = clamp(v * 2 * field.h - .5, 0, field.h - 1);
  const ix = Math.floor(x), iy = Math.floor(y), mask = field.w - 1;
  const left = ix & mask, top = iy * field.w, first = field.data[top + left];
  if (!(first >>> 24)) return first;
  const right = (ix + 1) & mask, bottom = Math.min(iy + 1, field.h - 1) * field.w;
  return mixSkyTexels(mixSkyTexels(first, field.data[top + right], x - ix),
    mixSkyTexels(field.data[bottom + left], field.data[bottom + right], x - ix), y - iy) & 0xffffff;
}

class SoftwareSkyLayers {
  constructor(image, preset) {
    this.preset=preset;
    if(preset.night){
      const stars=byId('starfield');
      this.stars=readStarPlate(stars,4096);
      this.waterStars=readStarPlate(stars,1024);
    }
    const plate = readPlate(image, 2048);
    this.width = plate.w;
    this.height = plate.h;
    this.pixels = plate.data;
    // Filtering in premultiplied space keeps the edges of fine ice clouds coloured.
    for (let i = 0; i < this.pixels.length; i++) {
      const p = this.pixels[i], a = p >>> 24, weight = a / 255;
      this.pixels[i] = (a << 24 | Math.round((p >>> 16 & 255) * weight) << 16 |
        Math.round((p >>> 8 & 255) * weight) << 8 | Math.round((p & 255) * weight)) >>> 0;
    }
  }
  optics(u, v) {
    if (v >= .5) return 0;
    const x = Math.floor(u * this.width) & (this.width - 1);
    const y = clamp(Math.floor(v * this.height), 0, this.height / 2 - 1);
    return this.pixels[y * this.width + x];
  }
  cirrus(u, v) {
    const w = this.width, h = this.height, band = h / 2;
    const x = u * w - .5, y = clamp(v * h - .5, 0, band - 1);
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const left = ix & (w - 1), right = (ix + 1) & (w - 1);
    const top = (band + iy) * w, bottom = Math.min(h - 1, band + iy + 1) * w;
    const p = this.pixels;
    return mixSkyTexels(mixSkyTexels(p[top + left], p[top + right], fx),
      mixSkyTexels(p[bottom + left], p[bottom + right], fx), fy);
  }
  composite(base, optics, worldU, worldV, cloudU, cloudV, onWater=false) {
    const ice = this.cirrus(cloudU, cloudV);
    const mx = (worldU - lunar.u) * lunar.scaleX, my = (lunar.v - worldV) * lunar.scaleY;
    const radius2 = this.preset.moon ? mx * mx + my * my : 2;
    const star = this.preset.night && worldV < .5 ? sampleStars(onWater ? this.waterStars : this.stars, worldU, worldV) : 0;
    if (!ice && radius2 >= 1.3225) {
      if (!star) return base;
      const gain = (optics >>> 24) / 255;
      return rgbWord((base & 255) + gain * (star & 255) + .5,
        (base >>> 8 & 255) + gain * (star >>> 8 & 255) + .5,
        (base >>> 16 & 255) + gain * (star >>> 16 & 255) + .5);
    }
    const transmission = (optics >>> 24) / 255, cover = (ice >>> 24) / 255;
    const airR = optics & 255, airG = optics >>> 8 & 255, airB = optics >>> 16 & 255;
    let r = (base & 255) + transmission * (ice & 255) - cover * airR;
    let g = (base >>> 8 & 255) + transmission * (ice >>> 8 & 255) - cover * airG;
    let b = (base >>> 16 & 255) + transmission * (ice >>> 16 & 255) - cover * airB;
    if(star){
      const gain=transmission*(1-cover);
      r+=gain*(star&255);g+=gain*(star>>>8&255);b+=gain*(star>>>16&255);
    }
    if (radius2 < 1.3225) {
      const incidence = mx * lunar.east + my * lunar.up + Math.sqrt(Math.max(0, 1 - radius2)) * lunar.depth;
      const light = smooth(-.045, .17, incidence) * (.88 + .12 * Math.sqrt(Math.max(0, incidence)));
      const disc = (1 - smooth(.87, 1.15, Math.sqrt(radius2))) * (1 - cover);
      const dark = .055 * (1 - light), air = light + dark;
      r += disc * (transmission * (255 * light + 182 * dark) - air * airR);
      g += disc * (transmission * (244 * light + 194 * dark) - air * airG);
      b += disc * (transmission * (216 * light + 225 * dark) - air * airB);
    }
    return rgbWord(r + .5, g + .5, b + .5);
  }
}
