// Runs the Roku app's BrightScript display logic (roku/components/lib/logic.brs)
// under the @rokucommunity/brs interpreter and compares it with the phone
// app's JS (app/lib/format.js, schedule.js) for many instants, including
// daylight-saving changes. Skipped unless the Roku dev tools are installed:
//   npm --prefix roku install
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatClock, formatWhen, formatRelative } from '../app/lib/format.js';
import { getUnits, unitStatus, unitLabel } from '../app/lib/schedule.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const brs = join(root, 'roku', 'node_modules', '.bin', 'brs');
const logic = join(root, 'roku', 'components', 'lib', 'logic.brs');
const skip = existsSync(brs) ? false : 'Roku dev tools not installed (npm --prefix roku install)';

const ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix',
  'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/St_Johns',
  'Europe/London', 'Europe/Berlin', 'Europe/Athens', 'UTC'];

// tv/tv.js card(), as text.
function cardJs(unit, now, tz) {
  const st = unitStatus(unit, now);
  const due = st.level === 'due';
  let pct = 0;
  if (st.nextDue != null && st.lastGiven != null && st.nextDue > st.lastGiven) {
    pct = Math.min(100, Math.max(0, ((now - st.lastGiven) / (st.nextDue - st.lastGiven)) * 100));
  } else if (due) pct = 100;
  let dayText = 'Not logged yet';
  let countText = '';
  if (st.nextDue != null) {
    const rel = formatRelative(st.nextDue, now);
    if (due) {
      dayText = rel === 'now' ? 'Due now' : 'Overdue';
      countText = rel === 'now' ? 'Due now' : 'Overdue by ' + rel.replace(' ago', '');
    } else {
      const clock = formatClock(st.nextDue, tz);
      const day = formatWhen(st.nextDue, now, tz).replace(' ' + clock, '');
      dayText = 'Due ' + day.replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());
      countText = rel;
    }
  }
  return {
    name: unitLabel(unit), level: st.level, dayText, countText,
    timeText: st.nextDue == null ? '—' : formatClock(st.nextDue, tz),
    givenText: st.lastGiven == null ? 'Never given' : 'Given ' + formatClock(st.lastGiven, tz) + ' · ' + (st.lastBy || 'unknown'),
    pct: Math.round(pct)
  };
}

