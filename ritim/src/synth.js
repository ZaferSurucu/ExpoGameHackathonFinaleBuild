// Bütün sesler tarayıcıda üretilir, hazır ses dosyası yoktur.
// Kademe atlandıkça bütün şarkı yarım ses yukarı taşınır.
let shift = 0;
const hz = (m) => 440 * 2 ** ((m + shift - 69) / 12);
const CHORDS = {
  Am: [45, 57, 60, 64], F: [41, 57, 60, 65], C: [48, 55, 60, 64],
  G: [43, 55, 59, 62], Em: [40, 55, 59, 64], Dm: [50, 57, 62, 65],
};

export class Synth {
  constructor(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.44;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5;
    comp.attack.value = 0.004; comp.release.value = 0.16;
    this.master.connect(comp).connect(ctx.destination);

    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    const ir = ctx.createBuffer(2, len * 1.5, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const r = ir.getChannelData(c);
      for (let i = 0; i < r.length; i++) r[i] = (Math.random() * 2 - 1) * (1 - i / r.length) ** 3;
    }
    this.ir = ir;
  }

  // Her denemenin kendi yolu vardır; ölünce yalnızca o yol susturulur.
  createBus() {
    const { ctx } = this;
    shift = 0; this.groove = 0;
    const out = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 20000;
    out.connect(tone).connect(this.master);
    const duck = ctx.createGain(); duck.connect(out);
    const lead = ctx.createGain(); lead.gain.value = 1.7; lead.connect(out);
    const rev = ctx.createConvolver(); rev.buffer = this.ir;
    const revGain = ctx.createGain(); revGain.gain.value = 0.22;
    rev.connect(revGain).connect(out);
    const send = ctx.createGain(); send.connect(rev); lead.connect(send);
    return { out, tone, duck, lead, send };
  }

  kill(bus) {
    const t = this.ctx.currentTime;
    bus.tone.frequency.setValueAtTime(5000, t);
    bus.tone.frequency.exponentialRampToValueAtTime(120, t + 0.3);
    bus.out.gain.setValueAtTime(1, t);
    bus.out.gain.linearRampToValueAtTime(0, t + 0.45);
    setTimeout(() => bus.tone.disconnect(), 700);
  }

