#!/usr/bin/env node
// Film post-production: takes (mp4 + sounds.json) + edit.json -> trailer mp4 per language.
// Only node stdlib + ffmpeg. --project is the mod repo (default: the current directory); takes are read from
// <work>/run/film (workDir in lib.mjs), the cut from Modreel/film/edit.json, results go to Modreel/output,
// and what is only to look at or listen to (--preview, --score, --specimen) to Modreel/output/preview.
// "format": "vertical" in the edit renders 1080x1920 and reads takes from <work>/run/film-vertical
// (for --gif, pass --vertical to get that takes dir).
// Music: "music": [{ "score": name | "file": audio, from, to, gain, fadeIn, fadeOut, loop, start (file only) }].
// Scores live in "scores" (object, or path of a JSON file; format in music.mjs). Without music the normalised
// game sounds are also saved as <name>-audio.wav. Paths of the user's files are relative to
// <project>/Modreel/input, or to the edit file.
// Voices: a caption may have "voice": audio file, or { "en": file, "es": file } (missing language: en, else none),
// plus "voiceGain" (1) and "voicePan" (0). It starts with the caption; without "d" the caption lasts the voice
// + 0.3 s; without text nothing is drawn. Music and game sounds duck under it. Per-language voices give one mix
// per language (and <name>-<lang>-audio.wav).
// "look" (edit, or clip, which wins; "none" = off): epic, sad, horror, warm. "bars": true = 2.39:1 black bars
// (horizontal only).
//   node post.mjs [--project dir] [--takes dir] [--out dir] [--edit file] [--lang en] [--preview]
//        [--audio-only] [--nvenc] [--assets dir] [--jar file]
//   node post.mjs --score <name> [--project dir] [--edit file] [--out dir]   (listen to one score, no takes needed)
// "type": the typography of the captions, always pixel text (keys in type.mjs).
//   node post.mjs --specimen <options.json> --shot <name> --t <sec> [--project dir] [--edit file] [--out file.png]
//        (options.json: { "name": <type>, ... }; draws a title, a lower and a stamp of each option on a frame to compare)
//   node post.mjs --gif <shot> <in> <out> [name]
//   node post.mjs --selftest
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { INST, score, noteName } from './music.mjs';
import { HOME, readProps, userFile, workDir } from './lib.mjs';
import { fontFor, paint, rgba, typeOf } from './type.mjs';

let ROOT = process.cwd(); // the mod repo; main() sets it from --project
export const setProject = (p) => { ROOT = path.resolve(p); };
let W = 1920, H = 1080; // main() sets both from edit.format
const FPS = 60, MIN_FPS = 30, SR = 48000;
const ACCENT = [255, 215, 94], WHITE = [255, 255, 255];

// ---------- pure logic (covered by --selftest) ----------
export const clampPitch = (p) => Math.min(2, Math.max(0.5, p));
export const panGains = (pan) => {
  const a = (Math.max(-1, Math.min(1, pan || 0)) + 1) * Math.PI / 4;
  return [Math.min(1.15, Math.SQRT2 * Math.cos(a)), Math.min(1.15, Math.SQRT2 * Math.sin(a))];
};

export function frameSize(format) {
  if (format === undefined || format === 'horizontal') return { W: 1920, H: 1080 };
  if (format === 'vertical') return { W: 1080, H: 1920 };
  throw new Error(`bad format "${format}", use "horizontal" or "vertical"`);
}

const LOOKS = {
  epic: 'eq=contrast=1.07:saturation=1.06,colorbalance=rs=-.03:bs=.04:rh=.05:bh=-.04',
  sad: 'eq=saturation=.72:contrast=.97,colorbalance=rm=-.03:bm=.04',
  horror: 'eq=saturation=.65:contrast=1.05:brightness=-.04,colorbalance=rs=-.02:bs=.03,vignette=PI/7',
  warm: 'eq=saturation=1.04,colorbalance=rm=.05:bm=-.05',
};
// colour filter of a clip, '' = untouched
export function lookFilter(clip, edit) {
  const name = clip.look ?? edit.look;
  if (name === undefined || name === 'none') return '';
  if (!Object.hasOwn(LOOKS, name)) throw new Error(`unknown look "${name}", valid: ${Object.keys(LOOKS).join(', ')}, none`);
  return LOOKS[name];
}
// height of each black bar that leaves a 2.39:1 picture, 0 = no bars
export function barHeight(edit) {
  if (!edit.bars) return 0;
  const f = frameSize(edit.format);
  if (f.H > f.W) throw new Error('"bars" cannot be used with "format": "vertical"');
  return Math.round((f.H - f.W / 2.39) / 4) * 2;
}

// voice file of a caption in one language, undefined = none
export function voiceFile(voice, lang) {
  if (voice === undefined || typeof voice === 'string') return voice;
  if (!voice || typeof voice !== 'object' || Array.isArray(voice)) throw new Error('"voice" must be a file path or { "lang": path }: ' + JSON.stringify(voice));
  return voice[lang] ?? voice.en;
}
export const capDur = (cap, voiceLen) => cap.d ?? (voiceLen ? voiceLen + .3 : 3);
// gain that brings the RMS of the non-silent 10 ms blocks to -18 dBFS, peak capped at .9
export function voiceLevel(pcm, name = 'voice') {
  let sum = 0, n = 0, peak = 0;
  for (let i = 0; i < pcm.length; i += 960) {
    const end = Math.min(i + 960, pcm.length);
    let e = 0;
    for (let j = i; j < end; j++) { e += pcm[j] ** 2; peak = Math.max(peak, Math.abs(pcm[j])); }
    if (e / (end - i) > 10 ** (-45 / 10)) { sum += e; n += end - i; }
  }
  if (!n) throw new Error('no audio (empty or silent): ' + name);
  return Math.min(10 ** (-18 / 20) / Math.sqrt(sum / n), .9 / peak);
}
// [{ name, S, len }] -> warnings: voices that overlap or run past the film
export function voiceWarnings(list, total) {
  const out = [];
  let prev;
  for (const v of [...list].sort((a, b) => a.S - b.S)) {
    const end = v.S + v.len;
    if (prev && v.S < prev.end) out.push(`voices overlap: ${prev.name} and ${v.name}, ${(Math.min(end, prev.end) - v.S).toFixed(2)}s`);
    if (end > total) out.push(`voice of ${v.name} runs ${(end - total).toFixed(2)}s past the end of the film`);
    if (!prev || end > prev.end) prev = { name: v.name, end };
  }
  return out;
}

// clips -> frame-exact timeline. transition on clip i = how it enters from clip i-1 (overlap)
export function timeline(edit, fps = FPS) {
  let start = 0;
  const clips = edit.clips.map((c, i) => {
    if (c.speed && c.speed * FPS < MIN_FPS) throw new Error(`clip ${c.shot}: speed ${c.speed} shows fewer than ${MIN_FPS} pictures per second, use ${MIN_FPS / FPS} or more`);
    const speed = c.speed || 1, frames = Math.max(1, Math.round((c.out - c.in) / speed * fps));
    let tr = c.transition || (c.fade > 0 ? { type: 'fade', d: c.fade } : null);
    if (i === 0 || !tr || !(tr.d > 0)) tr = null;
    else tr = { type: tr.type || 'fade', d: Math.round(tr.d * fps) / fps };
    if (tr) start -= tr.d;
    const o = { ...c, speed, frames, dur: frames / fps, start: Math.max(0, start), tr };
    start = o.start + o.dur;
    return o;
  });
  return { clips, total: start };
}
// take time -> film time for a clip (undefined when outside its range)
export const mapTime = (c, t) => (t >= c.in && t < c.out ? c.start + (t - c.in) / c.speed : undefined);

