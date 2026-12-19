// PillTime background service for webOS TV.
//
// webOS stops a service 5 seconds after it goes quiet unless it holds an open
// "activity". This service holds one (keep-alive) and checks every minute.
// It also asks the TV's activity manager to wake it every 5 minutes, in case
// the TV stops it anyway. Each check reads state.json from GitHub and shows a
// system alert (or, if refused, a short pop-up) when a dose is due.
//
// Methods (called by the PillTime app):
//   start  {owner, repo, path, token} or {demo: true}: save setup and run
//   status                                           : what it is doing
//   stop                                             : stop checking
// Called by the TV: check (the 5-minute wake-up).
'use strict';

var Service = require('webos-service');
var https = require('https');
var fs = require('fs');
var path = require('path');
var logic = require('./logic.js');

var SERVICE_ID = 'com.household.pilltime.service';
var APP_ID = 'com.household.pilltime';
var CHECK_MS = 60000;
var WAKE_INTERVAL = '5m';

var service = new Service(SERVICE_ID);

var config = null;      // {owner, repo, path, token} or {demo: true, demoStart}
var shown = {};         // pop-ups already shown, see logic.decide
var keepAlive = null;
var timer = null;
var info = { started: null, lastCheck: null, lastToast: null, lastError: null, wake: null, keepAlive: null, alert: null, checks: 0 };

// ---------- saved setup ----------
// Saved next to the service if that is writable, else in /tmp (lost on reboot;
// the wake-up activity also carries the setup, see scheduleWake).
var SAVE_PATHS = [path.join(__dirname, 'pilltime-config.json'), '/tmp/pilltime-config.json'];

function load() {
  for (var i = 0; i < SAVE_PATHS.length; i++) {
    try {
      var saved = JSON.parse(fs.readFileSync(SAVE_PATHS[i], 'utf8'));
      if (saved && saved.config) { config = saved.config; shown = saved.shown || {}; return; }
    } catch (e) { /* try the next one */ }
  }
}

function save() {
  var text = JSON.stringify({ config: config, shown: shown });
  for (var i = 0; i < SAVE_PATHS.length; i++) {
    try { fs.writeFileSync(SAVE_PATHS[i], text); return; } catch (e) { /* try the next one */ }
  }
}

function cleanConfig(p) {
  if (p && p.demo) return { demo: true, demoStart: Date.now() };
  if (!p || !p.owner || !p.repo || !p.token) return null;
  return { owner: String(p.owner), repo: String(p.repo), path: String(p.path || 'state.json'), token: String(p.token) };
}

// ---------- reading state.json ----------

function fetchState(cfg, done) {
  if (cfg.demo) { done(null, logic.demoState(cfg.demoStart)); return; }
  var filePath = cfg.path.split('/').map(encodeURIComponent).join('/');
  var req = https.request({
    host: 'api.github.com',
    path: '/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo) + '/contents/' + filePath,
    method: 'GET',
    headers: {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + cfg.token,
      'User-Agent': 'PillTime-TV',          // GitHub requires one
      'X-GitHub-Api-Version': '2022-11-28'
    },
    timeout: 20000
  }, function (res) {
    var body = '';
    res.setEncoding('utf8');
    res.on('data', function (c) { body += c; });
    res.on('end', function () {
      if (res.statusCode !== 200) { done(new Error('GitHub ' + res.statusCode)); return; }
      try { done(null, logic.parseContents(body)); } catch (e) { done(e); }
    });
  });
  req.on('timeout', function () { req.abort(); });
  req.on('error', function (e) { done(e); });
  req.end();
}

// ---------- pop-ups ----------
// First choice: a system alert box that stays on screen until someone presses
// Dismiss. If the TV refuses alerts for this app, fall back to the short toast.

function alertOrToast(message) {
  service.call('luna://com.webos.notification/createAlert', {
    sourceId: APP_ID,
    title: 'PillTime',
    message: message,
    buttons: [{ label: 'Dismiss', focus: true }]
  }, function (m) {
    if (m.payload && m.payload.returnValue === false) {
      info.alert = 'refused: ' + (m.payload.errorText || m.payload.errorCode || 'unknown');
      toast(message);
    } else {
      info.alert = 'ok';
      info.lastToast = new Date().toISOString();
    }
  });
}

