import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildZip, packageFiles } from '../roku/build.mjs';

const roku = join(dirname(fileURLToPath(import.meta.url)), '..', 'roku');

// Minimal zip reader: { name: Buffer } from the central directory.
function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const lNameLen = buf.readUInt16LE(local + 26);
    const lExtraLen = buf.readUInt16LE(local + 28);
    const data = buf.subarray(local + 30 + lNameLen + lExtraLen, local + 30 + lNameLen + lExtraLen + size);
    out[name] = method === 8 ? inflateRawSync(data) : data;
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function manifest(text) {
  return Object.fromEntries(text.split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
}

test('Roku zip has the manifest at the root and every source file', () => {
  const files = unzip(buildZip().zip);
  const names = Object.keys(files);
  assert.ok(names.includes('manifest'));
  assert.ok(names.includes('source/main.brs'));
  assert.deepEqual(names, packageFiles());
  for (const n of names) assert.ok(!/node_modules|dist\/|README|package|build\.mjs|bsconfig/.test(n), n);
});

test('Roku manifest has the required keys and its images exist in the zip', () => {
  const files = unzip(buildZip().zip);
  const m = manifest(files.manifest.toString('utf8'));
  for (const k of ['title', 'major_version', 'minor_version', 'build_version', 'ui_resolutions', 'mm_icon_focus_hd', 'splash_screen_fhd', 'screensaver_title']) {
    assert.ok(m[k], 'manifest is missing ' + k);
  }
  for (const k of ['major_version', 'minor_version', 'build_version']) assert.match(m[k], /^\d+$/);
  for (const [k, v] of Object.entries(m)) {
    if (v.startsWith('pkg:/')) assert.ok(files[v.slice(5)], `${k} points at a missing file ${v}`);
  }
});

test('Every component the XML or code uses is defined, and every script exists', () => {
  const files = unzip(buildZip().zip);
  const xml = Object.keys(files).filter((n) => n.endsWith('.xml'));
  const defined = new Set(xml.map((n) => /<component name="(\w+)"/.exec(files[n].toString())[1]));
  const builtin = new Set(['Scene', 'Group', 'Task', 'Rectangle', 'Label', 'LabelList', 'Timer', 'ContentNode', 'StandardKeyboardDialog', 'Poster', 'Font']);
  for (const n of xml) {
    const src = files[n].toString();
    for (const [, uri] of src.matchAll(/uri="pkg:\/([^"]+\.brs)"/g)) assert.ok(files[uri], `${n}: missing ${uri}`);
    const ext = /extends="(\w+)"/.exec(src)[1];
    assert.ok(builtin.has(ext) || defined.has(ext), `${n} extends unknown ${ext}`);
    const children = src.split('<children>')[1] || '';
    for (const [, tag] of children.matchAll(/<([A-Z]\w*)/g)) assert.ok(builtin.has(tag) || defined.has(tag), `${n}: unknown node ${tag}`);
  }
  const brs = Object.keys(files).filter((n) => n.endsWith('.brs')).map((n) => files[n].toString()).join('\n');
  for (const [, name] of brs.matchAll(/CreateObject\("roSGNode", "(\w+)"\)/g)) {
    assert.ok(builtin.has(name) || defined.has(name), 'unknown node ' + name);
  }
  for (const [, name] of brs.matchAll(/CreateScene\("(\w+)"\)/g)) assert.ok(defined.has(name), 'unknown scene ' + name);
});

test('The normal Roku build contains no token; a token build only changes buildconfig', () => {
  const plain = unzip(buildZip().zip);
  for (const [n, data] of Object.entries(plain)) assert.doesNotMatch(data.toString('latin1'), /github_pat_[A-Za-z0-9_]{10,}|ghp_[A-Za-z0-9]{20,}/, n);
  assert.match(plain['source/buildconfig.brs'].toString(), /token: ""/);
  const fake = 'github_pat_TESTONLY_0123456789';
  const withToken = unzip(buildZip({ token: fake }).zip);
  for (const n of Object.keys(plain)) {
    if (n === 'source/buildconfig.brs') assert.match(withToken[n].toString(), new RegExp(fake));
    else assert.ok(plain[n].equals(withToken[n]), n);
  }
  assert.match(unzip(buildZip({ demo: true, token: fake }).zip)['source/buildconfig.brs'].toString(), /token: "", demo: true/);
});

test('The committed Roku sources contain no token and no data-file names', () => {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.name === 'node_modules' || e.name === 'dist' || e.name === 'out' ? [] : e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
  for (const f of walk(roku)) {
    if (/\.(png|jpg)$/.test(f) || f.endsWith('package-lock.json')) continue;
    assert.doesNotMatch(readFileSync(f, 'latin1'), /github_pat_[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}/, f);
  }
});
