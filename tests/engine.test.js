const assert = require('node:assert/strict');
const MJ = require('../web/engine.js');
const { counts, isWin, shanten, parseTile, tName, fanOf } = MJ;
const T = s => s.split(' ').filter(Boolean).map(parseTile);
let fail = 0;
const eq = (a, b, msg) => { if (a !== b) { fail++; console.log('FAIL', msg, a, b); } };
const ok = (v, msg) => { if (!v) { fail++; console.log('FAIL', msg); } };
// 固定种子的随机数，结果每次一样
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// 胡牌判定
eq(isWin(counts(T('1万 2万 3万 4万 5万 6万 7万 8万 9万 东 东 东 中 中')), 0), true, '清顺+刻+将');
eq(isWin(counts(T('1万 1万 2万 2万 3万 3万 5条 5条 7筒 7筒 东 东 中 中')), 0), true, '七对');
eq(isWin(counts(T('1万 1万 1万 1万 3万 3万 5条 5条 7筒 7筒 东 东 中 中')), 0), true, '豪华七对');
eq(isWin(counts(T('1万 2万 3万 4万 5万 6万 7万 8万 东 东 东 中 中 南')), 0), false, '不胡');
eq(isWin(counts(T('2万 3万 4万 中 中')), 3), true, '三副露+顺+将');
eq(isWin(counts(T('2万 3万 5万 中 中')), 3), false, '三副露不胡');
eq(isWin(counts(T('1筒 1筒 1筒 2筒 3筒 4筒 5筒 6筒 7筒 8筒 9筒 9筒 9筒 5筒')), 0), true, '九莲');
eq(shanten(counts(T('1万 2万 3万 4万 5万 6万 7万 8万 9万 东 东 中 中')), 0), 0, '听牌');
eq(parseTile('五万'), 4, 'parse 五万'); eq(parseTile('9饼'), 26, 'parse 9饼'); eq(parseTile('红中'), 31, '红中'); eq(parseTile('發'), 32, '發');
eq(tName(parseTile('7条')), '7条', 'roundtrip');
const f = fanOf({ hand: T('2万 2万 2万 5万 5万 5万 7万 7万 7万 9万 9万 9万 3万 3万'), melds: [] }, {});
eq(f.mult, 8, '碰碰胡清一色 = 8');

