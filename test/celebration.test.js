import test from 'node:test';
import assert from 'node:assert/strict';
import { pickCelebration } from '../app/lib/celebration.js';
import { applyGiven, applyUndo, undoableEntry } from '../app/lib/schedule.js';

function fresh() {
  return {
    schema_version: 1, timezone: 'America/Detroit', log: [], subscriptions: [],
    meds: [
      { id: 'am', name: 'Morning', schedule: { type: 'daily', time: '08:00' } },
      { id: 'q6a', group: 'q6', name: 'A', schedule: { type: 'interval', hours: 6 } }
    ]
  };
}
// Log a dose and return the new state with the celebration it plays.
function give(state, unit, at) {
  const next = applyGiven(state, unit, at, 'Ben', Date.parse(at));
  return { state: next, c: pickCelebration(next, at) };
}

test('Santa plays through December 25', () => {
  assert.equal(give(fresh(), 'q6', '2026-12-01T17:00:00Z').c.kind, 'santa');
  assert.equal(give(fresh(), 'q6', '2026-12-26T04:59:00Z').c.kind, 'santa'); // 11:59 PM Dec 25
});

test('the countdown gets one closer each day and never reaches zero', () => {
  const left = [26, 27, 28, 29, 30, 31].map((d) => {
    const { c } = give(fresh(), 'q6', `2026-12-${d}T17:00:00Z`);
    assert.equal(c.kind, 'countdown');
    assert.equal(c.year, 2027);
    return c.daysLeft;
  });
  assert.deepEqual(left, [6, 5, 4, 3, 2, 1]);
});

test('the year starts at midnight in the household time zone, not UTC', () => {
  assert.deepEqual(give(fresh(), 'q6', '2027-01-01T04:59:00Z').c, { kind: 'countdown', daysLeft: 1, year: 2027 });
  assert.deepEqual(give(fresh(), 'q6', '2027-01-01T05:00:00Z').c, { kind: 'balldrop', year: 2027 });
});

test('only the first dose of the year drops the ball, for either card and either person', () => {
  let r = give(fresh(), 'q6', '2026-12-31T23:00:00Z');
  r = give(r.state, 'q6', '2027-01-01T05:10:00Z');
  assert.equal(r.c.kind, 'balldrop');
  r = give(r.state, 'am', '2027-01-01T13:00:00Z');
  assert.equal(r.c.kind, 'newyear');
  r = give(r.state, 'q6', '2027-01-01T17:00:00Z');
  assert.equal(r.c.kind, 'newyear');
});

test('the first dose still drops the ball if nobody logs one until later', () => {
  assert.equal(give(fresh(), 'am', '2027-01-02T13:00:00Z').c.kind, 'balldrop');
});

test('undoing the first dose lets the next one drop the ball', () => {
  let r = give(fresh(), 'q6', '2027-01-01T05:10:00Z');
  const undone = applyUndo(r.state, 'q6', undoableEntry(r.state, 'q6').id, 'Ben');
  r = give(undone, 'q6', '2027-01-01T05:20:00Z');
  assert.equal(r.c.kind, 'balldrop');
});

test('a dose given before midnight but logged after it is not the first of the year', () => {
  const late = applyGiven(fresh(), 'q6', '2027-01-01T04:50:00Z', 'Ben', Date.parse('2027-01-01T05:15:00Z'));
  assert.equal(pickCelebration(late, '2027-01-01T04:50:00Z').kind, 'countdown');
  assert.equal(give(late, 'am', '2027-01-01T13:00:00Z').c.kind, 'balldrop');
});

test('Happy New Year plays through January 7, then the usual animation returns', () => {
  const first = give(fresh(), 'q6', '2027-01-01T05:10:00Z').state;
  assert.equal(give(first, 'am', '2027-01-08T04:59:00Z').c.kind, 'newyear');
  assert.equal(give(first, 'am', '2027-01-08T05:00:00Z').c.kind, 'hyperspace');
  assert.equal(give(first, 'am', '2027-07-04T13:00:00Z').c.kind, 'hyperspace');
});
