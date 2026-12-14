import csv, datetime, hashlib, io, json, pathlib, sys, zipfile
p = pathlib.Path(sys.argv[1])
with zipfile.ZipFile(p) as z:
 def rows(name):
  return csv.DictReader(io.TextIOWrapper(z.open(name+'.txt'), encoding='utf-8-sig'))
 stops = {s['stop_id'] for s in rows('stops') if s['parent_station']=='place-dwnxg'}
 calendars=list(rows('calendar')); exceptions=list(rows('calendar_dates'))
 start=min(r['start_date'] for r in calendars)
 day=datetime.datetime.strptime(start,'%Y%m%d').date()
 for _ in range(120):
  stamp=day.strftime('%Y%m%d')
  active={r['service_id'] for r in calendars if r['start_date']<=stamp<=r['end_date'] and r[day.strftime('%A').lower()]=='1'}
  for e in exceptions:
   if e['date']==stamp:
    (active.add if e['exception_type']=='1' else active.discard)(e['service_id'])
  trips={r['trip_id']:r for r in rows('trips') if r['service_id'] in active and r['route_id'] in ('Orange','Red')}
  if day.weekday()<5 and {r['route_id'] for r in trips.values()}=={'Orange','Red'}: break
  day+=datetime.timedelta(days=1)
 events={'Red':[],'Orange':[]}
 for s in rows('stop_times'):
  t=trips.get(s['trip_id'])
  if not t or s['stop_id'] not in stops: continue
  if t['route_id']=='Orange' and t['trip_headsign']!='Oak Grove': continue
  v=s['departure_time' if t['route_id']=='Orange' else 'arrival_time']
  if not v or not v.endswith(':00'): continue
  h,m,_=map(int,v.split(':'))
  events[t['route_id']].append((60*h+m,v[:5],t['trip_id'],s['stop_id'],t['trip_headsign']))
 if not events['Orange']: raise ValueError('No qualifying Oak Grove trip')
 last=max(events['Orange'])
 # Verify every scheduled outbound, including any with nonzero seconds, before calling this the last.
 for s in rows('stop_times'):
  t=trips.get(s['trip_id'])
  if t and t['route_id']=='Orange' and t['trip_headsign']=='Oak Grove' and s['stop_id'] in stops:
   assert s['departure_time']<=last[1]+':00'
 red=max(r for r in events['Red'] if r[0]<=last[0]-4)
 prev=max((r[0] for r in events['Orange'] if r[0]<last[0]),default=-1)
 assert prev<red[0]+4
 fmt=lambda v:f'{v//60:02d}:{v%60:02d}'
 data=dict(day=str(day), arrival=red[1], current=last[1], proposed=fmt(red[0]+2), minimum=fmt(red[0]+4),arrivalTrip=red[2],departureTrip=last[2],arrivalStop=red[3],departureStop=last[3],arrivalDirection=red[4],sha256=hashlib.sha256(p.read_bytes()).hexdigest())
 print(json.dumps(data))

