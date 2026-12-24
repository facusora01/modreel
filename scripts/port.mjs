#!/usr/bin/env node
// Adapt the film engine to a loader and Minecraft version that has no port yet, once, and keep it in studio/ports.
//   node port.mjs start --project <repo root> [--module m]    install the nearest engine and the downloads of the version
//   node port.mjs check --project <repo root>                  compile the studio, print only the javac errors
//   node port.mjs test  --project <repo root> [--draft]        film the engine's own check shots
//   node port.mjs save  --project <repo root>                  keep it in studio/ports/<loader>-<mc>
//   node port.mjs --selftest
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HOME, javaFor, parseArgs } from './lib.mjs';
import { copyEngine, engineFiles, filesUnder, findPort, git, lf, migrate, PORTS, putEngine, stageEngine, STUDIO, target, tmpDir, versionNumber as num, wire } from './setup.mjs';
import { detectInstalled, earlyWindow, gameEnv, gradle, installedPort, keep, needsJava, retryJava } from './film.mjs';
import { duration, sheet } from './sheet.mjs';
import { watch } from './takes.mjs';

// Loader.java where the game itself fires the entity interaction event inside interactOn
const PLAIN_LOADER = `package modreel.studio;

import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.Entity;

/** The only call into a mod loader's API. */
final class Loader {
    private Loader() {
    }

    /** A right-click on an entity: Forge and NeoForge mods hear it from inside interactOn. */
    static InteractionResult useEntity(ServerPlayer player, Entity e, InteractionHand hand) {
        return player.interactOn(e, hand);
    }
}
`;

// what to look for on the sheet of each check shot
const LOOK = {
  check_walk: ['green face, magenta body (the custom skin)', 'the actor goes round the stone wall, then turns to the camera', 'the pig walks', 'the camera moves and zooms in', 'the shader is on (soft shadows, sky)'],
  check_hud: ['name tag over the actor', 'hotbar with pickaxe, bread and torches, xp level 7, armor, effect icon', 'hearts and food go down', 'no crosshair, no block outline, no hand', 'no cow anywhere (it is invisible)', 'the door opens', 'the actor turns to the sheep with red dye and it turns red', 'no recipe or advancement pop-up'],
  check_menu: ['the chest screen with apples, a sword and gold', 'a tooltip on the apple, then on the sword'],
  check_night: ['night, rain and lightning', 'one sits on the slab, one lies on its back with its feet towards the camera, one sleeps in the bed, one crawls', 'no black frames'],
};

/** Same loader, closest version (the newer of two); else the same version on another loader; else the base. */
export function nearest(ports, loader, mc) {
  const near = ports.filter((p) => p.loader === loader).sort((a, b) => Math.abs(num(a.mc) - num(mc)) - Math.abs(num(b.mc) - num(mc)) || num(b.mc) - num(a.mc))[0];
  return near || ports.find((p) => p.mc === mc) || null;
}

const listPorts = (dir = PORTS) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((k) => fs.existsSync(path.join(dir, k, 'port.json')))
  .map((k) => ({ ...JSON.parse(fs.readFileSync(path.join(dir, k, 'port.json'), 'utf8')), key: k, patch: path.join(dir, k, 'engine.patch') }));

// ---------- Modrinth ----------
async function api(url) {
  const r = await fetch('https://api.modrinth.com/v2' + url, { headers: { 'User-Agent': 'modreel' } });
  if (!r.ok) throw new Error(`modrinth ${r.status} for ${url}`);
  return r.json();
}
async function newest(slug, loader, mc) {
  const q = new URLSearchParams();
  if (mc) q.set('game_versions', JSON.stringify([mc]));
  if (loader) q.set('loaders', JSON.stringify([loader]));
  const all = await api(`/project/${slug}/version?${q}`);
  return pick(all);
}
/** The newest release; with none, the newest beta. */
export function pick(all) {
  const by = [...all].sort((a, b) => b.date_published.localeCompare(a.date_published));
  return by.find((v) => v.version_type === 'release') || by.find((v) => v.version_type === 'beta');
}
const entry = (v) => {
  const f = v.files.find((x) => x.primary) || v.files[0];
  return { file: f.filename, url: f.url, sha512: f.hashes.sha512 };
};

