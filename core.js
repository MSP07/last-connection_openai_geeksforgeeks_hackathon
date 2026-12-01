'use strict';
function minutes(time) {
  if (!/^\d{2}:[0-5]\d$/.test(time)) throw Error('Enter service time as HH:MM (24:xx for after midnight).');
  const [h,m] = time.split(':').map(Number);
  return h*60+m;
}
function compare(journey, before, after) {
  if (!Number.isFinite(journey.walk) || journey.walk < 0) throw Error('Enter a nonnegative transfer time.');
  const ready = minutes(journey.arrival) + journey.walk;
  function assess(trips) {
    const eligible = trips.filter(t => t.day === journey.day).map(t => ({...t,margin:minutes(t.time)-ready})).sort((a,b)=>a.margin-b.margin);
    return {eligible, possible:eligible.some(t=>t.margin>=0)};
  }
  const old=assess(before), proposed=assess(after);
  return {old,proposed,lost:old.possible && !proposed.possible};
}
const api={title:'Last Connection',minutes,compare};
if(typeof module!=='undefined') module.exports=api;
