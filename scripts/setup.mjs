#!/usr/bin/env node
// Wire the modreel film studio into a Fabric mod project. Safe to run again: the engine is refreshed, your
// Storyboard and edit.json are never overwritten.
//   node setup.mjs --project <repo root> [--module fabric] [--langs en,es] [--force]
//   node setup.mjs --selftest
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { detect, parseArgs } from './lib.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'studio');
const MARK = 'tools/film/film.gradle';

const fill = (text, vars) => text.replace(/__(\w+)__/g, (m, k) => vars[k] ?? m);
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
const keep = (to, make, say) => { // never overwrite what the user owns
  if (fs.existsSync(to)) return console.log('kept   ', say);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, make());
  console.log('created', say);
};

export function setup(project, o = {}) {
  const d = detect(project, o.module);
  if (d.mc !== '1.20.1' && !o.force) {
    throw new Error(`Minecraft ${d.mc}: the engine's mixins are tested only on 1.20.1. Use --force to try anyway.`);
  }
  if (!d.gradle) throw new Error(`no build.gradle in ${d.dir} (build.gradle.kts is not supported)`);
  const rel = (...p) => path.relative(d.root, path.join(d.dir, ...p));
  const film = path.join(d.dir, 'src/film');

  // engine: replaced every time
  fs.rmSync(path.join(film, 'java/modreel'), { recursive: true, force: true });
  fs.cpSync(path.join(SKILL, 'java'), path.join(film, 'java'), { recursive: true });
  const reel = `${d.pkg}.film.Storyboard`;
  copy(path.join(SKILL, 'resources/modreel.mixins.json'), path.join(film, 'resources/modreel.mixins.json'));
  fs.writeFileSync(path.join(film, 'resources/fabric.mod.json'), fill(fs.readFileSync(path.join(SKILL, 'resources/fabric.mod.json'), 'utf8'), { MOD_ID: d.modId, REEL: reel }));
  copy(path.join(SKILL, 'film.gradle'), path.join(d.root, MARK));
  console.log('engine ', rel('src/film'));

  // yours: created once
  const langs = JSON.stringify((o.langs || 'en').split(',').map((s) => s.trim()).filter(Boolean));
  keep(path.join(film, 'java', ...d.pkg.split('.'), 'film/Storyboard.java'),
    () => fill(fs.readFileSync(path.join(SKILL, 'Storyboard.java.template'), 'utf8'), { PKG: d.pkg }),
    rel('src/film/java', ...d.pkg.split('.'), 'film/Storyboard.java'));
  keep(path.join(d.root, 'tools/film/edit.json'),
    () => fs.readFileSync(path.join(SKILL, 'edit.json.template'), 'utf8').replace('["__LANGS__"]', langs), 'tools/film/edit.json');

  // gradle: one block at the end of the module's build.gradle
  const g = fs.readFileSync(d.gradle, 'utf8');
  if (g.includes(MARK)) console.log('kept   gradle wiring');
  else {
    fs.appendFileSync(d.gradle, `\n// modreel film studio (dev only, never in a jar)\next.modreel = [modId: '${d.modId}']\napply from: rootProject.file('${MARK}')\n`);
    console.log('wired  ', path.relative(d.root, d.gradle));
  }

  // where the user leaves files, and where the videos come out
  for (const k of ['skins', 'voices', 'music', 'sounds', 'fonts']) fs.mkdirSync(path.join(d.root, 'input', k), { recursive: true });
  fs.mkdirSync(path.join(d.root, 'output'), { recursive: true });
  keep(path.join(d.root, 'input/README.md'), () => fs.readFileSync(path.join(SKILL, 'input.md'), 'utf8'), 'input/ (your skins, voices, music, sounds and fonts) and output/');

  const gi = path.join(d.root, '.gitignore'), cur = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  const add = ['run-film', 'output'].filter((x) => !new RegExp(`^/?${x}/?\\s*$`, 'm').test(cur));
  if (add.length) {
    fs.appendFileSync(gi, (cur && !cur.endsWith('\n') ? '\n' : '') + add.map((x) => `/${x}/\n`).join(''));
    console.log('ignored', add.join(', '));
  }
  return d;
}

function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'modreel-'));
  const mk = (dir, fmj, props) => {
    fs.mkdirSync(path.join(tmp, dir, 'src/main/resources'), { recursive: true });
    fs.writeFileSync(path.join(tmp, dir, 'src/main/resources/fabric.mod.json'), JSON.stringify(fmj));
    if (props) fs.writeFileSync(path.join(tmp, 'gradle.properties'), props);
  };
  mk('', { id: 'blank', entrypoints: { main: ['com.x.blank.Blank'] }, depends: { minecraft: '~1.20.1' } }, 'mod_id=blank\nminecraft_version=1.20.1\n');
  let d = detect(tmp);
  assert.deepEqual([d.modId, d.pkg, d.mc, d.module, d.task], ['blank', 'com.x.blank', '1.20.1', '', ':runFilm']);
  fs.rmSync(path.join(tmp, 'src'), { recursive: true });
  mk('fabric', { id: '${mod_id}', entrypoints: { client: [{ value: 'com.y.Client' }] }, depends: { minecraft: '~${minecraft_version}' } }, '# c\nmod_id = baby\nminecraft_version=1.20.4\n');
  d = detect(tmp);
  assert.deepEqual([d.modId, d.pkg, d.mc, d.module, d.task], ['baby', 'com.y', '1.20.4', 'fabric', ':fabric:runFilm']);
  assert.throws(() => setup(tmp), /1\.20\.1/);
  assert.throws(() => detect(tmp, 'nope'), /no fabric\.mod\.json/);
  assert.equal(fill('a __X__ __Y__', { X: 1 }), 'a 1 __Y__');
  // the folders of the studio are ignored once, whatever the file had before
  const ign = path.join(tmp, '.gitignore'), log = console.log;
  fs.writeFileSync(path.join(tmp, 'gradle.properties'), 'mod_id=baby\nminecraft_version=1.20.1\n');
  fs.writeFileSync(path.join(tmp, 'fabric/build.gradle'), '');
  fs.writeFileSync(ign, 'build/\nrun-film/');
  console.log = () => {};
  try { setup(tmp); setup(tmp); } finally { console.log = log; }
  assert.equal(fs.readFileSync(ign, 'utf8'), 'build/\nrun-film/\n/output/\n');
  assert.ok(fs.existsSync(path.join(tmp, 'input/voices')) && fs.existsSync(path.join(tmp, 'output')));
  fs.rmSync(tmp, { recursive: true });
  console.log('selftest ok');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { o } = parseArgs(process.argv.slice(2), ['project', 'module', 'langs']);
  try {
    if (o.selftest) selftest();
    else if (!o.project) throw new Error('usage: node setup.mjs --project <repo root> [--module fabric] [--langs en,es] [--force]');
    else setup(o.project, o);
  } catch (e) { console.error('modreel setup:', e.message); process.exit(1); }
}
