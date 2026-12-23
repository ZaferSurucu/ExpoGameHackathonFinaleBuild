// Şarkı ve engel haritası tek yerde: şarkının ana melodisindeki her nota bir şekildir.
//   harf   = şekil ve enstrüman   k: küp, r: küre, p: kapsül
//   rakam  = la minör dizisinde derece (0 = A4, 7 = A5)
// Koridor perdeden çıkar: pes notalar solda, tizler sağda.
// Her ölçüde 8 sekizlik yuva var, "." boş demek.
//   "-"    = önceki şekil sürer (uzun nota), "-7" = sürerken o dereceye kayar
//   büyük harf = hayalet, yaklaşınca görünmez olur (K, R, P)

export const SHAPES = ['k', 'r', 'p'];

const S = (id, name, chords, bars) => ({ id, name, chords, bars });

const CLASSIC = [
  S('intro', 'Giriş', 'Am G', [
    '. . . . . . . .',
    '. . . . . . . .',
  ]),
  S('a1', 'Isınma', 'Am F C G', [
    'k0 . . . k4 . . .',
    'r5 . . . r7 . . .',
    'p6 . . . p4 . r2 .',
    'k3 . r1 . p3 . . .',
  ]),
  S('a2', 'Akış', 'Am F C G Am F C G', [
    'k0 . . r4 . . r7 .',
    'p7 . . p5 . . k2 .',
    'k2 . . r4 . . p6 .',
    'r6 . p3 . k1 . r3 .',
    'k4 . . k7 . . r4 .',
    'r5 . . p7 . . p9 .',
    'k9 . r6 . p4 . k2 .',
    'r1 . p3 . k6 . r8 .',
  ]),
  S('build', 'Yükseliş', 'F F G G', [
    'k0 . r2 . k5 . r7 .',
    'p0 . k2 . p5 . k7 .',
    'r1 . p3 . r6 . p8 .',
    'k3 k3 r3 r6 p6 p8 . .',
  ]),
  S('drop', 'Patlama', 'Am F C G Am F C G Am F C G Am F C G', [
    'k0 . k4 r4 . r7 . p7',
    'p5 . k0 . r5 r7 . k7',
    'k4 . r4 r6 . p9 . p6',
    'p3 . k1 . r3 . k6 .',
    'k0 . k4 r4 . r7 . p7',
    'p9 . r7 . p5 k5 . k2',
    'k4 . p2 . r4 r6 . r9',
    'r8 . p6 p3 . k3 k1 .',
    'k7 . r4 . k0 . p4 p7',
    'r7 . k5 k2 . p0 . r5',
    'r6 . p9 . k6 k4 . r4',
    'r3 . r1 . p3 p6 . k8',
    'k7 . r7 r4 . p4 . k0',
    'k2 . p5 . p7 r7 . r9',
    'k9 . r6 . p4 . k2 .',
    'r1 . r3 p3 . p6 k6 .',
  ]),
  S('brk', 'Nefes', 'F G Am Em F G Am Am', [
    'r5 . . . p9 . . .',
    'p8 . . . r6 . p3 .',
    'r4 . . k0 . . r7 .',
    'r8 . . k4 . . p1 .',
    'p0 . . r5 . . p7 .',
    'k8 . . p6 . . r3 .',
    'r0 . k4 . p7 . k9 .',
    'p7 . k4 . r0 . . .',
  ]),
  S('c', 'Taramalı', 'Dm F Am G Dm F Am G', [
    'k3 k3 k3 . r7 . p5 .',
    'p5 p7 p7 . k2 . r5 .',
    'r4 r4 r7 . p0 . k4 .',
    'k6 k3 k3 . p8 . r1 .',
    'r0 r3 r3 . k7 . p3 .',
    'p7 p5 k5 . r9 . k0 .',
    'k0 k4 k7 . p4 . r0 .',
    'r8 r3 r1 . k6 . p3 .',
  ]),
  S('build', 'Son yükseliş', 'F F G G', [
    'k0 . r5 . p7 . k5 .',
    'r0 . p5 . k9 . r5 .',
    'p1 . k3 . r6 . p8 .',
    'k6 r6 p6 k6 k3 k1 . .',
  ]),
  S('drop2', 'Son patlama', 'Am F C G Am F C G Am F C G Am F C G', [
    'k0 k4 . r4 r7 . p7 p4',
    'p5 . k5 k2 . r0 . r5',
    'r6 . p6 p4 . k4 k2 .',
    'r3 . r6 p6 . k8 . k3',
    'k4 k0 . r0 r4 . p4 p7',
    'p9 . r9 . k5 k2 . p2',
    'p4 . k4 k6 . r9 r6 .',
    'k1 . p3 r3 . r6 k6 .',
    'p0 . r4 k4 . k7 r7 .',
    'p5 . p2 k2 . r7 . p7',
    'p6 p4 . k4 r4 . r2 p2',
    'p1 . k3 k6 . p8 . r8',
    'r7 r4 . k0 k4 . p4 r4',
    'r5 r7 . p7 k7 . k5 k2',
    'k2 . r4 p4 . p6 . k9',
    'k8 . r6 . p3 k3 . .',
  ]),
  S('end', 'Bitiş', 'Am Am', [
    'k0 . . . . . . .',
    '. . . . . . . .',
  ]),
];

