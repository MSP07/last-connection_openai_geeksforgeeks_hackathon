/* Static GTFS ZIP reader and station-level schedule selection. */
(function (root) {
  'use strict';

  const MiB = 1024 * 1024;
  const MAX_ZIP_BYTES = 96 * MiB;
  const MAX_TABLE_BYTES = 160 * MiB;
  const MAX_DIRECTORY_BYTES = 4 * MiB;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const pause = () => new Promise(resolve => setTimeout(resolve, 0));

  async function zipReader(file) {
    if (file.size > MAX_ZIP_BYTES) throw new Error('Choose a GTFS ZIP under 96 MiB.');
    const offset = Math.max(0, file.size - 65557);
    const tail = new DataView(await file.slice(offset).arrayBuffer());
    let end = tail.byteLength - 22;
    while (end >= 0) {
      if (tail.getUint32(end, true) === 0x06054b50 &&
          end + 22 + tail.getUint16(end + 20, true) === tail.byteLength) break;
      end--;
    }
    if (end < 0) throw new Error('Choose a valid GTFS .zip file.');
    const count = tail.getUint16(end + 10, true);
    const directorySize = tail.getUint32(end + 12, true);
    const directoryOffset = tail.getUint32(end + 16, true);
    if (tail.getUint16(end + 4, true) || tail.getUint16(end + 6, true) ||
        tail.getUint16(end + 8, true) !== count || count === 0xffff ||
        directorySize > MAX_DIRECTORY_BYTES || directoryOffset + directorySize > offset + end) {
      throw new Error('This ZIP layout is unsupported. Choose a regular, single-part GTFS ZIP.');
    }
    const directory = new DataView(await file.slice(directoryOffset, directoryOffset + directorySize).arrayBuffer());
    const files = new Map();
    let position = 0;
    for (let i = 0; i < count; i++) {
      if (position + 46 > directory.byteLength || directory.getUint32(position, true) !== 0x02014b50) {
        throw new Error('The ZIP directory is damaged.');
      }
      const nameLength = directory.getUint16(position + 28, true);
      const next = position + 46 + nameLength + directory.getUint16(position + 30, true) +
        directory.getUint16(position + 32, true);
      if (next > directory.byteLength) throw new Error('The ZIP directory is truncated.');
      const name = decoder.decode(new Uint8Array(directory.buffer, position + 46, nameLength));
      const table = name.split('/').at(-1);
      if (/^(stops|routes|trips|stop_times|calendar|calendar_dates|frequencies)\.txt$/.test(table)) {
        if (files.has(table)) throw new Error('Multiple copies of ' + table + ' are present.');
        files.set(table, {
          flags: directory.getUint16(position + 8, true),
          method: directory.getUint16(position + 10, true),
          compressed: directory.getUint32(position + 20, true),
          size: directory.getUint32(position + 24, true),
          address: directory.getUint32(position + 42, true)
        });
      }
      position = next;
    }
    return {
      has: name => files.has(name),
      async text(name) {
        const entry = files.get(name);
        if (!entry) throw new Error('This feed is missing ' + name + '.');
        if (entry.flags & 1 || ![0, 8].includes(entry.method)) {
          throw new Error('Unsupported encryption or compression in ' + name + '.');
        }
        if (entry.size > MAX_TABLE_BYTES || entry.address + 30 > directoryOffset) {
          throw new Error(name + ' exceeds the supported size or has an invalid ZIP header.');
        }
        const header = new DataView(await file.slice(entry.address, entry.address + 30).arrayBuffer());
        if (header.getUint32(0, true) !== 0x04034b50) throw new Error('Invalid ZIP header in ' + name + '.');
        const start = entry.address + 30 + header.getUint16(26, true) + header.getUint16(28, true);
        if (start + entry.compressed > directoryOffset) throw new Error(name + ' is truncated.');
        const bytes = file.slice(start, start + entry.compressed);
        if (entry.method === 0) {
          if (bytes.size !== entry.size) throw new Error(name + ' has an invalid size.');
          return decoder.decode(await bytes.arrayBuffer());
        }
        if (typeof DecompressionStream === 'undefined') {
          throw new Error('Use a recent Chrome, Edge, or other browser with ZIP decompression support.');
        }
        const reader = bytes.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const chunks = [];
        let actual = 0;
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            actual += value.byteLength;
            if (actual > entry.size) throw new Error(name + ' expands beyond its declared size.');
            chunks.push(value);
          }
        } finally {
          await reader.cancel();
        }
        if (actual !== entry.size) throw new Error(name + ' has an invalid uncompressed size.');
        const output = new Uint8Array(actual);
        let written = 0;
        for (const chunk of chunks) {
          output.set(chunk, written);
          written += chunk.length;
        }
        return decoder.decode(output);
      }
    };
  }

  function* csvRows(text) {
    let row = [];
    let start = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    let position = start;
    let quoted = null;
    while (position < text.length) {
      const character = text[position];
      if (character === '"' && position === start && quoted === null) {
        let close = position + 1;
        const segments = [];
        for (;;) {
          const quote = text.indexOf('"', close);
          if (quote < 0) throw new Error('Unclosed quoted field in a GTFS table.');
          segments.push(text.slice(close, quote));
          if (text[quote + 1] !== '"') {
            position = quote + 1;
            break;
          }
          segments.push('"');
          close = quote + 2;
        }
        quoted = segments.join('');
        continue;
      }
      if (character === ',' || character === '\r' || character === '\n') {
        row.push(quoted ?? text.slice(start, position));
        quoted = null;
        if (character !== ',') {
          if (row.length > 1 || row[0] !== '') yield row;
          row = [];
          if (character === '\r' && text[position + 1] === '\n') position++;
        }
        start = position + 1;
      }
      position++;
    }
    if (row.length || start < text.length) {
      row.push(quoted ?? text.slice(start));
      yield row;
    }
  }

  function table(text, name, required) {
    const rows = csvRows(text);
    const header = rows.next().value ?? [];
    const fields = new Map(header.map((label, position) => [label.trim(), position]));
    for (const column of required) {
      if (!fields.has(column)) throw new Error(name + ' is missing the ' + column + ' column.');
    }
    return { rows, get: (row, column) => row[fields.get(column)] ?? '' };
  }

  function dateKey(date) {
    if (!/^(?:\d{8}|\d{4}-\d{2}-\d{2})$/.test(date)) throw new Error('Choose a valid service date.');
    const text = date.replace(/-/g, '');
    const iso = text.slice(0, 4) + '-' + text.slice(4, 6) + '-' + text.slice(6);
    const instant = new Date(iso + 'T00:00:00Z');
    if (Number.isNaN(instant.getTime()) || instant.toISOString().slice(0, 10) !== iso) {
      throw new Error('Choose a valid service date.');
    }
    return { key: text, iso, weekday: weekdays[instant.getUTCDay()] };
  }

  function createServiceCalendar(weeklyText, exceptionText) {
    const weekly = new Map();
    const exceptions = new Map();
    let minimum = '';
    let maximum = '';
    function addRange(from, to) {
      if (!minimum || from < minimum) minimum = from;
      if (!maximum || to > maximum) maximum = to;
    }
    if (weeklyText !== null) {
      const { rows, get } = table(weeklyText, 'calendar.txt', ['service_id', ...weekdays, 'start_date', 'end_date']);
      for (const row of rows) {
        const start = dateKey(get(row, 'start_date')).key;
        const end = dateKey(get(row, 'end_date')).key;
        if (start > end) throw new Error('A calendar service ends before it starts.');
        weekly.set(get(row, 'service_id'), {
          start, end, days: new Set(weekdays.filter(day => get(row, day) === '1'))
        });
        addRange(start, end);
      }
    }
    if (exceptionText !== null) {
      const { rows, get } = table(exceptionText, 'calendar_dates.txt', ['service_id', 'date', 'exception_type']);
      for (const row of rows) {
        const date = dateKey(get(row, 'date')).key;
        const type = get(row, 'exception_type');
        if (type !== '1' && type !== '2') continue;
        if (!exceptions.has(date)) exceptions.set(date, new Map());
        exceptions.get(date).set(get(row, 'service_id'), type);
        if (type === '1') addRange(date, date);
      }
    }
    if (!minimum) throw new Error('The feed has no scheduled service dates.');
    return {
      firstDate: dateKey(minimum).iso,
      lastDate: dateKey(maximum).iso,
      active(date) {
        const { key, weekday } = dateKey(date);
        const active = new Set();
        for (const [id, service] of weekly) {
          if (key >= service.start && key <= service.end && service.days.has(weekday)) active.add(id);
        }
        for (const [id, type] of exceptions.get(key) ?? []) {
          if (type === '1') active.add(id);
          else active.delete(id);
        }
        return active;
      }
    };
  }

  function createStations(stopsText) {
    const { rows, get } = table(stopsText, 'stops.txt', ['stop_id', 'stop_name']);
    const stops = new Map();
    for (const row of rows) {
      const id = get(row, 'stop_id');
      if (id) stops.set(id, {
        id, name: get(row, 'stop_name') || id, type: get(row, 'location_type') || '0',
        parent: get(row, 'parent_station')
      });
    }
    const stations = new Map();
    for (const stop of stops.values()) {
      if (stop.type !== '0') continue;
      const station = stops.get(stop.parent) ?? stop;
      if (!stations.has(station.id)) stations.set(station.id, { id: station.id, name: station.name, stopIds: new Set() });
      stations.get(station.id).stopIds.add(stop.id);
    }
    return stations;
  }

  function createRoutes(routesText) {
    const { rows, get } = table(routesText, 'routes.txt', ['route_id']);
    return new Map(Array.from(rows, row => {
      const id = get(row, 'route_id');
      return [id, get(row, 'route_short_name') || get(row, 'route_long_name') || id];
    }));
  }

  function createTrips(tripsText) {
    const { rows, get } = table(tripsText, 'trips.txt', ['trip_id', 'route_id', 'service_id']);
    return new Map(Array.from(rows, row => [get(row, 'trip_id'), {
      route: get(row, 'route_id'), service: get(row, 'service_id'),
      direction: get(row, 'direction_id'), headsign: get(row, 'trip_headsign')
    }]));
  }

  function parseServiceTime(time) {
    const match = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(time);
    if (!match) return null;
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  }

  async function scanEvents(text, stopIds, trips, signal, onProgress) {
    const { rows, get } = table(text, 'stop_times.txt', ['trip_id', 'stop_id', 'arrival_time', 'departure_time']);
    const events = [];
    let count = 0;
    for (const row of rows) {
      if (++count % 25000 === 0) {
        onProgress?.(count);
        await pause();
        signal?.throwIfAborted();
      }
      if (!stopIds.has(get(row, 'stop_id'))) continue;
      const trip = trips.get(get(row, 'trip_id'));
      if (!trip) continue;
      const pickup = get(row, 'pickup_type');
      const dropoff = get(row, 'drop_off_type');
      const arrival = !dropoff || dropoff === '0' ? parseServiceTime(get(row, 'arrival_time')) : null;
      const departure = !pickup || pickup === '0' ? parseServiceTime(get(row, 'departure_time')) : null;
      if (arrival !== null || departure !== null) events.push({ trip, arrival, departure });
    }
    return events;
  }

  function choicesFor(events, active, routes) {
    const groups = new Map();
    for (const event of events) {
      const { trip, arrival, departure } = event;
      if (!active.has(trip.service)) continue;
      const key = JSON.stringify([trip.route, trip.direction, trip.direction === '' ? trip.headsign : '']);
      if (!groups.has(key)) groups.set(key, {
        key, route: trip.route, direction: trip.direction, headsigns: new Set(), inbound: [], outbound: []
      });
      const group = groups.get(key);
      if (trip.headsign) group.headsigns.add(trip.headsign);
      if (arrival !== null) group.inbound.push(arrival);
      if (departure !== null) group.outbound.push(departure);
    }
    const ordered = Array.from(groups.values(), group => {
      const heads = Array.from(group.headsigns).sort();
      const suffix = heads.length ? ' → ' + heads.slice(0, 2).join(' / ') + (heads.length > 2 ? ' / …' : '') : '';
      const direction = group.direction === '' ? '' : ' · Direction ' + group.direction;
      return {
        key: group.key,
        label: (routes.get(group.route) ?? group.route) + direction + suffix,
        inbound: [...new Set(group.inbound)].sort((a, b) => a - b),
        outbound: [...new Set(group.outbound)].sort((a, b) => a - b)
      };
    });
    return ordered.sort((a, b) => a.label.localeCompare(b.label));
  }

  function selectTransfer(inbound, outbound, walk) {
    if (!inbound.length || !outbound.length) throw new Error('Choose routes with both an arrival and a departure.');
    if (!Number.isFinite(walk) || walk < 0) throw new Error('Enter a nonnegative transfer time.');
    const last = outbound.at(-1);
    const latestFeasible = inbound.findLast(time => time <= last - Math.round(walk * 60));
    const arrival = latestFeasible ?? inbound.at(-1);
    return {
      arrival,
      current: outbound.filter(time => time >= arrival),
      last,
      baselineFeasible: latestFeasible !== undefined
    };
  }

  function formatServiceTime(seconds) {
    const two = value => String(value).padStart(2, '0');
    const mins = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    const hhmm = two(Math.floor(mins / 60)) + ':' + two(mins % 60);
    return remaining ? hhmm + ':' + two(remaining) : hhmm;
  }

  async function openFeed(source) {
    const required = ['stops.txt', 'routes.txt', 'trips.txt', 'stop_times.txt'];
    for (const name of required) {
      if (!source.has(name)) throw new Error('This feed is missing ' + name + '.');
    }
    const optional = name => source.has(name) ? source.text(name) : Promise.resolve(null);
    const [stops, routes, trips, weekly, exceptions, frequencies] = await Promise.all([
      source.text('stops.txt'), source.text('routes.txt'), source.text('trips.txt'),
      optional('calendar.txt'), optional('calendar_dates.txt'), optional('frequencies.txt')
    ]);
    const stations = createStations(stops);
    if (!stations.size) throw new Error('This feed contains no boardable stations or stops.');
    const routeNames = createRoutes(routes);
    const tripIndex = createTrips(trips);
    if (frequencies !== null) {
      const { rows, get } = table(frequencies, 'frequencies.txt', ['trip_id']);
      for (const row of rows) tripIndex.delete(get(row, 'trip_id'));
    }
    const calendar = createServiceCalendar(weekly, exceptions);
    const catalog = Array.from(stations.values(), ({ id, name }) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    const recentEvents = new Map();
    let textPromise;
    return {
      stations: catalog,
      firstDate: calendar.firstDate,
      lastDate: calendar.lastDate,
      async choices(stationId, date, { signal, onProgress } = {}) {
        const station = stations.get(stationId);
        if (!station) throw new Error('Select a station from the feed.');
        signal?.throwIfAborted();
        const active = calendar.active(date);
        if (!active.size) return [];
        if (!recentEvents.has(stationId)) {
          textPromise ??= source.text('stop_times.txt').catch(error => {
            textPromise = null;
            throw error;
          });
          const text = await textPromise;
          signal?.throwIfAborted();
          const events = await scanEvents(text, station.stopIds, tripIndex, signal, onProgress);
          signal?.throwIfAborted();
          recentEvents.set(stationId, events);
          if (recentEvents.size > 3) recentEvents.delete(recentEvents.keys().next().value);
        }
        return choicesFor(recentEvents.get(stationId), active, routeNames);
      }
    };
  }

  const demoTables = {
    'stops.txt': 'stop_id,stop_name,location_type,parent_station\nsquare,"Harbor Square, Demo",1,\nsq_i,North platform,0,square\nsq_o,East platform,0,square\njunction,Market Junction,1,\nmk_i,North platform,0,junction\nmk_o,East platform,0,junction\n',
    'routes.txt': 'route_id,route_short_name\nnorth,North\nwater,Waterfront\n',
    'trips.txt': 'trip_id,route_id,service_id,direction_id,trip_headsign\nn1,north,night,0,Downtown\nn2,north,night,0,Downtown\nw1,water,night,1,Harbor\nw2,water,night,1,Harbor\n',
    'calendar_dates.txt': 'service_id,date,exception_type\nnight,20261120,1\n',
    'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\nn1,25:29:00,25:29:00,mk_i,1,1,0\nn1,25:33:00,25:33:00,sq_i,2,1,0\nn2,25:37:00,25:37:00,mk_i,1,1,0\nn2,25:42:00,25:42:00,sq_i,2,1,0\nw1,25:34:00,25:34:00,mk_o,1,0,1\nw1,25:40:00,25:40:00,sq_o,2,0,1\nw2,25:41:30,25:41:30,mk_o,1,0,1\nw2,25:46:30,25:46:30,sq_o,2,0,1\n'
  };

  const gtfs = {
    fromZip: async file => openFeed(await zipReader(file)),
    sample: () => openFeed({
      has: name => Object.hasOwn(demoTables, name),
      text: async name => demoTables[name]
    }),
    formatServiceTime, selectTransfer
  };

  if (typeof module !== 'undefined') {
    module.exports = { ...gtfs, csvRows, createServiceCalendar, dateKey, openFeed };
  } else {
    root.lastConnectionGtfs = gtfs;
  }
})(globalThis);