// ===== 内置程序：稳健全能 · 一般 / 高手 =====
const NORMAL = MJ.brain('steady', 'normal'), EXPERT = MJ.brain('steady', 'expert');
eq(NORMAL.label, '稳健全能·一般', '名字'); eq(EXPERT.label, '稳健全能·高手', '名字');
eq(MJ.brain('不存在', '乱写').label, '稳健全能·一般', '不认识的性格 / 难度退回默认');
// 摆一个局面：me = 南家手牌；opp[座位] = { melds: 碰了哪些, river: 打过哪些 }；wall = 牌墙剩几张
function table({ me, opp = {}, wall = 40 }) {
  const g = new MJ.Game([MJ.BOT, MJ.BOT, MJ.BOT, MJ.BOT]); g.newRound();
  Object.assign(g.players[0], { hand: T(me), melds: [], river: [] });
  for (const s of [1, 2, 3]) {
    const o = opp[s] || {}, p = g.players[s];
    p.melds = T(o.melds || '').map(t => ({ type: 'peng', tile: t }));
    p.river = T(o.river || '').map(t => ({ t, taken: false }));
    p.hand = Array(13 - 3 * p.melds.length).fill(33);
  }
  g.wall = Array(wall).fill(0);
  return g;
}
const CTX = { drew: true, canHu: false, angang: [], bugang: [] };
const riskOf = (g, t) => { const v = g.visible(), c = counts(g.players[0].hand), seen = new Int8Array(34); for (let x = 0; x < 34; x++) seen[x] = v[x] + c[x]; return [1, 2, 3].reduce((a, o) => a + MJ.threatOf(g, o) * MJ.dangerOf(g, seen, t, o), 0); };
const after = (g, t) => { const h = g.players[0].hand.slice(); h.splice(h.indexOf(t), 1); return shanten(counts(h), g.players[0].melds.length); };
const THREAT = { 2: { melds: '中 9条', river: '北 西 1万 5万 2条 南 7条 3筒 6筒 东 8万' } };
{ // 听 3万还是 5万？对手暗杠了哪张，不能改变提示、电脑决策或清一色风险判断。
  const g = table({ me: '2万 4万 6万 1筒 2筒 3筒 4筒 5筒 6筒 7筒 8筒 9筒 东 东', opp: { 1: { melds: '9万' } } });
  const kong = { type: 'gang', tile: parseTile('5万'), hidden: true };
  g.players[1].melds.push(kong);
  eq(g.visible()[kong.tile], 0, '暗杠牌面不属于公开信息');
  eq(g.visible(0)[kong.tile], 0, '看不见对手的暗杠牌面');
  eq(g.visible(1)[kong.tile], 4, '能数清自己暗杠的四张牌');
  eq(g.visible(0)[parseTile('9万')], 3, '公开的碰牌照常计数');
  const hint = MJ.BOT.hint(g, 0), move = NORMAL.decideTurn(g, 0, CTX).tile;
  const risk = MJ.dangerOf(g, g.visible(0), parseTile('2万'), 1);
  kong.tile = parseTile('北');
  eq(MJ.BOT.hint(g, 0), hint, '提示不看对手暗杠');
  eq(NORMAL.decideTurn(g, 0, CTX).tile, move, '电脑出牌不看对手暗杠');
  eq(MJ.dangerOf(g, g.visible(0), parseTile('2万'), 1), risk, '防守不看对手暗杠的花色');
  kong.hidden = false;
  eq(g.visible(0)[kong.tile], 4, '明杠的四张牌公开');
}
{ // 开局没人有威胁：高手和一般打得一样
  const g = table({ me: '2万 3万 4万 6万 7万 3条 4条 5筒 5筒 7筒 9筒 东 东 5条', opp: { 2: { river: '北 西 1万' } }, wall: 70 });
  eq(EXPERT.decideTurn(g, 0, CTX).tile, NORMAL.decideTurn(g, 0, CTX).tile, '开局：高手 = 一般');
}
{ // 对家碰了两组、我手牌还远：一般照打危险牌，高手弃和打安全牌
  const g = table({ me: '1万 2万 5万 7万 9万 3条 6条 8条 2筒 4筒 7筒 2条 5条 9筒', opp: THREAT, wall: 45 });
  const n = NORMAL.decideTurn(g, 0, CTX), e = EXPERT.decideTurn(g, 0, CTX);
  ok(riskOf(g, e.tile) < riskOf(g, n.tile) * 0.5, `防守：高手打 ${tName(e.tile)} 应该比一般的 ${tName(n.tile)} 安全得多`);
  ok(/对家/.test(e.why), '防守时写理由：' + e.why);
}
{ // 已经听牌：高手不弃和，照样保持听牌
  const g = table({ me: '2万 3万 4万 6万 7万 8万 3条 4条 5条 5筒 5筒 7筒 9筒 8条', opp: THREAT, wall: 30 });
  eq(after(g, EXPERT.decideTurn(g, 0, CTX).tile), 0, '听牌了照样进攻');
}
{ // 暗杠会拖慢一步：一般不杠，高手照杠（马上收 6 分）
  const g = table({ me: '3万 4万 5万 5万 5万 5万 6万 7万 2条 3条 4条 7筒 8筒 1筒', wall: 40 });
  const ctx = { ...CTX, angang: [parseTile('5万')] };
  eq(NORMAL.decideTurn(g, 0, ctx).type, 'discard', '一般：拖慢就不暗杠');
  eq(EXPERT.decideTurn(g, 0, ctx).type, 'angang', '高手：暗杠收 6 分');
}
{ // 补杠：两档都杠（不拖慢时）；高手任何时候都补杠
  const g = table({ me: '东 1万 2万 3万 5条 6条 7条 2筒 2筒 9筒 9筒', wall: 40 });
  g.players[0].melds = [{ type: 'peng', tile: parseTile('东') }];
  eq(EXPERT.decideTurn(g, 0, { ...CTX, bugang: [parseTile('东')] }).type, 'bugang', '高手：补杠');
}
{ // 有人像听牌了、我碰完还差得远：一般照碰，高手不碰
  const g = table({ me: '1万 1万 5万 5万 9万 3条 6条 8条 2筒 4筒 7筒 2条 9筒', opp: THREAT, wall: 45 });
  const opts = { hu: false, peng: true, gang: false }, t = parseTile('1万');
  eq(NORMAL.decideReact(g, 0, t, opts).type, 'peng', '一般：能快一步就碰');
  eq(EXPERT.decideReact(g, 0, t, opts).type, 'pass', '高手：手牌远又有危险时不碰');
  const g2 = table({ me: '1万 1万 5万 5万 9万 3条 6条 8条 2筒 4筒 7筒 2条 9筒', wall: 70 });
  eq(EXPERT.decideReact(g2, 0, t, opts).type, 'peng', '高手：没危险时照碰');
}

