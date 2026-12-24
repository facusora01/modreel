#!/usr/bin/env node
// Which shots have to be filmed again: a fingerprint of the source of each shot, stored next to its take.
//   node takes.mjs --selftest
// Not a Java parser: a tokenizer and brace matching. When unsure it takes more source, so it films more, never less.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOKEN = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|\s+|"""(?:\\[\s\S]|(?!""")[^\\])*"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|[\w$]+|[\s\S]/g;
const tokens = (src) => (src.match(TOKEN) || []).filter((t) => !/^(\s|\/\/|\/\*)/.test(t));
const ident = (t) => /^[A-Za-z_$]/.test(t || '');
const HOOKS = ['origin', 'seed', 'spawned', 'keepGoal', 'resting']; // Reel methods: they reach every shot

// index of the bracket that closes the one at i
function close(t, i) {
  for (let depth = 0; i < t.length; i++) {
    if ('([{'.includes(t[i])) depth++;
    else if (')]}'.includes(t[i]) && !--depth) return i;
  }
  return t.length - 1;
}

// The declarations of a class body (or of a file) -> { t, names, kind: 'method'|'other', common }
function members(t, out = []) {
  for (let start = 0, i = 0, assigned = false; i < t.length; i++) {
    let end = false, body;
    if (t[i] === '=') assigned = true;
    else if (t[i] === '(' || t[i] === '[') i = close(t, i);
    else if (t[i] === ';') end = true;
    else if (t[i] === '{') { body = i; i = close(t, i); end = !assigned; }
    if (!end && i < t.length - 1) continue;
    add(t.slice(start, i + 1), body === undefined || assigned ? undefined : body - start, out);
    start = i + 1; assigned = false;
  }
  return out;
}

