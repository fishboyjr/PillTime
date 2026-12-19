# PillTime for webOS TV (sideloaded)

A full-screen dashboard of the dog's meds for an LG TV. It reads `state.json`
once a minute with a read-only token, shows the same cards as the phone app
(due time large, red when due), and asks the TV for a system pop-up when a
dose comes due. It is installed in Developer Mode and never published.

The TV is a secondary channel: it only reacts while it is on. Phones are the
reliable channel.

## Build

Needs Node 20+ and the webOS CLI (`npm install -g @webos-tools/cli`).

```sh
node tv/build.mjs          # normal build, no token inside: safe to share
node tv/build.mjs --demo   # sample data; meds come due 2 and 5 min after launch
```

Either writes `tv/dist/` and `tv/com.household.pilltime_<version>_all.ipk`.

The normal build has **no token**: the TV asks for it the first time and keeps
it in its own storage. To build the token in instead (skips setup on the TV),
set `PILLTIME_TV_TOKEN=github_pat_...`. That `.ipk` contains the token, so
never commit or share it. `*.ipk` and `dist/` are gitignored.

## Install on the TV

1. **Developer Mode.** On the TV, install the *Developer Mode* app from the LG
   Content Store, sign in with a free LG developer account
   (webostv.developer.lge.com), turn on **Dev Mode Status** (the TV restarts),
   then turn on **Key Server**. Note the TV's IP address and passphrase.
2. **Install the app** from a computer on the same network, either:
   - **webOS Dev Manager** (a desktop app with buttons, from the webOS Homebrew
     project: https://github.com/webosbrew/dev-manager-desktop): add the TV,
     then install the `.ipk`; or
   - **the command line:**
     ```sh
     ares-setup-device                       # add the TV: its IP, port 9922, user "prisoner"
     ares-novacom --device tv --getkey        # enter the passphrase shown on the TV
     ares-install --device tv com.household.pilltime_1.3.0_all.ipk
     ares-launch  --device tv com.household.pilltime
     ```
3. **Set up.** PillTime opens on a setup screen with the owner and repo
   filled in. Enter a fine-grained GitHub token: **PillTime-data** only,
   **Contents: Read-only** (not the phones' read-write token). The LG ThinQ
   phone app has a keyboard for the TV, so you can copy the token on your
   phone and paste it. Choose **Save and connect**.

**Remote:** arrows move between fields and buttons, OK selects. On the
dashboard, the **red** button or **⚙ Setup** opens setup; **Back** leaves it.
**Try with sample data** shows made-up doses that come due after 2 and 5
minutes, to test pop-ups.

Developer Mode sessions expire after a while and must be extended in the
Developer Mode app, or installed apps stop launching. Check the app for the
time left.

## Pop-ups

The app calls `luna://com.webos.notification/createToast` with `message` and
`sourceId`, through LG's `webOSTV.js` (Apache 2.0, in `vendor/`), and declares
the `notification.operation` permission in `appinfo.json` (`requiredACG`).
LG's store guidelines reserve notifications for the system, but that is a
store-review rule and does not apply to a sideloaded app. webOS shows these
pop-ups for about 5 seconds; apps cannot change that.

## Background service (experimental, since 1.2)

webOS pauses an app that is not on screen, so the app alone cannot alert while
you watch something else (tested on a real TV: no pop-up after pressing Home).
The package therefore includes a JS service, `service/`
(`com.household.pilltime.service`), which:

- holds a keep-alive activity, because webOS otherwise stops a service after
  5 seconds of inactivity, and checks `state.json` every minute;
- asks the activity manager to wake it every 5 minutes, surviving restarts if
  the TV allows (`activity.operation` permission), in case webOS stops it;
- shows a system alert box that stays until someone presses **Dismiss**
  (`createAlert`), or the short pop-up if the TV refuses alerts, once when a
  dose comes due and again every
  `settings.tv_repeat_minutes` (default 30) while it stays overdue.

Opening PillTime hands it the setup (owner, repo, read-only token). The
service keeps the setup in a file next to itself (or `/tmp`) and in the
wake-up activity, all on the TV. While the service runs, the app leaves the
pop-ups to it; if the TV refuses the service, the app shows them itself while
on screen. The footer shows what the service reports, for example
"Background: on, checked 2 min ago", or why it is not running.

## Still to check on a real TV

- [x] **The pop-up shows** while PillTime is on screen (about 5 seconds).
- [x] **The app alone does not alert in the background** (pressing Home
  pauses it).
- [x] **The background service shows pop-ups while other apps are on
  screen:** after pressing Home, and after exiting PillTime with Back → Exit.
- [x] **Alert boxes are not available:** `createAlert` is refused with
  "Permission denied", so the service falls back to the 5-second pop-up.
- [ ] **It keeps going for hours**, and **after the TV is turned off and on**
  without opening PillTime.
- [ ] **webOS version.** Needs webOS 5 or later (2020+ TVs).
