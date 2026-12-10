import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { branchesToTest, createTestQueue, preTestFields } from '../src/branch-tests.js';
import { git, prBody, prepareWorktree, runProjectTests } from '../src/gitwork.js';

const card = (id, status, extra = {}) => ({ id, status, repo: 'C:/r', branch: 'ofis/g1', worktree: 'C:/wt/g1', endAt: 100, ...extra });

test('branchesToTest: dalın işleri bitince bir kez; süren iş, birleştirilmiş dal, kopyasız dal ve yeni sonuç', () => {
  assert.deepEqual(branchesToTest([card('a', 'done'), card('b', 'needs-work', { endAt: 150 })]).map((j) => [j.branch, j.ids, j.lastEnd]), [['ofis/g1', ['a', 'b'], 150]]);
  assert.deepEqual(branchesToTest([card('a', 'done'), card('b', 'doing')]), [], 'dalda süren iş var');
  assert.deepEqual(branchesToTest([card('a', 'done', { merged: true })]), [], 'birleştirildi');
  assert.deepEqual(branchesToTest([card('a', 'failed')]), [], 'biten iş yok');
  assert.deepEqual(branchesToTest([card('a', 'done')], { exists: () => false }), [], 'kopya diskte yok');
  assert.deepEqual(branchesToTest([card('a', 'done', { preTest: 'geçti (npm test)', preTestAt: 200 })]), [], 'zaten test edildi');
  assert.equal(branchesToTest([card('a', 'done', { preTest: 'geçti (npm test)', preTestAt: 200 }), card('b', 'done', { endAt: 300 })]).length, 1, 'testten sonra yeni iş bitti');
  assert.deepEqual(branchesToTest([card('a', 'done', { preTest: 'çalışıyor' })]), [], 'test sürüyor');
  assert.deepEqual(branchesToTest([{ id: 'x', status: 'done' }]), [], 'dalsız kart');
});

test('preTestFields: sonuç metni, kırıkta çıktı kuyruğu', () => {
  assert.deepEqual(preTestFields({ ran: true, ok: true, tool: 'npm test', tail: 'x' }, 5), { preTest: 'geçti (npm test)', preTestTail: null, preTestAt: 5 });
  assert.deepEqual(preTestFields({ ran: true, ok: false, tool: 'pytest', tail: 'E assert' }, 5), { preTest: 'BAŞARISIZ (pytest)', preTestTail: 'E assert', preTestAt: 5 });
  assert.equal(preTestFields({ ran: false }).preTest, 'test komutu bulunamadı');
  assert.match(prBody([{ title: 't', name: 'n', status: 'done', preTest: 'geçti (npm test)' }]), /Dalda test \(Ofis\): geçti \(npm test\)/);
});

test('createTestQueue: aynı anda bir iş, aynı dal kuyrukta bir kez', async () => {
  const order = [];
  let running = 0; let peak = 0;
  const q = createTestQueue(async (job) => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 10)); order.push(job.branch); running--; });
  assert.equal(q.add({ repo: 'r', branch: 'a' }), true);
  assert.equal(q.add({ repo: 'r', branch: 'a' }), false);
  q.add({ repo: 'r', branch: 'b' });
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(order, ['a', 'b']);
  assert.equal(peak, 1);
  assert.equal(q.size, 0);
});

test('gerçek dal: kopyadaki testler çalışır; kırık test BAŞARISIZ olarak yazılır', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bt-'));
  const r = join(dir, 'proje');
  await mkdir(r, { recursive: true });
  await git(['init', '-q', '-b', 'main'], r);
  await writeFile(join(r, 'package.json'), JSON.stringify({ scripts: { test: 'node check.cjs' } }));
  await writeFile(join(r, 'check.cjs'), "process.exit(require('fs').existsSync('ok.txt') ? 0 : 1)\n");
  await writeFile(join(r, 'ok.txt'), 'x\n');
  await git(['add', '.'], r);
  await git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'ilk'], r);
  const p = await prepareWorktree(r, 'bt1', join(dir, 'wt'));
  assert.deepEqual(preTestFields(await runProjectTests(p.worktree), 1).preTest, 'geçti (npm test)');
  await git(['rm', '-q', 'ok.txt'], p.worktree); // uzman dosyayı sildi: dal kırıldı
  const bad = preTestFields(await runProjectTests(p.worktree), 2);
  assert.equal(bad.preTest, 'BAŞARISIZ (npm test)');
  assert.equal((await git(['status', '--porcelain'], r)).out, '', 'asıl kopyaya dokunulmadı');
});
