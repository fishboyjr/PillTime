import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Module from 'node:module';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const logic = require('../tv/service/logic.js');
const SAVED = fileURLToPath(new URL('../tv/service/pilltime-config.json', import.meta.url));

test('decide: pop-up once when due, again after the repeat interval', () => {
  const start = Date.parse('2026-12-19T12:00:00Z');
  const state = logic.demoState(start);
  let r = logic.decide(state, start + 60000, {}, 30);
  assert.deepEqual(r.names, [], 'nothing due yet');
  r = logic.decide(state, start + 2 * 60000 + 1000, r.shown, 30);
  assert.deepEqual(r.names, ['6-hour med A (sample) + 6-hour med B (sample)']);
  const again = logic.decide(state, start + 10 * 60000, r.shown, 30);
  assert.deepEqual(again.names, ['Morning med (sample)'], 'pair not repeated yet; morning med now due');
  const later = logic.decide(state, start + 40 * 60000, again.shown, 30);
  assert.equal(later.names.length, 2, 'both repeat after 30 minutes');
});

test('toast message is capped at 60 characters', () => {
  assert.ok(logic.toastMessage(['x'.repeat(100)]).length <= 60);
});

test('parseContents decodes the GitHub Contents API response', () => {
  const body = JSON.stringify({ content: Buffer.from('{"meds":[]}').toString('base64').replace(/(.{4})/g, '$1\n') });
  assert.deepEqual(logic.parseContents(body), { meds: [] });
});

test('service: start holds keep-alive, schedules the wake-up, and a due check shows a pop-up', () => {
  rmSync(SAVED, { force: true });
  const calls = [];
  const created = [];
  const methods = {};
  class FakeService {
    constructor(id) { this.id = id; this.activityManager = {
      create: (spec, cb) => { created.push(spec); cb(typeof spec === 'string' ? { activityId: 1 } : Object.assign({ activityId: 2 }, spec)); },
      complete: (activity, opts, cb) => { calls.push(['complete', opts]); cb(); }
    }; }
    register(name, fn) { methods[name] = fn; }
    call(uri, params, cb) { calls.push([uri, params]); cb({ payload: { returnValue: true } }); }
  }
  const origResolve = Module._resolveFilename;
  const origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'webos-service') return FakeService;
    return origLoad.call(this, request, parent, isMain);
  };
  const realNow = Date.now;
  const timers = [];
  const realSetInterval = global.setInterval;
  global.setInterval = (fn, ms) => { timers.push(ms); return 1; };
  try {
    delete require.cache[require.resolve('../tv/service/service.js')];
    require('../tv/service/service.js');
    const respond = (out) => (r) => out.push(r);

    const startOut = [];
    methods.start({ payload: { demo: true }, respond: respond(startOut) });
    assert.equal(startOut[0].returnValue, true);
    assert.equal(created[0], 'pilltime-keepalive', 'keep-alive activity held');
    const wake = created.find((c) => typeof c === 'object');
    assert.equal(wake.activity.schedule.interval, '5m');
    assert.equal(wake.activity.type.persist, true, 'asks to survive restarts first');
    assert.equal(wake.activity.callback.method, 'luna://com.household.pilltime.service/check');
    assert.deepEqual(timers, [60000], 'checks every minute');

    // Three minutes later the TV wakes the service: the sample pair is due.
    const t0 = realNow();
    Date.now = () => t0 + 3 * 60000;
    const checkOut = [];
    methods.check({ payload: { $activity: { activityId: 2 } }, respond: respond(checkOut) });
    assert.ok(!calls.some((c) => c[0] === 'luna://com.webos.notification/createToast'), 'alert accepted, so no toast');
    const toast = calls.find((c) => c[0] === 'luna://com.webos.notification/createAlert');
    assert.ok(toast, 'alert box requested');
    assert.deepEqual(toast[1].buttons, [{ label: 'Dismiss', focus: true }]);
    assert.equal(toast[1].sourceId, 'com.household.pilltime');
    assert.match(toast[1].message, /^Dog meds due: 6-hour med A/);
    assert.deepEqual(calls.find((c) => c[0] === 'complete')[1], { restart: true }, 'wake-up re-armed');

    const statusOut = [];
    methods.status({ payload: {}, respond: respond(statusOut) });
    assert.equal(statusOut[0].running, true);
    assert.equal(statusOut[0].keepAlive, 'held');
    assert.match(statusOut[0].wake, /every 5m/);
  } finally {
    Module._load = origLoad;
    Module._resolveFilename = origResolve;
    Date.now = realNow;
    global.setInterval = realSetInterval;
    rmSync(SAVED, { force: true });
  }
});

test('service: if the TV refuses the alert box, it falls back to the short pop-up', () => {
  rmSync(SAVED, { force: true });
  const calls = [];
  const methods = {};
  class FakeService {
    constructor() { this.activityManager = {
      create: (spec, cb) => cb({ activityId: 1 }),
      complete: (a, o, cb) => cb()
    }; }
    register(name, fn) { methods[name] = fn; }
    call(uri, params, cb) {
      calls.push(uri);
      cb({ payload: uri.endsWith('/createAlert') ? { returnValue: false, errorText: 'Not allowed' } : { returnValue: true } });
    }
  }
  const origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'webos-service') return FakeService;
    return origLoad.call(this, request, parent, isMain);
  };
  const realNow = Date.now;
  const realSetInterval = global.setInterval;
  global.setInterval = () => 1;
  try {
    delete require.cache[require.resolve('../tv/service/service.js')];
    require('../tv/service/service.js');
    methods.start({ payload: { demo: true }, respond() {} });
    const t0 = realNow();
    Date.now = () => t0 + 3 * 60000;
    methods.check({ payload: {}, respond() {} });
    assert.ok(calls.includes('luna://com.webos.notification/createAlert'), 'tried the alert box');
    assert.ok(calls.includes('luna://com.webos.notification/createToast'), 'fell back to the pop-up');
    let status;
    methods.status({ payload: {}, respond(r) { status = r; } });
    assert.equal(status.alert, 'refused: Not allowed');
  } finally {
    Module._load = origLoad;
    Date.now = realNow;
    global.setInterval = realSetInterval;
    rmSync(SAVED, { force: true });
  }
});
