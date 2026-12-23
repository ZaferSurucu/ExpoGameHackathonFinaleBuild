// Her dünya bir nesne: renkler, malzeme, kapılar, çevre, yazı tipi ve son görüntü filtresi.
// Oynanış bunlardan etkilenmez; üç şeklin rengi her dünyada birbirinden uzak tutulur.
import * as THREE from 'three';

/* ---------- yardımcılar ---------- */
let seed = 1;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const pick = (list) => list[Math.floor(rnd(0, list.length))];
const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
const lambert = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
const group = (...items) => { const g = new THREE.Group(); g.add(...items); return g; };

function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const gradient = (...stops) => tex(4, 512, (g, w, h) => {
  const l = g.createLinearGradient(0, 0, 0, h);
  stops.forEach(([p, c]) => l.addColorStop(p, c));
  g.fillStyle = l; g.fillRect(0, 0, w, h);
});
// Ufkun arkasında duran, sisten etkilenmeyen büyük resim.
const backdrop = (map, w, h, y, z = -150, o = {}) => mesh(new THREE.PlaneGeometry(w, h), basic(0xffffff, { map, fog: false, transparent: true, depthWrite: false, ...o }), 0, y, z);

// Kenardaki nesneler yolla aynı hızda akar ve sona gelince başa döner.
function scroller(root, count, spacing, make) {
  const items = Array.from({ length: count }, (_, i) => { const o = make(i); root.add(o); return o; });
  const total = count * spacing;
  return (dist) => items.forEach((o, i) => { o.position.z = 14 - ((((i * spacing - dist) % total) + total) % total); });
}

