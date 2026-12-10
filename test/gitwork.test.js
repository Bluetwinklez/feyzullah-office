import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chmod, mkdtemp, mkdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanupWorktrees, git, mergeWorktree, prepareWorktree, projectLane, removeWorktree } from '../src/gitwork.js';

async function repo() {
  const dir = await mkdtemp(join(tmpdir(), 'gw-'));
  const r = join(dir, 'proje');
  await mkdir(join(r, 'src'), { recursive: true });
  await git(['init', '-q', '-b', 'main'], r);
  await writeFile(join(r, 'src', 'a.txt'), 'a\n');
  await git(['add', '.'], r);
  await git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'ilk'], r);
  return { dir, r, wtRoot: join(dir, 'wt') };
}

test('git deposu değilse ya da commit yoksa ağaç açılmaz', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gw0-'));
  assert.equal(await prepareWorktree(dir, 't1', join(dir, 'wt')), null);
});

test('post-merge test timeout terminates the npm process tree', { timeout: 15_000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ofis-timeout-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'package.json'), JSON.stringify({ scripts: { test: 'node hang.cjs' } }));
  await writeFile(join(dir, 'hang.cjs'), 'setInterval(() => {}, 1000);');
  const { runProjectTests } = await import('../src/gitwork.js');
  const result = await runProjectTests(dir, { timeoutMs: 1500 });
  assert.equal(result.ok, false);
  assert.match(result.tail, /zaman aşımı/);
});

test('hazırla → uzman yazar (commit etmeden) → birleştir: değişiklik ana dala gelir, ağaç ve dal kalkar', async () => {
  const { r, wtRoot } = await repo();
  const p = await prepareWorktree(join(r, 'src'), 't1', wtRoot);
  assert.equal(p.branch, 'ofis/t1');
  assert.ok(p.cwd.endsWith(join('proje-t1', 'src')), 'alt klasör korunur');
  await writeFile(join(p.cwd, 'b.txt'), 'yeni\n');
  assert.equal(existsSync(join(r, 'src', 'b.txt')), false, 'kullanıcının kopyasına dokunulmadı');
  const m = await mergeWorktree({ ...p, title: 'b ekle' });
  assert.equal(m.ok, true);
  assert.equal((await readFile(join(r, 'src', 'b.txt'), 'utf8')).trim(), 'yeni'); // autocrlf CRLF yapabilir
  assert.equal(existsSync(p.worktree), false);
  assert.equal((await git(['branch', '--list', 'ofis/t1'], r)).out, '');
});

test('depoda commit edilmemiş değişiklik varsa birleştirmez', async () => {
  const { r, wtRoot } = await repo();
  const p = await prepareWorktree(r, 't2', wtRoot);
  await writeFile(join(p.cwd, 'c.txt'), 'c\n');
  await writeFile(join(r, 'src', 'a.txt'), 'kullanıcı değiştirdi\n');
  const m = await mergeWorktree({ ...p, title: 'c' });
  assert.equal(m.ok, false);
  assert.match(m.error, /commit edilmemiş/);
  assert.ok(existsSync(p.worktree), 'ağaç duruyor');
  await removeWorktree({ ...p, deleteBranch: true, force: true });
  assert.equal(existsSync(p.worktree), false);
});

test('eski ağaçlar temizlenir: iş dala kaydedilir, dal kalır', async () => {
  const { r, wtRoot } = await repo();
  const p = await prepareWorktree(r, 't3', wtRoot);
  await writeFile(join(p.cwd, 'd.txt'), 'd\n');
  const old = new Date(Date.now() - 10 * 86_400_000);
  await utimes(p.worktree, old, old);
  assert.deepEqual(await cleanupWorktrees(wtRoot), ['proje-t3']);
  assert.equal(existsSync(p.worktree), false);
  assert.match((await git(['show', 'ofis/t3:d.txt'], r)).out, /d/);
});