// ===== 内置程序：谨慎防守 · 一般 / 高手 =====
const CN = MJ.brain('cautious', 'normal'), CE = MJ.brain('cautious', 'expert');
eq(CE.label, '谨慎防守·高手', '名字');
{ // 对家碰了两组、我已经听牌：谨慎·一般被吓得拆听牌（破绽），谨慎·高手照样听牌
  const g = table({ me: '2万 3万 4万 6万 7万 8万 3条 4条 5条 5筒 5筒 7筒 9筒 8条', opp: THREAT, wall: 40 });
  const n = CN.decideTurn(g, 0, CTX), e = CE.decideTurn(g, 0, CTX);
  ok(after(g, n.tile) > 0 && /胆子小/.test(n.why), '谨慎一般：听牌也被吓得拆掉 ' + n.why);
  eq(after(g, e.tile), 0, '谨慎高手：听牌照样进攻');
}
{ // 对家碰了两组筒子（像清一色），下家打过 4筒：谨慎·一般以为「有人打过就安全」去打 4筒，谨慎·高手不上当
  const g = table({ me: '1万 2万 5万 7万 9万 3条 6条 8条 2筒 4筒 7筒 2条 5条 9筒', opp: { 2: { melds: '3筒 7筒', river: '北 西 1万 南 东 8万' }, 1: { river: '4筒 1条' } }, wall: 50 });
  const n = CN.decideTurn(g, 0, CTX), e = CE.decideTurn(g, 0, CTX);
  eq(tName(n.tile), '4筒', '谨慎一般：粗规矩打别人打过的牌');
  ok(riskOf(g, e.tile) < riskOf(g, n.tile) * 0.5, `谨慎高手打的 ${tName(e.tile)} 应该比 4筒 安全得多`);
}
{ // 对家碰了 1 组、打了 12 张（威胁中等）、我手牌远：稳健高手还在进攻，谨慎高手已经换安全牌
  const g = table({ me: '1万 2万 5万 7万 9万 3条 6条 8条 2筒 4筒 7筒 2条 5条 9筒', opp: { 2: { melds: '中', river: '北 西 1万 5万 2条 南 7条 3筒 6筒 东 8万 1条' } }, wall: 50 });
  const s = EXPERT.decideTurn(g, 0, CTX), e = CE.decideTurn(g, 0, CTX);
  ok(riskOf(g, e.tile) < riskOf(g, s.tile), `谨慎高手比稳健高手防得早：${tName(e.tile)} vs ${tName(s.tile)}`);
}
{ // 少碰：碰了只快到 2 向听的不碰；碰了就听牌的照碰；谨慎·一般被吓到时连听牌的碰也不碰
  const far = table({ me: '1万 1万 5万 5万 9万 3条 6条 8条 2筒 4筒 7筒 2条 9筒', wall: 70 });
  const opts = { hu: false, peng: true, gang: false }, t = parseTile('1万');
  eq(CN.decideReact(far, 0, t, opts).type, 'pass', '谨慎一般：碰了还远就不碰');
  eq(CE.decideReact(far, 0, t, opts).type, 'pass', '谨慎高手：碰了还远就不碰');
  const near = '1万 1万 2万 3万 4万 3条 4条 5条 2筒 3筒 7筒 7筒 9筒';
  eq(CN.decideReact(table({ me: near, wall: 60 }), 0, t, opts).type, 'peng', '谨慎一般：碰了就听牌，碰');
  eq(CE.decideReact(table({ me: near, wall: 60 }), 0, t, opts).type, 'peng', '谨慎高手：碰了就听牌，碰');
  eq(CN.decideReact(table({ me: near, opp: THREAT, wall: 60 }), 0, t, opts).type, 'pass', '谨慎一般：吓到了连听牌的碰也不碰');
}

// ===== 内置程序：多变 · 一般 / 高手 =====
const VN = MJ.brain('varied', 'normal'), VE = MJ.brain('varied', 'expert');
{
  const deal = (me, d) => { const g = table({ me: me + ' ' + d }); g.players[0].drawn = parseTile(d); return g; };
  const BAD = ['1万 4万 7万 2条 5条 8条 3筒 6筒 9筒 东 南 西 北', '中'], GOOD = ['2万 3万 4万 6万 7万 3条 4条 5筒 5筒 7筒 9筒 东 东', '5条'];
  const bad = deal(...BAD), a = VE.decideTurn(bad, 0, CTX);
  eq(MJ.currentStyle(bad, 0), 'cautious', '多变高手：起手很烂，这局用谨慎');
  ok(/谨慎防守/.test(a.why), '这局第一手在复盘里说用什么打法：' + a.why);
  eq(VE.decideTurn(bad, 0, CTX).why || '', '', '只在第一手说一次');
  eq(MJ.currentStyle(bad, 0), 'cautious', '一局之内不换');
  const good = deal(...GOOD); VE.decideTurn(good, 0, CTX);
  eq(MJ.currentStyle(good, 0), 'steady', '多变高手：起手好，这局用稳健');
  const seen = new Set(), random = rng(42);   // 固定种子，避免偶尔漏抽某个性格导致误报
  for (let i = 0; i < 60; i++) { const g = deal(...GOOD); g.h.random = random; VN.decideTurn(g, 0, CTX); seen.add(MJ.currentStyle(g, 0)); }
  eq(seen.size, Object.keys(MJ.STYLES).length - 1, '多变一般：随手抽，别的性格都会抽到（好牌也可能抽到谨慎）');
  eq(MJ.currentStyle(table({ me: GOOD[0] }), 0), '', '还没出手时没选');
}

