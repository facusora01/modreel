#!/usr/bin/env node
// Films the icon of modreel again: an empty project, this scene, one take, and docs/media/icon.png from its middle.
//   node examples/icon/make.mjs <new folder> [--out file.png]
// Change the scene in Storyboard.java, the poses in FightMixin.java and the small objects with Prop.java.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { workDir } from '../../scripts/lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), skill = path.resolve(here, '../..');
const [folder, flag, file] = process.argv.slice(2);
if (!folder || (flag && (flag !== '--out' || !file))) throw new Error('usage: node make.mjs <new folder> [--out file.png]');
if (fs.existsSync(folder)) throw new Error(folder + ' exists already, give a new folder');
const out = path.resolve(file || path.join(skill, 'docs/media/icon.png'));
const run = (cmd, args) => { if (spawnSync(cmd, args, { stdio: 'inherit' }).status !== 0) throw new Error(cmd + ' failed'); };

fs.cpSync(path.join(skill, 'studio/blank'), folder, { recursive: true });
run(process.execPath, [path.join(skill, 'scripts/setup.mjs'), '--project', folder, '--langs', 'en']);
const work = workDir(folder), film = path.join(work, 'src');
for (const [name, to] of [['Storyboard', path.join(folder, 'Modreel/film')], ['Prop', path.join(film, 'java/modreel/studio')], ['FightMixin', path.join(film, 'java/modreel/studio/mixin')]]) {
  fs.copyFileSync(path.join(here, name + '.java'), path.join(to, name + '.java'));
}
const mixins = path.join(film, 'resources/modreel.mixins.json'), json = JSON.parse(fs.readFileSync(mixins, 'utf8'));
json.client.push('FightMixin');
fs.writeFileSync(mixins, JSON.stringify(json, null, 2));
run(process.execPath, [path.join(skill, 'scripts/film.mjs'), '--project', folder, 'icon']);

// 512x512, with the corners cut in two steps of 16 pixels
const cut = [[0, 0, 2, 1], [0, 0, 1, 2], [30, 0, 2, 1], [31, 0, 1, 2], [0, 31, 2, 1], [0, 30, 1, 2], [30, 31, 2, 1], [31, 30, 1, 2]]
  .map(([x, y, w, h]) => `,drawbox=x=${x * 16}:y=${y * 16}:w=${w * 16}:h=${h * 16}:color=black@0:t=fill:replace=1`).join('');
run('ffmpeg', ['-v', 'error', '-y', '-ss', '0.5', '-i', path.join(work, 'run/film/icon.mp4'), '-frames:v', '1',
  '-vf', 'crop=ih:ih,scale=512:512:flags=lanczos,eq=contrast=1.08:saturation=1.25,format=rgba' + cut, out]);
console.log('wrote', out);
