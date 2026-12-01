// The calendar is supplied with a local Date, independently of the journey clock.
function skyAtLocalDate(presets, date) {
  const hour = date.getHours();
  return presets.find(({startLocalHour: start, endLocalHour: end}) =>
    start < end ? hour >= start && hour < end : hour >= start || hour < end);
}

function prepareSkyPresets(presets) {
  const lighting = {
    gold_dawn: {
      ambient:[.83,.75,.72], direct:[.34,.26,.14], tree:[1.02,.94,.84], haze:[.74,.64,.59],
      water:[.22,.27,.33], glint:[1,.69,.28], portal:.33, cabin:.96,
      shadowFloor:[151,155,180]
    },
    pink_sky: {
      ambient:[.86,.845,.84], direct:[.25,.21,.135], tree:[1,1,1], haze:[.692,.616,.592],
      water:[.210,.300,.312], glint:[1,.67,.31], portal:.32, cabin:1,
      shadowFloor:[161,168,179]
    },
    starry_night: {
      ambient:[.27,.33,.46], direct:[.023,.026,.032], tree:[.30,.38,.52], haze:[.17,.22,.32],
      water:[.082,.123,.20], glint:[0,0,0], portal:.065, cabin:.53,
      shadowFloor:[224,232,240]
    }
  };
  return presets.map(p => {
    const az=p.sun_az_deg*DEG, alt=p.sun_alt_deg*DEG;
    const solar=[Math.sin(az)*Math.cos(alt),Math.sin(alt),-Math.cos(az)*Math.cos(alt)];
    return {...p, ...lighting[p.id], solar, night:p.id==='starry_night', moon:p.id==='pink_sky'};
  });
}
