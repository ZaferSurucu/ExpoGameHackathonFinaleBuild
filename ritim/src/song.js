// Şarkı ve engel haritası tek yerde: şarkının ana melodisindeki her nota bir şekildir.
//   harf   = şekil ve enstrüman   k: küp, r: küre, p: kapsül
//   rakam  = la minör dizisinde derece (0 = A4, 7 = A5)
// Koridor perdeden çıkar: pes notalar solda, tizler sağda.
// Her ölçüde 8 sekizlik yuva var, "." boş demek.

export const SHAPES = ['k', 'r', 'p'];
export const BASE_BPM = 150;
export const BPM_PER_LAP = 10;

const S = (id, name, chords, bars) => ({ id, name, chords, bars });

export const SECTIONS = [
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

const SCALE = [69, 71, 72, 74, 76, 77, 79, 81, 83, 84];
const laneOf = (deg) => (deg <= 2 ? 0 : deg <= 5 ? 1 : 2);

export const BARS = SECTIONS.flatMap((sec, si) => {
  const chords = sec.chords.split(' ');
  return sec.bars.map((src, i) => ({
    sec, si, i, last: i === sec.bars.length - 1, chord: chords[i],
    cells: src.split(' ').map((c) => c === '.' ? null
      : { shape: SHAPES.indexOf(c[0]), midi: SCALE[+c[1]], lane: laneOf(+c[1]) }),
  }));
});

export const lapBpm = (lap) => BASE_BPM + lap * BPM_PER_LAP;

// Bir turu gerçek zamana döker. Her yeni tur daha hızlıdır ve şekiller kayar,
// yani ezberlenen koridorlar kalır ama tuşlar değişir.
export function buildLap(lap, t0, fromBar = 0) {
  const s16 = 60 / lapBpm(lap) / 4;
  const steps = [], notes = [], beats = [];
  BARS.slice(fromBar).forEach((bar, bi) => {
    for (let s = 0; s < 16; s++) {
      const t = t0 + (bi * 16 + s) * s16;
      let note = null;
      const cell = s % 2 === 0 && bar.cells[s / 2];
      if (cell) {
        note = { t, lane: cell.lane, midi: cell.midi, shape: (cell.shape + lap) % 3 };
        notes.push(note);
      }
      if (s % 4 === 0) beats.push({ t, down: s === 0, sec: bar.sec.id });
      steps.push({ t, s, s16, bar, note });
    }
  });
  const end = t0 + (BARS.length - fromBar) * 16 * s16;
  return { lap, t0, end, steps, notes, beats, fullStart: t0 - fromBar * 16 * s16 };
}
