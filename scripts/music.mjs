// Trailer music: public domain tunes ("Old MacDonald", Grieg's "Hall of the
// Mountain King", Satie's Gymnopedie No. 1 (1888), Beethoven's "Moonlight"
// Sonata 1st movement (1801) and "Ode to Joy" (1824)) arranged for the game's
// own note block samples.
// tune(name, opts) -> { events:[{t,inst,m,v,cut?,voice}], length }  (t in seconds, v 0..1)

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

// "G4:1 G4:.5 r:1 C4+E4:2 | ..." -> [{b,m,d}] (b = start beat, d = beats); '|' is cosmetic
export function seq(str, b0 = 0) {
  let b = b0;
  const out = [];
  for (const tk of str.split(/[\s|]+/).filter(Boolean)) {
    const [n, d] = tk.split(':');
    if (n !== 'r') for (const x of n.split('+')) out.push({ b, m: midi(x), d: +d });
    b += +d;
  }
  out.end = b;
  return out;
}

const rng = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);

// collects events; humanises timing (+-6 ms) and velocity (+-8%), beat-1 accents
function builder(T, seed, bpb = 4) {
  const r = rng(seed), ev = [];
  const add = (voice, inst, notes, v, o = {}) => {
    for (const n of notes) {
      const b = n.b, acc = (bpb === 3 ? [1, .82, .82] : [1, .86, .94, .86])[Math.floor(b) % bpb] * (b % 1 ? .9 : 1);
      const vv = (typeof v === 'function' ? v(b) : v) * acc * (1 + (r() - .5) * .16);
      ev.push({ t: Math.max(0, T(b) + (r() - .5) * .012 + (o.lay || 0)), b, inst, m: n.m + (o.tr || 0),
        v: Math.min(1, vv), cut: o.cut ? o.cut : undefined, voice });
    }
  };
  return { ev, add, r };
}
const strum = (chord, b) => chord.map((m, i) => ({ b, m, d: .5, lay: i * .012 }));

function farm() {
  const bpm = 112, T = (b) => b * 60 / bpm, { ev, add } = builder(T, 7);
  const A = 'G4:1 G4:1 G4:1 D4:1 | E4:1 E4:1 D4:2 | B4:1 B4:1 A4:1 A4:1 | G4:3 D4:1';
  const bridge = 'G4:.5 G4:.5 G4:1 G4:.5 G4:.5 G4:1 | G4:.5 G4:.5 G4:1 D4:1 D4:1 | ' +
    'B4:.5 B4:.5 B4:1 A4:.5 A4:.5 A4:1 | G4:3 D4:1';
  const mel = [...seq(A, 0), ...seq(A, 16), ...seq(bridge, 32), ...seq(A, 48)];
  add('melody', 'banjo', mel, .8);
  add('melody', 'flute', mel.filter((n) => n.b >= 16 && n.b < 32 || n.b >= 48), .42, { tr: 12 });
  // two chords per bar
  const prog = 'G G|C G|G D|G G|G G|C G|G D|G G|G G|G D|G D|G G|G G|C G|G D|G G'.split('|');
  const V = { G: [55, 59, 62], C: [55, 60, 64], D: [57, 62, 66] };
  const R = { G: [43, 50], C: [48, 43], D: [50, 45] };
  prog.forEach((bar, i) => bar.split(' ').forEach((c, h) => {
    const b = i * 4 + h * 2;
    add('bass', 'bass', [{ b, m: R[c][h] }], .75, { cut: .35 });
    add('chick', 'guitar', strum(V[c], b + 1), .5);
  }));
  for (let b = 0; b < 64; b += .5) {
    add('perc', 'hat', [{ b, m: 0 }], b % 1 ? .3 : .16);
    if (b >= 16 && b % 2 === 0) add('perc', 'bd', [{ b, m: 0 }], .55);
    if (b >= 16 && b % 2 === 1) add('perc', 'snare', [{ b, m: 0 }], .3);
  }
  return { events: ev, length: T(64) };
}