// Ortası delik büyük levha: kapıların çoğu bundan yapılır.
function sheet(hole, half = 48, top = 42, bottom = -40) {
  const s = new THREE.Shape([[-half, bottom], [half, bottom], [half, top], [-half, top]].map((p) => new THREE.Vector2(...p)));
  s.holes.push(new THREE.Path(hole)); return new THREE.ShapeGeometry(s);
}
function band(outer, inner) {
  const s = new THREE.Shape(outer); s.holes.push(new THREE.Path(inner)); return new THREE.ShapeGeometry(s);
}
const wavy = (r, phase, dx = 0, dy = 0) => Array.from({ length: 72 }, (_, i) => {
  const a = (i / 72) * Math.PI * 2, q = r + 0.9 * Math.sin(3 * a + phase) + 0.55 * Math.sin(5 * a - phase * 2) + 0.25 * Math.sin(9 * a + phase);
  return new THREE.Vector2(Math.cos(a) * q * 1.12 + dx, Math.sin(a) * q + 2.5 + dy);
});
function pointed(w, spring, top, bottom = -5) {
  const p = [new THREE.Vector2(-w, bottom)], n = 14;
  const c = new THREE.QuadraticBezierCurve(new THREE.Vector2(-w, spring), new THREE.Vector2(-w * 0.9, spring + (top - spring) * 0.66), new THREE.Vector2(0, top));
  for (let i = 0; i <= n; i++) p.push(c.getPoint(i / n));
  for (let i = n - 1; i >= 0; i--) { const q = c.getPoint(i / n); p.push(new THREE.Vector2(-q.x, q.y)); }
  p.push(new THREE.Vector2(w, bottom)); return p;
}
const steps = (...v) => {
  const t = new THREE.DataTexture(new Uint8Array(v), v.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
};

/* ---------- dünyalar ---------- */
const HUE = { intro: 0.5, a1: 0.5, a2: 0.45, build: 0.08, drop: 0.36, brk: 0.55, c: 0.07, drop2: 0.0, end: 0.5, a3: 0.6, e1: 0.5, e2: 0.45, e3: 0.4, e4: 0.6, e5: 0.08 };
const neon = {
  id: 'neon', name: 'Neon Tünel', line: 'Şu an oynadığın görünüm.',
  bg: 0x040207, fog: [45, 125], colors: [0xff4fe0, 0xf2f53a, 0x4a6bff], glows: true,
  bloom: [0.42, 0.5, 0.25],
  track: { floor: 0x0b0409, line: 0xe0203f, beat: 0x55152a },
  material: (c) => lambert(c, { emissive: c, emissiveIntensity: 0.42 }),
  css: { bg: '#040207', ink: '#fff1f3', dim: '#cfaeb6', accent: '#ff3b5c', on: '#21030a', edge: '#7a3344', k: '#ff6fe6', r: '#f5f75a', p: '#7a93ff', glow: '0 0 18px #ff3b5c,0 0 3px #ff3b5c', display: '"Tilt Neon"' },
  build: () => ({
    gate() {
      const r = mesh(new THREE.TorusGeometry(10.5, 0.07, 6, 30), basic(0xffffff), 0, 1.5), g = group(r);
      g.userData.tint = (b, pulse) => r.material.color.setHSL(HUE[b.sec], 0.75, (b.n % 4 === 0 ? 0.34 : 0.17) + pulse * 0.1);
      return g;
    },
  }),
};

const paper = {
  id: 'kagit', name: 'Kâğıt Kanyon', line: 'Üst üste kesilmiş kâğıt katmanlarının içinden geçiyorsun. Şekiller origami gibi katlı.',
  bg: 0xffe3bd, fog: [30, 128], colors: [0xe8354a, 0xffc21f, 0x2446a8], seg: 3, shadow: 0x0b2b38,
  ambient: 1.7, sun: 2.0,
  track: { floor: 0xfff2dc, line: 0x1f6f78, beat: 0xe9c9a0, width: 0.16, glow: 0.22 },
  material: (c) => lambert(c, { flatShading: true }),
  css: { plate: '#fff0d9d9', bg: '#fff0d9', ink: '#123a44', dim: '#3d6168', accent: '#e8354a', on: '#ffffff', edge: '#7fb0ad', k: '#e8354a', r: '#f0ad00', p: '#2446a8', glow: 'none', display: '"Lilita One"' },
  post: 'void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 p = vUv * res; float g = noise(p*.9)*.5 + noise(p*vec2(.18,.6))*.5; gl_FragColor = vec4(c.rgb * (.95 + .09*g), 1.); }',
  build(root) {
    const tones = [0x0f5c68, 0x1b7f86, 0x3ba39c, 0x74c2ae, 0x2a8f92];
    const sun = mesh(new THREE.CircleGeometry(17, 48), basic(0xff9a5c, { fog: false }), 0, 13, -149);
    root.add(sun);
    const cloud = scroller(root, 7, 24, (i) => {
      const s = new THREE.Shape(); s.moveTo(-3, 0);
      s.absarc(-1.8, 0.2, 1.1, Math.PI, 0.6, true); s.absarc(0.2, 0.9, 1.5, 2.6, 0.4, true); s.absarc(2.1, 0.2, 1.1, 2, 0, true); s.lineTo(-3, 0);
      const c = mesh(new THREE.ShapeGeometry(s), basic(0xffffff), 0, 0, 0);
      const cord = mesh(new THREE.PlaneGeometry(0.05, 12), basic(0xffffff), 0, 7, 0);
      const g = group(c, cord); g.position.set((i % 2 ? 1 : -1) * rnd(3.5, 6.5), rnd(8.4, 9.8), 0); g.scale.setScalar(0.75); return g;
    });
    return {
      gate(i) {
        const ph = i * 1.7, r = 10.2 + (i % 2) * 0.9;
        const front = mesh(sheet(wavy(r, ph)), basic(tones[i % 5]));
        const rim = mesh(band(wavy(r + 0.16, ph), wavy(r, ph)), basic(0xeaf7ea), 0, 0, 0.03);
        const shade = mesh(sheet(wavy(r - 0.6, ph, 0.25, -0.5)), basic(0x06303a, { transparent: true, opacity: 0.2, depthWrite: false }), 0, 0, -0.8);
        return group(front, rim, shade);
      },
      update: (t, pulse, dist) => { cloud(dist); sun.scale.setScalar(1 + pulse * 0.05); },
    };
  },
};

const poster = {
  id: 'afis', name: 'Afiş', line: '1920’lerin basılı afişleri: üç ana renk, siyah ve kemik. Kapılar daire, kare ve üçgen.',
  bg: 0xf3e8cf, fog: [70, 150], colors: [0xe0301e, 0xf7b90f, 0x1f5fd0], outline: 0xf3e8cf,
  ambient: 1.6, sun: 2.4,
  track: { floor: 0x15120f, line: 0xf3e8cf, beat: 0x3b352c, width: 0.2, glow: 0.3 },
  material: (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: steps(120, 255) }),
  css: { plate: '#f3e8cfd9', bg: '#f3e8cf', ink: '#15120f', dim: '#544b3e', accent: '#e0301e', on: '#fff8ea', edge: '#15120f', k: '#e0301e', r: '#e3a500', p: '#1f5fd0', glow: 'none', display: '"Archivo Black"' },
  post: `void main(){ vec2 px = 1.2/res; vec3 c = vec3(texture2D(tDiffuse, vUv + px).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - px).b);
    float l = dot(c, vec3(.3,.59,.11)); vec2 p = mat2(.8,-.6,.6,.8) * (vUv*res) / 5.; float d = length(fract(p)-.5);
    float mid = smoothstep(.12,.3,l) * (1.-smoothstep(.55,.8,l)); c *= 1. - mid*.22*step(d,.3);
    c += (hash(vUv*res)-.5)*.05; gl_FragColor = vec4(c, 1.); }`,
  build(root) {
    root.add(mesh(new THREE.CircleGeometry(24, 64), basic(0x15120f, { fog: false }), 0, 8, -170));
    const ink = [0x15120f, 0xe0301e, 0x15120f, 0x1f5fd0, 0xf7b90f];
    const deco = scroller(root, 12, 14, (i) => {
      const side = i % 2 ? 1 : -1, c = ink[(i * 3 + 1) % 5];
      const g = i % 3 === 0 ? group(...[0, 1, 2, 3, 4].map((k) => mesh(new THREE.PlaneGeometry(9, 0.7), basic(0x15120f), 0, k * 1.5)))
        : i % 3 === 1 ? group(mesh(new THREE.CircleGeometry(4.6, 40, 0, Math.PI), basic(c)))
          : group(mesh(new THREE.PlaneGeometry(1.2, 14), basic(c), 0, 4), mesh(new THREE.CircleGeometry(1.9, 32), basic(0x15120f), 0, 11, 0.1));
      g.position.set(side * 18, -1, 0); return g;
    });
    const ring = (n, r, w, a) => new THREE.RingGeometry(r - w, r, n, 1, a);
    return {
      gate(i) {
        const c = basic(ink[i % 5]), k = i % 4;
        if (k === 1) return group(mesh(ring(4, 16.5, 1.7, Math.PI / 4), c, 0, 4));
        if (k === 3) return group(mesh(ring(3, 24, 2.6, Math.PI / 2), c, 0, 4.5));
        return group(mesh(ring(72, 12.5, k ? 0.6 : 1.5, 0), c, 0, 3));
      },
      update: (t, pulse, dist) => deco(dist),
    };
  },
};

