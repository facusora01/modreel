// The typography of captions and thumbnails: "type" in the edit file. Always pixel text: a font file is drawn
// small and cut to 1 bit per pixel, so any font comes out with hard, 8-bit edges.
//   "type": { "font": "minecraft" | "illager" | file.ttf/.otf (relative to <project>/Modreel/input or to the edit file), "size" (font files: the
//     height in pixels they were drawn for, found by itself when the font is a true pixel font, else 16), "bold", "italic", "caps", "spacing": extra pixels, "color", "accent",
//     "outline": color | false, "shadow": false, "box": "#rrggbbaa" | false (lower only),
//     "title" | "lower" | "stamp" | "end": { the same keys, for that style only } }
//   node type.mjs --selftest
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { userFile } from './lib.mjs';

const STYLES = ['title', 'lower', 'stamp', 'end'];
const FLAGS = ['bold', 'italic', 'caps'], COLORS = ['color', 'accent', 'outline', 'box'], NUMBERS = { size: [5, 32], spacing: [-1, 8] };
export const BUILT_IN = ['minecraft', 'illager'];

export function rgba(v) {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(v);
  if (!m) throw new Error(`bad color "${v}" in "type", write it as "#ffd75e"`);
  return [...Buffer.from(m[1] + (m[2] ?? 'ff'), 'hex')];
}

/** The typography of one style: the common keys of edit.type with the ones of the style on top, checked. */
export function typeOf(type = {}, style = 'lower', dir = '.') {
  const check = (t, where, common) => {
    if (!t || typeof t !== 'object' || Array.isArray(t)) throw new Error(`"${where}" must be an object`);
    for (const [k, v] of Object.entries(t)) {
      const bad = (what) => { throw new Error(`"${where}": "${k}" must be ${what}`); };
      if (common && STYLES.includes(k)) check(v, `${where}.${k}`);
      else if (k === 'font') { if (typeof v !== 'string') bad('a name or a file path'); }
      else if (FLAGS.includes(k)) { if (typeof v !== 'boolean') bad('true or false'); }
      else if (k === 'shadow') { if (typeof v !== 'boolean') bad('true or false'); }
      else if (COLORS.includes(k)) { if (!(v === false && (k === 'outline' || k === 'box'))) rgba(v); }
      else if (NUMBERS[k]) { const [a, b] = NUMBERS[k]; if (!Number.isInteger(v) || v < a || v > b) bad(`a whole number from ${a} to ${b}`); }
      else throw new Error(`unknown key "${k}" in "${where}", valid: ${['font', 'shadow', ...FLAGS, ...COLORS, ...Object.keys(NUMBERS), ...(common ? STYLES : [])].join(', ')}`);
    }
  };
  check(type, 'type', true);
  const t = { font: 'minecraft', spacing: 0, ...Object.fromEntries(Object.entries(type).filter(([k]) => !STYLES.includes(k))), ...type[style] };
  if (BUILT_IN.includes(t.font)) t.size = 8;
  else {
    if (!/\.(ttf|otf)$/i.test(t.font)) throw new Error(`unknown font "${t.font}", use ${BUILT_IN.join(', ')} or a .ttf/.otf file`);
    t.font = userFile(dir, t.font);
    if (!fs.existsSync(t.font)) throw new Error('font not found: ' + t.font);
    t.size ??= nativeSize(t.font);
  }
  return t;
}

/** textCv options of a style; `outline` is what the style does when the user says nothing. */
export function paint(t, o) {
  const outline = t.outline === undefined ? o.outline : t.outline !== false;
  return { ...o, outline, shadow: t.shadow !== false, fill: t.color ? rgba(t.color).slice(0, 3) : o.fill,
    acc: t.accent ? rgba(t.accent).slice(0, 3) : o.acc, outlineCol: t.outline ? rgba(t.outline).slice(0, 3) : undefined };
}

// ---------- glyphs: { a: 1 byte per pixel, w, h, asc: rows above the base line, adv } ----------
const made = new Map(); // file|size|char -> glyph, or null when the font does not have it

