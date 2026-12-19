// webOS TV dashboard + system toasts. Bundled by build.mjs together with
// app/lib/*.js into one plain script (file:// pages cannot load ES modules).
// Keep to syntax webOS 5 (Chromium 68) understands: no ?. or ??.
//
// Globals from the bundle: GitHubFile, getUnits, unitStatus, unitLabel,
// formatWhen, formatRelative, formatClock, demoSeed. From config.js:
// PILLTIME_CONFIG (defaults; a token there skips setup).

var APP_ID = 'com.household.pilltime';
var SERVICE_URI = 'luna://com.household.pilltime.service';
var POLL_MS = 60000;
var CONFIG_KEY = 'pilltime.tv.config';
var TOASTED_KEY = 'pilltime.tv.toasted';
var KEY_BACK = 461;
var KEY_RED = 403;

var defaults = window.PILLTIME_CONFIG || {};
var config = null;
var gh = null;
var state = null;
var lastOk = null;
var lastError = null;
var pollTimer = null;
var serviceOk = false;   // the background service is running and will show pop-ups
var serviceText = '';    // shown in the footer
var serviceKnown = false; // false until we know whether the service runs

function $(id) { return document.getElementById(id); }

// ---------- settings ----------

function loadConfig() {
  if (defaults.token) return { owner: defaults.owner, repo: defaults.repo, path: defaults.path, branch: defaults.branch, token: defaults.token };
  if (defaults.demo) return { demo: true };
  try {
    var c = JSON.parse(localStorage.getItem(CONFIG_KEY));
    if (c && (c.demo || (c.token && c.owner && c.repo))) return c;
  } catch (e) { /* ignore */ }
  return null;
}

function makeDemoClient() {
  // Sample data held in memory: the 6-hour pair comes due 2 minutes after
  // launch and the morning med 5 minutes after, to test toasts.
  var start = Date.now();
  var s = demoSeed(start);
  s.meds.forEach(function (m) {
    if (m.group === 'q6') m.next_due = new Date(start + 2 * 60000).toISOString();
    if (m.id === 'am') m.next_due = new Date(start + 5 * 60000).toISOString();
  });
  return { read: function () { return Promise.resolve({ sha: 'demo', data: s }); } };
}

function makeClient(c) {
  if (c.demo) return makeDemoClient();
  return new GitHubFile({ owner: c.owner, repo: c.repo, path: c.path || 'state.json', branch: c.branch || '', token: c.token });
}

// ---------- system toast (luna://com.webos.notification/createToast) ----------
// Called through PalmServiceBridge, which webOS web apps get built in, so no
// LG SDK file is needed. Not yet confirmed on every webOS version: if it
// fails, the reason appears in the footer and the on-screen banner still shows.

var bridges = [];
function lunaCall(uri, params, done) {
  if (window.webOS && window.webOS.service && window.webOS.service.request) {
    var parts = uri.split('/');
    var method = parts.pop();
    window.webOS.service.request(parts.join('/'), {
      method: method, parameters: params,
      onSuccess: function (r) { done(null, r); },
      onFailure: function (r) { done(r || {}, null); }
    });
    return true;
  }
  if (typeof PalmServiceBridge === 'undefined') return false;
  var bridge = new PalmServiceBridge();
  bridges.push(bridge); // keep a reference until it answers
  bridge.onservicecallback = function (msg) {
    bridges.splice(bridges.indexOf(bridge), 1);
    var r = {};
    try { r = JSON.parse(msg); } catch (e) { /* ignore */ }
    if (r.returnValue === false) done(r, null); else done(null, r);
  };
  bridge.call(uri, JSON.stringify(params));
  return true;
}

function systemToast(message) {
  var ok = lunaCall('luna://com.webos.notification/createToast',
    { sourceId: APP_ID, message: message.slice(0, 60) },
    function (err) {
      lastError = err ? 'Pop-up failed: ' + (err.errorText || err.errorCode || 'unknown error') : null;
      render();
    });
  if (!ok) console.log('Not on webOS; pop-up skipped: ' + message);
}

function loadToasted() {
  try { return JSON.parse(localStorage.getItem(TOASTED_KEY)) || {}; } catch (e) { return {}; }
}
function saveToasted(t) {
  try { localStorage.setItem(TOASTED_KEY, JSON.stringify(t)); } catch (e) { /* ignore */ }
}