  env(t, peak, dur, dest, attack = 0.003) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(dest);
    return g;
  }

  osc(type, f, t, dur, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(t + dur + 0.02);
    return o;
  }

  hiss(t, dur, peak, type, freq, dest, q = 0.8) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise; n.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    n.connect(f).connect(this.env(t, peak, dur, dest, 0.001));
    n.start(t, Math.random() * 0.9); n.stop(t + dur + 0.02);
    return f;
  }

  kick(bus, t, v = 1) {
    const o = this.osc('sine', 165, t, 0.3, this.env(t, 0.95 * v, 0.3, bus.out, 0.001));
    o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    this.hiss(t, 0.02, 0.25 * v, 'highpass', 3000, bus.out);
    const g = bus.duck.gain;
    g.setValueAtTime(0.25, t); g.linearRampToValueAtTime(1, t + 0.22);
  }

  snare(bus, t, v = 1) {
    this.hiss(t, 0.17, 0.42 * v, 'bandpass', 1900, bus.out);
    this.hiss(t, 0.1, 0.16 * v, 'highpass', 6000, bus.out);
    this.osc('triangle', 195, t, 0.1, this.env(t, 0.3 * v, 0.1, bus.out));
  }

  hat(bus, t, v = 1, open = false) {
    this.hiss(t, open ? 0.15 : 0.04, 0.13 * v, 'highpass', 8500, bus.out);
  }

  crash(bus, t) { this.hiss(t, 1.5, 0.22, 'highpass', 4500, bus.out); }

  bass(bus, t, midi, dur, v = 1) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(170, t + dur);
    f.connect(this.env(t, 0.32 * v, dur, bus.duck));
    this.osc('sawtooth', hz(midi), t, dur, f);
    this.osc('square', hz(midi - 12), t, dur, f);
  }

  pad(bus, t, notes, dur, v = 1, cut = 1300) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = cut;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.055 * v, t + 0.05);
    g.gain.setValueAtTime(0.055 * v, t + dur - 0.06);
    g.gain.linearRampToValueAtTime(0, t + dur);
    f.connect(g); g.connect(bus.duck); g.connect(bus.send);
    for (const m of notes) for (const d of [-9, 9]) this.osc('sawtooth', hz(m), t, dur, f, d);
  }

  riser(bus, t, dur) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise; n.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 2.5;
    f.frequency.setValueAtTime(350, t);
    f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.2, t + dur);
    n.connect(f).connect(g).connect(bus.out);
    n.start(t); n.stop(t + dur);
  }

  // Uzun notada ses, kuyruk bitene kadar sürer ve kuyrukla birlikte kayar.
  hold(peak, note, dest) {
    const g = this.ctx.createGain(), { t, end } = note;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.linearRampToValueAtTime(peak * 0.72, t + 0.12);
    g.gain.setValueAtTime(peak * 0.72, end - 0.07);
    g.gain.linearRampToValueAtTime(0.0001, end + 0.03);
    g.connect(dest); return g;
  }
  glide(param, note, k = 1) {
    let f = hz(note.midi) * k;
    for (const p of note.path) {
      const to = hz(p.midi) * k;
      param.setValueAtTime(f, p.t - 0.02); param.exponentialRampToValueAtTime(to, p.t + 0.05); f = to;
    }
  }

  // Şeklin sesi. Dönen gain ile kaçırılan nota susturulur.
  note(bus, note, level = 0) {
    const { t, shape, midi } = note, long = note.end > t, len = note.end - t + 0.03;
    const g = this.ctx.createGain();
    g.connect(bus.lead);
    const voice = (type, k, dest, d = 0) => {
      const o = this.osc(type, hz(midi) * k, t, len, dest, d); this.glide(o.frequency, note, k); return o;
    };
    if (shape === 0) {          // küp: kısa ve sert synth
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.Q.value = 3;
      f.frequency.setValueAtTime(5200, t);
      f.frequency.exponentialRampToValueAtTime(long ? 1800 : 700, t + 0.2);
      f.connect(long ? this.hold(0.27, note, g) : this.env(t, 0.34, 0.28, g));
      if (long) { voice('square', 1, f); voice('sawtooth', 0.5, f, 6); }
      else { this.osc('square', hz(midi), t, 0.28, f); this.osc('sawtooth', hz(midi - 12), t, 0.28, f, 6); }
    } else if (shape === 1) {   // küre: çan
      const e = long ? this.hold(0.34, note, g) : this.env(t, 0.42, 0.6, g, 0.002);
      const car = long ? voice('sine', 1, e) : this.osc('sine', hz(midi), t, 0.6, e);
      const mg = this.env(t, hz(midi) * 2.4, 0.25, car.frequency, 0.001);
      this.osc('sine', hz(midi) * 3.5, t, 0.25, mg);
      if (long) voice('triangle', 2, this.hold(0.1, note, g));
      else this.osc('sine', hz(midi + 12), t, 0.3, this.env(t, 0.13, 0.3, g));
    } else {                    // kapsül: kayarak giren geniş lead
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 3600;
      f.connect(long ? this.hold(0.2, note, g) : this.env(t, 0.24, 0.42, g, 0.006));
      for (const d of [-14, 0, 14]) {
        if (long) { voice('sawtooth', 1, f, d); continue; }
        const o = this.osc('sawtooth', hz(midi - 2), t, 0.42, f, d);
        o.frequency.exponentialRampToValueAtTime(hz(midi), t + 0.045);
      }
    }
    if (note.arrow > 0) {       // yukarı ok: nota bir oktav yukarı sıçrar
      const e = this.env(t, 0.26, 0.34, g), o = this.osc('triangle', hz(midi), t, 0.34, e);
      o.frequency.exponentialRampToValueAtTime(hz(midi + 12), t + 0.06);
      this.osc('sine', hz(midi + 24), t + 0.05, 0.2, this.env(t + 0.05, 0.1, 0.2, g));
    } else if (note.arrow < 0) { // aşağı ok: tom gibi vurur
      const o = this.osc('sine', 190, t, 0.32, this.env(t, 0.44, 0.32, g, 0.001));
      o.frequency.exponentialRampToValueAtTime(62, t + 0.16);
      this.hiss(t, 0.05, 0.2, 'bandpass', 900, g);
    }
    if (level >= 3 && !long) {  // serinin üçüncü katı: üstten ikinci ses
      const up = note.chord.map((m) => { while (m < midi + 3) m += 12; return m; }).sort((a, b) => a - b)[0];
      this.osc('triangle', hz(up), t, 0.3, this.env(t, 0.2, 0.3, g));
    }
    return g;
  }

  // Kenarda dışa basınca: solda kalın, sağda ince bir el davulu.
  tap(bus, side) {
    const t = this.ctx.currentTime, f = side < 0 ? 210 : 330;
    const o = this.osc('sine', f * 1.5, t, 0.16, this.env(t, 0.34, 0.16, bus.out, 0.001));
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    this.hiss(t, 0.025, 0.16, 'bandpass', side < 0 ? 1400 : 2400, bus.out);
  }
  // Duvar vuruşu: basınca hemen gümler, akor vuruşun tam üstünde patlar ve ritimde yankılanır.
  // Üst üste vuruşlar akoru yukarı taşır.
  slam(bus, side, at, s16, row) {
    const now = this.ctx.currentTime, t = Math.max(now, at);
    const o = this.osc('sine', 150, now, 0.3, this.env(now, 0.6, 0.3, bus.out, 0.001));
    o.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    this.hiss(now, 0.09, 0.34, 'bandpass', side < 0 ? 1100 : 1700, bus.out);
    const base = this.chord.map((m) => m + 12), turn = (row - 1) % 3;
    const notes = base.map((m, i) => m + (i < turn ? 12 : 0));
    this.stab(bus, t, notes, 1);
    [0.5, 0.28, 0.15].forEach((v, i) => {
      const e = at + (i + 1) * 3 * s16;
      if (e > now) this.stab(bus, e, notes.map((m) => m + 12), v);
    });
  }
  stab(bus, t, notes, v) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.3);
    const e = this.env(t, 0.19 * v, 0.36, bus.lead, 0.002);
    f.connect(e);
    for (const m of notes) for (const d of [-8, 8]) this.osc('sawtooth', hz(m), t, 0.36, f, d);
  }
  // Duvar ritmi: panel kaçırılmadıkça çalan el davulları. Her vuruşta bir kat eklenir.
  grooveStep(bus, { t, s, bar }) {
    if (bar.sec.id === 'end') return;
    const drum = { 0: 0, 3: 1, 6: 1, 8: 0, 10: 1, 11: 1, 14: 2 }[s];
    if (drum !== undefined) {
      const f = [175, 262, 350][drum], o = this.osc('sine', f * 1.5, t, 0.17, this.env(t, 0.52, 0.17, bus.out, 0.001));
      o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      this.hiss(t, 0.02, 0.12, 'bandpass', 1900, bus.out);
    }
    if (this.groove >= 2 && s % 8 === 4) for (const d of [0, 0.011, 0.023]) this.hiss(t + d, 0.1, 0.32, 'bandpass', 1300, bus.out, 1.2);
    if (this.groove >= 3 && [0, 3, 6, 9, 12, 14].includes(s)) {   // marimba, melodinin altında kalır
      const m = this.chord[[0, 1, 2, 1, 0, 2][[0, 3, 6, 9, 12, 14].indexOf(s)]];
      const e = this.env(t, 0.3, 0.22, bus.out, 0.001); e.connect(bus.send);
      this.osc('sine', hz(m), t, 0.22, e); this.osc('sine', hz(m) * 4, t, 0.05, this.env(t, 0.05, 0.05, bus.out, 0.001));
    }
  }
  // Tam vuruş: notanın iki oktav üstünde kısa bir çıngırak. Erken basıldıysa notayla aynı ana denk gelir.
  spark(bus, at, midi) {
    const t = Math.max(this.ctx.currentTime, at);
    this.hiss(t, 0.018, 0.3, 'highpass', 5000, bus.out);
    this.osc('triangle', hz(midi + 12), t, 0.16, this.env(t, 0.2, 0.16, bus.lead, 0.001));
    this.osc('sine', hz(midi + 24), t, 0.34, this.env(t, 0.17, 0.34, bus.lead, 0.001));
  }
  // Şarkının sonu: son akor ve yukarı tırmanan kapanış.
  finale(bus, t, s16) {
    this.kick(bus, t); this.crash(bus, t);
    this.pad(bus, t, [this.chord[0] - 12, ...this.chord, this.chord[0] + 12], s16 * 14, 1.6, 2400);
    for (let i = 0; i < 7; i++) {
      const m = this.chord[i % 3] + 12 + 12 * Math.floor(i / 3), at = t + i * s16, d = i === 6 ? 1.4 : 0.35;
      this.osc('triangle', hz(m), at, d, this.env(at, 0.19, d, bus.lead));
    }
  }
  // Yeni kademe: şarkı ölçü başında yarım ses yükselir, üstüne ritimde tırmanan bir dizi gelir.
  lift() { shift++; }
  rise(bus, t, s16, rank) {
    this.crash(bus, t);
    for (let i = 0; i < Math.min(8, 3 + rank); i++) {
      const m = this.chord[i % 3] + 12 + 12 * Math.floor(i / 3), at = t + i * s16;
      this.osc('triangle', hz(m), at, 0.3, this.env(at, 0.17, 0.3, bus.lead));
    }
  }

  // Seri uzadıkça şarkının üstüne binen katlar.
  layers(bus, { t, s, s16, bar }, level) {
    if (['intro', 'end'].includes(bar.sec.id)) return;
    const up = CHORDS[bar.chord].slice(1);
    if (level >= 1 && s % 2 === 1) this.hiss(t, 0.05, s % 4 === 3 ? 0.13 : 0.07, 'bandpass', 5200, bus.out, 1.6);
    if (level >= 2) {
      const e = this.env(t, 0.05, 0.11, bus.duck); e.connect(bus.send);
      this.osc('triangle', hz(up[[0, 1, 2, 1][s % 4]] + (s % 8 < 4 ? 12 : 24)), t, 0.11, e);
    }
    if (level >= 4 && s === 0) this.pad(bus, t, up.map((m) => m + 12), s16 * 16, 0.75, 2600);
  }

  fail() {
    const t = this.ctx.currentTime;
    const o = this.osc('sawtooth', 210, t, 0.4, this.env(t, 0.35, 0.4, this.master));
    o.frequency.exponentialRampToValueAtTime(40, t + 0.38);
    this.hiss(t, 0.25, 0.4, 'lowpass', 1500, this.master);
  }

  // Şarkının bir onaltılığını çalar.
  step(bus, st, level = 0) {
    const { t, s, s16, bar, note } = st;
    const id = bar.sec.id === 'a3' ? 'a2' : bar.sec.id, ch = CHORDS[bar.chord], root = ch[0], up = ch.slice(1);
    const beat = s % 4 === 0, bl = s16 * 16;
    this.chord = up;
    if (note) { note.chord = up; note.gain = this.note(bus, note, level); }
    if (level) this.layers(bus, st, level);
    if (this.groove) this.grooveStep(bus, st);

    if (id === 'intro') {
      if (beat) this.kick(bus, t, 0.8);
      if (s % 4 === 2) this.hat(bus, t, 0.9, true);
      if (bar.last && s >= 12) this.snare(bus, t, 0.4 + (s - 12) * 0.15);
      if (s === 0) this.pad(bus, t, up, bl, 0.8, 700);
    } else if (id === 'a1' || id === 'a2') {
      const full = id === 'a2';
      if (full ? beat : s % 8 === 0) this.kick(bus, t);
      if (s % 8 === 4) full ? this.snare(bus, t, 0.8) : this.hat(bus, t, 1.2, true);
      if (full && s % 4 === 2) this.hat(bus, t, 1);
      if (s % 4 === 2) this.bass(bus, t, root, s16 * 1.8);
      if (s === 0) { this.pad(bus, t, up, bl, 0.8, full ? 1100 : 800); if (bar.i === 0) this.crash(bus, t); }
    } else if (id === 'build') {
      const gap = bar.last && s >= 12;
      if (beat && !gap) this.kick(bus, t, 0.9);
      const every = bar.i < 2 ? 4 : bar.i === 2 ? 2 : 1;
      if (s % every === 0 && !gap) this.snare(bus, t, 0.25 + bar.i * 0.12 + s * 0.01);
      if (s === 0) {
        this.pad(bus, t, up, bar.last ? s16 * 12 : bl, 1, 900 + bar.i * 700);
        if (bar.i === 0) this.riser(bus, t, bl * 3 + s16 * 12);
      }
      if (s % 2 === 0 && !gap) this.bass(bus, t, root, s16 * 1.6, 0.8);
    } else if (id === 'drop' || id === 'drop2') {
      const hot = id === 'drop2';
      if (beat) this.kick(bus, t);
      if (s % 8 === 4) this.snare(bus, t);
      this.hat(bus, t, s % 4 === 2 ? 1.2 : 0.45, s % 4 === 2);
      if (!beat) this.bass(bus, t, root + (hot && s % 4 === 3 ? 12 : 0), s16 * 1.1);
      if (s === 0) { this.pad(bus, t, up, bl, 1.35, hot ? 3200 : 2300); if (bar.i % 8 === 0) this.crash(bus, t); }
      if (bar.i % 8 === 7 && s >= 12) this.snare(bus, t, 0.5);
    } else if (id === 'brk') {
      if (s === 0) {
        this.pad(bus, t, [root, ...up], bl, 1.5, 700 + bar.i * 130);
        this.bass(bus, t, root, s16 * 12, 0.7);
        if (bar.i === 0) this.crash(bus, t);
      }
      if (s % 4 === 2) this.hat(bus, t, 0.5);
      if (bar.i >= 4 && s % 8 === 4) this.snare(bus, t, 0.35);
    } else if (id === 'c') {
      if (s === 0 || s === 6 || s === 10) this.kick(bus, t);
      if (s === 8) this.snare(bus, t, 1.1);
      if (s % 2 === 0) this.hat(bus, t, s % 4 ? 0.9 : 0.5);
      if ([0, 3, 6, 10, 12].includes(s)) this.bass(bus, t, root, s16 * 2);
      if (s === 0) this.pad(bus, t, up, bl, 1, 1500);
    } else if (id === 'e1' || id === 'e4') {   // kolay şarkı: yumuşak ve seyrek
      if (s === 0 || (id === 'e1' && s === 8)) this.kick(bus, t, 0.7);
      if (s % 4 === 2) this.hat(bus, t, 0.5);
      if (s === 0 || s === 10) this.bass(bus, t, root, s16 * 5, 0.65);
      if (s === 0) { this.pad(bus, t, up, bl, 1.1, id === 'e4' ? 1300 : 850); if (bar.i === 0) this.crash(bus, t); }
    } else if (id === 'e2' || id === 'e3' || id === 'e5') {
      const top = id === 'e5';
      if (beat) this.kick(bus, t, 0.85);
      if (s % 8 === 4) this.snare(bus, t, top ? 0.8 : 0.55);
      if (s % 4 === 2) this.hat(bus, t, 0.8, top || id === 'e3');
      if ([0, 3, 6, 10, 14].includes(s)) this.bass(bus, t, root + (top && s === 14 ? 12 : 0), s16 * 2.2, 0.85);
      // Akorlar vuruş aralarında kısa kısa basılır.
      if ([2, 6, 9, 14].includes(s)) this.pad(bus, t, up, s16 * 1.6, top ? 1.7 : 1.2, top ? 2600 : 1700);
      if (s === 0 && bar.i % 4 === 0 && (top || bar.i === 0)) this.crash(bus, t);
      if (bar.last && s >= 12) this.snare(bus, t, 0.3 + (s - 12) * 0.1);
    } else if (id === 'end' && bar.i === 0 && s === 0) {
      this.kick(bus, t); this.crash(bus, t);
      this.pad(bus, t, [root, ...up], bl, 1.4, 1400);
    }
  }
}
