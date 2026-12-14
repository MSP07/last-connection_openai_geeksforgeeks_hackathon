const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('./core.js');
const journey={day:'2026-11-28',arrival:'22:48',walk:4};
const trip=(time,day=journey.day)=>({time,day});
test('last connection lost then restored at exact cutoff',()=>{assert.equal(api.compare(journey,[trip('22:54')],[trip('22:50')]).lost,true);assert.equal(api.compare(journey,[trip('22:54')],[trip('22:52')]).lost,false)});
test('later eligible service saves the journey',()=>assert.equal(api.compare(journey,[trip('22:54')],[trip('22:50'),trip('23:10')]).lost,false));
test('different service day is excluded',()=>assert.equal(api.compare(journey,[trip('22:54')],[trip('23:10','2026-11-29')]).lost,true));
test('service hours extend past midnight',()=>assert.equal(api.minutes('24:05')-api.minutes('23:59'),6));
