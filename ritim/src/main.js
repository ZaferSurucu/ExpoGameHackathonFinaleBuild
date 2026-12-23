import { BARS, buildLap, lapBpm } from './song.js';
import { Synth } from './synth.js';
import { World, LANE_W } from './world.js';

const $ = (id) => document.getElementById(id);
const NAMES = ['küp', 'küre', 'kapsül'];
const APPROACH = 1.9;
const EARLY = 0.07, LATE = 0.08;      // yakalama toleransı (sn)
const LOOKAHEAD = 0.16;               // sesin önden planlanma süresi (sn)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('geon-ritim-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('geon-ritim-' + k, JSON.stringify(v)); } catch { /* depolama kapalı */ } },
};

let world;
try {
  world = new World($('view'));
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
function setLane(i) {
  i = Math.max(0, Math.min(2, i));
  if (i === lane) return;
  sample(); lane = i; sample();
}

/* ---------- oyun ---------- */
let ctx, synth, run = null;
let mode = store.get('mode', 'hard'), offset = store.get('offset', 0), best = store.get('best', 0);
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
  clock = audioNow();
  state = 'play'; deadFor = 0; world.show(true);
  $('menu').hidden = $('paused').hidden = true; $('hud').hidden = false;
  $('msg').textContent = ''; showScore(); paintKeys(); schedule();
  document.activeElement?.blur();
}
function newRun(t0, fromBar) {
  const first = buildLap(0, t0, fromBar);
  first.beats.forEach((b, i) => { b.n = i; });
  return { laps: [first], step: 0, stepLap: 0, live: [], spawn: 0, spawnLap: 0, score: 0, hit: 0, miss: 0 };
}
// Menünün arkasında oyun sessizce kendi kendine oynar.
function demo(fromBar = 6) {
  dropRun(); run = newRun(0, fromBar); clock = 0; state = 'menu'; world.show(true);
}
function dropRun() {
  if (!run) return;
  run.live.forEach((n) => world.free(n));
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
    const p = run.laps.at(-1), l = buildLap(p.lap + 1, p.end, 1), n0 = p.beats.at(-1).n + 1;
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
    const lap = lapAt(run.stepLap), st = lap.steps[run.step];
    if (!st) { run.stepLap++; run.step = 0; continue; }
    if (st.t > until) break;
    // Sekme takıldıysa geçmişte kalan sesleri üst üste yığma.
    if (st.t > ctx.currentTime - 0.05) synth.step(run.bus, st);
    run.step++;
  }
}
setInterval(schedule, 25);

const matches = (n) => n.lane === lane && n.shape === shape;
// Tolerans penceresinde bir an bile doğru koridor ve şekildeysen sayılır.
function sample() {
  if (state !== 'play' || !run) return;
  const now = audioNow() - inputLag;
  for (const n of run.live) if (!n.done && now >= n.t - EARLY && now <= n.t + LATE && matches(n)) n.ok = true;
}

function autopilot() {
  const n = run.live.find((x) => !x.done);
  if (!n || n.t - clock > 0.17) return;
  setLane(n.lane); setShape(n.shape); n.ok = true;
}
function advance(dt) {
  clock += dt;
  if (state === 'menu') autopilot();
  else {
    const err = audioNow() - clock;
    clock += Math.abs(err) > 0.05 ? err : err * 0.12;
  }

  for (;;) {
    const lap = lapAt(run.spawnLap), n = lap.notes[run.spawn];
    if (!n) { run.spawnLap++; run.spawn = 0; continue; }
    if (n.t - clock > APPROACH) break;
    n.mesh = world.take(n.shape); run.live.push(n); run.spawn++;
  }
  sample();
  for (const n of run.live) {
    if (!n.done && n.ok && clock >= n.t) collect(n);
    else if (!n.done && clock > n.t + LATE) { miss(n); if (state === 'dead') return; }
    if (n.done && clock > n.t + 0.15) world.free(n);
  }
  run.live = run.live.filter((n) => !n.done || n.mesh);
}
function collect(n) {
  n.done = true; run.hit++; run.score += 10; world.punch = 0.75;
  world.free(n);
  world.burst((n.lane - 1) * LANE_W, n.shape, 9, false);
  if (state === 'menu') return;
  if (mode === 'hard' && run.score > best) { best = run.score; store.set('best', best); }
  showScore();
}
function miss(n) {
  n.done = true;
  if (state === 'menu') return;
  run.miss++;
  if (n.gain) n.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
  const why = n.lane !== lane && n.shape !== shape ? `${cap(NAMES[n.shape])} gerekiyordu, koridor da yanlıştı`
    : n.shape !== shape ? `${cap(NAMES[n.shape])} gerekiyordu, sen ${NAMES[shape]} oldun`
      : `${cap(NAMES[n.shape])} başka koridordaydı`;
  flash();
  if (mode === 'easy') { say(why, 900); showScore(); return; }
  state = 'dead'; deadFor = 0; run.killed = true;
  synth.kill(run.bus); synth.fail();
  world.burst(world.x, shape, 60, true);
  world.show(false);
  n.mesh?.scale.setScalar(1.5);
  say(why);
}
const cap = (s) => s[0].toLocaleUpperCase('tr') + s.slice(1);

