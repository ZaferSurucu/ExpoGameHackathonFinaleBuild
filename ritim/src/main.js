import { SONGS, buildLap, lapBpm, laneAt } from './song.js';
import { Synth } from './synth.js';
import { World, LANE_W } from './world.js';

const $ = (id) => document.getElementById(id);
const NAMES = ['küp', 'küre', 'kapsül'];
// Deneme sürümü (deneme.html) "plus" şarkısını, seriyi ve tam vuruşu açar.
const PLUS = document.body.dataset.song === 'plus';
const ARROW_EARLY = 0.14, ARROW_LATE = 0.1;   // oklu şekilde yukarı/aşağıya basma payı (sn)
const WALL_SLACK = 0.12;              // duvar paneline basma payı (sn, iki yana)
const PERFECT = 0.05;                 // tam vuruş aralığı (sn, iki yana)
const SLACK = 0.11;                   // kuyruk koridor değiştirirken tanınan pay (sn)
const LAYERS = [[15, 'Marakas'], [40, 'Arpej'], [80, 'İkinci ses'], [140, 'Koro']];
const LOOKAHEAD = 0.16;               // sesin önden planlanma süresi (sn)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const PREFIX = PLUS ? 'geon-ritim-plus-' : 'geon-ritim-';
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(PREFIX + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch { /* depolama kapalı */ } },
};

// Zor şarkının anahtarları önceki sürümlerle aynı kalır ki rekorlar kaybolmasın.
let songId = PLUS ? store.get('song', 'easy') : 'classic';
if (!SONGS[songId]) songId = 'plus';
let song = SONGS[songId];
const bestKey = () => (songId === 'easy' ? 'best-easy' : 'best');

let world;
try {
  world = new World($('view'));
  world.speed = song.speed;
} catch (e) {
  $('fatal').hidden = false; $('menu').hidden = true;
  throw e;
}
world.setTheme(document.body.dataset.theme);

let lane = 1, shape = 0;
function setShape(i) {
  if (i === shape) return;
  sample(); shape = i; world.morphTo(i);
  sample(); paintKeys();
}
// Kenardayken dışa basmak boşa gitmez: panel varsa zil ve puan, yoksa küçük bir davul sesi.
function move(dir) {
  if (lane + dir >= 0 && lane + dir <= 2) { setLane(lane + dir); return; }
  if (!PLUS || (state !== 'play' && state !== 'menu')) return;
  world.bump = dir * 0.95;
  const now = state === 'menu' ? clock : audioNow() - inputLag;
  const w = wallsNear().find((x) => x.side === dir && !x.hit && Math.abs(now - x.t) <= WALL_SLACK);
  if (w) {
    w.hit = true;
    world.burst(dir * 5.2, shape, 14, true);
  }
  if (state === 'menu') return;
  if (!w) { synth.tap(run.bus, dir); return; }
  const lap = run.laps.find((l) => l.walls.includes(w));
  setGroove(run.wallRow + 1);
  synth.slam(run.bus, dir, w.t, 15 / lapBpm(song, lap.lap), run.wallRow);
  run.walls++; gain(20); keepBest(); showScore();
}
// Panelleri kaçırmadıkça duvar ritmi büyür, kaçırınca yalnız o ek davullar susar.
function setGroove(row) {
  run.wallRow = row;
  if (state !== 'play') return;
  synth.groove = Math.min(3, row);
  $('groove').textContent = row ? `Duvar ritmi ${Math.min(3, row)}/3` : '';
}
function checkWalls() {
  for (const l of run.laps) for (const w of l.walls) {
    if (!w.hit && !w.gone && clock > w.t + WALL_SLACK + 0.05) { w.gone = true; if (run.wallRow) setGroove(0); }
  }
}
const wallsNear = () => run.laps.flatMap((l) => l.walls.filter((w) => !w.hit && w.t > clock - 0.25 && w.t < clock + song.approach));
function setLane(i) {
  i = Math.max(0, Math.min(2, i));
  if (i === lane) return;
  sample(); lane = i; sample();
}

