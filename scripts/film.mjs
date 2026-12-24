#!/usr/bin/env node
// Film shots in the game, then make a contact sheet of each.
//   node film.mjs --project <repo root> <shot,shot|all> [--draft] [--vertical] [--force] [--list] [--module fabric]
// `all` films only the shots that are missing, changed since their take or only filmed as a draft (see takes.mjs);
// --force films all of them, --list only prints what would be filmed. Shots named explicitly are always filmed.
// Takes land in <work>/run/film/<shot>.mp4 (the work folder is printed, see workDir in lib.mjs), sheets next to them
// (<shot>.sheet.png), the full log in <work>/run/film.log.
// With --vertical (1080x1920) they land in <work>/run/film-vertical instead, so they never overwrite the horizontal ones.
// --scan only looks for places to film (no shots needed): prints the SITE and FORESTY lines.
process.noDeprecation = true; // spawning gradlew.bat needs a shell on Windows
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { detect, findJdk, javaFor, parseArgs } from './lib.mjs';
import { duration, sheet } from './sheet.mjs';
import { decide, listShots, readRecords, recordFile, watch } from './takes.mjs';

// What is worth showing from gradle and the game; harmless shader noise is dropped
export const HARMLESS = /Unknown variable:|Realms/;
export const RELEVANT = /\bERROR\b|Exception|FAILED|What went wrong|film failed|lockstep timeout|error:|(?:[\])]|\]:) shot .*(setup|rolling|done|rehearsal|warning:|goes around|FAILED)|\.mp4 done/;
export const keep = (line) => RELEVANT.test(line) && !HARMLESS.test(line);
const say = (l) => console.log(l.replace(/^\[[^\]]*\]\s*/, '').slice(0, 600));

/** The port of the engine that is installed must be the one of the module that is going to run. */
export function installedPort(d) {
  const file = path.join(d.work, 'port.json');
  if (!fs.existsSync(file)) throw new Error(`no ${file}: run setup.mjs`);
  const port = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (port.loader !== d.loader || port.mc !== d.mc) {
    throw new Error(`the studio installed here is for ${port.loader}-${port.mc}, this module is ${d.loader}-${d.mc}: run setup.mjs again`);
  }
  return port;
}

/** detect(), but without --module a repo with several loaders means the module of the installed port. */
export function detectInstalled(project, module) {
  const d = detect(project, module);
  if (module !== undefined) return d;
  try {
    const { loader } = JSON.parse(fs.readFileSync(path.join(d.work, 'port.json'), 'utf8'));
    return loader === d.loader ? d : detect(project, loader);
  } catch { return d; }
}

/** The Java that gradle says a build plugin needs, or 0: a new Loom wants a newer one than the game it builds. */
export const needsJava = (line) => +(/requires at least JVM runtime version (\d+)/.exec(line)?.[1] || 0);

/** NeoForge's early loading window now and then fails to start, before the game or the mod run. */
export const earlyWindow = (line) => line.includes('Initialization of the loading screen failed');

/** The Java to run a failed gradle again with: the one it asks for, or the same one once after the early window; 0: do not. */
export const retryJava = (code, needs, major, race) => (!code ? 0 : needs > major ? needs : race ? major : 0);

/** The environment of the game. On a Windows laptop with two GPUs Java gets the slow integrated one by default; this
 *  switch of the NVIDIA driver picks the fast one, for this run only. A value the user has set wins. */
export const gameEnv = (jdk, env = process.env, platform = process.platform) =>
  ({ ...(platform === 'win32' && { SHIM_MCCOMPAT: '0x800000001' }), ...env, JAVA_HOME: jdk });

/** Runs gradle in the mod's repo with the right Java. Every line goes to <work>/run/<logName> and to onLine. */
export async function gradle(d, args, onLine, logName = 'film.log', major = javaFor(d.mc), retried = false) {
  const win = process.platform === 'win32', gw = path.join(d.root, win ? 'gradlew.bat' : 'gradlew');
  if (!fs.existsSync(gw)) throw new Error('no gradle wrapper at ' + gw);
  const jdk = findJdk(major);
  fs.mkdirSync(d.run, { recursive: true });
  const log = fs.createWriteStream(path.join(d.run, logName));
  console.log(`gradle ${args.join(' ')} (JDK ${jdk})`);
  const p = spawn(win ? `"${gw}"` : gw, args, { cwd: d.root, shell: win, env: { ...gameEnv(jdk), ORG_GRADLE_PROJECT_modreelWork: d.work } });
  const feed = () => { // each stream keeps its own half line
    let tail = '';
    return (b) => {
      log.write(b);
      const lines = (tail + b).split(/\r?\n/);
      tail = lines.pop();
      for (const l of lines) {
        needs = Math.max(needs, needsJava(l));
        race ||= earlyWindow(l);
        onLine(l);
      }
    };
  };
  let needs = 0, race = false;
  p.stdout.on('data', feed()); p.stderr.on('data', feed());
  const code = await new Promise((r) => p.on('close', r));
  log.end();
  console.log('exit code', code);
  const again = retryJava(code, needs, major, race && !retried);
  if (!again) return code;
  if (again === major) console.log("NeoForge's early loading window failed to start (before the game ran): trying once more");
  return gradle(d, args, onLine, logName, again, retried || again === major);
}

