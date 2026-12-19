# PillTime for Roku (sideloaded)

A full-screen dashboard of the dog's meds for a Roku. It reads `state.json`
once a minute with a read-only token and shows the same cards as the phone
and webOS apps: due time large, a progress bar from the last dose to the
next, red when due, amber within 30 minutes, and a "Due now: …" banner. The
same zip also contains a **PillTime screensaver** with the same cards.

![Dashboard with sample data, the 6-hour pair due](docs/dashboard-due.png)

Screenshots are from the `brs-engine` simulator with sample data, not a real
Roku. It only reads. Phones log doses. It is installed in Developer Mode and never
published. Like the webOS app, it is a secondary channel: phones are the
reliable one. This is a reminder tool, not dosing advice.

## Build

Needs Node 20+. Nothing to install for the build itself.

```sh
node roku/build.mjs          # normal build, no token inside: safe to share
node roku/build.mjs --demo   # sample data only; meds come due 2 and 5 min after launch
```

Either writes `roku/dist/pilltime-roku.zip` (gitignored).

The normal build has **no token**: the Roku asks for it the first time and
keeps it in the channel's registry section, which other channels cannot
read. To build the token in instead (skips setup on the Roku), set
`PILLTIME_ROKU_TOKEN=github_pat_...`. That zip contains the token, so never
commit or share it.

Optional checks (BrightScript compiler, linter and interpreter):

```sh
npm --prefix roku ci         # dev tools only, not part of the channel
npm --prefix roku run check  # brighterscript + bslint over all components
npm test                     # from the repo root: also runs the Roku logic tests
```

## Install on the Roku

1. **Developer Mode.** With the Roku remote, on the Home screen press
   **Home ×3, Up ×2, Right, Left, Right, Left, Right**. A Developer Settings
   screen appears and shows the Roku's IP address. Accept the developer
   agreement, choose a web server password (user name is `rokudev`), and let
   the Roku restart. No paid account or store submission is needed.
2. **Install the zip.** On a computer on the same network, open
   `http://<roku-ip>` in a browser, sign in as `rokudev` with that password,
   choose **Upload** with `roku/dist/pilltime-roku.zip`, then **Install**
   (or **Replace** for a new version). PillTime starts right away and
   appears on the Home screen as a channel.

As far as I know, Developer Mode holds one sideloaded channel at a time, so
installing another zip replaces PillTime (not checked against current docs).

## Set up the read-only token

1. On GitHub: **Settings → Developer settings → Fine-grained tokens →
   Generate new token.** Repository access: **Only select repositories →
   PillTime-data**. Permissions: **Contents: Read-only** (Metadata: Read-only
   is added automatically). Nothing else. Pick an expiry you are happy to
   renew. This is *not* the phones' read-write token.
2. On the Roku, PillTime opens on **Set up PillTime** with Owner `fishboyjr`
   and Repository `PillTime-data` filled in. Choose **Token**, type it on the
   on-screen keyboard, **OK**, then **Save and connect**. PillTime reads the
   file once to check the token before saving it.
   - Typing ~90 characters with the remote is slow. The Roku mobile app has
     a keyboard for on-screen text entry, so you can paste the token from
     your phone. (Not yet tried with this channel.)
   - Or build the token in (above) and skip this step.
3. **Try with sample data** needs no token: made-up doses that come due 2
   and 5 minutes after you choose it, to see the red state.

If the token expires or is revoked, the dashboard says "GitHub rejected the
token (expired or mistyped)." Open setup and enter a new one.

## Remote

| Where | Key | Does |
|---|---|---|
| Dashboard | **OK** or **\*** (options) | Opens setup |
| Dashboard | **Back** | Leaves PillTime |
| Setup | **Up / Down**, **OK** | Move, choose a field or button |
| Setup | **Back** | Back to the dashboard (once set up) |
| Keyboard | **OK** / **Cancel** buttons, **Back** | Keep / discard the text |

## Times and time zones

Roku apps have no time-zone database: `roDateTime.ToLocalTime()` only
converts to the Roku's own zone setting. PillTime therefore converts UTC to
the file's `timezone` itself, with built-in rules for the US and Canadian
zones, the EU and UK zones, UTC and a few fixed-offset zones (see
`PT_ZoneTable` in `components/lib/logic.brs`). For any other zone it shows
the Roku's own time and says so in the footer ("Times in this Roku's time
zone (… not built in)"). Sample data always uses the Roku's own zone. Times
are 12-hour ("8:00 AM", "Today 2:10 PM", "Tomorrow 8:00 AM"), like the phone
app.

## Alerts over other channels: what Roku allows

The webOS app shows system pop-ups over other apps. **The Roku channel
cannot**, and this build does not try to.

- **No background alerts or pop-ups.** I found no API in Roku's BrightScript
  and SceneGraph reference for a channel to show a notification, toast or
  overlay while another channel is on screen. The only background feature
  listed is the Scene field `allowBackgroundTask`, described as letting an
  *Instant Resume* app run background tasks. That is about a suspended app
  doing work, not showing anything. The "system overlay" events in the
  reference are for Roku's own overlays on top of your channel.
