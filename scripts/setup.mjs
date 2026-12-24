#!/usr/bin/env node
// Wire the modreel film studio into a mod project (Fabric, NeoForge or Forge). Safe to run again: the engine is
// refreshed, your Storyboard and edit.json are never overwritten.
//   node setup.mjs --project <repo root> [--module fabric] [--langs en,es]
//   node setup.mjs --selftest
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { detect, findJdk, HOME, javaFor, parseArgs } from './lib.mjs';

export const STUDIO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'studio');
export const PORTS = path.join(STUDIO, 'ports');
const MARK = `${HOME}/film/film.gradle`, OLD = 'tools/film/film.gradle';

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

/**
 * Moves a studio of before (tools/film, src/film, input, output, run-film at the root) into Modreel/. Nothing is
 * overwritten or deleted, and tools/film, the mark of the old studio, goes last: a run that failed can be run again.
 */
export function migrate(d) {
  const at = (p) => path.join(d.root, p);
  if (!fs.existsSync(at(OLD))) return;
  const move = (from, to) => {
    if (!fs.existsSync(at(from))) return;
    if (fs.existsSync(at(to))) return console.log('left   ', from, `(${to} exists already)`);
    fs.mkdirSync(path.dirname(at(to)), { recursive: true });
    try { fs.renameSync(at(from), at(to)); } catch (e) {
      throw new Error(`cannot move ${from} (${e.code}): close the game or programs using it and run setup again`);
    }
    console.log('moved  ', from, '->', to);
  };
  // without its README, input/ and output/ may be the user's own; output goes first, while that can still be told
  if (fs.existsSync(at('input/README.md'))) for (const f of ['output', 'input']) move(f, `${HOME}/${f}`);
  move('run-film', `${HOME}/run-film`);
  const modules = [...new Set(['', 'fabric', 'neoforge', 'forge', d.module])]; // '' first: the others go inside it
  for (const m of modules) {
    const src = path.posix.join(m, 'src/film');
    if (m === d.module || fs.existsSync(at(src + '/java/modreel/studio'))) move(src, path.posix.join(HOME, 'src', m));
  }
  const skins = 'tools/film/skins';
  for (const f of fs.existsSync(at(skins)) ? fs.readdirSync(at(skins)) : []) move(`${skins}/${f}`, `${HOME}/input/skins/${f}`);
  // latin1: every byte that is not replaced stays as it was
  const rewrite = (f, change) => {
    if (!fs.existsSync(at(f))) return;
    const t = fs.readFileSync(at(f), 'latin1'), now = change(t);
    if (now !== t) { fs.writeFileSync(at(f), now, 'latin1'); console.log('updated', f); }
  };
  for (const m of modules) rewrite(path.posix.join(m, 'build.gradle'), (t) => t.replaceAll(OLD, MARK));
  const gone = ['run-film', 'output'].filter((f) => !fs.existsSync(at(f)) && fs.existsSync(at(`${HOME}/${f}`))).map((f) => `/${f}/`);
  rewrite('.gitignore', (t) => t.split(/(?<=\n)/).filter((l) => !gone.includes(l.replace(/\r?\n$/, ''))).join(''));
  move('tools/film', `${HOME}/film`);
  // the old film.gradle reads tools/film
  if (fs.existsSync(at(MARK))) fs.copyFileSync(path.join(STUDIO, 'film.gradle'), at(MARK));
  if (fs.existsSync(at('tools')) && !fs.readdirSync(at('tools')).length) fs.rmdirSync(at('tools'));
}