const NONE = '\ue000'; // private use: shows how the font draws a missing character
const DRAW = 'expansion=none:fontcolor=white:y_align=baseline:ft_load_flags=no_hinting';
// draws `texts` ({ text, size, x, y }) with a font file -> grey pixels, W per row
function draw(file, W, H, texts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'type-'));
  try {
    fs.copyFileSync(file, path.join(dir, 'font')); // plain names: no escaping of drive letters and spaces
    texts.forEach((t, i) => fs.writeFileSync(path.join(dir, i + '.txt'), t.text));
    fs.writeFileSync(path.join(dir, 'graph'), `color=black:s=${W}x${H}:d=1:r=1,format=gray` + texts.map((t, i) =>
      `,drawtext=fontfile=font:textfile=${i}.txt:fontsize=${t.size}:x=${t.x}:y=${t.y}:${DRAW}`).join(''));
    const r = spawnSync('ffmpeg', ['-v', 'error', '-/filter_complex', 'graph', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { cwd: dir, maxBuffer: 1 << 28 });
    if (r.status !== 0 || r.stdout.length !== W * H) throw new Error(`cannot draw the font ${path.basename(file)}: ` + String(r.stderr).slice(-300));
    return r.stdout;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// A pixel font has no grey edges at the size it was drawn for: the smallest such size, or 16 for any other font
const natives = new Map();
function nativeSize(file) {
  if (natives.has(file)) return natives.get(file);
  const sizes = Array.from({ length: 28 }, (_, i) => i + 5), W = 1024, row = 96;
  const px = draw(file, W, row * sizes.length, sizes.map((size, i) => ({ text: 'HamburgefonstxiRk', size, x: 20, y: i * row + 60 })));
  const n = sizes.find((_, i) => {
    let ink = 0, grey = 0;
    for (const p of px.subarray(i * row * W, (i + 1) * row * W)) if (p > 24) { ink++; if (p < 232) grey++; }
    return ink && grey / ink < .05;
  }) ?? 16;
  natives.set(file, n);
  return n;
}

function rasterise(file, size, chars) {
  const key = (c) => `${file}|${size}|${c}`;
  const todo = [...new Set([...chars, NONE])].filter((c) => !made.has(key(c)));
  if (!todo.length) return key;
  if (!todo.includes(NONE)) todo.push(NONE);
  const cell = size * 4, W = cell * todo.length;
  const px = draw(file, W, cell, todo.map((text, i) => ({ text, size, x: i * cell + size, y: size * 2 })));
  const glyphs = todo.map((_, i) => trim(px, W, i * cell, cell, size));
  const none = glyphs[todo.indexOf(NONE)], same = (g) => (g && none ? g.w === none.w && g.h === none.h && g.asc === none.asc && Buffer.compare(Buffer.from(g.a), Buffer.from(none.a)) === 0 : g === none);
  todo.forEach((c, i) => made.set(key(c), c !== NONE && !glyphs[i] ? null : same(glyphs[i]) ? null : glyphs[i]));
  return key;
}
// the ink of one cell, null when empty. The advance is the ink + 1 pixel, as the game does with its own font
function trim(px, W, x0, cell, size) {
  let l = cell, r = -1, t = cell, b = -1;
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) if (px[y * W + x0 + x] > 127) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  if (r < 0) return null;
  const w = r - l + 1, h = b - t + 1, a = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = px[(t + y) * W + x0 + l + x] > 127 ? 1 : 0;
  return { a, w, h, asc: size * 2 - t, adv: w + Math.max(1, Math.round(size / 8)) };
}

// bold: the ink again to the right, as the game does. italic: the rows above the base line lean right
export function vary(g, { bold, italic, spacing = 0, size = 8 }) {
  if (!g.w) return { ...g, adv: g.adv + spacing + (bold ? Math.round(size / 8) : 0) };
  const fat = bold ? Math.max(1, Math.round(size / 8)) : 0;
  const lean = (y) => (italic ? Math.max(0, Math.floor((g.asc - 1 - y) / 4)) : 0);
  const w = g.w + fat + lean(0), a = new Uint8Array(w * g.h);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.a[y * g.w + x]) for (let k = 0; k <= fat; k++) a[y * w + x + lean(y) + k] = 1;
  return { a, w, h: g.h, asc: g.asc, adv: g.adv + fat + spacing };
}