const ink = {
  id: 'murekkep', name: 'Mürekkep', line: 'Pirinç kâğıdına fırçayla çizilmiş bir yol. Yalnızca şekiller renkli.',
  bg: 0xf1ebde, fog: [35, 130], colors: [0xd3321d, 0x161513, 0x1f8f7a], shadow: 0x161513,
  ambient: 1.3, sun: 2.0,
  track: { floor: 0xe9e1d0, line: 0x24211d, beat: 0xc9bfab, width: 0.1, glow: 0.14 },
  material: (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: steps(150, 215, 255) }),
  css: { plate: '#f1ebded9', bg: '#f1ebde', ink: '#1a1815', dim: '#57514a', accent: '#c92c18', on: '#fff7ec', edge: '#8f8677', k: '#d3321d', r: '#161513', p: '#1f8f7a', glow: 'none', display: '"Caveat Brush"' },
  post: `void main(){ vec2 p = vUv*res; vec2 w = (vec2(noise(p*.07), noise(p*.07+40.))-.5)*5./res; vec2 e = 1.6/res; vec2 u = vUv+w;
    vec3 c = texture2D(tDiffuse,u).rgb; vec3 m = min(min(texture2D(tDiffuse,u+vec2(e.x,0)).rgb, texture2D(tDiffuse,u-vec2(e.x,0)).rgb), min(texture2D(tDiffuse,u+vec2(0,e.y)).rgb, texture2D(tDiffuse,u-vec2(0,e.y)).rgb));
    c = mix(c,m,.5); float f = noise(p*vec2(.05,.9))*.5+noise(p*vec2(.7,.07))*.5; c *= .93+.1*f; c += (1.-c)*.12*noise(p*.02);
    gl_FragColor = vec4(c,1.); }`,
  build(root) {
    const enso = (gap) => tex(768, 768, (g) => {
      g.translate(384, 384); g.rotate(gap);
      for (let i = 0; i < 90; i++) {
        const r = 330 + rnd(-24, 24) * rnd(), a0 = rnd(0, 0.25), a1 = Math.PI * 2 - rnd(0.25, 1.5);
        g.strokeStyle = `rgba(20,18,16,${rnd(0.1, 0.65)})`; g.lineWidth = rnd(0.6, 5);
        g.beginPath(); g.arc(rnd(-2, 2), rnd(-2, 2), r, a0, a1); g.stroke();
      }
    });
    const looks = [0.4, 2.2, 3.9, 5.2].map(enso);
    root.add(backdrop(tex(2048, 700, (g, w, h) => {
      for (let k = 0; k < 4; k++) {
        const base = 250 + k * 95, a = 0.13 + k * 0.1;
        const l = g.createLinearGradient(0, base - 180, 0, base + 230);
        l.addColorStop(0, `rgba(28,30,32,${a + 0.2})`); l.addColorStop(1, 'rgba(28,30,32,0)');
        g.fillStyle = l; g.beginPath(); g.moveTo(0, h);
        for (let x = 0; x <= w; x += 6) {
          const y = Math.abs(Math.sin(x * 0.0041 + k * 2.1)) * 120 + Math.abs(Math.sin(x * 0.011 + k)) * 45 + Math.sin(x * 0.07 + k) * 6;
          g.lineTo(x, base - y * (1 - k * 0.12));
        }
        g.lineTo(w, h); g.fill();
      }
    }), 300, 100, 12));
    const sun = mesh(new THREE.CircleGeometry(7, 48), basic(0xd3321d, { fog: false }), 42, 38, -152); root.add(sun);
    const reed = [0, 1, 2].map(() => tex(256, 1024, (g) => {
      for (let s = 0; s < 3; s++) {
        let x = 60 + s * 65 + rnd(-10, 10); const wd = rnd(9, 20);
        for (let y = 1010; y > 30; y -= 130) {
          g.strokeStyle = `rgba(24,22,20,${rnd(0.5, 0.9)})`; g.lineWidth = wd; g.lineCap = 'butt';
          g.beginPath(); g.moveTo(x, y); x += rnd(-5, 5); g.lineTo(x, y - 121); g.stroke();
          if (y < 750) for (let q = 0; q < 3; q++) {
            const d = rnd() < 0.5 ? -1 : 1, L = rnd(40, 85);
            g.fillStyle = `rgba(24,22,20,${rnd(0.5, 0.95)})`; g.beginPath(); g.moveTo(x, y - 120);
            g.quadraticCurveTo(x + d * L * 0.5, y - 130, x + d * L, y - 80 + rnd(0, 50)); g.quadraticCurveTo(x + d * L * 0.4, y - 108, x, y - 120); g.fill();
          }
        }
      }
    }));
    const reeds = scroller(root, 14, 11, (i) => {
      const m = mesh(new THREE.PlaneGeometry(5.5, 20), basic(0xffffff, { map: reed[i % 3], transparent: true, depthWrite: false }), (i % 2 ? 1 : -1) * rnd(12.5, 19), 6);
      return m;
    });
    return {
      gate: (i) => group(mesh(new THREE.PlaneGeometry(25, 25), basic(0xffffff, { map: looks[i % 4], transparent: true, depthWrite: false, opacity: i % 4 === 0 ? 1 : 0.5 }), 0, 2.4)),
      update: (t, pulse, dist) => reeds(dist),
    };
  },
};