const PENTA = [67, 69, 72, 74, 76, 79, 81, 84, 86, 88];   // do majör pentatonik
const SCALE = [69, 71, 72, 74, 76, 77, 79, 81, 83, 84];
const laneOf = (deg) => (deg <= 2 ? 0 : deg <= 5 ? 1 : 2);

const get = (id, nth = 0) => CLASSIC.filter((x) => x.id === id)[nth];

// Deneme sürümü. Yenilikler azar azar girer, ortadan sonra hepsi karışık gelir:
// ısınma sade, akışta uzun notalar, ardından tek tük hayaletler, sonra ikisi birden.
// Denge kuralı: hayalet hiçbir zaman 0,2 saniyelik serilerin içine konmaz.
const PLUS = [
  get('intro'), get('a1'),
  S('a2', 'Akış', 'Am F C G Am F C G', [
    'k0 . . r4 . . r7 .',
    'p7 - - . k5 . k2 .',
    'k2 . . r4 . . p6 .',
    'r6 . p3 . k1 . r3 .',
    'k4 . . k7 . . r4 .',
    'r5 - -7 - . p7 . p9',
    'k9 . r6 . p4 - -2 .',
    'r1 . p3 . k6 . R8 .',
  ]),
  S('a3', 'Hızlanma', 'Am F C G Am F G Am', [
    'p4 - - - . r7 . p7',
    'p5 . k7 . K4 . r4 .',
    'k2 - -4 - . r4 . p6',
    'r8 . R6 . k3 . p3 .',
    'p0 - -4 - -7 - . k7',
    'k5 . R5 . r7 . P7 .',
    'p8 - -3 - . k3 . k1',
    'r0 . K4 . r7 - - .',
  ]),
  get('build'),
  S('drop', 'Patlama', 'Am F C G Am F C G Am F C G Am F C G', [
    'k0 . k4 r4 . r7 . p7',
    'p5 - -7 - . r7 . k7',
    'k4 . r4 r6 . p9 . p6',
    'p3 . K1 . r3 . k6 .',
    'k0 . k4 r4 . r7 . p7',
    'p9 . R7 . p5 k5 . k2',
    'k4 - -2 - . r4 . r9',
    'r8 . p6 p3 . k3 k1 .',
    'k7 . R4 . k0 . p4 p7',
    'r7 - -5 - -2 . p0 .',
    'r6 . P9 . k6 k4 . r4',
    'r3 . r1 . p3 p6 . k8',
    'k7 - -4 - . p4 . k0',
    'k2 . P5 . p7 r7 . r9',
    'k9 . R6 . p4 - -2 .',
    'r1 . r3 p3 . p6 k6 .',
  ]),
  S('brk', 'Nefes', 'F G Am Em F G Am Am', [
    'r5 - - . P9 . . .',
    'p8 . . . R6 . p3 .',
    'r4 . . K0 . . r7 .',
    'r8 - -4 - . . P1 .',
    'p0 . . R5 . . p7 .',
    'k8 - - -6 - . R3 .',
    'r0 . K4 . p7 . K9 .',
    'p7 - -4 - -0 - . .',
  ]),
  S('c', 'Taramalı', 'Dm F Am G Dm F Am G', [
    'k3 k3 k3 . R7 . p5 .',
    'p5 p7 p7 . k2 - -5 .',
    'r4 r4 r7 . P0 . k4 .',
    'k6 k3 k3 . p8 - -3 .',
    'r0 r3 r3 . K7 . p3 .',
    'p7 p5 k5 . R9 . k0 .',
    'k0 k4 k7 . p4 - -7 .',
    'r8 r3 r1 . k6 . P3 .',
  ]),
  S('build', 'Son yükseliş', 'F F G G', [
    'k0 . R5 . p7 . k5 .',
    'r0 . p5 . K9 . r5 .',
    'p1 . k3 . R6 . p8 .',
    'k6 r6 p6 k6 k3 k1 . .',
  ]),
  S('drop2', 'Son patlama', 'Am F C G Am F C G Am F C G Am F C G', [
    'k0 k4 . r4 r7 . p7 p4',
    'p5 . K5 . r0 - -4 .',
    'r6 . p6 p4 . k4 k2 .',
    'r3 . r6 p6 . k8 . k3',
    'k4 - -0 - . r0 . p4',
    'p9 . r7 . k7 k5 . p3',
    'p4 . k4 k6 . R9 . r6',
    'k6 . p8 . r6 . k4 .',
    'p0 - -4 - -7 - . r7',
    'p7 . k9 . r4 . p7 p6',
    'p6 p4 . k4 r4 . r2 p2',
    'p1 . K3 . k6 - -8 .',
    'r7 r4 . k0 k4 . p4 r4',
    'r5 - -7 - . k7 . k2',
    'k2 . r4 . k7 . r7 k9',
    'k8 . r6 . p3 - - .',
  ]),
  S('end', 'Bitiş', 'Am Am', ['k0 - -4 - -7 - - .', '. . . . . . . .']),
];