// opts: reps (default 5), bpm0/bpm1 (default 62 -> 150)
function sneak(o = {}) {
  const reps = o.reps || 5, b0 = o.bpm0 || 62, b1 = o.bpm1 || 150, B = reps * 16;
  const k = Math.log(b1 / b0) / B;
  const T = (b) => 60 / (b0 * k) * (1 - Math.exp(-k * b));
  const { ev, add } = builder(T, 1875);
  const theme = 'B3:.5 C#4:.5 D4:.5 E4:.5 F#4:.5 D4:.5 F#4:1 | F4:.5 C#4:.5 F4:1 | E4:.5 C4:.5 E4:1 | ' +
    'B3:.5 C#4:.5 D4:.5 E4:.5 F#4:.5 D4:.5 F#4:.5 B4:.5 | A4:.5 F#4:.5 D4:.5 F#4:.5 A4:2';
  const bassL = 'B2:2 B2:2 B2:2 B2:2 | B2:2 B2:2 F#2:2 F#2:2';
  const vel = (lo, hi) => (b) => lo + (hi - lo) * Math.pow(b / B, 1.25);
  for (let r = 0; r < reps; r++) {
    const o16 = r * 16, th = seq(theme, o16);
    add('melody', 'harp', th, vel(.18, .85));
    add('bass', 'bassattack', seq(bassL, o16), vel(.3, .9), { cut: .3 });
    if (r >= 1) add('mel2', 'iron', th, vel(.1, .5), { tr: 12 });
    if (r >= 2) {
      add('mel3', 'flute', th, vel(.1, .55), { tr: 12 });
      for (let b = o16; b < o16 + 16; b += 1) add('perc', 'hat', [{ b, m: 0 }], vel(.1, .5)(b));
      for (let b = o16; b < o16 + 16; b += 2) add('perc', 'bd', [{ b, m: 0 }], vel(.2, .7)(b));
    }
    if (r >= 3) {
      add('mel4', 'bell', th, vel(.08, .4), { tr: 24 });
      for (let b = o16 + 1; b < o16 + 16; b += 2) add('perc', 'snare', [{ b, m: 0 }], vel(.15, .5)(b));
      for (let b = o16; b < o16 + 16; b += .5) add('bass', 'bassattack', [{ b, m: 35 + (b % 8 < 4 ? 0 : 7) }], vel(.15, .5)(b), { cut: .15 });
    }
    if (r >= 4) add('mel5', 'pling', th, vel(.05, .35), { tr: -12 });
  }
  return { events: ev, length: T(B) + 1 };
}

function end() {
  const bpm = 120, T = (b) => b * 60 / bpm, { ev, add } = builder(T, 99);
  add('melody', 'harp', seq('C5:.5 D5:.5 E5:.5 G5:.5 E5:1 C5:1 | D5:.5 E5:.5 F5:.5 A5:.5 G5:2 | E5:.5 G5:.5 C5:.5 E5:.5 D5:1 B4:1 | C5:4'), .85);
  add('melody', 'flute', seq('E5:.5 G5:.5 C6:.5 B5:.5 A5:1 F5:1 | G5:1 E6:3', 8), .6);
  add('bell', 'bell', seq('C6:.5 E6:.5 G6:1 C7:2', 12), .5);
  const ch = { C: [48, 55, 52], F: [53, 60, 57], G: [55, 62, 59] };
  ['C', 'C', 'F', 'G', 'C', 'C', 'G', 'C'].forEach((c, i) => {
    const b = i * 2;
    add('bass', 'bass', [{ b, m: ch[c][0] }], .8, { cut: .4 });
    add('chick', 'guitar', strum(ch[c], b + 1), .45);
  });
  add('chick', 'pling', strum([60, 64, 67, 72], 12), .6);
  add('perc', 'bd', [0, 4, 8, 12].map((b) => ({ b, m: 0 })), .6);
  add('perc', 'snare', [2, 6, 10, 13, 14, 15].map((b) => ({ b, m: 0 })), .35);
  for (let b = 0; b < 16; b += .5) add('perc', 'hat', [{ b, m: 0 }], .2);
  return { events: ev, length: T(16) + .8 };
}

