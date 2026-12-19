// Decision logic for the PillTime TV background service. Plain CommonJS and
// old-Node syntax (webOS TVs run old Node versions). No webOS APIs here, so
// it is unit-tested in the code repo (test/tv-service.test.js).
'use strict';

// Meds sharing a `group` are given together: one unit, one pop-up.
function getUnits(state) {
  var units = [];
  var byId = {};
  (state.meds || []).forEach(function (med) {
    var id = med.group || med.id;
    if (!byId[id]) {
      byId[id] = { id: id, meds: [] };
      units.push(byId[id]);
    }
    byId[id].meds.push(med);
  });
  return units;
}

function earliestDue(unit) {
  var best = null;
  unit.meds.forEach(function (m) {
    var t = m.next_due ? Date.parse(m.next_due) : NaN;
    if (!isNaN(t) && (best === null || t < best)) best = t;
  });
  return best;
}

function label(unit) {
  return unit.meds.map(function (m) { return m.name; }).join(' + ');
}

// Which units need a pop-up now. One pop-up when a dose comes due, then again
// every `repeatMinutes` while it stays overdue (0 = only once).
// `shown` maps "unitId@dueTime" -> when it was last shown; returns the new map.
function decide(state, now, shown, repeatMinutes) {
  var names = [];
  var next = {};
  getUnits(state).forEach(function (unit) {
    var due = earliestDue(unit);
    if (due === null || now < due) return;
    var key = unit.id + '@' + due;
    var last = shown[key];
    next[key] = last;
    if (!last || (repeatMinutes > 0 && now - last >= repeatMinutes * 60000)) {
      next[key] = now;
      names.push(label(unit));
    }
  });
  return { names: names, shown: next };
}

function toastMessage(names) {
  // webOS keeps pop-ups short; trim to 60 characters.
  return ('Dog meds due: ' + names.join(', ')).slice(0, 60);
}

// Sample data for testing: the 6-hour pair is due 2 minutes after `start`,
// the morning med 5 minutes after.
function demoState(start) {
  var iso = function (t) { return new Date(t).toISOString(); };
  return {
    timezone: 'UTC',
    settings: { tv_repeat_minutes: 30 },
    meds: [
      { id: 'am', name: 'Morning med (sample)', next_due: iso(start + 5 * 60000) },
      { id: 'q6a', group: 'q6', name: '6-hour med A (sample)', next_due: iso(start + 2 * 60000) },
      { id: 'q6b', group: 'q6', name: '6-hour med B (sample)', next_due: iso(start + 2 * 60000) }
    ]
  };
}

// Body of a GitHub Contents API response -> the parsed state.json.
function parseContents(body) {
  var json = JSON.parse(body);
  var text = Buffer.from(String(json.content || '').replace(/\s/g, ''), 'base64').toString('utf8');
  return JSON.parse(text);
}

module.exports = {
  getUnits: getUnits,
  decide: decide,
  toastMessage: toastMessage,
  demoState: demoState,
  parseContents: parseContents
};
