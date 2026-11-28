const test = require('node:test');
const assert = require('node:assert/strict');
test('identifies the project', () => assert.equal(require('./core.js').title, 'Last Connection'));