// ===== 内置程序：激进爱碰 · 一般 / 高手 =====
const AN = MJ.brain('aggressive', 'normal'), AE = MJ.brain('aggressive', 'expert');
{
  const opts = { hu: false, peng: true, gang: false };
  // 碰了反而慢一步：稳健不碰，激进一般照碰（还写理由），激进高手也碰（只跳过慢两步以上的）
  const slow = table({ me: '3万 3万 8万 8万 2条 8条 9条 9条 2筒 东 西 发 白', wall: 60 });
  eq(NORMAL.decideReact(slow, 0, parseTile('3万'), opts).type, 'pass', '稳健：碰了变慢不碰');
  const an = AN.decideReact(slow, 0, parseTile('3万'), opts);
  ok(an.type === 'peng' && /能碰就碰/.test(an.why), '激进一般：能碰就碰 ' + an.why);
  eq(AE.decideReact(slow, 0, parseTile('3万'), opts).type, 'peng', '激进高手：慢一步也碰（抢节奏）');
  // 碰了不快不慢：稳健不碰，激进高手碰
  const same = table({ me: '2万 5万 9万 9万 2条 5条 9条 2筒 4筒 7筒 南 北 北', wall: 60 });
  eq(EXPERT.decideReact(same, 0, parseTile('9万'), opts).type, 'pass', '稳健高手：碰了不变快不碰');
  eq(AE.decideReact(same, 0, parseTile('9万'), opts).type, 'peng', '激进高手：碰了不亏就碰');
  // 已经听牌（单吊 1条）：碰 6筒 会拆掉听牌——激进一般照碰，激进高手不碰
  const ready = table({ me: '2万 3万 4万 7万 8万 9万 1条 4筒 5筒 6筒 6筒 7筒 8筒', wall: 40 });
  eq(AN.decideReact(ready, 0, parseTile('6筒'), opts).type, 'peng', '激进一般：听牌了也碰，把听牌拆了');
  eq(AE.decideReact(ready, 0, parseTile('6筒'), opts).type, 'pass', '激进高手：碰了会拆听牌就不碰');
  // 明杠：激进两档都杠
  const gk = table({ me: '5万 5万 5万 1条 2条 3条 7筒 8筒 9筒 东 南 西 北', wall: 40 });
  eq(AN.decideReact(gk, 0, parseTile('5万'), { hu: false, peng: true, gang: true }).type, 'gang', '激进一般：能杠就杠');
  // 对家碰了两组：稳健高手手牌远会防守，激进高手照样进攻（对面碰得多，两组不代表快听牌）；有人亮三组才躲
  const far = '1万 2万 5万 7万 9万 3条 6条 8条 2筒 4筒 7筒 2条 5条 9筒';
  const t2 = table({ me: far, opp: THREAT, wall: 45 });
  { const rows = MJ.discardTable(t2.players[0].hand, 0, t2.visible()), row = x => rows.find(r => r.tile === x);
    const e = row(AE.decideTurn(t2, 0, CTX).tile), n = row(AN.decideTurn(t2, 0, CTX).tile);
    ok(e.s === n.s && e.uke >= n.uke, `激进高手：两组还不躲（不牺牲进张）${tName(e.tile)} vs ${tName(n.tile)}`); }
  const t3 = table({ me: far, opp: { 2: { melds: '中 9条 东', river: THREAT[2].river } }, wall: 45 });
  ok(riskOf(t3, AE.decideTurn(t3, 0, CTX).tile) < riskOf(t3, AN.decideTurn(t3, 0, CTX).tile) * 0.5, '激进高手：有人亮三组、自己还远，躲一下');
  // 碰过牌以后，碰碰胡不比平胡慢：高手往碰碰胡做
  const tt = table({ me: '8万 8万 5条 8条 1筒 4筒 9筒 西 北 中 发', wall: 50 });
  tt.players[0].melds = [{ type: 'peng', tile: parseTile('3万') }];
  const d = AE.decideTurn(tt, 0, CTX);
  ok(d.tile !== AN.decideTurn(tt, 0, CTX).tile && /碰碰胡/.test(d.why), '激进高手：往碰碰胡做 ' + d.why);
}

// ===== 内置程序：算牌 · 一般 / 高手 =====
const KN = MJ.brain('counter', 'normal'), KE = MJ.brain('counter', 'expert');
{
  // 听坎张 3条，桌上已经出了两张 3条（只剩 2 张）：算牌一般嫌少拆掉，算牌高手照样听牌
  const thin = table({ me: '1万 2万 3万 4万 5万 6万 7万 8万 9万 2条 4条 东 东 西', opp: { 1: { river: '3条 3条' } }, wall: 50 });
  const n = KN.decideTurn(thin, 0, CTX), e = KE.decideTurn(thin, 0, CTX);
  ok(after(thin, n.tile) === 1 && /太少/.test(n.why), '算牌一般：听的牌太少就拆 ' + n.why);
  eq(after(thin, e.tile), 0, '算牌高手：有张就不拆听牌');
  // 碰了不快不慢：算牌一般不碰，算牌高手碰（抢一轮摸牌）
  const same = table({ me: '2万 5万 9万 9万 2条 5条 9条 2筒 4筒 7筒 南 北 北', wall: 60 }), opts = { hu: false, peng: true, gang: false };
  eq(KN.decideReact(same, 0, parseTile('9万'), opts).type, 'pass', '算牌一般：碰了不变快不碰');
  eq(KE.decideReact(same, 0, parseTile('9万'), opts).type, 'peng', '算牌高手：碰了不亏就碰');
  // 听牌了：碰 6筒 会拆听牌，高手不碰
  eq(KE.decideReact(table({ me: '2万 3万 4万 7万 8万 9万 1条 4筒 5筒 6筒 6筒 7筒 8筒', wall: 40 }), 0, parseTile('6筒'), opts).type, 'pass', '算牌高手：不拆听牌');
  // 万子 10 张：高手往清一色做（打掉别的门），一般只看快不快
  const fl = table({ me: '1万 2万 3万 5万 5万 8万 8万 8万 9万 9万 6条 8条 5筒 7筒', wall: 60 });
  const fn = KN.decideTurn(fl, 0, CTX), fe = KE.decideTurn(fl, 0, CTX);
  ok(fe.tile >= 9 && fn.tile !== fe.tile && /清一色/.test(fe.why), `算牌高手：往清一色做 ${tName(fe.tile)}（一般打 ${tName(fn.tile)}）`);
  // 不防守：对家碰了两组，算牌一般照样按牌效打
  const far = table({ me: '1万 2万 5万 7万 9万 3条 6条 8条 2筒 4筒 7筒 2条 5条 9筒', opp: THREAT, wall: 45 });
  eq(KN.decideTurn(far, 0, CTX).tile, NORMAL.decideTurn(far, 0, CTX).tile, '算牌一般：不防守');
}

