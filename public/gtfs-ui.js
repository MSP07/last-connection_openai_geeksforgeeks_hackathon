/* Feed controls for both the offline and Next.js workspaces. */
(function () {
  'use strict';

  const feedApi = globalThis.lastConnectionGtfs;
  const el = id => document.getElementById(id);
  const input = el('gtfs-file');
  const sample = el('gtfs-sample');
  const station = el('gtfs-station');
  const search = el('gtfs-search');
  const serviceDate = el('gtfs-date');
  const inbound = el('gtfs-inbound');
  const outbound = el('gtfs-outbound');
  const load = el('gtfs-load');
  const reset = el('gtfs-reset');
  const shift = el('gtfs-shift');
  const status = el('gtfs-status');
  const sourceStatus = el('scenario-source');
  const groupingHint = el('gtfs-count');

  let feed;
  let feedName;
  let choices = [];
  let importGeneration = 0;
  let scan;

  function option(value, label) {
    const result = document.createElement('option');
    result.value = value;
    result.textContent = label;
    return result;
  }

  function choiceOptions() {
    const selectedArrival = inbound.value;
    const selectedDeparture = outbound.value;
    inbound.replaceChildren(option('', 'Select an arrival route'));
    outbound.replaceChildren(option('', 'Select a departure route'));
    for (const route of choices) {
      if (route.inbound.length) inbound.append(option(route.key, route.label));
      if (route.outbound.length) outbound.append(option(route.key, route.label));
    }
    const available = (select, value) => Array.from(select.options).some(item => item.value === value);
    inbound.value = selectedArrival && available(inbound, selectedArrival) ? selectedArrival : '';
    outbound.value = selectedDeparture && available(outbound, selectedDeparture) ? selectedDeparture : '';
    inbound.disabled = inbound.options.length < 2;
    outbound.disabled = outbound.options.length < 2;
    load.disabled = !inbound.value || !outbound.value;
  }

  function filterStations() {
    const selected = station.value;
    const query = search.value.trim().toLocaleLowerCase();
    const matches = feed.stations.filter(item =>
      (item.name + ' ' + item.id).toLocaleLowerCase().includes(query));
    const visible = matches.slice(0, 80);
    if (selected && !visible.some(item => item.id === selected)) {
      const current = feed.stations.find(item => item.id === selected);
      if (current) visible.unshift(current);
    }
    station.replaceChildren(option('', 'Select a station or stop'));
    for (const item of visible) station.append(option(item.id, item.name + ' · ' + item.id));
    station.value = selected;
    groupingHint.textContent = matches.length.toLocaleString() + ' of ' + feed.stations.length.toLocaleString() +
      ' stations and stops' + (matches.length > 80 ? '. Refine search to see more.' : '.');
  }

  function localDate() {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map(part => String(part).padStart(2, '0')).join('-');
  }

  async function loadFeed(open, label, demo = false) {
    const generation = ++importGeneration;
    scan?.abort();
    load.disabled = true;
    inbound.disabled = true;
    outbound.disabled = true;
    station.disabled = true;
    search.disabled = true;
    serviceDate.disabled = true;
    status.textContent = 'Reading ' + label + '…';
    try {
      const imported = await open();
      if (generation !== importGeneration) return;
      feed = imported;
      feedName = label;
      search.disabled = false;
      station.disabled = false;
      serviceDate.disabled = false;
      serviceDate.min = imported.firstDate;
      serviceDate.max = imported.lastDate;
      const today = localDate();
      serviceDate.value = today < imported.firstDate ? imported.firstDate
        : today > imported.lastDate ? imported.lastDate : today;
      station.replaceChildren();
      search.value = '';
      choices = [];
      choiceOptions();
      filterStations();
      if (demo) {
        station.value = imported.stations[0].id;
        await updateChoices();
        if (generation !== importGeneration || station.value !== imported.stations[0].id) return;
        inbound.value = choices.find(route => route.inbound.length)?.key ?? '';
        outbound.value = choices.find(route => route.outbound.length && route.key !== inbound.value)?.key ?? '';
        load.disabled = !inbound.value || !outbound.value;
      } else {
        status.textContent = 'Feed loaded. Choose a station and service date to find its routes.';
      }
    } catch (failure) {
      if (generation !== importGeneration) return;
      status.textContent = 'Could not open feed. ' + failure.message;
      if (feed) {
        search.disabled = false;
        station.disabled = false;
        serviceDate.disabled = false;
        choiceOptions();
      }
    }
  }

  async function updateChoices() {
    scan?.abort();
    const controller = new AbortController();
    scan = controller;
    choices = [];
    inbound.disabled = true;
    outbound.disabled = true;
    load.disabled = true;
    if (!station.value || !serviceDate.value) {
      choiceOptions();
      status.textContent = 'Choose a station and a service date.';
      return;
    }
    status.textContent = 'Finding scheduled route directions at this station…';
    try {
      const result = await feed.choices(station.value, serviceDate.value, {
        signal: controller.signal,
        onProgress: count => {
          if (!controller.signal.aborted && count % 100000 === 0) {
            status.textContent = 'Checked ' + count.toLocaleString() + ' timetable rows…';
          }
        }
      });
      if (controller.signal.aborted) return;
      choices = result;
      choiceOptions();
      status.textContent = result.length
        ? result.length + ' route directions found. Choose an arrival and a departure.'
        : 'No scheduled arrivals or departures found for this station and service date.';
    } catch (failure) {
      if (controller.signal.aborted) return;
      choiceOptions();
      inbound.disabled = true;
      outbound.disabled = true;
      status.textContent = 'Could not read schedules. ' + failure.message;
    }
  }

  function showScenario(day, arrival, current, proposed, source) {
    el('day').value = day;
    el('arrival').value = arrival;
    el('old').value = current;
    el('proposed').value = proposed;
    sourceStatus.textContent = source;
    el('day').dispatchEvent(new Event('input', { bubbles: true }));
  }

  input.addEventListener('change', () => {
    const file = input.files[0];
    if (file) void loadFeed(() => feedApi.fromZip(file), file.name);
    input.value = '';
  });
  sample.addEventListener('click', () => void loadFeed(feedApi.sample, 'synthetic sample feed', true));
  search.addEventListener('input', filterStations);
  station.addEventListener('change', updateChoices);
  serviceDate.addEventListener('change', updateChoices);
  for (const select of [inbound, outbound]) {
    select.addEventListener('change', () => {
      load.disabled = !inbound.value || !outbound.value;
    });
  }
  load.addEventListener('click', () => {
    if (inbound.value === outbound.value) {
      status.textContent = 'Choose two different route directions to model a transfer.';
      return;
    }
    try {
      if (!el('walk').value) throw new Error('Enter a platform walk in the calculator below.');
      const arrival = choices.find(route => route.key === inbound.value);
      const departure = choices.find(route => route.key === outbound.value);
      const scenario = feedApi.selectTransfer(arrival.inbound, departure.outbound, Number(el('walk').value));
      const current = scenario.current.map(feedApi.formatServiceTime).join(', ');
      const place = feed.stations.find(item => item.id === station.value).name;
      const label = feedName + ' · ' + place + ' · ' + arrival.label + ' to ' + departure.label +
        '. Scheduled baseline from the selected feed. Edit the proposed departures to model a change.';
      showScenario(serviceDate.value, feedApi.formatServiceTime(scenario.arrival), current, current, label);
      shift.disabled = !current;
      status.textContent = scenario.baselineFeasible
        ? 'Loaded the latest arrival that can make the scheduled connection. Edit the proposed departure or try the five-minute change.'
        : 'No arrival could make the scheduled transfer with this walk time. Loaded the latest arrival for inspection.';
    } catch (failure) {
      status.textContent = failure.message;
    }
  });
  shift.addEventListener('click', () => {
    try {
      const current = el('old').value.split(',').map(time => time.trim()).filter(Boolean)
        .map(time => Math.round(api.minutes(time) * 60)).sort((a, b) => a - b);
      if (!current.length) throw new Error('Enter a current departure first.');
      current[current.length - 1] = Math.max(0, current.at(-1) - 300);
      el('proposed').value = current.sort((a, b) => a - b).map(feedApi.formatServiceTime).join(', ');
      el('proposed').dispatchEvent(new Event('input', { bubbles: true }));
    } catch (failure) {
      status.textContent = failure.message;
    }
  });
  reset.addEventListener('click', () => {
    el('walk').value = '4';
    showScenario('2026-11-20', '25:33', '25:40', '25:35',
      'MBTA · Downtown Crossing, Boston · Historical schedule for 20 November 2026. Incoming Red Line toward Broadway, connecting to the Orange Line toward Oak Grove. The proposed departure is a simulation.');
    shift.disabled = false;
    status.textContent = 'Restored the original MBTA example.';
  });
})();
