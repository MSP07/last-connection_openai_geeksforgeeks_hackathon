const assert = require('node:assert/strict');
const test = require('node:test');
const { crc32, deflateRawSync } = require('node:zlib');
const gtfs = require('./gtfs.js');
const { compare } = require('./core.js');

const day = '2026-11-20';
const coreTables = {
  'stops.txt': 'stop_id,stop_name,location_type,parent_station\n"' +
    'transfer","Harbor, Central",1,\nnorth,North,0,transfer\nsouth,South,0,transfer\nstandalone,Standalone,0,\n',
  'routes.txt': 'route_id,route_short_name\nA,Arrival\nD,Departure\n',
  'trips.txt': 'trip_id,route_id,service_id,direction_id,trip_headsign\na1,A,wk,0,Central\na2,A,wk,0,Central\nd1,D,holiday,1,Waterfront\nwrong,D,wk,1,Waterfront\nfreq,D,holiday,1,Waterfront\n',
  'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nwk,1,1,1,1,1,0,0,20261101,20261130\n',
  'calendar_dates.txt': 'service_id,date,exception_type\nwk,20261121,2\nholiday,20261120,1\n',
  'frequencies.txt': 'trip_id,start_time,end_time,headway_secs\nfreq,25:40:00,26:10:00,600\n',
  'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\n' +
    'a1,25:33:15,25:33:15,north,1,1,0\n' +
    'a2,25:37:16,25:37:16,north,1,1,0\n' +
    'a2,25:47:00,25:47:00,north,2,1,1\n' +
    'd1,25:41:15,25:41:15,south,1,0,1\n' +
    'wrong,26:00:00,26:00:00,south,1,1,1\n' +
    'freq,26:30:00,26:30:00,south,1,0,1\n'
};

function makeZip(tables, method = 8) {
  const bodies = [];
  const records = [];
  let offset = 0;
  for (const [path, value] of Object.entries(tables)) {
    const name = Buffer.from('feed/' + path);
    const plain = Buffer.from(value);
    const data = method === 8 ? deflateRawSync(plain) : plain;
    const checksum = crc32(plain);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(method, 8);
    header.writeUInt32LE(checksum, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(plain.length, 22);
    header.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(checksum, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(plain.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    bodies.push(header, name, data);
    records.push(entry, name);
    offset += header.length + name.length + data.length;
  }
  const directory = Buffer.concat(records);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(records.length / 2, 8);
  end.writeUInt16LE(records.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Blob([...bodies, directory, end]);
}

test('reads quoted UTF-8 CSV fields, embedded newlines, BOM and CRLF', () => {
  assert.deepEqual([...gtfs.csvRows('\ufeffa,b,c\r\n1,"Harbor, ""Central""","line one\nline two"\r\n2,plain,')], [
    ['a', 'b', 'c'], ['1', 'Harbor, "Central"', 'line one\nline two'], ['2', 'plain', '']
  ]);
});

test('regular service includes only enabled weekdays and calendar exceptions override it', () => {
  const weekly = coreTables['calendar.txt'];
  const exceptions = 'service_id,date,exception_type\nwk,20261120,2\nholiday,20261120,1\n';
  const calendar = gtfs.createServiceCalendar(weekly, exceptions);
  assert.deepEqual([...calendar.active(day)], ['holiday']);
  assert.deepEqual([...calendar.active('2026-11-23')], ['wk']);
  assert.deepEqual([...calendar.active('2026-11-22')], []);
  assert.deepEqual([...calendar.active('2026-12-04')], []);
  assert.throws(() => calendar.active('2026-11-31'), /valid service date/);
});

test('accepts a nested deflated ZIP and groups child platforms under their station', async () => {
  const feed = await gtfs.fromZip(makeZip(coreTables));
  assert.deepEqual(feed.stations, [
    { id: 'transfer', name: 'Harbor, Central' }, { id: 'standalone', name: 'Standalone' }
  ]);
  const directions = await feed.choices('transfer', day);
  assert.equal(directions.length, 2);
  const arrivals = directions.find(route => route.inbound.length);
  const departures = directions.find(route => route.outbound.length);
  assert.deepEqual(arrivals.inbound.map(gtfs.formatServiceTime), ['25:33:15', '25:37:16']);
  assert.deepEqual(departures.outbound.map(gtfs.formatServiceTime), ['25:41:15']);
  assert.deepEqual(await feed.choices('transfer', '2026-11-21'), []);
});

test('reads a stored ZIP with an exceptions-only service calendar', async () => {
  const { 'calendar.txt': _weekly, ...tables } = coreTables;
  const feed = await gtfs.fromZip(makeZip(tables, 0));
  assert.equal(feed.firstDate, day);
  assert.equal(feed.lastDate, day);
  assert.deepEqual(await feed.choices('transfer', '2026-11-23'), []);
  const directions = await feed.choices('transfer', day);
  assert.deepEqual(directions[0].outbound.map(gtfs.formatServiceTime), ['25:41:15']);
});

test('selects the latest arrival with enough walking time using seconds', async () => {
  const feed = await gtfs.fromZip(makeZip(coreTables));
  const choices = await feed.choices('transfer', day);
  const arrivals = choices.find(route => route.inbound.length).inbound;
  const departures = choices.find(route => route.outbound.length).outbound;
  const result = gtfs.selectTransfer(arrivals, departures, 4);
  assert.equal(gtfs.formatServiceTime(result.arrival), '25:33:15');
  assert.equal(result.baselineFeasible, true);
  assert.deepEqual(gtfs.selectTransfer(arrivals, departures, 30).current, departures);
  assert.equal(gtfs.selectTransfer(arrivals, departures, 30).baselineFeasible, false);
  assert.deepEqual(gtfs.selectTransfer([95_000], departures, 4).current, []);
});

test('calculator treats departure one second before readiness as missed', () => {
  const trip = time => ({ day, time });
  const result = compare({ day, arrival: '25:37:15', walk: 4 }, [trip('25:41:15')], [trip('25:41:14')]);
  assert.equal(result.old.eligible[0].margin, 0);
  assert.equal(result.proposed.eligible[0].margin, -1 / 60);
  assert.equal(result.lost, true);
});

test('reports unreadable feeds and required table errors without changing existing scenarios', async () => {
  await assert.rejects(gtfs.fromZip(new Blob(['Read me'])), /valid GTFS/);
  await assert.rejects(gtfs.fromZip(makeZip({ 'stops.txt': coreTables['stops.txt'] })), /missing routes\.txt/);
  const feed = await gtfs.sample();
  const aborter = new AbortController();
  aborter.abort();
  await assert.rejects(feed.choices('square', day, { signal: aborter.signal }), { name: 'AbortError' });
});

test('built-in synthetic feed supports transfers at two different stations', async () => {
  const feed = await gtfs.sample();
  assert.deepEqual(feed.stations.map(item => item.name), ['Harbor Square, Demo', 'Market Junction']);
  for (const station of feed.stations) {
    const choices = await feed.choices(station.id, day);
    const arrivals = choices.find(route => route.inbound.length).inbound;
    const departures = choices.find(route => route.outbound.length).outbound;
    assert.equal(gtfs.selectTransfer(arrivals, departures, 4).baselineFeasible, true);
  }
});