/** Sodium + Iris (Embeddium + Oculus on Forge 1.20) and the shader pack, or none when the version has none. */
export async function downloads(loader, mc) {
  const forge = loader === 'forge' && mc.startsWith('1.20');
  const [renderer, shaders] = forge ? ['embeddium', 'oculus'] : ['sodium', 'iris'];
  const iris = await newest(shaders, loader, mc), latest = await newest(renderer, loader, mc);
  // Iris names the exact Sodium it was built against, when it can
  const pin = iris?.dependencies.find((x) => x.version_id && x.project_id === latest?.project_id);
  const sodium = pin ? await api('/version/' + pin.version_id) : latest;
  if (!iris || !sodium) return { mods: [], shaderpack: null, notes: [`no ${renderer} + ${shaders} for ${loader} ${mc}: filmed without shaders`] };
  const pack = (await newest('complementary-reimagined', null, mc)) || (await newest('complementary-reimagined'));
  const notes = [[renderer, sodium], [shaders, iris]].filter(([, v]) => v.version_type !== 'release')
    .map(([slug, v]) => `${slug} for ${loader} ${mc}: no release there, ${v.version_type} ${v.version_number}`);
  return { mods: [entry(sodium), entry(iris)], shaderpack: entry(pack), notes };
}

// ---------- the engine of a project ----------
const portFile = (d) => path.join(d.home, 'film/port.json');
const testFile = (d) => path.join(d.home, 'run-film/port-test.json');

/** What a test vouches for: the engine, and what it was filmed with. */
export function engineHash(film, port) {
  const h = createHash('sha256').update(JSON.stringify([port.loader, port.mc, port.mods, port.shaderpack]));
  for (const f of engineFiles(film)) h.update(f + '\0').update(lf(fs.readFileSync(path.join(film, f), 'utf8'))).update('\0');
  return h.digest('hex');
}