// ===== 内置程序：清一色 · 一般 / 高手 =====
const FN = MJ.brain('flush', 'normal'), FE = MJ.brain('flush', 'expert');
{
  // 万子 8 张、平胡差一步：两档都做万子清一色，拆掉东的对子；算牌高手照平胡打
  const ME = '1万 3万 4万 5万 6万 7万 8万 9万 4条 5条 5筒 6筒 东 东';
  const n = FN.decideTurn(table({ me: ME, wall: 60 }), 0, CTX), e = FE.decideTurn(table({ me: ME, wall: 60 }), 0, CTX), k = KE.decideTurn(table({ me: ME, wall: 60 }), 0, CTX);
  ok(n.tile >= 9 && /万子清一色/.test(n.why), '清一色一般：凑到 8 张就做 ' + n.why);
  ok(e.tile >= 9 && /万子清一色/.test(e.why) && k.tile !== e.tile, `清一色高手：慢 2 步以内就做 ${e.why}（算牌高手打 ${tName(k.tile)}）`);
  // 只有 7 张：一般照稳健一般打
  const seven = '1万 3万 4万 5万 6万 7万 8万 4条 5条 5筒 6筒 东 东 西', n7 = FN.decideTurn(table({ me: seven }), 0, CTX);
  ok(n7.tile === NORMAL.decideTurn(table({ me: seven }), 0, CTX).tile && !n7.why, '清一色一般：不到 8 张不做');
  // 平胡已经听牌：一般照样拆了做清一色，高手不拆
  const READY = '1万 2万 3万 5万 5万 7万 8万 9万 2条 3条 4条 6筒 7筒 东';
  const rg = table({ me: READY, wall: 60 }), rn = FN.decideTurn(rg, 0, CTX), re = FE.decideTurn(table({ me: READY, wall: 60 }), 0, CTX);
  ok(after(rg, rn.tile) === 1 && /清一色/.test(rn.why), '清一色一般：听牌也拆 ' + rn.why);
  eq(after(rg, re.tile), 0, '清一色高手：平胡听牌就不拆');
  // 做清一色以后：别的门的牌不碰，这一门的碰（算牌高手两张都碰）
  const PG = '1万 3万 4万 5万 6万 7万 9万 9万 4条 5条 5筒 5筒 东 南', opts = { hu: false, peng: true, gang: false };
  for (const B of [FN, FE]) {
    const g = table({ me: PG, wall: 60 }), d = B.decideTurn(g, 0, CTX), h = g.players[0].hand; h.splice(h.indexOf(d.tile), 1);
    eq(B.decideReact(g, 0, parseTile('5筒'), opts).type, 'pass', B.label + '：别的门不碰');
    eq(B.decideReact(g, 0, parseTile('9万'), opts).type, 'peng', B.label + '：这一门的碰');
  }
  const kg = table({ me: PG, wall: 60 }), kd = KE.decideTurn(kg, 0, CTX), kh = kg.players[0].hand; kh.splice(kh.indexOf(kd.tile), 1);
  eq(KE.decideReact(kg, 0, parseTile('5筒'), opts).type, 'peng', '对照：算牌高手 5筒 也碰');
}

