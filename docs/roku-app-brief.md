# Brief: PillTime for Roku

Build a sideloaded Roku app that shows when the household dog's medications
were last given and are next due. It goes in this repo under `roku/`.

## What PillTime is

A free household reminder system for a dog's medications. The real names,
times and people are only in the private data file; this brief does not
repeat them.

- **A morning med**: once daily at a fixed local time.
- **Two 6-hour meds**: given together every 6 hours, sharing one timer
  (`group: "q6"`). Always show them as one item.

Parts that already exist (read them before starting):

| Part | Where | Notes |
|---|---|---|
| Phone app (PWA) | `app/`, live at https://fishboyjr.github.io/PillTime/ | Logs doses, gets Web Push reminders |
| Shared logic | `app/lib/schedule.js`, `app/lib/format.js` | Grouping, status levels, 12-hour times |
| Reminder checker | `.github/workflows/checker.yml`, `data-repo-template/checker/` | Sends phone pushes every 5 minutes |
| LG webOS TV app | `tv/` (see `tv/README.md`) | Closest model for a TV dashboard |
| Data format | `docs/state-schema.md` | Read this first |

The Roku app only **reads** data. It never writes: phones log doses.

## The data

One JSON file, `state.json`, in the **private** repo `fishboyjr/PillTime-data`.

```
GET https://api.github.com/repos/fishboyjr/PillTime-data/contents/state.json
Authorization: Bearer <read-only token>
Accept: application/vnd.github+json
User-Agent: PillTime-Roku
X-GitHub-Api-Version: 2022-11-28
```

The response's `content` field is base64 (with newlines) of the JSON file.
Times are UTC ISO strings. Display them in the file's `timezone` in
12-hour format ("8:00 AM", "Today 2:10 PM",
"Tomorrow 8:00 AM"), like the phone and webOS apps. A sample file with
placeholder names is `data-repo-template/state.json`.

Display rules (match the phone app's card design, see `app/app.js`
`renderCards` and `tv/tv.js` `card`):

- One card per unit: name(s), status line ("Due today", "Due tomorrow",
  "Overdue"), the due time large, a progress bar from last dose to next dose,
  "Given 4:58 PM · <who logged it>", and a countdown ("in 2 h 5 min",
  "Overdue by 25 min").
- Levels: **due** (now ≥ next_due) in red, **soon** (within 30 min) in
  amber, otherwise normal; "Not logged yet" if `next_due` is null.
- A "Due now: …" banner across the top while anything is due.
- Refresh every 60 seconds.

## The token

Use a fine-grained GitHub token with **Contents: Read-only** on
`PillTime-data` only. **Never commit a token or put one in this repo**: the
repo and its GitHub Pages site are public, and the medication data is
private. Preferred: ask for the token on the Roku the first time (on-screen
keyboard, prefilled owner `fishboyjr` and repo `PillTime-data`) and keep it
in `roRegistrySection`. Offer a "Try with sample data" mode (no token) for
testing, like the webOS app.

## Roku specifics to handle

- BrightScript + SceneGraph, packaged as a zip with a `manifest`, installed
  through Roku **Developer Mode** (the web installer on the device's IP). No
  paid account or channel store submission.
- HTTPS needs `SetCertificatesFile("common:/certs/ca-bundle.crt")` (and
  `InitClientCertificates()`) on `roUrlTransfer`; do network calls in a
  `Task` node, not the render thread.
- Base64: `roByteArray.FromBase64String` then `ToAsciiString`; JSON:
  `ParseJson`. ISO time parsing and time-zone conversion: `roDateTime`
  (`FromISO8601String`, `ToLocalTime` only uses the device zone, so convert
  from UTC with the file's zone offset, or show device-local time if the
  device is in the same zone, and say which).
- Remote: arrows/OK on the setup screen, Back to leave it, a visible
  "Setup" button or the `*` (options) key on the dashboard.

## Known platform limits (say so, do not fake them)

What worked on LG webOS: a background service showing system pop-ups over
other apps. **Roku is different**: as far as is known, sideloaded channels
cannot run in the background or show notifications over other channels.
Check the current Roku developer docs before promising anything. Options
worth investigating and reporting on:

1. **Dashboard channel** (foreground only): the baseline deliverable.
2. **Custom screensaver**: Roku channels can provide a screensaver, which
   runs when the TV is idle. A PillTime screensaver that shows the cards and
   turns red when a dose is due could be a useful way to see alerts without
   opening anything. Check whether a sideloaded channel's screensaver can be
   selected in Settings and can make network calls.
3. Anything else the docs allow (for example deep links from the phone).

## Deliverables

- `roku/` source (manifest, components, source, images), a build script that
  zips it (for example `roku/build.sh` or a Node script), and the zip ignored
  by git.
- `roku/README.md`: how to enable Developer Mode, install the zip, set up
  the token, the remote keys, and what is confirmed vs. still to test on a
  real Roku.
- Tests where possible (for example a BrightScript-free check of the time
  formatting logic, or a JS port mirrored from `app/lib/format.js`), and run
  the repo's existing tests: `npm test`.
- Verify what can be verified in the cloud (the zip builds, the manifest is
  valid, the brightscript parses, if a linter such as `@rokucommunity/bslint`
  or `brighterscript` is available) and state plainly what needs a real Roku.

## House rules

- Commit and push only to the branch you are given. Do not open a pull
  request unless asked.
- Keep secrets and medication data out of public places.
- This is a reminder tool, not dosing advice.
