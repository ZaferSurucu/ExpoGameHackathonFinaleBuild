import * as THREE from 'three';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { BARS, buildLap, lapBpm } from './song.js';
import { Synth } from './synth.js';

const $ = (id) => document.getElementById(id);
const NAMES = ['küp', 'küre', 'kapsül'];
const COLORS = [0xff4fe0, 0xf2f53a, 0x4a6bff].map((c) => new THREE.Color(c));
const LANE_W = 3, SPEED = 42, APPROACH = 1.9;
const EARLY = 0.07, LATE = 0.08;      // yakalama toleransı (sn)
const LOOKAHEAD = 0.16;               // sesin önden planlanma süresi (sn)
const RING_HUE = { intro: 0.5, a1: 0.5, a2: 0.45, build: 0.08, drop: 0.36, brk: 0.55, c: 0.07, drop2: 0.0, end: 0.5 };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('geon-ritim-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('geon-ritim-' + k, JSON.stringify(v)); } catch { /* depolama kapalı */ } },
};

/* ---------- sahne ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  $('fatal').hidden = false; $('menu').hidden = true;
  throw e;
}
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040207);
scene.fog = new THREE.Fog(0x040207, 45, 125);
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 200);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.5, 0.25);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let quality = Math.min(devicePixelRatio || 1, 1.5);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(quality); renderer.setSize(w, h, false);
  composer.setPixelRatio(quality); composer.setSize(w, h);
  camera.aspect = w / h;
  // Dar ekranda da üç koridor görünsün.
  camera.fov = camera.aspect < 1 ? 62 + (1 - camera.aspect) * 42 : 62;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

scene.add(new THREE.AmbientLight(0xffffff, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-3, 8, 7); scene.add(sun);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W * 3, 150), new THREE.MeshBasicMaterial({ color: 0x0b0409 }));
floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.02, -65); scene.add(floor);
for (let i = 0; i < 4; i++) {
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.04, 150), new THREE.MeshBasicMaterial({ color: 0xe0203f }));
  l.position.set((i - 1.5) * LANE_W, 0, -65); scene.add(l);
}
const laneGlow = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W - 0.2, 60),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, depthWrite: false }));
laneGlow.rotation.x = -Math.PI / 2; laneGlow.position.set(0, 0.01, -26); scene.add(laneGlow);

/* Üç şekil aynı köşe sayısına sahip, bu yüzden biri diğerine akabiliyor. */
const SEG = 14;
const targets = (() => {
  const box = new THREE.BoxGeometry(1.5, 1.5, 1.5, SEG, SEG, SEG);
  const p = box.attributes.position.array, n = box.attributes.normal.array;
  const sp = new Float32Array(p.length), sn = new Float32Array(p.length), cp = new Float32Array(p.length);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.length; i += 3) {
    v.fromArray(p, i).normalize(); v.toArray(sn, i);
    v.clone().multiplyScalar(0.92).toArray(sp, i);
    v.multiplyScalar(0.66);
    v.y += Math.sign(Math.round(v.y * 1e4)) * 0.5;
    v.toArray(cp, i);
  }
  return { index: box.index, list: [[p, n], [sp, sn], [cp, sn]] };
})();
function shapeGeometry(i) {
  const g = new THREE.BufferGeometry();
  g.setIndex(targets.index);
  g.setAttribute('position', new THREE.BufferAttribute(targets.list[i][0].slice(), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(targets.list[i][1].slice(), 3));
  return g;
}
const shapeMaterial = (c) => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.42 });
const geos = [0, 1, 2].map(shapeGeometry), mats = COLORS.map(shapeMaterial);

/* oyuncu */
const player = new THREE.Mesh(shapeGeometry(0), shapeMaterial(COLORS[0]));
scene.add(player);
const halo = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.24, 40),
  new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }));
halo.rotation.x = -Math.PI / 2; halo.position.y = 0.04; scene.add(halo);
const morph = { from: targets.list[0].map((a) => a.slice()), k: 1 };
let lane = 1, shape = 0, punch = 0;

function setShape(i) {
  if (i === shape) return;
  sample();
  const { position, normal } = player.geometry.attributes;
  morph.from[0].set(position.array); morph.from[1].set(normal.array);
  morph.k = 0; shape = i; punch = 1;
  sample(); paintKeys();
}
function setLane(i) {
  i = Math.max(0, Math.min(2, i));
  if (i === lane) return;
  sample(); lane = i; sample();
}
function updatePlayer(dt) {
  if (morph.k < 1) {
    morph.k = Math.min(1, morph.k + dt / 0.075);
    const k = 1 - (1 - morph.k) ** 2, to = targets.list[shape];
    const a = player.geometry.attributes;
    for (const [attr, from, dst] of [[a.position, morph.from[0], to[0]], [a.normal, morph.from[1], to[1]]]) {
      for (let i = 0; i < dst.length; i++) attr.array[i] = from[i] + (dst[i] - from[i]) * k;
      attr.needsUpdate = true;
    }
  }
  const ease = 1 - Math.exp(-dt * 28);
  player.material.color.lerp(COLORS[shape], ease);
  player.material.emissive.copy(player.material.color);
  halo.material.color.copy(player.material.color);
  laneGlow.material.color.copy(player.material.color);
  const x = (lane - 1) * LANE_W, dx = x - player.position.x;
  player.position.x += dx * ease;
  player.rotation.z = -dx * 0.13;
  punch *= Math.exp(-dt * 13);
  player.scale.set(1 + punch * 0.28, 1 - punch * 0.16, 1 + punch * 0.28);
  player.position.y = 1.2;
  halo.position.x = player.position.x; halo.scale.setScalar(1 + punch * 0.5);
  laneGlow.position.x += (x - laneGlow.position.x) * ease;
}