/** The unified diff that turns the base engine into the one in `film`, or '' when they are the same. */
export function makePatch(film, base = STUDIO) {
  const tmp = tmpDir(), dir = path.join(tmp, 'diff'), config = path.join(tmp, 'gitconfig');
  try {
    copyEngine(base, path.join(dir, 'a'));
    copyEngine(film, path.join(dir, 'b'));
    fs.writeFileSync(config, ''); // the user's git settings must not shape the patch
    const r = git(dir, ['diff', '--no-index', '--no-prefix', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', 'a', 'b'],
      { GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: '1' });
    if (r.status !== 0 && r.status !== 1) throw new Error('git diff: ' + (r.error?.message || r.stderr));
    return r.stdout;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function start(project, o) {
  const d = target(project, o.module), key = `${d.loader}-${d.mc}`, ports = listPorts();
  const exact = ports.find((p) => p.key === findPort(d.loader, d.mc)?.key);
  if (exact) {
    const s = stageEngine(exact.patch);
    fs.rmSync(s.dir, { recursive: true, force: true });
    if (!s.rejected.length) throw new Error(`there is a port for ${key}: run setup.mjs`);
  }
  migrate(d);
  if (!exact && fs.existsSync(portFile(d)) && fs.existsSync(path.join(d.film, 'java/modreel'))) {
    const p = JSON.parse(fs.readFileSync(portFile(d), 'utf8'));
    if (p.loader === d.loader && p.mc === d.mc) {
      throw new Error(`the port ${key} was already started here: edit the engine in ${path.relative(d.root, d.film).replaceAll('\\', '/')}, then port.mjs check, test and save`);
    }
  }
  const port = { loader: d.loader, mc: d.mc, java: javaFor(d.mc), ...(await downloads(d.loader, d.mc)), tested: false };
  // versions that share the build of the shader mods share the engine too, as far as anything does
  const near = ports.find((p) => p.loader === d.loader && port.mods.length && p.mods[0]?.sha512 === port.mods[0].sha512)
    || nearest(ports, d.loader, d.mc);
  port.notes.push(`started from ${near?.key || 'the base engine'}`);

  const s = stageEngine(near?.patch);
  const loader = path.join(s.dir, 'java/modreel/studio/Loader.java'), fabric = fs.readFileSync(loader, 'utf8').includes('net.fabricmc');
  if (fabric && d.loader !== 'fabric') fs.writeFileSync(loader, PLAIN_LOADER);
  if (!fabric && d.loader === 'fabric') fs.writeFileSync(loader, lf(fs.readFileSync(path.join(STUDIO, 'java/modreel/studio/Loader.java'), 'utf8')));
  putEngine(s.dir, d.film);
  wire(d, port, o);
  console.log('mods   ', port.mods.map((m) => m.file).join(', ') || 'none');
  console.log('shaders', port.shaderpack?.file || 'none');
  // another loader's port of this very version has the changes Minecraft itself asks for
  const twin = ports.find((p) => p.mc === d.mc && p.key !== near?.key);
  if (twin) console.log('see     what Minecraft', d.mc, 'changed:', twin.patch);
  if (s.rejected.length) console.log(`hunks of ${near.key} that did not apply, fix them by hand and delete the files:\n  ${s.rejected.map((f) => path.join(d.film, f)).join('\n  ')}`);
  console.log('next    node port.mjs check --project', project);
}

async function check(project, o) {
  const d = target(project, detectInstalled(project, o.module).module);
  installedPort(d);
  const lines = [];
  const code = await gradle(d, [d.task.replace('runFilm', 'compileFilmJava'), '--console=plain'], (l) => lines.push(l), 'check.log');
  let inside = false, n = 0;
  for (const l of lines) {
    if (/\.java:\d+: error:|^error:/.test(l)) { inside = true; n++; } else if (!/^\s/.test(l)) inside = false;
    if (inside || /^\d+ errors?$/.test(l)) console.log(l);
  }
  if (code && !n) { // not javac: show what gradle says went wrong
    const at = lines.findIndex((l) => l.includes('What went wrong'));
    console.log((at < 0 ? lines.slice(-30) : lines.slice(at, at + 15)).join('\n'));
  }
  console.log(code ? 'check FAILED (full log: Modreel/run-film/check.log)' : 'check ok');
  if (code) process.exitCode = 1;
}

const W = 64, H = 36;
/** Gray WxH frames sampled from a take -> what is wrong with the picture. */
export function judge(gray) {
  const size = W * H, problems = [];
  let black = 0, moved = 0;
  if (gray.length < size) return ['no picture'];
  for (let at = 0; at + size <= gray.length; at += size) {
    let max = 0, diff = 0;
    for (let i = at; i < at + size; i++) {
      if (gray[i] > max) max = gray[i];
      if (at) diff += Math.abs(gray[i] - gray[i - size]);
    }
    if (max < 24) black++;
    moved = Math.max(moved, diff / size);
  }
  if (black) problems.push(`${black} black frames of those sampled`);
  if (gray.length > size && moved < 0.2) problems.push('the picture is frozen');
  return problems;
}

function inspect(video) {
  const out = (cmd, args) => {
    const r = spawnSync(cmd, args, { maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(`${cmd}: ${r.error?.message || r.stderr}`);
    return r.stdout;
  };
  const frames = +out('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=nb_frames', '-of', 'csv=p=0', video]).toString().trim();
  const want = JSON.parse(fs.readFileSync(video.replace(/\.mp4$/, '.sounds.json'), 'utf8')).frames;
  const problems = judge(out('ffmpeg', ['-v', 'error', '-i', video, '-vf', `fps=4,scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-']));
  if (frames !== want) problems.unshift(`${frames} frames, ${want} expected`);
  return problems;
}

async function test(project, o) {
  const d = target(project, detectInstalled(project, o.module).module), port = installedPort(d), film = d.film;
  const names = [...fs.readFileSync(path.join(film, 'java/modreel/studio/Check.java'), 'utf8').matchAll(/new Shot\("(\w+)"/g)].map((m) => m[1]);
  const takes = path.join(d.home, 'run-film/film'), hash = engineHash(film, port);
  fs.rmSync(testFile(d), { force: true });
  for (const f of fs.existsSync(takes) ? fs.readdirSync(takes) : []) if (f.startsWith('check_')) fs.rmSync(path.join(takes, f), { force: true });

  const good = new Set(), record = watch((s) => good.add(s));
  const code = await gradle(d, [d.task, '--console=plain', '-Preel=modreel.studio.Check', ...(o.draft ? ['-Pdraft'] : [])], (l) => {
    record(l);
    if (keep(l)) console.log(l.replace(/^\[[^\]]*\]\s*/, '').slice(0, 600));
  }, 'check.log');

  let ok = code === 0;
  for (const name of names) {
    const video = path.join(takes, name + '.mp4'), made = fs.existsSync(video);
    const problems = good.has(name) ? [] : ['the game did not finish it without errors (Modreel/run-film/check.log)'];
    if (made) {
      try { problems.push(...inspect(video)); } catch (e) { problems.push(e.message); }
    } else problems.push('no video');
    ok &&= !problems.length;
    console.log(`\n${name}: ${problems.length ? 'FAILED: ' + problems.join('; ') : 'passed'}`);
    for (const line of LOOK[name] || []) console.log('  [ ] ' + line);
    if (made) {
      try { for (const f of sheet(video, { fps: Math.min(2, 24 / duration(video)) })) console.log('  sheet', f); } catch (e) { console.log('  no sheet:', e.message); }
    }
  }
  fs.writeFileSync(testFile(d), JSON.stringify({ hash, ok, draft: !!o.draft }) + '\n');
  console.log(ok ? '\ntest passed: now read every sheet, then port.mjs save' : '\ntest FAILED');
  if (!ok) process.exitCode = 1;
}

/** Writes the port of a project into `ports`. */
export function save(d, ports = PORTS, base = STUDIO) {
  const film = d.film, port = installedPort(d);
  const left = filesUnder(path.join(film, 'java/modreel')).filter((f) => /\.(rej|orig)$/.test(f));
  if (left.length) throw new Error('rejected hunks are still there: ' + left.join(', '));
  let tested;
  try { tested = JSON.parse(fs.readFileSync(testFile(d), 'utf8')); } catch { /* none */ }
  if (!tested?.ok || tested.hash !== engineHash(film, port)) {
    throw new Error('this engine has not passed the test: run port.mjs test (and again after any change)');
  }
  const key = `${d.loader}-${d.mc}`, dir = path.join(ports, key), patch = makePatch(film, base);
  const write = (to, p) => fs.writeFileSync(path.join(to, 'port.json'), JSON.stringify(p, null, 2) + '\n');
  // the same engine with the same downloads as another port of the loader: that port serves this version too
  const same = (p) => {
    const s = stageEngine(p.patch, base);
    try { return !s.rejected.length && engineHash(s.dir, port) === engineHash(film, port); } finally { fs.rmSync(s.dir, { recursive: true, force: true }); }
  };
  const downloaded = (p) => JSON.stringify([p.mods, p.shaderpack]);
  const all = listPorts(ports), own = all.find((p) => p.key === key);
  const twin = !own && all.find((p) => p.loader === d.loader && downloaded(p) === downloaded(port) && same(p));
  // a version is served by one port only, and "also" stays only while what was tested with it does
  for (const p of all) {
    const { key: k, patch: _, ...json } = p;
    let also = (p.also || []).filter((v) => v !== d.mc);
    if (p.key === twin?.key) also = [...also, d.mc].sort((a, b) => num(a) - num(b));
    else if (p.key === key) continue;
    if (String(also) !== String(p.also || [])) write(path.join(ports, k), { ...json, also });
  }
  if (twin) return path.join(ports, twin.key);
  const also = own && downloaded(own) === downloaded(port) && same(own) ? own.also : undefined;
  if (own?.also?.length && !also) console.log('port.mjs: the engine or the downloads changed, test again:', own.also.join(', '));
  fs.mkdirSync(dir, { recursive: true });
  if (patch) fs.writeFileSync(path.join(dir, 'engine.patch'), patch);
  else fs.rmSync(path.join(dir, 'engine.patch'), { force: true });
  write(dir, { ...port, tested: true, also });
  return dir;
}

function selftest() {
  const ports = [{ loader: 'fabric', mc: '1.20.1' }, { loader: 'fabric', mc: '1.21.1' }, { loader: 'forge', mc: '1.20.1' }];
  assert.equal(nearest(ports, 'fabric', '1.21.4'), ports[1]);
  assert.equal(nearest(ports, 'fabric', '1.20.4'), ports[0]);
  assert.equal(nearest(ports, 'neoforge', '1.21.1'), ports[1]);
  assert.equal(nearest(ports, 'forge', '1.21.1'), ports[2]);
  assert.equal(nearest(ports, 'neoforge', '26.1'), null);
  assert.equal(nearest([{ loader: 'f', mc: '1.21.1' }, { loader: 'f', mc: '1.21.3' }], 'f', '1.21.2').mc, '1.21.3');
  const v = (version_type, date_published) => ({ version_type, date_published });
  assert.equal(pick([v('beta', '2'), v('release', '1')]).date_published, '1');
  assert.equal(pick([v('alpha', '3'), v('beta', '1'), v('beta', '2')]).date_published, '2');

  assert.equal(needsJava('      > Dependency requires at least JVM runtime version 25. This build uses a Java 21 JVM.'), 25);
  assert.equal(needsJava('BUILD FAILED'), 0);
  assert.ok(earlyWindow('Caused by: java.lang.RuntimeException: Initialization of the loading screen failed.'));
  assert.ok(!earlyWindow('java.lang.IllegalStateException: Missing sampler Sampler1'));
  assert.deepEqual(gameEnv('j', { A: '1', JAVA_HOME: 'old' }, 'win32'), { SHIM_MCCOMPAT: '0x800000001', A: '1', JAVA_HOME: 'j' });
  assert.equal(gameEnv('j', { SHIM_MCCOMPAT: '0x800000000' }, 'win32').SHIM_MCCOMPAT, '0x800000000');
  assert.deepEqual(gameEnv('j', {}, 'linux'), { JAVA_HOME: 'j' });
  assert.deepEqual([retryJava(1, 0, 21, true), retryJava(1, 25, 21, false), retryJava(1, 0, 21, false), retryJava(0, 0, 21, true)], [21, 25, 0, 0]);
  const frame = (v) => Buffer.alloc(W * H, v);
  assert.deepEqual(judge(Buffer.concat([frame(40), frame(90)])), []);
  assert.deepEqual(judge(Buffer.concat([frame(90), frame(90)])), ['the picture is frozen']);
  assert.deepEqual(judge(Buffer.concat([frame(2), frame(90)])), ['1 black frames of those sampled']);
  assert.deepEqual(judge(Buffer.alloc(0)), ['no picture']);

  const tmp = tmpDir(), base = path.join(tmp, 'studio'), film = path.join(tmp, 'mod', HOME, 'src');
  const read = (root) => Object.fromEntries(engineFiles(root).map((f) => [f, lf(fs.readFileSync(path.join(root, f), 'utf8'))]));
  const edit = (root, f, from, to) => {
    const file = path.join(root, 'java/modreel/studio', f), t = lf(fs.readFileSync(file, 'utf8'));
    assert.ok(t.includes(from), from);
    fs.writeFileSync(file, t.replace(from, to));
  };
  try {
    copyEngine(STUDIO, base);
    copyEngine(base, film);
    assert.equal(makePatch(film, base), '');
    // a changed line with CRLF, a new file and a deleted one, applied inside a git repo with autocrlf
    edit(film, 'Clock.java', 'fps = 60', 'fps = 40');
    const clock = path.join(film, 'java/modreel/studio/Clock.java');
    fs.writeFileSync(clock, fs.readFileSync(clock, 'utf8').replaceAll('\n', '\r\n'));
    fs.writeFileSync(path.join(film, 'java/modreel/studio/New.java'), 'class New {\n}\n');
    fs.rmSync(path.join(film, 'java/modreel/studio/Scan.java'));
    const patch = makePatch(film, base), file = path.join(tmp, 'engine.patch');
    assert.ok(patch.includes('+++ b/java/modreel/studio/New.java') && !patch.includes('\r'));
    git(tmp, ['init', '-q']);
    git(tmp, ['config', 'core.autocrlf', 'true']);
    fs.writeFileSync(file, patch.replaceAll('\n', '\r\n'));
    let s = stageEngine(file, base);
    assert.deepEqual([s.rejected, read(s.dir)], [[], read(film)]);
    fs.rmSync(s.dir, { recursive: true });
    // the base changed elsewhere in the same file: the port still applies and keeps both changes
    edit(base, 'Clock.java', 'package modreel.studio;\n', 'package modreel.studio;\n\n// a fix in the base\n\n');
    s = stageEngine(file, base);
    const got = read(s.dir)['java/modreel/studio/Clock.java'];
    assert.ok(!s.rejected.length && got.includes('a fix in the base') && got.includes('fps = 40'));
    fs.rmSync(s.dir, { recursive: true });
    // the base changed the same line: a .rej, nothing lost silently
    edit(base, 'Clock.java', 'fps = 60', 'fps = 120');
    s = stageEngine(file, base);
    assert.deepEqual(s.rejected, ['java/modreel/studio/Clock.java.rej']);
    fs.rmSync(s.dir, { recursive: true });

    // save refuses until the test has passed on exactly this engine
    const d = { loader: 'fabric', mc: '1.20.1', root: path.join(tmp, 'mod'), dir: path.join(tmp, 'mod'), home: path.join(tmp, 'mod', HOME), film };
    const port = { loader: 'fabric', mc: '1.20.1', mods: [], shaderpack: null, tested: false }, out = path.join(tmp, 'ports');
    fs.mkdirSync(path.join(d.home, 'film'), { recursive: true });
    fs.mkdirSync(path.join(d.home, 'run-film'), { recursive: true });
    fs.writeFileSync(portFile(d), JSON.stringify(port));
    assert.throws(() => save(d, out, base), /has not passed/);
    fs.writeFileSync(testFile(d), JSON.stringify({ hash: engineHash(film, port), ok: true }));
    const dir = save(d, out, base);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'port.json'), 'utf8')).tested, true);
    // another version with the same engine and downloads joins that port; a different one gets its own
    const other = { ...d, mc: '1.20.2' }, test = () => {
      fs.writeFileSync(portFile(other), JSON.stringify({ ...port, mc: '1.20.2' }));
      fs.writeFileSync(testFile(other), JSON.stringify({ hash: engineHash(film, { ...port, mc: '1.20.2' }), ok: true }));
    };
    test();
    assert.equal(save(other, out, base), dir);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'port.json'), 'utf8')).also, ['1.20.2']);
    edit(film, 'Clock.java', 'fps = 40', 'fps = 20');
    assert.throws(() => save(other, out, base), /has not passed/);
    test();
    assert.equal(save(other, out, base), path.join(out, 'fabric-1.20.2'));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'port.json'), 'utf8')).also, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('selftest ok');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { o, rest } = parseArgs(process.argv.slice(2), ['project', 'module']);
  const run = { start, check, test, save: (p, x) => console.log('saved  ', save(detectInstalled(p, x.module))) }[rest[0]];
  (async () => {
    if (o.selftest) return selftest();
    if (!run || !o.project) throw new Error('usage: node port.mjs start|check|test|save --project <repo root> [--module m] [--draft]');
    await run(o.project, o);
  })().catch((e) => { console.error('modreel port:', e.message); process.exit(1); });
}