const iznik = {
  id: 'cini', name: 'Çini', line: 'İznik çinileriyle kaplı sivri kemerler: kobalt, turkuaz ve mercan kırmızısı.',
  bg: 0x0d2a6b, fog: [55, 132], colors: [0xf0442c, 0xffd23e, 0x2fd6cf], shadow: 0x020a24,
  ambient: 1.4, sun: 2.0,
  track: { floor: 0x102f7d, line: 0xf4f7f5, beat: 0x3f6fc4, width: 0.16, glow: 0.1 },
  material: (c) => new THREE.MeshPhongMaterial({ color: c, shininess: 90, specular: 0x777777 }),
  css: { plate: '#0b2256d9', bg: '#0b2256', ink: '#f6faf6', dim: '#b9cdeb', accent: '#f0442c', on: '#ffffff', edge: '#4b78c9', k: '#ff6a52', r: '#ffd23e', p: '#2fd6cf', glow: 'none', display: '"Lemonada"' },
  build(root) {
    const C = '#133f9e', T = '#1aa7ad', R = '#d93a22', W = '#f4f7f3';
    const petal = (g, len, wid, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(wid, -len * 0.35, wid * 0.8, -len * 0.8, 0, -len); g.bezierCurveTo(-wid * 0.8, -len * 0.8, -wid, -len * 0.35, 0, 0); g.fill(); g.stroke(); };
    const flower = (g, x, y, n, len, wid, a, b) => {
      g.save(); g.translate(x, y); g.strokeStyle = C; g.lineWidth = 3;
      for (let i = 0; i < n; i++) { g.save(); g.rotate((i / n) * Math.PI * 2); petal(g, len, wid, a); petal(g, len * 0.55, wid * 0.5, b); g.restore(); }
      g.fillStyle = R; g.beginPath(); g.arc(0, 0, len * 0.17, 0, 7); g.fill(); g.stroke(); g.restore();
    };
    const tile = (dark) => tex(512, 512, (g) => {
      g.fillStyle = dark ? C : W; g.fillRect(0, 0, 512, 512);
      const line = dark ? W : C;
      for (let q = 0; q < 4; q++) {           // köşeden köşeye kıvrılan dallar
        g.save(); g.translate(256, 256); g.rotate(q * Math.PI / 2);
        g.strokeStyle = line; g.lineWidth = 7; g.beginPath(); g.moveTo(0, -95); g.bezierCurveTo(90, -120, 60, -230, 190, -190); g.stroke();
        g.lineWidth = 3;
        for (const [x, y, r] of [[60, -140, 0.9], [105, -205, -0.5], [165, -165, 2.2]]) { g.save(); g.translate(x, y); g.rotate(r); petal(g, 52, 13, T); g.restore(); }
        g.fillStyle = R; g.beginPath(); g.arc(150, -222, 13, 0, 7); g.fill();
        g.restore();
      }
      flower(g, 256, 256, 8, 100, 34, dark ? T : C, W);
      for (const [x, y] of [[0, 0], [512, 0], [0, 512], [512, 512]]) flower(g, x, y, 12, 112, 24, T, dark ? C : W);
      g.strokeStyle = 'rgba(8,24,70,.35)'; g.lineWidth = 3; g.strokeRect(0, 0, 512, 512);
    }, [1 / 6, 1 / 6]);
    const maps = [tile(false), tile(true)];
    root.add(mesh(new THREE.CircleGeometry(15, 48), basic(0x1c6fb0, { fog: false }), 0, 9, -150));
    const star = new THREE.CircleGeometry(0.5, 4);
    const lamps = scroller(root, 8, 21, (i) => {
      const x = (i % 2 ? 1 : -1) * 5.6;
      const g = group(mesh(new THREE.SphereGeometry(0.62, 16, 12), basic(0xffe7a3)), mesh(new THREE.CylinderGeometry(0.03, 0.03, 9), basic(0xd9b45a), 0, 5), mesh(star, basic(0xd9b45a), 0, -1));
      g.position.set(x, 8.2, 0); return g;
    });
    const hole = pointed(9.6, 5, 15.5), rim = pointed(10.2, 5.2, 16.4), rim2 = pointed(10.9, 5.4, 17.4);
    const wall = [0, 1].map((k) => ({ map: maps[k] }));
    return {
      gate: (i) => group(
        mesh(sheet(rim2, 46, 40), basic(0xffffff, wall[i % 2])),
        mesh(band(rim2, rim), basic(0x1aa7ad), 0, 0, 0.04),
        mesh(band(rim, hole), basic(i % 2 ? 0xf4f7f3 : 0xd93a22), 0, 0, 0.06)),
      update: (t, pulse, dist) => lamps(dist),
    };
  },
};

