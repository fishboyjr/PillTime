#!/usr/bin/env node
// Builds the sideloadable webOS TV app into tv/dist/ and, if the webOS CLI
// (ares-package) is installed, packages it as an .ipk in tv/.
//
//   node tv/build.mjs            The normal build. No token inside: you enter
//                                the read-only token on the TV the first time.
//                                Safe to share.
//   node tv/build.mjs --demo     Sample data only; meds come due 2 and 5
//                                minutes after launch, for testing pop-ups.
//   PILLTIME_TV_TOKEN=github_pat_... node tv/build.mjs
//                                Builds the token in and skips setup on the TV.
//                                Never share that .ipk or tv/dist/.
//
// Optional: PILLTIME_OWNER and PILLTIME_REPO (prefilled on the setup screen;
// default fishboyjr / PillTime-data), PILLTIME_PATH, PILLTIME_BRANCH.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dist = join(here, 'dist');
const serviceDist = join(here, 'dist-service');
const noToken = process.argv.includes('--no-token'); // for CI syntax checks
const demo = process.argv.includes('--demo'); // sample data, no repo or token needed

// Turn the ES modules into one plain script: drop import lines and the
// `export` keyword. The lib files are written so that this is safe.
export function bundle() {
  const parts = ['app/lib/schedule.js', 'app/lib/format.js', 'app/lib/github.js', 'app/lib/demo.js'].map((f) => {
    const src = readFileSync(join(root, f), 'utf8')
      .replace(/^import .*$/gm, '')
      .replace(/^export \{[^}]*\};?$/gm, '')
      .replace(/^export (?=(var|const|let|function|async function|class) )/gm, '');
    if (/^\s*(import|export)\b/m.test(src)) throw new Error(`${f}: unsupported import/export form`);
    return `// ---- ${f} ----\n${src}`;
  });
  parts.push(`// ---- tv/tv.js ----\n${readFileSync(join(here, 'tv.js'), 'utf8')}`);
  return `(function () {\n'use strict';\n${parts.join('\n')}\n})();\n`;
}

function main() {
  const cfg = {
    owner: process.env.PILLTIME_OWNER || 'fishboyjr',
    repo: process.env.PILLTIME_REPO || 'PillTime-data',
    path: process.env.PILLTIME_PATH || 'state.json',
    branch: process.env.PILLTIME_BRANCH || '',
    token: noToken || demo ? '' : (process.env.PILLTIME_TV_TOKEN || ''),
    demo
  };
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  writeFileSync(join(dist, 'bundle.js'), bundle());
  writeFileSync(join(dist, 'config.js'), `window.PILLTIME_CONFIG = ${JSON.stringify(cfg)};\n`);
  for (const f of ['appinfo.json', 'index.html', 'tv.css', 'icon.png', 'largeIcon.png']) {
    copyFileSync(join(here, f), join(dist, f));
  }
  copyFileSync(join(here, 'vendor', 'webOSTV.js'), join(dist, 'webOSTV.js'));
  // The background service is packaged next to the app.
  rmSync(serviceDist, { recursive: true, force: true });
  mkdirSync(serviceDist, { recursive: true });
  for (const f of ['services.json', 'package.json', 'service.js', 'logic.js']) {
    copyFileSync(join(here, 'service', f), join(serviceDist, f));
  }
  console.log(`Built ${dist}${cfg.token ? ' (token built in: do not share)' : ''}`);
  if (noToken) return;
  try {
    execFileSync('ares-package', [dist, serviceDist, '-o', here], { stdio: 'inherit' });
  } catch {
    console.log('ares-package not available; install the webOS CLI to make an .ipk (see tv/README.md).');
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