/* Halkalar vuruşlara bağlı: her halka oyuncuya tam vuruş anında ulaşır. */
const ringGeo = new THREE.TorusGeometry(10.5, 0.07, 6, 30);
const rings = Array.from({ length: 20 }, () => {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const bar = new THREE.Mesh(new THREE.BoxGeometry(LANE_W * 3, 0.02, 0.1), new THREE.MeshBasicMaterial({ color: 0x55152a }));
  bar.position.y = -1.5; m.add(bar);
  m.position.y = 1.5; m.visible = false; scene.add(m);
  return m;
});

/* Parçalar yalnızca dışa ve hızla arkaya gider, sıradaki şekli kapatmaz. */
const BITS = 220;
const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), new THREE.MeshBasicMaterial(), BITS);
bits.frustumCulled = false; scene.add(bits);
const bit = Array.from({ length: BITS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }));
let bitAt = 0;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(), SC = new THREE.Vector3();
for (let i = 0; i < BITS; i++) { bits.setMatrixAt(i, M.makeScale(0, 0, 0)); bits.setColorAt(i, COLORS[0]); }
function burst(x, color, count, wild) {
  for (let i = 0; i < count; i++) {
    const b = bit[bitAt], side = Math.random() < 0.5 ? -1 : 1;
    b.life = b.max = 0.3 + Math.random() * 0.25;
    b.p.set(x + side * 0.7, 1.2 + Math.random() * 0.6, 0.4);
    b.v.set(side * (5 + Math.random() * 13), wild ? Math.random() * 14 : 1 + Math.random() * 5, wild ? Math.random() * 6 : 8 + Math.random() * 12);
    bits.setColorAt(bitAt, color);
    bitAt = (bitAt + 1) % BITS;
  }
  bits.instanceColor.needsUpdate = true;
}
function updateBits(dt) {
  bit.forEach((b, i) => {
    if (b.life <= 0) return;
    b.life -= dt; b.p.addScaledVector(b.v, dt); b.v.y -= 16 * dt;
    const s = Math.max(0, b.life / b.max);
    bits.setMatrixAt(i, M.compose(b.p, Q.setFromEuler(E3.set(b.life * 14, b.life * 9, i)), SC.setScalar(s)));
  });
  bits.instanceMatrix.needsUpdate = true;
}

/* şekil havuzu */
const pool = [[], [], []];
function takeMesh(i) {
  const m = pool[i].pop() || new THREE.Mesh(geos[i], mats[i]);
  scene.add(m); return m;
}
function freeMesh(n) {
  if (!n.mesh) return;
  scene.remove(n.mesh); pool[n.shape].push(n.mesh); n.mesh = null;
}

/* ---------- oyun ---------- */
let ctx, synth, run = null;
let mode = store.get('mode', 'hard'), offset = store.get('offset', 0), best = store.get('best', 0);
let state = 'menu';          // menu | play | pause | dead
let clock = 0, deadFor = 0, idle = 0;

