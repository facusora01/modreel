#!/usr/bin/env node
// Wire the modreel film studio into a mod project (Fabric, NeoForge or Forge). Safe to run again: the engine is
// refreshed, your Storyboard and edit.json are never overwritten. Modreel/ in the project holds only your things;
// the engine, gradle file and run dir go to the work folder (workDir in lib.mjs).
//   node setup.mjs --project <repo root> [--module fabric] [--langs en,es]
//   node setup.mjs --selftest
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { detect, findJdk, HOME, javaFor, parseArgs, workDir } from './lib.mjs';

export const STUDIO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'studio');
export const PORTS = path.join(STUDIO, 'ports');
const OLD = 'tools/film/film.gradle';
// what modreel wrote into the resources of the film sources; anything else there is the user's
const ENGINE_RES = ['modreel.mixins.json', 'fabric.mod.json', 'META-INF/mods.toml', 'META-INF/neoforge.mods.toml', 'pack.mcmeta'];
const SUBFOLDERS = ['skins', 'voices', 'music', 'sounds', 'fonts'];

const fill = (text, vars) => text.replace(/__(\w+)__/g, (m, k) => vars[k] ?? m);
const keep = (to, make, say) => { // never overwrite what the user owns
  if (fs.existsSync(to)) return console.log('kept   ', say);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, make());
  console.log('created', say);
};

export const lf = (text) => text.replaceAll('\r\n', '\n');
export const filesUnder = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }) : [])
  .map((f) => String(f).replaceAll('\\', '/')).filter((f) => fs.statSync(path.join(dir, f)).isFile()).sort();

// The engine is what a port may change; `root` is studio/ or a module's film sources
export const engineFiles = (root) => [
  ...filesUnder(path.join(root, 'java/modreel')).map((f) => 'java/modreel/' + f),
  ...['resources/modreel.mixins.json'].filter((f) => fs.existsSync(path.join(root, f))),
];
/** Copies the engine with LF line endings, whatever git made of them. */
export function copyEngine(from, to) {
  for (const f of engineFiles(from)) {
    fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true });
    fs.writeFileSync(path.join(to, f), lf(fs.readFileSync(path.join(from, f), 'utf8')));
  }
}

export const tmpDir = () => fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'modreel-')));
// git must not see a repository around the temp folder: inside one it would skip the files of a patch
export const git = (cwd, args, env = {}) => spawnSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', ...args],
  { cwd, encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(cwd), ...env } });

/** The base engine with a port's patch, in a temp folder -> { dir, rejected: files with a .rej next to them } */
export function stageEngine(patch, base = STUDIO) {
  const dir = tmpDir();
  copyEngine(base, dir);
  if (!patch || !fs.existsSync(patch)) return { dir, rejected: [] };
  const file = dir + '.patch';
  fs.writeFileSync(file, lf(fs.readFileSync(patch, 'utf8')));
  const r = git(dir, ['apply', '--reject', '--whitespace=nowarn', file]);
  fs.rmSync(file);
  const rejected = filesUnder(dir).filter((f) => f.endsWith('.rej'));
  if (r.status !== 0 && !rejected.length) throw new Error(`cannot apply ${patch}: ${r.error?.message || r.stderr}`);
  return { dir, rejected };
}

/** Replaces the engine of a module's film sources with the staged one. */
export function putEngine(staged, film) {
  fs.rmSync(path.join(film, 'java/modreel'), { recursive: true, force: true });
  for (const f of filesUnder(staged)) {
    fs.mkdirSync(path.dirname(path.join(film, f)), { recursive: true });
    fs.copyFileSync(path.join(staged, f), path.join(film, f));
  }
  fs.rmSync(staged, { recursive: true, force: true });
}

// resource pack format of each version that changed it (version.json of the game's jar)
const FORMATS = [['1.17', 7], ['1.18', 8], ['1.19', 9], ['1.19.3', 12], ['1.19.4', 13], ['1.20', 15], ['1.20.2', 18], ['1.20.3', 22],
  ['1.20.5', 32], ['1.21', 34], ['1.21.2', 42], ['1.21.4', 46], ['1.21.5', 55], ['1.21.6', 63], ['1.21.7', 64], ['1.21.9', 69],
  ['1.21.11', 75], ['26.1', 84], ['26.2', 88], ['26.3', 97], ['26.4', 104]];