// "farm", "nurse", "nurse+1.5", 12 -> seconds. `to` of a shot name = end of its last clip.
export function resolveTime(v, tl, isEnd) {
  if (typeof v === 'number') return v;
  if (v === 'start') return 0;
  if (v === 'end') return tl.total;
  const m = /^(.+?)([+-]\d+(?:\.\d+)?)?$/.exec(v);
  const cs = tl.clips.filter((c) => c.shot === m[1]);
  if (!cs.length) throw new Error('unknown shot in time: ' + v);
  const c = isEnd ? cs[cs.length - 1] : cs[0];
  return (isEnd ? c.start + c.dur : c.start) + (m[2] ? +m[2] : 0);
}
// The gain in the log is already volume x distance. Without it: a volume over 1 (thunder is 10000) only carries further.
// `levels` ({ event or file prefix: factor }) corrects single sounds, the longest prefix wins
export const sfxLevel = (e, levels = {}) => {
  const strip = (s) => (s || '').replace(/^minecraft:/, '');
  const k = Object.keys(levels).filter((p) => strip(e.event).startsWith(strip(p)) || strip(e.file).startsWith(strip(p))).sort((a, b) => b.length - a.length)[0];
  return (e.gain ?? Math.min(1, e.volume ?? 1)) * (k === undefined ? 1 : levels[k]);
};
const clipIndex = (tl, ref) => (typeof ref === 'number' ? ref : tl.clips.findIndex((c) => c.shot === ref));

// "Hola *mundo*" -> [{ch, acc}]
export function parseMarkup(s) {
  const out = [];
  let acc = false;
  for (const ch of s) ch === '*' ? (acc = !acc) : out.push({ ch, acc });
  return out;
}
// greedy word wrap; adv(ch) = advance in px; honours \n
export function wrap(chars, maxW, adv) {
  const lines = [[]];
  let w = 0, word = [], ww = 0;
  const flush = () => {
    const cur = lines[lines.length - 1];
    if (cur.length && w + ww > maxW) { lines.push([]); w = 0; }
    const l = lines[lines.length - 1];
    if (l.length === 0) while (word.length && word[0].ch === ' ') word.shift();
    l.push(...word); w += word.reduce((a, c) => a + adv(c.ch), 0);
    word = []; ww = 0;
  };
  for (const c of chars) {
    if (c.ch === '\n') { flush(); lines.push([]); w = 0; continue; }
    word.push(c); ww += adv(c.ch);
    if (c.ch === ' ') flush();
  }
  flush();
  for (const l of lines) while (l.length && l[l.length - 1].ch === ' ') l.pop();
  return lines;
}

// largest scale <= `scale` (floor 2) whose wrapped lines fit maxW screen px: wrap() cannot break a long word
export function fitScale(chars, maxW, scale, adv) {
  const width = (l) => l.reduce((a, c) => a + adv(c.ch), 0);
  while (scale > 2 && wrap(chars, Math.floor(maxW / scale), adv).some((l) => width(l) > Math.floor(maxW / scale))) scale--;
  return scale;
}

// ---------- small utils ----------
const log = (...a) => console.error('[film]', ...a);
function run(cmd, args, o = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: 1 << 30, stdio: o.inherit ? ['ignore', 'inherit', 'inherit'] : 'pipe' });
  if (r.status !== 0) throw new Error(`${cmd} failed (${r.status}): ${r.stderr ? r.stderr.toString().slice(-1500) : args.join(' ')}`);
  return r;
}
const ff = (args, o) => run('ffmpeg', ['-hide_banner', '-y', '-v', 'error', ...args], o);
export const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const mkdir = (d) => fs.mkdirSync(d, { recursive: true });

// ---------- PNG + zip (zlib only) ----------
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

export function pngWrite(file, w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const chunk = (t, d) => {
    const b = Buffer.alloc(12 + d.length);
    b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}

export function pngRead(buf) {
  let p = 8, w, h, bd, ct, pal, trns;
  const idat = [];
  while (p < buf.length) {
    const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n);
    p += 12 + n;
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; if (d[12]) throw new Error('interlaced png'); }
    else if (t === 'PLTE') pal = d; else if (t === 'tRNS') trns = d; else if (t === 'IDAT') idat.push(d);
  }
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct], bpp = Math.max(1, (ch * bd) >> 3), stride = Math.ceil(w * ch * bd / 8);
  const raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, o = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? px[o + i - bpp] : 0, b = y ? px[o - stride + i] : 0, c = y && i >= bpp ? px[o - stride + i - bpp] : 0;
      let v = raw[src + i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[o + i] = v & 255;
    }
  }
  const out = new Uint8Array(w * h * 4), max = (1 << Math.min(bd, 8)) - 1;
  const sample = (y, i) => { // i-th sample in row y, raw value
    if (bd === 8) return px[y * stride + i];
    if (bd === 16) return px[y * stride + i * 2];
    const bit = i * bd, v = px[y * stride + (bit >> 3)];
    return (v >> (8 - bd - (bit & 7))) & max;
  };
  const sc = (v) => (bd < 8 ? Math.round(v * 255 / max) : v);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    let r, g, b, a = 255;
    if (ct === 0) { const v = sample(y, x); r = g = b = sc(v); if (trns && bd <= 8 && trns.readUInt16BE(0) === v) a = 0; }
    else if (ct === 2) { r = sample(y, x * 3); g = sample(y, x * 3 + 1); b = sample(y, x * 3 + 2); }
    else if (ct === 3) { const i = sample(y, x); r = pal[i * 3]; g = pal[i * 3 + 1]; b = pal[i * 3 + 2]; if (trns && i < trns.length) a = trns[i]; }
    else if (ct === 4) { r = g = b = sample(y, x * 2); a = sample(y, x * 2 + 1); }
    else { r = sample(y, x * 4); g = sample(y, x * 4 + 1); b = sample(y, x * 4 + 2); a = sample(y, x * 4 + 3); }
    out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a;
  }
  return { w, h, data: out };
}

function zipRead(file, names) {
  const b = fs.readFileSync(file);
  let e = b.length - 22;
  while (b.readUInt32LE(e) !== 0x06054b50) e--;
  const n = b.readUInt16LE(e + 10);
  let p = b.readUInt32LE(e + 16);
  const out = {};
  for (let i = 0; i < n; i++) {
    const nl = b.readUInt16LE(p + 28), el = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32);
    const name = b.toString('utf8', p + 46, p + 46 + nl);
    if (names.includes(name)) {
      const m = b.readUInt16LE(p + 10), cs = b.readUInt32LE(p + 20), lo = b.readUInt32LE(p + 42);
      const ds = lo + 30 + b.readUInt16LE(lo + 26) + b.readUInt16LE(lo + 28), d = b.subarray(ds, ds + cs);
      out[name] = m === 0 ? d : zlib.inflateRawSync(d);
    }
    p += 46 + nl + el + cl;
  }
  return out;
}