/** Everything but the engine: metadata, gradle, the port that film.gradle reads, and the user's own files. */
export function wire(d, port, o = {}) {
  const rel = (...p) => path.relative(d.root, path.join(d.film, ...p)).replaceAll('\\', '/');
  const film = d.film, res = path.join(film, 'resources');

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
  fs.mkdirSync(path.join(d.home, 'film'), { recursive: true });
  fs.copyFileSync(path.join(STUDIO, 'film.gradle'), path.join(d.root, MARK));
  fs.writeFileSync(path.join(d.home, 'film/port.json'), JSON.stringify(port, null, 2) + '\n');
  console.log('engine ', rel(), `(${port.loader} ${port.mc})`);

  // yours: created once
  const langs = JSON.stringify((o.langs || 'en').split(',').map((s) => s.trim()).filter(Boolean));
  keep(path.join(film, 'java', ...d.pkg.split('.'), 'film/Storyboard.java'),
    () => storyboard(d.pkg, d.mc),
    rel('java', ...d.pkg.split('.'), 'film/Storyboard.java'));
  keep(path.join(d.home, 'film/edit.json'),
    () => fs.readFileSync(path.join(STUDIO, 'edit.json.template'), 'utf8').replace('["__LANGS__"]', langs), `${HOME}/film/edit.json`);

  // gradle: one block at the end of the module's build.gradle
  const g = fs.readFileSync(d.gradle, 'utf8'), ext = `ext.modreel = [modId: '${d.modId}', reel: '${d.pkg}.film.Storyboard']`;
  const old = /^ext\.modreel = \[modId: '[^'\n]*'\]/m; // studios of before did not name the storyboard
  if (!g.includes(MARK)) {
    fs.appendFileSync(d.gradle, `\n// modreel film studio (dev only, never in a jar)\n${ext}\napply from: rootProject.file('${MARK}')\n`);
    console.log('wired  ', path.relative(d.root, d.gradle));
  } else if (old.test(g)) {
    fs.writeFileSync(d.gradle, g.replace(old, () => ext));
    console.log('updated gradle wiring');
  } else console.log('kept   gradle wiring');

  // where the user leaves files, and where the videos come out
  for (const k of ['skins', 'voices', 'music', 'sounds', 'fonts']) fs.mkdirSync(path.join(d.home, 'input', k), { recursive: true });
  fs.mkdirSync(path.join(d.home, 'output'), { recursive: true });
  keep(path.join(d.home, 'input/README.md'), () => fs.readFileSync(path.join(STUDIO, 'input.md'), 'utf8'), `${HOME}/input/ (your skins, voices, music, sounds and fonts) and ${HOME}/output/`);

  // its own .gitignore: the project's is not touched
  const gi = path.join(d.home, '.gitignore'), cur = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  const add = ['/run-film/', '/output/'].filter((x) => !cur.split(/\r?\n/).includes(x));
  if (add.length) {
    fs.appendFileSync(gi, (cur && !cur.endsWith('\n') ? '\n' : '') + add.map((x) => x + '\n').join(''));
    console.log('ignored', add.join(', '), `in ${HOME}/.gitignore`);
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
  const tmp = tmpDir();
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), text); };
  const get = (f) => fs.readFileSync(path.join(tmp, f), 'utf8');
  const fabric = (dir, fmj) => put(path.join(dir, 'src/main/resources/fabric.mod.json'), JSON.stringify(fmj));
  const what = (d) => [d.loader, d.modId, d.pkg, d.mc, d.module, d.task];
  const clean = () => { fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp); };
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

  // a full setup, twice: only Modreel/ is new at the root, and the project's .gitignore is not touched
  const has = (f) => fs.existsSync(path.join(tmp, f));
  put('gradle.properties', 'mod_id=baby\nminecraft_version=1.20.1\n');
  put('.gitignore', 'build/\r\nrun');
  const before = fs.readdirSync(tmp);
  quiet(() => { setup(tmp); setup(tmp); });
  assert.deepEqual(fs.readdirSync(tmp).sort(), [...before, HOME].sort());
  assert.deepEqual(fs.readdirSync(path.join(tmp, 'fabric')).sort(), ['build.gradle', 'src']);
  assert.deepEqual(fs.readdirSync(path.join(tmp, 'fabric/src')), ['main']);
  assert.equal(get('.gitignore'), 'build/\r\nrun');
  assert.equal(get('Modreel/.gitignore'), '/run-film/\n/output/\n');
  assert.ok(has('Modreel/input/voices') && has('Modreel/output'));
  assert.ok(get('fabric/build.gradle').includes("reel: 'com.y.film.Storyboard'"));
  assert.equal(get('fabric/build.gradle').split('apply from').length, 2);
  assert.equal(JSON.parse(get('Modreel/film/port.json')).loader, 'fabric');
  assert.ok(get('Modreel/src/fabric/resources/fabric.mod.json').includes('"baby": "*"'));
  assert.ok(fs.existsSync(path.join(tmp, 'Modreel/src/fabric/java/modreel/studio/Film.java')));
  clean();

  // a studio of before, in a single module and in fabric/: moved into Modreel/ with everything the user had
  for (const m of ['', 'fabric']) {
    const sub = (...p) => path.posix.join(m, ...p), old = 'tools/film/film.gradle';
    fabric(m, { id: 'baby', entrypoints: { client: ['com.y.Client'] } });
    put('gradle.properties', 'mod_id=baby\nminecraft_version=1.20.1\n');
    put(sub('build.gradle'), `ext.modreel = [modId: 'baby']\r\napply from: rootProject.file('${old}')\r\n`);
    put('.gitignore', 'build/\r\n/run-film/\r\n/output/\r\nx');
    const user = {
      'tools/film/edit.json': 'Modreel/film/edit.json', 'input/voices/a.ogg': 'Modreel/input/voices/a.ogg',
      'run-film/film/walk.mp4': 'Modreel/run-film/film/walk.mp4', 'tools/film/skins/bob.png': 'Modreel/input/skins/bob.png',
      'output/cut.mp4': 'Modreel/output/cut.mp4',
      [sub('src/film/java/com/y/film/Storyboard.java')]: path.posix.join('Modreel/src', m, 'java/com/y/film/Storyboard.java'),
    };
    for (const f of [...Object.keys(user), old, 'input/README.md', sub('src/film/java/modreel/studio/Film.java')]) put(f, f);
    quiet(() => setup(tmp));
    for (const [from, to] of Object.entries(user)) assert.equal(get(to), from);
    assert.deepEqual(['tools', 'input', 'output', 'run-film', sub('src/film')].filter(has), []);
    assert.equal(get('.gitignore'), 'build/\r\nx');
    const g = get(sub('build.gradle'));
    assert.ok(g.split('apply from').length === 2 && g.includes(MARK) && !g.includes(old) && g.includes("reel: 'com.y.film.Storyboard'"));
    assert.ok(get(MARK).includes('Modreel/film/port.json'));
    const all = () => filesUnder(tmp).map((f) => [f, get(f)]), was = all();
    quiet(() => setup(tmp));
    assert.deepEqual(all(), was);
    clean();
  }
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
  put('build.gradle', "ext.modreel = [modId: 'old']\napply from: rootProject.file('Modreel/film/film.gradle')\n");
  put('gradle.properties', 'mod_id=m\nmod_group_id=com.m\nminecraft_version=1.20.1\n');
  quiet(() => wire(detect(tmp), { loader: 'forge', mc: '1.20.1' }));
  assert.ok(get('build.gradle').includes("reel: 'com.m.film.Storyboard'"));
  const meta = get('Modreel/src/resources/META-INF/mods.toml');
  assert.ok(meta.includes('modreel_studio') && !meta.includes('[[mixins]]'));
  assert.ok(get('Modreel/src/resources/pack.mcmeta').includes('pack_format'));
  fs.rmSync(tmp, { recursive: true, force: true });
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