// ===== 内置程序：碰碰胡 · 一般 / 高手 =====
const PN = MJ.brain('pungs', 'normal'), PE = MJ.brain('pungs', 'expert');
{
  // 对子、刻子 4 个、碰碰胡只比平胡慢 2 步：两档都开始做，理由里写出来
  const A = '1万 1万 4万 4万 7万 8万 9万 3条 3条 5条 6条 2筒 2筒 东';
  ok(/碰碰胡/.test(PN.decideTurn(table({ me: A, wall: 60 }), 0, CTX).why), '碰碰胡一般：4 个对子就做');
  ok(/慢 2 步/.test(PE.decideTurn(table({ me: A, wall: 60 }), 0, CTX).why), '碰碰胡高手：慢 2 步以内就做');
  // 只有 3 个对子：一般照稳健一般打
  const three = '1万 1万 4万 5万 6万 3条 3条 5条 6条 2筒 3筒 4筒 东 南', n3 = PN.decideTurn(table({ me: three }), 0, CTX);
  ok(n3.tile === NORMAL.decideTurn(table({ me: three }), 0, CTX).tile && !n3.why, '碰碰胡一般：不到 4 个不做');
  // 碰碰胡比平胡慢太多：一般照样拆了顺子做，高手不做
  const far = '1万 1万 4万 4万 2条 3条 4条 6条 6条 7筒 8筒 9筒 东 东';
  const fn = PN.decideTurn(table({ me: far, wall: 60 }), 0, CTX), fe = PE.decideTurn(table({ me: far, wall: 60 }), 0, CTX);
  ok(/碰碰胡/.test(fn.why) && !fe.why && fe.tile !== fn.tile, `碰碰胡：太慢时一般照做（打 ${tName(fn.tile)}），高手不做（打 ${tName(fe.tile)}）`);
  // 平胡已经听牌（双碰）：一般拆了做碰碰胡，高手不拆
  const READY = '1万 1万 1万 5万 5万 5万 2条 3条 4条 7筒 7筒 9条 9条 东';
  const rg = table({ me: READY, wall: 60 }), rn = PN.decideTurn(rg, 0, CTX), re = PE.decideTurn(table({ me: READY, wall: 60 }), 0, CTX);
  ok(after(rg, rn.tile) === 1 && /碰碰胡/.test(rn.why), '碰碰胡一般：听牌也拆 ' + rn.why);
  eq(after(rg, re.tile), 0, '碰碰胡高手：平胡听牌就不拆');
  // 做碰碰胡以后：碰了平胡不变快的对子也碰（稳健一般不碰）
  const PG = '1万 1万 3万 3万 4万 5万 7条 7条 2筒 2筒 6筒 7筒 8筒 9条', opts = { hu: false, peng: true, gang: false };
  for (const B of [PN, PE, NORMAL]) {
    const g = table({ me: PG, wall: 60 }), d = B.decideTurn(g, 0, CTX), h = g.players[0].hand; h.splice(h.indexOf(d.tile), 1);
    eq(B.decideReact(g, 0, parseTile('3万'), opts).type, B === NORMAL ? 'pass' : 'peng', B.label + (B === NORMAL ? '：碰 3万 平胡不变快，不碰（对照）' : '：碰 3万（碰碰胡更近）'));
  }
}

// ===== 内置程序：七对 · 一般 / 高手 =====
const QN = MJ.brain('pairs', 'normal'), QE = MJ.brain('pairs', 'expert');
{
  // 4 对、七对比平胡还快：两档都做
  const A = '1万 1万 4万 4万 7万 9万 3条 3条 6条 2筒 2筒 8筒 东 西';
  ok(/往七对做/.test(QN.decideTurn(table({ me: A, wall: 60 }), 0, CTX).why), '七对一般：4 对就做');
  ok(/比平胡还快/.test(QE.decideTurn(table({ me: A, wall: 60 }), 0, CTX).why), '七对高手：七对不慢就做');
  // 只有 2 对：一般照稳健一般打
  const two = '1万 1万 4万 5万 6万 3条 3条 5条 6条 2筒 3筒 4筒 东 南', n2 = QN.decideTurn(table({ me: two }), 0, CTX);
  ok(n2.tile === NORMAL.decideTurn(table({ me: two }), 0, CTX).tile && !n2.why, '七对一般：不到 4 对不做');
  // 七对比平胡慢：一般照样拆顺子做，高手不做
  const far = '1万 1万 4万 4万 2条 3条 4条 6条 6条 7筒 8筒 9筒 东 东';
  const fn = QN.decideTurn(table({ me: far, wall: 60 }), 0, CTX), fe = QE.decideTurn(table({ me: far, wall: 60 }), 0, CTX);
  ok(/七对/.test(fn.why) && !fe.why && fe.tile !== fn.tile, `七对：比平胡慢时一般照做（打 ${tName(fn.tile)}），高手不做（打 ${tName(fe.tile)}）`);
  // 平胡已经听牌（双碰）：一般拆了做七对，高手不拆
  const READY = '1万 1万 1万 5万 5万 5万 2条 3条 4条 7筒 7筒 9条 9条 东';
  const rg = table({ me: READY, wall: 60 }), rn = QN.decideTurn(rg, 0, CTX), re = QE.decideTurn(table({ me: READY, wall: 60 }), 0, CTX);
  ok(after(rg, rn.tile) === 1 && /七对/.test(rn.why), '七对一般：听牌也拆 ' + rn.why);
  eq(after(rg, re.tile), 0, '七对高手：平胡听牌就不拆');
  // 做七对以后不碰
  const opts = { hu: false, peng: true, gang: false }, react = (B, me, t) => { const g = table({ me, wall: 60 }), d = B.decideTurn(g, 0, CTX), h = g.players[0].hand; h.splice(h.indexOf(d.tile), 1); return B.decideReact(g, 0, parseTile(t), opts).type; };
  eq(react(QN, A, '1万'), 'pass', '七对一般：做七对不碰'); eq(react(QE, A, '1万'), 'pass', '七对高手：做七对不碰');
  // 七对比平胡慢的手：一般照做、不碰 7条；高手不做七对，照算牌高手碰；稳健一般也碰
  const PG = '1万 1万 3万 3万 4万 5万 7条 7条 2筒 2筒 6筒 7筒 8筒 9条';
  eq(react(QN, PG, '7条'), 'pass', '七对一般：认准七对，该碰的也不碰');
  eq(react(QE, PG, '7条'), 'peng', '七对高手：七对太慢就不做，照样碰'); eq(react(NORMAL, PG, '7条'), 'peng', '对照：稳健一般碰');
  // 对家亮了两组：高手在一样快的单张里挑安全的（对家打过的 3筒），一般只看剩几张（打 5条）
  const opp = { 1: { river: '5条 5条 西' }, 2: { melds: '中 9条', river: '北 西 1万 5万 2条 南 7条 3筒 6筒 东 8万' } };
  const SAFE = '1万 1万 4万 4万 6万 9万 3条 3条 5条 2筒 2筒 3筒 东 东';
  eq(tName(QN.decideTurn(table({ me: SAFE, opp, wall: 30 }), 0, CTX).tile), '5条', '七对一般：只看单张剩几张');
  const sg = table({ me: SAFE, opp, wall: 30 }); QE.decideTurn(sg, 0, CTX); const se = QE.decideTurn(sg, 0, CTX);
  ok(tName(se.tile) === '3筒' && /安全/.test(se.why), '七对高手：挑安全的单张 ' + se.why);
}