function add(m, body, out) {
  const head = [];
  for (let i = 0; i < (body ?? m.length); i++) { // the declaration without its annotations
    if (m[i] === '@' && m[i + 1] !== 'interface') {
      while (m[i + 2] === '.') i += 2;
      i++;
      if (m[i + 1] === '(') i = close(m, i + 1);
    } else head.push(m[i]);
  }
  if (head[0] === 'import' || head[0] === 'package') return;
  const eq = head.indexOf('='), paren = head.indexOf('(');
  const type = head.findIndex((x, i) => /^(class|interface|enum|record)$/.test(x) && head[i - 1] !== '.' && ident(head[i + 1]));
  if (body !== undefined && type >= 0 && (eq < 0 || eq > type)) {
    const name = head[type + 1], inner = m.slice(body + 1, -1);
    // an enum, a record or a subclass is one piece: its methods can be called without being named
    const whole = /^(enum|record)$/.test(head[type]) || (head.some((x) => x === 'extends' || x === 'implements')
      && !head.includes('Reel') && !inner.some((x, i) => x === 'Shot' && inner[i - 1] === 'new'));
    if (whole) out.push({ t: m, kind: 'other', names: [name, ...inner.filter((x, i) => ident(x) && /^[(,;{]$/.test(inner[i + 1]))] });
    else {
      out.push({ t: m.slice(0, body), kind: 'other', names: [name] });
      members(inner, out);
    }
  } else if (paren >= 0 && (eq < 0 || paren < eq)) {
    out.push({ t: m, kind: 'method', names: [head[paren - 1]], isStatic: head.slice(0, paren).includes('static') });
  } else {
    let depth = 0;
    const names = head.filter((x, i) => {
      if ('([{'.includes(x)) depth++; else if (')]}'.includes(x)) depth--;
      return !depth && ident(x) && /^[=,;[]$/.test(head[i + 1]);
    });
    out.push({ t: m, kind: 'other', names, common: !names.length && body !== undefined }); // initializer block
  }
}

// `new Shot(...)` at i, with the calls chained on it
function expression(t, i) {
  let e = close(t, i + 2);
  while (t[e + 1] === '.' && t[e + 3] === '(') e = close(t, e + 3);
  return t.slice(i, e + 1);
}

// An inline shot: its expression, plus the statements of shots() that declare what it uses or touch its variable
function inline(m, i) {
  const t = m.t, expr = expression(t, i), used = new Set(expr), v = t[i - 1] === '=' ? t[i - 2] : null, extra = [];
  for (let s = t.indexOf('{') + 1, j = s; j < t.length - 1; j++) {
    if ('([{'.includes(t[j])) j = close(t, j);
    else if (t[j] === ';') {
      const st = t.slice(s, j + 1), eq = st.indexOf('=');
      if (!st.includes('Shot') && !st.includes('return') && (st.includes(v) || (eq > 0 && used.has(st[eq - 1])))) extra.push(...st);
      s = j + 1;
    }
  }
  return [...extra, ...expr];
}

const javaFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }) : [])
  .map((f) => String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.java') && !/^(modreel\/studio|fabric|neoforge|forge)\//.test(f)) // the engine, and other modules' shots
  .sort().map((f) => path.join(dir, f));

/** The shots of the film sources in `src` (`skins`: one folder or several) -> [{ name, hash }]; name null: not a literal, so it cannot be told apart. */
export function listShots(src, skins) {
  const all = [];
  for (const f of javaFiles(src)) {
    const t = tokens(fs.readFileSync(f, 'utf8'));
    if (t.some((x, i) => x === 'Mixin' && t[i - 1] === '@')) all.push({ t, names: [], kind: 'other', common: true });
    else members(t, all);
  }
  const listing = (m) => m.kind === 'method' && m.names[0] === 'shots';
  const byName = new Map();
  for (const m of all) if (!listing(m)) for (const n of m.names) byName.set(n, [...(byName.get(n) || []), m]);
  const skinAt = {}; // name -> path; the first folder wins
  for (const d of [skins].flat()) if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) skinAt[f] ??= path.join(d, f);
  const skinFiles = Object.keys(skinAt).sort();
  const common = all.filter((m) => m.common || (m.kind === 'method' && HOOKS.includes(m.names[0])));

  const hash = (roots) => {
    const seen = new Set(), queue = [...roots, ...common.map((m) => m.t)], used = new Set();
    for (const m of common) seen.add(m);
    for (let q = 0; q < queue.length; q++) {
      const t = queue[q];
      t.forEach((x, i) => {
        if (x[0] === '"') for (const f of skinFiles) if (x.slice(1, -1).split('/').pop() === f) used.add(f);
        if (x === 'skin' && t[i + 1] === '(' && t[i + 2]?.[0] !== '"') skinFiles.forEach((f) => used.add(f)); // computed name
        if (!ident(x)) return;
        const call = t[i + 1] === '(' || (t[i - 1] === ':' && t[i - 2] === ':');
        const onValue = t[i - 1] === '.' && /^([a-z]|\))/.test(t[i - 2]); // s.set(...): never a static method
        for (const m of byName.get(x) || []) {
          if (seen.has(m) || (m.kind === 'method') !== call || (onValue && m.isStatic)) continue;
          seen.add(m); queue.push(m.t);
        }
      });
    }
    const h = createHash('sha1');
    for (const s of [...new Set(queue.map((t) => t.join(' ')))].sort()) h.update(s + '\0');
    for (const f of [...used].sort()) h.update(f + '\0').update(fs.readFileSync(skinAt[f]));
    return h.digest('hex');
  };

  const found = new Map();
  for (const m of all) m.t.forEach((x, i) => {
    if (x !== 'new' || m.t[i + 1] !== 'Shot' || m.t[i + 2] !== '(') return;
    const lit = m.t[i + 3], name = lit[0] === '"' && m.t[i + 4] === ',' ? lit.slice(1, -1) : null;
    found.set(name, [...(found.get(name) || []), listing(m) ? inline(m, i) : m.t]);
  });
  return [...found].map(([name, roots]) => ({ name, hash: name === null ? null : hash(roots) }));
}