// Kolay şarkı. Kural: başta her adımda ya koridor ya şekil değişir, ikisi birden ancak
// doruktan itibaren ve en az bir vuruş arayla. Arka arkaya hızlı seri yok, ilk turda hayalet yok.
const EASY = [
  S('intro', 'Giriş', 'C G', ['. . . . . . . .', '. . . . . . . .']),
  S('e1', 'Başlangıç', 'C Am F G C Am F G', [
    'k4 . . . k4 . . .',
    'k4 . . . k6 . . .',
    'k6 . . . r6 . . .',
    'r5 . . . r3 . . .',
    'r4 . . . p4 . . .',
    'p4 . . . p2 . . .',
    'p1 . . . k1 . . .',
    'k3 . . . k5 . . .',
  ]),
  S('e2', 'Yürüyüş', 'C Am F G C Am F G', [
    'k4 - - . k2 . . .',
    'k1 . . . r1 . r2 .',
    'r2 - - - . . r1 .',
    'r3 . . . p3 . p5 .',
    'p5 - - . p7 . . .',
    'p6 . . . k6 . k7 .',
    'k6 - - -4 - . . .',
    'k3 . k5 . r5 . . .',
  ]),
  S('e3', 'Akış', 'Am F C G Am F C G', [
    'r4 . r6 . r4 . . .',
    'p4 . p6 . p7 . . .',
    'p7 . p5 . k5 . . .',
    'k3 . k0 . k3 . . .',
    'k4 . r4 . r6 . . .',
    'r6 - - - . . r6 .',
    'p7 . . p5 . . p4 .',
    'p3 . p5 . k5 . . .',
  ]),
  S('e4', 'Köprü', 'F G Am C', [
    'k2 - - - -4 - . .',
    'r5 - - - -8 - . .',
    'p7 - - - -4 - . .',
    'p4 . . . k4 . . .',
  ]),
  S('e5', 'Doruk', 'C G Am F C G Am F C G Am F', [
    'k4 . k7 . r7 . r5 .',
    'r5 . r3 . p3 . . .',
    'p4 . p6 . k6 . k7 .',
    'k6 - - . r6 . . .',
    'r4 r4 . r7 . . p7 .',
    'p8 . p5 . k5 . . .',
    'k4 . r6 . r7 . p7 .',
    'p6 - - -4 - . . .',
    'k4 . k2 . r2 . r4 .',
    'r5 . p5 . p8 . . .',
    'p7 . k7 . k6 . r6 .',
    'r6 - - - . . r7 .',
  ]),
  S('end', 'Bitiş', 'C C', ['k7 - -5 - -2 - - .', '. . . . . . . .']),
];