function start(fromBar = 0) {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    synth = new Synth(ctx);
  }
  ctx.resume();
  dropRun();
  const t0 = ctx.currentTime + 0.15;
  run = { bus: synth.createBus(), laps: [buildLap(0, t0, fromBar)], step: 0, stepLap: 0, live: [], spawn: 0, spawnLap: 0, score: 0, hit: 0, miss: 0, lap: 0 };
  clock = audioNow();
  state = 'play'; deadFor = 0; player.visible = halo.visible = true;
  $('menu').hidden = $('paused').hidden = true; $('hud').hidden = false;
  $('msg').textContent = ''; showScore(); paintKeys(); schedule();
  document.activeElement?.blur();
}
function dropRun() {
  if (!run) return;
  run.live.forEach(freeMesh);
  if (!run.killed) { run.killed = true; synth.kill(run.bus); }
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
  while (run.laps.length <= i) { const p = run.laps.at(-1); run.laps.push(buildLap(p.lap + 1, p.end, 1)); }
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

function advance(dt) {
  const real = audioNow();
  clock += dt;
  const err = real - clock;
  clock += Math.abs(err) > 0.05 ? err : err * 0.12;

  for (;;) {
    const lap = lapAt(run.spawnLap), n = lap.notes[run.spawn];
    if (!n) { run.spawnLap++; run.spawn = 0; continue; }
    if (n.t - clock > APPROACH) break;
    n.mesh = takeMesh(n.shape); run.live.push(n); run.spawn++;
  }
  sample();
  for (const n of run.live) {
    if (!n.done && n.ok && clock >= n.t) collect(n);
    else if (!n.done && clock > n.t + LATE) { miss(n); if (state !== 'play') return; }
    if (n.done && clock > n.t + 0.15) freeMesh(n);
  }
  run.live = run.live.filter((n) => !n.done || n.mesh);
}
function collect(n) {
  n.done = true; run.hit++; run.score += 10; punch = 0.75;
  freeMesh(n);
  burst((n.lane - 1) * LANE_W, COLORS[n.shape], 9, false);
  if (mode === 'hard' && run.score > best) { best = run.score; store.set('best', best); }
  showScore();
}
function miss(n) {
  n.done = true; run.miss++;
  if (n.gain) n.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
  const why = n.lane !== lane && n.shape !== shape ? `${cap(NAMES[n.shape])} gerekiyordu, koridor da yanlıştı`
    : n.shape !== shape ? `${cap(NAMES[n.shape])} gerekiyordu, sen ${NAMES[shape]} oldun`
      : `${cap(NAMES[n.shape])} başka koridordaydı`;
  flash();
  if (mode === 'easy') { say(why, 900); showScore(); return; }
  state = 'dead'; deadFor = 0; run.killed = true;
  synth.kill(run.bus); synth.fail();
  burst(player.position.x, COLORS[shape], 60, true);
  player.visible = halo.visible = false;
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
  ctx.resume(); dropRun(); state = 'menu';
  player.visible = halo.visible = true;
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

/* ---------- çizim ---------- */
const ringColor = new THREE.Color();
function drawWorld() {
  // Menüde de 150 BPM'lik boş bir tünel akar.
  const inRun = !!run;
  const t = inRun ? clock : idle;
  let list;
  if (inRun) {
    list = [];
    for (const l of run.laps) for (const b of l.beats) if (b.t > t - 0.3 && b.t < t + 3) list.push(b);
    const first = run.laps[0];
    for (let b = first.t0 - 0.4; b > t - 0.3; b -= 0.4) list.push({ t: b, sec: 'intro' });
  } else {
    list = Array.from({ length: 9 }, (_, i) => { const k = Math.floor(t / 0.4) + i; return { t: k * 0.4, down: k % 4 === 0, sec: 'a1' }; });
  }
  let last = -9;
  for (const b of list) if (b.t <= t && b.t > last) last = b.t;
  const pulse = calm ? 0 : Math.exp(-(t - last) * 9);
  rings.forEach((r, i) => {
    const b = list[i];
    r.visible = !!b;
    if (!b) return;
    r.position.z = -(b.t - t) * SPEED;
    r.material.color.copy(ringColor.setHSL(RING_HUE[b.sec], 0.75, (b.down ? 0.34 : 0.17) + pulse * 0.1));
  });
  if (inRun) for (const n of run.live) {
    if (!n.mesh) continue;
    const z = -(n.t - t) * SPEED, far = Math.min(1, Math.max(0, -z / 80));
    n.mesh.position.set((n.lane - 1) * LANE_W, 1.2 + far * 0.6, z);
    // Uzaktaki şekil biraz büyütülür ki yalnız rengi değil biçimi de okunsun.
    n.mesh.scale.setScalar(1 + far * 0.75);
    n.mesh.rotation.y = n.shape === 0 ? 0.35 * far : 0;
  }
  camera.position.set(player.position.x * 0.22, 5.3, 8.2 - pulse * 0.18);
  camera.lookAt(player.position.x * 0.12, 1.2, -10);
}

let prev = performance.now(), slow = 0, seen = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, now - prev) / 1000, dt = Math.min(raw, 0.05);
  prev = now;
  if (state === 'pause') return;
  if (state === 'play') { advance(dt); if (state === 'play') showProgress(); }
  else if (state === 'dead') { deadFor += dt; if (deadFor > 1.15) start(1); }
  else {
    idle += dt;
    const k = Math.floor(idle / 0.8);
    if (k !== frame.k) { frame.k = k; setShape(k % 3); setLane([0, 1, 2, 1][k % 4]); }
  }
  updatePlayer(dt); updateBits(dt); drawWorld();
  composer.render();

  // Yavaş bilgisayarda önce çözünürlük, sonra parlama azalır.
  if (raw < 0.25) { seen++; if (raw > 0.0215) slow++; }
  if (seen >= 120) {
    if (slow > 70) {
      if (quality > 0.8) { quality = Math.max(0.75, quality - 0.35); resize(); }
      else if (bloom.enabled) bloom.enabled = false;
    }
    seen = slow = 0;
  }
}
window.geon = { get run() { return run; }, get state() { return state; }, get clock() { return clock; }, get lane() { return lane; }, get shape() { return shape; }, audioNow: () => audioNow() };

setMode(mode); setOffset(offset); paintKeys(); resize();
$('go').disabled = false; $('go').textContent = 'Başla';
requestAnimationFrame(frame);