test('aynı grup aynı depoda tek ağaç/dal paylaşır; alt klasör korunur; başka grup ayrı dal', async () => {
  const { sharedPreparer } = await import('../src/gitwork.js');
  const { r, wtRoot } = await repo();
  const prep = sharedPreparer(wtRoot);
  const a = await prep(r, 'g1');
  const b = await prep(join(r, 'src'), 'g1');
  assert.equal(a.branch, 'ofis/g1');
  assert.equal(b.branch, 'ofis/g1');
  assert.equal(a.worktree, b.worktree);
  assert.ok(b.cwd.endsWith(join('proje-g1', 'src')));
  const c = await prep(r, 'g2');
  assert.equal(c.branch, 'ofis/g2');
  assert.equal(await prep(await mkdtemp(join(tmpdir(), 'nogit-')), 'g1'), null);
});

test('temizlik: korunacak (süren) ağaçlara dokunulmaz', async () => {
  const { r, wtRoot } = await repo();
  const p = await prepareWorktree(r, 't4', wtRoot);
  const old = new Date(Date.now() - 10 * 86_400_000);
  await utimes(p.worktree, old, old);
  assert.deepEqual(await cleanupWorktrees(wtRoot, 7 * 86_400_000, Date.now(), new Set([p.worktree.toLowerCase()])), []);
  assert.ok(existsSync(p.worktree));
});

test('branchDiff: dalın ana dala göre özeti ve farkı', async () => {
  const { branchDiff } = await import('../src/gitwork.js');
  const { r, wtRoot } = await repo();
  const p = await prepareWorktree(r, 't5', wtRoot);
  await writeFile(join(p.cwd, 'yeni.txt'), 'merhaba\n');
  const d = await branchDiff(p);
  assert.equal(d.ok, true);
  assert.match(d.stat, /yeni\.txt/);
  assert.match(d.diff, /\+merhaba/);
  assert.equal((await branchDiff({ repo: r, worktree: null, branch: 'yok' })).ok, false);
});

test('birleştirme commit kimliğini döner; geri alma (revert) değişikliği geri çeker, geçmiş silinmez', async () => {
  const { revertMerge } = await import('../src/gitwork.js');
  const { r, wtRoot } = await repo();
  const p = await prepareWorktree(r, 't6', wtRoot);
  await writeFile(join(p.cwd, 'z.txt'), 'z\n');
  const m = await mergeWorktree({ ...p, title: 'z' });
  assert.ok(m.ok && /^[0-9a-f]{7,}$/.test(m.commit));
  assert.ok(existsSync(join(r, 'z.txt')));
  const v = await revertMerge({ repo: r, commit: m.commit });
  assert.equal(v.ok, true);
  assert.equal(existsSync(join(r, 'z.txt')), false);
  assert.match((await git(['log', '--oneline', '-1'], r)).out, /Revert/);
});

test('runProjectTests: package.json test betiği varsa çalıştırır ve sonucu döner; yoksa çalıştırmaz', async () => {
  const { runProjectTests } = await import('../src/gitwork.js');
  const dir = await mkdtemp(join(tmpdir(), 'rt-'));
  assert.equal((await runProjectTests(dir)).ran, false);
  await writeFile(join(dir, 'package.json'), JSON.stringify({ scripts: { test: 'node -e "console.log(\'tamam\')"' } }));
  const ok = await runProjectTests(dir);
  assert.deepEqual([ok.ran, ok.ok], [true, true]);
  assert.match(ok.tail, /tamam/);
  await writeFile(join(dir, 'package.json'), JSON.stringify({ scripts: { test: 'node -e "process.exit(3)"' } }));
  const bad = await runProjectTests(dir);
  assert.deepEqual([bad.ran, bad.ok], [true, false]);
});