/** Of listShots(), the ones whose take cannot be kept -> [{ name, reason }]. `files` is what the takes dir holds. */
export function decide(shots, records, files, { draft = false } = {}) {
  const have = new Set(files);
  return shots.flatMap(({ name, hash }) => {
    const r = records[name];
    const reason = name === null ? 'unknown source' : !have.has(name + '.mp4') ? 'no take' : !r ? 'no record'
      : r.hash !== hash ? 'changed' : r.draft && !draft ? 'draft, full quality wanted' : null;
    return reason ? [{ name, reason }] : [];
  });
}

export const recordFile = (takes, name) => path.join(takes, name + '.take.json');
export function readRecords(takes, shots) {
  const r = {};
  for (const { name } of shots) try { r[name] = JSON.parse(fs.readFileSync(recordFile(takes, name), 'utf8')); } catch { /* none */ }
  return r;
}

// The studio's own lines: Fabric logs "(Film) msg", Forge and NeoForge "[mo.st.Film/]: msg"
const FILM = String.raw`(?:\(Film\)|Film\/\]:)`;
const SETUP = new RegExp(FILM + ' shot (.+): setup'), DONE = new RegExp(FILM + ' shot (.+): done');
const BROKEN = new RegExp(String.raw`ERROR\] (?:\(Film\)|\[[\w.]*Film\/\]:)`);

/** Feed it the game log line by line; `good(shot)` is called for each take that ended without an error. */
export function watch(good) {
  let shot, encoded, failed;
  return (line) => {
    let m;
    if ((m = SETUP.exec(line))) { shot = m[1]; encoded = failed = false; }
    else if (BROKEN.test(line)) failed = true;
    else if (/\.mp4 done, .*ffmpeg exit 0\b/.test(line)) encoded = true;
    else if ((m = DONE.exec(line)) && m[1] === shot && encoded && !failed) good(shot);
  };
}