// ===== 内置程序：佛系 · 一般 / 高手 =====
const BN = MJ.brain('buddha', 'normal'), BE = MJ.brain('buddha', 'expert');
{
  // 随机发 300 手牌（固定种子）：佛系「随缘」的那几手只在一样快的牌里换，一般 / 高手都不会因此变慢；同一局面问两次答案一样
  const r = rng(777), all = []; for (let t = 0; t < 34; t++) for (let k = 0; k < 4; k++) all.push(t);
  let nDiff = 0, eDiff = 0, nSlow = 0, eSlow = 0, again = 0, eWhy = '';
  for (let i = 0; i < 300; i++) {
    const a = all.slice(); for (let j = a.length - 1; j > 0; j--) { const k = Math.floor(r() * (j + 1)); [a[j], a[k]] = [a[k], a[j]]; }
    const me = a.slice(0, 14).map(tName).join(' '), wall = 20 + Math.floor(r() * 60), g = () => table({ me, wall });
    const gn = g(), n = BN.decideTurn(gn, 0, CTX), n0 = NORMAL.decideTurn(g(), 0, CTX);
    const ge = g(), e = BE.decideTurn(ge, 0, CTX), e0 = EXPERT.decideTurn(g(), 0, CTX);
    if (n.tile !== n0.tile) nDiff++; if (e.tile !== e0.tile) { eDiff++; if (e.why && !eWhy) eWhy = e.why; }
    if (after(gn, n.tile) > after(gn, n0.tile)) nSlow++; if (after(ge, e.tile) > after(ge, e0.tile)) eSlow++;
    if (BN.decideTurn(gn, 0, CTX).tile !== n.tile || BE.decideTurn(ge, 0, CTX).tile !== e.tile) again++;
  }
  ok(nDiff >= 30 && nDiff <= 90, `佛系一般：大约五手里有一手随缘（300 手里 ${nDiff} 手和稳健一般不一样）`);
  ok(eDiff >= 15 && eDiff <= 90 && /随缘/.test(eWhy), `佛系高手：也会随缘（300 手里 ${eDiff} 手和稳健高手不一样）${eWhy}`);
  eq(nSlow + eSlow, 0, '佛系：随缘也不会打得更慢');
  eq(again, 0, '佛系：同一局面问两次，答案一样（公平检查要这样）');
  // 听牌了：佛系高手只会换成另一种听牌，不会拆
  const READY = '1万 2万 3万 5万 5万 7万 8万 9万 2条 3条 4条 6筒 7筒 东';
  for (let w = 20; w < 80; w += 7) { const rg = table({ me: READY, wall: w }); eq(after(rg, BE.decideTurn(rg, 0, CTX).tile), 0, '佛系高手：听牌不拆（牌墙 ' + w + '）'); }
}