test('worktreeFate: Ofis dışında birleştirilen / silinen / duran dal pano için doğru okunur', async () => {
  const { worktreeFate } = await import('../src/gitwork.js');
  const { r, wtRoot } = await repo();
  const id = ['-c', 'user.name=t', '-c', 'user.email=t@t'];
  // 1) çalışma kopyası duruyorsa dokunulmaz
  const p1 = await prepareWorktree(r, 'd1', wtRoot);
  assert.equal(await worktreeFate(p1), null);
  // 2) elle birleştirilip dal silinmiş: birleştirme commit'i bulunur
  await writeFile(join(p1.worktree, 'x.txt'), 'x\n');
  await git(['add', '-A'], p1.worktree); await git([...id, 'commit', '-qm', 'x'], p1.worktree);
  await git([...id, 'merge', '--no-ff', '-m', 'Ofis: x (ofis/d1)', 'ofis/d1'], r);
  await git(['worktree', 'remove', '--force', p1.worktree], r); await git(['branch', '-D', 'ofis/d1'], r);
  const f1 = await worktreeFate(p1);
  assert.equal(f1.merged, true); assert.equal(f1.worktree, null); assert.match(f1.mergeCommit, /^[0-9a-f]{7,}$/);
  // 3) birleştirilmeden silinmiş: atıldı
  const p2 = await prepareWorktree(r, 'd2', wtRoot);
  await writeFile(join(p2.worktree, 'y.txt'), 'y\n');
  await git(['add', '-A'], p2.worktree); await git([...id, 'commit', '-qm', 'y'], p2.worktree);
  await git(['worktree', 'remove', '--force', p2.worktree], r); await git(['branch', '-D', 'ofis/d2'], r);
  assert.deepEqual(await worktreeFate(p2), { discarded: true, worktree: null });
  // 4) dal duruyor, ana dala katılmış (ör. fast-forward), kopya yok: birleştirildi
  const p3 = await prepareWorktree(r, 'd3', wtRoot);
  await writeFile(join(p3.worktree, 'z.txt'), 'z\n');
  await git(['add', '-A'], p3.worktree); await git([...id, 'commit', '-qm', 'z'], p3.worktree);
  await git(['worktree', 'remove', '--force', p3.worktree], r);
  await git(['merge', '--ff-only', 'ofis/d3'], r);
  const f3 = await worktreeFate(p3);
  assert.equal(f3.merged, true); assert.equal(f3.worktree, null);
  assert.equal(f3.mergeCommit, null, 'harici HEAD geri alınacak merge olarak varsayılmaz');
  // 5) dal duruyor ama birleştirilmemiş, kopya yok: yalnız kopya bilgisi düşer
  const p4 = await prepareWorktree(r, 'd4', wtRoot);
  await writeFile(join(p4.worktree, 'w.txt'), 'w\n');
  await git(['add', '-A'], p4.worktree); await git([...id, 'commit', '-qm', 'w'], p4.worktree);
  await git(['worktree', 'remove', '--force', p4.worktree], r);
  assert.deepEqual(await worktreeFate(p4), { worktree: null });
});

test('cleanup preserves uncommitted files when a commit hook fails', async (t) => {
  const { dir, r, wtRoot } = await repo();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const p = await prepareWorktree(r, 'failed-save', wtRoot);
  await writeFile(join(p.cwd, 'pending.txt'), 'keep this work');
  const hooks = join(dir, 'hooks');
  await mkdir(hooks);
  await writeFile(join(hooks, 'pre-commit'), '#!/bin/sh\nexit 1\n');
  await chmod(join(hooks, 'pre-commit'), 0o755);
  await git(['config', 'core.hooksPath', hooks], r);
  const old = new Date(Date.now() - 10 * 86_400_000);
  await utimes(p.worktree, old, old);
  assert.deepEqual(await cleanupWorktrees(wtRoot), []);
  assert.equal(await readFile(join(p.cwd, 'pending.txt'), 'utf8'), 'keep this work');
  const { branchDiff } = await import('../src/gitwork.js');
  assert.equal((await branchDiff(p)).ok, false, 'failed saves must not return an incomplete diff');
});

test('cleanup preserves files when git add cannot acquire the index lock', async (t) => {
  const { dir, r, wtRoot } = await repo();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const p = await prepareWorktree(r, 'locked-index', wtRoot);
  await writeFile(join(p.cwd, 'pending.txt'), 'keep');
  const index = await git(['rev-parse', '--path-format=absolute', '--git-path', 'index'], p.cwd);
  await writeFile(`${index.out}.lock`, '');
  assert.deepEqual(await cleanupWorktrees(wtRoot, -1), []);
  assert.ok(existsSync(join(p.cwd, 'pending.txt')));
});

