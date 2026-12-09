// Uygulama içi güncelleme (Noesis'teki gibi): açılışta ve birkaç saatte bir GitHub'daki son
// sürüme bakar, daha yeniyse MSI'ı arka planda indirir, SHA256SUMS.txt ile doğrular ve hazır
// olduğunu bildirir. Kurulum kullanıcının elinin altında yapılmaz: "Güncellemeyi kur" seçilince
// ya da uygulama kapanırken MSI pasif kipte kurulur ve uygulama yeniden açılır.
import { createHash } from 'node:crypto';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const REPO = 'Bluetwinklez/feyzullah-office';
export const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;
const MAX_MSI_BYTES = 1024 * 1024 * 1024;

/** "v0.1.10" ile "0.1.9" gibi sürümleri sayı sayı karşılaştırır: >0 a daha yeni. */
export function compareVersions(a, b) {
  const parts = (v) => String(v).trim().replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map((p) => Number.parseInt(p, 10) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export const msiName = (version) => `feyzullah-ofis-${version}-windows-x64.msi`;

/** SHA256SUMS.txt içinde `name` dosyasının özeti (küçük harf), yoksa null. */
export function sumFor(text, name) {
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.trim().match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (m && m[2].trim() === name) return m[1].toLowerCase();
  }
  return null;
}

/** GitHub'ın "latest release" yanıtından sürüm ve iki dosyanın adresi; uygun değilse null. */
export function releaseAssets(release) {
  if (!release || release.draft || release.prerelease || typeof release.tag_name !== 'string') return null;
  const version = release.tag_name.replace(/^v/i, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) return null;
  const find = (name) => (release.assets ?? []).find((a) => a?.name === name)?.browser_download_url;
  const msi = find(msiName(version));
  const sums = find('SHA256SUMS.txt');
  const ok = (u) => typeof u === 'string' && u.startsWith(`https://github.com/${REPO}/releases/download/`);
  return ok(msi) && ok(sums) ? { version, msi, sums } : null;
}

/**
 * Güncelleyici. `fetch` GitHub'a gider (testlerde sahtesi verilir), `dir` indirmelerin klasörüdür.
 * `onChange(state)` durum her değiştiğinde çağrılır: { status, version, file, error }.
 */
export function createUpdater({ current, dir, fetch = globalThis.fetch, onChange = () => {} }) {
  let state = { status: 'idle', version: null, file: null, error: null };
  let busy = false;
  const set = (next) => { state = { ...state, ...next }; onChange(state); };
  const get = async (url, kind) => {
    const res = await fetch(url, { headers: { 'User-Agent': `feyzullah-ofis/${current}`, Accept: kind === 'json' ? 'application/vnd.github+json' : '*/*' }, redirect: 'follow' });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    if (kind === 'json') return res.json();
    if (kind === 'text') return res.text();
    const length = Number(res.headers.get?.('content-length') ?? 0);
    if (length > MAX_MSI_BYTES) throw new Error('güncelleme dosyası çok büyük');
    return Buffer.from(await res.arrayBuffer());
  };

  async function check() {
    if (busy || state.status === 'ready') return state;
    busy = true;
    try {
      set({ status: 'checking', error: null });
      const found = releaseAssets(await get(`https://api.github.com/repos/${REPO}/releases/latest`, 'json'));
      if (!found || compareVersions(found.version, current) <= 0) {
        set({ status: 'up-to-date', version: null });
        return state;
      }
      set({ status: 'downloading', version: found.version });
      const expected = sumFor(await get(found.sums, 'text'), msiName(found.version));
      if (!expected) throw new Error('SHA256SUMS.txt bu sürümün MSI dosyasını listelemiyor');
      const bytes = await get(found.msi, 'bytes');
      const actual = createHash('sha256').update(bytes).digest('hex');
      if (actual !== expected) throw new Error('indirilen güncellemenin özeti tutmuyor');
      await mkdir(dir, { recursive: true });
      // Eski indirmeler yer kaplamasın.
      for (const name of await readdir(dir)) if (name.endsWith('.msi') && name !== msiName(found.version)) await rm(join(dir, name), { force: true });
      const file = join(dir, msiName(found.version));
      await writeFile(file, bytes);
      set({ status: 'ready', file });
    } catch (e) {
      set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
    } finally {
      busy = false;
    }
    return state;
  }

  return { check, state: () => state };
}

/**
 * MSI'ı pasif kipte kurup uygulamayı yeniden açan komut (Windows). Uygulama kapanınca çalışır;
 * kurulum, çalışan dosyaların yerine yenisini koyar.
 */
export function installCommand(file, exe) {
  const quote = (s) => `"${String(s).replace(/"/g, '')}"`;
  // `start /wait`: cmd does not wait for a windowed program on its own, and the app must reopen
  // only after the installer has finished.
  return ['cmd.exe', ['/d', '/s', '/c', `"start "" /wait msiexec /i ${quote(file)} /passive /norestart & start "" ${quote(exe)}"`]];
}
