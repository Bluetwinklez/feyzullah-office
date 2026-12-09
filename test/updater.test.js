import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareVersions, createUpdater, installCommand, msiName, releaseAssets, sumFor } from '../src/updater.js';

const BASE = 'https://github.com/Bluetwinklez/feyzullah-office/releases/download';

function release(version, extra = {}) {
  return {
    tag_name: `v${version}`,
    draft: false,
    prerelease: false,
    assets: [
      { name: msiName(version), browser_download_url: `${BASE}/v${version}/${msiName(version)}` },
      { name: 'SHA256SUMS.txt', browser_download_url: `${BASE}/v${version}/SHA256SUMS.txt` },
    ],
    ...extra,
  };
}

function fakeFetch(routes) {
  const calls = [];
  const fetch = async (url) => {
    calls.push(url);
    const body = routes[url];
    if (body === undefined) return { ok: false, status: 404 };
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => body,
      text: async () => String(body),
      arrayBuffer: async () => Uint8Array.from(Buffer.from(body)).buffer,
    };
  };
  return { fetch, calls };
}

test('a later version compares as newer, numerically', () => {
  assert.ok(compareVersions('0.1.10', '0.1.9') > 0);
  assert.ok(compareVersions('v0.2.0', '0.1.99') > 0);
  assert.equal(compareVersions('v0.1.1', '0.1.1'), 0);
  assert.ok(compareVersions('0.1.0', '0.1.1') < 0);
});

test('the checksum file names the MSI it vouches for', () => {
  const hash = 'a'.repeat(64);
  const text = `${'b'.repeat(64)}  other.msi\n${hash} *${msiName('0.1.2')}\n`;
  assert.equal(sumFor(text, msiName('0.1.2')), hash);
  assert.equal(sumFor(text, msiName('0.1.3')), null);
});

test('only a published release with both files from this repository is offered', () => {
  assert.equal(releaseAssets(release('0.1.2')).version, '0.1.2');
  assert.equal(releaseAssets(release('0.1.2', { prerelease: true })), null);
  assert.equal(releaseAssets(release('0.1.2', { assets: [] })), null);
  const elsewhere = release('0.1.2');
  elsewhere.assets[0].browser_download_url = 'https://example.com/x.msi';
  assert.equal(releaseAssets(elsewhere), null);
});

test('a newer release is downloaded, checked and left ready; older ones are removed', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ofis-update-'));
  await writeFile(join(dir, msiName('0.1.0')), 'old');
  const msi = 'MSI BYTES';
  const hash = createHash('sha256').update(msi).digest('hex');
  const { fetch } = fakeFetch({
    'https://api.github.com/repos/Bluetwinklez/feyzullah-office/releases/latest': release('0.1.2'),
    [`${BASE}/v0.1.2/SHA256SUMS.txt`]: `${hash}  ${msiName('0.1.2')}\n`,
    [`${BASE}/v0.1.2/${msiName('0.1.2')}`]: msi,
  });
  const seen = [];
  const updater = createUpdater({ current: '0.1.1', dir, fetch, onChange: (s) => seen.push(s.status) });
  const state = await updater.check();
  assert.equal(state.status, 'ready');
  assert.equal(state.version, '0.1.2');
  assert.equal(await readFile(state.file, 'utf8'), msi);
  assert.deepEqual(await readdir(dir), [msiName('0.1.2')]);
  assert.deepEqual(seen, ['checking', 'downloading', 'ready']);
});

test('a download whose checksum does not match is never offered', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ofis-update-'));
  const { fetch } = fakeFetch({
    'https://api.github.com/repos/Bluetwinklez/feyzullah-office/releases/latest': release('0.1.2'),
    [`${BASE}/v0.1.2/SHA256SUMS.txt`]: `${'0'.repeat(64)}  ${msiName('0.1.2')}\n`,
    [`${BASE}/v0.1.2/${msiName('0.1.2')}`]: 'tampered',
  });
  const state = await createUpdater({ current: '0.1.1', dir, fetch }).check();
  assert.equal(state.status, 'error');
  assert.deepEqual(await readdir(dir), []);
});

test('the same or an older release downloads nothing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ofis-update-'));
  const { fetch, calls } = fakeFetch({ 'https://api.github.com/repos/Bluetwinklez/feyzullah-office/releases/latest': release('0.1.1') });
  const state = await createUpdater({ current: '0.1.1', dir, fetch }).check();
  assert.equal(state.status, 'up-to-date');
  assert.equal(calls.length, 1);
});

test('the installer runs to completion before the app reopens', () => {
  const [cmd, args] = installCommand('C:\\U\\a b\\x.msi', 'C:\\P\\app.exe');
  assert.equal(cmd, 'cmd.exe');
  const line = args.at(-1);
  assert.ok(line.indexOf('/wait msiexec') < line.indexOf('app.exe'));
  assert.ok(line.includes('"C:\\U\\a b\\x.msi"'));
  assert.ok(line.includes('/passive'));
});
