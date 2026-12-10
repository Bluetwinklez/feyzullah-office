// Ofis düzenleyicisinin süs eşyaları: harf ızgarasından çizilen küçük piksel sanatı (görsel dosyası yok).
// Her harf bir renk; '.' boş. Çizim noktası eşyanın ayak (alt orta) noktasıdır.

const PAL = {
  k: '#1b1f2a', // kontur
  g: '#3fae5a', G: '#2a7d40', l: '#7fd98a', // yeşiller
  p: '#b86b3c', P: '#8a4a26', // saksı
  w: '#f3efe6', W: '#cfc8b8', // beyaz / gri
  y: '#ffd45c', Y: '#e8a93a', // sarı / altın
  r: '#e0524f', R: '#a83434', // kırmızı
  b: '#4f8fe0', B: '#2f5fa8', // mavi
  o: '#f29b4b', O: '#c8702c', // turuncu (kedi)
  m: '#6b5b4b', M: '#4a3d31', // kahve / ahşap
  s: '#9aa3b2', S: '#6b7383', // metal
  v: '#8f6bd8', V: '#6a48b0', // mor (puf)
};

export const DECOR_ART = {
  plant: [
    '...g.g...',
    '..glgGg..',
    '.gGlgglg.',
    '..gGgGg..',
    '...gGg...',
    '..kpppk..',
    '..kpPpk..',
    '...kPk...',
  ],
  tallPlant: [
    '....g....',
    '...glg...',
    '..gGlGg..',
    '.g.glg.g.',
    '..gGgGg..',
    '.gGl.lGg.',
    '..gGgGg..',
    '...gGg...',
    '....G....',
    '...kpk...',
    '..kpppk..',
    '..kpPpk..',
    '...kkk...',
  ],
  lamp: [
    '..yyyyy..',
    '.yYYYYYy.',
    '...kSk...',
    '....s....',
    '....s....',
    '....s....',
    '....s....',
    '...sSs...',
    '..kSSSk..',
  ],
  coffee: [
    '.kkkkkkk.',
    '.kSSSSSk.',
    '.ksrrrsk.',
    '.kSSSSSk.',
    '.kS...Sk.',
    '.kS.w.Sk.',
    '.kSSSSSk.',
    '.kkkkkkk.',
  ],
  cat: [
    '.o...o...',
    '.oo.oo...',
    '.ooooo...',
    '.okoko..o',
    '.ooooo..o',
    '..oOOoooo',
    '..oOOOOo.',
    '..o.o.o..',
  ],
  poster: [
    'kkkkkkkk',
    'kbbbbbbk',
    'kbyyybbk',
    'kbyyybbk',
    'kbbbbgbk',
    'kbbggggk',
    'kggggggk',
    'kkkkkkkk',
  ],
  boxes: [
    '...kkkkk.',
    '...kmMmk.',
    '...kmmmk.',
    'kkkkkkkk.',
    'kmmMmmmk.',
    'kmmMmmmk.',
    'kmmmmmmk.',
    'kkkkkkkk.',
  ],
  trophy: [
    '.kyyyyyk.',
    'kyyYyyyyk',
    'ky.yyy.yk',
    '.kyyyyyk.',
    '..kyyyk..',
    '...kyk...',
    '..kMMMk..',
    '..kMMMk..',
  ],
  whiteboard: [
    'kkkkkkkkkkkk',
    'kwwwwwwwwwwk',
    'kwbbw.rrw.wk',
    'kwww.bww.rwk',
    'kwwwwwwwwwwk',
    'kkkkkkkkkkkk',
    '..s......s..',
    '..s......s..',
    '.sS......Ss.',
  ],
  beanbag: [
    '...vvvv...',
    '..vvvvvv..',
    '.vvVvvvvv.',
    'vvVVvvvvvv',
    'vVVVVvvvvv',
    '.VVVVVVVV.',
  ],
};

export const DECOR_LABEL = {
  plant: 'Bitki', tallPlant: 'Büyük bitki', lamp: 'Lamba', coffee: 'Kahve makinesi', cat: 'Kedi',
  poster: 'Poster', boxes: 'Koliler', trophy: 'Kupa', whiteboard: 'Beyaz tahta', beanbag: 'Puf',
};

/** Eşyayı ayak noktası (x, y) olacak şekilde çizer; s: bir pikselin dünya boyu. */
export function drawDecor(ctx, kind, x, y, s = 3, { flip = false, ghost = false, selected = false } = {}) {
  const art = DECOR_ART[kind];
  if (!art) return;
  const h = art.length; const w = Math.max(...art.map((r) => r.length));
  const left = Math.round(x - (w * s) / 2); const top = Math.round(y - h * s);
  ctx.save();
  if (ghost) ctx.globalAlpha = 0.55;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), (w * s) / 2.4, s * 1.2, 0, 0, Math.PI * 2); ctx.fill();
  for (let r = 0; r < h; r++) {
    const row = art[r];
    for (let c = 0; c < row.length; c++) {
      const col = PAL[row[c]];
      if (!col) continue;
      ctx.fillStyle = col;
      const cx = flip ? w - 1 - c : c;
      ctx.fillRect(left + cx * s, top + r * s, s, s);
    }
  }
  if (selected) { ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = 1.5; ctx.strokeRect(left - 2.5, top - 2.5, w * s + 5, h * s + 5); }
  ctx.restore();
}

/** Paletteki düğme simgesi için küçük önizleme (data URL). */
export function decorIcon(kind, size = 36) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const art = DECOR_ART[kind];
  const s = Math.max(1, Math.floor((size - 6) / Math.max(art.length, ...art.map((r) => r.length))));
  drawDecor(c.getContext('2d'), kind, size / 2, size - 3, s);
  return c.toDataURL();
}