- **Dashboard channel (this zip):** works only while PillTime is on screen.
  Leave it open on a TV that is otherwise idle.
- **Screensaver (this zip):** Roku's own sample screensavers declare
  `screensaver_title` in the manifest and start from `RunScreenSaver()`.
  This zip does the same, so it is both a channel and a screensaver. The
  screensaver shows the cards on black, turns the whole screen deep red with
  the "Due now" banner while a dose is due, reads `state.json` every minute
  with the token saved by the channel, and drifts by a few pixels each
  minute against burn-in. Limits:
  - It only runs when the Roku has been idle for the screensaver wait time
    (Settings → Theme → Screensaver; the reference's
    `GetScreensaverTimeout()` reads that setting). It never interrupts
    something you are watching. The reference says another channel's video
    blocks the screensaver unless that channel turns on
    `enableScreenSaverWhilePlaying`.
  - Any key press ends it.
  - **Not yet confirmed:** that a sideloaded channel's screensaver can be
    picked in Settings → Theme → Screensaver, that a channel can also be a
    screensaver in one zip, and that HTTPS to GitHub works from it. Roku's
    sample screensavers do make network requests (`roUrlTransfer`), but to
    the Roku's own address, not the internet.
- **Deep links / launching from a phone:** Roku's External Control Protocol
  (port 8060 on the local network) can launch the sideloaded channel
  (`POST /launch/dev`). The phone PWA cannot use it: it is served over HTTPS
  and the Roku answers plain HTTP on the local network, which browsers block
  from HTTPS pages. A computer on the same network could do it, for example
  `curl -d '' http://<roku-ip>:8060/launch/dev`. Not built, not tested.

I could not open Roku's developer documentation from the environment this
was built in (developer.roku.com was blocked). The statements above come from
two other sources: the API reference bundled with the `brighterscript`
compiler (`roku-types`, generated from developer.roku.com on 2026-11-13) and
Roku's sample screensaver repositories (gitlab.com/rokudev). The
Developer Mode steps are the long-standing ones and were not checked against
the current page.

## What was verified without a Roku

- The zip builds and passes a zip integrity check. The manifest has the keys
  the tests require, and every image it names is in the zip.
- `brighterscript` (bsc) compiles every file with no errors or warnings,
  and bslint reports nothing. A deliberately broken call is reported, so the
  check does run.
- The display logic (`components/lib/logic.brs`: time zones, 12-hour
  formatting, "Today/Tomorrow", countdowns, grouping, status levels, card
  text, base64 + JSON decoding) runs under the `@rokucommunity/brs`
  interpreter in `npm test`. It is compared with the phone app's JavaScript
  for thousands of instants in 12 zones, including each US and EU clock
  change from 2026 to 2028. This caught a real bug: BrightScript divides
  integers into single-precision floats, which garbled times.
- The whole channel ran in the `brs-engine` simulator (a third-party Roku
  emulator) with sample data. The cards render, the banner and red cards
  appear when the 6-hour pair comes due, OK and `*` open setup, the
  keyboard dialog opens, and Back returns. The screensaver scene renders and
  turns red. A build with a fake token made a real HTTPS request from the
  Task and showed GitHub's 401 as "GitHub rejected the token".

## Still to check on a real Roku

- [ ] Developer Mode install from the web installer, and the channel starts.
- [ ] Fonts and layout look right at 1080p (the emulator uses other fonts).
- [ ] **Setup with a real read-only token:** the keyboard dialog, Save and
  connect, and the token surviving a restart of the Roku (registry).
- [ ] The Roku mobile app's keyboard can type or paste into the token field.
- [ ] `common:/certs/ca-bundle.crt` accepts api.github.com, and the 60-second
  refresh keeps working for hours.
- [ ] Times match the phone app (file zone vs. the Roku's own zone).
- [ ] **Screensaver:** PillTime appears in Settings → Theme → Screensaver,
  starts after the idle time, can read GitHub, and turns red when a dose is
  due.
- [ ] Roku OS version: needs a Roku that has `StandardKeyboardDialog`.

## Files

| Path | What |
|---|---|
| `manifest` | Channel and screensaver titles, versions, icons, splash |
| `source/main.brs` | `Main()` (channel) and `RunScreenSaver()`; registry read/write |
| `source/buildconfig.brs` | Setup defaults; rewritten inside the zip by `build.mjs` |
| `components/MainScene.*` | Switches between dashboard and setup; remote keys |
| `components/Dashboard.*` | Clock, banner, cards, status line, 60 s refresh |
| `components/UnitCard.*` | One card |
| `components/SetupView.*` | Owner, repo, token, sample data |
| `components/FetchTask.*` | The GitHub request, off the render thread |
| `components/SaverScene.*` | The screensaver |
| `components/lib/logic.brs` | Pure display logic, tested under `brs` |
| `build.mjs` | Builds the zip, no dependencies |