// One pop-up when a dose comes due, repeated every tv_repeat_minutes while overdue.
function maybeToast(now) {
  if (!serviceKnown || serviceOk) return; // the background service shows the pop-ups
  var toasted = loadToasted();
  var repeatMin = (state.settings && state.settings.tv_repeat_minutes) || 0;
  var names = [];
  var keep = {};
  getUnits(state).forEach(function (unit) {
    var st = unitStatus(unit, now);
    if (st.level !== 'due') return;
    var key = unit.id + '@' + st.nextDue;
    var last = toasted[key];
    keep[key] = last;
    if (!last || (repeatMin > 0 && now - last >= repeatMin * 60000)) {
      keep[key] = now;
      names.push(unitLabel(unit));
    }
  });
  saveToasted(keep);
  if (names.length) systemToast('Dog meds due: ' + names.join(', '));
}

// ---------- background service ----------
// Hands the setup to the background service, which keeps checking and showing
// pop-ups when PillTime is not on screen. Experimental: the footer shows what
// the service reports, so we can see whether the TV lets it keep running.

function ago(iso) {
  return iso ? formatRelative(Date.parse(iso), Date.now()) : 'never';
}

function refreshServiceStatus() {
  var ok = lunaCall(SERVICE_URI + '/status', {}, function (err, r) {
    serviceKnown = true;
    if (err || !r) {
      serviceOk = false;
      serviceText = 'Background: not running' + (err && err.errorText ? ' (' + err.errorText + ')' : '');
    } else {
      serviceOk = !!r.running;
      serviceText = 'Background: ' + (r.running ? 'on' : 'off') +
        (r.lastCheck ? ', checked ' + ago(r.lastCheck) : '') +
        (r.lastToast ? ', last pop-up ' + ago(r.lastToast) : '') +
        (r.alert && r.alert.indexOf('refused') === 0 ? ' · alert box ' + r.alert + ', using pop-ups' : '') +
        (r.lastError ? ' · ' + r.lastError : '') +
        (r.wake && r.wake.indexOf('failed') === 0 ? ' · wake-up ' + r.wake : '') +
        (r.keepAlive && r.keepAlive.indexOf('failed') === 0 ? ' · keep-alive ' + r.keepAlive : '');
    }
    render();
  });
  if (!ok) { serviceOk = false; serviceKnown = true; serviceText = ''; }
}

function startService() {
  var params = config.demo ? { demo: true } : { owner: config.owner, repo: config.repo, path: config.path || 'state.json', token: config.token };
  var ok = lunaCall(SERVICE_URI + '/start', params, function (err) {
    if (err) {
      serviceOk = false;
      serviceKnown = true;
      serviceText = 'Background: could not start (' + (err.errorText || err.errorCode || 'unknown') + ')';
      render();
    } else {
      refreshServiceStatus();
    }
  });
  if (!ok) { serviceOk = false; serviceKnown = true; serviceText = ''; }
}

// ---------- dashboard ----------

