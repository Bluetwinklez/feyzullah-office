// Ofis düzenleyicisi (arayüz): "Düzenle" kipinde süs eşyası koy / taşı / sil, ajanı sürükleyip masaya
// sabitle. Düzen ana sürece `officeLayout` ayarı olarak yazılır (doğrulama orada).
import { addDecor, decorAt, DECOR_KINDS, emptyLayout, moveDecor, pinAgent, removeDecor } from '../src/layout.js';
import { DECOR_LABEL, decorIcon } from './decor.js';

/**
 * opts: { view (tuval), stage, bar (araç çubuğu), button, getScene, toWorld(ev) → [wx, wy],
 *         actorAt(ev), agentName(key), save(layout) → Promise<{ok,error}>, toast(msg), onChange() }
 */
export function createEditor({ view, stage, bar, button, getScene, toWorld, actorAt, agentName, save, toast, onChange = () => {} }) {
  let layout = emptyLayout();
  let reserved = [];
  let adminDesk = null;
  let editing = false;
  let tool = null; // yerleştirilecek süs türü
  let selected = null; // seçili süs kimliği
  let drag = null; // { type: 'decor'|'agent', id|key, moved }
  let hoverDesk = null;
  let ghost = null;
  let saveTimer = null;
  let dirtyUntilSaved = false;

  const frac = (ev) => { const [wx, wy] = toWorld(ev); const s = getScene(); return [wx / s.W, wy / s.H]; };
  const deskAt = (ev) => {
    const s = getScene();
    if (!s.deskSpots) return null;
    const [wx, wy] = toWorld(ev);
    let best = null; let bd = 28;
    s.deskSpots().forEach(([x, y], i) => { const d = Math.hypot(x - wx, y - 8 - wy); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const persist = () => {
    dirtyUntilSaved = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const r = await save(layout);
      dirtyUntilSaved = false;
      if (!r?.ok) toast(`Düzen kaydedilemedi: ${r?.error ?? ''}`);
    }, 300);
  };
  const change = (next) => { layout = next; persist(); onChange(); };

  // Araç çubuğu: süs paleti + sil + sıfırla + bitti.
  const tools = DECOR_KINDS.map((kind) => {
    const b = document.createElement('button');
    b.className = 'ed-tool';
    b.title = `${DECOR_LABEL[kind]} koy`;
    b.dataset.kind = kind;
    const img = document.createElement('img'); img.alt = DECOR_LABEL[kind];
    b.append(img);
    b.onclick = () => { tool = tool === kind ? null : kind; selected = null; refreshBar(); };
    return b;
  });
  const mk = (cls, text, title, fn) => { const b = document.createElement('button'); b.className = cls; b.textContent = text; b.title = title; b.onclick = fn; return b; };
  const delBtn = mk('ed-act deny', '🗑 Sil', 'Seçili süsü kaldır (Delete)', () => removeSelected());
  const flipBtn = mk('ed-act', '⇋ Çevir', 'Seçili süsü yatay çevir', () => {
    if (!selected) return;
    change({ ...layout, decor: layout.decor.map((d) => (d.id === selected ? { ...d, flip: !d.flip } : d)) });
  });
  const resetBtn = mk('ed-act', '↺ Sıfırla', 'Tüm süsleri ve masa sabitlemelerini kaldır', () => {
    if (!layout.decor.length && !Object.keys(layout.pins).length) return;
    if (!window.confirm('Tüm süsler ve masa sabitlemeleri kaldırılsın mı?')) return;
    selected = null; change(emptyLayout()); refreshBar();
  });
  const doneBtn = mk('ed-act allow', '✓ Bitti', 'Düzenlemeyi bitir (Esc)', () => setEditing(false));
  const hint = document.createElement('span');
  hint.className = 'ed-hint dim';
  bar.replaceChildren(...tools, delBtn, flipBtn, resetBtn, hint, doneBtn);
  let iconsReady = false;

  function refreshBar() {
    if (!iconsReady) { for (const b of tools) b.querySelector('img').src = decorIcon(b.dataset.kind); iconsReady = true; }
    for (const b of tools) b.classList.toggle('on', b.dataset.kind === tool);
    delBtn.disabled = !selected; flipBtn.disabled = !selected;
    hint.textContent = tool ? `${DECOR_LABEL[tool]}: koymak için ofise tıkla` : selected ? 'Sürükleyerek taşı · Delete ile sil' : 'Ajanı bir masaya sürükle: o masa onun olur. Boş yere bırakırsan sabitleme kalkar.';
    stage.classList.toggle('placing', Boolean(tool));
  }
  function removeSelected() {
    if (!selected) return;
    change(removeDecor(layout, selected)); selected = null; refreshBar();
  }
  function setEditing(on) {
    if (on && !getScene().deskSpots) { toast('Düzenleyici bu ofis görünümünde kullanılamıyor'); return; }
    editing = on; tool = null; selected = null; drag = null; ghost = null; hoverDesk = null;
    bar.hidden = !on;
    button.classList.toggle('on', on);
    stage.classList.toggle('editing', on);
    if (on) refreshBar();
    else stage.classList.remove('placing');
    onChange();
  }
  button.onclick = () => setEditing(!editing);

  view.addEventListener('pointerdown', (ev) => {
    if (!editing || ev.button !== 0) return;
    ev.stopImmediatePropagation();
    const [fx, fy] = frac(ev);
    const s = getScene();
    if (tool) { change(addDecor(layout, tool, fx, fy)); selected = layout.decor.at(-1)?.id ?? null; tool = null; refreshBar(); return; }
    const d = decorAt(layout, fx, fy + 0.022, 0.03, s.H / s.W); // süsün ayak noktası altta: tıklama gövdesinin ortasına göre
    if (d) { selected = d.id; drag = { type: 'decor', id: d.id, moved: false, dx: d.x - fx, dy: d.y - fy }; refreshBar(); view.setPointerCapture(ev.pointerId); return; }
    const a = actorAt(ev);
    if (a) { drag = { type: 'agent', key: a.agent.key, moved: false }; selected = null; refreshBar(); view.setPointerCapture(ev.pointerId); return; }
    selected = null; refreshBar();
  }, true);
  view.addEventListener('pointermove', (ev) => {
    if (!editing) return;
    const [fx, fy] = frac(ev);
    ghost = tool ? { kind: tool, x: fx, y: fy } : null;
    hoverDesk = drag?.type === 'agent' ? deskAt(ev) : null;
    if (drag?.type === 'decor') { drag.moved = true; layout = moveDecor(layout, drag.id, fx + drag.dx, fy + drag.dy); }
    if (drag?.type === 'agent') drag.moved = true;
  });
  view.addEventListener('pointerup', (ev) => {
    if (!editing || !drag) return;
    const d = drag; drag = null;
    if (d.type === 'decor' && d.moved) change(layout);
    if (d.type === 'agent' && d.moved) {
      const desk = deskAt(ev);
      if (desk != null && reserved.includes(desk)) { toast('Bu masa ayrılmış (Yönetici / Prompt Master)'); }
      else {
        change(pinAgent(layout, d.key, desk));
        toast(desk == null ? `${agentName(d.key)}: masa sabitlemesi kalktı` : `${agentName(d.key)} artık ${desk + 1}. masada`);
      }
    }
    hoverDesk = null;
  });
  view.addEventListener('pointerleave', () => { ghost = null; });
  document.addEventListener('keydown', (ev) => {
    if (!editing || ev.target.closest?.('input, textarea, select')) return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); removeSelected(); }
    else if (ev.key === 'Escape') { ev.stopImmediatePropagation(); if (tool || selected) { tool = null; selected = null; refreshBar(); } else setEditing(false); }
  }, true);

  return {
    get editing() { return editing; },
    /** Ana süreçten gelen ayarlar: kaydedilmemiş değişiklik yoksa düzen oradan alınır. */
    sync(cfg) {
      reserved = cfg.reservedDesks ?? [];
      adminDesk = reserved[0] ?? null;
      if (!dirtyUntilSaved && !drag) layout = { pins: { ...(cfg.officeLayout?.pins ?? {}) }, decor: [...(cfg.officeLayout?.decor ?? [])] };
    },
    /** Sahneye çizim için: süsler ve (düzenlemedeyse) masa halkaları. */
    drawState() {
      const decor = layout.decor;
      if (!editing) return { decor, edit: null };
      const pins = new Map(Object.entries(layout.pins).map(([k, d]) => [d, agentName(k)]));
      return { decor, edit: { selected, pins, reserved, adminDesk, hoverDesk, ghost } };
    },
  };
}