// Oklu şekiller: melodi yükseliyorsa yukarı, alçalıyorsa aşağı. Bölüm başına sıklık.
const ARROWS = { a3: 0.75, drop: 0.9, brk: 0.5, c: 0.9, build: 0.5, drop2: 0.9 };

const toBars = (sections, scale = SCALE) => sections.flatMap((sec, si) => {
  const chords = sec.chords.split(' ');
  return sec.bars.map((src, i) => ({
    sec, si, i, last: i === sec.bars.length - 1, chord: chords[i],
    cells: src.split(' ').map((c) => {
      if (c === '.') return null;
      const deg = c.length > 1 ? +c[1] : null, tone = deg == null ? null : { midi: scale[deg], lane: laneOf(deg) };
      return c[0] === '-' ? { hold: true, tone } : { shape: SHAPES.indexOf(c[0].toLowerCase()), ghost: c[0] < 'a', ...tone };
    }),
  }));
});

// early/late: yakalama payı, approach: şeklin görünmesinden varışına kadar geçen süre (sn).
const HARD_RULES = { bpm: 150, perLap: 10, speed: 42, approach: 1.9, early: 0.07, late: 0.08, lives: 1 };
export const SONGS = {
  classic: { ...HARD_RULES, bars: toBars(CLASSIC), starts: [] },
  plus: { ...HARD_RULES, bars: toBars(PLUS), mix: true, arrows: ARROWS, ghosts: 1, walls: 0.75, rank: 300, starts: ['a3', 'drop', 'brk', 'c', 'drop2'] },
  easy: {
    bpm: 110, perLap: 6, speed: 33, approach: 2.7, early: 0.11, late: 0.13, lives: 3,
    bars: toBars(EASY, PENTA), mix: true, arrows: { e3: 0.15, e5: 0.3 }, ghosts: 0.5, walls: 0.7, rank: 150, starts: ['e2', 'e3', 'e4', 'e5'],
  },
};

// İkinci turdan itibaren hayaletler şarkının her yerine yayılır ve turla birlikte artar.
// Yeri her turda değişir, ama yanındaki notalara yakınsa ya da üst üste üçüncüyse konmaz.
const ROOM = 0.28;
// Notanın şarkıdaki yerine bağlı zar: aynı turda hep aynı sonuç, bölümden başlayınca da.
const dice = (i, lap, salt) => { const h = Math.sin(i * 12.9898 + lap * 78.233 + salt) * 43758.5453; return h - Math.floor(h); };
function scatterGhosts(notes, lap, rate) {
  const chance = rate * Math.min(0.4, 0.14 + lap * 0.08);
  notes.forEach((n, i) => {
    const before = notes[i - 1], after = notes[i + 1];
    if (n.end > n.t || !before || !after || n.t - before.end < ROOM || after.t - n.t < ROOM) return;
    if (before.ghost && notes[i - 2]?.ghost) { n.ghost = false; return; }
    if (dice(n.key, lap, 0) < chance) n.ghost = true;
  });
}

