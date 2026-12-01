// The calendar is supplied with a local Date, independently of the journey clock.
function skyAtLocalDate(presets, date) {
  const hour = date.getHours();
  return presets.find(({startLocalHour: start, endLocalHour: end}) =>
    start < end ? hour >= start && hour < end : hour >= start || hour < end);
}

function prepareSkyPresets(presets) {
  return presets.map(p => {
    const az=p.sun_az_deg*DEG, alt=p.sun_alt_deg*DEG;
    const solar=[Math.sin(az)*Math.cos(alt),Math.sin(alt),-Math.cos(az)*Math.cos(alt)];
    return {...p, solar, night:p.id==='starry_night', moon:p.id==='pink_sky'};
  });
}