test('removal errors preserve the branch and are reported to the caller', async (t) => {
  const { dir, r, wtRoot } = await repo();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const p = await prepareWorktree(r, 'locked-tree', wtRoot);
  await git(['worktree', 'lock', p.worktree], r);
  const result = await removeWorktree({ ...p, deleteBranch: true, force: true });
  assert.equal(result.ok, false);
  assert.ok(result.error);
  assert.ok(existsSync(p.worktree));
  assert.ok((await git(['rev-parse', '--verify', p.branch], r)).ok);
  assert.equal((await removeWorktree({ repo: join(dir, 'missing') })).ok, false);
});

test('a saved branch remains reviewable and mergeable after worktree cleanup', async (t) => {
  const { dir, r, wtRoot } = await repo();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const p = await prepareWorktree(r, 'archived', wtRoot);
  await writeFile(join(p.cwd, 'saved.txt'), 'saved');
  await cleanupWorktrees(wtRoot, -1);
  const { branchDiff } = await import('../src/gitwork.js');
  assert.equal((await branchDiff(p)).ok, true);
  assert.equal((await mergeWorktree(p)).ok, true);
  assert.equal(await readFile(join(r, 'saved.txt'), 'utf8'), 'saved');
});


test('project lanes identify a repository across subdirectories and separate unrelated folders', async () => {
  const { dir, r } = await repo();
  try {
    assert.equal(await projectLane(r), await projectLane(join(r, 'src')));
    assert.notEqual(await projectLane(r), await projectLane(dir));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('detectTestCommand: npm dışında pytest, Cargo, Go, .NET, Gradle ve Maven projelerini tanır', async () => {
  const { detectTestCommand } = await import('../src/gitwork.js');
  const make = async (files) => {
    const dir = await mkdtemp(join(tmpdir(), 'dt-'));
    for (const [name, body] of Object.entries(files)) await writeFile(join(dir, name), body);
    return dir;
  };
  const tool = async (files) => (await detectTestCommand(await make(files)))?.tool ?? null;
  assert.equal(await tool({}), null);
  assert.equal(await tool({ 'package.json': JSON.stringify({ scripts: { test: 'echo "Error: no test specified" && exit 1' } }) }), null);
  assert.equal(await tool({ 'package.json': JSON.stringify({ scripts: { test: 'node --test' } }), 'Cargo.toml': '' }), 'npm test', 'npm önce gelir');
  assert.equal(await tool({ 'pyproject.toml': '[tool.pytest.ini_options]\n' }), 'pytest');
  assert.equal(await tool({ 'pyproject.toml': '[project]\nname = "x"\n' }), null, 'pytest ayarı olmayan pyproject');
  assert.equal(await tool({ 'setup.cfg': '[tool:pytest]\n' }), 'pytest');
  assert.equal(await tool({ 'conftest.py': '' }), 'pytest');
  assert.equal(await tool({ 'Cargo.toml': '[package]\n' }), 'cargo test');
  assert.equal(await tool({ 'go.mod': 'module x\n' }), 'go test');
  assert.equal(await tool({ 'App.csproj': '<Project/>' }), 'dotnet test');
  assert.equal(await tool({ [process.platform === 'win32' ? 'gradlew.bat' : 'gradlew']: '' }), 'gradle test');
  assert.equal(await tool({ 'pom.xml': '<project/>' }), 'mvn test');
  const npm = await detectTestCommand(await make({ 'package.json': JSON.stringify({ scripts: { test: 'x' }, dependencies: { a: '1' } }) }));
  assert.deepEqual(npm.install.args.slice(0, 1), ['install'], 'node_modules yoksa önce kurulum');
});

test('runProjectTests: npm dışı araç da çalışır ve hangi araç olduğu döner', async () => {
  const { runProjectTests } = await import('../src/gitwork.js');
  const dir = await mkdtemp(join(tmpdir(), 'rtp-'));
  await writeFile(join(dir, 'pytest.ini'), '[pytest]\n');
  const r = await runProjectTests(dir, { timeoutMs: 60_000 });
  assert.equal(r.ran, true);
  assert.equal(r.tool, 'pytest');
  assert.equal(typeof r.ok, 'boolean', 'python/pytest kurulu olmasa da sonuç döner');
});

test('openPullRequest: bekleyen işi kaydeder, dalı iter, gh ile PR açar; açık PR varsa onu döner', async () => {
  const { openPullRequest, prBody } = await import('../src/gitwork.js');
  const { dir, r, wtRoot } = await repo();
  const origin = join(dir, 'origin.git');
  await git(['init', '-q', '--bare', origin], dir);
  assert.match((await openPullRequest({ repo: r, branch: 'ofis/yok' })).error, /uzak deposu yok/);
  await git(['remote', 'add', 'origin', origin], r);
  const p = await prepareWorktree(r, 'pr1', wtRoot);
  const calls = [];
  const fakeGh = (open) => async (args) => {
    calls.push(args);
    if (args[1] === 'view') return open ? { ok: true, out: 'https://github.com/s/d/pull/7' } : { ok: false, out: '', err: 'no pull requests found' };
    return { ok: true, out: 'https://github.com/s/d/pull/8\n' };
  };
  assert.match((await openPullRequest({ ...p, title: 'boş' }, { ghImpl: fakeGh(false) })).error, /yeni commit yok/);
  await writeFile(join(p.cwd, 'yeni.txt'), 'x\n'); // uzman commit etmedi
  const made = await openPullRequest({ ...p, title: 'yeni dosya', body: prBody([{ title: 'a | b', name: 'Uzman', status: 'done', command: 'yap' }]) }, { ghImpl: fakeGh(false) });
  assert.deepEqual(made, { ok: true, url: 'https://github.com/s/d/pull/8' });
  assert.ok((await git(['rev-parse', '--verify', 'refs/heads/ofis/pr1'], origin)).ok, 'dal uzak depoya itildi');
  const create = calls.find((a) => a[1] === 'create');
  assert.deepEqual(create.slice(0, 6), ['pr', 'create', '--head', 'ofis/pr1', '--base', 'main']);
  assert.match(create[create.indexOf('--body') + 1], /\| a \\\| b \|/);
  assert.equal((await git(['status', '--porcelain'], r)).out, '', 'kullanıcının kopyasına dokunulmadı');
  const again = await openPullRequest({ ...p, title: 'yeni dosya' }, { ghImpl: fakeGh(true) });
  assert.deepEqual(again, { ok: true, url: 'https://github.com/s/d/pull/7', existed: true });
  const noGh = await openPullRequest({ ...p, title: 'x' }, { ghImpl: async () => ({ ok: false, out: '', err: 'spawn gh ENOENT' }) });
  assert.match(noGh.error, /gh\) bulunamadı/);
  await removeWorktree({ ...p, deleteBranch: true, force: true });
});

test('killTreeWin: ebeveyni ölmüş (yetim) torun da öldürülür', { skip: process.platform !== 'win32', timeout: 30_000 }, async () => {
  const { killTreeWin } = await import('../src/gitwork.js');
  const { spawn } = await import('node:child_process');
  // Ebeveyn bir torun başlatıp hemen çıkar: torun yetim kalır (taskkill /T onu artık görmez).
  const parent = spawn(process.execPath, ['-e', "const c=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',detached:true});c.unref();console.log(c.pid);setTimeout(()=>process.exit(0),300)"], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  let out = '';
  parent.stdout.on('data', (c) => { out += c; });
  await new Promise((r) => parent.on('close', r));
  const orphan = Number(out.trim());
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  assert.ok(alive(orphan), 'torun ebeveynden sonra yaşıyor');
  const killed = await killTreeWin(parent.pid, { rounds: 2, gapMs: 100 });
  assert.ok(killed.includes(orphan));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(alive(orphan), false);
});