// ---------- Minecraft font (extracted from the local client jar into <work>/run/font) ----------
const mcVersion = () => readProps(path.join(ROOT, 'gradle.properties')).minecraft_version || '1.20.1';
function findJar(arg) {
  const home = os.homedir(), app = process.env.APPDATA || '', v = mcVersion();
  const c = [arg, process.env.MC_JAR,
    path.join(home, `.gradle/caches/forge_gradle/minecraft_repo/versions/${v}/client.jar`),
    path.join(home, `.gradle/caches/fabric-loom/${v}/minecraft-client.jar`),
    ...['minecraft-merged-project-root', 'minecraft-clientOnly-project-root'].map((n) => path.join(home, `.gradle/caches/fabric-loom/minecraftMaven/net/minecraft/${n}/${v}/${n}-${v}.jar`)),
    path.join(app, `.minecraft/versions/${v}/${v}.jar`)].filter(Boolean);
  const j = c.find((f) => fs.existsSync(f));
  if (!j) throw new Error('client jar not found, pass --jar or set MC_JAR');
  return j;
}
const FONTS = {}, JSONS = { minecraft: 'include/default', illager: 'illageralt' };
export function loadFont(jarArg, name = 'minecraft') {
  if (FONTS[name]) return FONTS[name];
  const FONT_DIR = path.join(workDir(ROOT), 'run/font');
  const pre = 'assets/minecraft/', jf = pre + `font/${JSONS[name]}.json`, cf = path.join(FONT_DIR, jf);
  if (!fs.existsSync(cf)) {
    const jar = findJar(jarArg), got = zipRead(jar, [jf]);
    const prov = JSON.parse(got[jf].toString()).providers.filter((p) => p.type === 'bitmap');
    const need = prov.map((p) => pre + 'textures/' + p.file.replace('minecraft:', ''));
    Object.assign(got, zipRead(jar, need));
    for (const [k, v] of Object.entries(got)) { mkdir(path.dirname(path.join(FONT_DIR, k))); fs.writeFileSync(path.join(FONT_DIR, k), v); }
  }
  const glyphs = new Map();
  for (const p of readJson(cf).providers.filter((p) => p.type === 'bitmap')) {
    const img = pngRead(fs.readFileSync(path.join(FONT_DIR, pre + 'textures/' + p.file.replace('minecraft:', ''))));
    const rows = p.chars.length, cols = [...p.chars[0]].length, cw = img.w / cols, chh = img.h / rows;
    const lum = !img.data.some((_, i) => i % 4 === 3 && img.data[i] !== 255);
    p.chars.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '\0' || glyphs.has(ch)) return;
      const a = new Uint8Array(cw * chh);
      let right = -1;
      for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) {
        const o = ((r * chh + y) * img.w + c * cw + x) * 4;
        if ((lum ? img.data[o] : img.data[o + 3]) > 127) { a[y * cw + x] = 1; right = Math.max(right, x); }
      }
      glyphs.set(ch, { a, w: cw, h: chh, asc: p.ascent, adv: right + 2 });
    }));
  }
  glyphs.set(' ', { a: new Uint8Array(0), w: 0, h: 0, asc: 7, adv: 4 });
  return (FONTS[name] = glyphs);
}
// font and textCv options for `text` in one caption style; `base` is what the style paints on its own
export function dress(type, style, text, dir, jar, base) {
  const t = typeOf(type, style, dir), s = t.caps ? text.toUpperCase() : text;
  return { t, text: s, font: fontFor(t, s.replaceAll('*', ''), (n) => loadFont(jar, n), log), o: paint(t, base) };
}
export const advOf = (f) => (ch) => (f.get(ch) || f.get('?')).adv;

// ---------- caption sprites ----------
export const newCv = (w, h) => ({ w, h, d: new Uint8Array(w * h * 4) });
export function blit(dst, src, x0, y0) { // straight-alpha "over"
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const s = (y * src.w + x) * 4, a = src.d[s + 3];
    if (!a) continue;
    const dx = x + x0, dy = y + y0;
    if (dx < 0 || dy < 0 || dx >= dst.w || dy >= dst.h) continue;
    const d = (dy * dst.w + dx) * 4, da = dst.d[d + 3], oa = a + da * (255 - a) / 255;
    for (let k = 0; k < 3; k++) dst.d[d + k] = (src.d[s + k] * a + dst.d[d + k] * da * (255 - a) / 255) / oa;
    dst.d[d + 3] = oa;
  }
}
export const upscale = (cv, s) => {
  const o = newCv(cv.w * s, cv.h * s);
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++)
    o.d.set(cv.d.subarray(((y / s | 0) * cv.w + (x / s | 0)) * 4, ((y / s | 0) * cv.w + (x / s | 0)) * 4 + 4), (y * o.w + x) * 4);
  return o;
};
const dark = (c, k) => c.map((v) => v * k);
const OUTLINE = [22, 14, 8];

// text at font resolution (1 px = 1 font pixel): ink, 1px drop shadow, optional 1px outline
export function textCv(lines, font, o) {
  const adv = advOf(font), PITCH = font.pitch ?? 12, B = font.base ?? 10, p = o.outline ? 2 : 1;
  const lw = lines.map((l) => l.reduce((a, c) => a + adv(c.ch), 0) - (l.length ? 1 : 0));
  const cv = newCv(Math.max(...lw) + 2 * p, lines.length * PITCH + 2 * p);
  const ink = new Uint8Array(cv.w * cv.h * 4), mask = new Uint8Array(cv.w * cv.h);
  lines.forEach((l, i) => {
    let x = p + ((Math.max(...lw) - lw[i]) >> 1);
    for (const c of l) {
      const g = font.get(c.ch) || font.get('?'), col = c.acc ? (o.acc || ACCENT) : (o.fill || WHITE);
      for (let gy = 0; gy < g.h; gy++) for (let gx = 0; gx < g.w; gx++) if (g.a[gy * g.w + gx]) {
        const px = x + gx, py = p + i * PITCH + B - g.asc + gy, k = py * cv.w + px;
        mask[k] = 1; ink.set([...col, 255], k * 4);
      }
      x += g.adv;
    }
  });
  const at = (m, x, y) => (x >= 0 && y >= 0 && x < cv.w && y < cv.h ? m[y * cv.w + x] : 0);
  const put = (x, y, c) => { const k = (y * cv.w + x) * 4; cv.d.set([...c, 255], k); };
  const both = mask;
  if (o.outline) for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(both, x + dx, y + dy)) { put(x, y, o.outlineCol || OUTLINE); dy = dx = 2; }
  for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) {
    if (!o.outline && o.shadow !== false && at(mask, x - 1, y - 1)) put(x, y, dark(ink.subarray(((y - 1) * cv.w + x - 1) * 4, ((y - 1) * cv.w + x - 1) * 4 + 3), .25));
    if (mask[y * cv.w + x]) cv.d.set(ink.subarray((y * cv.w + x) * 4, (y * cv.w + x) * 4 + 4), (y * cv.w + x) * 4);
  }
  return cv;
}
function block(raw, scale, base, { type, style, dir, jar }) {
  const { text, font, o } = dress(type, style, raw, dir, jar, base), want = Math.max(1, Math.round(scale * 7 / font.cap));
  const chars = parseMarkup(text), maxW = Math.min(1600, W * .9), s = fitScale(chars, maxW, want, advOf(font));
  return upscale(textCv(wrap(chars, Math.floor(maxW / s), advOf(font)), font, o), s);
}
function stack(blocks, gap) {
  const w = Math.max(...blocks.map((b) => b.w)), cv = newCv(w, blocks.reduce((a, b) => a + b.h, 0) + gap * (blocks.length - 1));
  let y = 0;
  for (const b of blocks) { blit(cv, b, (w - b.w) >> 1, y); y += b.h + gap; }
  return cv;
}
// returns {cv} for a caption in one language
function captionSprite(cap, lang, ty) { // ty: { type, dir, jar }
  const text = cap[lang] ?? cap.en, subT = cap.sub && (cap.sub[lang] ?? cap.sub.en);
  if (!text) return null;
  const st = cap.style || 'lower', at = { ...ty, style: st };
  if (st === 'lower') {
    const box = typeOf(ty.type, st, ty.dir).box ?? '#08060eaa';
    const parts = [block(text, 6, {}, at)];
    if (subT) parts.push(block(subT, 5, { fill: [214, 214, 214] }, at));
    const inner = stack(parts, 12), px = 30, py = 18, cv = newCv(inner.w + 2 * px, inner.h + 2 * py);
    if (box) for (let i = 0, c = rgba(box); i < cv.d.length; i += 4) cv.d.set(c, i);
    for (const [row, cut] of [[0, 2], [1, 1]]) for (let r = 0; r < 6; r++) for (let c = 0; c < cut * 6; c++)
      for (const [x, y] of [[c, row * 6 + r], [cv.w - 1 - c, row * 6 + r], [c, cv.h - 1 - row * 6 - r], [cv.w - 1 - c, cv.h - 1 - row * 6 - r]]) cv.d[(y * cv.w + x) * 4 + 3] = 0;
    blit(cv, inner, px, py);
    return cv;
  }
  const big = st === 'stamp' ? 10 : st === 'end' ? 10 : 12;
  const parts = [block(text, big, { outline: true }, at)];
  if (subT) parts.push(block(subT, 5, { outline: true, fill: st === 'end' ? ACCENT : WHITE }, at));
  return stack(parts, 24);
}