/* ---------- oyun ---------- */
let ctx, synth, run = null;
let mode = store.get('mode', 'hard'), offset = store.get('offset', 0), best = store.get(bestKey(), 0);
let state = 'menu';          // menu (kendi kendine oynar) | play | pause | dead
let clock = 0, deadFor = 0;

function start(fromBar = 0) {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    synth = new Synth(ctx);
  }
  ctx.resume();
  dropRun();
  const t0 = ctx.currentTime + 0.15;
  run = newRun(t0, fromBar); run.bus = synth.createBus();
  if (PLUS) { run.last = 0; run.full = fromBar <= 1; $('result').hidden = true; }
  clock = audioNow();
  state = 'play'; deadFor = 0; world.show(true);
  $('menu').hidden = $('paused').hidden = true; $('hud').hidden = false;
  say(''); setStreak(0); showLives();
  if (PLUS) { $('perfect').textContent = ''; shownScore = 0; setGroove(0); paintRank(); $('mark').getAnimations().forEach((a) => a.cancel()); $('rr').classList.remove('beaten'); }
  showScore(); paintKeys(); schedule();
  document.activeElement?.blur();
}
function newRun(t0, fromBar) {
  const first = buildLap(song, 0, t0, fromBar);
  first.beats.forEach((b, i) => { b.n = i; });
  return { laps: [first], step: 0, stepLap: 0, live: [], spawn: 0, spawnLap: 0, score: 0, hit: 0, miss: 0, streak: 0, level: 0, perfect: 0, walls: 0, wallRow: 0, rank: 0, lift: null, target: best, last: Infinity, dropped: 0, from: { hit: 0, miss: 0, perfect: 0, dropped: 0 } };
}
// Menünün arkasında oyun sessizce kendi kendine oynar.
function demo(fromBar = 6) {
  dropRun(); run = newRun(0, fromBar); clock = 0; state = 'menu'; world.show(true); world.setRank(null);
}
function dropRun() {
  if (!run) return;
  run.live.forEach((n) => { world.free(n); world.dropTail(n); });
  world.clearWalls();
  if (run.bus && !run.killed) { run.killed = true; synth.kill(run.bus); }
  run = null;
}
// Oyuncunun o anda DUYDUĞU an; hoparlör gecikmesi düşülür. Tarayıcının bildirdiği
// gecikme duraklatmada sıçradığı için yalnız oyun akarken, yumuşatılarak izlenir.
let latency = 0;
const audioNow = () => ctx.currentTime - latency - offset / 1000;
function trackLatency() {
  const l = Math.min(0.4, ctx.outputLatency || ctx.baseLatency || 0);
  latency += (l - latency) * 0.04;
}
// Tuşun basıldığı an ile işlendiği an arasındaki fark (sn).
let inputLag = 0;
function atEventTime(e, fn) {
  inputLag = Math.max(0, Math.min(0.25, (performance.now() - e.timeStamp) / 1000));
  fn(); inputLag = 0;
}

function lapAt(i) {
  while (run.laps.length <= i) {
    const p = run.laps.at(-1), l = buildLap(song, p.lap + 1, p.end, 1), n0 = p.beats.at(-1).n + 1;
    l.beats.forEach((b, k) => { b.n = n0 + k; });
    run.laps.push(l);
  }
  return run.laps[i];
}
function schedule() {
  if (state !== 'play' || !run) return;
  trackLatency();
  const until = ctx.currentTime + LOOKAHEAD;
  for (;;) {
    if (run.stepLap > run.last) break;
    const lap = lapAt(run.stepLap), st = lap.steps[run.step];
    if (!st) { run.stepLap++; run.step = 0; continue; }
    if (st.t > until) break;
    // Sekme takıldıysa geçmişte kalan sesleri üst üste yığma.
    const up = run.lift && !run.lift.heard && st.t >= run.lift.t - 1e-3;
    if (up) { run.lift.heard = true; if (run.rank < TOP) synth.lift(); }
    if (st.t > ctx.currentTime - 0.05) synth.step(run.bus, st, run.level);
    if (up) synth.rise(run.bus, st.t, st.s16, run.rank + 1);
    if (PLUS && isFinale(st)) synth.finale(run.bus, st.t, st.s16);
    run.step++;
  }
}
setInterval(schedule, 25);

