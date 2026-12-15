const get=id=>document.getElementById(id);
function formatMargin(minutes) {
  const seconds = Math.abs(Math.round(minutes * 60));
  const sign = minutes < 0 ? '-' : '+';
  const fullMinutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (!remainder) return sign + fullMinutes + ' min';
  return sign + (fullMinutes ? fullMinutes + ' min ' : '') + remainder + ' sec';
}
function render(){
  try {
    const day=get('day').value;
    if(!day || get('walk').value==='') throw Error('Enter a date and transfer time.');
    const journey={day,arrival:get('arrival').value.trim(),walk:Number(get('walk').value)};
    const trips=id=>get(id).value.split(',').map(t=>t.trim()).filter(Boolean).map(time=>({day,time}));
    const result=api.compare(journey,trips('old'),trips('proposed'));
    get('status').textContent=result.lost?'Last connection lost':result.proposed.possible?'Connection available':'No feasible scheduled transfer';
    const times=s=>s.eligible.map(t=>t.time+'  /  '+formatMargin(t.margin)).join(', ') || 'No departures';
    get('detail').textContent='Current   '+times(result.old)+'\nProposed  '+times(result.proposed)+'\n\nMargin includes the walk between platforms.';
  }catch(e){get('status').textContent='Check schedule';get('detail').textContent=e.message;}
}
document.addEventListener('input',render);render();
