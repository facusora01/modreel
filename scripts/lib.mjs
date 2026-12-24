// Shared by setup, film, post and thumb: argument parsing, project detection, JDK lookup.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** The one folder of the studio in a mod project: it holds only the user's own things. */
export const HOME = 'Modreel';

// --a b --flag x y -> { o: {a:'b', flag:true}, rest: ['x','y'] }; `values` lists the flags that take a value
export function parseArgs(argv, values = []) {
  const o = {}, rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { const k = argv[i].slice(2); o[k] = values.includes(k) ? argv[++i] : true; }
    else rest.push(argv[i]);
  }
  return { o, rest };
}

/** A file the user gave, as the edit names it: next to the edit file, or in Modreel/input (edits live in Modreel/film). */
export function userFile(dir, rel) {
  const own = path.resolve(dir, rel);
  return fs.existsSync(own) ? own : path.resolve(dir, '../input', rel);
}

/**
 * Where everything machine-made of a mod project goes (engine, gradle, run dir):
 * <MODREEL_HOME or ~/.modreel>/<name of root>-<hash of its real path>.
 */
export function workDir(root) {
  let real = path.resolve(root);
  try { real = fs.realpathSync.native(real); } catch { /* not there: as given */ }
  const id = (process.platform === 'win32' ? real.toLowerCase() : real).replaceAll('\\', '/');
  const work = path.resolve(process.env.MODREEL_HOME || path.join(os.homedir(), '.modreel'),
    `${path.basename(real).replace(/[^\w.-]/g, '_')}-${createHash('sha1').update(id).digest('hex').slice(0, 8)}`);
  // Loom takes the run dir relative to the project, and there is no such path to another Windows drive
  return path.isAbsolute(path.relative(root, work)) ? path.resolve(root, '.gradle/modreel') : work;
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

// The loader's metadata of a module, or null
function metadata(dir) {
  for (const base of ['src/main/resources', 'src/main/templates']) {
    const names = base.endsWith('templates') ? [] : [['fabric', 'fabric.mod.json']];
    for (const [loader, name] of [...names, ['neoforge', 'META-INF/neoforge.mods.toml'], ['toml', 'META-INF/mods.toml']]) {
      const file = path.join(dir, base, name);
      if (fs.existsSync(file)) return { loader, file };
    }
  }
  return null;
}

// The package of the class with @Mod, or undefined
function modPackage(src) {
  if (!fs.existsSync(src)) return;
  for (const f of fs.readdirSync(src, { recursive: true }).map(String).filter((x) => x.endsWith('.java')).sort()) {
    const t = fs.readFileSync(path.join(src, f), 'utf8');
    if (/^\s*@Mod\s*\(/m.test(t)) return /^\s*package\s+([\w.]+)\s*;/m.exec(t)?.[1];
  }
}

/**
 * Where the mod's module is, on which loader, and what it is called.
 * -> { root, module ('' for a single-module mod), dir, home (<root>/Modreel), story (the user's sources, <home>/film/<module>),
 *      work (workDir), run (the game's dir), film (the engine's sources), loader, modId, pkg, mc, gradle, task }
 */
export function detect(project, module) {
  const root = path.resolve(project), props = readProps(path.join(root, 'gradle.properties'));
  const cands = module !== undefined ? [module] : ['', 'fabric', 'neoforge', 'forge'];
  const mod = cands.find((m) => metadata(path.join(root, m)));
  if (mod === undefined) throw new Error(`no fabric.mod.json, mods.toml or neoforge.mods.toml in ${cands.map((m) => path.join(root, m, 'src/main')).join(' or ')}; pass --module`);
  const dir = path.join(root, mod), meta = metadata(dir), text = fs.readFileSync(meta.file, 'utf8');
  const gradle = ['build.gradle', 'build.gradle.kts'].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
  let { loader } = meta, modId, pkg, range;
  if (loader === 'fabric') {
    const fmj = JSON.parse(text);
    modId = subst(fmj.id, props) || props.mod_id;
    const ep = Object.values(fmj.entrypoints || {}).flat().map((e) => (typeof e === 'string' ? e : e.value)).find((e) => e && e.includes('.'));
    pkg = ep ? ep.replace(/\.[^.]+$/, '').replace(/::.*/, '') : props.mod_group_id || props.maven_group;
    range = subst((fmj.depends || {}).minecraft, props);
  } else {
    // mods.toml is NeoForge's too, up to 1.20.4: the build plugin tells them apart
    if (loader === 'toml') {
      loader = gradle && /net\.neoforged\.(moddev(?!\.legacyforge)|gradle)/.test(fs.readFileSync(gradle, 'utf8')) ? 'neoforge' : 'forge';
    }
    const at = text.indexOf('[[mods]]');
    modId = subst(/^\s*modId\s*=\s*["']([^"']*)["']/m.exec(at < 0 ? '' : text.slice(at))?.[1], props) || props.mod_id;
    pkg = modPackage(path.join(dir, 'src/main/java')) || props.mod_group_id || props.maven_group;
    range = subst(/modId\s*=\s*["']minecraft["'][^[]*?versionRange\s*=\s*["']([^"']*)["']/.exec(text)?.[1], props);
  }
  const mc = props.minecraft_version || (range || '').replace(/^[~^>=<\s[(]+/, '').split(/[\s,\])]/)[0];
  if (!modId || !pkg || !mc) throw new Error(`cannot detect mod id (${modId}), java package (${pkg}) or minecraft version (${mc}) in ${dir}`);
  const home = path.join(root, HOME), work = workDir(root);
  return { root, module: mod, dir, home, story: path.join(home, 'film', mod), work, run: path.join(work, 'run'), film: path.join(work, 'src', mod),
    loader, modId, pkg, mc, gradle, task: `${mod ? ':' + mod : ''}:runFilm` };
}

/** The Java that a Minecraft version runs on. */
export function javaFor(mc) {
  const [a, b, c = 0] = String(mc).split(/[.-]/).map(Number);
  if (a >= 26) return 25;
  if (a !== 1 || !(b >= 17)) throw new Error(`Minecraft ${mc}: the film studio needs 1.17 or newer`);
  return b > 20 || (b === 20 && c >= 5) ? 21 : 17;
}

const isJdk = (home, major) => {
  const rel = path.join(home, 'release');
  return fs.existsSync(path.join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'))
    && fs.existsSync(rel) && new RegExp(`JAVA_VERSION="${major}[."]`).test(fs.readFileSync(rel, 'utf8'));
};
export function findJdk(major) {
  const c = [process.env.JAVA_HOME];
  const base = path.join(os.homedir(), '.gradle/jdks');
  if (fs.existsSync(base)) for (const d of fs.readdirSync(base)) {
    const p = path.join(base, d);
    if (fs.statSync(p).isDirectory()) c.push(p, ...fs.readdirSync(p).map((s) => path.join(p, s)));
  }
  const j = c.filter(Boolean).find((h) => { try { return isJdk(h, major); } catch { return false; } });
  if (!j) throw new Error(`no JDK ${major}: set JAVA_HOME to one or let gradle download it into ~/.gradle/jdks`);
  return j;
}