// ===== 对打：一般 vs 高手，检查牌数 / 分数守恒；高手每一步都做「公平检查」=====
// 公平检查：把别人的手牌和牌墙整个洗乱再问一次，决定必须一模一样（说明电脑没偷看）
function hideShuffle(g, seat, r) {
  const others = [0, 1, 2, 3].filter(s => s !== seat);
  const saved = { wall: g.wall, hands: others.map(s => g.players[s].hand) };
  const pool = g.wall.concat(...saved.hands);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  let k = 0; g.wall = pool.slice(k, k += g.wall.length);
  others.forEach((s, i) => { g.players[s].hand = pool.slice(k, k += saved.hands[i].length); });
  return () => { g.wall = saved.wall; others.forEach((s, i) => { g.players[s].hand = saved.hands[i]; }); };
}
const same = (a, b) => a.type === b.type && a.tile === b.tile;
let unfair = 0;
function audited(brain, r) {
  return {
    decideTurn(g, s, ctx) { const a = brain.decideTurn(g, s, ctx), undo = hideShuffle(g, s, r), b = brain.decideTurn(g, s, ctx); undo(); if (!same(a, b)) unfair++; return a; },
    decideReact(g, s, t, o) { const a = brain.decideReact(g, s, t, o), undo = hideShuffle(g, s, r), b = brain.decideReact(g, s, t, o); undo(); if (!same(a, b)) unfair++; return a; },
  };
}
// 两个 A + 两个 B 对打（A 坐 0、2，B 坐 1、3），四家都做公平检查；返回双方的胡牌 / 放炮 / 得分
async function duel(A, B, rounds, seed) {
  const r = rng(seed), lab = [A.label, B.label, A.label, B.label];
  const stat = { [A.label]: { 胡: 0, 自摸: 0, 放炮: 0, 分: 0 }, [B.label]: { 胡: 0, 自摸: 0, 放炮: 0, 分: 0 } };
  let liuju = 0, maxTime = 0;
  const g = new MJ.Game([audited(A, r), audited(B, r), audited(A, r), audited(B, r)], {
    random: r,
    onEvent(ev, g) {
      let n = g.wall.length;
      for (const p of g.players) {
        n += p.hand.length + p.river.filter(x => !x.taken).length;
        for (const m of p.melds) n += m.type === 'gang' ? 4 : 3;
      }
      if (n !== 136) { fail++; console.log('tile count', n, ev.type); }
      if (ev.type === 'end') {
        const res = ev.result;
        if (res.type === 'hu') { stat[lab[res.winner]].胡++; if (res.from == null) stat[lab[res.winner]].自摸++; else stat[lab[res.from]].放炮++; } else liuju++;
        const s = g.scores.reduce((a, b) => a + b, 0); if (s !== 0) { fail++; console.log('score sum', s); }
      }
    }
  });
  const t0 = Date.now();
  for (let i = 0; i < rounds; i++) { const a = Date.now(); await g.playRound(); maxTime = Math.max(maxTime, Date.now() - a); }
  g.scores.forEach((x, i) => { stat[lab[i]].分 += x; });
  console.log(`对打 ${rounds} 局（两个${A.label} vs 两个${B.label}），流局 ${liuju}，用时 ${Date.now() - t0}ms，最慢一局 ${maxTime}ms`);
  for (const k in stat) console.log(`  ${k}（两人合计）`, stat[k]);
  return stat;
}
(async () => {
  { // 重开不是断线：等出牌、等碰杠胡时都不能由电脑擅自代打。
    const cancel = async () => { throw new MJ.RoundAborted(); };
    const failed = async () => { throw new Error('请求超时'); };
    const invalid = [];
    const g = new MJ.Game([{ decideTurn: cancel, decideReact: cancel }], {
      onInvalid: (s, a, fb) => invalid.push([s, a.type, fb.type]),
    });
    const turn = () => g.askTurn(0, { ...CTX, canHu: true });
    const react = () => g.askReact(0, parseTile('东'), { hu: true, peng: false, gang: false }, 3);
    await assert.rejects(turn, MJ.RoundAborted);
    await assert.rejects(react, MJ.RoundAborted);
    g.agents[0] = { decideTurn: failed, decideReact: failed };
    eq((await turn()).type, 'hu', '出牌超时仍由电脑代打');
    eq((await react()).type, 'hu', '回应超时仍由电脑代打');
    g.agents[0].decideReact = () => ({ type: 'gang' });
    eq((await react()).type, 'hu', '违规喊杠时电脑代打');
    assert.deepEqual(invalid, [[0, 'gang', 'hu']], '只对违规操作发出裁判提示');
  }
  await duel(NORMAL, EXPERT, 500, 20261205);
  const c = await duel(CN, CE, 500, 20261206);
  ok(c[CE.label].分 > c[CN.label].分, '谨慎防守：高手总分应该比一般高');
  await duel(AN, AE, 500, 20261208);   // 激进两档强度差不多（「能碰就碰」本身就很强），这里只查守恒和公平，不比输赢
  const k = await duel(KN, KE, 500, 20261209);
  ok(k[KE.label].分 > k[KN.label].分, '算牌：高手总分应该比一般高');
  await duel(FN, FE, 500, 20261210);   // 清一色两档差 +690 / 4000 局（16000 局测的），500 局里运气比这大，这里只查守恒和公平
  const pp = await duel(PN, PE, 500, 20261211);   // 16000 局测的是高手 +528 / 4000 局（运气误差约 ±80）
  ok(pp[PE.label].分 > pp[PN.label].分, '碰碰胡：高手总分应该比一般高');
  const qd = await duel(QN, QE, 500, 20261212);
  ok(qd[QE.label].分 > qd[QN.label].分, '七对：高手总分应该比一般高');
  const bd = await duel(BN, BE, 500, 20261213);
  ok(bd[BE.label].分 > bd[BN.label].分, '佛系：高手总分应该比一般高');
  const v = await duel(VN, VE, 500, 20261207);
  ok(v[VE.label].分 > v[VN.label].分, '多变：高手总分应该比一般高');
  if (unfair) { fail += unfair; console.log('FAIL 公平检查：换掉别人的手牌 / 牌墙后决定变了', unfair, '次'); }
  console.log(fail ? `有 ${fail} 处不对` : '全部通过');
  process.exitCode = fail ? 1 : 0;
})();
