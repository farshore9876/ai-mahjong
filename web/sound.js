// 牌桌音效：全部用 Web Audio 现场合成，不需要任何音频文件。
// SFX.play('discard') 播放；SFX.setLevel('off' | 'low' | 'mid' | 'high') 调音量；
// 浏览器规定第一次出声前要有一次点击，SFX.unlock() 挂在点击事件上即可。
const SFX = (() => {
  const LEVELS = { off: 0, low: 0.35, mid: 0.7, high: 1 };
  let live = null, level = 'mid';
  const last = {};

  // 输出链：总音量 → 压限（几个声音叠在一起也不会爆音）→ 喇叭
  function setup(c) {
    const out = c.createGain();
    out.gain.value = LEVELS[level] || 0.7;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
    comp.attack.value = 0.003; comp.release.value = 0.15;
    out.connect(comp); comp.connect(c.destination);
    // 摸牌、打牌、洗牌这种短促的「啪」不走压缩（以前被压缩得只剩背景音乐一半响，开着音乐几乎听不到），只过一道限幅防破音
    const dry = c.createGain();
    dry.gain.value = (LEVELS[level] || 0.7) * DRY_BOOST;
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -2; limit.knee.value = 0; limit.ratio.value = 20;
    limit.attack.value = 0.001; limit.release.value = 0.06;
    dry.connect(limit); limit.connect(c.destination);
    const len = Math.floor(c.sampleRate), noise = c.createBuffer(1, len, c.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return { c, out, dry, noise };
  }
  const DRY = new Set(['draw', 'discard', 'shuffle', 'tick', 'turn', 'alert']), DRY_BOOST = 2.6;
  const route = (A, name) => DRY.has(name) ? { ...A, out: A.dry } : A;
  function audio() {
    if (!live) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { live = setup(new AC()); } catch (e) { return null; }
    }
    if (live.c.state === 'suspended') live.c.resume().catch(() => {});
    return live;
  }

  // ---- 基本零件 ----
  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function noiseHit(A, t, o) {
    const { freq = 3000, q = 1, type = 'bandpass', peak = 0.5, attack = 0.001, decay = 0.04 } = o;
    const s = A.c.createBufferSource(); s.buffer = A.noise;
    const f = A.c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = A.c.createGain(); env(g, t, peak, attack, decay);
    s.connect(f); f.connect(g); g.connect(A.out);
    s.start(t, Math.random() * 0.8, attack + decay + 0.02);
  }
  function tone(A, t, o) {
    const { freq, to, type = 'sine', peak = 0.3, attack = 0.003, decay = 0.2 } = o;
    const osc = A.c.createOscillator(); osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    const g = A.c.createGain(); env(g, t, peak, attack, decay);
    osc.connect(g); g.connect(A.out);
    osc.start(t); osc.stop(t + attack + decay + 0.05);
  }
  // 一声「啪」：牌面碰撞的脆响 + 牌身的短共鸣 + 桌面的闷响
  function clack(A, t, vol = 1, pitch = 1, table = 1) {
    const p = pitch * (0.94 + Math.random() * 0.12);
    noiseHit(A, t, { freq: 2600 * p, q: 1.4, peak: 0.8 * vol, decay: 0.035 });
    noiseHit(A, t, { freq: 6000 * p, q: 0.8, type: 'highpass', peak: 0.22 * vol, decay: 0.012 });
    tone(A, t, { freq: 2100 * p, to: 1750 * p, peak: 0.22 * vol, decay: 0.05 });
    tone(A, t, { freq: 3400 * p, to: 3000 * p, peak: 0.06 * vol, decay: 0.03 });
    if (table) tone(A, t, { freq: 190, to: 80, peak: 0.45 * vol * table, decay: 0.09 });
  }
  // 麻将牌互相磕一下：比打牌的「啪」闷、音低（牌又厚又重），没有筹码那种细高的「叮」
  function knock(A, t, vol = 1, pitch = 1, table = 0.3) {
    noiseHit(A, t, { freq: 1500 * pitch, q: 1.8, peak: 0.7 * vol, decay: 0.028 });
    tone(A, t, { freq: 1150 * pitch, to: 980 * pitch, type: 'triangle', peak: 0.16 * vol, decay: 0.035 });
    noiseHit(A, t, { freq: 450, type: 'lowpass', q: 0.7, peak: 0.35 * vol * table, decay: 0.04 });
  }
  // 一整片牌在桌布上被推着滑：一阵「沙——」（噪声循环播放，长一点也不会断）
  function swish(A, t, o) {
    const { freq = 650, q = 0.6, peak = 0.15, attack = 0.16, decay = 0.32 } = o;
    const s = A.c.createBufferSource(); s.buffer = A.noise; s.loop = true;
    const f = A.c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(freq * 0.8, t); f.frequency.linearRampToValueAtTime(freq * 1.25, t + attack + decay);
    const g = A.c.createGain(); env(g, t, peak, attack, decay);
    s.connect(f); f.connect(g); g.connect(A.out);
    s.start(t, Math.random() * 0.5); s.stop(t + attack + decay + 0.05);
  }
  // 把一排牌推倒：一串越来越快的「啪啪啪」，最后一张最响
  function cascade(A, t, n) {
    let at = t;
    for (let i = 0; i < n; i++) {
      const lastOne = i === n - 1;
      clack(A, at, lastOne ? 0.95 : 0.5, 0.92 + i * 0.012, lastOne ? 1 : 0.25);
      at += Math.max(0.022, 0.05 - i * 0.002);
    }
    return at;
  }
  function fanfare(A, t, notes) {
    notes.forEach((f, i) => {
      const end = i === notes.length - 1;
      tone(A, t + i * 0.1, { freq: f, type: 'triangle', peak: 0.2, decay: end ? 0.9 : 0.22 });
      tone(A, t + i * 0.1, { freq: f * 2, peak: 0.05, decay: end ? 0.7 : 0.15 });
    });
    const tc = t + notes.length * 0.1;
    for (const f of notes.slice(0, 3)) tone(A, tc, { freq: f, peak: 0.09, attack: 0.02, decay: 1.1 });
    for (let i = 0; i < 6; i++) tone(A, tc + 0.05 + i * 0.07, { freq: 2093 * (1 + (i % 3) * 0.25), peak: 0.04, decay: 0.15 });
  }
  function gong(A, t) {
    for (const [f, p, d] of [[98, 0.35, 1.6], [196.5, 0.18, 1.2], [263, 0.11, 1], [341, 0.07, 0.8], [487, 0.045, 0.6]]) {
      tone(A, t, { freq: f, to: f * 0.985, peak: p, attack: 0.008, decay: d });
    }
    noiseHit(A, t, { freq: 600, type: 'lowpass', q: 0.7, peak: 0.2, decay: 0.25 });
  }

  // ---- 每种音效 ----
  const SOUNDS = {
    // 洗牌（搓麻将）：两只手推着一桌牌转三圈——每圈一阵牌在桌布上滑的「沙沙」，夹着一堆牌互相磕的「哗啦」，
    // 最后码牌「嗒、嗒」两声。12-06 改：以前是 28 下又细又高的「咔」，听着像德州扑克的筹码。
    shuffle(A, t) {
      for (const w of [0, 0.42, 0.84]) {
        swish(A, t + w, { peak: 0.16 });
        const n = 14 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) {
          const at = t + w + 0.03 + (Math.random() + Math.random()) * 0.2;   // 中间最密，像一阵一阵的
          knock(A, at, 0.15 + Math.random() * 0.3, 0.75 + Math.random() * 0.3);
          if (Math.random() < 0.3) knock(A, at + 0.008 + Math.random() * 0.01, 0.12, 0.8 + Math.random() * 0.3);   // 两张一起磕
        }
      }
      knock(A, t + 1.32, 0.7, 0.7, 1);
      knock(A, t + 1.48, 0.8, 0.68, 1);
    },
    // 摸牌：轻轻一滑再一碰；别人摸牌更小声
    draw(A, t, o) {
      const v = o.soft ? 0.6 : 0.95;
      noiseHit(A, t, { freq: 1400, q: 0.7, peak: 0.12 * v, attack: 0.03, decay: 0.08 });
      clack(A, t + 0.09, 0.35 * v, 1.15, 0.2);
    },
    // 打牌：响亮的「啪」，再轻轻弹一下
    discard(A, t) { clack(A, t, 1, 1, 1); clack(A, t + 0.055, 0.28, 1.05, 0.3); },
    // 选中手里的牌
    tick(A, t) { tone(A, t, { freq: 2300, to: 2100, type: 'triangle', peak: 0.2, decay: 0.035 }); },
    // 轮到你了
    turn(A, t) {
      tone(A, t, { freq: 784, type: 'triangle', peak: 0.16, decay: 0.25 });
      tone(A, t + 0.11, { freq: 1175, type: 'triangle', peak: 0.14, decay: 0.35 });
    },
    // 你可以碰 / 杠 / 胡了
    alert(A, t) { [988, 1319, 1568].forEach((f, i) => tone(A, t + i * 0.08, { freq: f, type: 'triangle', peak: 0.15, decay: 0.18 })); },
    // 碰：三张牌拍下去 + 一声清脆的「叮」
    peng(A, t) {
      [0, 0.07, 0.14].forEach((d, i) => clack(A, t + d, 0.8, 1 + i * 0.03, 0.6));
      noiseHit(A, t + 0.17, { freq: 1800, type: 'bandpass', q: 0.6, peak: 0.12, attack: 0.04, decay: 0.1 });
      tone(A, t + 0.21, { freq: 1318.5, type: 'triangle', peak: 0.2, decay: 0.3 });
      tone(A, t + 0.21, { freq: 1975.5, peak: 0.08, decay: 0.25 });
    },
    // 杠：四张牌重重拍下 + 低沉的「咚」
    gang(A, t) {
      [0, 0.06, 0.12, 0.18].forEach(d => clack(A, t + d, 0.85, 0.95, 0.7));
      tone(A, t + 0.24, { freq: 110, to: 55, peak: 0.4, decay: 0.45 });
      noiseHit(A, t + 0.24, { freq: 400, type: 'lowpass', q: 0.5, peak: 0.25, attack: 0.005, decay: 0.3 });
      for (const f of [392, 587.33, 783.99]) tone(A, t + 0.26, { freq: f, type: 'triangle', peak: 0.08, decay: 0.4 });
    },
    // 胡（点炮）：推倒一排牌 + 上扬的号角
    hu(A, t) { fanfare(A, cascade(A, t, 13) + 0.05, [523.25, 659.25, 783.99, 1046.5]); },
    // 自摸：推倒一排牌 + 一声锣 + 更亮的号角
    zimo(A, t) { const at = cascade(A, t, 13); gong(A, at); fanfare(A, at + 0.12, [587.33, 739.99, 880, 1174.66]); },
    // 流局：两声往下走的「噔——噔」
    liuju(A, t) {
      tone(A, t, { freq: 392, type: 'triangle', peak: 0.18, decay: 0.35 });
      tone(A, t + 0.28, { freq: 293.66, type: 'triangle', peak: 0.18, decay: 0.6 });
    },
    // 喜报盖章：闷闷的一声「咚」+ 纸面一拍
    seal(A, t) {
      tone(A, t, { freq: 150, to: 62, peak: 0.6, decay: 0.22 });
      noiseHit(A, t, { freq: 700, type: 'lowpass', q: 0.6, peak: 0.3, decay: 0.08 });
      noiseHit(A, t + 0.004, { freq: 2400, q: 0.9, peak: 0.12, decay: 0.03 });
    },
    // 裁判驳回：两声低沉的「嘟嘟」
    foul(A, t) {
      tone(A, t, { freq: 140, type: 'square', peak: 0.07, decay: 0.16 });
      tone(A, t + 0.2, { freq: 118, type: 'square', peak: 0.07, decay: 0.2 });
    },
  };

  function play(name, opts = {}) {
    const f = SOUNDS[name];
    if (!f || !LEVELS[level]) return;
    const now = performance.now();
    if (last[name] && now - last[name] < 30) return;   // 同一种声音连着触发时只响一次，避免叠成噪音
    last[name] = now;
    const A = audio();
    if (!A) return;
    const go = () => { try { f(route(A, name), A.c.currentTime + 0.01, opts); } catch (e) { /* 音效失败不影响打牌 */ } };
    if (A.c.state === 'running') return go();
    // 页面点过以后，声音引擎又被浏览器挂起了（电脑睡眠、换了耳机 / 喇叭等）：唤醒以后接着放，别把这一声丢掉。
    // 还没点过页面时不排队，免得解锁瞬间一起响。
    const clicked = navigator.userActivation ? navigator.userActivation.hasBeenActive : true;
    if (clicked) A.c.resume().then(() => { if (performance.now() - now < 500) go(); }).catch(() => {});
  }
  function setLevel(v) {
    level = Object.prototype.hasOwnProperty.call(LEVELS, v) ? v : 'mid';
    if (live) {
      live.out.gain.setTargetAtTime(LEVELS[level] || 0.0001, live.c.currentTime, 0.02);
      live.dry.gain.setTargetAtTime((LEVELS[level] || 0.0001) * DRY_BOOST, live.c.currentTime, 0.02);
    }
  }
  // 依次播放几个音效，给「试听」用
  function demo(list) { list.forEach(([name, ms]) => setTimeout(() => api.play(name), ms)); }
  // 离线渲染成波形（测试用，不出声）
  async function render(name, opts = {}, seconds = 3) {
    const c = new OfflineAudioContext(1, Math.ceil(44100 * seconds), 44100);
    const A = setup(c);
    SOUNDS[name](route(A, name), 0.01, opts);
    return (await c.startRendering()).getChannelData(0);
  }
  const api = { play, setLevel, unlock: audio, demo, render, names: Object.keys(SOUNDS), get level() { return level; } };
  return api;
})();