const matches = (n) => n.lane === lane && n.shape === shape;
// Tolerans penceresinde bir an bile doğru koridor ve şekildeysen sayılır.
function sample() {
  if (state !== 'play' || !run) return;
  const now = audioNow() - inputLag;
  for (const n of run.live) if (!n.done && now >= n.t - song.early && now <= n.t + lateBy(n) && matches(n)) n.ok = true;
}

// Tuşa vuruş anında basmak "tam" sayılır. Şekil zaten doğruysa aynı tuşa basmak da olur,
// ama art arda tuşlamak saymaz.
const lastPress = {};
function pressed(key) {
  if (!PLUS || state !== 'play') return;
  const now = audioNow() - inputLag, spam = now - (lastPress[key] ?? -9) < 0.15;
  lastPress[key] = now;
  if (spam) return;
  const n = run.live.find((x) => Math.abs(now - x.t) <= PERFECT && !x.perfect && !x.missed && (x.done || matches(x)));
  if (!n) return;
  n.perfect = true; synth.spark(run.bus, n.t, n.midi);
  if (n.done) perfect();
}
function perfect() {
  run.perfect++; gain(10); world.perfect = 1;
  $('perfect').textContent = `Tam vuruş ${run.perfect}`;
  if (!calm) $('perfect').animate([{ scale: 1.25 }, { scale: 1 }], 180);
  showScore();
}
function setStreak(v) {
  run.streak = v;
  const level = PLUS ? LAYERS.filter(([n]) => v >= n).length : 0;
  if (!PLUS) return;
  if (level > run.level) say(`+ ${LAYERS[level - 1][1]}`, 900, true);
  run.level = level;
  $('streak').textContent = `Seri ${v}`;
  [...$('layers').children].forEach((e, i) => e.classList.toggle('on', i < level));
}

function pressArrow(dir) {
  if (!PLUS) return;
  world.leap(dir);
  if (state !== 'play') return;
  const now = audioNow() - inputLag;
  const n = run.live.find((x) => x.arrow === dir && !x.done && now >= x.t - ARROW_EARLY && now <= x.t + lateBy(x));
  if (n) n.arrowOk = true;
}
const lateBy = (n) => Math.max(song.late, n.arrow ? ARROW_LATE : 0);