async function main() {
  const { o, rest } = parseArgs(process.argv.slice(2), ['project', 'module']);
  if (!o.project || !(rest[0] || o.list || o.scan)) throw new Error('usage: node film.mjs --project <repo root> <shot,shot|all> [--draft] [--vertical] [--force] [--list] [--module fabric] | --scan');
  const d = detectInstalled(o.project, o.module);
  console.log('work', d.work);
  installedPort(d);
  if (o.scan) process.exit(await gradle(d, [d.task, '--console=plain', '-Pscan'], (l) => { if (/SITE |FORESTY /.test(l) || keep(l)) say(l); }));
  const takes = path.join(d.run, o.vertical ? 'film-vertical' : 'film'), t0 = Date.now() - 1000;
  const src = listShots(d.story, path.join(d.home, 'input/skins'));
  const known = src.filter((s) => s.name !== null), unknown = !known.length || known.length < src.length;
  let names = rest[0]?.split(',');
  if (!names || rest[0] === 'all') {
    const why = new Map(decide(src, readRecords(takes, src), fs.existsSync(takes) ? fs.readdirSync(takes) : [], { draft: o.draft }).map((x) => [x.name, x.reason]));
    if (o.force) for (const s of src) why.set(s.name, 'forced');
    for (const { name } of src) console.log(why.has(name) ? 'film' : 'keep', ' ' + (name ?? '(name not a literal)'), why.has(name) ? ' ' + why.get(name) : '');
    if (unknown) console.log('film  every shot: not all shot names can be read from the sources');
    else if (!why.size) console.log('nothing to film');
    if (o.list || (!unknown && !why.size)) return;
    names = unknown ? undefined : [...why.keys()];
  } else {
    const bad = unknown ? [] : names.filter((n) => !known.some((s) => s.name === n));
    if (bad.length) throw new Error(`unknown shot ${bad.join(', ')}; valid: ${known.map((s) => s.name).join(', ')}`);
    if (o.list) return console.log('film', names.join(', '));
  }
  // the old record goes first: a run that dies halfway must not leave a half-written take marked as good
  for (const s of known) if (!names || names.includes(s.name)) fs.rmSync(recordFile(takes, s.name), { force: true });
  const record = watch((name) => {
    const hash = known.find((s) => s.name === name)?.hash, v = path.join(takes, name + '.mp4');
    if (hash && fs.existsSync(v) && fs.statSync(v).mtimeMs >= t0) fs.writeFileSync(recordFile(takes, name), JSON.stringify({ hash, draft: !!o.draft }));
  });
  const args = [d.task, '--console=plain', ...(names ? [`-Pshots=${names.join(',')}`] : []), ...(o.draft ? ['-Pdraft'] : []), ...(o.vertical ? ['-Pvertical'] : [])];
  const failed = new Set();
  const code = await gradle(d, args, (l) => {
    record(l);
    const bad = /(?:[\])]|\]:) shot (.+?): FAILED /.exec(l);
    if (bad) failed.add(bad[1]);
    if (keep(l)) say(l);
  });

  const shots = fs.existsSync(takes)
    ? fs.readdirSync(takes).filter((f) => f.endsWith('.mp4') && fs.statSync(path.join(takes, f)).mtimeMs >= t0).map((f) => f.slice(0, -4)) : [];
  for (const s of shots) {
    const v = path.join(takes, s + '.mp4');
    for (const f of sheet(v, { fps: Math.min(2, 24 / duration(v)) })) console.log('sheet', f);
  }
  const log = path.join(d.run, 'film.log');
  if (!shots.length) console.log('no take was written, see', log);
  if (failed.size) console.log('FAILED shots:', [...failed].join(', '), `(reasons above and in ${log})`);
  process.exit(code === 0 && shots.length && !failed.size ? 0 : 1);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error('film:', e.message); process.exit(1); });
}
