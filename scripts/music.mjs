// Music written as data for one video, played with the game's own note block samples.
// score(def, name) -> { events:[{t,b,inst,m,v,cut?,track}], length, loop }  (t in seconds, v 0..1)
// def: { bpm: n | [start, end], beats: 4, volume: n | [start, end], loop: true,
//        tracks: [{ inst, notes, v: .6, cut?, repeat: 1, from: 0, tr: 0 }] }

// inst -> [sound file, midi of the sample at pitch 1.0]; null base = unpitched
export const INST = {
  harp: ['note/harp', 66], banjo: ['note/banjo', 66], guitar: ['note/guitar', 54],
  bass: ['note/bass', 42], bassattack: ['note/bassattack', 42], flute: ['note/flute', 78],
  bell: ['note/bell', 90], xylo: ['note/xylobone', 90], iron: ['note/iron_xylophone', 66],
  pling: ['note/pling', 66], didg: ['note/didgeridoo', 42],
  bd: ['note/bd', null], snare: ['note/snare', null], hat: ['note/hat', null],
};

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (s) => {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(s);
  if (!m) throw new Error('bad note ' + s);
  return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
};
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);

// "G4:1 G4:.5 r:1 C4+E4:2 | x:1" -> [{b,m,d,tk}] (b = start beat, d = beats, m null = unpitched hit); '|' is cosmetic
export function seq(str, b0 = 0) {
  let b = b0;
  const out = [];
  for (const tk of str.split(/[\s|]+/).filter(Boolean)) {
    const [n, d] = tk.split(':');
    if (!(+d > 0 && +d < Infinity)) throw new Error('missing or non-positive duration in "' + tk + '"');
    if (n !== 'r') for (const x of n.split('+')) out.push({ b, m: x === 'x' ? null : midi(x), d: +d, tk });
    b += +d;
  }
  out.end = b;
  return out;
}

const rng = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);

// humanises timing (+-6 ms) and velocity (+-8%), beat-1 accents
export function score(def, name) {
  const fail = (msg) => { throw new Error(`score "${name}": ${msg}`); };
  const ramp = (v, what, ok) => {
    const a = Array.isArray(v) ? v : [v, v];
    if (a.length !== 2 || !a.every((x) => Number.isFinite(x) && ok(x))) fail(`bad ${what} ${JSON.stringify(v)}`);
    return a;
  };
  const [bpm0, bpm1] = ramp(def?.bpm, 'bpm (a positive number or [start, end])', (x) => x > 0);
  const [vol0, vol1] = ramp(def.volume ?? 1, 'volume', (x) => x >= 0);
  const bpb = def.beats ?? 4;
  if (!(Number.isInteger(bpb) && bpb > 0)) fail('bad beats ' + bpb);
  if (!def.tracks?.length) fail('no tracks');
  const tracks = def.tracks.map((tr, i) => {
    const bad = (msg) => fail(`track ${i}: ${msg}`);
    if (!Object.hasOwn(INST, tr.inst)) bad(`unknown inst "${tr.inst}", valid: ${Object.keys(INST).join(', ')}`);
    const base = INST[tr.inst][1], rep = tr.repeat ?? 1, from = tr.from ?? 0, shift = tr.tr ?? 0;
    if (!(Number.isInteger(rep) && rep > 0)) bad('repeat must be a positive integer, got ' + rep);
    if (!(Number.isFinite(from) && from >= 0)) bad('bad from ' + from);
    if (!Number.isFinite(shift)) bad('bad tr ' + shift);
    let phrase;
    try { phrase = seq(String(tr.notes ?? '')); } catch (e) { bad(e.message); }
    for (const n of phrase) {
      if (base == null && n.m != null) bad(`pitched note "${n.tk}" on unpitched inst ${tr.inst}, write x`);
      if (base != null && n.m == null) bad(`"${n.tk}": x is only for unpitched inst, ${tr.inst} needs a note`);
      if (base != null && !(Math.abs(n.m + shift - base) <= 24))
        bad(`"${n.tk}" (tr ${shift}) out of range, ${tr.inst} plays ${noteName(base - 24)}..${noteName(base + 24)}`);
    }
    return { ...tr, phrase, rep, from, shift, base };
  });
  const end = Math.max(...tracks.map((t) => t.from + t.rep * t.phrase.end));
  if (!(end > 0)) fail('no notes or rests in any track');
  const B = Math.ceil(end / bpb - 1e-9) * bpb, k = Math.log(bpm1 / bpm0) / B;
  const T = (b) => (k ? 60 / (bpm0 * k) * (1 - Math.exp(-k * b)) : b * 60 / bpm0);
  const length = T(B), r = rng(1875), events = [];
  tracks.forEach((t, track) => {
    for (let j = 0; j < t.rep; j++) for (const n of t.phrase) {
      const b = t.from + j * t.phrase.end + n.b, beat = Math.floor(b + 1e-9) % bpb;
      const acc = (bpb === 3 ? [1, .82, .82][beat] : [1, .86, .94, .86][beat && (beat - 1) % 3 + 1]) * (b % 1 ? .9 : 1);
      const v = (t.v ?? .6) * (vol0 + (vol1 - vol0) * b / B) * acc * (1 + (r() - .5) * .16);
      events.push({ t: Math.min(length - 1e-3, Math.max(0, T(b) + (r() - .5) * .012)), b, inst: t.inst,
        m: t.base == null ? 0 : n.m + t.shift, v: Math.min(1, v), cut: t.cut || undefined, track });
    }
  });
  events.sort((a, b) => a.t - b.t);
  return { events, length, loop: def.loop ?? true };
}
