// Görünen her şey: sahne, oyuncu, kapılar, parçacıklar. Oynanış kuralı içermez.
// Hangi dünyanın çizileceğini themes.js belirler.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from '../vendor/jsm/postprocessing/ShaderPass.js';
import { THEMES } from './themes.js';

export const LANE_W = 3;
const RAIL_FROM = 3, EYE = 8.2 - RAIL_FROM;   // şeridin başı ve kameraya uzaklığı
const FADE_FROM = 0.85, FADE_TO = 0.6;   // hayaletin görünmez oluşu (varışa kalan sn)
const GATES = 20, BITS = 220;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.localClippingEnabled = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 260);
    this.quality = Math.min(devicePixelRatio || 1, 1.5);
    this.bit = Array.from({ length: BITS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    this.bitAt = 0; this.punch = 0; this.perfect = 0; this.bump = 0; this.hop = 0; this.hopDir = 0;
    this.speed = 42;                     // birim/sn, şarkıya göre değişir
    this.shape = 0; this.x = 0; this.slow = this.seen = 0;
    addEventListener('resize', () => this.resize());
  }

  setTheme(id) {
    const T = this.theme = THEMES.find((t) => t.id === id) || THEMES[0];
    this.dispose();
    const g = this.root = new THREE.Group();
    this.scene.add(g);
    this.scene.background = new THREE.Color(T.bg);
    this.scene.fog = new THREE.Fog(T.fogColor ?? T.bg, ...T.fog);
    this.colors = T.colors.map((c) => new THREE.Color(c));
    g.add(new THREE.AmbientLight(0xffffff, T.ambient ?? 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, T.sun ?? 2.2);
    sun.position.set(-3, 8, 7); g.add(sun);

    this.buildTrack(T.track);
    this.targets = shapeTargets(T.seg ?? 14, T.round ?? 0);
    this.geos = [0, 1, 2].map((i) => this.geometry(i));
    this.mats = this.colors.map((c) => T.material(c));
    this.pool = [[], [], []]; this.ghosts = [[], [], []];
    // Kuyruk oyuncunun önünde biter: yakalanan kısmı kesilir.
    const front = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)];
    this.tailMats = this.colors.map((c) => Object.assign(T.material(c), { clippingPlanes: front }));
    this.arrows = [];
    this.arrowGeo = [arrowShape(0.11), arrowShape(0)];
    this.arrowMat = [0x120c18, 0xffffff].map((c) => new THREE.MeshBasicMaterial({ color: c, fog: false, side: THREE.DoubleSide }));
    this.wallPool = []; this.wallLive = [];
    this.plateGeo = new THREE.BoxGeometry(0.22, 2.5, 2.6);
    this.plateMat = new THREE.MeshBasicMaterial({ color: T.track.line });
    this.frameMat = new THREE.MeshBasicMaterial({ color: T.track.floor });  // desenli duvarda panel kaybolmasın
    // Yeni kademede oyuncudan ufka koşan ışık halkaları; yolun üstüne binmez.
    this.waves = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.16, 6, 48), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false }));
      m.position.y = 1.5; m.visible = false; m.userData.age = 9; g.add(m); return m;
    });
    this.shadowGeo = new THREE.CircleGeometry(0.95, 24).rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({ color: T.shadow ?? 0, transparent: true, opacity: 0.28, depthWrite: false });
    this.lineMat = T.outline ? new THREE.MeshBasicMaterial({ color: T.outline, side: THREE.BackSide }) : null;

    this.player = this.dress(this.geometry(this.shape), T.material(this.colors[this.shape].clone()));
    this.player.position.set(this.x, 1.2, 0);
    this.halo = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.24, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }));
    this.halo.position.y = 0.05;
    g.add(this.player, this.halo);
    this.morph = { from: this.targets.list[0].map((a) => a.slice()), k: 1 };

    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), new THREE.MeshBasicMaterial(), BITS);
    this.bits.frustumCulled = false; g.add(this.bits);
    for (let i = 0; i < BITS; i++) {
      this.bit[i].life = 0;
      this.bits.setMatrixAt(i, M.makeScale(0, 0, 0)); this.bits.setColorAt(i, this.colors[0]);
    }

    const built = T.build(g);
    this.updateTheme = built.update;
    this.gates = Array.from({ length: GATES }, (_, i) => {
      const o = built.gate(i);
      if (T.track.beat != null) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(LANE_W * 3, 0.02, 0.12), new THREE.MeshBasicMaterial({ color: T.track.beat }));
        bar.position.y = 0.01; o.add(bar);
      }
      o.visible = false; g.add(o); return o;
    });
    this.buildPasses(T);
    for (const [k, v] of Object.entries({ plate: 'transparent', ...T.css })) document.documentElement.style.setProperty('--' + k, v);
  }

  dispose() {
    if (!this.root) return;
    this.scene.remove(this.root);
    const drop = (o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); }
      o.dispose?.();
    };
    this.root.traverse(drop);
    [...this.pool, ...this.ghosts].flat().forEach((m) => m.traverse(drop));
    this.tailMats.forEach((m) => m.dispose());
    [...this.arrowGeo, ...this.arrowMat, this.plateGeo, this.plateMat, this.frameMat].forEach((m) => m.dispose());
    this.composer.passes.forEach((p) => p.dispose?.());
    this.composer.dispose();
  }

  buildTrack(t) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W * 3, 150), new THREE.MeshBasicMaterial({ color: t.floor }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.02, -65); this.root.add(floor);
    this.edgeMat = new THREE.MeshBasicMaterial({ color: t.line });
    for (let i = 0; i < 4; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(t.width ?? 0.13, 0.04, 150), this.edgeMat);
      l.position.set((i - 1.5) * LANE_W, 0, -65); this.root.add(l);
    }
    // Yolun iki yanındaki ışık şeridi puanla ufka doğru dolar.
    this.floorLight = new THREE.Color(t.floor).getHSL({}).l > 0.5;
    this.edgeTo = new THREE.Color(t.line); this.fill = this.fillTo = this.kick = 0;
    const rail = new THREE.BoxGeometry(0.32, 0.26, 1).translate(0, 0, -0.5);
    this.railMat = new THREE.MeshBasicMaterial({ fog: false });
    this.railBed = new THREE.MeshBasicMaterial({ color: t.floor });
    this.rails = [-1, 1].map((side) => {
      const o = new THREE.Group(), bed = new THREE.Mesh(rail, this.railBed), on = new THREE.Mesh(rail, this.railMat);
      bed.scale.z = 110; on.scale.set(1.12, 1.25, 1); o.add(bed, on);
      o.position.set(side * (LANE_W * 1.5 + 0.38), 0.1, RAIL_FROM); o.visible = false; this.root.add(o); return o;
    });
    this.laneGlow = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W - 0.2, 60).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: t.glow ?? 0.05, depthWrite: false }));
    this.laneGlow.position.set(this.x, 0.015, -26); this.root.add(this.laneGlow);
  }

  buildPasses(T) {
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: T.id === 'tekbit' ? 0 : 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = T.bloom ? new UnrealBloomPass(new THREE.Vector2(256, 256), ...T.bloom) : null;
    if (this.bloom) this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.post = null;
    if (T.post) {
      this.post = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2() }, time: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float time; varying vec2 vUv;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
            return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
          ${T.post}`,
      });
      this.composer.addPass(this.post);
    }
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight, c = this.camera;
    this.renderer.setPixelRatio(this.quality); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.quality); this.composer.setSize(w, h);
    this.post?.uniforms.res.value.set(w, h);
    c.aspect = w / h;
    // Dar ekranda da üç koridor görünsün.
    c.fov = c.aspect < 1 ? 62 + (1 - c.aspect) * 42 : 62;
    c.updateProjectionMatrix();
  }

  geometry(i) {
    const g = new THREE.BufferGeometry(), [p, n] = this.targets.list[i];
    g.setIndex(this.targets.index);
    g.setAttribute('position', new THREE.BufferAttribute(p.slice(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(n.slice(), 3));
    return g;
  }

  // Temanın istediği kontur ve gölgeyle bir şekil.
  dress(geo, mat) {
    const m = new THREE.Mesh(geo, mat);
    if (this.lineMat) {
      const l = new THREE.Mesh(geo, this.lineMat); l.scale.setScalar(1.09); m.add(l);
    }
    if (this.theme.shadow != null) {
      const s = new THREE.Mesh(this.shadowGeo, this.shadowMat); s.position.y = -1.16; m.add(s);
    }
    return m;
  }

  take(i) {
    const m = this.pool[i].pop() || this.dress(this.geos[i], this.mats[i]);
    m.scale.setScalar(1); this.root.add(m); return m;
  }
  spawn(n) {
    if (n.ghost) {
      n.mesh = this.ghosts[n.shape].pop() || this.dress(this.geos[n.shape], this.theme.material(this.colors[n.shape]));
      n.mesh.material.transparent = true;
    } else n.mesh = this.take(n.shape);
    this.root.add(n.mesh);
    if (n.arrow) {
      n.sign = this.arrows.pop() || this.arrow();
      n.sign.rotation.z = n.arrow > 0 ? 0 : Math.PI;
      this.root.add(n.sign);
    }
    if (n.path.length || n.end > n.t) { n.tail = this.tail(n); this.root.add(n.tail); }
  }
  arrow() {
    const g = new THREE.Group();
    this.arrowGeo.forEach((geo, i) => { const m = new THREE.Mesh(geo, this.arrowMat[i]); m.position.z = i * 0.03; g.add(m); });
    return g;
  }
  drawWalls(walls, t) {
    this.wallLive = this.wallLive.filter((w) => {
      if (walls.includes(w)) return true;
      this.root.remove(w.mesh); this.wallPool.push(w.mesh); w.mesh = null; return false;
    });
    for (const w of walls) {
      if (!w.mesh) {
        w.mesh = this.wallPool.pop();
        if (!w.mesh) {
          w.mesh = new THREE.Group();
          const a = this.arrow(); a.position.z = 1.4; a.scale.setScalar(1.15);
          const frame = new THREE.Mesh(this.plateGeo, this.frameMat); frame.scale.set(1, 1.24, 1.24);
          w.mesh.add(new THREE.Mesh(this.plateGeo, this.plateMat), a, frame);
        }
        w.mesh.children[1].rotation.z = -w.side * Math.PI / 2;
        w.mesh.children[0].position.x = w.side * 0.95;
        w.mesh.children[2].position.x = w.side * 1.05;
        this.root.add(w.mesh); this.wallLive.push(w);
      }
      w.mesh.position.set(w.side * 5.5, 1.5, -(w.t - t) * this.speed);
    }
  }
  clearWalls() { this.drawWalls([], 0); }
  wave(color) {
    const m = this.waves.reduce((a, b) => (a.userData.age > b.userData.age ? a : b));
    m.userData.age = 0; m.material.color.set(color);
  }
  tail(n) {
    const pts = [], add = (t, lane) => pts.push(new THREE.Vector3((lane - 1) * LANE_W, 0.75, -(t - n.t) * this.speed));
    let l = n.lane; add(n.t, l);
    for (const p of n.path) { if (p.lane !== l) { add(p.t - 0.09, l); add(p.t + 0.03, p.lane); l = p.lane; } }
    add(n.end - 0.06, l);
    const path = new THREE.CurvePath();
    for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    return new THREE.Mesh(new THREE.TubeGeometry(path, Math.ceil((n.end - n.t) * 60), 0.42, 8), this.tailMats[n.shape]);
  }
  // Kaçan hayaletin nerede olduğunu göster.
  reveal(n) { n.shown = true; }
  dropTail(n) {
    if (!n.tail) return;
    this.root.remove(n.tail); n.tail.geometry.dispose(); n.tail = null;
  }
  free(note) {
    if (note.sign) { this.root.remove(note.sign); this.arrows.push(note.sign); note.sign = null; }
    if (!note.mesh) return;
    this.root.remove(note.mesh);
    (note.ghost ? this.ghosts : this.pool)[note.shape].push(note.mesh);
    note.mesh = null;
  }
  // Kademe rengi yolun çizgilerine geçer; 0 temanın kendi rengi, null şeridi gizler.
  setRank(hue, nextHue) {
    for (const o of this.rails) o.visible = nextHue !== null;
    if (hue === null) this.edgeTo.set(this.theme.track.line); else this.edgeTo.copy(this.tone(hue));
    if (nextHue !== null) this.railMat.color.copy(this.tone(nextHue));
    this.fill = this.fillTo = 0;
  }
  tone(hue) { return new THREE.Color().setHSL(hue / 360, 0.95, this.floorLight ? 0.42 : this.theme.bloom ? 0.47 : 0.6); }
  // Yeni kademe anı: yol yeni renge döner, ışık halkaları peş peşe ufka koşar.
  levelUp(hue) {
    this.edgeMat.color.set(0xffffff); this.punch = 1;
    this.waves.forEach((w, i) => { w.userData.age = -i * 0.13; w.material.color.copy(this.tone(hue)); });
  }
  // Yukarı: zıpla. Aşağı: yere vur.
  leap(dir) { this.hop = 1; this.hopDir = dir; }

  morphTo(i) {
    const { position, normal } = this.player.geometry.attributes;
    this.morph.from[0].set(position.array); this.morph.from[1].set(normal.array);
    this.morph.k = 0; this.shape = i; this.punch = 1;
  }

  show(on) { this.player.visible = this.halo.visible = on; }

  update(dt, lane) {
    const { player, halo, laneGlow, morph } = this;
    if (morph.k < 1) {
      morph.k = Math.min(1, morph.k + dt / 0.075);
      const k = 1 - (1 - morph.k) ** 2, to = this.targets.list[this.shape], a = player.geometry.attributes;
      for (const [attr, from, dst] of [[a.position, morph.from[0], to[0]], [a.normal, morph.from[1], to[1]]]) {
        for (let i = 0; i < dst.length; i++) attr.array[i] = from[i] + (dst[i] - from[i]) * k;
        attr.needsUpdate = true;
      }
    }
    const ease = 1 - Math.exp(-dt * 28), c = player.material.color;
    c.lerp(this.colors[this.shape], ease);
    if (this.theme.glows) player.material.emissive.copy(c);
    halo.material.color.copy(c).lerp(WHITE, this.perfect);
    this.perfect *= Math.exp(-dt * 7);
    laneGlow.material.color.copy(c);
    const x = (lane - 1) * LANE_W, dx = x - this.x;
    this.x += dx * ease;
    this.bump *= Math.exp(-dt * 15);
    player.position.x = this.x + this.bump;
    player.rotation.z = -dx * 0.13 - this.bump * 0.35;
    this.punch *= Math.exp(-dt * 13);
    player.scale.set(1 + this.punch * 0.28, 1 - this.punch * 0.16, 1 + this.punch * 0.28);
    this.hop = Math.max(0, this.hop - dt / 0.2);
    const arc = Math.sin(this.hop * Math.PI);
    player.position.y = 1.2 + arc * (this.hopDir > 0 ? 1.1 : -0.32);
    if (this.hopDir < 0) player.scale.multiply(S.set(1 + arc * 0.4, 1 - arc * 0.45, 1 + arc * 0.4));
    else player.scale.multiply(S.set(1 - arc * 0.1, 1 + arc * 0.18, 1 - arc * 0.1));
    halo.position.x = player.position.x; halo.scale.setScalar(1 + this.punch * 0.5 + this.perfect * 1.1);
    laneGlow.position.x += (x - laneGlow.position.x) * ease;

    this.edgeMat.color.lerp(this.edgeTo, 1 - Math.exp(-dt * 5));
    this.fill += (this.fillTo - this.fill) * (1 - Math.exp(-dt * 9));
    this.kick *= Math.exp(-dt * 9);
    // Dolan boy ekranda eşit adımlarla uzasın diye derinliğe göre açılır.
    const deep = 1 / (1 / EYE + (1 / (EYE + 75) - 1 / EYE) * Math.min(1, this.fill)) - EYE;
    for (const o of this.rails) {
      o.children[1].visible = deep > 0.02; o.children[1].scale.set(1.12 + this.kick * 0.5, 1.25 + this.kick * 1.6, Math.max(0.01, deep));
    }
    for (const w of this.waves) {
      const k = (w.userData.age += dt) / 0.9;
      w.visible = k >= 0 && k < 1; w.position.z = 2 - k * 95; w.material.opacity = Math.max(0, 1 - k) * 0.9;
    }
    this.bit.forEach((b, i) => {
      if (b.life <= 0) return;
      b.life -= dt; b.p.addScaledVector(b.v, dt); b.v.y -= 16 * dt;
      const s = Math.max(0, b.life / b.max);
      this.bits.setMatrixAt(i, M.compose(b.p, Q.setFromEuler(E.set(b.life * 14, b.life * 9, i)), S.setScalar(s)));
    });
    this.bits.instanceMatrix.needsUpdate = true;
  }

  // Parçalar yalnızca dışa ve hızla arkaya gider, sıradaki şekli kapatmaz.
  burst(x, shape, count, wild) {
    for (let i = 0; i < count; i++) {
      const b = this.bit[this.bitAt], side = Math.random() < 0.5 ? -1 : 1;
      b.life = b.max = 0.3 + Math.random() * 0.25;
      b.p.set(x + side * 0.7, 1.2 + Math.random() * 0.6, 0.4);
      b.v.set(side * (5 + Math.random() * 13), wild ? Math.random() * 14 : 1 + Math.random() * 5, wild ? Math.random() * 6 : 8 + Math.random() * 12);
      this.bits.setColorAt(this.bitAt, this.colors[shape]);
      this.bitAt = (this.bitAt + 1) % BITS;
    }
    this.bits.instanceColor.needsUpdate = true;
  }

  // Kapılar vuruşlara bağlı: her kapı oyuncuya tam vuruş anında ulaşır.
  draw(t, beats, live) {
    let last = -9;
    for (const b of beats) if (b.t <= t && b.t > last) last = b.t;
    const pulse = calm ? 0 : Math.exp(-(t - last) * 9);
    for (const g of this.gates) g.visible = false;
    for (const b of beats) {
      const g = this.gates[((b.n % GATES) + GATES) % GATES];
      g.visible = true; g.position.z = -(b.t - t) * this.speed;
      g.userData.tint?.(b, pulse);
    }
    for (const n of live) {
      if (n.tail) n.tail.position.z = -(n.t - t) * this.speed;
      if (!n.mesh) continue;
      if (n.ghost) {
        const a = n.shown ? 1 : Math.min(1, Math.max(0, (n.t - t - FADE_TO) / (FADE_FROM - FADE_TO)));
        n.mesh.material.opacity = a; n.mesh.visible = a > 0.01;
        n.mesh.children.forEach((c) => { c.visible = a > 0.95; });
      }
      const z = -(n.t - t) * this.speed, far = Math.min(1, Math.max(0, -z / 80));
      n.mesh.position.set((n.lane - 1) * LANE_W, 1.2 + far * 0.6, z);
      // Uzaktaki şekil biraz büyütülür ki yalnız rengi değil biçimi de okunsun.
      n.mesh.scale.setScalar(1 + far * 0.75);
      n.mesh.rotation.y = n.shape === 0 ? 0.35 * far : 0;
      if (n.sign) {
        const k = 1 + far * 0.75;
        n.sign.position.set(n.mesh.position.x, n.mesh.position.y + 0.12, z + 1.02 * k);
        n.sign.scale.setScalar(k * 0.9);
      }
    }
    this.updateTheme?.(t, pulse, t * this.speed);
    this.camera.position.set(this.x * 0.22, 5.3, 8.2 - pulse * 0.18);
    this.camera.lookAt(this.x * 0.12, 1.2, -10);
    if (this.post) this.post.uniforms.time.value = t;
    if (this.stale) { this.stale = false; this.resize(); }  // çizimden hemen önce, yoksa bir kare siyah kalır
    this.composer.render();
  }

  // Yavaş bilgisayarda önce çözünürlük, sonra parlama azalır.
  watchSpeed(raw) {
    if (raw < 0.25) { this.seen++; if (raw > 0.0215) this.slow++; }
    if (this.seen < 120) return;
    if (this.slow > 70) {
      if (this.quality > 0.8) { this.quality = Math.max(0.75, this.quality - 0.35); this.stale = true; }
      else if (this.bloom) this.bloom.enabled = false;
    }
    this.seen = this.slow = 0;
  }
}

const WHITE = new THREE.Color(0xffffff);
// Yukarı bakan ok ve etrafındaki koyu kontur.
const arrowShape = (o) => new THREE.ShapeGeometry(new THREE.Shape([
  [0, 0.78 + o * 1.5], [0.66 + o * 1.7, 0.02 - o], [0.25 + o, 0.02 - o], [0.25 + o, -0.66 - o],
  [-0.25 - o, -0.66 - o], [-0.25 - o, 0.02 - o], [-0.66 - o * 1.7, 0.02 - o]].map((p) => new THREE.Vector2(...p))));
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();

// Üç şekil aynı köşe sayısına sahip, bu yüzden biri diğerine akabiliyor.
function shapeTargets(seg, round) {
  const box = new THREE.BoxGeometry(1.5, 1.5, 1.5, seg, seg, seg);
  const p = box.attributes.position.array, n = box.attributes.normal.array;
  const sp = new Float32Array(p.length), sn = new Float32Array(p.length), cp = new Float32Array(p.length);
  const v = new THREE.Vector3(), c = new THREE.Vector3(), h = 0.75 - round;
  for (let i = 0; i < p.length; i += 3) {
    v.fromArray(p, i);
    if (round) {                       // köşeleri yumuşatılmış küp
      c.copy(v).clampScalar(-h, h);
      const d = v.clone().sub(c).normalize();
      d.toArray(n, i); c.addScaledVector(d, round).toArray(p, i);
    }
    v.normalize(); v.toArray(sn, i);
    v.clone().multiplyScalar(0.92).toArray(sp, i);
    v.multiplyScalar(0.66);
    v.y += Math.sign(Math.round(v.y * 1e4)) * 0.5;
    v.toArray(cp, i);
  }
  return { index: box.index, list: [[p, n], [sp, sn], [cp, sn]] };
}