export const versionNumber = (mc) => String(mc).split('.').reduce((n, x, i) => n + (parseInt(x, 10) || 0) * 1000 ** (2 - i), 0);
export function packMeta(mc) {
  const at = versionNumber(mc), format = FORMATS.findLast(([v]) => versionNumber(v) <= at)?.[1] ?? FORMATS[0][1];
  // 1.21.9 (format 69) replaced pack_format with a range
  const range = format < 69 ? { pack_format: format } : { min_format: format, max_format: format };
  return JSON.stringify({ pack: { description: 'modreel studio', ...range } }, null, 2) + '\n';
}

/** The port of a loader and version: the folder of that name, or one that lists the version in "also". */
export function findPort(loader, mc, ports = PORTS) {
  for (const key of fs.existsSync(ports) ? fs.readdirSync(ports) : []) {
    const file = path.join(ports, key, 'port.json');
    if (!fs.existsSync(file)) continue;
    const port = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (port.loader === loader && (port.mc === mc || port.also?.includes(mc))) return { key, dir: path.join(ports, key), port };
  }
  return null;
}

/** The first Storyboard. Since 26.2 the constants of EntityType are in EntityTypes. */
export function storyboard(pkg, mc) {
  const text = fill(fs.readFileSync(path.join(STUDIO, 'Storyboard.java.template'), 'utf8'), { PKG: pkg });
  return versionNumber(mc) < versionNumber('26.2') ? text : text.replace(/\bEntityType\b/g, 'EntityTypes');
}

/** The lines in a module's build.gradle: nothing happens unless modreel's scripts run gradle (teammates, CI, IDEs). */
export const gradleBlock = (modId, reel, eol = '\n') => [
  "// modreel film studio (dev only, never in a jar): does nothing unless modreel's own scripts run gradle",
  "if (project.hasProperty('modreelWork')) {",
  `    ext.modreel = [modId: '${modId}', reel: '${reel}']`,
  "    apply from: new File(modreelWork, 'film.gradle')",
  '}',
].join(eol);

/** The wiring of before, in build.gradle -> gradleBlock. */
function rewire(t, pkg) {
  const ext = /^ext\.modreel = \[modId: '([^'\r\n]*)'(?:, reel: '([^'\r\n]*)')?\][ \t]*(?:\r?\n|$)/m.exec(t);
  const apply = /^apply from: rootProject\.file\('(?:tools|Modreel)\/film\/film\.gradle'\)/m;
  if (!ext || !apply.test(t)) return t;
  return t.replace(ext[0], '').replace(/^\/\/ modreel film studio \(dev only, never in a jar\)\r?\n/m, '')
    .replace(apply, () => gradleBlock(ext[1], ext[2] ?? `${pkg}.film.Storyboard`, t.includes('\r\n') ? '\r\n' : '\n'));
}

/** A rename; across drives a copy, which gets its name only once it is complete. */
function rename(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try { fs.renameSync(from, to); } catch (e) {
    if (e.code !== 'EXDEV') throw new Error(`cannot move ${from} (${e.code}): close the game or programs using it and run setup again`);
    fs.rmSync(to + '.part', { recursive: true, force: true });
    fs.cpSync(from, to + '.part', { recursive: true, preserveTimestamps: true, verbatimSymlinks: true });
    fs.renameSync(to + '.part', to);
    fs.rmSync(from, { recursive: true, force: true });
  }
}

/**
 * Moves a studio of before to today's layout: first tools/film, src/film, input, output and run-film at the root into
 * Modreel/, then what is machine-made out of Modreel/ into the work folder. Nothing of the user is overwritten or
 * deleted, and it goes by what is still there: a run that failed can be run again.
 */