// ---------- selftest ----------
function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'takes-')), src = path.join(tmp, 'java'), skins = path.join(tmp, 'skins');
  const board = `package x.film;
import java.util.List;
public final class Storyboard implements Reel {
  private static final long NIGHT = 14000;
  public BlockPos origin() { return new BlockPos(1, 2, 3); }
  public List<Shot> shots() {
    Actor[] cast = new Actor[1];
    return List.of(walk(), cat(), new Shot("inline", 1, 0, s -> { s.set(1); }).rain(), pig());
  }
  private static void set(Stage s) { s.fill(0); deep(s); }
  private static void deep(Stage s) { s.fill(1); }
  private static Shot walk() {
    return new Shot("walk", 6, NIGHT, s -> { set(s); Actor cat = s.actor("A").skin("ana.png"); s.say("// { not a comment"); }).thunder();
  }
  private static Shot cat() {
    return new Shot("cat", 4, 100, s -> { set(s); s.cam().at(0, 1.5); });
  }
  private static Shot pig() { return new Shot("pig", 2, 0, s -> Farm.pen(s, Farm.SIZE)); }
}`;
  const farm = 'final class Farm { static final int SIZE = 3; static void pen(Stage s, int n) { s.set(n); } }';
  const run = (b = board, f = farm, skin = 'a') => {
    fs.mkdirSync(path.join(src, 'x/film'), { recursive: true });
    fs.mkdirSync(path.join(src, 'modreel/studio'), { recursive: true });
    fs.mkdirSync(skins, { recursive: true });
    fs.writeFileSync(path.join(src, 'x/film/Storyboard.java'), b);
    fs.writeFileSync(path.join(src, 'x/film/Farm.java'), f);
    fs.writeFileSync(path.join(src, 'modreel/studio/Engine.java'), 'class E { Object o = new Shot("engine", 1); }');
    fs.writeFileSync(path.join(skins, 'ana.png'), skin);
    return listShots(src, skins);
  };
  try {
    const base = run();
    assert.deepEqual(base.map((s) => s.name), ['inline', 'walk', 'cat', 'pig']);
    const changed = (...a) => run(...a).filter((s) => s.hash !== base.find((o) => o.name === s.name)?.hash).map((s) => s.name);
    const edit = (from, to) => { assert.ok(board.includes(from), from); return changed(board.replace(from, to)); };
    assert.deepEqual(edit('at(0, 1.5)', 'at(0, 1.6)'), ['cat']);
    assert.deepEqual(edit('s.fill(0)', 's.fill(9)'), ['walk', 'cat']);
    assert.deepEqual(edit('s.fill(1)', 's.fill(9)'), ['walk', 'cat']);
    assert.deepEqual(edit('14000', '15000'), ['walk']);
    assert.deepEqual(edit('private static void set', '// note { \n  /* more } */\n  private   static void set'), []);
    assert.deepEqual(edit('not a comment', 'another'), ['walk']);
    assert.deepEqual(edit('.thunder()', ''), ['walk']);
    assert.deepEqual(edit('s.set(1); }).rain()', 's.set(2); }).rain()'), ['inline']);
    assert.deepEqual(edit('.rain()', ''), ['inline']);
    assert.deepEqual(edit('pig());', 'pig(), dog());'), []);
    assert.deepEqual(edit('BlockPos(1, 2, 3)', 'BlockPos(4, 2, 3)'), ['inline', 'walk', 'cat', 'pig']);
    assert.deepEqual(changed(board, farm.replace('SIZE = 3', 'SIZE = 4')), ['pig']);
    assert.deepEqual(changed(board, farm, 'b'), ['walk']);
    assert.deepEqual(run(board.replace('new Shot("cat"', 'new Shot(NAME')).map((s) => s.name), ['inline', 'walk', null, 'pig']);

    const shots = base.slice(1, 3), rec = { walk: { hash: shots[0].hash, draft: true }, cat: { hash: shots[1].hash, draft: false } };
    const files = ['walk.mp4', 'cat.mp4'], why = (...a) => decide(...a).map((d) => d.name + ':' + d.reason);
    assert.deepEqual(why(shots, rec, files, { draft: true }), []);
    assert.deepEqual(why(shots, rec, files), ['walk:draft, full quality wanted']);
    assert.deepEqual(why(shots, {}, ['cat.mp4']), ['walk:no take', 'cat:no record']);
    assert.deepEqual(why([{ name: 'cat', hash: 'x' }, { name: null, hash: null }], rec, files), ['cat:changed', 'null:unknown source']);

    const got = [], line = watch((s) => got.push(s));
    for (const [s, exit, error] of [['a', 0], ['b', 1], ['c', 0, 'shot script']]) {
      line(`[23:18:43] [Render thread/INFO] (Film) shot ${s}: setup`);
      if (error) line(`[23:18:50] [Render thread/ERROR] (Film) ${error} failed`);
      line(`[23:18:57] [Render thread/INFO] (Film) ${s}.mp4 done, 9 frames, ffmpeg exit ${exit}`);
      line(`[23:18:43] [Render thread/INFO] (Film) shot ${s}: done`);
    }
    for (const [s, error] of [['n', false], ['o', true]]) { // as Forge and NeoForge write them
      line(`[23:18:43] [Render thread/INFO] [mo.st.Film/]: shot ${s}: setup`);
      if (error) line(`[23:18:50] [Render thread/ERROR] [mo.st.Film/]: shot ${s}: FAILED in the take: x`);
      line(`[23:18:57] [Render thread/INFO] [mo.st.Film/]: ${s}.mp4 done, 9 frames, ffmpeg exit 0`);
      line(`[23:18:43] [Render thread/INFO] [mo.st.Film/]: shot ${s}: done`);
    }
    assert.deepEqual(got, ['a', 'n']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  // the storyboards of other modules lie below the one at the root
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'takes-')), one = (n) => `class S { void shots() { new Shot("${n}", 1, 0, s -> { }); } }`;
  fs.mkdirSync(path.join(root, 'fabric'));
  fs.writeFileSync(path.join(root, 'Storyboard.java'), one('mine'));
  fs.writeFileSync(path.join(root, 'fabric/Storyboard.java'), one('other'));
  assert.deepEqual([root, path.join(root, 'fabric')].map((x) => listShots(x, []).map((s) => s.name)), [['mine'], ['other']]);
  fs.rmSync(root, { recursive: true });
  console.log('selftest ok');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--selftest') selftest();
}
