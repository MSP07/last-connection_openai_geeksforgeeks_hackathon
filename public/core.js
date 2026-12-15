'use strict';
function minutes(time) {
  if (!/^\d{2,3}:[0-5]\d(?::[0-5]\d)?$/.test(time)) {
    throw Error('Enter service time as HH:MM or HH:MM:SS (24:xx for after midnight).');
  }
  const [hours, wholeMinutes, seconds = 0] = time.split(':').map(Number);
  return (hours * 3600 + wholeMinutes * 60 + seconds) / 60;
}
function compare(journey, before, after) {
  if (!Number.isFinite(journey.walk) || journey.walk < 0) throw Error('Enter a nonnegative transfer time.');
  const ready = Math.round(minutes(journey.arrival) * 60) + Math.round(journey.walk * 60);
  function assess(trips) {
    const eligible = trips.filter(t => t.day === journey.day)
      .map(t => ({ ...t, margin: (Math.round(minutes(t.time) * 60) - ready) / 60 }))
      .sort((a, b) => a.margin - b.margin);
    return {eligible, possible:eligible.some(t=>t.margin>=0)};
  }
  const old=assess(before), proposed=assess(after);
  return {old,proposed,lost:old.possible && !proposed.possible};
}
const api={title:'Last Connection',minutes,compare};
if(typeof module!=='undefined') module.exports=api;