export function migrate(d) {
  const at = (p) => path.resolve(d.root, p), has = (p) => fs.existsSync(at(p));
  const move = (from, to) => {
    if (!has(from)) return;
    if (has(to)) return console.log('left   ', from, `(${to} exists already)`);
    rename(at(from), at(to));
    console.log('moved  ', from, '->', to);
  };
  // latin1: every byte that is not replaced stays as it was
  const rewrite = (f, change) => {
    if (!has(f)) return;
    const t = fs.readFileSync(at(f), 'latin1'), now = change(t);
    if (now !== t) { fs.writeFileSync(at(f), now, 'latin1'); console.log('updated', f); }
  };
  const unignore = (f, gone) => rewrite(f, (t) => t.split(/(?<=\n)/).filter((l) => !gone.includes(l.replace(/\r?\n$/, ''))).join(''));
  const empty = (p) => has(p) && !fs.readdirSync(at(p)).length;
  const modules = [...new Set(['', 'fabric', 'neoforge', 'forge', d.module])]; // '' first: the others go inside it

  const builds = modules.map((m) => path.posix.join(m, 'build.gradle'));
  const rewired = (t, i) => {
    let pkg = d.pkg;
    try { pkg = detect(d.root, modules[i]).pkg; } catch { /* no mod there */ }
    return rewire(t, pkg);
  };
  // before anything moves: a block that was edited by hand would go on applying a file that is gone
  builds.forEach((f, i) => {
    if (has(f) && rewired(fs.readFileSync(at(f), 'latin1'), i).includes('film/film.gradle')) {
      throw new Error(`${f} has modreel lines that were edited by hand: delete them (ext.modreel and apply from: ...film/film.gradle) and run setup again`);
    }
  });

  if (has(OLD)) {
    // without its README, input/ and output/ may be the user's own; output goes first, while that can still be told
    if (has('input/README.md')) for (const f of ['output', 'input']) move(f, `${HOME}/${f}`);
    move('run-film', `${HOME}/run-film`);
    for (const m of modules) {
      const src = path.posix.join(m, 'src/film');
      if (m === d.module || has(src + '/java/modreel/studio')) move(src, path.posix.join(HOME, 'src', m));
    }
    const skins = 'tools/film/skins';
    for (const f of has(skins) ? fs.readdirSync(at(skins)) : []) move(`${skins}/${f}`, `${HOME}/input/skins/${f}`);
    unignore('.gitignore', ['run-film', 'output'].filter((f) => !has(f) && has(`${HOME}/${f}`)).map((f) => `/${f}/`));
    // one by one, since Modreel/film may have a plan already; film.gradle, the mark of the oldest studio, goes last
    const old = fs.readdirSync(at('tools/film')).filter((f) => f !== 'film.gradle' && !(f === 'skins' && empty(skins)));
    for (const f of [...old, 'film.gradle']) move(`tools/film/${f}`, `${HOME}/film/${f}`);
    for (const f of [skins, 'tools/film', 'tools']) if (empty(f)) fs.rmdirSync(at(f));
  }

  const gradleFile = `${HOME}/film/film.gradle`;
  if (![`${HOME}/run-film`, `${HOME}/src`, gradleFile, `${HOME}/film/port.json`].some(has)) return;
  move(`${HOME}/run-film`, d.run); // the takes and the game's config
  for (const m of modules) {
    const src = path.posix.join(HOME, 'src', m), own = path.posix.join(HOME, 'film', m);
    for (const f of filesUnder(at(src + '/java'))) {
      if (!f.startsWith('modreel/')) move(`${src}/java/${f}`, `${own}/${/(^|\/)film\/[^/]+$/.test(f) ? path.posix.basename(f) : f}`);
    }
    for (const f of filesUnder(at(src + '/resources'))) if (!ENGINE_RES.includes(f)) move(`${src}/resources/${f}`, `${own}/resources/${f}`);
    // the engine too: it may be a port that is not finished
    for (const f of ['java/modreel', 'resources/modreel.mixins.json']) move(`${src}/${f}`, path.join(d.work, 'src', m, f));
  }
  if (has(`${HOME}/src`)) {
    if (!filesUnder(at(`${HOME}/src`)).length) fs.rmSync(at(`${HOME}/src`), { recursive: true });
    else {
      let to = path.join(d.work, 'old-src');
      for (let i = 2; has(to); i++) to = path.join(d.work, `old-src-${i}`);
      move(`${HOME}/src`, to);
    }
  }
  move(`${HOME}/film/port.json`, path.join(d.work, 'port.json'));
  builds.forEach((f, i) => rewrite(f, (t) => rewired(t, i)));
  for (const f of [...SUBFOLDERS.map((k) => `input/${k}`), 'output']) if (empty(`${HOME}/${f}`)) fs.rmdirSync(at(`${HOME}/${f}`));
  fs.rmSync(at(gradleFile), { force: true }); // a copy of the studio's file
}

