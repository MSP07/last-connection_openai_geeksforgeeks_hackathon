const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function read(path) {
  return readFileSync(join(__dirname, path), 'utf8');
}

test('offline workspace ships the same engine and controls as the Next.js workspace', () => {
  for (const filename of ['core.js', 'app.js']) {
    assert.equal(read(filename), read('public/' + filename));
    assert.ok(read('index.html').includes('src="' + filename + '"'));
    assert.ok(read('public/workspace.html').includes('src="' + filename + '"'));
  }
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
