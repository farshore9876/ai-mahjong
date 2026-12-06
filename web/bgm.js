// 背景音乐：全部用 Web Audio 现场合成，不需要任何音频文件，也没有版权问题。五首可选：
//   guzheng 古筝小曲 · jazz 赌场爵士 · lofi 轻松 Lo-fi · festive 喜庆热闹 · suspense 悬疑紧张
// 用法：
//   BGM.start() / BGM.stop()               开始 / 停止（浏览器规定第一次出声前要先点一下页面）
//   BGM.setLevel('off'|'low'|'mid'|'high') 音量；off 会自动停
//   BGM.setStyle('jazz')                    换曲子（正在放的话淡出再淡入）
//   BGM.setMood('calm'|'play'|'tense')      开局前和结算＝calm 舒缓；打牌中＝play；牌墙快摸完＝tense 紧张。下一小节切换
//   BGM.duck(秒)                            有人胡牌时先把音乐压低一会儿
//   BGM.render(秒, mood, style)             离线渲染一段（测试、导出试听用）
// 每首曲子都是 8 小节一轮：和弦进行固定，旋律每轮重新编（A A' B A 结构），所以耐听又不会一直一模一样。
const BGM = (() => {
  const LEVELS = { off: 0, low: 0.45, mid: 0.75, high: 1.05 };
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const chance = p => Math.random() < p;

  // ================= 输出链 =================
  // 各声部 → mix →（直达 + 混响）→ 总音量 → 压限 → 喇叭
  function setup(c) {
    const out = c.createGain(); out.gain.value = 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    out.connect(comp); comp.connect(c.destination);
    const mix = c.createGain(); mix.gain.value = 0.9; mix.connect(out);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;
    const rev = c.createConvolver(); rev.buffer = impulse(c, 2.6);
    const wet = c.createGain(); wet.gain.value = 0.3;
    mix.connect(hp); hp.connect(rev); rev.connect(wet); wet.connect(out);
    const len = Math.floor(c.sampleRate * 2), noise = c.createBuffer(1, len, c.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return { c, out, mix, wet, noise, plucks: new Map(), pans: new Map() };
  }
  function impulse(c, sec) {   // 混响：一段指数衰减的噪声当作「房间」
    const n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.5)) * (i < 200 ? i / 200 : 1);
    }
    return b;
  }
  function route(A, node, pan) {   // 接到 mix 上，可选左右声像（同一个位置共用一个声像节点，省 CPU）
    if (!pan || !A.c.createStereoPanner) return node.connect(A.mix);
    const key = Math.round(pan * 20) / 20;
    let p = A.pans.get(key);
    if (!p) { p = A.c.createStereoPanner(); p.pan.value = key; p.connect(A.mix); A.pans.set(key, p); }
    node.connect(p);
  }
  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function noise(A, t, freq, q, peak, decay, type = 'bandpass', attack = 0.001, pan = 0) {
    const s = A.c.createBufferSource(); s.buffer = A.noise;
    const f = A.c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = A.c.createGain(); env(g, t, peak, attack, decay);
    s.connect(f); f.connect(g); route(A, g, pan);
    s.start(t, Math.random() * Math.max(0, 1.9 - attack - decay), attack + decay + 0.03);
  }
  function tone(A, t, f0, f1, peak, decay, type = 'sine', pan = 0) {
    const o = A.c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + decay);
    const g = A.c.createGain(); env(g, t, peak, 0.002, decay);
    o.connect(g); route(A, g, pan); o.start(t); o.stop(t + decay + 0.05);
  }

  // ================= 乐器 =================
  // 拨弦（古筝、琵琶、低音提琴、拨奏）：Karplus–Strong，第一次用到某个音时算一遍，之后复用
  function pluckBuf(A, midi, bright = 0.33) {
    const key = midi + ':' + bright;
    if (A.plucks.has(key)) return A.plucks.get(key);
    const sr = A.c.sampleRate, f = hz(midi);
    const N = Math.max(2, Math.round(sr / f - 0.5));
    const t60 = midi < 56 ? 2.4 : midi < 70 ? 2.2 : 1.5;
    const rho = 10 ** (-3 / (t60 * f));
    const len = Math.floor(sr * Math.min(3, t60 + 0.3)), buf = A.c.createBuffer(1, len, sr), y = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < N; i++) { lp += (Math.random() * 2 - 1 - lp) * (0.35 + 0.6 * bright); y[i] = lp; }
    for (let i = N; i < len; i++) y[i] = rho * 0.5 * (y[i - N] + (i > N ? y[i - N - 1] : 0));
    let peak = 0; for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(y[i]));
    const fade = Math.floor(sr * 0.05);
    for (let i = 0; i < len; i++) y[i] = y[i] / (peak || 1) * 0.9 * (i > len - fade ? (len - i) / fade : 1);
    const v = { buf, rate: f / (sr / (N + 0.5)) };
    A.plucks.set(key, v);
    return v;
  }
  function pluck(A, t, midi, vol, o = {}) {
    const p = pluckBuf(A, midi, o.bright), c = A.c;
    const src = c.createBufferSource(); src.buffer = p.buf;
    if (o.slide) {                                        // 从下面滑上来（按滑音）
      src.playbackRate.setValueAtTime(p.rate * 0.8909, t);
      src.playbackRate.exponentialRampToValueAtTime(p.rate, t + 0.1);
    } else src.playbackRate.setValueAtTime(p.rate, t);
    let end = t + p.buf.duration / p.rate;
    if (o.vib) {                                          // 长音揉弦
      const l = c.createOscillator(); l.frequency.value = 5.3;
      const lg = c.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(p.rate * 0.008, t + 0.45);
      l.connect(lg); lg.connect(src.playbackRate); l.start(t); l.stop(end);
    }
    const g = c.createGain(); g.gain.setValueAtTime(vol, t);
    if (o.hold) { g.gain.setTargetAtTime(0.0001, t + o.hold, 0.05); end = Math.min(end, t + o.hold + 0.35); }   // 手按住弦止音
    let node = g;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); node = f; }
    src.connect(g); route(A, node, o.pan);
    src.start(t); src.stop(end);
  }
  // 钢琴：带泛音的波形 + 越来越暗的低通，按住 len 秒后松开
  function piano(A, t, midi, vol, len = 1, o = {}) {
    const c = A.c, f = hz(midi);
    if (!A.pianoWave) {
      const amps = [0, 1, 0.55, 0.32, 0.2, 0.12, 0.07, 0.04, 0.025];
      A.pianoWave = c.createPeriodicWave(new Float32Array(amps.length), new Float32Array(amps));
    }
    const osc = c.createOscillator(); osc.setPeriodicWave(A.pianoWave); osc.frequency.value = f; osc.detune.value = (Math.random() - 0.5) * 5;
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 0.4; flt.frequency.value = Math.min(7000, f * 5);
    const g = c.createGain(), decay = Math.max(0.35, 2.4 - (midi - 48) * 0.045);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.setTargetAtTime(0.0001, t + 0.004, decay / 3);
    g.gain.setTargetAtTime(0.0001, t + len, 0.07);
    osc.connect(flt); flt.connect(g); route(A, g, o.pan);
    osc.start(t); osc.stop(t + Math.min(len + 0.3, decay * 1.6 + 0.1));
    if (o.hammer) noise(A, t, 2600, 1, vol * 0.12, 0.012, 'bandpass', 0.001, o.pan);   // 琴槌敲弦的一下
  }
  // 电钢琴（Rhodes 味）：FM 合成，起音像敲铃，之后变圆润
  function ep(A, t, midi, vol, len = 1.4, o = {}) {
    const c = A.c, f = hz(midi);
    const car = c.createOscillator(); car.frequency.value = f; car.detune.value = (Math.random() - 0.5) * 8;
    const mod = c.createOscillator(); mod.frequency.value = f;
    const mg = c.createGain(); mg.gain.setValueAtTime(f * 1.3, t); mg.gain.exponentialRampToValueAtTime(f * 0.06, t + 0.6);
    mod.connect(mg); mg.connect(car.frequency);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.setTargetAtTime(vol * 0.35, t + 0.006, 0.3);
    g.gain.setTargetAtTime(0.0001, t + len, 0.12);
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = o.lp || 2600;
    car.connect(g); g.connect(flt); route(A, flt, o.pan);
    const stop = t + len + 0.7; car.start(t); mod.start(t); car.stop(stop); mod.stop(stop);
  }
  // 铃：FM 合成的金属铃声
  function bell(A, t, midi, vol, o = {}) {
    const c = A.c, f = hz(midi);
    const car = c.createOscillator(); car.frequency.value = f;
    const mod = c.createOscillator(); mod.frequency.value = f * 3.5;
    const mg = c.createGain(); mg.gain.setValueAtTime(f * 2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 1.6);
    mod.connect(mg); mg.connect(car.frequency);
    const g = c.createGain(); env(g, t, vol, 0.002, o.decay || 2.6);
    car.connect(g); route(A, g, o.pan);
    const stop = t + (o.decay || 2.6) + 0.1; car.start(t); mod.start(t); car.stop(stop); mod.stop(stop);
  }
  // 低音：圆润的正弦低音（Lo-fi 用）
  function sub(A, t, midi, vol, len) {
    const c = A.c, o = c.createOscillator(); o.type = 'sine'; o.frequency.value = hz(midi);
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = hz(midi + 12);
    const g2 = c.createGain(); g2.gain.value = 0.18; o2.connect(g2);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.setTargetAtTime(vol * 0.6, t + 0.02, 0.3); g.gain.setTargetAtTime(0.0001, t + len, 0.07);
    o.connect(g); g2.connect(g); route(A, g);
    o.start(t); o2.start(t); o.stop(t + len + 0.4); o2.stop(t + len + 0.4);
  }
  // 铺底：两组微微失谐的三角波，慢慢起、慢慢落
  function pad(A, t, notes, dur, vol, cutoff = 850) {
    const c = A.c;
    for (const m of notes) for (const [det, pan] of [[-7, -0.45], [6, 0.45]]) {
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = det;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(1.1, dur * 0.4));
      g.gain.setValueAtTime(vol, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.7);
      o.connect(f); f.connect(g); route(A, g, pan);
      o.start(t); o.stop(t + dur + 0.8);
    }
  }
  // 弦乐震音（悬疑用）：锯齿波 + 低通 + 快速抖动的音量
  function strings(A, t, notes, dur, vol, rate = 8) {
    const c = A.c;
    for (const [i, m] of notes.entries()) {
      const pan = (i % 2 ? 0.4 : -0.4);
      const lfo = c.createOscillator(); lfo.frequency.value = rate + Math.random();
      const depth = c.createGain(); depth.gain.value = 0.45; lfo.connect(depth);
      const trem = c.createGain(); trem.gain.value = 0.55; depth.connect(trem.gain);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.8, dur * 0.3));
      g.gain.setValueAtTime(vol, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 650;
      for (const det of [-8, 7]) {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
        o.connect(trem); o.start(t); o.stop(t + dur + 0.7);
      }
      trem.connect(g); g.connect(f); route(A, f, pan);
      lfo.start(t); lfo.stop(t + dur + 0.7);
    }
  }
  // 笛子（喜庆用）：三角波 + 气声，起音从下面滑上来，长音带颤音
  function dizi(A, t, midi, len, vol) {
    const c = A.c, f = hz(midi);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
    g.gain.setValueAtTime(vol, t + Math.max(0.04, len - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.06);
    const lfo = c.createOscillator(); lfo.frequency.value = 5.8;
    const ld = c.createGain(); ld.gain.setValueAtTime(0, t); ld.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(0.35, len)); lfo.connect(ld);
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 5200;
    const o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(f * 0.97, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    ld.connect(o.frequency); o.connect(g);
    o.start(t); o.stop(t + len + 0.1);
    g.connect(flt); route(A, flt, 0.15);
    lfo.start(t); lfo.stop(t + len + 0.1);
    if (len >= 0.2) noise(A, t, f * 1.5, 2, vol * 0.1, len, 'bandpass', 0.03, 0.15);   // 气声
  }
  // ---- 打击乐 ----
  function kick(A, t, vol) { tone(A, t, 130, 42, vol, 0.3); noise(A, t, 3000, 1, vol * 0.08, 0.004, 'highpass'); }
  function snare(A, t, vol, lp = 0) {
    noise(A, t, lp || 1900, 0.8, vol, 0.15, lp ? 'lowpass' : 'bandpass');
    tone(A, t, 190, 160, vol * 0.45, 0.08, 'triangle');
  }
  function hat(A, t, vol, open) { noise(A, t, 7500, 0.7, vol, open ? 0.26 : 0.04, 'highpass', 0.001, 0.25); }
  function ride(A, t, vol) { noise(A, t, 6800, 0.6, vol * 1.1, 0.32, 'bandpass', 0.001, 0.3); }
  function brush(A, t, vol) { noise(A, t, 2600, 0.5, vol, 0.14, 'bandpass', 0.02, -0.2); }
  function wood(A, t, vol, hi) {   // 木鱼「笃」
    tone(A, t, hi ? 1180 : 860, hi ? 1040 : 760, vol, 0.08);
    noise(A, t, 2400, 2, vol * 0.4, 0.012);
  }
  function drum(A, t, vol) {       // 小堂鼓「咚」
    tone(A, t, 150, 58, vol, 0.34);
    noise(A, t, 380, 0.7, vol * 0.35, 0.06, 'lowpass');
  }
  function bigDrum(A, t, vol) {    // 大鼓
    tone(A, t, 96, 52, vol, 0.45);
    noise(A, t, 300, 0.7, vol * 0.4, 0.1, 'lowpass');
  }
  function cymbal(A, t, vol) {     // 镲「锵」
    noise(A, t, 5200, 0.4, vol, 0.34, 'bandpass', 0.001, -0.15);
    noise(A, t, 9000, 0.7, vol * 0.5, 0.18, 'highpass', 0.001, 0.15);
  }
  function smallGong(A, t, vol) {  // 小锣「台」：音高往上挑
    tone(A, t, 620, 840, vol, 0.7);
    tone(A, t, 620 * 1.6, 840 * 1.6, vol * 0.3, 0.45);
  }
  function lowGong(A, t, vol) {    // 低沉的锣 / 电影里的「咚——」
    for (const [r, v, d] of [[1, 1, 2.6], [1.48, 0.4, 1.8], [2.1, 0.25, 1.2], [2.7, 0.15, 0.9]]) tone(A, t, 74 * r, 70 * r, vol * v, d);
    noise(A, t, 200, 0.6, vol * 0.5, 0.25, 'lowpass');
  }
  function heartbeat(A, t, vol) { tone(A, t, 70, 45, vol, 0.22); tone(A, t + 0.2, 64, 42, vol * 0.65, 0.2); }
  function crackle(A, t, dur, vol) {   // 黑胶底噪（Lo-fi）
    if (!A.crackle) {
      const sr = A.c.sampleRate, n = sr * 4, b = A.c.createBuffer(1, n, sr), d = b.getChannelData(0);
      let lp = 0;
      for (let i = 0; i < n; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.05; d[i] = lp * 0.5 + (Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.9 : 0); }
      A.crackle = b;
    }
    const s = A.c.createBufferSource(); s.buffer = A.crackle;
    const f = A.c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2500; f.Q.value = 0.3;
    const g = A.c.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); route(A, g);
    s.start(t, Math.random() * Math.max(0, 4 - dur), dur);
  }

  // ================= 编旋律（各曲通用）=================
  // 8 小节一轮，A A' B A：节奏型从曲子的 rhy 里挑，音高在音阶里随机游走，强拍落在当前和弦音上
  const pcsOf = ch => ch.pcs || ch.voicing.map(m => m % 12);
  function makeMelody(st, mood) {
    const at = new Map(), SC = st.scale, pool = st.rhy && st.rhy[mood];
    if (!SC || !pool) return at;
    const rA = pick(pool), rB = pick(pool);
    const walk = n => Array.from({ length: n }, () => pick([-2, -1, -1, 0, 1, 1, 2]));
    const cA = walk(rA.length), cB = walk(rB.length), cA2 = cA.slice();
    for (let k = 0; k < 2; k++) cA2[Math.floor(Math.random() * cA2.length)] = pick([-1, 1, 2]);
    const lo = 1, hi = SC.length - 2, center = st.center ?? Math.floor(SC.length / 2);
    [[rA, cA], [rA, cA2], [rB, cB], [rA, cA]].forEach(([r, c], ph) => {
      let idx = center + (ph === 2 ? 1 : 0);
      r.forEach(([st0, len], i) => {
        const step = ph * 16 + st0, chord = chordAt(st, step);
        idx = Math.max(lo, Math.min(hi, idx + c[i]));
        if (st0 % 4 === 0 || i === r.length - 1) {          // 强拍和乐句结尾：靠到和弦音上
          const pcs = pcsOf(chord); let best = idx, bd = 99;
          SC.forEach((m, j) => { if (pcs.includes(m % 12) && Math.abs(j - idx) < bd) { best = j; bd = Math.abs(j - idx); } });
          idx = best;
        }
        at.set(step, { len, midi: SC[idx], slide: len >= 2 && chance(0.18), vib: len >= 4 });
      });
    });
    return at;
  }
  // 和弦：prog 每小节一个；写成数组 [前半, 后半] 就是一小节两个和弦
  function chordAt(st, step) {
    const bar = st.prog[Math.floor(step / 8) % 8];
    return Array.isArray(bar) ? bar[(step % 8) < 4 ? 0 : 1] : bar;
  }

  // ================= 五首曲子 =================
  const STYLES = {};

  // ---- 1. 古筝小曲：D 大调五声音阶，I–V–vi–iii–IV–I–IV–V ----
  STYLES.guzheng = {
    label: '古筝小曲', gain: 1, wet: 0.32, swing: 0.5, center: 5,
    moods: {
      calm:  { bpm: 66, wood: 0,   drum: 0, bassHits: [0],          chord: 0,    pad: 1,    mel: 0.85 },
      play:  { bpm: 78, wood: 0.5, drum: 0, bassHits: [0, 4],       chord: 0.5,  pad: 0.75, mel: 1 },
      tense: { bpm: 92, wood: 1,   drum: 1, bassHits: [0, 2, 4, 6], chord: 0.35, pad: 0.55, mel: 1 },
    },
    prog: [
      { bass: 50, voicing: [50, 54, 57], pcs: [2, 6, 9] },   // D
      { bass: 45, voicing: [49, 52, 57], pcs: [9, 4] },      // A
      { bass: 47, voicing: [50, 54, 59], pcs: [11, 2, 6] },  // Bm
      { bass: 42, voicing: [49, 54, 57], pcs: [6, 9] },      // F#m
      { bass: 43, voicing: [50, 55, 59], pcs: [2, 11] },     // G
      { bass: 50, voicing: [50, 54, 57], pcs: [2, 6, 9] },   // D
      { bass: 43, voicing: [50, 55, 59], pcs: [2, 11] },     // G
      { bass: 45, voicing: [49, 52, 57], pcs: [9, 4] },      // A
    ],
    scale: [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86],
    rhy: {
      calm: [[[0, 4], [4, 4], [8, 8]], [[0, 6], [6, 2], [8, 8]], [[0, 4], [4, 2], [6, 2], [8, 8]], [[0, 8], [8, 4], [12, 4]]],
      play: [[[0, 3], [3, 1], [4, 2], [6, 2], [8, 4], [12, 4]], [[0, 2], [2, 2], [4, 3], [7, 1], [8, 8]],
        [[0, 4], [4, 2], [6, 1], [7, 1], [8, 2], [10, 2], [12, 4]], [[0, 1], [1, 1], [2, 2], [4, 4], [8, 3], [11, 1], [12, 4]],
        [[0, 6], [6, 2], [8, 4], [12, 2], [14, 2]]],
      tense: [[[0, 1], [1, 1], [2, 1], [3, 1], [4, 2], [6, 2], [8, 2], [10, 1], [11, 1], [12, 4]],
        [[0, 2], [2, 1], [3, 1], [4, 2], [6, 2], [8, 1], [9, 1], [10, 2], [12, 2], [14, 2]],
        [[0, 3], [3, 1], [4, 1], [5, 1], [6, 2], [8, 3], [11, 1], [12, 4]]],
    },
    enter(A, t, mood) { if (mood !== 'calm') this.scale.forEach((m, i) => pluck(A, t + i * 0.045, m, 0.12 * (0.45 + 0.55 * i / 11), { pan: 0.2 })); },   // 刮奏
    step(A, S, s, t, dur, M) {
      const inBar = s % 8, bar = s >> 3, ch = chordAt(this, s);
      if (inBar === 0) pad(A, t, ch.voicing, dur * 8, 0.022 * M.pad);
      if (M.bassHits.includes(inBar)) pluck(A, t, inBar === 0 ? ch.bass : ch.bass + (inBar === 2 ? 12 : 7), inBar === 0 ? 0.34 : 0.2, { lp: 900 });
      if (M.chord && (inBar === 2 || inBar === 6) && chance(M.chord)) {
        pluck(A, t, ch.voicing[0] + 12, 0.09, { pan: -0.3, lp: 2400 }); pluck(A, t + 0.03, ch.voicing[1] + 12, 0.08, { pan: -0.3, lp: 2400 });
      }
      const n = S.cycle.get(s);
      if (n && (M.mel >= 1 || chance(M.mel) || inBar === 0)) pluck(A, t, n.midi, 0.3, { pan: 0.18, slide: n.slide, vib: n.vib });
      if (M.wood) {
        if ((inBar === 2 || inBar === 6) && chance(M.wood)) wood(A, t, 0.11, inBar === 6);
        if (S.mood === 'tense' && inBar % 2 === 1 && chance(0.35)) wood(A, t, 0.06, true);
      }
      if (M.drum && inBar === 0) drum(A, t, bar % 2 ? 0.22 : 0.3);
      if (M.drum && inBar === 5 && chance(0.5)) drum(A, t, 0.14);
    },
  };

  // ---- 2. 赌场爵士：F 大调，钢琴三重奏（钢琴 + 低音提琴 + 鼓），摇摆八分音符 ----
  // Fmaj7 | D7 | Gm7 | C7 | Am7 | D7 | Gm7 C7 | Fmaj7
  const J = (bass, iv, voicing) => ({ bass, iv, voicing });
  STYLES.jazz = {
    label: '赌场爵士', gain: 0.5, wet: 0.16, swing: 0.64, center: 6,
    moods: {
      calm:  { bpm: 100, walk: false, ride: false, brushes: true, comp: 0.7, mel: 0.6 },
      play:  { bpm: 132, walk: true,  ride: true,  brushes: false, comp: 1,  mel: 1 },
      tense: { bpm: 158, walk: true,  ride: true,  brushes: false, comp: 1,  mel: 1, busy: true },
    },
    prog: [
      J(41, [0, 4, 7, 11], [57, 60, 64, 67]),   // Fmaj7
      J(38, [0, 4, 7, 10], [54, 60, 64, 69]),   // D7
      J(43, [0, 3, 7, 10], [58, 62, 65, 69]),   // Gm7
      J(36, [0, 4, 7, 10], [52, 58, 62, 69]),   // C7
      J(45, [0, 3, 7, 10], [60, 64, 67, 71]),   // Am7
      J(38, [0, 4, 7, 10], [54, 60, 64, 69]),   // D7
      [J(43, [0, 3, 7, 10], [58, 62, 65, 69]), J(36, [0, 4, 7, 10], [52, 58, 62, 69])],   // Gm7 C7
      J(41, [0, 4, 7, 11], [57, 60, 64, 67]),   // Fmaj7
    ],
    scale: [65, 67, 69, 70, 72, 74, 76, 77, 79, 81, 82, 84, 86],
    rhy: {
      calm: [[[0, 3], [4, 2], [6, 2], [8, 6]], [[2, 2], [4, 4], [10, 2], [12, 4]], [[0, 4], [5, 1], [6, 2], [8, 8]]],
      play: [[[0, 1], [1, 1], [2, 1], [3, 2], [5, 1], [6, 2], [8, 3], [11, 1], [12, 1], [13, 3]],
        [[1, 1], [2, 1], [3, 1], [4, 2], [6, 2], [9, 1], [10, 1], [11, 1], [12, 4]],
        [[0, 2], [3, 1], [4, 1], [5, 1], [6, 2], [8, 1], [9, 1], [10, 2], [12, 2], [14, 2]],
        [[0, 3], [3, 1], [4, 2], [7, 1], [8, 4], [13, 1], [14, 2]]],
      tense: [[[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 2], [14, 2]],
        [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 2], [10, 1], [11, 1], [12, 4]]],
    },
    walk(S, s) {   // 行走低音：每拍一个音，换和弦时弹根音，下一拍要换和弦时用半音靠过去
      const ch = chordAt(this, s), nextCh = chordAt(this, (s + 2) % 64);
      let m;
      if (s % 8 === 0 || ch !== chordAt(this, (s + 62) % 64)) m = ch.bass;
      else if (nextCh !== ch) m = nextCh.bass + pick([-1, 1]);
      else m = ch.bass + pick([ch.iv[1], ch.iv[2], ch.iv[3], 12, ch.iv[2]]);
      while (m > 52) m -= 12;
      while (m < 33) m += 12;
      return m;
    },
    step(A, S, s, t, dur, M) {
      const inBar = s % 8, ch = chordAt(this, s), beat = dur * 2;
      // 低音提琴
      if (M.walk) {
        if (inBar % 2 === 0) pluck(A, t, this.walk(S, s), 0.34, { lp: 750, hold: beat * 0.92 });
        else if (M.busy && chance(0.12)) pluck(A, t, ch.bass + 7 > 52 ? ch.bass - 5 : ch.bass + 7, 0.18, { lp: 750, hold: dur * 0.8 });
      } else if (inBar === 0 || inBar === 4) pluck(A, t, inBar === 0 ? ch.bass : ch.bass + 7 > 52 ? ch.bass - 5 : ch.bass + 7, 0.32, { lp: 700, hold: beat * 1.9 });
      // 钢琴伴奏：每小节挑一种节奏型
      const comp = S.cache.comp[s >> 3];
      if (comp.includes(inBar) && chance(M.comp)) {
        const len = inBar % 2 ? dur * 1.4 : dur * 1.8;
        (M.busy ? ch.voicing.slice(1) : ch.voicing).forEach((m, i) => piano(A, t + i * 0.006, m, 0.085, len, { pan: -0.25 }));
      }
      // 鼓：镲片「叮、叮嗒、叮、叮嗒」，踩镲在 2、4 拍；舒缓时用鼓刷
      if (M.ride) {
        if (inBar % 2 === 0) ride(A, t, inBar === 2 || inBar === 6 ? 0.06 : 0.045);
        if (inBar === 3 || inBar === 7) ride(A, t, 0.032);
        if (inBar === 2 || inBar === 6) hat(A, t, 0.05);
        if (M.busy && inBar === 7 && chance(0.4)) snare(A, t, 0.06);
      }
      if (M.brushes) {
        if (inBar % 2 === 0) brush(A, t, inBar === 2 || inBar === 6 ? 0.09 : 0.05);
        if (inBar === 2 || inBar === 6) hat(A, t, 0.03);
      }
      // 右手旋律
      const n = S.cycle.get(s);
      if (n && (M.mel >= 1 || chance(M.mel))) piano(A, t, n.midi, 0.15, Math.max(dur * 0.9, n.len * dur * 0.95), { pan: 0.2, hammer: true });
    },
    prepare(S) { S.cache.comp = Array.from({ length: 8 }, () => pick([[0, 3], [2, 5], [0, 6], [3, 6], [1, 4], [0, 3, 6], [2, 7]])); },
  };

  // ---- 3. 轻松 Lo-fi：C 大调，电钢琴 + 低音 + 松垮的鼓 + 黑胶底噪 ----
  // Dm9 | G13 | Cmaj9 | Am9 | Dm9 | G13 | Cmaj9 | E7(b9)→Am
  STYLES.lofi = {
    label: '轻松 Lo-fi', gain: 0.35, wet: 0.22, swing: 0.58, center: 3,
    moods: {
      calm:  { bpm: 68, drums: false, mel: 0.6, stab: 0.3, hold: 7 },
      play:  { bpm: 80, drums: true,  mel: 0.8, stab: 0.55, hold: 5 },
      tense: { bpm: 90, drums: true,  mel: 1,   stab: 0.7, hold: 4.5, busy: true },
    },
    prog: [
      { bass: 38, voicing: [53, 57, 60, 64] },   // Dm9
      { bass: 43, voicing: [53, 59, 64, 69] },   // G13
      { bass: 36, voicing: [52, 59, 62, 67] },   // Cmaj9
      { bass: 45, voicing: [55, 60, 64, 71] },   // Am9
      { bass: 38, voicing: [53, 57, 60, 64] },   // Dm9
      { bass: 43, voicing: [53, 59, 64, 69] },   // G13
      { bass: 36, voicing: [52, 59, 62, 67] },   // Cmaj9
      { bass: 40, voicing: [56, 62, 65, 71], pcs: [4, 8, 11, 2, 5] },   // E7b9
    ],
    scale: [72, 74, 76, 79, 81, 84, 86, 88, 91],
    rhy: {
      calm: [[[4, 4], [12, 4]], [[2, 2], [4, 6]], [[6, 2], [8, 8]]],
      play: [[[2, 2], [4, 4], [10, 2], [12, 4]], [[0, 3], [3, 1], [4, 4], [12, 2]], [[6, 2], [8, 3], [11, 1], [12, 4]]],
      tense: [[[0, 2], [2, 1], [3, 1], [4, 4], [8, 2], [10, 2], [12, 4]], [[1, 1], [2, 2], [4, 2], [6, 2], [8, 4], [12, 2], [14, 2]]],
    },
    step(A, S, s, t, dur, M) {
      const inBar = s % 8, ch = chordAt(this, s);
      if (inBar === 0) {
        crackle(A, t, dur * 8 + 0.05, 0.035);
        ch.voicing.forEach((m, i) => ep(A, t + i * 0.018, m, 0.07, dur * M.hold, { lp: 2200, pan: -0.15 }));
        sub(A, t, ch.bass, 0.3, dur * Math.min(6, M.hold));
      }
      if (inBar === 5) { if (chance(0.7)) sub(A, t, ch.bass + (chance(0.5) ? 12 : 7), 0.22, dur * 2); if (chance(M.stab)) ch.voicing.slice(1).forEach((m, i) => ep(A, t + i * 0.015, m, 0.05, dur * 1.2, { lp: 2000, pan: -0.15 })); }
      if (M.drums) {
        if (inBar === 0 || inBar === 5 || (inBar === 3 && chance(0.35))) kick(A, t, inBar === 0 ? 0.42 : 0.32);
        if (inBar === 2 || inBar === 6) snare(A, t, 0.13, 3200);
        hat(A, t, inBar % 2 ? 0.018 : 0.03, inBar === 7 && chance(0.2));
        if (M.busy && inBar % 2 === 1) hat(A, t + dur * 0.5, 0.012);
      } else if (inBar % 2 === 0) hat(A, t, 0.012);
      const n = S.cycle.get(s);
      if (n && (M.mel >= 1 || chance(M.mel))) (chance(0.3) ? bell(A, t, n.midi, 0.035, { decay: 1.6, pan: 0.25 }) : ep(A, t, n.midi, 0.075, n.len * dur, { lp: 3000, pan: 0.25 }));
    },
  };

  // ---- 4. 喜庆热闹：G 大调五声音阶，笛子 + 琵琶 + 锣鼓 ----
  // G | G | C | G | Em | C | D | G
  STYLES.festive = {
    label: '喜庆热闹', gain: 0.5, wet: 0.22, swing: 0.5, center: 5,
    moods: {
      calm:  { bpm: 100, perc: 0, arp: 2, mel: 0.85 },
      play:  { bpm: 124, perc: 1, arp: 1, mel: 1 },
      tense: { bpm: 140, perc: 2, arp: 1, mel: 1 },
    },
    prog: [
      { bass: 43, voicing: [67, 71, 74], pcs: [7, 11, 2] },   // G
      { bass: 43, voicing: [67, 71, 74], pcs: [7, 11, 2] },   // G
      { bass: 48, voicing: [64, 67, 72], pcs: [0, 4, 7] },    // C
      { bass: 43, voicing: [67, 71, 74], pcs: [7, 11, 2] },   // G
      { bass: 40, voicing: [64, 67, 71], pcs: [4, 7, 11] },   // Em
      { bass: 48, voicing: [64, 67, 72], pcs: [0, 4, 7] },    // C
      { bass: 50, voicing: [66, 69, 74], pcs: [2, 6, 9] },    // D
      { bass: 43, voicing: [67, 71, 74], pcs: [7, 11, 2] },   // G
    ],
    scale: [67, 69, 71, 74, 76, 79, 81, 83, 86, 88, 91],
    rhy: {
      calm: [[[0, 4], [4, 2], [6, 2], [8, 8]], [[0, 2], [2, 2], [4, 4], [8, 4], [12, 4]]],
      play: [[[0, 1], [1, 1], [2, 2], [4, 1], [5, 1], [6, 2], [8, 2], [10, 1], [11, 1], [12, 4]],
        [[0, 2], [2, 1], [3, 1], [4, 2], [6, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 2], [14, 2]],
        [[0, 3], [3, 1], [4, 2], [6, 2], [8, 3], [11, 1], [12, 4]]],
      tense: [[[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 2], [8, 1], [9, 1], [10, 1], [11, 1], [12, 2], [14, 2]],
        [[0, 2], [2, 1], [3, 1], [4, 1], [5, 1], [6, 2], [8, 2], [10, 1], [11, 1], [12, 4]]],
    },
    enter(A, t, mood) { if (mood !== 'calm') { lowGong(A, t, 0.18); cymbal(A, t, 0.16); } },
    step(A, S, s, t, dur, M) {
      const inBar = s % 8, bar = s >> 3, ch = chordAt(this, s);
      // 琵琶 / 扬琴：分解和弦
      if (inBar % M.arp === 0) pluck(A, t, ch.voicing[(inBar / M.arp) % ch.voicing.length] + (inBar >= 4 ? 12 : 0), 0.1, { bright: 0.7, pan: -0.3, hold: dur * 2.5 });
      if (inBar === 0 || inBar === 4) pluck(A, t, ch.bass, 0.28, { lp: 800, hold: dur * 3.8 });
      // 锣鼓：咚 咚 锵，咚锵 咚锵
      if (M.perc) {
        if ([0, 2, 4, 5].includes(inBar)) bigDrum(A, t, inBar === 0 ? 0.36 : 0.26);
        if (inBar === 4 || inBar === 6 || (inBar === 0 && bar % 2 === 0)) cymbal(A, t, inBar === 4 ? 0.12 : 0.09);
        if (M.perc > 1 && (inBar === 3 || inBar === 7)) drum(A, t, 0.16);
        if (bar % 4 === 3 && inBar === 6) smallGong(A, t, 0.1);
      } else if (inBar === 0) { bigDrum(A, t, 0.2); if (bar % 2 === 0) cymbal(A, t, 0.06); }
      // 笛子主旋律，偶尔带个倚音
      const n = S.cycle.get(s);
      if (n && (M.mel >= 1 || chance(M.mel))) {
        const len = n.len * dur * 0.92;
        if (len > 0.18 && t > 0.1 && chance(0.25)) { const up = this.scale[Math.min(this.scale.length - 1, this.scale.indexOf(n.midi) + 1)]; dizi(A, t - 0.06, up, 0.055, 0.09); }
        dizi(A, t, n.midi, len, 0.13);
      }
    },
  };

  // ---- 5. 悬疑紧张：D 小调，弦乐震音 + 低音拨奏 + 心跳 + 钟表滴答 + 远处的铃 ----
  // Dm | Dm | Bb | A | Dm | Dm | Eb | A
  STYLES.suspense = {
    label: '悬疑紧张', gain: 1, wet: 0.42, swing: 0.5,
    moods: {
      calm:  { bpm: 76,  ost: 2, beat: 0, tick: 0, trem: 6 },
      play:  { bpm: 92,  ost: 1, beat: 1, tick: 2, trem: 8 },
      tense: { bpm: 112, ost: 1, beat: 2, tick: 1, trem: 11, boom: true },
    },
    prog: [
      { bass: 38, voicing: [50, 57, 62], ost: [0, 0, 12, 0, 1, 0, 7, 0] },   // Dm
      { bass: 38, voicing: [50, 57, 62], ost: [0, 0, 7, 0, 8, 0, 7, 3] },    // Dm
      { bass: 34, voicing: [46, 53, 62], ost: [0, 0, 12, 0, 7, 0, 5, 0] },   // Bb
      { bass: 33, voicing: [45, 52, 61], ost: [0, 0, 12, 0, 7, 0, 4, 1] },   // A
      { bass: 38, voicing: [50, 57, 62], ost: [0, 0, 12, 0, 1, 0, 7, 0] },   // Dm
      { bass: 38, voicing: [50, 57, 62], ost: [0, 3, 7, 0, 8, 7, 3, 0] },    // Dm
      { bass: 39, voicing: [51, 58, 63], ost: [0, 0, 12, 0, 7, 0, 6, 0] },   // Eb
      { bass: 33, voicing: [45, 52, 61], ost: [0, 0, 12, 0, 7, 4, 1, 0] },   // A
    ],
    enter(A, t, mood) { if (mood === 'tense') lowGong(A, t, 0.3); },
    step(A, S, s, t, dur, M) {
      const inBar = s % 8, bar = s >> 3, ch = chordAt(this, s);
      if (inBar === 0) strings(A, t, ch.voicing, dur * 8, 0.035, M.trem);
      if (inBar % M.ost === 0) pluck(A, t, ch.bass + 12 + ch.ost[inBar], inBar === 0 ? 0.26 : 0.18, { lp: 1300, hold: dur * 0.6, pan: -0.1 });
      if (M.beat && (inBar === 0 || (M.beat > 1 && inBar === 4))) heartbeat(A, t, 0.34);
      if (M.tick && inBar % M.tick === 0) wood(A, t, inBar % 4 === 0 ? 0.045 : 0.03, true);
      if (inBar === 0 && bar % 2 === 1 && chance(0.6)) bell(A, t + dur * pick([2, 3, 4]), pick([74, 75, 81, 80, 86]), 0.045, { decay: 3, pan: pick([-0.5, 0.5]) });
      if (M.boom && s === 0) lowGong(A, t, 0.22);
      if (bar === 7 && inBar === 4) pad(A, t, [62, 69], dur * 4, 0.02, 1400);   // 结尾往上推一下
    },
  };

  // ================= 排程：一个八分音符一个八分音符往前排 =================
  function fresh(style, mood) { return { style, step: 0, t: 0, mood, next: mood, cycle: null, cycleKey: '', entered: true, cache: {} }; }
  function scheduleUntil(A, S, until) {
    while (S.t < until) {
      const st = STYLES[S.style];
      if (S.step % 8 === 0 && S.next !== S.mood) { S.mood = S.next; S.entered = false; }
      if (!S.entered && S.step % 8 === 0) { st.enter?.call(st, A, S.t, S.mood); S.entered = true; }
      const M = st.moods[S.mood], dur = 60 / M.bpm / 2, s = S.step % 64;
      if (!S.cycle || s === 0 || S.cycleKey !== S.style + S.mood) {
        S.cycle = makeMelody(st, S.mood); S.cycleKey = S.style + S.mood; S.cache = {}; st.prepare?.call(st, S);
      }
      const t = S.t + (s % 2 ? (2 * st.swing - 1) * dur : 0);   // 摇摆：后半拍往后挪一点
      st.step(A, S, s, t, dur, M);
      S.t += dur; S.step++;
    }
  }
  function applyStyleMix(A, style) {
    const st = STYLES[style], t = A.c.currentTime;
    A.mix.gain.setValueAtTime(0.9 * st.gain, t); A.wet.gain.setValueAtTime(st.wet, t);
  }

  // ================= 实时播放 =================
  let A = null, S = fresh('guzheng', 'calm'), timer = 0, level = 'mid', playing = false, duckTimer = 0, swapTimer = 0, pending = null;
  const gainNow = () => LEVELS[level] || 0;
  function ctx() {
    if (!A) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { A = setup(new AC()); applyStyleMix(A, S.style); } catch (e) { return null; }
    }
    if (A.c.state === 'suspended') A.c.resume().catch(() => {});
    return A;
  }
  function tick() {
    if (!A || !playing || A.c.state !== 'running') return;
    const now = A.c.currentTime;
    if (S.t < now + 0.02) S.t = now + 0.05;             // 页面卡过 / 刚恢复：从现在接着排
    scheduleUntil(A, S, now + (document.hidden ? 1.6 : 0.35));
  }
  function fadeTo(v, sec) {
    if (!A) return;
    const g = A.out.gain, t = A.c.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + sec);
  }
  const api = {
    styles: Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, v.label])),
    start() {
      if (!gainNow() || !ctx()) return;
      if (!playing) { playing = true; S.t = 0; clearInterval(timer); timer = setInterval(tick, 80); fadeTo(gainNow(), 1.5); }
      tick();
    },
    stop() { playing = false; clearInterval(timer); fadeTo(0, 0.6); },
    setLevel(v) {
      level = Object.prototype.hasOwnProperty.call(LEVELS, v) ? v : 'mid';
      if (!gainNow()) api.stop(); else if (playing) fadeTo(gainNow(), 0.4);
    },
    setMood(m) { if (STYLES[S.style].moods[m]) S.next = m; },
    setStyle(name) {
      if (!STYLES[name] || name === (pending || S.style)) return;
      clearTimeout(swapTimer); pending = null;
      if (!A || !playing) { S = fresh(name, S.next); if (A) applyStyleMix(A, name); return; }
      pending = name; fadeTo(0, 0.35);
      swapTimer = setTimeout(() => {                    // 淡出 → 换曲子 → 淡入（心情用换的那一刻最新的）
        pending = null;
        S = fresh(name, S.next); S.entered = false; applyStyleMix(A, name);
        S.t = A.c.currentTime + 0.05; fadeTo(gainNow(), 1.2); tick();
      }, 380);
    },
    duck(sec = 3) {
      if (!A || !playing) return;
      fadeTo(gainNow() * 0.25, 0.25);
      clearTimeout(duckTimer); duckTimer = setTimeout(() => { if (playing) fadeTo(gainNow(), 2); }, sec * 1000);
    },
    async render(seconds = 20, mood = 'play', style = 'guzheng', lv = 'mid') {
      const sr = 44100, c = new OfflineAudioContext(2, Math.floor(sr * seconds), sr);
      const R = setup(c); applyStyleMix(R, style); R.out.gain.value = LEVELS[lv] || 0.75;
      const st = fresh(style, mood); st.t = 0.05; st.entered = false;
      scheduleUntil(R, st, seconds - 1);
      return c.startRendering();
    },
    get level() { return level; }, get playing() { return playing; }, get mood() { return S.next; }, get style() { return pending || S.style; },
  };
  return api;
})();