/** Everything but the engine: metadata, gradle, the port that film.gradle reads, and the user's own files. */
export function wire(d, port, o = {}) {
  const res = path.join(d.film, 'resources');

  const meta = d.loader === 'fabric' ? 'fabric.mod.json'
    : d.loader === 'neoforge' && javaFor(d.mc) > 17 ? 'META-INF/neoforge.mods.toml' : 'META-INF/mods.toml';
  for (const f of ['fabric.mod.json', 'META-INF/mods.toml', 'META-INF/neoforge.mods.toml']) fs.rmSync(path.join(res, f), { force: true });
  let text = fill(fs.readFileSync(path.join(STUDIO, 'resources', meta), 'utf8'), { MOD_ID: d.modId });
  // Forge takes the mixin config from a run argument
  if (d.loader === 'forge') text = lf(text).replace(/\n\[\[mixins\]\]\nconfig=.*\n/, '');
  fs.mkdirSync(path.dirname(path.join(res, meta)), { recursive: true });
  fs.writeFileSync(path.join(res, meta), text);
  // Forge stops at a "loading warnings" screen for a mod without one
  const mcmeta = path.join(res, 'pack.mcmeta');
  if (d.loader === 'fabric') fs.rmSync(mcmeta, { force: true });
  else fs.writeFileSync(mcmeta, packMeta(d.mc));
  fs.copyFileSync(path.join(STUDIO, 'film.gradle'), path.join(d.work, 'film.gradle'));
  fs.writeFileSync(path.join(d.work, 'port.json'), JSON.stringify(port, null, 2) + '\n');
  // the work folder inside the project (another drive): git must not see it
  if (!path.relative(d.root, d.work).startsWith('..')) fs.writeFileSync(path.join(d.work, '.gitignore'), '*\n');
  console.log('work   ', d.work);
  console.log('engine ', port.loader, port.mc);

  // yours: created once
  const langs = JSON.stringify((o.langs || 'en').split(',').map((s) => s.trim()).filter(Boolean));
  keep(path.join(d.story, 'Storyboard.java'), () => storyboard(d.pkg, d.mc), path.posix.join(HOME, 'film', d.module, 'Storyboard.java'));
  keep(path.join(d.home, 'film/edit.json'),
    () => fs.readFileSync(path.join(STUDIO, 'edit.json.template'), 'utf8').replace('["__LANGS__"]', langs), `${HOME}/film/edit.json`);

  // gradle: one block at the end of the module's build.gradle
  const g = fs.readFileSync(d.gradle, 'utf8'), reel = `${d.pkg}.film.Storyboard`;
  if (!g.includes('modreelWork')) {
    const eol = g.includes('\r\n') ? '\r\n' : '\n';
    fs.appendFileSync(d.gradle, eol + gradleBlock(d.modId, reel, eol) + eol);
    console.log('wired  ', path.relative(d.root, d.gradle));
  } else console.log('kept   gradle wiring');

  // where the user leaves files; post.mjs creates output/ when it renders
  keep(path.join(d.home, 'input/README.md'), () => fs.readFileSync(path.join(STUDIO, 'input.md'), 'utf8'), `${HOME}/input/README.md (leave your skins, voices, music, sounds and fonts there)`);

  // its own .gitignore: the project's is not touched
  const gi = path.join(d.home, '.gitignore'), cur = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  // git sees nothing of the folder, this file included, unless the user keeps some of it in git: then only the videos stay out
  const kept = git(d.root, ['ls-files', '--', HOME, 'tools/film'], { GIT_CEILING_DIRECTORIES: '' }).stdout;
  const want = kept ? '/output/\n' : '*\n';
  if (lf(cur) !== want && cur.split(/\r?\n/).every((l) => ['', '*', '/output/', '/run-film/'].includes(l))) { // else the user's own
    fs.writeFileSync(gi, want);
    console.log('ignored', kept ? `${HOME}/output` : HOME, `(${HOME}/.gitignore)`);
  }
}

/** detect() plus what setup and port need: a version the engine can run on and a build.gradle to wire. */
export function target(project, module) {
  const d = detect(project, module);
  javaFor(d.mc);
  if (!d.gradle?.endsWith('.gradle')) throw new Error(`no build.gradle in ${d.dir} (build.gradle.kts is not supported)`);
  return d;
}

export function setup(project, o = {}) {
  const d = target(project, o.module), key = `${d.loader}-${d.mc}`;
  const found = findPort(d.loader, d.mc);
  const start = `run: node port.mjs start --project ${project}${d.module ? ' --module ' + d.module : ''}`;
  if (!found) throw new Error(`no port of the engine for ${key} yet; ${start}`);
  const s = stageEngine(path.join(found.dir, 'engine.patch'));
  if (s.rejected.length) {
    fs.rmSync(s.dir, { recursive: true, force: true });
    throw new Error(`the port ${key} no longer applies to the engine; ${start}`);
  }
  migrate(d);
  putEngine(s.dir, d.film);
  const { also, ...port } = found.port; // installed, it says the project's own version
  wire(d, { ...port, mc: d.mc, java: javaFor(d.mc) }, o);
  return d;
}