const whale = {
  id: 'balina', name: 'Balina', line: 'Okyanusun dibinde, dev bir balina iskeletinin içinden yüzüyorsun. Şekiller ışıldayan canlılar.',
  bg: 0x022033, fog: [35, 130], colors: [0xff5fa8, 0xd8ff4a, 0x48c8ff], glows: true,
  ambient: 0.8, sun: 2.0, bloom: [0.5, 0.7, 0.3],
  track: { floor: 0x031c2b, line: 0x2c93a3, beat: 0x0f4a5c, width: 0.09, glow: 0.09 },
  material(c) {
    const m = lambert(c, { emissive: c, emissiveIntensity: 0.3 });
    m.onBeforeCompile = (s) => {       // kenarı parlayan, içi yarı saydam gibi duran jel
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
        'float rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 1.8); outgoingLight = outgoingLight * .5 + diffuse * rim * 1.5;\n#include <opaque_fragment>');
    };
    return m;
  },
  css: { bg: '#021a2a', ink: '#e6fbff', dim: '#9cc9d6', accent: '#48c8ff', on: '#012030', edge: '#2a6f85', k: '#ff7ab8', r: '#d8ff4a', p: '#48c8ff', glow: '0 0 22px #1b8fb5', display: '"Comfortaa"' },
  build(root) {
    root.add(backdrop(gradient([0, '#0f7d9c'], [0.35, '#07506d'], [0.62, '#022033'], [1, '#022033']), 420, 190, 18));
    const beam = tex(128, 256, (g) => {        // yukarıdan süzülen, kenarları yumuşak ışık
      g.filter = 'blur(9px)'; const l = g.createLinearGradient(0, 0, 0, 256);
      l.addColorStop(0, '#fff'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l;
      g.beginPath(); g.moveTo(52, -20); g.lineTo(76, -20); g.lineTo(108, 256); g.lineTo(20, 256); g.fill();
    });
    const rays = [-34, -12, 14, 38].map((x, i) => {
      const m = mesh(new THREE.PlaneGeometry(26, 90), basic(0x8fe9ff, { map: beam, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), x, 38, -140 + i);
      m.rotation.z = x * 0.008; root.add(m); return m;
    });
    const jelly = scroller(root, 9, 17, (i) => {
      const c = pick([0xff8fd0, 0x7ce9ff, 0xb79bff]), o = { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false };
      const g = group(mesh(new THREE.SphereGeometry(1.6, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), basic(c, { ...o, side: THREE.DoubleSide })));
      for (let k = 0; k < 6; k++) {
        const a = k * 1.05, pts = [0, 1, 2, 3, 4].map((q) => new THREE.Vector3(Math.cos(a) * (1 - q * 0.12) + Math.sin(q * 1.6 + k) * 0.25, -q * 1.1, Math.sin(a)));
        g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.045, 4), basic(c, o)));
      }
      g.userData.y = rnd(3, 11); g.position.set((i % 2 ? 1 : -1) * rnd(17, 25), g.userData.y, 0); return g;
    });
    const kids = root.children.filter((o) => o.userData.y);
    const N = 260, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pos.set([rnd(-28, 28), rnd(-4, 22), rnd(-120, 10)], i * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xaef2ff, size: 0.2, transparent: true, opacity: 0.6, depthWrite: false }));
    dust.frustumCulled = false; root.add(dust);
    const rib = (s) => {
      const c = new THREE.CatmullRomCurve3([[0, 13.2, 0], [5.5, 13.6, 0.4], [11.4, 9.5, 1], [13, 2.5, 1.6], [10.4, -4, 2], [6.4, -7, 2.2]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));
      const g = new THREE.TubeGeometry(c, 36, 0.62, 8), p = g.attributes.position;
      for (let i = 0; i <= 36; i++) {       // uca doğru incelen kaburga
        const q = c.getPointAt(i / 36), k = 1.05 - (i / 36) * 0.8;
        for (let j = 0; j <= 8; j++) { const n = i * 9 + j; p.setXYZ(n, q.x + (p.getX(n) - q.x) * k, q.y + (p.getY(n) - q.y) * k, q.z + (p.getZ(n) - q.z) * k); }
      }
      g.computeVertexNormals(); return g;
    };
    const L = rib(-1), R = rib(1), body = new THREE.IcosahedronGeometry(1.5, 1), fin = new THREE.ConeGeometry(0.7, 3.4, 5);
    return {
      gate(i) {
        const m = lambert(0xbfe3e4), g = group(mesh(L, m), mesh(R, m), mesh(body, m, 0, 13.4), mesh(fin, m, 0, 15.6));
        g.userData.tint = (b, pulse) => m.color.setRGB(0.42 + pulse * 0.2, 0.68 + pulse * 0.2, 0.72 + pulse * 0.2);
        return g;
      },
      update(t, pulse, dist) {
        jelly(dist * 0.6);
        kids.forEach((o, i) => { o.position.y = o.userData.y + Math.sin(t * 1.4 + i) * 0.8; o.scale.set(1 + pulse * 0.12, 1 - pulse * 0.1, 1 + pulse * 0.12); });
        dust.position.z = (dist * 0.5) % 40; dust.position.y = (t * 0.7) % 3;
        rays.forEach((r, i) => { r.material.opacity = 0.22 + 0.1 * Math.sin(t * 0.8 + i * 2) + pulse * 0.06; });
      },
    };
  },
};