function runBrs(program) {
  const dir = mkdtempSync(join(tmpdir(), 'pilltime-brs-'));
  try {
    const file = join(dir, 'main.brs');
    writeFileSync(file, program);
    return execFileSync(brs, [logic, file], { encoding: 'utf8', maxBuffer: 64 << 20 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const brsString = (s) => '"' + s.replace(/"/g, '""') + '"';

// Every instant between 2026 and 2029 at a stride that hits all hours, plus
// the minutes around each US and EU clock change.
function instants() {
  const out = [];
  for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2029, 0, 1); t += 97 * 3600e3 + 13 * 60e3) out.push(t);
  const changes = [
    '2026-03-08T07:00:00Z', '2026-11-01T06:00:00Z', '2027-03-14T07:00:00Z', '2027-11-07T06:00:00Z',
    '2026-03-29T01:00:00Z', '2026-10-25T01:00:00Z', '2028-03-26T01:00:00Z', '2028-10-29T01:00:00Z',
    '2026-03-08T10:00:00Z', '2026-11-01T09:00:00Z', '2026-03-08T05:30:00Z', '2026-11-01T04:30:00Z'
  ];
  for (const c of changes) for (let d = -120; d <= 120; d += 30) out.push(Date.parse(c) + d * 60e3);
  return out;
}

test('Roku clock and day formatting matches the phone app in each built-in zone', { skip }, () => {
  const cases = [];
  for (const tz of ZONES) {
    for (const t of instants()) {
      const now = t - ((t / 60e3) % 3001) * 60e3; // 0 to 2 days earlier
      cases.push({ tz, t: t / 1000, now: Math.floor(now / 1000) * 1000 / 1000 });
    }
  }
  const program = `sub main()
    cases = ParseJson(${brsString(JSON.stringify(cases))})
    for each c in cases
        print PT_FormatClock(c.t, c.tz) + "|" + PT_FormatWhen(c.t, c.now, c.tz) + "|" + PT_FormatRelative(c.t, c.now)
    end for
end sub
`;
  const lines = runBrs(program).trim().split('\n');
  assert.equal(lines.length, cases.length);
  let bad = 0;
  cases.forEach((c, i) => {
    const t = c.t * 1000;
    const now = c.now * 1000;
    const want = formatClock(t, c.tz) + '|' + formatWhen(t, now, c.tz) + '|' + formatRelative(t, now);
    if (lines[i].trim() !== want && bad++ < 10) {
      assert.fail(`${c.tz} ${new Date(t).toISOString()} now ${new Date(now).toISOString()}: got "${lines[i].trim()}", want "${want}"`);
    }
  });
});

test('Roku cards match the webOS TV cards', { skip }, () => {
  const base = Date.parse('2026-11-08T13:00:00.000Z');
  const states = [];
  const mk = (lastAt, nextAt, by) => ({
    last_given: lastAt == null ? null : { at: new Date(lastAt).toISOString(), by },
    next_due: nextAt == null ? null : new Date(nextAt).toISOString()
  });
  for (const offsetMin of [-600, -61, -25, -1, 0, 1, 20, 30, 31, 125, 900, 1500, 3000]) {
    const next = base + offsetMin * 60e3;
    states.push({
      timezone: 'America/New_York',
      meds: [
        { id: 'am', name: 'Morning', ...mk(next - 24 * 3600e3, next, 'Sam') },
        { id: 'a', group: 'q6', name: 'A', ...mk(next - 6 * 3600e3, next, 'Alex') },
        { id: 'b', group: 'q6', name: 'B', ...mk(next - 6 * 3600e3 - 60e3, next + 60e3, '') },
        { id: 'new', name: 'Not yet', ...mk(null, null) }
      ]
    });
  }
  const program = `sub main()
    states = ParseJson(${brsString(JSON.stringify(states))})
    now = ${base / 1000}
    for each s in states
        for each u in PT_GetUnits(s)
            c = PT_CardModel(u, now, s.timezone)
            c.pct = Int(c.pct + 0.5)
            c.Delete("id")
            print FormatJson(c)
        end for
        print "BANNER " + PT_Join(PT_DueLabels(s, now), ", ")
    end for
end sub
`;
  const lines = runBrs(program).trim().split('\n').map((l) => l.trim());
  const want = [];
  for (const s of states) {
    const due = [];
    for (const u of getUnits(s)) {
      want.push(cardJs(u, base, s.timezone));
      if (unitStatus(u, base).level === 'due') due.push(unitLabel(u));
    }
    want.push('BANNER ' + due.join(', '));
  }
  assert.equal(lines.length, want.length);
  want.forEach((w, i) => {
    if (typeof w === 'string') assert.equal(lines[i], w.trim());
    else assert.deepEqual(JSON.parse(lines[i]), w);
  });
});

test('Roku decodes the GitHub Contents API answer', { skip }, () => {
  const sample = JSON.stringify({ timezone: 'UTC', meds: [{ id: 'x', name: 'Ünïcode · med' }] });
  const b64 = Buffer.from(sample).toString('base64').replace(/(.{60})/g, '$1\n');
  const body = JSON.stringify({ sha: 'abc', content: b64, encoding: 'base64' });
  const program = `sub main()
    r = PT_DecodeContents(${brsString(body)})
    print r.state.meds[0].name
    print PT_DecodeContents(${brsString(JSON.stringify({ content: Buffer.from('[]').toString('base64') }))}).error
    print PT_DecodeContents("not json").error
    print PT_ExplainStatus(401, invalid)
    print PT_ExplainStatus(-77, "timeout")
end sub
`;
  const lines = runBrs(program).trim().split('\n').map((l) => l.trim());
  assert.deepEqual(lines, [
    'Ünïcode · med',
    'state.json: state.json is not a JSON object',
    'GitHub sent an unexpected answer (no file content).',
    'GitHub rejected the token (expired or mistyped).',
    'Could not reach GitHub (timeout).'
  ]);
});