function el(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function dayWord(t, now, tz) {
  var clock = formatClock(t, tz);
  return formatWhen(t, now, tz).replace(' ' + clock, '');
}

function card(unit, now, tz) {
  var st = unitStatus(unit, now);
  var due = st.level === 'due';
  var pct = 0;
  if (st.nextDue != null && st.lastGiven != null && st.nextDue > st.lastGiven) {
    pct = Math.min(100, Math.max(0, ((now - st.lastGiven) / (st.nextDue - st.lastGiven)) * 100));
  } else if (due) pct = 100;

  var dayText = 'Not logged yet';
  var countText = '';
  if (st.nextDue != null) {
    var rel = formatRelative(st.nextDue, now);
    if (due) {
      dayText = rel === 'now' ? 'Due now' : 'Overdue';
      countText = rel === 'now' ? 'Due now' : 'Overdue by ' + rel.replace(' ago', '');
    } else {
      dayText = 'Due ' + dayWord(st.nextDue, now, tz).replace(/^(Today|Tomorrow|Yesterday)$/, function (w) { return w.toLowerCase(); });
      countText = rel;
    }
  }

  var c = el('section', 'unit ' + st.level);
  var top = el('div', 'top');
  var left = el('div');
  left.appendChild(el('p', 'name', unitLabel(unit)));
  left.appendChild(el('p', 'day', dayText));
  top.appendChild(left);
  top.appendChild(el('p', 'time', st.nextDue == null ? '—' : formatClock(st.nextDue, tz)));
  c.appendChild(top);
  var bar = el('div', 'bar');
  var fill = el('div', 'fill');
  fill.style.width = pct + '%';
  bar.appendChild(fill);
  c.appendChild(bar);
  var foot = el('div', 'foot');
  foot.appendChild(el('span', '', st.lastGiven == null ? 'Never given'
    : 'Given ' + formatClock(st.lastGiven, tz) + ' · ' + (st.lastBy || 'unknown')));
  foot.appendChild(el('strong', 'count', countText));
  c.appendChild(foot);
  return c;
}

function render() {
  var now = Date.now();
  var tz = (state && state.timezone) || undefined;
  $('clock').textContent = formatClock(now, tz || Intl.DateTimeFormat().resolvedOptions().timeZone);
  var box = $('units');
  while (box.firstChild) box.removeChild(box.firstChild);
  var dueLabels = [];
  if (state) {
    getUnits(state).forEach(function (unit) {
      if (unitStatus(unit, now).level === 'due') dueLabels.push(unitLabel(unit));
      box.appendChild(card(unit, now, tz));
    });
  }
  $('alert').hidden = !dueLabels.length;
  $('alert').textContent = dueLabels.length ? 'Due now: ' + dueLabels.join(', ') : '';
  var status = !config ? '' : (config.demo ? 'SAMPLE DATA · ' : '') + (lastOk ? 'Updated ' + formatRelative(lastOk, now) : 'Connecting…');
  if (lastError) status += ' · ' + lastError;
  if (serviceText) status += ' · ' + serviceText;
  $('status').textContent = status;
}

function poll() {
  if (!gh) return;
  gh.read().then(function (res) {
    state = res.data;
    lastOk = Date.now();
    lastError = null;
    maybeToast(lastOk);
    render();
  }, function (e) {
    lastError = e.message;
    render();
  });
}

function startDashboard() {
  gh = makeClient(config);
  state = null;
  lastOk = null;
  lastError = null;
  showView('dashboard');
  render();
  poll();
  clearInterval(pollTimer);
  pollTimer = setInterval(function () { poll(); refreshServiceStatus(); }, POLL_MS);
  serviceKnown = false;
  startService();
}

// ---------- views and the remote ----------

function showView(name) {
  $('view-dashboard').hidden = name !== 'dashboard';
  $('view-setup').hidden = name !== 'setup';
  $('open-setup').hidden = name !== 'dashboard';
  if (name === 'setup') {
    var f = $('setup-form');
    var c = config || {};
    f.owner.value = c.owner || defaults.owner || '';
    f.repo.value = c.repo || defaults.repo || '';
    f.token.value = c.token || '';
    $('setup-error').hidden = true;
    $('setup-cancel').hidden = !config;
    focusables()[0].focus();
  } else {
    $('open-setup').focus();
  }
}

function focusables() {
  var scope = $('view-setup').hidden ? document.querySelector('footer') : $('view-setup');
  return Array.prototype.filter.call(scope.querySelectorAll('.field'), function (n) { return !n.hidden; });
}

// Arrow keys move between fields and buttons; Back leaves setup.
document.addEventListener('keydown', function (ev) {
  var list = focusables();
  if (!list.length) return;
  var i = list.indexOf(document.activeElement);
  var inButtons = document.activeElement && document.activeElement.tagName === 'BUTTON';
  if (ev.keyCode === 40 || (inButtons && ev.keyCode === 39)) { // down / right
    list[Math.min(list.length - 1, i + 1)].focus(); ev.preventDefault();
  } else if (ev.keyCode === 38 || (inButtons && ev.keyCode === 37)) { // up / left
    list[Math.max(0, i - 1)].focus(); ev.preventDefault();
  } else if (ev.keyCode === KEY_BACK && !$('view-setup').hidden && config) {
    showView('dashboard'); ev.preventDefault();
  } else if (ev.keyCode === KEY_RED) {
    showView('setup'); ev.preventDefault();
  }
});

$('open-setup').addEventListener('click', function () { showView('setup'); });
$('setup-cancel').addEventListener('click', function () { showView('dashboard'); });
$('setup-demo').addEventListener('click', function () {
  config = { demo: true };
  try { localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); } catch (e) { /* ignore */ }
  startDashboard();
});
$('setup-form').addEventListener('submit', function (ev) {
  ev.preventDefault();
  var f = ev.target;
  var next = { owner: f.owner.value.trim(), repo: f.repo.value.trim(), token: f.token.value.trim(), path: 'state.json' };
  var err = $('setup-error');
  if (!next.owner || !next.repo || !next.token) {
    err.textContent = 'Fill in all three.';
    err.hidden = false;
    return;
  }
  err.textContent = 'Connecting…';
  err.hidden = false;
  makeClient(next).read().then(function () {
    config = next;
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); } catch (e) { /* ignore */ }
    startDashboard();
  }, function (e) {
    err.textContent = e.message;
  });
});

setInterval(render, 15000);
document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });

config = loadConfig();
if (config) startDashboard(); else { render(); showView('setup'); }