function selftest() {
  const tmp = tmpDir(), work = tmpDir();
  process.env.MODREEL_HOME = work; // never the real ~/.modreel
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), text); };
  const get = (f) => fs.readFileSync(path.join(tmp, f), 'utf8');
  const fabric = (dir, fmj) => put(path.join(dir, 'src/main/resources/fabric.mod.json'), JSON.stringify(fmj));
  const what = (d) => [d.loader, d.modId, d.pkg, d.mc, d.module, d.task];
  const clean = () => { for (const dir of [tmp, work]) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir); } };
  const quiet = (run) => { const log = console.log; console.log = () => {}; try { run(); } finally { console.log = log; } };

  fabric('', { id: 'blank', entrypoints: { main: ['com.x.blank.Blank'] }, depends: { minecraft: '~1.20.1' } });
  put('gradle.properties', 'mod_id=blank\nminecraft_version=1.20.1\n');
  assert.deepEqual(what(detect(tmp)), ['fabric', 'blank', 'com.x.blank', '1.20.1', '', ':runFilm']);
  clean();
  fabric('fabric', { id: '${mod_id}', entrypoints: { client: [{ value: 'com.y.Client' }] }, depends: { minecraft: '~${minecraft_version}' } });
  put('gradle.properties', '# c\nmod_id = baby\nminecraft_version=1.20.4\n');
  assert.deepEqual(what(detect(tmp)), ['fabric', 'baby', 'com.y', '1.20.4', 'fabric', ':fabric:runFilm']);
  assert.throws(() => setup(tmp), /no build\.gradle/);
  put('fabric/build.gradle', '');
  assert.throws(() => setup(tmp), /no port of the engine for fabric-1\.20\.4 yet.*port\.mjs start/);
  assert.throws(() => detect(tmp, 'nope'), /no fabric\.mod\.json/);

  // the work folder: outside the project, one per real path, MODREEL_HOME read at call time
  assert.equal(path.dirname(workDir(tmp)), work);
  assert.match(path.basename(workDir(tmp)), /^modreel-\w+-[0-9a-f]{8}$/);
  assert.equal(workDir(tmp + path.sep + 'x' + path.sep + '..'), workDir(tmp));
  assert.notEqual(workDir(path.join(tmp, 'not there')), workDir(tmp));
  assert.match(path.basename(workDir(path.join(tmp, 'not there'))), /^not_there-/);
  if (process.platform === 'win32') assert.equal(workDir(tmp.toUpperCase()).slice(-8), workDir(tmp).slice(-8));

  // a full setup, twice: only the user's things are new in the project, and its .gitignore is not touched
  const has = (f) => fs.existsSync(path.join(tmp, f));
  const all = (dir = tmp) => filesUnder(dir).map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);
  const at = (...p) => path.join(workDir(tmp), ...p), read = (...p) => fs.readFileSync(at(...p), 'utf8');
  put('gradle.properties', 'mod_id=baby\nminecraft_version=1.20.1\n');
  put('.gitignore', 'build/\r\nrun');
  const before = filesUnder(tmp);
  quiet(() => setup(tmp));
  const first = [all(), all(work)];
  quiet(() => setup(tmp));
  assert.deepEqual([all(), all(work)], first);
  assert.deepEqual(filesUnder(tmp).filter((f) => !before.includes(f)),
    ['Modreel/.gitignore', 'Modreel/film/edit.json', 'Modreel/film/fabric/Storyboard.java', 'Modreel/input/README.md']);
  assert.deepEqual(fs.readdirSync(path.join(tmp, 'Modreel/input')), ['README.md']);
  assert.ok(!has('Modreel/output'));
  assert.equal(get('.gitignore'), 'build/\r\nrun');
  assert.equal(get('Modreel/.gitignore'), '*\n');
  // git shows nothing of it; files the user added stay in git, without the videos; rules of the user are left alone
  const status = () => git(tmp, ['status', '--short', '-uall']).stdout;
  git(tmp, ['init', '-q']);
  assert.ok(status().includes('fabric/build.gradle') && !status().includes(HOME));
  git(tmp, ['add', '-f', 'Modreel/film']);
  quiet(() => setup(tmp));
  put('Modreel/output/a.mp4', '');
  assert.equal(get('Modreel/.gitignore'), '/output/\n');
  assert.ok(status().includes('Modreel/input/README.md') && !status().includes('Modreel/output'));
  put('Modreel/.gitignore', 'mine\n');
  quiet(() => setup(tmp));
  assert.equal(get('Modreel/.gitignore'), 'mine\n');
  assert.ok(get('Modreel/film/fabric/Storyboard.java').includes('package com.y.film;'));
  assert.equal(get('fabric/build.gradle'), '\n' + gradleBlock('baby', 'com.y.film.Storyboard') + '\n');
  assert.equal(JSON.parse(read('port.json')).loader, 'fabric');
  assert.ok(read('src/fabric/resources/fabric.mod.json').includes('"baby": "*"'));
  assert.ok(fs.existsSync(at('src/fabric/java/modreel/studio/Film.java')) && fs.existsSync(at('film.gradle')));
  clean();

  // the layout with everything inside Modreel/, CRLF, takes and user files; a module of its own next to another
  const lines = (...l) => l.join('\r\n') + '\r\n';
  const wired = (id, pkg) => lines('// modreel film studio (dev only, never in a jar)', `ext.modreel = [modId: '${id}', reel: '${pkg}.film.Storyboard']`,
    "apply from: rootProject.file('Modreel/film/film.gradle')");
  fabric('fabric', { id: 'baby', entrypoints: { client: ['com.y.Client'] } });
  put('gradle.properties', 'mod_id=baby\nminecraft_version=1.20.1\n');
  put('fabric/build.gradle', 'plugins {} // \u00e9\r\n\r\n' + wired('baby', 'com.old'));
  put('neoforge/build.gradle', wired('other', 'com.neo'));
  const user = {
    'Modreel/run-film/film/walk.mp4': ['run', 'film/walk.mp4'], 'Modreel/run-film/config/a.toml': ['run', 'config/a.toml'],
    'Modreel/film/edit.json': 'Modreel/film/edit.json', 'Modreel/input/voices/a.ogg': 'Modreel/input/voices/a.ogg',
    'Modreel/src/fabric/java/com/y/film/Storyboard.java': 'Modreel/film/fabric/Storyboard.java',
    'Modreel/src/fabric/java/com/y/util/Math2.java': 'Modreel/film/fabric/com/y/util/Math2.java',
    'Modreel/src/fabric/resources/assets/baby/x.json': 'Modreel/film/fabric/resources/assets/baby/x.json',
    'Modreel/src/neoforge/java/com/neo/film/Storyboard.java': 'Modreel/film/neoforge/Storyboard.java',
    'Modreel/src/fabric/java/modreel/studio/Film.java': ['src/fabric/java/modreel/studio/Film.java'],
    'Modreel/src/neoforge/java/modreel/studio/Film.java': ['src/neoforge/java/modreel/studio/Film.java'],
    'Modreel/src/neoforge/resources/pack.mcmeta': ['old-src/neoforge/resources/pack.mcmeta'],
    'Modreel/film/port.json': ['port.json'],
  };
  for (const f of Object.keys(user)) put(f, f);
  put('Modreel/film/film.gradle', 'x');
  put('Modreel/.gitignore', '/run-film/\n/output/\n');
  put('Modreel/input/README.md', 'r');
  fs.mkdirSync(path.join(tmp, 'Modreel/input/music'));
  fs.mkdirSync(path.join(tmp, 'Modreel/output'));
  quiet(() => migrate(detect(tmp)));
  for (const [from, to] of Object.entries(user)) assert.equal(typeof to === 'string' ? get(to) : read(...to), from);
  assert.deepEqual(['Modreel/run-film', 'Modreel/src', 'Modreel/film/film.gradle', 'Modreel/input/music', 'Modreel/output'].filter(has), []);
  assert.ok(has('Modreel/input/voices'));
  assert.equal(get('fabric/build.gradle'), 'plugins {} // \u00e9\r\n\r\n' + gradleBlock('baby', 'com.old.film.Storyboard', '\r\n') + '\r\n');
  assert.equal(get('neoforge/build.gradle'), gradleBlock('other', 'com.neo.film.Storyboard', '\r\n') + '\r\n');
  quiet(() => setup(tmp));
  assert.equal(read('src/neoforge/java/modreel/studio/Film.java'), 'Modreel/src/neoforge/java/modreel/studio/Film.java'); // another module's port stays
  assert.equal(get('Modreel/.gitignore'), '*\n');
  const was = [all(), all(work)];
  quiet(() => setup(tmp));
  assert.deepEqual([all(), all(work)], was);
  assert.equal(read('run/film/walk.mp4'), 'Modreel/run-film/film/walk.mp4');
  // a run dir that is there already: the old one is left alone
  put('Modreel/run-film/film/walk.mp4', 'again');
  quiet(() => migrate(detect(tmp)));
  assert.equal(get('Modreel/run-film/film/walk.mp4'), 'again');
  assert.equal(read('run/film/walk.mp4'), 'Modreel/run-film/film/walk.mp4');
  clean();

  // a studio of the oldest layout, in a single module and in fabric/: moved with everything the user had
  for (const m of ['', 'fabric']) {
    const sub = (...p) => path.posix.join(m, ...p), old = 'tools/film/film.gradle';
    fabric(m, { id: 'baby', entrypoints: { client: ['com.y.Client'] } });
    put('gradle.properties', 'mod_id=baby\nminecraft_version=1.20.1\n');
    put(sub('build.gradle'), `ext.modreel = [modId: 'baby']\r\napply from: rootProject.file('${old}')\r\n`);
    put('.gitignore', 'build/\r\n/run-film/\r\n/output/\r\nx');
    const user = {
      'tools/film/edit.json': 'Modreel/film/edit.json', 'input/voices/a.ogg': 'Modreel/input/voices/a.ogg',
      'tools/film/skins/bob.png': 'Modreel/input/skins/bob.png', 'output/cut.mp4': 'Modreel/output/cut.mp4',
      [sub('src/film/java/com/y/film/Storyboard.java')]: path.posix.join('Modreel/film', m, 'Storyboard.java'),
    };
    for (const f of [...Object.keys(user), 'run-film/film/walk.mp4', old, 'input/README.md', sub('src/film/java/modreel/studio/Film.java')]) put(f, f);
    quiet(() => setup(tmp));
    for (const [from, to] of Object.entries(user)) assert.equal(get(to), from);
    assert.equal(read('run/film/walk.mp4'), 'run-film/film/walk.mp4');
    assert.deepEqual(['tools', 'input', 'output', 'run-film', sub('src/film'), 'Modreel/run-film', 'Modreel/src', 'Modreel/film/film.gradle'].filter(has), []);
    assert.equal(get('.gitignore'), 'build/\r\nx');
    assert.equal(get(sub('build.gradle')), gradleBlock('baby', 'com.y.film.Storyboard', '\r\n') + '\r\n');
    const was = [all(), all(work)];
    quiet(() => setup(tmp));
    assert.deepEqual([all(), all(work)], was);
    clean();
  }
  // a plan was written in Modreel/film before setup: the old edit still comes along
  fabric('', { id: 'baby', entrypoints: { client: ['com.y.Client'] } });
  put('gradle.properties', 'mod_id=baby\nminecraft_version=1.20.1\n');
  put('build.gradle', '');
  for (const f of ['tools/film/film.gradle', 'tools/film/edit.json', 'Modreel/film/SCRIPT.md']) put(f, f);
  quiet(() => setup(tmp));
  assert.ok(get('Modreel/film/edit.json') === 'tools/film/edit.json' && has('Modreel/film/SCRIPT.md') && !has('tools'));
  clean();
  // modreel lines edited by hand: setup stops before it moves anything
  fabric('', { id: 'baby', entrypoints: { client: ['com.y.Client'] } });
  put('gradle.properties', 'mod_id=baby\nminecraft_version=1.20.1\n');
  put('build.gradle', "  ext.modreel = [modId: 'baby'] // mine\napply from: rootProject.file('Modreel/film/film.gradle')\n");
  put('Modreel/run-film/film/walk.mp4', 'x');
  const still = all();
  assert.throws(() => setup(tmp), /build\.gradle has modreel lines that were edited by hand/);
  assert.deepEqual([all(), all(work)], [still, []]);
  clean();

  // no README in input/: these folders are the user's own
  fabric('', { id: 'baby', entrypoints: { client: ['com.y.Client'] } });
  put('gradle.properties', 'mod_id=baby\nminecraft_version=1.20.1\n');
  put('tools/film/film.gradle', '');
  put('input/a.txt', 'a');
  put('output/b.txt', 'b');
  quiet(() => migrate(detect(tmp, '')));
  assert.ok(has('input/a.txt') && has('output/b.txt') && !has('Modreel/input') && !has('Modreel/output'));
  clean();

  // toml loaders: a multi-loader repo, the fabric module first unless --module says otherwise
  const toml = 'modLoader="javafml"\n[[mods]]\nmodId="${mod_id}"\n[[dependencies.x]]\nmodId="minecraft"\nversionRange="[1.21.1,1.22)"\n';
  fabric('fabric', { id: 'baby', entrypoints: { client: ['com.y.Client'] } });
  put('forge/src/main/resources/META-INF/mods.toml', toml);
  put('forge/src/main/java/com/y/forge/Mod.java', 'package com.y.forge;\n\n@Mod("baby")\npublic class Mod {}\n');
  put('neoforge/src/main/resources/META-INF/neoforge.mods.toml', toml);
  put('neoforge/src/main/java/com/y/neo/Mod.java', 'package com.y.neo;\n@Mod(Constants.ID)\npublic class Mod {}\n');
  put('gradle.properties', 'mod_id=baby\nminecraft_version=1.21.1\n');
  assert.equal(detect(tmp).module, 'fabric');
  assert.deepEqual(what(detect(tmp, 'neoforge')), ['neoforge', 'baby', 'com.y.neo', '1.21.1', 'neoforge', ':neoforge:runFilm']);
  assert.deepEqual(what(detect(tmp, 'forge')), ['forge', 'baby', 'com.y.forge', '1.21.1', 'forge', ':forge:runFilm']);
  fs.rmSync(path.join(tmp, 'fabric'), { recursive: true });
  assert.equal(detect(tmp).module, 'neoforge');
  clean();

  // templates, the version from the toml, and mods.toml of a NeoForge build
  put('src/main/templates/META-INF/neoforge.mods.toml', toml);
  put('gradle.properties', 'mod_id=tpl\nmod_group_id=com.tpl\n');
  assert.deepEqual(what(detect(tmp)), ['neoforge', 'tpl', 'com.tpl', '1.21.1', '', ':runFilm']);
  clean();
  put('src/main/resources/META-INF/mods.toml', toml);
  put('gradle.properties', 'mod_id=old\nmod_group_id=com.old\nminecraft_version=1.20.4\n');
  put('build.gradle', "plugins { id 'net.neoforged.moddev' version '2' }");
  assert.equal(detect(tmp).loader, 'neoforge');
  put('build.gradle', "plugins { id 'net.neoforged.moddev.legacyforge' version '2' }");
  assert.equal(detect(tmp).loader, 'forge');

  assert.deepEqual(['1.17', '1.20.4', '1.20.5', '1.21.11', '26.1'].map(javaFor), [17, 17, 21, 21, 25]);
  assert.throws(() => javaFor('1.16.5'), /1\.17 or newer/);
  assert.ok(findJdk(17));
  assert.ok(packMeta('1.21.1').includes('"pack_format": 34'));
  assert.ok(packMeta('1.21.10').includes('"min_format": 69') && !packMeta('1.21.10').includes('pack_format'));
  assert.ok(packMeta('26.1.2').includes('"max_format": 84'));
  put('ports/fabric-1.21.8/port.json', '{"loader":"fabric","mc":"1.21.8","also":["1.21.6"]}');
  assert.equal(findPort('fabric', '1.21.6', path.join(tmp, 'ports')).key, 'fabric-1.21.8');
  assert.equal(findPort('neoforge', '1.21.6', path.join(tmp, 'ports')), null);
  assert.equal(fill('a __X__ __Y__', { X: 1 }), 'a 1 __Y__');
  assert.ok(storyboard('p', '26.1.2').includes('EntityType.COW') && storyboard('p', '26.2').includes('EntityTypes.COW'));

  // wiring a toml project, and an old ext.modreel line getting the storyboard's name
  clean();
  put('src/main/resources/META-INF/mods.toml', toml);
  put('build.gradle', '');
  put('gradle.properties', 'mod_id=m\nmod_group_id=com.m\nminecraft_version=1.20.1\n');
  quiet(() => wire(detect(tmp), { loader: 'forge', mc: '1.20.1' }));
  assert.ok(get('build.gradle').includes("reel: 'com.m.film.Storyboard'"));
  const meta = read('src/resources/META-INF/mods.toml');
  assert.ok(meta.includes('modreel_studio') && !meta.includes('[[mixins]]'));
  assert.ok(read('src/resources/pack.mcmeta').includes('pack_format'));
  for (const dir of [tmp, work]) fs.rmSync(dir, { recursive: true, force: true });
  console.log('selftest ok');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { o } = parseArgs(process.argv.slice(2), ['project', 'module', 'langs']);
  try {
    if (o.selftest) selftest();
    else if (!o.project) throw new Error('usage: node setup.mjs --project <repo root> [--module fabric] [--langs en,es]');
    else setup(o.project, o);
  } catch (e) { console.error('modreel setup:', e.message); process.exit(1); }
}
