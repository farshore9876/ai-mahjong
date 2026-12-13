// ===== 麻将引擎：推倒胡（不能吃，可碰杠，七对可胡）=====
const MJ = (() => {
  const SUITS = ['万', '条', '筒'];
  const HONORS = ['东', '南', '西', '北', '中', '发', '白'];
  const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

  const tName = t => t < 27 ? (t % 9 + 1) + SUITS[(t / 9) | 0] : HONORS[t - 27];

  function parseTile(s) {
    if (s == null) return -1;
    if (typeof s === 'number') return s >= 0 && s < 34 ? s : -1;
    s = String(s).trim()
      .replace(/萬/g, '万').replace(/[饼餅]/g, '筒').replace(/[索條]/g, '条')
      .replace(/發/g, '发').replace(/東/g, '东').replace(/紅中|红中/g, '中').replace(/白板/g, '白');
    s = s.replace(/[一二三四五六七八九]/g, c => String(CN.indexOf(c) + 1));
    let m = s.match(/([1-9])\s*([万条筒])/);
    if (m) return (+m[1] - 1) + 9 * SUITS.indexOf(m[2]);
    m = s.match(/([万条筒])\s*([1-9])/);
    if (m) return (+m[2] - 1) + 9 * SUITS.indexOf(m[1]);
    for (let i = 0; i < 7; i++) if (s.includes(HONORS[i])) return 27 + i;
    return -1;
  }

  function counts(arr) { const c = new Int8Array(34); for (const t of arr) c[t]++; return c; }
  function removeN(arr, t, n) { const a = arr.slice(); for (let k = 0; k < n; k++) { const i = a.indexOf(t); if (i < 0) return null; a.splice(i, 1); } return a; }

  // 向听数（-1 = 已胡）：按花色拆分并缓存，再合并
  const memoS = new Map(), memoH = new Map();
  function suitTable(c, off, len, seq) {
    let key = 0; for (let i = 0; i < len; i++) key = key * 5 + c[off + i];
    const memo = seq ? memoS : memoH;
    let r = memo.get(key); if (r) return r;
    r = new Int8Array(10).fill(-1);
    const a = []; for (let i = 0; i < len; i++) a.push(c[off + i]);
    (function dfs(i, m, t, p) {
      while (i < len && !a[i]) i++;
      if (i >= len) { const idx = p * 5 + Math.min(m, 4), tt = Math.min(t, 4); if (tt > r[idx]) r[idx] = tt; return; }
      if (a[i] >= 3) { a[i] -= 3; dfs(i, m + 1, t, p); a[i] += 3; }
      if (seq && i < len - 2 && a[i + 1] && a[i + 2]) { a[i]--; a[i + 1]--; a[i + 2]--; dfs(i, m + 1, t, p); a[i]++; a[i + 1]++; a[i + 2]++; }
      if (a[i] >= 2) { a[i] -= 2; if (!p) dfs(i, m, t, 1); dfs(i, m, t + 1, p); a[i] += 2; }
      if (seq && i < len - 1 && a[i + 1]) { a[i]--; a[i + 1]--; dfs(i, m, t + 1, p); a[i]++; a[i + 1]++; }
      if (seq && i < len - 2 && a[i + 2]) { a[i]--; a[i + 2]--; dfs(i, m, t + 1, p); a[i]++; a[i + 2]++; }
      a[i]--; dfs(i, m, t, p); a[i]++;
    })(0, 0, 0, 0);
    memo.set(key, r); return r;
  }
  function shantenNormal(c, open) {
    const tabs = [suitTable(c, 0, 9, true), suitTable(c, 9, 9, true), suitTable(c, 18, 9, true), suitTable(c, 27, 7, false)];
    let dp = new Int8Array(10).fill(-1); dp[0] = 0;
    for (const tb of tabs) {
      const nd = new Int8Array(10).fill(-1);
      for (let i1 = 0; i1 < 10; i1++) {
        if (dp[i1] < 0) continue;
        const p1 = i1 >= 5 ? 1 : 0, m1 = i1 % 5;
        for (let i2 = 0; i2 < 10; i2++) {
          if (tb[i2] < 0) continue;
          const p2 = i2 >= 5 ? 1 : 0; if (p1 + p2 > 1) continue;
          const m = Math.min(m1 + i2 % 5, 4), idx = (p1 + p2) * 5 + m, t = Math.min(dp[i1] + tb[i2], 8);
          if (t > nd[idx]) nd[idx] = t;
        }
      }
      dp = nd;
    }
    const need = 4 - open; let best = 8;
    for (let i = 0; i < 10; i++) {
      if (dp[i] < 0) continue;
      const p = i >= 5 ? 1 : 0, m = Math.min(i % 5, need);
      const tt = Math.max(0, Math.min(dp[i], need - m));
      const s = 8 - 2 * (m + open) - tt - p;
      if (s < best) best = s;
    }
    return best;
  }
  function shanten7(c, open) {
    if (open) return 99;
    let pairs = 0; for (let i = 0; i < 34; i++) pairs += c[i] >> 1;
    return 6 - Math.min(pairs, 7);
  }
  const shanten = (c, open) => Math.min(shantenNormal(c, open), shanten7(c, open));
  function isWin(c, open) {
    let n = 0; for (let i = 0; i < 34; i++) n += c[i];
    if (n !== 14 - 3 * open) return false;
    return shanten7(c, open) === -1 || shantenNormal(c, open) === -1;
  }

  function meldTiles(m) { return m.type === 'gang' ? [m.tile, m.tile, m.tile, m.tile] : [m.tile, m.tile, m.tile]; }

  function fanOf(p, flags) {
    const c = counts(p.hand), open = p.melds.length;
    const list = []; let mult = 1;
    const is7 = shanten7(c, open) === -1;
    if (is7) {
      const lux = c.some(x => x === 4);
      list.push(lux ? '豪华七对 ×4' : '七对 ×2'); mult *= lux ? 4 : 2;
    } else {
      let ok = true, pairs = 0;
      for (let i = 0; i < 34; i++) { if (c[i] === 2) pairs++; else if (c[i] !== 0 && c[i] !== 3) ok = false; }
      if (ok && pairs === 1) { list.push('碰碰胡 ×2'); mult *= 2; }
    }
    const all = p.hand.concat(...p.melds.map(meldTiles));
    const suits = new Set(all.map(t => t < 27 ? (t / 9) | 0 : 3));
    if (suits.size === 1) { const s = [...suits][0]; list.push(s === 3 ? '字一色 ×4' : '清一色 ×4'); mult *= 4; }
    if (flags.gangKai) { list.push('杠上开花 ×2'); mult *= 2; }
    if (flags.haidi) { list.push('海底捞月 ×2'); mult *= 2; }
    if (!list.length) list.push('平胡 ×1');
    return { list, mult };
  }

  // ===== 电脑 AI（替身）=====
  function bestDiscard(hand, open, vis) {
    const c = counts(hand); const cands = [];
    for (let t = 0; t < 34; t++) if (c[t]) { c[t]--; cands.push({ tile: t, s: shanten(c, open) }); c[t]++; }
    const minS = Math.min(...cands.map(x => x.s));
    let best = null;
    for (const cd of cands) {
      if (cd.s !== minS) continue;
      const t = cd.tile; c[t]--; let uke = 0;
      for (let x = 0; x < 34; x++) {
        const left = 4 - c[x] - (vis ? vis[x] : 0) - (x === t ? 1 : 0);
        if (left <= 0) continue;
        c[x]++; if (shanten(c, open) < minS) uke += left; c[x]--;
      }
      c[t]++;
      // 同分时优先打孤张字牌、幺九
      const lone = t >= 27 ? (c[t] === 1 ? 3 : 0) : ((t % 9 === 0 || t % 9 === 8) ? 1 : 0);
      cd.score = uke * 10 + lone;
      if (!best || cd.score > best.score) best = cd;
    }
    return best;
  }

  const BOT = {
    decideTurn(g, seat, ctx) {
      const p = g.players[seat];
      if (ctx.canHu) return { type: 'hu' };
      const k = p.melds.length;
      const base = bestDiscard(p.hand, k, g.visible(seat));
      for (const t of ctx.angang) { const h = removeN(p.hand, t, 4); if (shanten(counts(h), k + 1) <= base.s) return { type: 'angang', tile: t }; }
      for (const t of ctx.bugang) { const h = removeN(p.hand, t, 1); if (shanten(counts(h), k) <= base.s) return { type: 'bugang', tile: t }; }
      return { type: 'discard', tile: base.tile };
    },
    decideReact(g, seat, t, opts) {
      if (opts.hu) return { type: 'hu' };
      const p = g.players[seat], k = p.melds.length, c = counts(p.hand), s0 = shanten(c, k);
      if (opts.gang) { c[t] -= 3; const s1 = shanten(c, k + 1); c[t] += 3; if (s1 <= s0) return { type: 'gang' }; }
      if (opts.peng) {
        c[t] -= 2; let best = 99;
        for (let x = 0; x < 34; x++) if (c[x]) { c[x]--; best = Math.min(best, shanten(c, k + 1)); c[x]++; }
        c[t] += 2;
        if (best < s0) return { type: 'peng' };
      }
      return { type: 'pass' };
    },
    hint(g, seat) { const p = g.players[seat]; return bestDiscard(p.hand, p.melds.length, g.visible(seat)).tile; }
  };

  // ===== 内置程序的性格和难度 =====
  // 公平：只用公开信息——自己的手牌和副露、各家牌河、亮出的碰杠、牌墙还剩几张。
  // 绝不看别人的手牌和牌墙顺序（tests 里会把这些换掉，检查决定一模一样）。
  const LEVELS = { normal: '一般', expert: '高手' };
  const STYLES = {
    steady: { name: '稳健全能', desc: '标准打法：向听最少、进张最多，听牌快' },
    cautious: { name: '谨慎防守', desc: '少碰；有人像要听牌就打安全牌，很少放炮' },
    aggressive: { name: '激进爱碰', desc: '能碰就碰、能杠就杠，很少防守' },
    buddha: { name: '佛系', desc: '随缘打，偶尔打一张不是最好的牌，可爱' },
    pairs: { name: '七对', desc: '门清攒对子，对子多了就往七对（×2）做，不碰' },
    pungs: { name: '碰碰胡', desc: '留对子、爱碰，对子多了就往碰碰胡（×2）做' },
    flush: { name: '清一色', desc: '某一门凑到 8 张就做清一色（×4），别的门早早打掉' },
    counter: { name: '算牌', desc: '数清每张牌还剩几张，算着打；高手还会算番、算碰牌划不划算' },
    varied: { name: '多变', desc: '每局换一种打法（一般随手换；高手看起手牌挑合适的）' },
  };
  const POS_NAME = ['自己', '下家', '对家', '上家'];
  const othersOf = seat => [1, 2, 3].map(d => (seat + d) % 4);

  // 对手有多像已经听牌了（0~1）：亮了几组、打了几张、牌墙还剩多少
  function threatOf(g, o) {
    const q = g.players[o], m = q.melds.length, n = q.river.length;
    let t = m >= 3 ? 0.9 : m === 2 ? 0.65 : m === 1 ? 0.15 + 0.03 * n : 0.035 * n;
    if (g.wall.length < 20) t += 0.15;
    return Math.min(0.95, t);
  }
  // 这张牌打给对手 o 有多危险（0~1）。seen[x] = 我能看到的 x 有几张（牌河 + 副露 + 我手里）。
  // 数她可能的听牌形状：单骑 / 对碰要她手里有这张；两面、坎张、边张要她有旁边的牌——旁边的牌看到得越多越安全。
  // 推倒胡没有振听，所以她打过的牌（现物）也只是「比较安全」。
  function dangerOf(g, seen, t, o) {
    const q = g.players[o];
    const live = x => Math.max(0, 4 - seen[x]) / 4;
    const u = 4 - seen[t];
    let w = u >= 3 ? 0.8 : u === 2 ? 0.5 : u === 1 ? 0.2 : 0;
    if (t < 27) {
      const r = t % 9, ok = d => r + d >= 0 && r + d <= 8;
      const out = x => q.river.some(e => e.t === x);
      if (ok(1) && ok(2)) w += live(t + 1) * live(t + 2) * (ok(3) && out(t + 3) ? 0.5 : 1);   // 两面 / 边张
      if (ok(-1) && ok(-2)) w += live(t - 1) * live(t - 2) * (ok(-3) && out(t - 3) ? 0.5 : 1);
      if (ok(-1) && ok(1)) w += 0.6 * live(t - 1) * live(t + 1);                                // 坎张
    }
    let d = w / 3.4;
    if (q.river.some(e => e.t === t)) d *= 0.4;
    // 亮了两组以上而且都是同一门：多半在做清一色 / 字一色
    if (q.melds.length >= 2) {
      const exposed = q.melds.filter(m => !m.hidden);
      const suits = new Set(exposed.map(m => m.tile < 27 ? (m.tile / 9) | 0 : 3));
      if (exposed.length >= 2 && suits.size === 1) { const s = [...suits][0], ts = t < 27 ? (t / 9) | 0 : 3; d *= ts === s ? 1.4 : 0.5; }
    }
    return Math.min(1, d);
  }
  // 每张能打的牌：打完的向听数、进张数（只数没看到的牌）
  function discardTable(hand, open, vis) {
    const c = counts(hand), rows = [];
    for (let t = 0; t < 34; t++) if (c[t]) {
      c[t]--; const s = shanten(c, open); let uke = 0;
      for (let x = 0; x < 34; x++) {
        const left = 4 - c[x] - vis[x] - (x === t ? 1 : 0);
        if (left <= 0) continue;
        c[x]++; if (shanten(c, open) < s) uke += left; c[x]--;
      }
      c[t]++;
      rows.push({ tile: t, s, uke, lone: t >= 27 ? (c[t] === 1 ? 3 : 0) : ((t % 9 === 0 || t % 9 === 8) ? 1 : 0) });
    }
    return rows;
  }
  // 桌面局势：谁最像听牌了
  function readTable(g, seat) {
    const opp = othersOf(seat).map(o => ({ o, th: threatOf(g, o) }));
    const top = opp.reduce((a, b) => b.th > a.th ? b : a);
    const q = g.players[top.o];
    const why = q.melds.length >= 2 ? `亮了 ${q.melds.length} 组` : g.wall.length < 20 ? '打到后半局了'
      : q.melds.length ? `亮了 1 组、打了 ${q.river.length} 张` : `已经打了 ${q.river.length} 张`;
    return { opp, maxT: top.th, who: POS_NAME[(top.o - seat + 4) % 4], why };
  }
  // 碰了以后（再打一张）最好能到几向听
  function pengShanten(c, k, t) {
    c[t] -= 2; let best = 99;
    for (let x = 0; x < 34; x++) if (c[x]) { c[x]--; best = Math.min(best, shanten(c, k + 1)); c[x]++; }
    c[t] += 2; return best;
  }
  // 高手的打法：会防守的那一套，阈值按性格给（P）
  //   fold2：自己 ≥2 向听时，最危险的对手威胁到多少就弃和；fold1 / foldWall：1 向听时；foldTenpai：听牌也弃和的条件（null = 听牌永远进攻）
  //   W：危险折算成进张扣分的倍数 [开局, 听牌时, 其他]；peng(best, s0, tb, wall)：碰不碰；gang(s1, s0, tb)：明杠杠不杠
  function makeExpert(P) {
    return {
      decideTurn(g, seat, ctx) {
        if (ctx.canHu) return { type: 'hu' };
        const p = g.players[seat], k = p.melds.length;
        // 暗杠马上收 6 分、补杠 3 分（这套规则没有抢杠），几乎总是划算
        if (ctx.angang.length) {
          const t = ctx.angang[0], plain = BOT.decideTurn(g, seat, ctx);
          return { type: 'angang', tile: t, why: plain.type === 'angang' ? '' : `暗杠 ${tName(t)} 马上收 6 分，比慢一步划算` };
        }
        if (ctx.bugang.length) return { type: 'bugang', tile: ctx.bugang[0], why: '' };
        const vis = g.visible(seat), c = counts(p.hand), seen = new Int8Array(34);
        for (let x = 0; x < 34; x++) seen[x] = vis[x] + c[x];
        const rows = discardTable(p.hand, k, vis), tb = readTable(g, seat);
        const minS = Math.min(...rows.map(r => r.s));
        for (const r of rows) r.risk = tb.opp.reduce((a, x) => a + x.th * dangerOf(g, seen, r.tile, x.o), 0);
        const eff = r => r.uke * 10 + r.lone;
        const top = rows.filter(r => r.s === minS), plain = top.reduce((a, b) => eff(b) > eff(a) ? b : a);
        const wall = g.wall.length, T = tb.maxT;
        const fold = (minS >= 2 && T >= P.fold2) || (minS === 1 && (T >= P.fold1 || (T >= P.fold2 && wall < P.foldWall)))
          || (minS === 0 && !!P.foldTenpai && T >= P.foldTenpai.th && plain.uke <= P.foldTenpai.uke);
        let best;
        if (fold) {
          best = rows.reduce((a, b) => b.risk < a.risk - 1e-9 || (Math.abs(b.risk - a.risk) < 1e-9 && (b.s < a.s || (b.s === a.s && eff(b) > eff(a)))) ? b : a);
        } else {
          // 进攻：只在向听数最少的牌里挑，危险折算成「少了几张进张」
          const W = T < 0.3 ? P.W[0] : minS === 0 ? P.W[1] : P.W[2];
          const score = r => eff(r) - W * 10 * r.risk;
          best = top.reduce((a, b) => score(b) > score(a) ? b : a);
        }
        let why = '';
        if (best.tile !== plain.tile && T >= 0.3) {   // 开局时只是同分里挑一张，不算防守，不写理由
          why = fold && best.s > minS ? `${tb.who}${tb.why}，${minS === 0 ? P.breakWord : P.foldWord}，先打安全的 ${tName(best.tile)}`
            : `${tb.who}${tb.why}，挑了张不容易放炮的 ${tName(best.tile)}`;
        }
        return { type: 'discard', tile: best.tile, why, fold };
      },
      decideReact(g, seat, t, opts) {
        if (opts.hu) return { type: 'hu' };
        const p = g.players[seat], k = p.melds.length, c = counts(p.hand), s0 = shanten(c, k);
        const tb = readTable(g, seat), wall = g.wall.length;
        if (opts.gang) { c[t] -= 3; const s1 = shanten(c, k + 1); c[t] += 3; if (P.gang(s1, s0, tb)) return { type: 'gang' }; }
        if (opts.peng) {
          const best = pengShanten(c, k, t);
          if (P.peng(best, s0, tb, wall)) return { type: 'peng', why: P.pengWhy && best >= s0 ? P.pengWhy : '' };
        }
        return { type: 'pass' };
      },
    };
  }
  // 稳健全能 · 一般 = BOT。它的破绽（高手补上）：
  //   · 不防守，别人亮了两组、牌墙快完了也照样打危险牌；
  //   · 暗杠 / 补杠只在不拖慢自己时才杠；
  //   · 手牌还远的时候也碰，越碰手里能防守的牌越少。
  const STEADY_EXPERT = makeExpert({
    fold2: 0.55, fold1: 0.8, foldWall: 20, foldTenpai: null, W: [0.5, 3, 8],
    foldWord: '像要听牌了，我手牌还远', breakWord: '像要听牌了',
    gang: (s1, s0) => s1 <= s0,
    // 有人像听牌了、自己碰完还差得远：不碰，留着手里的牌好防守
    peng: (best, s0, tb, wall) => best < s0 && !((tb.maxT >= 0.55 && best >= 2) || (wall < 12 && best >= 1)),
  });
  // 谨慎防守 · 高手：比稳健高手防得更早、危险扣分更重，但用的是真的危险估计（看谁在听、旁边的牌看到几张），
  // 听牌了照样进攻（只有对手几乎肯定听了、自己只剩 1 张能胡时才拆）；少碰：只碰「碰了就听牌」，或「碰了一向听而桌上还安全」的。
  // 试过的取舍（各 4000 局，对手是稳健·一般）：再少碰一点（只碰到听牌）总分 −555、放炮少 27%；碰得和稳健一样多总分 +327，
  // 但看不出「少碰」。现在这版：碰的次数约为稳健的一半，放炮少约 18%，总分 −271。
  const CAUTIOUS_EXPERT = makeExpert({
    fold2: 0.45, fold1: 0.7, foldWall: 20, foldTenpai: { th: 0.85, uke: 1 }, W: [1, 4, 10],
    foldWord: '小心为上', breakWord: '我只剩一张能胡，不跟她拼',
    gang: (s1, s0) => s1 <= s0,
    peng: (best, s0, tb) => best < s0 && (best === 0 || (best === 1 && tb.maxT < 0.4)),
  });
  // 谨慎防守 · 一般：胆子小，但防得很粗糙。破绽（高手补上）：
  //   · 一看到有人亮了两组、或牌墙剩不到 24 张就缩，不管谁真的在听；缩了就一缩到底；
  //   · 「安全牌」只认粗规矩：桌上谁打过的都算安全（不管是不是听牌那家打的）> 字牌 > 幺九 > 其他，不看形状；
  //   · 听牌了也会被吓得拆掉（除非能用「安全牌」保持听牌）；
  //   · 只在碰了就听牌时才碰，吓到了就完全不碰不杠。
  function scaredOf(g, seat) {
    let top = null;
    for (const o of othersOf(seat)) { const m = g.players[o].melds.length; if (m >= 2 && (!top || m > top.m)) top = { o, m }; }
    if (top) return `${POS_NAME[(top.o - seat + 4) % 4]}亮了 ${top.m} 组`;
    if (g.wall.length < 24) return `牌墙只剩 ${g.wall.length} 张了`;
    return '';
  }
  const CAUTIOUS_NORMAL = {
    decideTurn(g, seat, ctx) {
      if (ctx.canHu) return { type: 'hu' };
      const base = BOT.decideTurn(g, seat, ctx);
      const scared = scaredOf(g, seat);
      if (base.type !== 'discard' || !scared) return base;
      const p = g.players[seat];
      const outBy = t => othersOf(seat).some(o => g.players[o].river.some(e => e.t === t));
      const rank = t => outBy(t) ? 0 : t >= 27 ? 1 : (t % 9 === 0 || t % 9 === 8) ? 2 : 3;
      const rows = discardTable(p.hand, p.melds.length, g.visible(seat));
      const minS = Math.min(...rows.map(r => r.s)), eff = r => r.uke * 10 + r.lone;
      const keep = minS === 0 ? rows.filter(r => r.s === 0 && rank(r.tile) <= 1) : [];
      const best = (keep.length ? keep : rows).reduce((a, b) => {
        const ra = rank(a.tile), rb = rank(b.tile);
        return rb < ra || (rb === ra && (b.s < a.s || (b.s === a.s && eff(b) > eff(a)))) ? b : a;
      });
      const kind = ['别人打过的', '字牌', '幺九牌', '这张'][rank(best.tile)];
      const why = best.tile !== base.tile ? `${scared}，我胆子小，${best.s > minS && minS === 0 ? '听牌也先拆了，' : ''}先打${kind} ${tName(best.tile)}` : '';
      return { type: 'discard', tile: best.tile, why };
    },
    decideReact(g, seat, t, opts) {
      if (opts.hu) return { type: 'hu' };
      if (scaredOf(g, seat)) return { type: 'pass' };
      const p = g.players[seat], k = p.melds.length, c = counts(p.hand), s0 = shanten(c, k);
      if (opts.gang) { c[t] -= 3; const s1 = shanten(c, k + 1); c[t] += 3; if (s1 <= s0) return { type: 'gang' }; }
      if (opts.peng && pengShanten(c, k, t) === 0 && s0 > 0) return { type: 'peng' };
      return { type: 'pass' };
    },
  };
  // 激进爱碰 · 一般：字面意思的「能碰就碰、能杠就杠」。破绽（高手补上）：
  //   · 碰了反而变慢也碰（拆掉顺子、把唯一的对子碰掉没了将）；杠了变慢也杠；
  //   · 完全不防守，手里牌越碰越少，别人听牌了也没牌可躲。
  const AGGRESSIVE_NORMAL = {
    decideTurn(g, seat, ctx) {
      if (ctx.canHu) return { type: 'hu' };
      if (ctx.angang.length) return { type: 'angang', tile: ctx.angang[0], why: '有杠就杠！' };
      if (ctx.bugang.length) return { type: 'bugang', tile: ctx.bugang[0], why: '' };
      return { type: 'discard', tile: BOT.hint(g, seat) };
    },
    decideReact(g, seat, t, opts) {
      if (opts.hu) return { type: 'hu' };
      if (opts.gang) return { type: 'gang' };
      if (opts.peng) {
        const p = g.players[seat], k = p.melds.length, c = counts(p.hand), s0 = shanten(c, k);
        return { type: 'peng', why: pengShanten(c, k, t) >= s0 ? '能碰就碰，管它快不快' : '' };
      }
      return { type: 'pass' };
    },
  };
  // 激进爱碰 · 高手：几乎也是能碰就碰（只跳过碰了要慢两步以上的），能杠就杠；只在有人亮了三组、自己还差两步以上时才躲一躲；
  // 听牌了碰 / 杠不拆听牌；碰过牌以后，碰碰胡（×2）不比平胡慢就往碰碰胡做。
  // 实测（各 16000 局、换座位，折成 4000 局；运气的一倍标准差约 ±100）：这套规则不能吃，碰牌会跳过中间几家、自己多摸牌，
  // 「能碰就碰」本身就很强，所以高手对激进一般只多 +150 左右（在运气范围内），但放炮少一点、碰碰胡多了不少。
  // 加稳健那样的防守反而更差（对面碰得多，「亮了两组」不代表快听牌）。
  function ttShanten(c, k) {   // 碰碰胡的向听数：只用刻子和对子
    let m = 0, pr = 0;
    for (let i = 0; i < 34; i++) { if (c[i] >= 3) m++; else if (c[i] === 2) pr++; }
    const need = 4 - k, mm = Math.min(m, need), p = pr > 0 ? 1 : 0;
    return 8 - 2 * (mm + k) - Math.min(pr - p, need - mm) - p;
  }
  const AGGRESSIVE_BASE = makeExpert({
    fold2: 0.85, fold1: 2, foldWall: 0, foldTenpai: null, W: [0, 0.3, 1],
    foldWord: '她都亮三组了，我差得远，先躲一下', breakWord: '',
    gang: () => true,
    peng: (best, s0) => best <= s0 + 1,
    pengWhy: '碰了不变快也碰：抢节奏、多摸牌',
  });
  const AGGRESSIVE_EXPERT = {
    decideTurn(g, seat, ctx) {
      const d = AGGRESSIVE_BASE.decideTurn(g, seat, ctx);
      const p = g.players[seat], k = p.melds.length;
      if (d.type !== 'discard' || !k) return d;
      const c = counts(p.hand); let nsMin = 99, best = null;
      for (let t = 0; t < 34; t++) if (c[t]) {
        c[t]--; const ts = ttShanten(c, k), ns = shanten(c, k); c[t]++;
        nsMin = Math.min(nsMin, ns);
        if (!best || ts < best.ts || (ts === best.ts && ns < best.ns)) best = { t, ts, ns };
      }
      if (best.ts > nsMin || best.t === d.tile) return d;
      return { type: 'discard', tile: best.t, why: `已经碰了 ${k} 组，往碰碰胡做（翻倍），打 ${tName(best.t)}` };
    },
    decideReact(g, seat, t, opts) {
      if (opts.hu) return { type: 'hu' };
      const p = g.players[seat], k = p.melds.length, c = counts(p.hand);
      if (shanten(c, k) === 0) {   // 听牌了：碰 / 杠不能把听牌拆了
        if (opts.gang) { c[t] -= 3; const s1 = shanten(c, k + 1); c[t] += 3; if (s1 <= 0) return { type: 'gang' }; }
        if (opts.peng && pengShanten(c, k, t) === 0) return { type: 'peng' };
        return { type: 'pass' };
      }
      return AGGRESSIVE_BASE.decideReact(g, seat, t, opts);
    },
  };
  // ===== 算牌 =====
  // 清一色的向听数：只留某一门的牌来算（副露也得是这一门），取最小的那门
  function flushShanten(c, melds, k) {
    let best = 99;
    for (let s = 0; s < 3; s++) {
      if (melds.some(m => m.tile >= 27 || ((m.tile / 9) | 0) !== s)) continue;
      const cs = new Int8Array(34); for (let i = s * 9; i < s * 9 + 9; i++) cs[i] = c[i];
      best = Math.min(best, shanten(cs, k));
    }
    return best;
  }
  // P：碰 / 杠 / 防守参数同 makeExpert；breakThin：听牌只剩 ≤2 张能胡就拆了重来（一般的破绽）；
  // value：往清一色（flushSlack：最多比平胡慢几步）/ 碰碰胡做；keepTenpai：碰 / 杠不拆听牌
  function makeCounter(P) {
    const base = makeExpert({ fold2: P.fold2, fold1: 2, foldWall: 0, foldTenpai: null, W: P.W, gang: P.gang, peng: P.peng, pengWhy: P.pengWhy, foldWord: '算了算，这把胡不了，先保分', breakWord: '' });
    return {
      decideTurn(g, seat, ctx) {
        const d = base.decideTurn(g, seat, ctx);
        if (d.type !== 'discard' || d.fold) return d;
        const p = g.players[seat], k = p.melds.length, rows = discardTable(p.hand, k, g.visible(seat));
        const minS = Math.min(...rows.map(r => r.s)), eff = r => r.uke * 10 + r.lone;
        if (P.breakThin && minS === 0) {   // 一般：听的牌只剩 ≤4 张，嫌少，拆了找更好的
          const ready = rows.filter(r => r.s === 0), top = ready.reduce((a, b) => eff(b) > eff(a) ? b : a);
          const alt = rows.filter(r => r.s === 1).reduce((a, b) => !a || eff(b) > eff(a) ? b : a, null);
          if (top.uke <= 4 && alt && alt.uke >= 16) return { type: 'discard', tile: alt.tile, why: `算了一下只剩 ${top.uke} 张能胡，太少，拆了重来` };
          return d;
        }
        if (!P.value) return d;
        const c = counts(p.hand);
        // 清一色（×4）：不比平胡慢 flushSlack 步就往清一色做
        let fb = null;
        for (const r of rows) { c[r.tile]--; r.fs = flushShanten(c, p.melds, k); c[r.tile]++; if (!fb || r.fs < fb.fs || (r.fs === fb.fs && (r.s < fb.s || (r.s === fb.s && eff(r) > eff(fb))))) fb = r; }
        if (fb.fs <= minS + P.flushSlack && fb.fs < 99) {
          return fb.tile === d.tile ? d : { type: 'discard', tile: fb.tile, why: `算过了，往清一色做（×4），打 ${tName(fb.tile)}` };
        }
        // 碰碰胡（×2）：碰过牌以后不比平胡慢就往碰碰胡做
        if (k) {
          let tb = null;
          for (const r of rows) { c[r.tile]--; r.ts = ttShanten(c, k); c[r.tile]++; if (!tb || r.ts < tb.ts || (r.ts === tb.ts && (r.s < tb.s || (r.s === tb.s && eff(r) > eff(tb))))) tb = r; }
          if (tb.ts <= minS && tb.tile !== d.tile) return { type: 'discard', tile: tb.tile, why: `算过了，往碰碰胡做（翻倍），打 ${tName(tb.tile)}` };
        }
        return d;
      },
      decideReact(g, seat, t, opts) {
        if (opts.hu) return { type: 'hu' };
        const p = g.players[seat], k = p.melds.length, c = counts(p.hand);
        if (P.keepTenpai && shanten(c, k) === 0) {
          if (opts.gang) { c[t] -= 3; const s1 = shanten(c, k + 1); c[t] += 3; if (s1 <= 0) return { type: 'gang' }; }
          if (opts.peng && pengShanten(c, k, t) === 0) return { type: 'peng' };
          return { type: 'pass' };
        }
        return base.decideReact(g, seat, t, opts);
      },
    };
  }
  // 算牌 · 一般：数得清牌，但只会算「快不快」。破绽：听牌只剩 ≤4 张能胡就嫌少拆掉（算得太死，坎张、单吊常常被拆，错过胡牌）；
  // 只在碰了变快时才碰（不知道碰牌能抢回合、多摸牌）；不看番型；不防守。
  // 实测（16000 局、换座位，折成 4000 局；运气误差约 ±90）：算牌一般对稳健一般 −607，算牌高手对算牌一般 +958，
  // 算牌高手对稳健一般 +226、对激进高手 +154（在运气范围内，差不多）。只拆 ≤2 张的版本，高手对一般只 +118（分不出来）。
  // 清一色那步测下来不加分也不减分（+108 对 +118），留着是为了「会算番」这个性格。
  const COUNTER_NORMAL = makeCounter({ fold2: 9, W: [0, 0, 0], gang: (s1, s0) => s1 <= s0, peng: (best, s0) => best < s0, breakThin: true, value: false, keepTenpai: false });
  // 算牌 · 高手：碰了不变慢就碰、杠全杠；听牌绝不拆；清一色只慢一步也做、碰碰胡不慢就做；一点点防守（有人亮三组、自己还远）。
  const COUNTER_EXPERT = makeCounter({ fold2: 0.85, W: [0, 0.5, 1.5], gang: () => true, peng: (best, s0) => best <= s0, pengWhy: '算过了，碰了不亏还能抢一轮摸牌', breakThin: false, value: true, flushSlack: 1, keepTenpai: true });
  // ===== 清一色 =====
  const SUIT_NAME = ['万', '条', '筒'];
  const inSuit = (t, S) => t < 27 && ((t / 9) | 0) === S;
  function suitShanten(c, melds, k, S) {   // 只用某一门的牌算清一色向听；副露不是这一门就做不成（99）
    if (melds.some(m => !inSuit(m.tile, S))) return 99;
    const cs = new Int8Array(34); for (let i = S * 9; i < S * 9 + 9; i++) cs[i] = c[i];
    return shanten(cs, k);
  }
  const suitCount = (c, S) => { let n = 0; for (let i = S * 9; i < S * 9 + 9; i++) n += c[i]; return n; };
  const FLUSH_STATE = new WeakMap();   // 这一局的玩家对象 → { on: 开始做了没有, S: 做哪一门, n: 开始时这门几张, told: 说过理由没有, gaveUp: 高手放弃了没有 }
  const flushState = p => { let v = FLUSH_STATE.get(p); if (!v) { v = { on: false, S: -1, n: 0, told: false, gaveUp: false }; FLUSH_STATE.set(p, v); } return v; };
  // 往 S 门清一色打：清一色向听最小 → 清一色进张最多 → 先打别的门 → 平胡牌效
  function flushDiscard(g, seat, S) {
    const p = g.players[seat], k = p.melds.length, c = counts(p.hand), vis = g.visible(seat);
    const rows = discardTable(p.hand, k, vis), eff = r => r.uke * 10 + r.lone;
    for (const r of rows) {
      c[r.tile]--;
      r.fs = suitShanten(c, p.melds, k, S); r.fu = 0;
      if (r.fs < 99) for (let x = S * 9; x < S * 9 + 9; x++) {
        const left = 4 - c[x] - vis[x] - (x === r.tile ? 1 : 0);
        if (left > 0) { c[x]++; if (suitShanten(c, p.melds, k, S) < r.fs) r.fu += left; c[x]--; }
      }
      c[r.tile]++;
    }
    const better = (a, b) => b.fs !== a.fs ? b.fs < a.fs : b.fu !== a.fu ? b.fu > a.fu : inSuit(b.tile, S) !== inSuit(a.tile, S) ? !inSuit(b.tile, S) : eff(b) > eff(a);
    return { rows, best: rows.reduce((a, b) => better(a, b) ? b : a) };
  }
  function flushTurn(g, seat, S, st, word) {
    const { best } = flushDiscard(g, seat, S);
    let why = '';
    if (!st.told) { st.told = true; why = `${word}，做${SUIT_NAME[S]}子清一色（×4），先打 ${tName(best.tile)}`; }
    return { type: 'discard', tile: best.tile, why };
  }
  function flushPick(p, hand) {   // 哪一门最多（副露都在这一门才算，副露算 3 张）→ { S, n }
    const c = counts(hand); let S = -1, n = -1;
    for (let x = 0; x < 3; x++) { if (p.melds.some(m => !inSuit(m.tile, x))) continue; const k = suitCount(c, x) + p.melds.length * 3; if (k > n) { n = k; S = x; } }
    return { S, n };
  }
  // 清一色 · 一般：平时照稳健一般打；哪一门凑到 8 张就认准这门做清一色，做了就不回头。
  // 破绽：不管离清一色还有多远都做；做了以后只碰 / 杠这一门，别的门的听牌也会拆掉；不防守。
  // 实测（16000 局、换座位，折成 4000 局；运气误差约 ±85）：清一色一般对稳健一般 −471，清一色高手对清一色一般 +690，
  // 清一色高手对稳健一般 +95（差不多）。每人每 100 局大约有 20 局开始做清一色，真做成的不到 1 局（没有吃，清一色很难）。
  // 试过 7 张就做：对稳健一般 −1463（8000 局），太弱；开局就认准最多的那门、死不回头：一百局才胡一两把，−3645，没法玩。
  const FLUSH_NORMAL = {
    decideTurn(g, seat, ctx) {
      if (ctx.canHu) return { type: 'hu' };
      const p = g.players[seat], st = flushState(p);
      if (!st.on) { const k = flushPick(p, p.hand); if (k.S >= 0 && k.n >= 8) { st.on = true; st.S = k.S; st.n = k.n; } }
      if (!st.on) return BOT.decideTurn(g, seat, ctx);
      const ag = ctx.angang.find(t => inSuit(t, st.S)); if (ag != null) return { type: 'angang', tile: ag };
      const bg = ctx.bugang.find(t => inSuit(t, st.S)); if (bg != null) return { type: 'bugang', tile: bg };
      return flushTurn(g, seat, st.S, st, `${SUIT_NAME[st.S]}子有 ${st.n} 张了`);
    },
    decideReact(g, seat, t, opts) {
      if (opts.hu) return { type: 'hu' };
      const st = flushState(g.players[seat]);
      if (!st.on) return BOT.decideReact(g, seat, t, opts);
      if (!inSuit(t, st.S)) return { type: 'pass' };   // 别的门碰了就做不成清一色
      if (opts.gang) return { type: 'gang' };
      if (opts.peng) return { type: 'peng' };
      return { type: 'pass' };
    },
  };
  // 清一色 · 高手：平时照算牌高手打；某一门凑到 8 张、而且清一色最多只比平胡慢 2 步才开始做；
  // 做了以后慢到 3 步以上、或者平胡已经听牌，就放弃改打平胡（不回头再做）；这一门的牌碰了不变慢才碰，杠全杠。
  // 试过的门槛（各 8000 局，对稳健一般，折成 4000 局，运气误差约 ±150）：只在不慢时才做 +274 但 2000 局一次清一色都没有；
  // 前期慢 2 步就做、不看张数 −2402（16000 局）；7 张、慢 2 步 −124；8 张、慢 2 步、做了以后慢 3 步才放弃 +189（就用这个）。
  function flushPlan(g, seat, hand, st) {
    const p = g.players[seat], k = p.melds.length, c = counts(hand);
    let S = -1, fs = 99;
    for (let x = 0; x < 3; x++) { const f = suitShanten(c, p.melds, k, x); if (f < fs || (f === fs && S >= 0 && suitCount(c, x) > suitCount(c, S))) { fs = f; S = x; } }
    const ns = shanten(c, k), n = S >= 0 ? suitCount(c, S) + k * 3 : 0;
    if (S < 0 || fs >= 99 || st.gaveUp || (ns <= 0 && fs > 0)) return { S, go: false, fs, ns, n };
    return { S, go: st.on ? fs <= ns + 3 : fs <= ns + 2 && n >= 8, fs, ns, n };
  }
  const FLUSH_EXPERT = {
    decideTurn(g, seat, ctx) {
      if (ctx.canHu) return { type: 'hu' };
      const p = g.players[seat], st = flushState(p);
      if (ctx.angang.length || ctx.bugang.length) return COUNTER_EXPERT.decideTurn(g, seat, ctx);   // 杠分马上到账，照杠
      const plan = flushPlan(g, seat, p.hand, st);
      if (plan.go) {
        st.on = true;
        const gap = plan.fs - plan.ns;
        return flushTurn(g, seat, plan.S, st, `${SUIT_NAME[plan.S]}子有 ${plan.n} 张，清一色${gap > 0 ? `只比平胡慢 ${gap} 步` : '不比平胡慢'}`);
      }
      const d = COUNTER_EXPERT.decideTurn(g, seat, ctx);
      if (st.on && !st.gaveUp && d.type === 'discard') { st.gaveUp = true; return { ...d, why: '清一色太慢了，改打平胡' + (d.why ? '；' + d.why : '') }; }
      return d;
    },
    decideReact(g, seat, t, opts) {
      if (opts.hu) return { type: 'hu' };
      const p = g.players[seat], st = flushState(p);
      if (!st.on || st.gaveUp) return COUNTER_EXPERT.decideReact(g, seat, t, opts);
      const plan = flushPlan(g, seat, p.hand, st);
      if (!plan.go) return COUNTER_EXPERT.decideReact(g, seat, t, opts);
      if (!inSuit(t, plan.S)) return { type: 'pass' };   // 别的门碰了就做不成清一色
      if (opts.gang) return { type: 'gang' };
      if (opts.peng) {
        const c = counts(p.hand), melds = p.melds.concat({ type: 'peng', tile: t }); c[t] -= 2;
        let best = 99; for (let x = 0; x < 34; x++) if (c[x]) { c[x]--; best = Math.min(best, suitShanten(c, melds, p.melds.length + 1, plan.S)); c[x]++; }
        if (best <= plan.fs) return { type: 'peng', why: `碰 ${tName(t)}，${SUIT_NAME[plan.S]}子清一色更近了` };
      }
      return { type: 'pass' };
    },
  };
  // ===== 碰碰胡 =====
  const PUNG_STATE = new WeakMap();   // 这一局的玩家对象 → { on, told, gaveUp }
  const pungState = p => { let v = PUNG_STATE.get(p); if (!v) { v = { on: false, told: false, gaveUp: false }; PUNG_STATE.set(p, v); } return v; };
  const pairCount = (c, k) => { let n = k; for (let i = 0; i < 34; i++) if (c[i] >= 2) n++; return n; };   // 对子 + 刻子 + 副露
  // 往碰碰胡打：碰碰胡向听小 → 碰碰胡进张多 → 先打单张 → 平胡牌效
  function pungDiscard(g, seat) {
    const p = g.players[seat], k = p.melds.length, c = counts(p.hand), vis = g.visible(seat);
    const rows = discardTable(p.hand, k, vis), eff = r => r.uke * 10 + r.lone;
    for (const r of rows) {
      c[r.tile]--;
      r.ts = ttShanten(c, k); r.tu = 0;
      for (let x = 0; x < 34; x++) {
        if (!c[x] || c[x] >= 3) continue;
        const left = 4 - c[x] - vis[x] - (x === r.tile ? 1 : 0);
        if (left > 0) { c[x]++; if (ttShanten(c, k) < r.ts) r.tu += left; c[x]--; }
      }
      r.single = c[r.tile] === 0;
      c[r.tile]++;
    }
    const better = (a, b) => b.ts !== a.ts ? b.ts < a.ts : b.tu !== a.tu ? b.tu > a.tu : b.single !== a.single ? b.single : eff(b) > eff(a);
    return rows.reduce((a, b) => better(a, b) ? b : a);
  }
  function pungTurn(g, seat, st, word) {
    const best = pungDiscard(g, seat);
    let why = '';
    if (!st.told) { st.told = true; why = `${word}，往碰碰胡做（翻倍），先打 ${tName(best.tile)}`; }
    return { type: 'discard', tile: best.tile, why };
  }
  // 碰碰胡 · 一般：平时照稳健一般打；对子、刻子（含碰出来的）凑到 4 个就认准碰碰胡，做了就不回头。
  // 破绽：不管碰碰胡比平胡慢多少都做，平胡听牌了也拆；做了以后什么都碰、什么都杠（碰了变慢也碰）；不防守。
  // 实测（16000 局、换座位，折成 4000 局；运气误差约 ±80）：碰碰胡一般对稳健一般 −208，碰碰胡高手对碰碰胡一般 +528，
  // 碰碰胡高手对稳健一般 +187、对激进高手 −178（激进高手稍强一点）。每人每 100 局约 30 局开始做，胡出碰碰胡：一般约 2.7 局、高手约 2 局。
  // 试过 3 个就做：对稳健一般 −926（8000 局），太弱；5 个才做：+167，和高手分不开。
  const PUNGS_NORMAL = {
    decideTurn(g, seat, ctx) {
      if (ctx.canHu) return { type: 'hu' };
      const p = g.players[seat], st = pungState(p), c = counts(p.hand), k = p.melds.length;
      if (!st.on && pairCount(c, k) >= 4) st.on = true;
      if (!st.on) return BOT.decideTurn(g, seat, ctx);
      if (ctx.angang.length) return { type: 'angang', tile: ctx.angang[0] };
      if (ctx.bugang.length) return { type: 'bugang', tile: ctx.bugang[0] };
      return pungTurn(g, seat, st, `对子、刻子有 ${pairCount(c, k)} 个了`);
    },
    decideReact(g, seat, t, opts) {
      if (opts.hu) return { type: 'hu' };
      const st = pungState(g.players[seat]);
      if (!st.on) return BOT.decideReact(g, seat, t, opts);
      if (opts.gang) return { type: 'gang' };
      if (opts.peng) return { type: 'peng' };
      return { type: 'pass' };
    },
  };
  // 碰碰胡 · 高手：平时照激进高手打（能碰就碰、杠全杠）；对子、刻子凑到 4 个、而且碰碰胡最多只比平胡慢 2 步才开始做；
  // 做了以后慢到 4 步以上、或者平胡已经听牌就放弃（这局不再做）；做的时候碰了不变慢才碰。
  // 试过的门槛（各 8000 局，对稳健一般，折成 4000 局，运气误差约 ±170）：慢 1 步 / 4 个 +453（碰碰胡 257 次）；
  // 不慢 / 3 个 +337（157 次）；慢 2 步 / 4 个 +354（337 次，就用这个：分数差不多，碰碰胡最多）；平时照算牌高手打 +268。
  function pungPlan(g, seat, hand, st) {
    const p = g.players[seat], k = p.melds.length, c = counts(hand), ts = ttShanten(c, k), ns = shanten(c, k), n = pairCount(c, k);
    if (st.gaveUp || (ns <= 0 && ts > 0)) return { go: false, ts, ns, n };
    return { go: st.on ? ts <= ns + 3 : ts <= ns + 2 && n >= 4, ts, ns, n };
  }
  const PUNGS_EXPERT = {
    decideTurn(g, seat, ctx) {
      if (ctx.canHu) return { type: 'hu' };
      const p = g.players[seat], st = pungState(p);
      if (ctx.angang.length || ctx.bugang.length) return AGGRESSIVE_EXPERT.decideTurn(g, seat, ctx);
      const plan = pungPlan(g, seat, p.hand, st);
      if (plan.go) {
        st.on = true;
        const gap = plan.ts - plan.ns;
        return pungTurn(g, seat, st, `对子、刻子有 ${plan.n} 个，碰碰胡${gap > 0 ? `只比平胡慢 ${gap} 步` : '不比平胡慢'}`);
      }
      const d = AGGRESSIVE_EXPERT.decideTurn(g, seat, ctx);
      if (st.on && !st.gaveUp && d.type === 'discard') { st.gaveUp = true; return { ...d, why: '碰碰胡太慢了，改打平胡' + (d.why ? '；' + d.why : '') }; }
      return d;
    },
    decideReact(g, seat, t, opts) {
      if (opts.hu) return { type: 'hu' };
      const p = g.players[seat], st = pungState(p);
      if (!st.on || st.gaveUp) return AGGRESSIVE_EXPERT.decideReact(g, seat, t, opts);
      const plan = pungPlan(g, seat, p.hand, st);
      if (!plan.go) return AGGRESSIVE_EXPERT.decideReact(g, seat, t, opts);
      if (opts.gang) return { type: 'gang' };
      if (opts.peng) {
        const c = counts(p.hand), k = p.melds.length; c[t] -= 2;
        let best = 99; for (let x = 0; x < 34; x++) if (c[x]) { c[x]--; best = Math.min(best, ttShanten(c, k + 1)); c[x]++; }
        if (best <= plan.ts) return { type: 'peng', why: `碰 ${tName(t)}，碰碰胡更近了` };
      }
      return { type: 'pass' };
    },
  };
  // ===== 七对 =====
  const PAIRS_STATE = new WeakMap();   // 这一局的玩家对象 → { on, told, gaveUp }
  const pairsState = p => { let v = PAIRS_STATE.get(p); if (!v) { v = { on: false, told: false, gaveUp: false }; PAIRS_STATE.set(p, v); } return v; };
  const pairs7 = c => { let n = 0; for (let i = 0; i < 34; i++) n += c[i] >> 1; return n; };   // 四张一样算两对（豪华七对）
  // 往七对打：七对向听小 →（高手：有人像快听牌时）放炮危险小 → 剩下的单张还能凑成对的张数多（先打别人打过、剩得少的单张）→ 平胡牌效
  function pairsDiscard(g, seat, safe) {
    const p = g.players[seat], c = counts(p.hand), vis = g.visible(seat);
    const rt = safe ? readTable(g, seat) : null, seen = new Int8Array(34);
    if (rt) for (let x = 0; x < 34; x++) seen[x] = vis[x] + c[x];
    const rows = discardTable(p.hand, 0, vis), eff = r => r.uke * 10 + r.lone;
    for (const r of rows) {
      c[r.tile]--;
      r.s7 = shanten7(c, 0); r.u7 = 0;
      for (let x = 0; x < 34; x++) if (c[x] === 1 || c[x] === 3) r.u7 += Math.max(0, 4 - c[x] - vis[x] - (x === r.tile ? 1 : 0));
      c[r.tile]++;
      r.risk = rt && rt.maxT >= 0.5 ? Math.round(rt.opp.reduce((a, q) => a + q.th * dangerOf(g, seen, r.tile, q.o), 0) * 20) : 0;
    }
    const plainBetter = (a, b) => b.s7 !== a.s7 ? b.s7 < a.s7 : b.u7 !== a.u7 ? b.u7 > a.u7 : eff(b) > eff(a);
    const better = (a, b) => b.s7 !== a.s7 ? b.s7 < a.s7 : b.risk !== a.risk ? b.risk < a.risk : plainBetter(a, b);
    const best = rows.reduce((a, b) => better(a, b) ? b : a), plain = rows.reduce((a, b) => plainBetter(a, b) ? b : a);
    return { tile: best.tile, why: plain.tile !== best.tile ? `${rt.who}${rt.why}，七对挑张安全的单张打 ${tName(best.tile)}` : '' };
  }
  function pairsTurn(g, seat, st, word, safe) {
    const best = pairsDiscard(g, seat, safe);
    let why = best.why;
    if (!st.told) { st.told = true; why = `${word}，往七对做（翻倍，不碰牌），先打 ${tName(best.tile)}`; }
    return { type: 'discard', tile: best.tile, why };
  }
  // 七对 · 一般：平时照稳健一般打；对子凑到 4 个（四张一样算两对）就认准七对，做了就不回头。
  // 破绽：平胡听牌了也拆；做了以后不碰、不杠（杠了就不是门清）；不防守。
  // 实测（16000 局、换座位，折成 4000 局；运气误差约 ±90）：七对一般对稳健一般 −886，七对高手对七对一般 +539，
  // 七对高手对稳健一般 −207（稍弱：七对不能碰，这套规则里碰很值钱）。每人每 100 局胡出七对约 1.4 局（稳健一般约 0.85、算牌高手约 0.5）。
  // 试过：3 个就做 −2413、4 个就做而且整局都不碰 −2342（各 8000 局，对稳健一般），太弱；
  // 5 个才做 −18，和稳健一般一样，比高手还强，不行。
  const PAIRS_NORMAL = {
    decideTurn(g, seat, ctx) {
      if (ctx.canHu) return { type: 'hu' };
      const p = g.players[seat], st = pairsState(p), c = counts(p.hand);
      if (!st.on && !p.melds.length && pairs7(c) >= 4) st.on = true;
      if (!st.on) return BOT.decideTurn(g, seat, ctx);
      return pairsTurn(g, seat, st, `对子有 ${pairs7(c)} 个了`);
    },
    decideReact(g, seat, t, opts) {
      if (opts.hu) return { type: 'hu' };
      const st = pairsState(g.players[seat]);
      if (!st.on) return BOT.decideReact(g, seat, t, opts);
      return { type: 'pass' };
    },
  };
  // 七对 · 高手：平时照算牌高手打；对子凑到 4 个、而且七对不比平胡慢才开始做（不碰牌）；
  // 做了以后慢到 2 步以上、或者平胡已经听牌就放弃（这局不再做）；有暗杠 / 补杠照杠（马上收分，七对也就不做了）；
  // 有人像快听牌时，在一样快的单张里挑安全的打（七对打哪张单张都行，最好躲）。
  // 试过的门槛（各 8000 局，对稳健一般，折成 4000 局，运气误差约 ±150）：4 个、慢 1 步也做 −184；4 个、不慢 −81；
  // 加挑安全单张 −133（分不出好坏，留着：这是七对高手该会的）；只在七对更快时才做 +169，但七对只比稳健一般多一点点（看不出性格）；
  // 5 个才做 +382，七对比稳健一般还少；平时照稳健高手打 −421。
  function pairsPlan(g, seat, hand, st) {
    const p = g.players[seat], c = counts(hand), s7 = shanten7(c, p.melds.length), ns = shantenNormal(c, p.melds.length), n = pairs7(c);
    if (st.gaveUp || s7 >= 99 || (ns <= 0 && s7 > 0)) return { go: false, s7, ns, n };
    return { go: st.on ? s7 <= ns + 1 : s7 <= ns && n >= 4, s7, ns, n };
  }
  const PAIRS_EXPERT = {
    decideTurn(g, seat, ctx) {
      if (ctx.canHu) return { type: 'hu' };
      const p = g.players[seat], st = pairsState(p);
      if (ctx.angang.length || ctx.bugang.length) return COUNTER_EXPERT.decideTurn(g, seat, ctx);
      const plan = pairsPlan(g, seat, p.hand, st);
      if (plan.go) {
        st.on = true;
        const gap = plan.s7 - plan.ns;
        return pairsTurn(g, seat, st, `对子有 ${plan.n} 个，七对${gap < 0 ? '比平胡还快' : '不比平胡慢'}`, true);
      }
      const d = COUNTER_EXPERT.decideTurn(g, seat, ctx);
      if (st.on && !st.gaveUp && d.type === 'discard') { st.gaveUp = true; return { ...d, why: '七对太慢了，改打平胡' + (d.why ? '；' + d.why : '') }; }
      return d;
    },
    decideReact(g, seat, t, opts) {
      if (opts.hu) return { type: 'hu' };
      const p = g.players[seat], st = pairsState(p);
      if (!st.on || st.gaveUp) return COUNTER_EXPERT.decideReact(g, seat, t, opts);
      if (!pairsPlan(g, seat, p.hand, st).go) return COUNTER_EXPERT.decideReact(g, seat, t, opts);
      return { type: 'pass' };   // 做七对就不能碰
    },
  };
  // ===== 佛系 =====
  // 「随缘」的骰子：只用自己的手牌、副露和桌上公开的东西（局数、牌墙剩几张、各家打了几张）算出来，
  // 同一个局面问几次都一样（公平检查要求换掉别人的手牌 / 牌墙后决定不变），测试里也能重复。
  function dice(g, seat, salt) {
    const p = g.players[seat], c = counts(p.hand); let h = (2166136261 ^ salt) >>> 0;
    const mix = x => { h = Math.imul(h ^ x, 16777619); };
    mix(seat); mix(g.roundNo || 0); mix(g.wall.length);
    for (let i = 0; i < 34; i++) mix(c[i] * 37 + i);
    for (const m of p.melds) mix(m.tile + 100);
    for (const q of g.players) mix(q.river.length);
    h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  const BUDDHA_STATE = new WeakMap();   // 这一局的玩家对象 → { told }
  const buddhaState = p => { let v = BUDDHA_STATE.get(p); if (!v) { v = { told: false }; BUDDHA_STATE.set(p, v); } return v; };
  const BUDDHA_WORDS = ['随缘吧，打 ', '不想算了，打 ', '感觉它想走了，打 ', '看着顺眼，打 '];
  // 佛系 · 一般：平时照稳健一般打；大约五手里有一手「随缘」，在不变慢的牌里随手挑一张（常常挑到进张少的）；暗杠补杠随缘（一半不杠）；不防守。
  // 实测（16000 局、换座位，折成 4000 局；运气误差约 ±70）：佛系一般对稳健一般 −847，佛系高手对佛系一般 +917，佛系高手对稳健一般 −15（一样强）。
  // 试过（各 8000 局，对稳健一般）：随缘时允许慢一步 −2686~−3406，太弱；能碰时一半不碰 −1007~−1677；就用现在这版 −788。
  const BUDDHA_NORMAL = {
    decideTurn(g, seat, ctx) {
      if (ctx.canHu) return { type: 'hu' };
      const d = BOT.decideTurn(g, seat, ctx);
      if (d.type !== 'discard') return dice(g, seat, 7) < 0.5 ? d : { type: 'discard', tile: BOT.hint(g, seat) };   // 杠不杠随缘
      if (dice(g, seat, 1) >= 0.2) return d;
      const p = g.players[seat], rows = discardTable(p.hand, p.melds.length, g.visible(seat)), minS = Math.min(...rows.map(r => r.s));
      const alt = rows.filter(r => r.s <= minS && r.tile !== d.tile);
      if (!alt.length) return d;
      const r = alt[Math.floor(dice(g, seat, 2) * alt.length)], st = buddhaState(p);
      let why = ''; if (!st.told) { st.told = true; why = BUDDHA_WORDS[Math.floor(dice(g, seat, 3) * BUDDHA_WORDS.length)] + tName(r.tile); }
      return { type: 'discard', tile: r.tile, why };
    },
    decideReact(g, seat, t, opts) { return BOT.decideReact(g, seat, t, opts); },
  };
  // 佛系 · 高手：平时照稳健高手打（会防守）；大约五手里有一手，在「一样快、进张至少有最好那张八成半」的牌里随缘挑——看着随便，其实不亏；
  // 防守换牌时、听牌时换听都只在差不多的牌里换，不会拆听牌。
  // 试过（各 8000 局，对稳健一般）：现在这版 +40；三成随缘、八成进张 −144；平时照算牌高手打 +257（但「算」不像佛系）。
  const BUDDHA_EXPERT = {
    decideTurn(g, seat, ctx) {
      const d = STEADY_EXPERT.decideTurn(g, seat, ctx);
      if (d.type !== 'discard' || d.fold || d.why || dice(g, seat, 5) >= 0.2) return d;
      const p = g.players[seat], rows = discardTable(p.hand, p.melds.length, g.visible(seat)), eff = r => r.uke * 10 + r.lone;
      const me = rows.find(r => r.tile === d.tile); if (!me) return d;
      const alt = rows.filter(r => r.tile !== d.tile && r.s === me.s && eff(r) >= eff(me) * 0.85);
      if (!alt.length) return d;
      const r = alt[Math.floor(dice(g, seat, 6) * alt.length)], st = buddhaState(p);
      let why = ''; if (!st.told) { st.told = true; why = `${tName(r.tile)} 和 ${tName(d.tile)} 差不多，随缘打 ${tName(r.tile)}`; }
      return { type: 'discard', tile: r.tile, why };
    },
    decideReact(g, seat, t, opts) { return STEADY_EXPERT.decideReact(g, seat, t, opts); },
  };
  const BRAINS = {
    steady: { normal: BOT, expert: STEADY_EXPERT },
    cautious: { normal: CAUTIOUS_NORMAL, expert: CAUTIOUS_EXPERT },
    aggressive: { normal: AGGRESSIVE_NORMAL, expert: AGGRESSIVE_EXPERT },
    counter: { normal: COUNTER_NORMAL, expert: COUNTER_EXPERT },
    flush: { normal: FLUSH_NORMAL, expert: FLUSH_EXPERT },
    pungs: { normal: PUNGS_NORMAL, expert: PUNGS_EXPERT },
    pairs: { normal: PAIRS_NORMAL, expert: PAIRS_EXPERT },
    buddha: { normal: BUDDHA_NORMAL, expert: BUDDHA_EXPERT },
  };

  // ===== 多变：每局换成另一种性格 =====
  // 一般：开局随手抽一种（不看手牌）。破绽：好牌抽到谨慎就打得畏手畏脚，烂牌抽到稳健就硬冲放炮；用的是各性格的一般打法。
  // 高手：看起手牌挑「最合适」的性格（FIT 打分，差不多的随机挑，让人猜不透），用各性格的高手打法。
  // 以后加了新性格，在 FIT 里给它写一个打分，多变就会用上它（没写打分的只会被一般难度随手抽到）。
  const FIT = {
    // 起手向听数大约：≤2 占 10%、3 占 36%、4 占 40%、≥5 占 14%。现在大约三局里有一局用谨慎。
    // 试过 4 向听就用谨慎（一半以上的局都谨慎）：对多变一般 +307、对稳健高手 −616；现在这版 +670、−353（各 4000 局）。
    steady: sh => sh <= 3 ? 1 : sh === 4 ? 0.5 : 0,      // 起手还行：照常进攻
    cautious: sh => sh >= 5 ? 1 : sh === 4 ? 0.5 : 0,    // 起手很烂：反正难胡，先求稳
    aggressive: (sh, c) => { const pairs = c.filter(x => x >= 2).length; return pairs >= 3 ? 1.1 : pairs === 2 ? 0.75 : 0.2; },   // 对子多：碰的机会多
    pairs: (sh, c) => pairs7(c) >= 5 ? 1.3 : 0,   // 起手 ≥5 对（七对已经一向听）：七对（比碰碰胡的 ≥4 个对子优先）
    pungs: (sh, c) => c.filter(x => x >= 2).length >= 4 ? 1.25 : 0,   // 起手 ≥4 个对子：碰碰胡最有戏（比激进的 1.1 优先）
    flush: (sh, c) => { let m = 0; for (let s = 0; s < 3; s++) { let n = 0; for (let i = s * 9; i < s * 9 + 9; i++) n += c[i]; m = Math.max(m, n); } return m >= 9 ? 1.3 : 0; },   // 某一门 ≥9 张：清一色最有戏
    counter: (sh, c) => { let m = 0; for (let s = 0; s < 3; s++) { let n = 0; for (let i = s * 9; i < s * 9 + 9; i++) n += c[i]; m = Math.max(m, n); } return m >= 8 ? 1.2 : 0; },   // 某一门 ≥8 张：交给算牌去算清一色
  };
  const VARIED_PICK = new WeakMap();   // 这一局的玩家对象 → { style, why, told }（每局 newRound 会换新的玩家对象）
  function variedPick(g, seat, lv) {
    const p = g.players[seat];
    let v = VARIED_PICK.get(p);
    if (v) return v;
    const pool = Object.keys(BRAINS).filter(k => k !== 'varied');
    const rnd = (g.h && g.h.random) || Math.random, pickOne = a => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
    let style, why;
    if (lv === 'expert') {
      const h = p.drawn != null && p.hand.length % 3 === 2 ? removeN(p.hand, p.drawn, 1) : p.hand;   // 看 13 张起手牌
      const sh = shanten(counts(h), p.melds.length);
      const hc = counts(h), fits = pool.map(k => ({ k, f: FIT[k] ? FIT[k](sh, hc) : 0 })), top = Math.max(...fits.map(x => x.f));
      style = pickOne(fits.filter(x => x.f >= top - 0.01)).k;
      why = `起手 ${sh} 向听、${[...hc].filter(x => x >= 2).length} 个对子，这局用「${STYLES[style].name}」的打法`;
    } else {
      style = pickOne(pool);
      why = `这局随手换成「${STYLES[style].name}」的打法`;
    }
    v = { style, why, told: false };
    VARIED_PICK.set(p, v);
    return v;
  }
  const varied = lv => ({
    decideTurn(g, seat, ctx) {
      const v = variedPick(g, seat, lv), d = BRAINS[v.style][lv].decideTurn(g, seat, ctx);
      if (d && !v.told) { v.told = true; return { ...d, why: v.why + (d.why ? '；' + d.why : '') }; }   // 这局第一手在复盘里说一声
      return d;
    },
    decideReact(g, seat, t, opts) { return BRAINS[variedPick(g, seat, lv).style][lv].decideReact(g, seat, t, opts); },
  });
  BRAINS.varied = { normal: varied('normal'), expert: varied('expert') };
  // 多变这局选了哪种性格（还没选就是空字符串），给界面显示用
  function currentStyle(g, seat) { const v = g && g.players[seat] && VARIED_PICK.get(g.players[seat]); return v ? v.style : ''; }
  // 按性格 + 难度给一个电脑大脑：{ decideTurn, decideReact }，返回的动作可能带 why（给复盘看的理由）
  function brain(style, level) {
    const st = STYLES[style] ? style : 'steady', lv = LEVELS[level] ? level : 'normal';
    const base = BRAINS[st][lv];
    return {
      style: st, level: lv, label: STYLES[st].name + '·' + LEVELS[lv],
      decideTurn: (g, seat, ctx) => base.decideTurn(g, seat, ctx),
      decideReact: (g, seat, t, opts) => base.decideReact(g, seat, t, opts),
    };
  }

  // ===== 牌局 =====
  // 重开时直接结束旧局的等待，不当成 AI 超时或犯规交给电脑代打。
  class RoundAborted extends Error { constructor() { super('这局重开了'); this.name = 'RoundAborted'; } }
  class Game {
    constructor(agents, hooks = {}) {
      this.agents = agents; this.h = hooks;
      this.scores = [0, 0, 0, 0]; this.dealer = 0; this.roundNo = 0;
      this.players = [0, 1, 2, 3].map(() => ({ hand: [], melds: [], river: [], drawn: null }));
      this.wall = []; this.cur = -1; this.last = null; this.over = true;
    }
    emit(ev) { if (this.h.onEvent) this.h.onEvent(ev, this); }
    async pause(ms) { if (this.h.delay) await this.h.delay(ms); }
    // 牌河和公开副露所有人都能看见，暗杠只有本人能算进已知牌。
    visible(seat) {
      const v = new Int8Array(34);
      for (const p of this.players) {
        for (const r of p.river) if (!r.taken) v[r.t]++;
        for (const m of p.melds) {
          if (m.hidden && p !== this.players[seat]) continue;
          v[m.tile] += m.type === 'gang' ? 4 : 3;
        }
      }
      return v;
    }
    newRound() {
      const w = []; for (let t = 0; t < 34; t++) for (let k = 0; k < 4; k++) w.push(t);
      const rnd = this.h.random || Math.random;
      for (let i = w.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [w[i], w[j]] = [w[j], w[i]]; }
      this.wall = w; this.last = null; this.over = false; this.gangDelta = [0, 0, 0, 0];
      this.players = [0, 1, 2, 3].map(() => ({ hand: [], melds: [], river: [], drawn: null }));
      for (let r = 0; r < 13; r++) for (let k = 0; k < 4; k++) this.players[(this.dealer + k) % 4].hand.push(this.wall.shift());
      for (const p of this.players) p.hand.sort((a, b) => a - b);
    }
    pay(to, from, n) { this.scores[to] += n; this.scores[from] -= n; this.gangDelta[to] += n; this.gangDelta[from] -= n; }
    validTurn(a, seat, ctx) {
      if (!a) return null; const p = this.players[seat];
      if (a.type === 'hu') return ctx.canHu ? a : null;
      if (a.type === 'angang') return ctx.angang.includes(a.tile) ? a : null;
      if (a.type === 'bugang') return ctx.bugang.includes(a.tile) ? a : null;
      if (a.type === 'discard') return p.hand.includes(a.tile) ? a : null;
      return null;
    }
    async askTurn(seat, ctx) {
      let a = null;
      try { a = await this.agents[seat].decideTurn(this, seat, ctx); }
      catch (e) { if (e instanceof RoundAborted) throw e; }
      const v = this.validTurn(a, seat, ctx);
      if (v) return v;
      const fb = BOT.decideTurn(this, seat, ctx);
      if (a && this.h.onInvalid) this.h.onInvalid(seat, a, fb);
      return fb;
    }
    async askReact(seat, t, opts, from) {
      let r = null;
      try { r = await this.agents[seat].decideReact(this, seat, t, opts, from); }
      catch (e) { if (e instanceof RoundAborted) throw e; }
      if (r && (r.type === 'pass' || opts[r.type] === true)) return r;
      const fb = BOT.decideReact(this, seat, t, opts);
      if (r && this.h.onInvalid) this.h.onInvalid(seat, r, fb);
      return fb;
    }
    async playRound() {
      this.newRound();
      const P = this.players;
      this.emit({ type: 'start' });
      let cur = this.dealer, needDraw = true, afterKan = false;
      for (;;) {
        const p = P[cur]; this.cur = cur;
        if (needDraw) {
          if (!this.wall.length) return this.endLiuju();
          const t = afterKan ? this.wall.pop() : this.wall.shift();
          p.hand.push(t); p.drawn = t;
          this.emit({ type: 'draw', seat: cur, tile: t });
        } else p.drawn = null;
        const k = p.melds.length;
        const ctx = { drew: needDraw, afterKan, haidi: needDraw && !this.wall.length, canHu: needDraw && isWin(counts(p.hand), k), angang: [], bugang: [] };
        if (needDraw && this.wall.length) {
          const c = counts(p.hand);
          for (let t = 0; t < 34; t++) if (c[t] === 4) ctx.angang.push(t);
          for (const m of p.melds) if (m.type === 'peng' && c[m.tile]) ctx.bugang.push(m.tile);
        }
        this.emit({ type: 'turn', seat: cur, ctx });
        const act = await this.askTurn(cur, ctx);
        if (act.type === 'hu') return this.endHu(cur, null, p.drawn, { gangKai: afterKan, haidi: ctx.haidi });
        if (act.type === 'angang' || act.type === 'bugang') {
          const t = act.tile;
          if (act.type === 'angang') {
            p.hand = removeN(p.hand, t, 4); p.melds.push({ type: 'gang', tile: t, hidden: true });
            for (let o = 0; o < 4; o++) if (o !== cur) this.pay(cur, o, 2);
          } else {
            p.hand = removeN(p.hand, t, 1); const m = p.melds.find(m => m.type === 'peng' && m.tile === t); m.type = 'gang'; m.added = true;
            for (let o = 0; o < 4; o++) if (o !== cur) this.pay(cur, o, 1);
          }
          p.hand.sort((a, b) => a - b); p.drawn = null;
          this.emit({ type: 'gang', seat: cur, tile: t, kind: act.type, say: act.say });
          await this.pause(600);
          needDraw = true; afterKan = true; continue;
        }
        // 打牌
        const t = act.tile;
        p.hand = removeN(p.hand, t, 1); p.hand.sort((a, b) => a - b); p.drawn = null;
        p.river.push({ t, taken: false }); this.last = { seat: cur, t };
        afterKan = false;
        this.emit({ type: 'discard', seat: cur, tile: t, say: act.say });
        await this.pause(350);
        // 别人的反应：胡 > 杠/碰；一炮多响时按出牌顺序最近的一家胡
        const order = [1, 2, 3].map(d => (cur + d) % 4);
        const asked = new Set(); let call = null;
        for (const s of order) {
          const q = P[s], c = counts(q.hand); c[t]++;
          const hu = isWin(c, q.melds.length); c[t]--;
          if (!hu) continue;
          asked.add(s);
          const opts = { hu: true, peng: c[t] >= 2, gang: c[t] >= 3 && this.wall.length > 0 };
          const r = await this.askReact(s, t, opts, cur);
          if (r.type === 'hu') { P[cur].river[P[cur].river.length - 1].taken = true; q.hand.push(t); return this.endHu(s, cur, t, {}); }
          if ((r.type === 'peng' || r.type === 'gang') && !call) call = { seat: s, type: r.type };
        }
        if (!call) {
          for (const s of order) {
            if (asked.has(s)) continue;
            const c = counts(P[s].hand);
            if (c[t] < 2) continue;
            const opts = { hu: false, peng: true, gang: c[t] >= 3 && this.wall.length > 0 };
            const r = await this.askReact(s, t, opts, cur);
            if (r.type === 'peng' || r.type === 'gang') call = { seat: s, type: r.type };
            break;
          }
        }
        if (call) {
          const q = P[call.seat];
          P[cur].river[P[cur].river.length - 1].taken = true;
          if (call.type === 'peng') {
            q.hand = removeN(q.hand, t, 2); q.melds.push({ type: 'peng', tile: t, from: cur });
            this.emit({ type: 'peng', seat: call.seat, tile: t, from: cur });
            await this.pause(500);
            cur = call.seat; needDraw = false; continue;
          }
          q.hand = removeN(q.hand, t, 3); q.melds.push({ type: 'gang', tile: t, from: cur });
          this.pay(call.seat, cur, 1);
          this.emit({ type: 'gang', seat: call.seat, tile: t, kind: 'minggang', from: cur });
          await this.pause(600);
          cur = call.seat; needDraw = true; afterKan = true; continue;
        }
        cur = (cur + 1) % 4; needDraw = true;
      }
    }
    endHu(w, from, tile, flags) {
      const p = this.players[w]; p.hand.sort((a, b) => a - b);
      const fan = fanOf(p, flags);
      const d = [0, 0, 0, 0];
      if (from == null) { for (let o = 0; o < 4; o++) if (o !== w) { d[o] -= fan.mult; d[w] += fan.mult; } }
      else { d[from] -= fan.mult; d[w] += fan.mult; }
      for (let i = 0; i < 4; i++) this.scores[i] += d[i];
      const res = { type: 'hu', winner: w, from, tile, fan, deltas: d, gang: this.gangDelta.slice(), round: this.roundNo + 1 };
      this.dealer = w; this.roundNo++; this.over = true; this.cur = -1;
      this.emit({ type: 'end', result: res });
      return res;
    }
    endLiuju() {
      const res = { type: 'liuju', deltas: [0, 0, 0, 0], gang: this.gangDelta.slice(), round: this.roundNo + 1 };
      this.roundNo++; this.over = true; this.cur = -1;
      this.emit({ type: 'end', result: res });
      return res;
    }
  }

  return { SUITS, HONORS, CN, tName, parseTile, counts, removeN, shanten, isWin, fanOf, meldTiles, bestDiscard, BOT, LEVELS, STYLES, brain, makeExpert, currentStyle, threatOf, dangerOf, discardTable, Game, RoundAborted };
})();
if (typeof module !== 'undefined') module.exports = MJ;
