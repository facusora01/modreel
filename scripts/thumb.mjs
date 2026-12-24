#!/usr/bin/env node
// YouTube thumbnail from a frame of a take: 16:9 crop, a light contrast/saturation lift and big Minecraft-font
// text with outline, on one half of the frame. 1280x720 JPG under 2 MB.
//   node thumb.mjs --project <root> --shot <name> --t <sec> --text "*WHO LET*\nHIM IN?" [--sub "Mod - Minecraft mod"]
//        [--side right|left] [--crop x,y,w,h] [--scale n] [--edit file] --out file.jpg
//   node thumb.mjs --selftest
// The typography is the "title" one of the edit file (default Modreel/film/edit.json, if there is one).
// *...* is the accent color, \n a new line. --crop is x,y,w,h in pixels of the take (the height is set to 16:9);
// --scale forces the text scale (pixels per font pixel) instead of the largest that fits.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HOME, parseArgs } from './lib.mjs';
import { advOf, blit, dress, newCv, parseMarkup, pngRead, pngWrite, setProject, textCv, upscale, wrap } from './post.mjs';

const W = 1280, H = 720;
const MARGIN = 48;           // from the frame edge and from the middle line
const TOP = 40, BOTTOM = 610; // keeps clear of the duration badge in the bottom right corner
const PITCH = 12;            // font pixels per text line, as textCv lays them out

/**
 * The biggest scale at which `text` wraps into its half and, with `sub` under it, fits the height.
 * -> { s, lines, subS, subLines } or null when not even scale 2 fits.
 */
export function fit(text, sub, adv, maxScale = 12, pitch = PITCH) {
  const availW = W / 2 - 2 * MARGIN, availH = BOTTOM - TOP;
  const lay = (str, s) => {
    const lines = wrap(parseMarkup(str), Math.floor(availW / s), adv);
    const wide = lines.some((l) => l.reduce((a, c) => a + adv(c.ch), 0) > Math.floor(availW / s));
    return wide ? null : lines;
  };
  const height = (lines, s) => ((lines.length - 1) * pitch + pitch * 4 / 3) * s;
  for (let s = maxScale; s >= Math.min(2, maxScale); s--) {
    const lines = lay(text, s);
    if (!lines || lines.length > 5) continue;
    const subS = Math.max(Math.round(36 / pitch), Math.round(s / 3.5)), subLines = sub ? lay(sub, subS) : [];
    if (!subLines) continue;
    if (height(lines, s) + (sub ? 24 + height(subLines, subS) : 0) <= availH) return { s, lines, subS, subLines };
  }
  return null;
}

function make(o) {
  setProject(o.project);
  const src = path.join(path.resolve(o.project), HOME, 'run-film/film', o.shot + '.mp4');
  if (!fs.existsSync(src)) throw new Error('no take ' + src);
  const out = path.resolve(o.out), tmp = out + '.tmp.png';
  fs.mkdirSync(path.dirname(out), { recursive: true });
  let crop = "crop='min(iw,ih*16/9)':'min(ih,iw*9/16)'";
  if (o.crop) {
    const [x, y, w] = o.crop.split(',').map(Number);
    crop = `crop=${w}:${Math.round(w * 9 / 16)}:${x}:${y}`;
  }
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-ss', String(o.t), '-i', src, '-frames:v', '1',
    '-vf', `${crop},scale=${W}:${H}:flags=lanczos,eq=contrast=1.08:saturation=1.25`, tmp], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr.slice(-400));
  const img = pngRead(fs.readFileSync(tmp)), cv = { w: img.w, h: img.h, d: img.data };

  const editFile = path.resolve(o.edit || path.join(o.project, HOME, 'film/edit.json'));
  if (o.edit && !fs.existsSync(editFile)) throw new Error('no edit file ' + editFile);
  const type = fs.existsSync(editFile) ? JSON.parse(fs.readFileSync(editFile, 'utf8')).type : undefined;
  const nl = (s) => s.replace(/\\n/g, '\n'), all = nl(o.text) + nl(o.sub || ''); // one font for both texts
  const d = dress(type, 'title', all, path.dirname(editFile), o.jar, { outline: true }), font = d.font;
  const up = (s) => (d.t.caps ? s.toUpperCase() : s), text = up(nl(o.text)), sub = o.sub && up(nl(o.sub));
  const f = fit(text, sub, advOf(font), Math.round(84 / font.cap), font.pitch);
  if (!f) throw new Error('text does not fit even at scale 2: shorten it');
  const sprite = (lines, s) => upscale(textCv(lines, font, d.o), s);
  const parts = [sprite(f.lines, o.scale ? +o.scale : f.s)];
  if (sub) parts.push(sprite(f.subLines, f.subS));
  const total = parts.reduce((a, p) => a + p.h, 0) + (parts.length - 1) * 24;
  const half = o.side === 'left' ? 0 : W / 2;
  let y = Math.round(TOP + (BOTTOM - TOP - total) / 2);
  for (const p of parts) { blit(cv, p, Math.round(half + (W / 2 - p.w) / 2), y); y += p.h + 24; }
  pngWrite(tmp, cv.w, cv.h, Uint8Array.from(cv.d));
  for (const q of [2, 4, 6, 9, 13]) {
    const j = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-i', tmp, '-q:v', String(q), '-pix_fmt', 'yuvj420p', out], { encoding: 'utf8' });
    if (j.status !== 0) throw new Error('ffmpeg: ' + j.stderr.slice(-400));
    if (fs.statSync(out).size < 2 * 1048576 * 0.97) break;
  }
  fs.rmSync(tmp);
  return out;
}

function selftest() {
  const adv = () => 6; // every glyph 6 px wide
  const f1 = fit('AB', null, adv);
  assert.equal(f1.s, 12);                                // short text: the biggest scale
  const f2 = fit('A VERY LONG TITLE FOR ONE LINE ONLY', null, adv);
  assert.ok(f2.s < 12 && f2.lines.length > 1);           // smaller and wrapped
  const half = W / 2 - 2 * MARGIN;
  for (const t of ['AB', 'A VERY LONG TITLE FOR ONE LINE ONLY', 'WHO LET HIM IN?\nHE IS MUDDY']) {
    const r = fit(t, 'sub text here', adv);
    assert.ok(r.lines.every((l) => l.reduce((a, c) => a + adv(c.ch), 0) * r.s <= half), t);
    assert.ok(((r.lines.length - 1) * PITCH + 16) * r.s <= BOTTOM - TOP, t);
  }
  assert.equal(fit('WHO\nLET\nHIM\nIN\nNOW\nPLS', null, adv), null); // more than 5 lines is refused
  assert.equal(fit('A'.repeat(80), null, adv), null);              // a word wider than the half never fits
  console.log('selftest ok');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { o } = parseArgs(process.argv.slice(2), ['project', 'shot', 't', 'text', 'sub', 'side', 'crop', 'scale', 'out', 'jar', 'edit']);
  try {
    if (o.selftest) selftest();
    else {
      if (!(o.shot && o.t !== undefined && o.text && o.out)) throw new Error('usage: node thumb.mjs --project <root> --shot <name> --t <sec> --text "*WHO LET*\\nHIM IN?" [--sub s] [--side right|left] [--crop x,y,w,h] [--scale n] --out file.jpg');
      o.project = o.project || process.cwd();
      console.log('wrote', make(o));
    }
  } catch (e) { console.error('thumb:', e.message); process.exit(1); }
}
