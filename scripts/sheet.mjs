#!/usr/bin/env node
// Contact sheet of a video: one tile per 1/fps seconds, at most 24 tiles per image.
//   node sheet.mjs <video> [--from s] [--to s] [--fps n] [--cols n] [--out file.png]
// Prints the files it wrote (file.png, then file-2.png, ... for a long video).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib.mjs';

const PAGE = 24;

export function duration(video) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffprobe failed on ' + video);
  return parseFloat(r.stdout);
}

// number of images and tiles on each, for n tiles
export const pages = (n) => Array.from({ length: Math.ceil(n / PAGE) }, (_, i) => Math.min(PAGE, n - i * PAGE));

export function sheet(video, o = {}) {
  const from = +(o.from ?? 0), to = Math.min(+(o.to ?? Infinity), duration(video)), fps = +(o.fps ?? 2), cols = +(o.cols ?? 4);
  const out = o.out || video.replace(/\.[^.]+$/, '') + '.sheet.png';
  const files = [];
  pages(Math.max(1, Math.ceil((to - from) * fps - 1e-6))).forEach((n, i) => {
    const f = i ? out.replace(/(\.[^.]+)$/, `-${i + 1}$1`) : out, t0 = from + (i * PAGE) / fps;
    const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-ss', String(t0), '-t', String(n / fps), '-i', video,
      '-vf', `fps=${fps},scale=480:480:force_original_aspect_ratio=decrease:flags=lanczos,tile=${Math.min(cols, n)}x${Math.ceil(n / cols)}:padding=4:margin=4:color=black`,
      '-frames:v', '1', '-update', '1', f], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error('ffmpeg failed: ' + r.stderr.slice(-500));
    files.push(f);
  });
  return files;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { o, rest } = parseArgs(process.argv.slice(2), ['from', 'to', 'fps', 'cols', 'out']);
  if (!rest[0] || !fs.existsSync(rest[0])) { console.error('usage: node sheet.mjs <video> [--from s] [--to s] [--fps n] [--cols n] [--out file.png]'); process.exit(1); }
  try { sheet(rest[0], o).forEach((f) => console.log(f)); } catch (e) { console.error('sheet:', e.message); process.exit(1); }
}