// Options of typography side by side: each one draws a title, a lower and a stamp of the video on the same frame
function specimen(edit, options, o) {
  const names = Object.keys(options), src = path.join(o.takes, o.shot + '.mp4'), lang = (edit.langs || ['en'])[0];
  if (!names.length) throw new Error('no options to draw');
  if (!fs.existsSync(src)) throw new Error('--shot needs a take: ' + src);
  const said = (st, dflt) => (edit.captions || []).find((c) => (c.style || 'lower') === st && (c[lang] ?? c.en)) || { style: st, en: dflt };
  const caps = [['title', 'The *title*', .24], ['stamp', '*BOOM!*', .56], ['lower', '*Ana:* Who is there? 0123', .84]].map(([st, d, y]) => [said(st, d), y]);
  mkdir(path.dirname(o.out));
  const tmp = o.out + '.tmp.png';
  ff(['-ss', String(o.t), '-i', src, '-frames:v', '1', '-vf', `scale=${W}:${H}`, tmp]);
  const bg = pngRead(fs.readFileSync(tmp)), cols = Math.min(names.length, H > W ? 4 : 2), rows = Math.ceil(names.length / cols);
  const cv = newCv(cols * W, rows * H);
  names.forEach((n, i) => {
    const x0 = (i % cols) * W, y0 = Math.floor(i / cols) * H, mid = (s, y) => blit(cv, s, Math.round(x0 + (W - s.w) / 2), Math.round(y0 + H * y - s.h / 2));
    blit(cv, { w: bg.w, h: bg.h, d: bg.data }, x0, y0);
    for (const [c, y] of caps) mid(captionSprite(c, lang, { type: options[n], dir: o.dir, jar: o.jar }), y);
    blit(cv, block(n, 5, { outline: true }, { style: 'lower', jar: o.jar }), x0 + 24, y0 + 24);
  });
  pngWrite(tmp, cv.w, cv.h, cv.d);
  ff(['-i', tmp, '-vf', `scale=${cols * W / 2}:-2:flags=area`, o.out]);
  fs.rmSync(tmp);
  return o.out;
}

// ---------- audio ----------
function findAssets(arg) {
  const h = os.homedir(), c = [arg, process.env.MC_ASSETS, path.join(h, '.gradle/caches/forge_gradle/assets'),
    path.join(h, '.gradle/caches/fabric-loom/assets'), path.join(process.env.APPDATA || '', '.minecraft/assets')].filter(Boolean);
  const d = c.find((x) => fs.existsSync(path.join(x, 'indexes')));
  if (!d) throw new Error('assets dir not found, pass --assets');
  const idxs = fs.readdirSync(path.join(d, 'indexes')).filter((f) => f.endsWith('.json'));
  const f = idxs.includes('5.json') ? '5.json' : idxs.sort().pop();
  return { dir: d, index: readJson(path.join(d, 'indexes', f)).objects };
}
// any audio file -> f32 stereo interleaved @48k, skipping the first `start` seconds
function decode(p, start = 0) {
  const r = ff(['-ss', String(start), '-i', p, '-ac', '2', '-ar', String(SR), '-f', 'f32le', 'pipe:1']);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.length & ~7)));
}
const samples = new Map();
function sample(A, file) { // 'minecraft:mob/pig/say1' -> f32 stereo interleaved @48k, or null
  if (samples.has(file)) return samples.get(file);
  const [ns, rel] = file.includes(':') ? file.split(':') : ['minecraft', file];
  let p;
  const o = A.index[`${ns}/sounds/${rel}.ogg`];
  if (o) p = path.join(A.dir, 'objects', o.hash.slice(0, 2), o.hash);
  else p = ['common/src/main/resources', 'src/main/resources', 'fabric/src/main/resources']
    .map((r) => path.join(ROOT, r, 'assets', ns, 'sounds', rel + '.ogg')).find((f) => fs.existsSync(f)) || '';
  let s = null;
  if (fs.existsSync(p)) s = decode(p);
  else log('missing sound', file);
  samples.set(file, s);
  return s;
}
// mix one sample into stereo buffer; cut = seconds after which it is released
function mixIn(dst, src, t, gl, gr, pitch, cut) {
  const start = Math.round(t * SR), n = src.length / 2;
  let len = Math.floor((n - 1) / pitch);
  const cutN = cut ? Math.round(cut * SR) : Infinity, rel = Math.round(.02 * SR);
  len = Math.min(len, cutN + rel);
  for (let i = 0; i < len; i++) {
    const o = start + i;
    if (o < 0 || o * 2 + 1 >= dst.length) { if (o >= 0) break; continue; }
    const q = i * pitch, k = q | 0, f = q - k;
    const e = i > cutN ? 1 - (i - cutN) / rel : 1;
    dst[o * 2] += (src[k * 2] * (1 - f) + src[k * 2 + 2] * f) * gl * e;
    dst[o * 2 + 1] += (src[k * 2 + 1] * (1 - f) + src[k * 2 + 3] * f) * gr * e;
  }
}
const PAN = { banjo: -.2, flute: .25, guitar: -.35, harp: .15, hat: .3, snare: -.1, bell: .3, xylo: .25, iron: .1, pling: -.15 };

// one music entry of the edit -> what plays; throws when it cannot
export function musicEntry(m, scores) {
  if (m.tune !== undefined) throw new Error('built-in tunes are gone: replace "tune" with "score" (written in the edit\'s "scores") or "file" (your own audio)');
  if ((m.score === undefined) === (m.file === undefined)) throw new Error('music entry needs exactly one of "score" or "file": ' + JSON.stringify(m));
  const e = { ...m, gain: m.gain ?? .5 };
  if (m.file !== undefined) return { ...e, loop: m.loop ?? false };
  if (!Object.hasOwn(scores, m.score)) throw new Error(`unknown score "${m.score}", known: ${Object.keys(scores).join(', ') || '(none)'}`);
  const seq = score(scores[m.score], m.score);
  return { ...e, loop: m.loop ?? seq.loop, seq };
}
const readScores = (edit, dir) => (typeof edit.scores === 'string' ? readJson(path.resolve(dir, edit.scores)) : edit.scores || {});
// compiles scores and decodes files, so a bad entry fails before any mixing or rendering
function loadMusic(edit, dir) {
  const scores = readScores(edit, dir);
  return (edit.music || []).map((m) => {
    const e = musicEntry(m, scores);
    if (e.file === undefined) return e;
    const f = userFile(dir, e.file);
    if (!fs.existsSync(f)) throw new Error('music file not found: ' + f);
    const pcm = decode(f, e.start);
    if (!pcm.length) throw new Error(`no audio in ${f} after start ${e.start || 0}s`);
    return { ...e, pcm };
  });
}

