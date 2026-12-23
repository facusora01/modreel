#!/usr/bin/env node
// Film shots in the game, then make a contact sheet of each.
//   node film.mjs --project <repo root> <shot,shot|all> [--draft] [--vertical] [--module fabric]
// Takes land in <root>/run-film/film/<shot>.mp4, sheets next to them (<shot>.sheet.png), the full log in run-film/film.log.
// With --vertical (1080x1920) they land in run-film/film-vertical instead, so they never overwrite the horizontal ones.
process.noDeprecation = true; // spawning gradlew.bat needs a shell on Windows
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { detect, findJdk17, parseArgs } from './lib.mjs';
import { duration, sheet } from './sheet.mjs';

// What is worth showing from gradle and the game; harmless shader noise is dropped
export const HARMLESS = /Unknown variable:|Realms/;
export const RELEVANT = /\bERROR\b|Exception|FAILED|What went wrong|film failed|lockstep timeout|error:|[\])] shot .*(setup|rolling|done|rehearsal|warning:|goes around|FAILED)|\.mp4 done/;
export const keep = (line) => RELEVANT.test(line) && !HARMLESS.test(line);

async function main() {
  const { o, rest } = parseArgs(process.argv.slice(2), ['project', 'module']);
  if (!o.project || !rest[0]) throw new Error('usage: node film.mjs --project <repo root> <shot,shot|all> [--draft] [--vertical] [--module fabric]');
  const d = detect(o.project, o.module), win = process.platform === 'win32';
  const gw = path.join(d.root, win ? 'gradlew.bat' : 'gradlew');
  if (!fs.existsSync(gw)) throw new Error('no gradle wrapper at ' + gw);
  const takes = path.join(d.root, o.vertical ? 'run-film/film-vertical' : 'run-film/film'), t0 = Date.now() - 1000;
  const args = [d.task, '--console=plain', ...(rest[0] === 'all' ? [] : [`-Pshots=${rest[0]}`]), ...(o.draft ? ['-Pdraft'] : []), ...(o.vertical ? ['-Pvertical'] : [])];
  fs.mkdirSync(path.join(d.root, 'run-film'), { recursive: true });
  const log = fs.createWriteStream(path.join(d.root, 'run-film/film.log'));
  console.log(`gradle ${args.join(' ')} (JDK ${findJdk17()})`);
  const p = spawn(win ? `"${gw}"` : gw, args, { cwd: d.root, shell: win, env: { ...process.env, JAVA_HOME: findJdk17() } });
  let tail = '';
  const failed = new Set();
  const feed = (b) => {
    log.write(b);
    const lines = (tail + b).split(/\r?\n/);
    tail = lines.pop();
    for (const l of lines) {
      const bad = /[\])] shot (.+?): FAILED /.exec(l);
      if (bad) failed.add(bad[1]);
      if (keep(l)) console.log(l.replace(/^\[[^\]]*\]\s*/, '').slice(0, 600));
    }
  };
  p.stdout.on('data', feed); p.stderr.on('data', feed);
  const code = await new Promise((r) => p.on('close', r));
  log.end();
  console.log('exit code', code);

  const shots = fs.existsSync(takes)
    ? fs.readdirSync(takes).filter((f) => f.endsWith('.mp4') && fs.statSync(path.join(takes, f)).mtimeMs >= t0).map((f) => f.slice(0, -4)) : [];
  for (const s of shots) {
    const v = path.join(takes, s + '.mp4');
    for (const f of sheet(v, { fps: Math.min(2, 24 / duration(v)) })) console.log('sheet', f);
  }
  if (!shots.length) console.log('no take was written, see run-film/film.log');
  if (failed.size) console.log('FAILED shots:', [...failed].join(', '), '(reasons above and in run-film/film.log)');
  process.exit(code === 0 && shots.length && !failed.size ? 0 : 1);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error('film:', e.message); process.exit(1); });
}