// Yukarı/aşağı, koridor değiştiren elle basılır. Bu yüzden ok yalnızca o elin
// boş olduğu yere konur: komşu notayla aynı koridorda ya da arada koridor değiştirecek kadar vakit var.
const roomy = (lanes, gap, beat) => lanes === 0 || gap >= beat * (Math.abs(lanes) === 1 ? 0.95 : 1.45);
function placeArrows(notes, lap, beat, rates) {
  notes.forEach((n, i) => {
    const before = notes[i - 1], after = notes[i + 1];
    if (!before || !after || n.ghost || n.end > n.t) return;
    const gap = n.t - before.end, room = after.t - n.t;
    if (gap < ROOM || room < ROOM || (before.arrow && gap < beat * 1.4)) return;
    if (!roomy(laneAt(before, before.end) - n.lane, gap, beat) || !roomy(after.lane - n.lane, room, beat)) return;
    const chance = (rates[n.sec] ?? 0) + (lap ? 0.25 : 0);
    if ((n.sec === 'build' && !lap && n.first) || dice(n.key, lap, 5.7) >= chance) return;
    const from = before.path.at(-1)?.midi ?? before.midi;
    n.arrow = n.midi === from ? (n.down ? -1 : 1) : n.midi > from ? 1 : -1;
  });
}

// Duvar panelleri: oyuncu zaten kenardayken, iki şekil arasındaki boşluğa konur.
// Kaçırmanın cezası yoktur, sıradaki şekle yetişmeyi de zorlaştırmaz.
function placeWalls(notes, lap, slot, rate) {
  const walls = [];
  notes.forEach((after, i) => {
    const before = notes[i - 1];
    if (!before) return;
    const lane = laneAt(before, before.end), slots = Math.round((after.t - before.end) / slot);
    if (lane === 1 || dice(after.key, lap, 9.1) >= rate) return;
    const k = Math.max(1, Math.floor(slots / 2)), room = (slots - k) * slot;
    if (slots - k < 1 || (after.lane !== lane && room < 0.36)) return;
    if ((before.arrow && k * slot < 0.3) || (after.arrow && room < 0.36)) return;
    walls.push({ t: before.end + k * slot, side: lane === 0 ? -1 : 1 });
  });
  return walls;
}

export const lapBpm = (song, lap) => song.bpm + lap * song.perLap;

// Bir turu gerçek zamana döker. Her yeni tur daha hızlıdır ve şekiller kayar,
// yani ezberlenen koridorlar kalır ama tuşlar değişir.
// fromBar > 0 ise önüne bir ölçülük giriş konur.
export function buildLap(song, lap, t0, fromBar = 0) {
  const all = song.bars, s16 = 60 / lapBpm(song, lap) / 4, bl = s16 * 16;
  const bars = fromBar > 1 ? [all[1], ...all.slice(fromBar)] : all.slice(fromBar);
  const steps = [], notes = [], beats = [];
  let held = null;
  bars.forEach((bar, bi) => {
    for (let s = 0; s < 16; s++) {
      const t = t0 + (bi * 16 + s) * s16;
      let note = null;
      const cell = s % 2 === 0 && bar.cells[s / 2];
      if (cell?.hold) {
        held.end = t + s16 * 2; held.ticks.push(t);
        if (cell.tone) held.path.push({ t, ...cell.tone });
      } else if (cell) {
        note = { t, end: t, lane: cell.lane, midi: cell.midi, shape: (cell.shape + lap) % 3, path: [], ticks: [], ghost: cell.ghost, arrow: 0, key: all.indexOf(bar) * 8 + s / 2, sec: bar.sec.id, first: bar.si < 5, down: s % 8 === 0 };
        notes.push(note);
        held = note;
      }
      if (s % 4 === 0) beats.push({ t, down: s === 0, sec: bar.sec.id });
      steps.push({ t, s, s16, bar, note });
    }
  });
  if (song.mix) { if (lap) scatterGhosts(notes, lap, song.ghosts); placeArrows(notes, lap, s16 * 4, song.arrows); }
  const walls = song.mix ? placeWalls(notes, lap, s16 * 2, song.walls) : [];
  return { lap, t0, end: t0 + bars.length * bl, steps, notes, beats, walls, fullStart: t0 - (all.length - bars.length) * bl };
}

export const laneAt = (n, t) => { let l = n.lane; for (const p of n.path) if (p.t <= t) l = p.lane; return l; };