function renderMusic(A, m, len) { // -> stereo buffer of `len` seconds
  const buf = new Float32Array(Math.round(len * SR) * 2), g = m.gain;
  const period = m.seq ? m.seq.length : m.pcm.length / 2 / SR;
  for (let off = 0; off < len; off += period) {
    if (!m.seq) mixIn(buf, m.pcm, off, g, g, 1, 0);
    else for (const e of m.seq.events) {
      const [file, base] = INST[e.inst], s = sample(A, file);
      if (!s || e.t + off >= len) continue;
      const pitch = base == null ? 1 : Math.min(4, Math.max(.25, 2 ** ((e.m - base) / 12)));
      const [gl, gr] = panGains(PAN[e.inst] || 0);
      mixIn(buf, s, e.t + off, gl * e.v * g, gr * e.v * g, pitch, e.cut);
    }
    if (!m.loop) break;
  }
  const fi = Math.round((m.fadeIn ?? .2) * SR), fo = Math.round((m.fadeOut ?? .6) * SR), n = buf.length / 2;
  for (let i = 0; i < n; i++) {
    const k = Math.min(1, i / (fi || 1), (n - i) / (fo || 1));
    buf[i * 2] *= k; buf[i * 2 + 1] *= k;
  }
  return buf;
}
function wind(len, gain) {
  const n = Math.round(len * SR), b = new Float32Array(n * 2);
  let a = 0, c = 0, s = 12345;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296) - .5;
  for (let i = 0; i < n; i++) {
    a += (r() - a) * .02; c += (r() - c) * .02;
    const m = .6 + .4 * Math.sin(i / SR * .19) * Math.sin(i / SR * .07 + 1);
    b[i * 2] = a * m * gain; b[i * 2 + 1] = c * m * gain;
  }
  return b;
}
// sidechain-ish duck: `music` drops `db` while `sfx` is louder than `floor` dBFS
export function duck(music, sfx, { db = -4, floor = -34, attack = .4, release = .05 } = {}) {
  const blk = 480, nb = Math.ceil(sfx.length / 2 / blk), g = new Float32Array(nb);
  let cur = 1;
  for (let b = 0; b < nb; b++) {
    let e = 0, n = 0;
    for (let i = b * blk; i < Math.min((b + 1) * blk, sfx.length / 2); i++, n++) e += sfx[i * 2] ** 2 + sfx[i * 2 + 1] ** 2;
    const target = 10 * Math.log10(e / (2 * n || 1) + 1e-12) > floor ? 10 ** (db / 20) : 1;
    cur += (target - cur) * (target < cur ? attack : release);
    g[b] = cur;
  }
  for (let i = 0; i < music.length / 2; i++) {
    const x = i / blk - .5, k = Math.max(0, Math.min(nb - 1, Math.floor(x))), f = x - k;
    const v = g[k] * (1 - f) + g[Math.min(nb - 1, k + 1)] * f;
    music[i * 2] *= v; music[i * 2 + 1] *= v;
  }
}
function writeWav(file, buf) {
  const h = Buffer.alloc(44), n = buf.length * 4;
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 8, 28);
  h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  fs.writeFileSync(file, Buffer.concat([h, Buffer.from(buf.buffer, buf.byteOffset, n)]));
}

