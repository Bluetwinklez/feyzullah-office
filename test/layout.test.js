import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDecor, decorAt, emptyLayout, MAX_DECOR, moveDecor, normalizeLayout, pinAgent, removeDecor } from '../src/layout.js';
import { saveConfig, loadConfig } from '../src/config.js';
import { buildOffice, newMemory } from '../src/office-model.js';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('normalizeLayout: geçerli düzeni temizler, ayrılmış ve çift masayı atar, konumu sınırlar', () => {
  const r = normalizeLayout({
    pins: { 'api:a': 2, 'api:b': 2, 'api:c': 9 },
    decor: [{ id: 'p1', kind: 'plant', x: 0.5, y: 1.7 }, { id: 'p1', kind: 'cat', x: -1, y: 0.25, flip: true }, { kind: 'lamp', x: 0.1, y: 0.2 }],
  }, { desks: 12, reserved: [8, 9] });
  assert.deepEqual(r.pins, { 'api:a': 2 });
  assert.deepEqual(r.decor, [
    { id: 'p1', kind: 'plant', x: 0.5, y: 1 },
    { id: 'p1x', kind: 'cat', x: 0, y: 0.25, flip: true },
    { id: 'd3', kind: 'lamp', x: 0.1, y: 0.2 },
  ]);
  assert.deepEqual(normalizeLayout(null), emptyLayout());
});

test('normalizeLayout: bozuk düzen reddedilir', () => {
  assert.throws(() => normalizeLayout([]), /nesne/);
  assert.throws(() => normalizeLayout({ pins: { a: 12 } }, { desks: 12 }), /geçersiz masa/);
  assert.throws(() => normalizeLayout({ pins: { a: 1.5 } }), /geçersiz masa/);
  assert.throws(() => normalizeLayout({ decor: [{ kind: 'tank', x: 0, y: 0 }] }), /bilinmeyen süs/);
  assert.throws(() => normalizeLayout({ decor: [{ kind: 'plant', x: 'a', y: 0 }] }), /sayı/);
  assert.throws(() => normalizeLayout({ decor: Array.from({ length: MAX_DECOR + 1 }, () => ({ kind: 'plant', x: 0, y: 0 })) }), /en fazla/);
});

test('düzen işlemleri: ekle, taşı, en yakını bul, sil, masaya sabitle', () => {
  let l = emptyLayout();
  l = addDecor(l, 'plant', 0.2, 0.3, 'a');
  l = addDecor(l, 'cat', 0.21, 0.3, 'b');
  assert.equal(decorAt(l, 0.208, 0.3).id, 'b', 'en yakın süs');
  assert.equal(decorAt(addDecor(l, 'lamp', 0.21, 0.3, 'c'), 0.21, 0.3).id, 'c', 'aynı yerde üstteki (sonra eklenen) seçilir');
  assert.equal(decorAt(l, 0.9, 0.9), null);
  l = moveDecor(l, 'a', 2, 0.5);
  assert.deepEqual(l.decor[0], { id: 'a', kind: 'plant', x: 1, y: 0.5 });
  l = removeDecor(l, 'b');
  assert.deepEqual(l.decor.map((d) => d.id), ['a']);
  l = pinAgent(l, 'api:x', 3);
  l = pinAgent(l, 'api:y', 3);
  assert.deepEqual(l.pins, { 'api:y': 3 }, 'masa yeni sahibine geçer');
  l = pinAgent(l, 'api:y', null);
  assert.deepEqual(l.pins, {});
});

test('saveConfig: officeLayout doğrulanarak yazılır, bozuğu reddedilir', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'layout-cfg-'));
  assert.equal((await saveConfig({ officeLayout: { decor: [{ kind: 'nope', x: 0, y: 0 }] } }, dir)).ok, false);
  const layout = { pins: { 'api:a': 1 }, decor: [{ id: 'd1', kind: 'plant', x: 0.4, y: 0.6 }] };
  assert.equal((await saveConfig({ officeLayout: layout }, dir)).ok, true);
  assert.deepEqual((await loadConfig(dir)).officeLayout, layout);
});

const state = (keys, activity = 'working') => {
  const sessions = new Map(keys.map((k) => [k, { agent: 'api', session: k.slice(4), displayName: k, lastAt: Date.now(), state: activity, cwd: null }]));
  return { sessions, entries: [], pending: new Map() };
};

test('buildOffice: sabitlenen ajan kendi masasına oturur; o masa başkasına verilmez', () => {
  const now = Date.now();
  const s = state(['api:a', 'api:b', 'api:c']);
  const free = buildOffice(s, { now, desks: 12 });
  const busy = free.agents.filter((a) => a.place === 'desk');
  assert.ok(busy.length, 'çalışan ajanlar masada');
  const office = buildOffice(s, { now, desks: 12, memory: newMemory(), pins: { 'api:c': 0, 'api:zzz': 5 } });
  const c = office.agents.find((a) => a.key === 'api:c');
  assert.deepEqual([c.desk, c.pin], [0, 0]);
  assert.ok(office.agents.filter((a) => a.key !== 'api:c').every((a) => a.desk !== 0), 'başkası 0. masaya oturmaz');
});