const toy = {
  id: 'oyuncak', name: 'Oyuncak Kutusu', line: 'Parlak plastik, şeker çizgili kemerler ve oyuncak bloklar. Neşeli görünüyor, oyun aynı zorlukta.',
  bg: 0x9fdcff, fog: [60, 150], colors: [0xff3f8e, 0xffd21c, 0x25d3c0], round: 0.26, shadow: 0x101a40,
  ambient: 1.5, sun: 2.4,
  track: { floor: 0x4b4f86, line: 0xffffff, beat: 0x6d72ad, width: 0.18, glow: 0.1 },
  material: (c) => new THREE.MeshPhongMaterial({ color: c, shininess: 130, specular: 0x999999 }),
  css: { plate: '#fff7fbd9', bg: '#fff7fb', ink: '#2c2a5e', dim: '#5c5a8c', accent: '#ff3f8e', on: '#ffffff', edge: '#a9a6da', k: '#ff3f8e', r: '#f0b900', p: '#14b8a6', glow: 'none', display: '"Baloo 2"' },
  build(root) {
    root.add(backdrop(gradient([0, '#4fb4f5'], [0.55, '#c9efff'], [1, '#ffe9f2']), 420, 200, 20));
    const lawn = mesh(new THREE.PlaneGeometry(240, 170).rotateX(-Math.PI / 2), lambert(0x7ed977), 0, -0.6, -68); root.add(lawn);
    const phong = (c) => new THREE.MeshPhongMaterial({ color: c, shininess: 110, specular: 0x666666 });
    const paint = [0xff5a5f, 0xffc22e, 0x3fa9f5, 0xa66bff, 0xff8fc4, 0xffffff];
    const hills = scroller(root, 8, 23, (i) => {
      const m = mesh(new THREE.SphereGeometry(rnd(9, 14), 24, 16), lambert(pick([0x63c96a, 0x8be07f, 0x4fbd74])), (i % 2 ? 1 : -1) * rnd(36, 46), -3); m.scale.y = 0.7; return m;
    });
    const props = scroller(root, 16, 11, (i) => {
      const g = new THREE.Group(), side = i % 2 ? 1 : -1;
      if (i % 4 < 2) for (let k = 0; k < 3; k++) { const b = mesh(new THREE.BoxGeometry(2.6, 2.6, 2.6), phong(pick(paint)), rnd(-0.4, 0.4), 0.8 + k * 2.6); b.rotation.y = rnd(-0.5, 0.5); g.add(b); }
      else {
        g.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 7), phong(0xffffff), 0, 3));
        const c = tex(256, 256, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); x.strokeStyle = pick(['#ff3f8e', '#ff7a1c', '#8b5cf6']); x.lineWidth = 17; x.beginPath(); for (let a = 0; a < 26; a += 0.1) x.lineTo(128 + Math.cos(a) * a * 5, 128 + Math.sin(a) * a * 5); x.stroke(); });
        g.add(mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.7, 32).rotateX(Math.PI / 2), [phong(0xffffff), basic(0xffffff, { map: c }), phong(0xffffff)], 0, 7.4));
      }
      g.position.x = side * rnd(15.5, 19); return g;
    });
    const clouds = scroller(root, 6, 30, (i) => {
      const w = lambert(0xffffff, { emissive: 0x99aabb }), g = group(...[[-2, 0, 1.6], [0, 0.7, 2.2], [2.2, 0, 1.7]].map(([x, y, r]) => mesh(new THREE.SphereGeometry(r, 16, 12), w, x, y)));
      g.position.set((i % 2 ? 1 : -1) * rnd(16, 34), rnd(17, 23), 0); return g;
    });
    const stripe = ['#ff3f5f', '#2f9df4', '#ff9f1c', '#8b5cf6'].map((c) => tex(64, 64, (g) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = c;
      for (const x of [-64, 0, 64]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 32, 0); g.lineTo(x + 96, 64); g.lineTo(x + 64, 64); g.fill(); }
    }, [16, 1]));
    const arch = new THREE.TorusGeometry(10.4, 0.62, 14, 60, Math.PI);
    return {
      gate(i) {
        const g = group(mesh(arch, new THREE.MeshPhongMaterial({ map: stripe[i % 4], shininess: 110, specular: 0x555555 }), 0, -0.4));
        g.userData.tint = (b, pulse) => g.scale.set(1, 1 + pulse * 0.05, 1);
        return g;
      },
      update: (t, pulse, dist) => { hills(dist); props(dist); clouds(dist * 0.4); },
    };
  },
};

const bit = {
  id: 'tekbit', name: 'Tek Bit', line: 'Eski bilgisayar ekranı: dünya yalnızca iki ton noktalardan oluşur, renk sadece şekillerde.',
  bg: 0x000000, fog: [30, 135], colors: [0xff3b30, 0xffe100, 0x18b4ff],
  ambient: 0.7, sun: 2.6,
  track: { floor: 0x111111, line: 0xffffff, beat: 0x777777, width: 0.16, glow: 0.12 },
  material: (c) => lambert(c),
  css: { plate: '#14131ad9', bg: '#14131a', ink: '#f2ecd8', dim: '#bdb7a5', accent: '#f2ecd8', on: '#14131a', edge: '#8c8779', k: '#ff5a4f', r: '#ffe100', p: '#3cc0ff', glow: 'none', display: '"Pixelify Sans"' },
  post: `float bayer(vec2 p){ vec2 a = mod(floor(p),4.); vec2 b = floor(a/2.), c = mod(a,2.);
      float m1 = c.x*2.+c.y*3.-c.x*c.y*4., m2 = b.x*2.+b.y*3.-b.x*b.y*4.; return (m1*4.+m2+.5)/16.; }
    void main(){ float s = max(2., floor(res.y/300.)); vec2 cell = floor(vUv*res/s); vec3 c = texture2D(tDiffuse,(cell+.5)*s/res).rgb;
      float hi = max(c.r,max(c.g,c.b)), lo = min(c.r,min(c.g,c.b)), l = dot(c,vec3(.35,.5,.15)), d = bayer(cell);
      vec3 dark = vec3(.078,.075,.102), light = vec3(.95,.925,.847), o = l > d*.92+.04 ? light : dark;
      if (hi-lo > .16) o = hi > d*.85 ? c/hi : dark; gl_FragColor = vec4(o,1.); }`,
  build(root) {
    const moon = mesh(new THREE.SphereGeometry(17, 40, 30), lambert(0xffffff, { fog: false }), 0, 25, -160); root.add(moon);
    const N = 160, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pos.set([rnd(-140, 140), rnd(6, 95), -165], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    root.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false, fog: false })));
    const check = tex(64, 64, (g) => { g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#4a4a4a'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32); }, [20, 20]);
    const ground = mesh(new THREE.PlaneGeometry(168, 168).rotateX(-Math.PI / 2), basic(0xffffff, { map: check }), 0, -0.5, -70); root.add(ground);
    const stone = lambert(0xb8b8b8), shaft = new THREE.CylinderGeometry(1, 1.2, 13, 12), cap = new THREE.BoxGeometry(3.2, 0.9, 3.2), beam = new THREE.BoxGeometry(26, 1.8, 2.4);
    const roof = new THREE.ExtrudeGeometry(new THREE.Shape([[-13.5, 0], [13.5, 0], [0, 5]].map((p) => new THREE.Vector2(...p))), { depth: 2.2, bevelEnabled: false });
    const pyr = scroller(root, 6, 30, (i) => { const m = mesh(new THREE.ConeGeometry(rnd(12, 20), rnd(12, 22), 4), lambert(0x8a8a8a), (i % 2 ? 1 : -1) * rnd(42, 60), 4); m.rotation.y = 0.6; return m; });
    return {
      gate(i) {
        const g = new THREE.Group();
        for (const s of [-1, 1]) g.add(mesh(shaft, stone, s * 11, 6), mesh(cap, stone, s * 11, 12.7), mesh(cap, stone, s * 11, -0.2));
        if (i % 4 === 0) g.add(mesh(beam, stone, 0, 14), mesh(roof, stone, 0, 14.9, -1.1));
        return g;
      },
      update: (t, pulse, dist) => { check.offset.y = (dist / 8.4) % 1; pyr(dist * 0.6); moon.scale.setScalar(1 + pulse * 0.04); },
    };
  },
};