// two-pass loudnorm of raw -> norm
function normalise(raw, norm) {
  const meas = run('ffmpeg', ['-hide_banner', '-nostats', '-i', raw, '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-']).stderr.toString();
  const j = JSON.parse(/\{[^{}]*"input_i"[^{}]*\}/.exec(meas)[0]);
  const ln = `loudnorm=I=-15:TP=-1.5:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
  ff(['-i', raw, '-af', ln + ',alimiter=limit=0.84:level=false', '-ar', String(SR), '-c:a', 'pcm_f32le', norm]);
  return norm;
}

// decodes and levels every voice -> { lang: [{ pcm, len, gain } | null, per caption] }
function loadVoices(caps, dir, langs) {
  const cache = new Map();
  const load = (rel) => {
    const f = userFile(dir, rel);
    if (!cache.has(f)) {
      if (!fs.existsSync(f)) throw new Error('voice file not found: ' + f);
      const pcm = decode(f);
      cache.set(f, { pcm, len: pcm.length / 2 / SR, gain: voiceLevel(pcm, f) });
    }
    return cache.get(f);
  };
  return Object.fromEntries(langs.map((L) => [L, caps.map((c) => {
    const rel = voiceFile(c.voice, L);
    if (rel !== undefined) return load(rel);
    if (c.voice !== undefined) log(`no "${L}" voice${L === 'en' ? '' : ' nor "en"'} for the caption at ${c.name} ${c.t}s`);
    return null;
  })]));
}

// -> { lang: normalised wav }, one mix shared by all languages unless `perLang`
function buildAudio(edit, tl, takes, work, A, music, { langs, perLang, caps, voices, dir }) {
  const len = tl.total, n = Math.round(len * SR), sfx = new Float32Array(n * 2), mute = edit.mute || [];
  const strip = (s) => (s || '').replace(/^minecraft:/, '');
  let count = 0;
  const place = (file, t, vol, pitch, pan) => {
    const s = sample(A, file);
    if (!s) return;
    const [gl, gr] = panGains(pan);
    mixIn(sfx, s, t, gl * vol, gr * vol, clampPitch(pitch), 0);
    count++;
  };
  const cache = {};
  for (const c of tl.clips) {
    const js = cache[c.shot] ??= readJson(path.join(takes, c.shot + '.sounds.json')).sounds || [];
    for (const e of js) {
      const t = mapTime(c, e.t);
      if (t === undefined || mute.some((m) => strip(e.event).startsWith(strip(m)) || strip(e.file).startsWith(strip(m)))) continue;
      place(e.file, t, sfxLevel(e, edit.levels) * (edit.sfxGain ?? 1), e.pitch ?? 1, e.pan);
    }
  }
  for (const x of edit.extraSounds || []) {
    const i = clipIndex(tl, x.clip);
    if (i < 0) throw new Error('extraSounds clip not found: ' + x.clip);
    if (/\.\w{2,4}$/.test(x.file) && !samples.has(x.file)) { // a file of the user, not one of the game's
      const f = userFile(dir, x.file);
      if (!fs.existsSync(f)) throw new Error('sound file not found: ' + f);
      samples.set(x.file, decode(f));
    }
    place(x.file, tl.clips[i].start + x.t, (x.volume ?? 1) * (edit.sfxGain ?? 1), x.pitch ?? 1, x.pan);
  }
  const mus = new Float32Array(n * 2);
  for (const m of music) {
    const from = resolveTime(m.from ?? 0, tl, false), to = Math.min(len, resolveTime(m.to ?? 'end', tl, true));
    const seg = renderMusic(A, m, to - from), o = Math.round(from * SR) * 2;
    for (let i = 0; i < seg.length && o + i < mus.length; i++) mus[o + i] += seg[i];
  }
  duck(mus, sfx);
  const amb = edit.ambience === false ? null : wind(len, .05 * (edit.ambienceGain ?? 1));
  const fi = Math.round((edit.fadeIn || 0) * SR), fo = Math.round((edit.fadeOut || 0) * SR);
  log(`audio: ${count} sfx, ${music.length} music, ${len.toFixed(1)}s`);
  const mix = (L, suffix) => {
    const said = caps.map((c, i) => ({ ...c, v: voices[L][i] })).filter((c) => c.v);
    let m = mus, fx = sfx, vox = null;
    if (said.length) {
      for (const w of voiceWarnings(said.map((c) => ({ name: c.name, S: c.S, len: c.v.len })), len)) log(perLang ? `[${L}] ${w}` : w);
      vox = new Float32Array(n * 2);
      for (const c of said) {
        const [gl, gr] = panGains(c.voicePan), g = c.v.gain * (c.voiceGain ?? 1);
        mixIn(vox, c.v.pcm, c.S, gl * g, gr * g, 1, 0);
      }
      m = mus.slice(); fx = sfx.slice();
      const under = { floor: -45, attack: .25, release: .02 };
      duck(m, vox, { ...under, db: -12 });
      duck(fx, vox, { ...under, db: -5 });
    }
    const out = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const k = Math.min(1, i / (fi || 1), (n - i) / (fo || 1));
      for (let c = 0; c < 2; c++) out[i * 2 + c] = (fx[i * 2 + c] + m[i * 2 + c] + (amb ? amb[i * 2 + c] : 0) + (vox ? vox[i * 2 + c] : 0)) * k;
    }
    const raw = path.join(work, `mix${suffix}.wav`), norm = path.join(work, `norm${suffix}.wav`);
    writeWav(raw, out);
    return normalise(raw, norm);
  };
  const shared = perLang ? null : mix(langs[0], '');
  return Object.fromEntries(langs.map((L) => [L, shared ?? mix(L, `-${L}`)]));
}

// ---------- video ----------
const sm = (p) => `(${p}*${p}*(3-2*${p}))`; // smoothstep of an expression (p already clamped)
function capFilter(cap, i, k, S, D, big) { // sprite input k -> overlay settings
  const fade = cap.style === 'lower' ? .25 : .3;
  let f = `[${k}:v]format=rgba`, ov;
  if (cap.style === 'stamp') {
    const u = `(t/0.32)`, e = `if(lt(t,0.32),1+2.70158*pow(${u}-1,3)+1.70158*pow(${u}-1,2),1)`;
    f += `,scale=w='max(2,trunc(iw*${e}/2)*2)':h='max(2,trunc(ih*${e}/2)*2)':eval=frame:flags=bicubic`;
    ov = `x='(W-w)/2':y='H*${cap.y ?? .4}-h/2'`;
  } else if (cap.style === 'lower') {
    const a = `clip((t-${S})/0.25,0,1)`, b = `clip((t-${S + D - .25})/0.25,0,1)`;
    ov = `x='(W-w)/2':y='round(H*${cap.y ?? (H > W ? .78 : .95)}-h+28*(1-${sm(a)})+14*${sm(b)})'`;
  } else ov = `x='(W-w)/2':y='H*${cap.y ?? .5}-h/2'`;
  f += `,fade=t=in:st=0:d=${fade}:alpha=1,fade=t=out:st=${D - fade}:d=${fade}:alpha=1,setpts=PTS+${S}/TB[s${i}]`;
  return { f, ov };
}

function renderVideo(edit, tl, audio, o) {
  const takes = o.takes, args = ['-hide_banner', '-y', '-v', 'error'];
  const sprites = [], langs = o.langs;
  const ty = { type: edit.type, dir: o.dir, jar: o.jar };
  tl.clips.forEach((c) => args.push('-ss', String(c.in), '-t', String(c.out - c.in + .1), '-i', path.join(takes, c.shot + '.mp4')));
  let nIn = tl.clips.length;
  const spr = {};
  const dur = (L, i) => capDur(o.caps[i], o.voices[L][i]?.len);
  for (const L of langs) o.caps.forEach((c, i) => {
    const cv = captionSprite(c, L, ty);
    if (!cv) return;
    const f = path.join(o.work, `cap-${L}-${i}.png`);
    pngWrite(f, cv.w, cv.h, cv.d);
    args.push('-loop', '1', '-framerate', String(FPS), '-t', String(dur(L, i)), '-i', f);
    spr[`${L}-${i}`] = nIn++;
  });
  const wavs = [...new Set(langs.map((L) => audio[L]))];
  wavs.forEach((w) => args.push('-i', w));
  const g = [];
  tl.clips.forEach((c, i) => {
    const look = lookFilter(c, edit);
    g.push(`[${i}:v]setpts=(PTS-STARTPTS)/${c.speed},fps=${FPS},trim=end_frame=${c.frames},setpts=PTS-STARTPTS,scale=${W}:${H}:flags=bicubic,setsar=1,${look && look + ','}format=yuv420p[v${i}]`);
  });
  let cur = 'v0';
  for (let i = 1; i < tl.clips.length; i++) {
    const c = tl.clips[i], nx = `x${i}`;
    if (c.tr) g.push(`[${cur}][v${i}]xfade=transition=${{ dip: 'fadeblack' }[c.tr.type] || c.tr.type}:duration=${c.tr.d}:offset=${c.start}[${nx}]`);
    else g.push(`[${cur}][v${i}]concat=n=2:v=1:a=0,fps=${FPS}[${nx}]`);
    cur = nx;
  }
  const fx = [], bar = barHeight(edit);
  if (bar) fx.push(`drawbox=x=0:y=0:w=iw:h=${bar}:color=black:t=fill`, `drawbox=x=0:y=ih-${bar}:w=iw:h=${bar}:color=black:t=fill`);
  if (edit.fadeIn) fx.push(`fade=t=in:st=0:d=${edit.fadeIn}`);
  if (edit.fadeOut) fx.push(`fade=t=out:st=${tl.total - edit.fadeOut}:d=${edit.fadeOut}`);
  g.push(`[${cur}]${fx.join(',') || 'null'},split=${langs.length}${langs.map((_, i) => `[b${i}]`).join('')}`);
  langs.forEach((L, li) => {
    let c = `b${li}`;
    o.caps.forEach((cap, i) => {
      if (!(`${L}-${i}` in spr)) return;
      const D = dur(L, i), { f, ov } = capFilter(cap, `${L}${i}`, spr[`${L}-${i}`], cap.S, D);
      g.push(f, `[${c}][s${L}${i}]overlay=${ov}:enable='between(t,${cap.S},${cap.S + D})':eof_action=pass[o${L}${i}]`);
      c = `o${L}${i}`;
    });
    g.push(`[${c}]${o.preview ? `scale=${H > W ? '720:1280' : '1280:720'}:flags=bilinear,` : ''}format=yuv420p[out${li}]`);
  });
  const gf = path.join(o.work, 'graph.txt');
  fs.writeFileSync(gf, g.join(';\n'));
  args.push('-/filter_complex', gf);
  const enc = o.preview ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30']
    : o.nvenc ? ['-c:v', 'h264_nvenc', '-preset', 'p7', '-tune', 'hq', '-rc', 'vbr', '-cq', '18', '-b:v', '0']
      : ['-c:v', 'libx264', '-preset', 'slow', '-crf', '17'];
  const outs = langs.map((L, li) => {
    const f = path.join(o.out, `${edit.name || 'trailer'}-${L}${o.preview ? '-preview' : ''}.part.mp4`); // renamed when done
    args.push('-map', `[out${li}]`, '-map', `${nIn + wavs.indexOf(audio[L])}:a`, ...enc, '-r', String(FPS), '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-c:a', 'aac', '-b:a', o.preview ? '128k' : '256k', '-ar', String(SR), '-t', String(tl.total), '-movflags', '+faststart', f);
    return f;
  });
  try { run('ffmpeg', args, { inherit: true }); } catch (e) { outs.forEach((f) => fs.rmSync(f, { force: true })); throw e; }
  return outs.map((f) => { const done = f.replace('.part.mp4', '.mp4'); fs.renameSync(f, done); return done; });
}

// ---------- gif (CurseForge: < 2 MB) ----------
function makeGif(takes, out, shot, a, b, name) {
  const src = path.join(takes, shot + '.mp4');
  mkdir(out);
  const f = path.join(out, name || `${shot}.gif`), pal = path.join(out, '.pal.png');
  for (const w of [640, 560, 480, 400, 320, 240]) { // smaller, never choppier
    const v = `fps=100/3,scale=${w}:-1:flags=lanczos`;
    ff(['-ss', String(a), '-t', String(b - a), '-i', src, '-vf', `${v},palettegen=max_colors=128:stats_mode=diff`, pal]);
    ff(['-ss', String(a), '-t', String(b - a), '-i', src, '-i', pal, '-lavfi', `${v}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, '-loop', '0', f]);
    const sz = fs.statSync(f).size;
    log(`gif ${w}px 33fps ${(sz / 1048576).toFixed(2)} MB`);
    if (sz < 2 * 1048576 * .97) { fs.rmSync(pal); return f; }
  }
  throw new Error('gif still over 2 MB, shorten the range');
}