/* ---------- arayüz ---------- */
let sayTimer;
function say(text, ms) {
  clearTimeout(sayTimer); $('msg').textContent = text;
  if (ms) sayTimer = setTimeout(() => { $('msg').textContent = ''; }, ms);
}
function flash() {
  if (calm) return;
  $('flash').animate([{ opacity: 0.5 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' });
}
function showScore() {
  $('score').textContent = run ? run.score : 0;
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
  const f = Math.max(0, Math.min(1, (clock - lap.fullStart) / (lap.end - lap.fullStart)));
  $('bar').style.transform = `scaleX(${f})`;
  const bar = BARS[Math.min(BARS.length - 1, Math.floor(f * BARS.length))];
  const where = `${bar.sec.name}${lap.lap ? `, ${lap.lap + 1}. tur, ${lapBpm(lap.lap)} BPM` : ''}`;
  if (where !== shownWhere) $('where').textContent = shownWhere = where;
}
function setMode(m) {
  mode = m; store.set('mode', m);
  for (const k of ['hard', 'easy']) $(k).setAttribute('aria-pressed', k === m);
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
  $('paused').hidden = $('hud').hidden = true; $('menu').hidden = false; say('');
}
$('go').onclick = () => start();
$('resume').onclick = resume;
$('quit').onclick = toMenu;
$('pauseBtn').onclick = pause;
$('hard').onclick = () => setMode('hard');
$('easy').onclick = () => setMode('easy');
$('offset').oninput = (e) => setOffset(+e.target.value);
document.querySelectorAll('[data-shape]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); atEventTime(e, () => setShape(+b.dataset.shape)); }));
document.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); atEventTime(e, () => setLane(lane + +b.dataset.move)); }));

const KEYS = {
  ArrowLeft: () => setLane(lane - 1), KeyA: () => setLane(lane - 1),
  ArrowRight: () => setLane(lane + 1), KeyD: () => setLane(lane + 1),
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
  if (KEYS[e.code] && !(onControl && e.target.type === 'range')) { e.preventDefault(); atEventTime(e, KEYS[e.code]); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); state === 'pause' && !$('paused').hidden ? resume() : pause(); return; }
  if ((e.code === 'Space' || e.code === 'Enter') && !onControl) {
    e.preventDefault();
    if (state === 'menu') start();
    else if (state === 'dead') start(1);
    else if (state === 'pause') resume();
  }
});
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

/* ---------- döngü ---------- */
function beatsNear(t) {
  const list = [];
  for (const l of run.laps) for (const b of l.beats) if (b.t > t - 0.3 && b.t < t + 3.2) list.push(b);
  const t0 = run.laps[0].t0;           // şarkıdan önceki boş tünel
  for (let i = 1; t0 - i * 0.4 > t - 0.3; i++) list.push({ t: t0 - i * 0.4, n: -i, sec: 'intro' });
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
  if (state === 'dead') { deadFor += dt; if (deadFor > 1.15) start(1); }
  else { advance(dt); if (state === 'play') showProgress(); }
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

setMode(mode); setOffset(offset); paintKeys(); demo();
$('go').disabled = false; $('go').textContent = 'Başla';
requestAnimationFrame(frame);