function autopilot() {
  const w = wallsNear().find((x) => clock >= x.t && (x.side + 1) === lane);
  if (w) move(w.side);
  const h = run.live.find((x) => x.held);
  if (h) setLane(laneAt(h, clock + 0.05));
  const n = run.live.find((x) => !x.done);
  if (!n || n.t - clock > 0.17) return;
  setLane(n.lane); setShape(n.shape); n.ok = n.arrowOk = true;
}
function advance(dt) {
  clock += dt;
  if (state === 'menu') autopilot();
  else {
    const err = audioNow() - clock;
    clock += Math.abs(err) > 0.05 ? err : err * 0.12;
  }

  for (;;) {
    if (run.spawnLap > run.last) break;
    const lap = lapAt(run.spawnLap), n = lap.notes[run.spawn];
    if (!n) { run.spawnLap++; run.spawn = 0; continue; }
    if (n.t - clock > song.approach) break;
    world.spawn(n); run.live.push(n); run.spawn++;
  }
  sample();
  for (const n of run.live) {
    if (!n.done && n.ok && (!n.arrow || n.arrowOk) && clock >= n.t) collect(n);
    else if (!n.done && clock > n.t + lateBy(n)) { miss(n); if (state === 'dead') return; }
    if (n.held) follow(n, dt);
    if (state === 'dead') return;
    if (n.done && clock > n.t + 0.15) world.free(n);
    if (n.tail && (n.missed || clock > n.end)) world.dropTail(n);
  }
  run.live = run.live.filter((n) => !n.done || n.tail || clock < n.t + 0.15);
}
// Uzun nota: kuyruk bitene kadar şekli koru, kuyrukla birlikte koridor değiştir.
function follow(n, dt) {
  if (clock >= n.end - 0.1) { n.held = false; return; }
  const ok = shape === n.shape && [-SLACK, 0, SLACK].some((d) => laneAt(n, clock + d) === lane);
  n.bad = ok ? 0 : (n.bad || 0) + dt;
  if (n.bad > 0.1) { n.held = false; miss(n, true); return; }
  if (n.ticks.length && clock >= n.ticks[0]) {
    n.ticks.shift(); world.punch = 0.4; world.burst(world.x, n.shape, 3, false);
    if (state === 'play') { gain(10); keepBest(); showScore(); }
  }
}
function keepBest() {
  if (PLUS && mode === 'hard' && !run.beaten && run.target > 0 && run.score > run.target) {
    run.beaten = true; say('Yeni rekor!', 1200, true); world.wave(0xffc83d);
    $('rr').classList.add('beaten');
  }
  if (mode === 'hard' && run.score > best) { best = run.score; store.set(bestKey(), best); }
}
function collect(n) {
  n.done = true; run.hit++; gain(10); world.punch = 0.75;
  world.free(n); n.held = n.end > n.t;
  world.burst((n.lane - 1) * LANE_W, n.shape, 9, false);
  if (state === 'menu') { if (n.arrow) world.leap(n.arrow); return; }
  setStreak(run.streak + 1);
  if (n.perfect) perfect();
  keepBest(); showScore();
}
function miss(n, dropped) {
  n.done = n.missed = true;
  if (state === 'menu') return;
  run.miss++; if (dropped) run.dropped++;
  setStreak(0);
  if (n.gain) n.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
  const why = dropped ? (n.shape !== shape ? 'Kuyruk bitmeden şekil değiştirdin' : 'Kuyruğun koridorundan çıktın')
    : n.ok ? `${n.arrow > 0 ? 'Yukarı' : 'Aşağı'} oka basman gerekiyordu`
    : n.lane !== lane && n.shape !== shape ? `${cap(NAMES[n.shape])} gerekiyordu, koridor da yanlıştı`
    : n.shape !== shape ? `${cap(NAMES[n.shape])} gerekiyordu, sen ${NAMES[shape]} oldun`
      : `${cap(NAMES[n.shape])} başka koridordaydı`;
  flash();
  if (mode === 'easy') { say(why, 900); showScore(); return; }
  showLives();
  if (run.miss < song.lives) { say(why, 900); showScore(); return; }
  state = 'dead'; deadFor = 0; run.killed = true;
  synth.kill(run.bus); synth.fail();
  world.burst(world.x, shape, 60, true);
  world.show(false);
  world.reveal(n);
  say(PLUS ? `${why}\n${reached()}` : why);
}
const cap = (s) => s[0].toLocaleUpperCase('tr') + s.slice(1);