// ---------- selftest ----------
function selftest() {
  const tl = timeline({ clips: [
    { shot: 'a', in: 1, out: 3 }, { shot: 'b', in: 0, out: 4, speed: 2, transition: { type: 'fade', d: .5 } },
    { shot: 'c', in: 2, out: 3 }] });
  assert.equal(tl.clips[1].start, 1.5);
  assert.equal(tl.clips[1].dur, 2);
  assert.equal(tl.clips[2].start, 3.5);
  assert.equal(tl.total, 4.5);
  assert.equal(timeline({ clips: [{ shot: 'a', in: 0, out: 1, speed: .5 }] }).total, 2);
  assert.throws(() => timeline({ clips: [{ shot: 'a', in: 0, out: 1, speed: .4 }] }), /fewer than 30/);
  assert.equal(mapTime(tl.clips[1], 2), 2.5);
  assert.equal(mapTime(tl.clips[1], 4), undefined);
  assert.equal(resolveTime('b', tl, false), 1.5);
  assert.equal(resolveTime('b+1', tl, false), 2.5);
  assert.equal(resolveTime('b', tl, true), 3.5);
  assert.deepEqual([sfxLevel({ volume: 10000, gain: .5 }), sfxLevel({ volume: .5, gain: .2 }), sfxLevel({ volume: 10000 }), sfxLevel({})], [.5, .2, 1, 1]);
  assert.equal(sfxLevel({ event: 'minecraft:entity.pig.step', gain: 1 }, { 'entity.pig': .5, 'entity.pig.step': .1, block: 3 }), .1);
  assert.equal(clampPitch(0.1), .5); assert.equal(clampPitch(3), 2); assert.equal(clampPitch(1.2), 1.2);
  const adv = () => 6, lines = (t, w) => wrap(parseMarkup(t), w, adv).map((l) => l.map((c) => c.ch).join(''));
  assert.deepEqual(lines('uno dos tres cuatro', 24), ['uno', 'dos', 'tres', 'cuatro']);
  assert.deepEqual(lines('uno dos tres', 50), ['uno dos', 'tres']);
  assert.deepEqual(wrap(parseMarkup('a b\nc'), 100, adv).map((l) => l.length), [3, 1]);
  assert.equal(parseMarkup('x *yy* z').filter((c) => c.acc).map((c) => c.ch).join(''), 'yy');
  const [l, r] = panGains(-1); assert.ok(l > 1 && r < 1e-9);
  const one = (tracks, o) => score({ bpm: 60, tracks, ...o }, 't');
  const notes = (s, track = 0) => s.events.filter((e) => e.track === track).map((e) => noteName(e.m)).join(' ');
  const near = (a, b) => assert.ok(Math.abs(a - b) < .02, `${a} != ${b}`);
  const s1 = one([{ inst: 'harp', notes: 'B3:.5 r:.5 | C4+E4:1', repeat: 2 }, { inst: 'flute', notes: 'B4:1', from: 4, tr: 12 },
    { inst: 'bd', notes: 'x:1' }]);
  assert.equal(notes(s1), 'B3 C4 E4 B3 C4 E4');
  assert.equal(notes(s1, 1), 'B5');
  [0, 1, 1, 2, 3, 3].forEach((t, i) => near(s1.events.filter((e) => e.track === 0)[i].t, t));
  near(s1.events.find((e) => e.track === 1).t, 4);
  assert.equal(s1.length, 8); // 5 beats -> 2 bars
  assert.equal(s1.loop, true);
  assert.equal(one([{ inst: 'harp', notes: 'C4:4' }], { beats: 3 }).length, 6);
  const hits = [{ inst: 'bd', notes: 'x:1', repeat: 16 }], up = one(hits, { bpm: [60, 120] });
  const gaps = up.events.slice(1).map((e, i) => e.t - up.events[i].t);
  assert.ok(gaps.every((g) => g > 0) && gaps[0] > gaps.at(-1) + .3);
  assert.ok(up.length > 8 && up.length < 16);
  assert.equal(one(hits, { bpm: [90, 90] }).length, one(hits, { bpm: 90 }).length);
  const ev = one(hits, { volume: [.2, 1] }).events;
  assert.ok(ev.at(-4).v > ev[0].v * 3);
  for (const [tracks, re, o] of [
    [[{ inst: 'tuba', notes: 'C4:1' }], /"t": track 0: unknown inst "tuba", valid: harp/],
    [[{ inst: 'harp', notes: 'H4:1' }], /track 0: bad note H4/],
    [[{ inst: 'harp', notes: 'C4' }], /duration in "C4"/],
    [[{ inst: 'harp', notes: 'r:0' }], /duration in "r:0"/],
    [[{ inst: 'harp', notes: 'x:1' }], /"x:1": x is only/],
    [[{ inst: 'bd', notes: 'C4:1' }], /pitched note "C4:1"/],
    [[{ inst: 'harp', notes: 'C4:1', tr: 36 }], /"C4:1".*F#2\.\.F#6/],
    [[], /no tracks/],
    [hits, /bad bpm/, { bpm: 0 }],
    [[{ inst: 'bd', notes: 'x:1', repeat: 1.5 }], /positive integer/],
  ]) assert.throws(() => one(tracks, o), re);
  const sc = { a: { bpm: 60, loop: false, tracks: hits } };
  assert.equal(musicEntry({ score: 'a' }, sc).loop, false);
  assert.equal(musicEntry({ file: 'a.mp3' }, {}).gain, .5);
  assert.throws(() => musicEntry({ tune: 'farm' }, sc), /tunes are gone/);
  assert.throws(() => musicEntry({ score: 'a', file: 'a.mp3' }, sc), /exactly one/);
  assert.throws(() => musicEntry({}, sc), /exactly one/);
  assert.throws(() => musicEntry({ score: 'b' }, sc), /unknown score "b", known: a/);
  assert.deepEqual(frameSize(), { W: 1920, H: 1080 });
  assert.deepEqual(frameSize('vertical'), { W: 1080, H: 1920 });
  assert.throws(() => frameSize('square'), /square.*horizontal.*vertical/);
  assert.equal(lookFilter({}, {}), '');
  assert.equal(lookFilter({ look: 'none' }, { look: 'sad' }), '');
  assert.match(lookFilter({ look: 'warm' }, { look: 'sad' }), /rm=\.05/);
  assert.match(lookFilter({}, { look: 'horror' }), /vignette/);
  assert.throws(() => lookFilter({ look: 'noir' }, {}), /noir.*epic, sad, horror, warm/);
  assert.throws(() => lookFilter({}, { look: 'toString' }), /unknown look/);
  assert.equal(barHeight({}), 0);
  assert.equal(barHeight({ bars: true }), 138);
  assert.throws(() => barHeight({ bars: true, format: 'vertical' }), /vertical/);
  assert.equal(voiceFile('a.wav', 'es'), 'a.wav');
  assert.equal(voiceFile({ en: 'a', es: 'b' }, 'es'), 'b');
  assert.equal(voiceFile({ en: 'a' }, 'es'), 'a');
  assert.equal(voiceFile({ es: 'b' }, 'fr'), undefined);
  assert.throws(() => voiceFile(['a'], 'en'), /file path/);
  assert.equal(capDur({}), 3); assert.equal(capDur({}, 2), 2.3); assert.equal(capDur({ d: 1 }, 2), 1);
  const tone = (a) => Float32Array.from({ length: 9600 }, (_, i) => (i < 4800 ? a * (i & 2 ? 1 : -1) : 0));
  near(voiceLevel(tone(.02)) * .02, .1259);
  near(voiceLevel(tone(.5)) * .5, .1259);
  const spike = tone(.02); spike[0] = 1;
  assert.ok(voiceLevel(spike) <= .9);
  assert.throws(() => voiceLevel(tone(.001), 'x.wav'), /no audio.*x\.wav/);
  assert.throws(() => voiceLevel(new Float32Array(0)), /no audio/);
  assert.deepEqual(voiceWarnings([{ name: 'a', S: 0, len: 1 }, { name: 'b', S: 1, len: 1 }], 2), []);
  assert.deepEqual(voiceWarnings([{ name: 'b', S: 1, len: 2 }, { name: 'a', S: 0, len: 1.5 }], 2.5),
    ['voices overlap: a and b, 0.50s', 'voice of b runs 0.50s past the end of the film']);
  const bed = new Float32Array(96000).fill(.5), key = new Float32Array(96000).fill(.2, 0, 48000);
  duck(bed, key, { db: -12, floor: -45, attack: .25, release: .02 });
  near(bed[40000] / .5, 10 ** (-12 / 20));
  assert.ok(bed[95999] > bed[50000] && bed[50000] > bed[40000]);
  assert.equal(fitScale(parseMarkup('uno dos'), 600, 10, adv), 10);
  const s = fitScale(parseMarkup('abcdefghij'), 300, 10, adv);
  assert.ok(s < 10 && 60 * s <= 300);
  console.log('selftest ok');
}

// ---------- main ----------
function main() {
  const argv = process.argv.slice(2), opt = {}, rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      opt[k] = ['project', 'takes', 'out', 'edit', 'lang', 'assets', 'jar', 'score', 'specimen', 'shot', 't'].includes(k) ? argv[++i] : true;
      if (k === 'gif') { opt.gif = argv.slice(i + 1, i + 4); i += 3; if (argv[i + 1] && !argv[i + 1].startsWith('--')) opt.gifName = argv[++i]; }
    } else rest.push(argv[i]);
  }
  if (opt.selftest) return selftest();
  ROOT = path.resolve(opt.project || process.cwd());
  const editFile = path.resolve(opt.edit || path.join(ROOT, HOME, 'film/edit.json'));
  const edit = opt.gif ? null : readJson(editFile);
  if (edit) ({ W, H } = frameSize(edit.format));
  const vertical = edit ? edit.format === 'vertical' : opt.vertical;
  // before anything is written there: setup would not move the takes of an older layout into a folder in use
  if (!opt.takes && !fs.existsSync(path.join(workDir(ROOT), 'port.json'))) throw new Error('no film studio for this project on this computer: run setup.mjs');
  const takes = path.resolve(opt.takes || path.join(workDir(ROOT), 'run', vertical ? 'film-vertical' : 'film')), out = path.resolve(opt.out || path.join(ROOT, HOME, opt.preview || opt.score || opt.specimen ? 'output/preview' : 'output'));
  const work = path.join(takes, '.work'); // in between files stay with the takes: output holds only what is finished
  if (opt.gif) return log('wrote', makeGif(takes, out, opt.gif[0], +opt.gif[1], +opt.gif[2], opt.gifName));
  if (opt.specimen) return log('wrote', specimen(edit, readJson(path.resolve(opt.specimen)), { takes, dir: path.dirname(editFile), jar: opt.jar, shot: opt.shot, t: opt.t || 0, out: path.resolve(opt.out || path.join(out, 'type.png')) }));
  if (opt.score) { // one score alone, once through plus 1 s for the last notes to ring
    const m = musicEntry({ score: opt.score, loop: false, fadeIn: 0, fadeOut: 0 }, readScores(edit, path.dirname(editFile)));
    const raw = path.join(work, 'score.wav');
    mkdir(work); mkdir(out);
    writeWav(raw, renderMusic(findAssets(opt.assets), m, m.seq.length + 1));
    const f = normalise(raw, path.join(out, `${edit.name || 'trailer'}-${opt.score}.wav`));
    return log(`wrote ${f} | score ${m.seq.length.toFixed(2)}s + 1s ring`);
  }
  const langs = opt.lang ? [opt.lang] : edit.langs || ['en'];
  mkdir(work); mkdir(out);
  const tl = timeline(edit);
  for (const c of tl.clips) if (!fs.existsSync(path.join(takes, c.shot + '.mp4'))) throw new Error('missing take ' + c.shot + '.mp4');
  const barTop = barHeight(edit) / H;
  for (const c of [{}, ...tl.clips]) lookFilter(c, edit);
  for (const s of ['title', 'lower', 'stamp', 'end']) typeOf(edit.type, s, path.dirname(editFile));
  const caps = (edit.captions || []).map((c) => {
    const i = clipIndex(tl, c.clip);
    if (i < 0) throw new Error('caption clip not found: ' + c.clip);
    const y = c.y ?? (barTop && c.style === 'lower' ? .98 - barTop : undefined); // above the bar, not across its edge
    return { ...c, y, S: tl.clips[i].start + c.t, name: tl.clips[i].shot };
  });
  const perLang = caps.some((c) => c.voice && typeof c.voice === 'object');
  const t0 = Date.now();
  const voices = loadVoices(caps, path.dirname(editFile), langs);
  const music = loadMusic(edit, path.dirname(editFile));
  const audio = buildAudio(edit, tl, takes, work, findAssets(opt.assets), music, { langs, perLang, caps, voices, dir: path.dirname(editFile) });
  if (opt['audio-only']) return log('audio at', [...new Set(Object.values(audio))].join(', '));
  const files = renderVideo(edit, tl, audio, { takes, out, work, langs, caps, voices, dir: path.dirname(editFile), jar: opt.jar, preview: opt.preview, nvenc: opt.nvenc });
  const el = (Date.now() - t0) / 1000;
  if (!music.length) { // game sounds alone, to add music in postproduction
    for (const L of perLang ? langs : langs.slice(0, 1)) {
      const wav = path.join(out, `${edit.name || 'trailer'}${perLang ? `-${L}` : ''}-audio.wav`);
      fs.copyFileSync(audio[L], wav);
      log('wrote', wav);
    }
  }
  log(`done ${files.join(', ')} | film ${tl.total.toFixed(1)}s, render ${el.toFixed(0)}s (${(el / tl.total).toFixed(2)} s per film second)`);
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (e) { console.error('post:', e.message); process.exit(1); }
}
