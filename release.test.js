const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function read(path) {
  return readFileSync(join(__dirname, path), 'utf8');
}

test('offline workspace ships the same engine and controls as the Next.js workspace', () => {
  for (const filename of ['core.js', 'app.js', 'gtfs.js', 'gtfs-ui.js']) {
    assert.equal(read(filename), read('public/' + filename));
    assert.ok(read('index.html').includes('src="' + filename + '"'));
    assert.ok(read('public/workspace.html').includes('src="' + filename + '"'));
  }
  assert.equal(read('index.html'), read('public/workspace.html'));
  assert.match(read('present.html'), /href="\.\/index\.html"/);
});

test('offline workspace reports the historical and simulated transfer margins', () => {
  const html = read('index.html');
  const fields = new Map();
  for (const [, id, value] of html.matchAll(/<input[^>]*\bid="([^"]+)"[^>]*\bvalue="([^"]*)"/g)) {
    fields.set(id, { value });
  }
  fields.set('status', {});
  fields.set('detail', {});
  let onInput;
  const context = vm.createContext({
    document: {
      getElementById: (id) => fields.get(id),
      addEventListener: (type, listener) => {
        assert.equal(type, 'input');
        onInput = listener;
      }
    }
  });

  vm.runInContext(read('core.js'), context);
  vm.runInContext(read('app.js'), context);
  assert.equal(fields.get('status').textContent, 'Last connection lost');
  assert.match(fields.get('detail').textContent, /25:40\s+\/\s+\+3 min/);
  assert.match(fields.get('detail').textContent, /25:35\s+\/\s+-2 min/);

  fields.get('proposed').value = '25:37';
  onInput();
  assert.equal(fields.get('status').textContent, 'Connection available');
  assert.match(fields.get('detail').textContent, /25:37\s+\/\s+\+0 min/);
});

test('sample feed controls load an interchange, simulate a loss, and reset the original scenario', async () => {
  const html = read('index.html');
  const controls = new Map(Array.from(html.matchAll(/\bid="([^"]+)"/g), ([, id]) => [id, {
    value: '', options: [], listeners: new Map(), textContent: '', disabled: false,
    addEventListener(type, handler) { this.listeners.set(type, handler); },
    replaceChildren(...items) { this.options = items; },
    append(item) { this.options.push(item); },
    dispatchEvent(event) { this.listeners.get(event.type)?.(event); documentEvents.get(event.type)?.(event); }
  }]));
  for (const [, id, value] of html.matchAll(/<input[^>]*\bid="([^"]+)"[^>]*\bvalue="([^"]*)"/g)) {
    controls.get(id).value = value;
  }
  const documentEvents = new Map();
  const context = vm.createContext({
    AbortController, Event, lastConnectionGtfs: require('./gtfs.js'),
    document: {
      getElementById: id => controls.get(id),
      createElement: () => ({}),
      addEventListener: (type, handler) => documentEvents.set(type, handler)
    }
  });
  for (const script of ['core.js', 'app.js', 'gtfs-ui.js']) vm.runInContext(read(script), context);
  controls.get('gtfs-sample').dispatchEvent(new Event('click'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(controls.get('gtfs-station').value, 'square');
  assert.equal(controls.get('gtfs-load').disabled, false);
  controls.get('gtfs-load').dispatchEvent(new Event('click'));
  assert.match(controls.get('scenario-source').textContent, /Harbor Square, Demo/);
  assert.equal(controls.get('arrival').value, '25:42');
  assert.equal(controls.get('old').value, '25:46:30');
  assert.equal(controls.get('status').textContent, 'Connection available');

  controls.get('gtfs-shift').dispatchEvent(new Event('click'));
  assert.equal(controls.get('proposed').value, '25:41:30');
  assert.equal(controls.get('status').textContent, 'Last connection lost');
  assert.match(controls.get('detail').textContent, /-4 min 30 sec/);

  controls.get('gtfs-reset').dispatchEvent(new Event('click'));
  assert.equal(controls.get('arrival').value, '25:33');
  assert.equal(controls.get('proposed').value, '25:35');
});