/**
 * The glyphs for `text`: a Map like the one of the game font, plus pitch (pixels per line), base and cap.
 * `game(name)` gives a font of the game. A character that the font does not have is taken from the game's font.
 */
export function fontFor(t, text, game, warn = () => {}) {
  const base = game('minecraft'), chars = [...new Set([...text, '?', ' ', 'H'])].filter((c) => c !== '\n');
  const own = BUILT_IN.includes(t.font) ? game(t.font) : null, out = new Map(), missing = [];
  const key = own ? null : rasterise(t.font, t.size, chars);
  for (const c of chars) {
    let g = c === ' ' ? { ...base.get(' '), adv: Math.round(t.size / 2) } : own ? own.get(c) : made.get(key(c));
    if (!g) { missing.push(c); g = base.get(c) || base.get('?'); }
    out.set(c, vary(g, t));
  }
  if (missing.length) {
    const m = `the font ${path.basename(t.font)} has no: ${missing.join(' ')}`;
    if (t.size !== 8) throw new Error(m + ' (choose another font, or change the text)');
    warn(m + ' (drawn with the Minecraft font)');
  }
  const all = [...out.values()], H = out.get('H');
  out.cap = own || !H.h ? 7 : H.h; // height of a capital: texts of all fonts are scaled to look the same size
  const k = out.cap / 7;
  out.base = Math.max(Math.round(10 * k), ...all.map((g) => (g.h ? g.asc : 0)));
  out.pitch = out.base + Math.max(Math.round(2 * k), ...all.map((g) => g.h - g.asc));
  return out;
}

function selftest() {
  assert.deepEqual(rgba('#ff000080'), [255, 0, 0, 128]);
  assert.throws(() => rgba('red'), /bad color/);
  assert.equal(typeOf().font, 'minecraft');
  const t = typeOf({ bold: true, accent: '#112233', title: { bold: false, font: 'illager' } }, 'title');
  assert.deepEqual([t.bold, t.font, t.accent, t.size], [false, 'illager', '#112233', 8]);
  assert.equal(typeOf({ bold: true, title: { bold: false } }, 'lower').bold, true);
  assert.throws(() => typeOf({ colour: '#ffffff' }), /unknown key "colour"/);
  assert.throws(() => typeOf({ title: { title: {} } }), /unknown key "title"/);
  assert.throws(() => typeOf({ font: 'Arial' }), /unknown font/);
  assert.throws(() => typeOf({ font: 'no.ttf' }), /not found/);
  assert.throws(() => typeOf({ size: 80 }), /5 to 32/);
  assert.throws(() => typeOf({ accent: false }), /bad color/);
  assert.deepEqual(paint(typeOf(), { outline: true }), { outline: true, shadow: true, fill: undefined, acc: undefined, outlineCol: undefined });
  assert.equal(paint(typeOf({ outline: false }), { outline: true }).outline, false);
  const I = { a: Uint8Array.from([1, 1, 1, 1, 1, 1, 1]), w: 1, h: 7, asc: 7, adv: 2 };
  assert.deepEqual([vary(I, { bold: true }).w, vary(I, { bold: true }).adv], [2, 3]);
  const it = vary(I, { italic: true });
  assert.deepEqual([it.w, it.a[0], it.a[1], it.a[12], it.adv], [2, 0, 1, 1, 2]); // the top leans right, the foot stays
  const game = new Map([[' ', { a: new Uint8Array(0), w: 0, h: 0, asc: 7, adv: 4 }], ['?', I], ['I', I]]);
  const f = fontFor(typeOf(), 'I I', () => game);
  assert.deepEqual([f.pitch, f.base, f.get(' ').adv, f.get('I')], [12, 10, 4, { ...I }]);
  console.log('selftest ok');
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv.includes('--selftest')) selftest();