/* ---------- şarkının sonu ---------- */
// Şarkı bir turda biter. Yüzdenin 80'i yakalanan şekillerden, 20'si tam vuruşlardan gelir.
const GRADES = [['S', 95, 45], ['A', 88, 150], ['B', 80, 200], ['C', 65, 280], ['D', 0, 0]];
const isFinale = (st) => st.bar.sec.id === 'end' && st.bar.i === 1 && st.s === 0;
const finaleTime = () => run.laps[run.last].steps.find(isFinale).t;
const lapPart = (lap) => Math.max(0, Math.min(1, (clock - lap.fullStart) / (lap.end - lap.fullStart)));
const counts = () => ({ hit: run.hit, miss: run.miss, perfect: run.perfect, dropped: run.dropped });
function reached() {
  const lap = run.laps[run.last], far = Math.floor(lapPart(lap) * 100), key = `far-${songId}`;
  if (lap.lap) return `${lap.lap + 1}. tur, %${far}`;
  const before = store.get(key, 0);
  if (far > before) store.set(key, far);
  return `%${far} tamamlandı${before && far > before ? ', en uzağa geldin' : ''}`;
}
function finish() {
  state = 'end'; say(''); setGroove(0);
  const lap = run.laps[run.last], a = run.from, total = lap.notes.length;
  const caught = run.hit - a.hit - (run.dropped - a.dropped), perfects = run.perfect - a.perfect;
  const pct = Math.floor((caught * 80 + perfects * 20) / total), [grade, , hue] = GRADES.find((g) => pct >= g[1]);
  const key = `end-${songId}`, old = store.get(key, null), counted = mode === 'hard' && run.full;
  if (counted) { store.set(`far-${songId}`, 100); if (!old || pct > old.pct) store.set(key, { pct, grade }); }
  $('resTitle').textContent = lap.lap ? `${lap.lap + 1}. tur bitti` : 'Şarkı bitti';
  $('grade').textContent = grade; $('grade').style.color = `hsl(${hue} 95% ${lightInk() ? 66 : 36}%)`;
  $('pct').textContent = `%${pct}`;
  $('resNote').textContent = !counted ? 'Antrenman, rekora sayılmaz' : old && pct > old.pct ? `Yeni en iyi, önceki %${old.pct}` : old ? `En iyi: ${old.grade}, %${old.pct}` : 'İlk bitirişin';
  $('resHit').textContent = `${caught}/${total}`; $('resPerfect').textContent = `${perfects}/${total}`; $('resScore').textContent = run.score;
  $('again').textContent = lap.lap ? 'Baştan oyna' : 'Tekrar oyna';
  $('next').firstChild.textContent = `${lap.lap + 2}. tura geç`; $('next').lastChild.textContent = `${lapBpm(song, lap.lap + 1)} BPM, puanın devam eder`;
  $('hud').hidden = true; $('result').hidden = false; $('result').scrollTop = 0;
  if (!calm) $('grade').animate([{ opacity: 0, scale: 2.2 }, { opacity: 1, scale: 0.92, offset: 0.7 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
  showEnds();
}
// Aynı puan, can ve seriyle bir sonraki, daha hızlı tura geçer.
function nextLap() {
  if (state !== 'end') return;
  const p = run.laps[run.last], l = buildLap(song, p.lap + 1, ctx.currentTime + 0.15, 1), n0 = p.beats.at(-1).n + 1;
  l.beats.forEach((b, k) => { b.n = n0 + k; });
  run.live.forEach((n) => { world.free(n); world.dropTail(n); }); world.clearWalls();
  Object.assign(run, { laps: [l], last: 0, step: 0, stepLap: 0, spawn: 0, spawnLap: 0, live: [], lift: null, full: true, from: counts() });
  clock = audioNow(); state = 'play';
  $('result').hidden = true; $('hud').hidden = false;
  document.activeElement?.blur(); schedule();
}
const again = () => start(mode === 'easy' && section ? section : 1);
// Menüdeki şarkı düğmelerinde en iyi sonuç görünür.
function showEnds() {
  document.querySelectorAll('[data-pick]').forEach((b) => {
    const end = store.get(`end-${b.dataset.pick}`, null), far = store.get(`far-${b.dataset.pick}`, 0);
    b.lastElementChild.textContent = end ? `En iyi: ${end.grade}, %${end.pct}` : far ? `En uzak: %${far}` : 'Henüz bitmedi';
  });
}

/* ---------- puan ---------- */
// Puan sınırları geçildikçe kademe atlanır. Sınır geçilince sıradaki ölçünün başında puan kısa süre
// ekranda belirir, yol yeni renge döner ve bütün şarkı yarım ses yükselir.
const RANKS = [['Uyanış', 200], ['Kıvılcım', 165], ['Işık', 95], ['Alev', 42], ['Yıldız', 18], ['Kuyruklu yıldız', 345], ['Nova', 305], ['Süpernova', 265]];
const TOP = RANKS.length - 1;
const RANK_AT = [0, 3, 7, 12, 20, 28, 40, 56];        // song.rank / 3 ile çarpılır
// Son kademeden sonra sınırlar eşit aralıkla sürer; renk döner, ton artık yükselmez.
const rankFloor = (i) => (song.rank / 3) * (i <= TOP ? RANK_AT[i] : RANK_AT[TOP] + (i - TOP) * 20);
const rankName = (i) => RANKS[Math.min(i, TOP)][0];
const rankHue = (i) => RANKS[i <= TOP ? i : 1 + ((i - 1) % TOP)][1];
// Koyu zeminli temada açık, açık zeminli temada koyu ton okunur.
const lightInk = () => { const n = parseInt(world.theme.css.ink.slice(1), 16); return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 128; };
const rankColor = (i) => `hsl(${rankHue(i)} 95% ${lightInk() ? 66 : 36}%)`;
let shownScore = 0;

function gain(points) {
  run.score += points;
  if (!PLUS || state === 'menu') return;
  if (!run.lift && run.score >= rankFloor(run.rank + 1)) planRankUp();
}
// Uzun nota çalarken ton değişmesin diye, içinden nota geçmeyen ilk ölçü başı seçilir.
function planRankUp() {
  const from = ctx.currentTime + LOOKAHEAD + 0.05;
  for (let i = run.stepLap; ; i++) {
    if (i > run.last) { run.lift = { t: clock, heard: true }; return; }   // şarkı bitiyor, beklenecek ölçü kalmadı
    const { steps, notes } = lapAt(i);
    const st = steps.find((x) => x.s === 0 && x.t > from && !notes.some((n) => n.t < x.t - 1e-3 && n.end > x.t + 1e-3));
    if (!st) continue;
    run.lift = { t: st.t };
    const now = ctx.currentTime;
    if (st.t - now > 0.3) synth.riser(run.bus, now, st.t - now);
    return;
  }
}
function rankUp() {
  run.lift = null; run.rank++;
  paintRank(); say(''); world.levelUp(rankHue(run.rank));
  const box = $('mark');
  box.firstElementChild.textContent = rankFloor(run.rank); box.lastElementChild.textContent = rankName(run.rank);
  box.getAnimations().forEach((a) => a.cancel());
  const still = { opacity: 1, scale: 1 };
  box.animate([{ opacity: 0, scale: calm ? 1 : 1.5 }, { ...still, offset: 0.14 }, { ...still, offset: 0.75 }, { opacity: 0, scale: 1 }], { duration: 1300, easing: 'ease-out' });
  if (calm) return;
  $('l').animate([{ scale: 1.32 }, { scale: 0.96 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
}
function paintRank() {
  $('hud').style.setProperty('--rank', rankColor(run.rank));
  $('rankName').textContent = rankName(run.rank);
  world.setRank(run.rank ? rankHue(run.rank) : null);
}
// Sayı hedefe doğru akarak artar, altındaki çubuk sonraki kademeye kalan yolu gösterir.
function rollScore(dt) {
  if (!PLUS || !run) return;
  shownScore = Math.min(run.score, shownScore + Math.max(1, (run.score - shownScore) * Math.min(1, dt * 11)));
  $('score').textContent = Math.round(shownScore);
  const a = rankFloor(run.rank), b = rankFloor(run.rank + 1);
  $('rankFill').style.transform = `scaleX(${Math.max(0, Math.min(1, (shownScore - a) / (b - a)))})`;
}

/* ---------- arayüz ---------- */
let sayTimer;
// Puan ekrandayken önemsiz (soft) yazılar beklemez, atlanır; hata yazısı ise puanın yerini alır.
function say(text, ms, soft) {
  const mark = $('mark')?.getAnimations() ?? [];
  if (soft && mark.length) return;
  if (text) mark.forEach((a) => a.cancel());
  clearTimeout(sayTimer); $('msg').textContent = text;
  if (ms) sayTimer = setTimeout(() => { $('msg').textContent = ''; }, ms);
}
function flash() {
  if (calm) return;
  $('flash').animate([{ opacity: 0.5 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' });
}
function showLives() {
  if (!$('lives')) return;
  const left = mode === 'hard' && song.lives > 1 ? Math.max(0, song.lives - (run?.miss ?? 0)) : 0;
  $('lives').hidden = mode !== 'hard' || song.lives < 2;
  $('lives').textContent = `Can ${'●'.repeat(left)}${'○'.repeat(song.lives - left)}`;
}
function showScore() {
  if (!PLUS) $('score').textContent = run ? run.score : 0;
  $('best').textContent = mode === 'hard' ? best : `${run ? run.miss : 0} hata`;
  $('bestLabel').textContent = mode === 'hard' ? 'Rekor' : 'Antrenman';
}
function paintKeys() {
  document.querySelectorAll('[data-shape]').forEach((b) => b.classList.toggle('on', +b.dataset.shape === shape));
}
let shownWhere = '';
function showProgress() {
  let lap = run.laps[0];
  for (const l of run.laps) if (clock >= l.t0) lap = l;
  const f = lapPart(lap);
  $('bar').style.transform = `scaleX(${f})`;
  const bar = song.bars[Math.min(song.bars.length - 1, Math.floor(f * song.bars.length))];
  const where = `${bar.sec.name}${lap.lap ? `, ${lap.lap + 1}. tur, ${lapBpm(song, lap.lap)} BPM` : ''}`;
  if (where !== shownWhere) $('where').textContent = shownWhere = where;
}
function setMode(m) {
  mode = m; store.set('mode', m);
  for (const k of ['hard', 'easy']) $(k).setAttribute('aria-pressed', k === m);
  if ($('sections')) $('sections').hidden = m !== 'easy';
  showScore();
}
function setOffset(v) {
  offset = Math.max(-200, Math.min(300, v)); store.set('offset', offset);
  $('offset').value = offset; $('offsetOut').textContent = `${offset} ms`;
}
function pause() {
  clearTimeout(countdown);
  if (state === 'pause') { say(''); $('paused').hidden = false; }
  if (state !== 'play') return;
  say(''); state = 'pause'; ctx.suspend(); $('paused').hidden = false;
}
// Geri sayım: hızlı akışın ortasına hazırlıksız dönülmesin.
let countdown;
function resume() {
  if (state !== 'pause' || $('paused').hidden) return;
  $('paused').hidden = true;
  let n = 3;
  const tick = () => {
    if (n > 0) { say(String(n--)); countdown = setTimeout(tick, 550); return; }
    say(''); ctx.resume().then(() => { state = 'play'; schedule(); });
  };
  tick();
}
function toMenu() {
  ctx.resume(); demo();
  if (PLUS) { $('result').hidden = true; showEnds(); }
  $('paused').hidden = $('hud').hidden = true; $('menu').hidden = false; say('');
}
// Antrenmanda istenen bölümden başlanır.
let section = 0;
const begin = () => start(mode === 'easy' ? section : 0);
function listSections() {
  if (!$('sections')) return;
  section = 0;
  const items = [['Baştan', 0], ...song.starts.map((id) => { const i = song.bars.findIndex((b) => b.sec.id === id); return [song.bars[i].sec.name, i]; })];
  $('sections').replaceChildren(...items.map(([name, from]) => {
    const b = document.createElement('button');
    b.textContent = name; b.setAttribute('aria-pressed', from === 0);
    b.onclick = () => { section = from; for (const o of $('sections').children) o.setAttribute('aria-pressed', o === b); };
    return b;
  }));
}
function setSong(id) {
  songId = id; song = SONGS[id]; store.set('song', id); best = store.get(bestKey(), 0);
  world.speed = song.speed;
  document.querySelectorAll('[data-pick]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pick === id));
  $('hard').firstChild.textContent = song.lives > 1 ? `${song.lives} can` : 'Tek can';
  $('hard').lastChild.textContent = song.lives > 1 ? `${song.lives}. hatada baştan` : 'Bir hata, baştan';
  listSections(); showScore(); demo();
}
document.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => setSong(b.dataset.pick); });
$('go').onclick = begin;
$('resume').onclick = resume;
$('quit').onclick = toMenu;
$('pauseBtn').onclick = pause;
if (PLUS) { $('again').onclick = again; $('next').onclick = nextLap; $('resMenu').onclick = toMenu; showEnds(); }
$('hard').onclick = () => setMode('hard');
$('easy').onclick = () => setMode('easy');
$('offset').oninput = (e) => setOffset(+e.target.value);
document.querySelectorAll('[data-shape]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); atEventTime(e, () => { setShape(+b.dataset.shape); pressed('s' + b.dataset.shape); }); }));
document.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); atEventTime(e, () => { move(+b.dataset.move); pressed('m' + b.dataset.move); }); }));

document.querySelectorAll('[data-arrow]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); atEventTime(e, () => { pressArrow(+b.dataset.arrow); pressed('a' + b.dataset.arrow); }); }));

const KEYS = {
  ArrowUp: () => pressArrow(1), KeyW: () => pressArrow(1), ArrowDown: () => pressArrow(-1), KeyS: () => pressArrow(-1),
  ArrowLeft: () => move(-1), KeyA: () => move(-1),
  ArrowRight: () => move(1), KeyD: () => move(1),
  Digit1: () => setShape(0), Numpad1: () => setShape(0), KeyJ: () => setShape(0),
  Digit2: () => setShape(1), Numpad2: () => setShape(1), KeyK: () => setShape(1),
  Digit3: () => setShape(2), Numpad3: () => setShape(2), KeyL: () => setShape(2),
};
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const onControl = e.target.closest?.('button, input');
  if (state === 'menu') {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (d && game.onMenuArrow && e.target.type !== 'range') { e.preventDefault(); game.onMenuArrow(d); }
    if (KEYS[e.code] || game.hold) return;
  }
  if (KEYS[e.code] && !(onControl && e.target.type === 'range')) { e.preventDefault(); atEventTime(e, () => { KEYS[e.code](); pressed(e.code); }); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (state === 'end') toMenu(); else state === 'pause' && !$('paused').hidden ? resume() : pause(); return; }
  if ((e.code === 'Space' || e.code === 'Enter') && !onControl) {
    e.preventDefault();
    if (state === 'menu') begin();
    else if (state === 'dead') start(1);
    else if (state === 'end') again();
    else if (state === 'pause') resume();
  }
});
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

/* ---------- döngü ---------- */
function beatsNear(t) {
  const list = [];
  for (const l of run.laps) for (const b of l.beats) if (b.t > t - 0.3 && b.t < t + 3.2) list.push(b);
  const gap = 60 / song.bpm, t0 = run.laps[0].t0;           // şarkıdan önceki ve sonraki boş tünel
  for (let i = 1; t0 - i * gap > t - 0.3; i++) list.push({ t: t0 - i * gap, n: -i, sec: 'intro' });
  const tail = run.laps[run.last];
  if (tail) for (let i = 0, n = tail.beats.at(-1).n + 1; tail.end + i * gap < t + 3.2; i++) if (tail.end + i * gap > t - 0.3) list.push({ t: tail.end + i * gap, n: n + i, sec: 'end' });
  return list;
}
let prev = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, now - prev) / 1000;
  prev = now;
  if (state === 'pause' || game.hold) return;
  tick(Math.min(raw, 0.05));
  world.watchSpeed(raw);
}
function tick(dt) {
  if (state === 'end') clock += dt;
  else if (state === 'dead') { deadFor += dt; if (deadFor > 1.15) start(1); }
  else { advance(dt); if (state === 'play') { showProgress(); if (run.lift && clock >= run.lift.t) rankUp(); rollScore(dt); if (PLUS) { checkWalls(); if (clock >= finaleTime()) finish(); } } }
  if (PLUS) world.drawWalls(wallsNear(), clock);
  world.update(dt, lane);
  world.draw(clock, beatsNear(clock), run.live);
}

export const game = {
  hold: false, world, start, demo, tick, audioNow: () => audioNow(),
  onMenuArrow: null,
  get run() { return run; }, get state() { return state; }, get clock() { return clock; },
  get lane() { return lane; }, get shape() { return shape; },
  // Şekiller temaya ait olduğundan havuz boşaltılmadan tema değişmez.
  setTheme(id) { dropRun(); world.setTheme(id); demo(); },
};
window.geon = game;

setMode(mode); setOffset(offset); paintKeys(); PLUS ? setSong(songId) : demo();
$('go').disabled = false; $('go').textContent = 'Başla';
requestAnimationFrame(frame);
