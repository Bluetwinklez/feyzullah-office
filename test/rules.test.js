import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findRules, rulesPrompt } from '../src/agents/rules.js';
import { createAgentRunner } from '../src/agents/runner.js';

async function project() {
  const root = await mkdtemp(join(tmpdir(), 'rules-'));
  const repo = join(root, 'repo');
  await mkdir(join(repo, '.git'), { recursive: true });
  await mkdir(join(repo, 'pkg', 'web'), { recursive: true });
  await mkdir(join(repo, '.github'), { recursive: true });
  await writeFile(join(root, 'AGENTS.md'), 'depo dışı: okunmamalı');
  await writeFile(join(repo, 'AGENTS.md'), 'Testleri node --test ile yaz.');
  await writeFile(join(repo, 'CLAUDE.md'), 'Commit mesajları Türkçe.');
  await writeFile(join(repo, '.github', 'copilot-instructions.md'), 'Sekme değil boşluk.');
  await writeFile(join(repo, 'pkg', 'web', 'AGENTS.md'), 'Bu pakette React yok.');
  return { root, repo };
}

test('findRules: görev klasöründen depo köküne kadar kural dosyalarını, yakındakini önce toplar; depo dışına çıkmaz', async () => {
  const { repo } = await project();
  const rules = await findRules(join(repo, 'pkg', 'web'));
  assert.deepEqual(rules.map((r) => r.rel.replace(/\\/g, '/')), ['AGENTS.md', '../../AGENTS.md', '../../CLAUDE.md', '../../.github/copilot-instructions.md']);
  assert.ok(!rules.some((r) => /depo dışı/.test(r.text)));
  assert.deepEqual(await findRules(null), []);
  assert.deepEqual(await findRules('pkg/web'), [], 'göreli yol aranmaz');
});

test('findRules: git deposu olmayan klasörde yalnız o klasöre bakar', async () => {
  const root = await mkdtemp(join(tmpdir(), 'rules-nogit-'));
  await mkdir(join(root, 'a'));
  await writeFile(join(root, 'AGENTS.md'), 'üstteki');
  await writeFile(join(root, 'a', 'CLAUDE.md'), 'buradaki');
  assert.deepEqual((await findRules(join(root, 'a'))).map((r) => r.text), ['buradaki']);
});

test('rulesPrompt: motorun kendisi okuduğu dosyayı eklemez, gerisini sınırlı uzunlukta ekler', async () => {
  const { repo } = await project();
  const rules = await findRules(repo);
  const codex = rulesPrompt(rules, 'codex');
  assert.match(codex, /CLAUDE\.md ---\nCommit mesajları Türkçe\./);
  assert.match(codex, /copilot-instructions\.md/);
  assert.doesNotMatch(codex, /node --test/, 'Codex AGENTS.md dosyasını kendisi okur');
  const claude = rulesPrompt(rules, 'claude');
  assert.match(claude, /node --test/);
  assert.doesNotMatch(claude, /Commit mesajları/);
  assert.equal(rulesPrompt([], 'codex'), '');
  assert.equal(rulesPrompt([{ name: 'CLAUDE.md', rel: 'CLAUDE.md', text: 'x' }], 'claude'), '');
  const long = rulesPrompt([{ name: 'AGENTS.md', rel: 'AGENTS.md', text: 'a'.repeat(10_000) }, { name: 'GEMINI.md', rel: 'GEMINI.md', text: 'b'.repeat(10_000) }], 'claude');
  assert.ok(long.length < 6500, `toplam sınırlı: ${long.length}`);
  assert.match(long, /kırpıldı/);
});

test('runner: görev klasörlü işte kurallar ilk mesajın başına eklenir, devam eden oturumda tekrar eklenmez', async () => {
  const { repo } = await project();
  const calls = [];
  const agents = [{ id: 'a', name: 'Dev', engine: 'codex', system: '' }];
  const store = { list: () => agents, get: (id) => agents.find((x) => x.id === id) ?? null, getKey: () => null };
  const runner = createAgentRunner({ store, bins: { codex: 'codex.exe' }, mkdirImpl: async () => {}, throttleMs: 0,
    cliImpl: async (o) => { calls.push(o); return { text: 'ok', sessionId: 's1' }; } });
  await runner.ask('a', 'görev', { cwd: repo });
  await runner.ask('a', 'düzeltme', { cwd: repo });
  assert.match(calls[0].prompt, /^Projenin kural dosyaları[\s\S]*Commit mesajları Türkçe[\s\S]*görev$/);
  assert.equal(calls[1].prompt, 'düzeltme');
});