function toast(message) {
  service.call('luna://com.webos.notification/createToast', { sourceId: APP_ID, message: message }, function (m) {
    if (m.payload && m.payload.returnValue === false) {
      info.lastError = 'Pop-up failed: ' + (m.payload.errorText || m.payload.errorCode || 'unknown');
    } else {
      info.lastToast = new Date().toISOString();
    }
  });
}

function check(done) {
  if (!config) { if (done) done(); return; }
  fetchState(config, function (err, state) {
    info.lastCheck = new Date().toISOString();
    info.checks++;
    if (err) {
      info.lastError = 'Check failed: ' + err.message;
    } else {
      info.lastError = null;
      var repeat = (state.settings && state.settings.tv_repeat_minutes) || 0;
      var result = logic.decide(state, Date.now(), shown, repeat);
      shown = result.shown;
      if (result.names.length) alertOrToast(logic.toastMessage(result.names));
      save();
    }
    if (done) done();
  });
}

// ---------- staying alive ----------

function holdKeepAlive() {
  if (keepAlive) return;
  service.activityManager.create('pilltime-keepalive', function (activity) {
    if (activity && activity.returnValue === false) {
      info.keepAlive = 'failed: ' + (activity.errorText || 'unknown');
    } else {
      keepAlive = activity;
      info.keepAlive = 'held';
    }
  });
}

// Ask the TV to call "check" every 5 minutes, even if this service was
// stopped. Tries to survive reboots first; falls back if the TV refuses.
function scheduleWake(persist) {
  var spec = {
    activity: {
      name: 'pilltime-wake',
      description: 'PillTime: check for due doses',
      type: { foreground: true, persist: persist, explicit: true },
      callback: { method: 'luna://' + SERVICE_ID + '/check', params: { config: config } },
      schedule: { interval: WAKE_INTERVAL }
    },
    start: true,
    replace: true,
    subscribe: false
  };
  service.activityManager.create(spec, function (activity) {
    if (activity && activity.returnValue === false) {
      if (persist) { scheduleWake(false); return; }
      info.wake = 'failed: ' + (activity.errorText || 'unknown');
    } else {
      info.wake = 'every ' + WAKE_INTERVAL + (persist ? ', survives restarts' : '');
    }
  });
}

function run() {
  if (!config) return;
  holdKeepAlive();
  if (!timer) timer = setInterval(check, CHECK_MS);
  if (!info.started) info.started = new Date().toISOString();
  check();
}

// ---------- methods ----------

service.register('start', function (message) {
  var next = cleanConfig(message.payload);
  if (!next) {
    message.respond({ returnValue: false, errorText: 'owner, repo and token (or demo) are required' });
    return;
  }
  config = next;
  shown = {};
  save();
  run();
  scheduleWake(true);
  message.respond({ returnValue: true, running: true });
});

service.register('status', function (message) {
  message.respond({
    returnValue: true,
    running: !!(config && timer),
    demo: !!(config && config.demo),
    started: info.started, lastCheck: info.lastCheck, lastToast: info.lastToast,
    lastError: info.lastError, wake: info.wake, keepAlive: info.keepAlive, alert: info.alert, checks: info.checks
  });
});

service.register('stop', function (message) {
  config = null;
  if (timer) { clearInterval(timer); timer = null; }
  save();
  message.respond({ returnValue: true, running: false });
});

// The 5-minute wake-up from the activity manager.
service.register('check', function (message) {
  if (!config && message.payload && message.payload.config) config = message.payload.config;
  run();
  var activity = message.payload && message.payload.$activity;
  if (activity) {
    // Complete it with restart so it fires again in 5 minutes.
    service.activityManager.complete(activity, { restart: true }, function () {
      message.respond({ returnValue: true });
    });
  } else {
    message.respond({ returnValue: true });
  }
});

load();
run();