const glass = {
  id: 'vitray', name: 'Vitray', line: 'Karanlık bir katedral, renkli camdan kemerler, yere düşen ışık. Şekiller kesilmiş mücevher.',
  bg: 0x07050d, fog: [45, 130], colors: [0xff2f4f, 0xffb21a, 0x3f7dff], seg: 2, glows: true,
  ambient: 0.9, sun: 2.8, bloom: [0.45, 0.6, 0.3],
  track: { floor: 0x0d0a16, line: 0xc9a25a, beat: 0x3a2d23, width: 0.1, glow: 0.12 },
  material: (c) => new THREE.MeshPhongMaterial({ color: c, emissive: c, emissiveIntensity: 0.3, flatShading: true, shininess: 60, specular: 0xaaaaaa }),
  css: { bg: '#0a0712', ink: '#fbf1dc', dim: '#cbbba0', accent: '#e0b05a', on: '#1a1006', edge: '#6e5836', k: '#ff5a74', r: '#ffb21a', p: '#6d9bff', glow: '0 0 20px #a86a1c', display: '"Grenze Gotisch"' },
  build(root) {
    const jewel = ['#c4122f', '#e88a12', '#1c49c9', '#0f8f62', '#7a1fa8', '#f2c230', '#0e9ab8', '#a80f4f'];
    const shard = (g, pts) => {
      g.fillStyle = pick(jewel); g.beginPath(); pts.forEach((p) => g.lineTo(...p)); g.closePath(); g.fill();
      g.globalAlpha = rnd(0.05, 0.4); g.fillStyle = pick(['#fff', '#000']); g.fill(); g.globalAlpha = 1; g.stroke();
    };
    const mosaic = tex(1024, 1024, (g) => {
      g.strokeStyle = '#05030a'; g.lineWidth = 11; g.lineJoin = 'round';
      const n = 8, s = 1024 / n, J = Array.from({ length: n * n }, () => [rnd(-0.32, 0.32) * s, rnd(-0.32, 0.32) * s]);
      const P = (x, y) => { const j = J[((y + n) % n) * n + ((x + n) % n)]; return [x * s + j[0], y * s + j[1]]; };
      for (let y = -1; y <= n; y++) for (let x = -1; x <= n; x++) {
        const a = P(x, y), b = P(x + 1, y), c = P(x + 1, y + 1), d = P(x, y + 1);
        shard(g, [a, b, c]); shard(g, [a, c, d]);
      }
    }, [1 / 13, 1 / 13]);
    const rose = tex(1024, 1024, (g) => {
      g.translate(512, 512); g.strokeStyle = '#05030a'; g.lineWidth = 12;
      [[500, 32], [400, 24], [290, 16], [170, 8]].forEach(([r, n], k) => {
        const r2 = [400, 290, 170, 60][k];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, m = (a + b) / 2;
          g.fillStyle = jewel[(i % 2 ? k * 2 : k * 2 + 3) % 8]; g.beginPath(); g.moveTo(Math.cos(a) * r2, Math.sin(a) * r2);
          g.lineTo(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93); g.quadraticCurveTo(Math.cos(m) * r * 1.07, Math.sin(m) * r * 1.07, Math.cos(b) * r * 0.93, Math.sin(b) * r * 0.93);
          g.lineTo(Math.cos(b) * r2, Math.sin(b) * r2); g.fill(); g.stroke();
        }
      });
      g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(0, 0, 56, 0, 7); g.fill(); g.stroke();
    });
    const eye = mesh(new THREE.CircleGeometry(12, 64), basic(0xcccccc, { map: rose, fog: false }), 0, 15, -150); root.add(eye);
    const spill = tex(256, 512, (g) => { g.filter = 'blur(14px)'; for (let i = 0; i < 26; i++) { g.fillStyle = pick(jewel); g.fillRect(rnd(0, 220), rnd(20, 200), rnd(20, 60), rnd(30, 80)); } }, [1, 9]);
    root.add(mesh(new THREE.PlaneGeometry(26, 151.2).rotateX(-Math.PI / 2), basic(0xffffff, { map: spill, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.008, -65));
    const hole = pointed(9.4, 5, 16), out = pointed(13.4, 6, 21.5), stoneGeo = sheet(out, 46, 40);
    const glassGeo = band(out, hole), lead = band(pointed(9.7, 5, 16.5), hole), lead2 = band(pointed(13.8, 6, 22.1), out);
    return {
      gate(i) {
        const gold = basic(0x8a6a36);
        if (i % 2) return group(mesh(lead, gold));
        const m = basic(0xffffff, { map: mosaic }), g = group(mesh(stoneGeo, basic(0x0e0b17)), mesh(glassGeo, m, 0, 0, 0.02), mesh(lead, gold, 0, 0, 0.05), mesh(lead2, gold, 0, 0, 0.05));
        g.userData.tint = (b, pulse) => m.color.setScalar(0.62 + pulse * 0.5);
        return g;
      },
      update: (t, pulse, dist) => { spill.offset.y = (dist / 16.8) % 1; eye.rotation.z = t * 0.08; eye.material.color.setScalar(0.6 + pulse * 0.25); },
    };
  },
};

const hifi = {
  id: 'plak', name: 'Plak', line: '70’lerin müzik seti: arkada dönen dev bir plak, iki yanda vuruşla zıplayan ses göstergeleri.',
  bg: 0x1a0c07, fog: [55, 135], colors: [0xff6a1f, 0xfff0cf, 0x18b8a0], round: 0.12,
  ambient: 1.2, sun: 2.3, bloom: [0.25, 0.5, 0.45],
  track: { floor: 0x2a140b, line: 0xe8a23c, beat: 0x6b3a1c, width: 0.12, glow: 0.14 },
  material: (c) => new THREE.MeshPhongMaterial({ color: c, shininess: 70, specular: 0x555555 }),
  css: { plate: '#1e0e08d9', bg: '#1e0e08', ink: '#fff0cf', dim: '#d9b78c', accent: '#ff7a2b', on: '#240d03', edge: '#80502c', k: '#ff7a2b', r: '#fff0cf', p: '#2ecbb2', glow: 'none', display: '"Righteous"' },
  build(root) {
    root.add(backdrop(gradient([0, '#5a1f10'], [0.45, '#a8431a'], [0.6, '#3a170c'], [1, '#1a0c07']), 420, 180, 18));
    const lp = tex(1024, 1024, (g) => {
      g.translate(512, 512); g.fillStyle = '#0d0a0a'; g.beginPath(); g.arc(0, 0, 510, 0, 7); g.fill();
      for (let r = 200; r < 500; r += 5) { g.strokeStyle = `rgba(255,220,180,${r % 45 < 5 ? 0.02 : 0.1})`; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
      for (const a of [0.6, 0.6 + Math.PI]) { const s = g.createConicGradient(a - 0.4, 0, 0); s.addColorStop(0, 'rgba(255,225,190,0)'); s.addColorStop(0.06, 'rgba(255,225,190,.3)'); s.addColorStop(0.13, 'rgba(255,225,190,0)'); g.fillStyle = s; g.beginPath(); g.arc(0, 0, 500, 0, 7); g.fill(); }
      g.fillStyle = '#ff6a1f'; g.beginPath(); g.arc(0, 0, 180, 0, 7); g.fill();
      g.fillStyle = '#fff0cf'; g.beginPath(); g.arc(0, 0, 180, 0, Math.PI); g.fill();
      g.strokeStyle = '#18b8a0'; g.lineWidth = 16; g.beginPath(); g.arc(0, 0, 120, 0, 7); g.stroke();
      g.fillStyle = '#1a0c07'; g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fill();
    });
    const disc = mesh(new THREE.CircleGeometry(33, 80), basic(0xffffff, { map: lp, fog: false, transparent: true }), 0, 16, -148); root.add(disc);
    const ROW = 18, SEG = 13, STEP = 8.4, n = ROW * SEG * 2, wall = new THREE.InstancedMesh(new THREE.BoxGeometry(4.6, 0.7, 0.5), basic(0xffffff), n);
    wall.frustumCulled = false; root.add(wall);
    const M = new THREE.Matrix4(), c = new THREE.Color(), lit = [0x1fb59f, 0xf2b23a, 0xf0502a].map((x) => new THREE.Color(x));
    for (let i = 0; i < n; i++) wall.setMatrixAt(i, M.makeTranslation((i % 2 ? 1 : -1) * 11.5, -1.4 + (Math.floor(i / 2) % SEG) * 1.02, -Math.floor(i / 2 / SEG) * STEP));
    const paintBars = (t, pulse, dist) => {
      const shift = Math.floor(dist / STEP);
      wall.position.z = 12 + (dist % STEP);
      for (let i = 0; i < n; i++) {
        const seg = Math.floor(i / 2) % SEG, row = Math.floor(i / 2 / SEG) + shift, s = i % 2;
        const h = 2.5 + 4.2 * Math.abs(Math.sin(row * 1.9 + s * 2 + Math.floor(t * 5) * 0.7)) + pulse * (3 + 3 * Math.abs(Math.sin(row * 2.7 + s)));
        c.copy(lit[seg < 6 ? 0 : seg < 10 ? 1 : 2]); if (seg > h) c.multiplyScalar(0.13);
        wall.setColorAt(i, c);
      }
      wall.instanceColor.needsUpdate = true;
    };
    paintBars(0, 0, 0);
    const frame = band(pointed(14.6, 13, 13.2, -4).map((p) => p), pointed(14.2, 12.6, 12.8, -4));
    return {
      gate(i) {
        if (i % 2) return new THREE.Group();
        return group(mesh(frame, basic(i % 4 ? 0x7a4320 : 0xe8a23c), 0, 1));
      },
      update(t, pulse, dist) { paintBars(t, pulse, dist); disc.rotation.z = -t * 1.2; disc.scale.setScalar(1 + pulse * 0.03); },
    };
  },
};

export const THEMES = [neon, paper, poster, ink, iznik, whale, toy, bit, glass, hifi];