// 3/4, 12 bars: 4 intro + 8 of melody
function calm() {
  const bpm = 72, T = (b) => b * 60 / bpm, { ev, add } = builder(T, 1888, 3);
  const mel = seq('r:1 F#5:1 A5:1 | G5:1 F#5:1 C#5:1 | B4:1 C#5:1 D5:1 | A4:3 | F#4:3 | r:3 | r:3 | r:3', 12);
  add('melody', 'flute', mel, .5);
  add('mel2', 'harp', mel, .22);
  for (let b = 0; b < 36; b += 3) {
    const g = b % 6 === 0;
    add('bass', 'bass', seq(g ? 'G2:3' : 'D2:3', b), .45);
    add('chick', 'guitar', seq(g ? 'B3+D4+F#4:2' : 'A3+C#4+F#4:2', b + 1), .35);
  }
  return { events: ev, length: T(36) };
}

// 4 bars of triplets played twice, a line on top the second time
function sad() {
  const bpm = 54, T = (b) => b * 60 / bpm, { ev, add } = builder(T, 1801);
  const a = 'G#3 C#4 E4', c = 'A3 C#4 E4', d = 'A3 D4 F#4';
  // one entry per beat
  const beats = [a, a, a, a, a, a, a, a, c, c, d, d, 'G#3 C4 F#4', a, 'G#3 C#4 D#4', 'F#3 C4 D#4'];
  const arp = [...beats, ...beats].flatMap((g, i) => g.split(' ').map((n, j) => ({ b: i + j / 3, m: midi(n), d: 1 / 3 })));
  add('arp', 'harp', arp, .35);
  for (const o of [0, 16]) add('bass', 'bass', seq('C#2:4 | B1:4 | A1:2 F#1:2 | G#1:4', o), .5);
  add('melody', 'iron', seq('r:3 G#4:.75 G#4:.25 | G#4:3 G#4:.75 G#4:.25 | A4:2 F#4:2 | G#4:4', 16), .3);
  return { events: ev, length: T(32) };
}

// 16 bars: quiet first pass, full second pass
function epic() {
  const bpm = 100, T = (b) => b * 60 / bpm, { ev, add } = builder(T, 1824);
  const two = 'F#4:1 F#4:1 G4:1 A4:1 | A4:1 G4:1 F#4:1 E4:1 | ', run = 'D4:1 D4:1 E4:1 F#4:1 | ';
  const theme = two + run + 'F#4:1.5 E4:.5 E4:2 | ' + two + run + 'E4:1.5 D4:.5 D4:2';
  const mel = [...seq(theme, 0), ...seq(theme, 32)], full = mel.filter((n) => n.b >= 32);
  const vel = (lo, hi) => (b) => lo + (hi - lo) * b / 64;
  add('melody', 'harp', mel, vel(.3, .85));
  add('mel2', 'pling', full, vel(.1, .55), { tr: 12 });
  add('mel3', 'flute', full, vel(.1, .6), { tr: 12 });
  add('mel4', 'bell', full, vel(.05, .35), { tr: 24 });
  for (let b = 0; b < 64; b += 2) {
    const bar = Math.floor(b / 4) % 8, root = [{ b, m: midi(bar === 3 || bar === 7 && b % 4 === 0 ? 'A1' : 'D2') }];
    if (b < 32) add('bass', 'didg', root, vel(.2, .35));
    else add('bass', 'bass', root, vel(.4, .9));
  }
  for (let b = 32; b < 64; b++) add('perc', b % 2 ? 'snare' : 'bd', [{ b, m: 0 }], b % 2 ? vel(.1, .5) : vel(.2, .75));
  return { events: ev, length: T(64) };
}

export function tune(name, opts) {
  const t = { farm, sneak, end, calm, sad, epic }[name];
  if (!t) throw new Error('unknown tune ' + name);
  const r = t(opts);
  r.events.sort((a, b) => a.t - b.t);
  return r;
}
