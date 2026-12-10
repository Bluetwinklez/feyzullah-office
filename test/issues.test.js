import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closingLines, expandIssues, fetchIssue, issueRefs } from '../src/issues.js';

const issueJson = JSON.stringify({
  title: 'Giriş sayfası çöküyor',
  body: 'Boş parola ile tıklayınca hata.',
  url: 'https://github.com/acme/web/issues/12',
  state: 'OPEN',
  comments: [{ author: { login: 'ayse' }, body: 'Chrome 140 üzerinde de oluyor.' }],
});

test('issueRefs: adres ve kısa biçim tanınır, tekrar ve dosya yolu sayılmaz', () => {
  const refs = issueRefs('Şunu çöz: https://github.com/acme/web/issues/12 ve acme/web#12, ayrıca acme/api#3. C:/x/y#4 değil, docs/a.md#baslik değil');
  assert.deepEqual(refs.map((r) => r.ref), ['acme/web#12', 'acme/api#3']);
  assert.deepEqual(issueRefs('düz komut'), []);
  assert.equal(issueRefs('a/b#1 a/b#2 a/b#3 a/b#4').length, 3, 'en fazla üç issue');
});

test('fetchIssue: gh çıktısını okur; gh yoksa anlaşılır hata', async () => {
  const calls = [];
  const ok = await fetchIssue({ owner: 'acme', repo: 'web', number: 12 }, { ghImpl: async (args) => { calls.push(args); return { ok: true, out: issueJson }; } });
  assert.deepEqual(calls[0].slice(0, 4), ['issue', 'view', '12', '-R']);
  assert.equal(calls[0][4], 'acme/web');
  assert.equal(ok.title, 'Giriş sayfası çöküyor');
  assert.deepEqual(ok.comments, [{ author: 'ayse', body: 'Chrome 140 üzerinde de oluyor.' }]);
  const missing = await fetchIssue({ owner: 'a', repo: 'b', number: 1 }, { ghImpl: async () => ({ ok: false, out: '', err: 'spawn gh ENOENT' }) });
  assert.deepEqual(missing, { ok: false, error: 'GitHub CLI (gh) bulunamadı' });
  const bad = await fetchIssue({ owner: 'a', repo: 'b', number: 1 }, { ghImpl: async () => ({ ok: true, out: 'not json' }) });
  assert.equal(bad.ok, false);
});

test('expandIssues: komut issue metniyle genişler; okunamazsa komut aynen kalır ve hata döner', async () => {
  const command = 'C:\\proje\\web klasöründe acme/web#12 düzelt';
  const r = await expandIssues(command, { ghImpl: async () => ({ ok: true, out: issueJson }) });
  assert.deepEqual(r.refs, ['acme/web#12']);
  assert.ok(r.text.startsWith(command));
  assert.match(r.text, /GitHub issue acme\/web#12: Giriş sayfası çöküyor/);
  assert.match(r.text, /Boş parola/);
  assert.match(r.text, /- ayse: Chrome 140/);
  const fail = await expandIssues(command, { ghImpl: async () => ({ ok: false, err: 'HTTP 404' }) });
  assert.equal(fail.text, command);
  assert.match(fail.errors[0], /acme\/web#12: issue okunamadı: HTTP 404/);
  const plain = await expandIssues('düz', { ghImpl: async () => { throw new Error('çağrılmamalı'); } });
  assert.deepEqual(plain, { text: 'düz', refs: [], errors: [] });
});

test('closingLines: aynı depodaki issue kapanır, başka depodaki yalnız anılır', () => {
  const cmd = 'acme/web#12 ve https://github.com/acme/api/issues/3';
  assert.deepEqual(closingLines(cmd, 'https://github.com/acme/web.git'), ['Closes #12', 'Refs acme/api#3']);
  assert.deepEqual(closingLines(cmd, 'git@github.com:Acme/Web.git'), ['Closes #12', 'Refs acme/api#3']);
  assert.deepEqual(closingLines(cmd, ''), ['Refs acme/web#12', 'Refs acme/api#3']);
  assert.deepEqual(closingLines('düz', 'https://github.com/acme/web'), []);
});
