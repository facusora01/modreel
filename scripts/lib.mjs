// Shared by setup, film, post and thumb: argument parsing, project detection, JDK lookup.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// --a b --flag x y -> { o: {a:'b', flag:true}, rest: ['x','y'] }; `values` lists the flags that take a value
export function parseArgs(argv, values = []) {
  const o = {}, rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { const k = argv[i].slice(2); o[k] = values.includes(k) ? argv[++i] : true; }
    else rest.push(argv[i]);
  }
  return { o, rest };
}

/** A file the user gave, as the edit names it: next to the edit file, or in <project>/input (edits live in tools/film). */
export function userFile(dir, rel) {
  const own = path.resolve(dir, rel);
  return fs.existsSync(own) ? own : path.resolve(dir, '../../input', rel);
}

export function readProps(file) {
  const p = {};
  if (fs.existsSync(file)) for (const l of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([^#!=\s][^=]*?)\s*[=:]\s*(.*?)\s*$/.exec(l);
    if (m) p[m[1]] = m[2];
  }
  return p;
}

// A ${placeholder} in fabric.mod.json is resolved from gradle.properties
const subst = (v, props) => (typeof v === 'string' ? v.replace(/\$\{(\w+)\}/g, (_, k) => props[k] ?? '') : v);

/**
 * Where the Fabric module is and what it is called.
 * -> { root, module ('' for a single-module mod), dir, modId, pkg, mc, gradle, task }
 */
export function detect(project, module) {
  const root = path.resolve(project), props = readProps(path.join(root, 'gradle.properties'));
  const cands = module !== undefined ? [module] : ['', 'fabric'];
  const mod = cands.find((m) => fs.existsSync(path.join(root, m, 'src/main/resources/fabric.mod.json')));
  if (mod === undefined) throw new Error(`no fabric.mod.json in ${cands.map((m) => path.join(root, m, 'src/main/resources')).join(' or ')}; pass --module`);
  const dir = path.join(root, mod), fmj = JSON.parse(fs.readFileSync(path.join(dir, 'src/main/resources/fabric.mod.json'), 'utf8'));
  const modId = subst(fmj.id, props) || props.mod_id;
  const ep = Object.values(fmj.entrypoints || {}).flat().map((e) => (typeof e === 'string' ? e : e.value)).find((e) => e && e.includes('.'));
  const pkg = ep ? ep.replace(/\.[^.]+$/, '').replace(/::.*/, '') : props.mod_group_id || props.maven_group;
  const mc = props.minecraft_version || (subst((fmj.depends || {}).minecraft, props) || '').replace(/^[~^>=<\s]+/, '').split(/[\s,]/)[0];
  const gradle = ['build.gradle', 'build.gradle.kts'].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
  if (!modId || !pkg || !mc) throw new Error(`cannot detect mod id (${modId}), java package (${pkg}) or minecraft version (${mc}) in ${dir}`);
  return { root, module: mod, dir, modId, pkg, mc, gradle, task: `${mod ? ':' + mod : ''}:runFilm`.replace(/^::/, ':') };
}

const isJdk17 = (home) => {
  const rel = path.join(home, 'release');
  return fs.existsSync(path.join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'))
    && fs.existsSync(rel) && /JAVA_VERSION="17\./.test(fs.readFileSync(rel, 'utf8'));
};
export function findJdk17() {
  const c = [process.env.JAVA_HOME];
  const base = path.join(os.homedir(), '.gradle/jdks');
  if (fs.existsSync(base)) for (const d of fs.readdirSync(base)) {
    const p = path.join(base, d);
    if (fs.statSync(p).isDirectory()) c.push(p, ...fs.readdirSync(p).map((s) => path.join(p, s)));
  }
  const j = c.filter(Boolean).find((h) => { try { return isJdk17(h); } catch { return false; } });
  if (!j) throw new Error('no JDK 17: set JAVA_HOME to one or let gradle download it into ~/.gradle/jdks');
  return j;
}
