// Ofis düzeni (kullanıcının düzenlediği): ajan → masa sabitlemeleri ve sahneye konan süs eşyaları.
// ofis.json'da `officeLayout` olarak saklanır. Konumlar sahne görselinin 0..1 kesirleridir, böylece
// pencere boyutundan ve çözünürlükten bağımsızdır.

/** Yerleştirilebilir süs eşyaları (çizimleri renderer/decor.js'de). */
export const DECOR_KINDS = ['plant', 'tallPlant', 'lamp', 'coffee', 'cat', 'poster', 'boxes', 'trophy', 'whiteboard', 'beanbag'];
export const MAX_DECOR = 60;
const MAX_PINS = 64;

export const emptyLayout = () => ({ pins: {}, decor: [] });

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * Gelen düzeni doğrular ve temizler. Hatalı biçimde hata fırlatır (yazılmaz); sınır dışı konumlar
 * kenara çekilir. reserved: başkasına verilemeyen masalar (yönetici, Prompt Master).
 */
export function normalizeLayout(raw, { desks = 12, reserved = [] } = {}) {
  if (raw == null) return emptyLayout();
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('ofis düzeni bir nesne olmalı');
  const pins = {};
  const taken = new Set(reserved);
  const pinEntries = Object.entries(raw.pins ?? {});
  if (pinEntries.length > MAX_PINS) throw new Error(`en fazla ${MAX_PINS} masa sabitlemesi`);
  for (const [key, desk] of pinEntries) {
    if (typeof key !== 'string' || !key || key.length > 200) throw new Error('geçersiz ajan anahtarı');
    if (!Number.isInteger(desk) || desk < 0 || desk >= desks) throw new Error(`geçersiz masa: ${desk}`);
    if (taken.has(desk)) continue; // ayrılmış ya da başka ajana sabitlenmiş masa: yok sayılır
    taken.add(desk);
    pins[key] = desk;
  }
  const list = raw.decor ?? [];
  if (!Array.isArray(list)) throw new Error('süsler bir liste olmalı');
  if (list.length > MAX_DECOR) throw new Error(`en fazla ${MAX_DECOR} süs`);
  const ids = new Set();
  const decor = [];
  for (const d of list) {
    if (!d || !DECOR_KINDS.includes(d.kind)) throw new Error(`bilinmeyen süs: ${d?.kind}`);
    if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) throw new Error('süs konumu sayı olmalı');
    let id = typeof d.id === 'string' && /^[\w-]{1,40}$/.test(d.id) ? d.id : `d${decor.length + 1}`;
    while (ids.has(id)) id = `${id}x`;
    ids.add(id);
    decor.push({ id, kind: d.kind, x: Math.round(clamp01(d.x) * 1e4) / 1e4, y: Math.round(clamp01(d.y) * 1e4) / 1e4, ...(d.flip ? { flip: true } : {}) });
  }
  return { pins, decor };
}

/** Ajanı masaya sabitler (o masadaki başka sabitleme kalkar); desk null ise sabitleme kalkar. */
export function pinAgent(layout, key, desk) {
  const pins = Object.fromEntries(Object.entries(layout.pins).filter(([k, d]) => k !== key && d !== desk));
  if (desk != null) pins[key] = desk;
  return { ...layout, pins };
}

/** Süs ekler / taşır / siler (saf). */
export function addDecor(layout, kind, x, y, id = `d${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`) {
  if (layout.decor.length >= MAX_DECOR) return layout;
  return { ...layout, decor: [...layout.decor, { id, kind, x: clamp01(x), y: clamp01(y) }] };
}
export const moveDecor = (layout, id, x, y) => ({ ...layout, decor: layout.decor.map((d) => (d.id === id ? { ...d, x: clamp01(x), y: clamp01(y) } : d)) });
export const removeDecor = (layout, id) => ({ ...layout, decor: layout.decor.filter((d) => d.id !== id) });

/** (x, y) kesir noktasına en yakın süs (r: kesir yarıçapı), yoksa null. Üstte çizilen (sonraki) önce. */
export function decorAt(layout, x, y, r = 0.025, aspect = 1) {
  let best = null; let bd = r;
  for (const d of layout.decor) {
    const dist = Math.hypot(d.x - x, (d.y - y) / aspect);
    if (dist <= bd) { bd = dist; best = d; }
  }
  return best;
}
