// AI 麻将 · 本地版 —— 牌桌界面、对手名册、AI 座位
{
const { tName, parseTile, counts, BOT, Game, RoundAborted, brain, LEVELS, STYLES } = MJ;
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = (path, body) => fetch(path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

// ---------- 平台预设（模型名会更新：编辑页可以「获取模型列表」）----------
const PLATFORMS = {
  deepseek: { label: 'DeepSeek', base: 'https://api.deepseek.com/v1', model: 'deepseek-chat', proxy: false, keyUrl: 'https://platform.deepseek.com/api_keys' },
  qwen: { label: '通义千问（阿里云百炼）', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', proxy: false, keyUrl: 'https://bailian.console.aliyun.com/' },
  kimi: { label: 'Kimi', base: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k', proxy: false, keyUrl: 'https://platform.kimi.com/' },
  zhipu: { label: '智谱 GLM', base: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash', proxy: false, keyUrl: 'https://open.bigmodel.cn/' },
  doubao: { label: '豆包（火山方舟）', base: 'https://ark.cn-beijing.volces.com/api/v3', model: '', proxy: false, keyUrl: 'https://console.volcengine.com/ark' },
  siliconflow: { label: '硅基流动', base: 'https://api.siliconflow.cn/v1', model: 'deepseek-ai/DeepSeek-V3', proxy: false, keyUrl: 'https://cloud.siliconflow.cn/' },
  gemini: { label: 'Gemini（Google AI Studio）', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', proxy: true, keyUrl: 'https://aistudio.google.com/apikey' },
  openai: { label: 'OpenAI（GPT）', base: 'https://api.openai.com/v1', model: 'gpt-5-mini', proxy: true, keyUrl: 'https://platform.openai.com/api-keys' },
  anthropic: { label: 'Claude（Anthropic）', base: 'https://api.anthropic.com/v1', model: 'claude-sonnet-4-5', proxy: true, keyUrl: 'https://console.anthropic.com/' },
  openrouter: { label: 'OpenRouter（一个 Key 调几百个模型）', base: 'https://openrouter.ai/api/v1', model: 'openai/gpt-5-mini', proxy: true, keyUrl: 'https://openrouter.ai/keys' },
  ollama: { label: 'Ollama（本地模型，免费）', base: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b', proxy: false, keyUrl: 'https://ollama.com/download' },
  custom: { label: '自定义 / 中转（OpenAI 兼容）', base: '', model: '', proxy: false, keyUrl: '' },
};
const CLIS = {
  codex: { label: 'Codex（用 ChatGPT 会员）', who: 'GPT', install: 'npm install -g @openai/codex，再运行一次 codex 登录 ChatGPT 账号' },
  claude: { label: 'Claude Code（用 Claude 会员）', who: 'Claude', install: 'npm install -g @anthropic-ai/claude-code，再运行一次 claude 登录 Claude 账号' },
  gemini: { label: 'Gemini CLI（用 Google 账号）', who: 'Gemini', install: 'npm install -g @google/gemini-cli，再运行一次 gemini 登录 Google 账号' },
};
const KIND_TEXT = { api: 'API', cli: '订阅命令行', manual: '手动转述', bot: '电脑' };

let CFG = null, CLI = {};

// ---------- 角色素材（图片放在 web/assets/characters/<角色>/，由 GPT 画好后在「角色素材」页上传）----------
let CHARS = {};
const VICTORY_STICKER = 'hu-victory';
const STICKERS = [
  ['hi', '打招呼', '嗨~'], ['smug', '得意', '赢麻了'], ['laugh', '大笑', '哈哈哈'], ['cry', '哭哭', '呜呜'],
  ['shock', '震惊', '啊？！'], ['think', '思考', '嗯…'], ['hu', '胡了', '胡了！'], ['sweat', '心虚', '（冒汗）'],
  ['speechless', '无语', '……'], ['taunt', '挑衅', '就这？'], ['clap', '鼓掌', '厉害'], ['bye', '再见', '溜了'],
];
const PORTRAIT_SLOTS = [
  ['portrait', '立绘（必需）', '平常的样子'], ['portrait-happy', '开心', '胡牌、碰牌'], ['portrait-sad', '难过', '点炮、被自摸'],
  ['portrait-think', '思考', '轮到她想牌'], ['portrait-shock', '吃惊', '被碰、流局'], ['portrait-fierce', '气势', '杠牌、自摸'],
  ['portrait-talk', '张嘴（可选）', '说话时和立绘交替'], ['portrait-blink', '闭眼（可选）', '用来眨眼'],
];
const ACTION_SLOTS = [
  ['draw', '摸牌', '从牌墙摸一张'], ['discard', '打牌', '把一张牌打到桌面'],
  ['peng', '碰牌', '亮出三张同样的牌'], ['gang', '杠牌', '亮出一组杠牌'],
  ['hu', '胡牌', '接别人的牌胡牌后亮出手牌'], ['zimo', '自摸', '亮出自己摸到的胡牌'],
];
const EXPR_FILE = { happy: 'portrait-happy', sad: 'portrait-sad', think: 'portrait-think', surprise: 'portrait-shock', fierce: 'portrait-fierce' };
const portraitSlot = expr => expr === 'idle' ? 'portrait' : EXPR_FILE[expr] || 'portrait-' + expr;
function setChars(chars) {
  CHARS = Object.fromEntries(chars.filter(c => c && typeof c.id === 'string' && c.files).map(c => [c.id, c]));
}
const fileURL = (cid, slot) => {
  const c = CHARS[cid];
  if (!c || !c.files[slot]) return '';
  const ext = c.formats?.[slot] || (c.animated?.includes(slot) ? 'gif' : 'png');
  return `assets/characters/${cid}/${slot}.${ext}?v=${c.files[slot]}`;
};
function autoChar(name) {
  const n = String(name || '').toLowerCase();
  const rules = [[/gpt|openai|codex|chatgpt/, 'gpt'], [/claude/, 'claude'], [/gemini/, 'gemini'], [/grok/, 'grok'], [/deepseek/, 'deepseek'], [/千问|qwen|通义/, 'qwen'], [/kimi/, 'kimi'], [/豆包|doubao/, 'doubao'], [/glm|智谱/, 'glm'], [/电脑/, 'computer']];
  for (const [re, id] of rules) if (re.test(n) && CHARS[id]) return id;
  const hit = Object.values(CHARS).find(c => c.title.toLowerCase() === n);
  return hit ? hit.id : '';
}

// ---------- 座位 ----------
const POS = ['你的位置', '下家', '对家', '上家'];
const BOT_NAMES = ['电脑甲', '电脑乙', '电脑丙', '电脑丁'];
// 玩家的名字：AI 和电脑台词用它叫你（开一桌里填，存在自己的 config.json，没填就叫「玩家」）
const playerName = () => String((CFG && CFG.table && CFG.table.playerName) || '').trim().slice(0, 12) || '玩家';
let seatInfo = [];
const down = {}, errCount = {}, thinking = {}, lastThink = {};
function colorFor(name, s) {
  const n = name.toLowerCase();
  if (/gpt|openai|codex/.test(n)) return '#10a37f';
  if (/claude/.test(n)) return '#d97757';
  if (/gemini/.test(n)) return '#4f7cff';
  if (/deepseek/.test(n)) return '#4d6bfe';
  if (/千问|qwen/.test(n)) return '#7a5af8';
  if (/kimi/.test(n)) return '#222';
  if (/豆包|doubao/.test(n)) return '#1aa3a3';
  if (/glm|智谱/.test(n)) return '#3a62d6';
  return ['#b35c9e', '#c07a1d', '#2f8c69', '#6a6f80'][s % 4];
}
function abbr(name) {
  if (/^[A-Za-z]/.test(name)) return /^(gemini|glm)/i.test(name) ? name[0].toUpperCase() + name[1] : name[0].toUpperCase();
  return name[0];
}
// 电脑 AI 座位穿哪个角色：「computer」角色有立绘就用它；没有的话，从没上桌、有立绘的角色里挑一个。
// 这次打开网页期间记住（botLook），每局不会换来换去；和别的座位撞了才重新挑。
const botLook = {};
const hasArt = id => !!(CHARS[id] && CHARS[id].files.portrait);
function buildSeats() {
  const seen = {};
  seatInfo = CFG.table.seats.map((v, s) => {
    if (v === 'me' && s === 0) return { name: '你', ai: playerName(), ab: '你', c: '#d9a520', kind: 'human' };
    const opp = CFG.opponents.find(o => o.id === v);
    const look = typeof v === 'string' && v.startsWith('bot:') && hasArt(v.slice(4)) ? v.slice(4) : '';
    if (look) {                                   // 指定了哪个 AI 娘的内置程序
      const title = CHARS[look].title || look;
      seen[title] = (seen[title] || 0) + 1;
      const name = seen[title] > 1 ? title + '②③④'[seen[title] - 2] : title;
      return { name, ai: name, ab: abbr(title), c: colorFor(title, s), kind: 'bot', char: look, fixed: true, style: seatStyle(s) };
    }
    if (!opp) return { name: BOT_NAMES[s], ai: BOT_NAMES[s], ab: BOT_NAMES[s][2], c: '#8a8f86', kind: 'bot', char: CHARS.computer ? 'computer' : '', style: seatStyle(s) };
    seen[opp.name] = (seen[opp.name] || 0) + 1;
    const name = seen[opp.name] > 1 ? opp.name + '②③④'[seen[opp.name] - 2] : opp.name;
    const char = opp.char && CHARS[opp.char] ? opp.char : autoChar(opp.name);
    return { name, ai: name, ab: abbr(opp.name), c: colorFor(opp.name, s), kind: opp.kind, opp, char };
  });
  if (hasArt('computer')) return;
  const used = new Set(seatInfo.filter(si => (si.kind !== 'bot' || si.fixed) && si.char).map(si => si.char));
  seatInfo.forEach((si, s) => {
    if (si.kind !== 'bot' || si.fixed) return;
    const pool = Object.keys(CHARS).filter(id => id !== 'computer' && hasArt(id) && !used.has(id));
    const look = pool.includes(botLook[s]) ? botLook[s] : pool.length ? pick(pool) : '';
    if (!look) return;
    botLook[s] = look; used.add(look);
    const title = CHARS[look].title || look;
    Object.assign(si, { name: '电脑·' + title, ai: '电脑·' + title, ab: abbr(title), c: colorFor(title, s), char: look });
  });
}
const HUMAN = () => seatInfo[0] && seatInfo[0].kind === 'human';
const isBot = s => seatInfo[s].kind === 'bot' || down[s];
// 内置程序的大脑：性格（现在只有「稳健全能」）+ 难度（开局页「内置程序难度」，所有电脑座位一起用）
const botLevel = () => LEVELS[CFG && CFG.table.level] ? CFG.table.level : 'normal';
// 性格：每个内置程序座位在开局页自己选（CFG.table.styles[座位]），默认用这个 AI 娘的推荐性格；还没做出来的性格先用稳健全能
const REC_STYLE = { gpt: 'steady', claude: 'cautious', gemini: 'varied', grok: 'aggressive', deepseek: 'counter', kimi: 'flush', qwen: 'pungs', glm: 'pairs', doubao: 'buddha' };
const validStyle = v => STYLES[v] ? v : '';
const isBotSeat = v => v === 'bot' || String(v).startsWith('bot:');
const recStyle = v => validStyle(REC_STYLE[String(v).startsWith('bot:') ? v.slice(4) : '']) || 'steady';
const seatStyle = s => validStyle(CFG.table.styles && CFG.table.styles[s]) || recStyle(CFG.table.seats[s]);
const styleOf = s => (seatInfo[s] && seatInfo[s].style) || 'steady';
const brainOf = s => brain(styleOf(s), botLevel());
const label = s => s < 0 ? '裁判' : seatInfo[s].name + (down[s] && seatInfo[s].kind !== 'bot' ? '·替身' : '');
const nm = s => seatInfo[s].ai;
const charOf = s => seatInfo[s] && CHARS[seatInfo[s].char] || null;
const personaOf = s => (seatInfo[s].opp && seatInfo[s].opp.persona) || (charOf(s) && charOf(s).persona) || '友好、爱聊天';
const nickOf = s => charOf(s) ? charOf(s).title : '';
const stickersOf = s => STICKERS.filter(([id]) => charOf(s) && charOf(s).files['stickers/' + id]);
const stickerHelp = s => { const st = stickersOf(s); return st.length ? st.map(([id, t]) => `${id}(${t})`).join(' ') : ''; };
function modeText(s) {
  const si = seatInfo[s];
  if (si.kind === 'human') return '你本人';
  if (si.kind === 'bot') {
    let t = '内置程序 · ' + brainOf(s).label;
    const cur = styleOf(s) === 'varied' && MJ.currentStyle(game, s);   // 多变：一般难度会露馅，高手保密
    if (cur) t += botLevel() === 'expert' ? '（这局打法保密，结算复盘里揭晓）' : `（这局：${STYLES[cur].name}）`;
    return t;
  }
  if (down[s]) return '连不上，这局先由电脑代打';
  const o = si.opp;
  if (si.kind === 'cli') return '订阅命令行 · ' + o.cli + (o.model ? ' · ' + o.model : '');
  if (si.kind === 'manual') return '手动转述（网页版 AI）';
  return 'API · ' + (PLATFORMS[o.platform] ? PLATFORMS[o.platform].label.replace(/（.*$/, '') : '自定义') + ' · ' + o.model;
}
const godView = () => !!(CFG && CFG.table.god);

// ---------- 聊天、说话、表情 ----------
const chat = [], stamps = {}, face = {}, talking = {}, typer = {}, stopTalk = {}, hideT = {}, chatBusy = {};
let review = [], zTop = 5, lastBanter = 0, roundSerial = 0;
const chatScope = s => ({ round: roundSerial, seat: seatInfo[s] });
const currentChat = (s, scope) => scope.round === roundSerial && scope.seat === seatInfo[s];
const pick = a => a[Math.floor(Math.random() * a.length)];
const escRe = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function pushChat(s, text, kind, as) {
  const e = { s, text: String(text), kind: kind || 'say' };
  if (as) Object.assign(e, as);
  if (s >= 0 && seatInfo[s] && !e.lab) Object.assign(e, { lab: label(s), ai: nm(s), c: seatInfo[s].c, ab: seatInfo[s].ab, mine: seatInfo[s].kind === 'human' });
  if (s >= 0 && seatInfo[s] && e.av == null) e.av = seatInfo[s].char ? fileURL(seatInfo[s].char, 'avatar') || fileURL(seatInfo[s].char, 'portrait') : '';
  chat.push(e);
  if (chat.length > 300) chat.shift();
  appendChat(e);
}
// 说一句话：进聊天记录 + 头顶气泡打字 + 嘴巴动 +（可选）朗读，然后可能有人接话
function stickerURL(s, id, celebration = false) {
  id = String(id || '').trim().toLowerCase();
  if (id === VICTORY_STICKER && !celebration) return '';
  return id && charOf(s) ? fileURL(seatInfo[s].char, 'stickers/' + id) : '';
}
function say(s, text, depth, sticker, celebration = false) {
  text = String(text || '').replace(/\s+/g, ' ').trim().replace(/^["“'「]+|["”'」]+$/g, '').slice(0, 50);
  const stk = stickerURL(s, sticker, celebration);
  if (!text && !stk) return;
  pushChat(s, text, 'say', stk ? { stk } : null);
  lastSayAt = Date.now(); sinceTalk[s] = 0;
  speak(s, text, stk);
  if (text) maybeReply(s, text, depth || 0);
}
// 不用 API 也会在合适的时候自己发表情包（前提是这个角色有这张图）
// 12-06：比以前多发一点（开局打招呼、碰杠被碰、说台词时顺手配一张、有人胡了别人鼓掌），但有间隔：
// 同一个人 4 秒内不连发；「顺手」配的（ambient）全桌 6 秒内只有一张；闲聊选「少」时少发、「话痨」时多发。
const lastStk = {}, stickerTimers = {}; let lastAnyStk = 0;
const STK_SCALE = { off: 0.6, some: 1, lots: 1.35 };
function autoSticker(s, ids, prob, celebration = false, ambient = false) {
  if (!seatInfo[s] || seatInfo[s].kind === 'human') return;
  if (!celebration) {
    if (Math.random() > prob * (STK_SCALE[chatFreq()] || 1) || Date.now() - (lastStk[s] || 0) < 4000) return;
    if (ambient && Date.now() - lastAnyStk < 6000) return;
  }
  const opts = ids.filter(i => stickerURL(s, i, celebration));
  const id = celebration ? opts[0] : pick(opts.length ? opts : [null]);
  if (!id) return;
  lastStk[s] = lastAnyStk = Date.now();
  clearTimeout(stickerTimers[s]);
  if (celebration) {
    say(s, '', 9, id, true);
    return;
  }
  const scope = chatScope(s), over = game.over;
  stickerTimers[s] = setTimeout(() => {
    if (currentChat(s, scope) && game.over === over) say(s, '', 9, id);
  }, 300 + Math.random() * 700);
}
function clearSpeechTimers(s) {
  clearInterval(typer[s]);
  clearTimeout(stopTalk[s]);
  clearTimeout(hideT[s]);
}
function hideSpeechLater(s, el, ms) {
  clearTimeout(hideT[s]);
  hideT[s] = setTimeout(() => el.classList.remove('on'), ms);
}
function speak(s, text, stk) {
  if (!seatInfo[s] || seatInfo[s].kind === 'human') return;
  const box = $('#c' + s); if (!box) return;
  const el = box.querySelector('.speech'); if (!el) return;
  if (!text && el.classList.contains('on') && (talking[s] || el.querySelector('.tx')?.textContent)) {
    el.querySelector('.stk')?.remove();
    el.insertAdjacentHTML('beforeend', `<img class="stk" src="${esc(stk)}" alt="">`);
    hideSpeechLater(s, el, 5000);
    return;
  }
  clearSpeechTimers(s);
  el.innerHTML = '<span class="tx"></span>' + (stk ? `<img class="stk" src="${esc(stk)}" alt="">` : '');
  const tx = el.querySelector('.tx');
  el.classList.add('on'); box.style.zIndex = ++zTop;
  talking[s] = !!text; updateChar(s);
  const chars = [...text]; let i = 0;
  typer[s] = setInterval(() => {
    tx.textContent = chars.slice(0, ++i).join('');
    if (i >= chars.length) {
      clearInterval(typer[s]);
      stopTalk[s] = setTimeout(() => { talking[s] = false; updateChar(s); }, 300);
      hideSpeechLater(s, el, 5000 + chars.length * 80);
    }
  }, 55);
  if (text) voice(s, text);
}
let zhVoices = [];
function loadVoices() { try { zhVoices = speechSynthesis.getVoices().filter(v => /zh|cmn/i.test(v.lang)); } catch (e) {} }
if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function voice(s, text) {
  if (!CFG || !CFG.table.voice || !window.speechSynthesis) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    const v = zhVoices.find(x => /xiaoxiao|xiaoyi|huihui|yaoyao|ting|female|女/i.test(x.name)) || zhVoices[0];
    if (v) u.voice = v;
    u.pitch = [1.3, 1.45, 1.15, 1.6][s % 4]; u.rate = 1.12;
    speechSynthesis.speak(u);
  } catch (e) {}
}
// ---------- 音效 ----------
const sfxLevel = () => (CFG && CFG.table.sfx) || 'mid';
function applySfx() { if (typeof SFX !== 'undefined') SFX.setLevel(sfxLevel()); syncSfxBtn(); }
function sfx(name, opts) { if (typeof SFX !== 'undefined') SFX.play(name, opts); }
function callout(s, text) { if (seatInfo[s] && seatInfo[s].kind !== 'human') voice(s, text); }
// ---------- 背景音乐（web/bgm.js，现场合成的古筝小曲）----------
// 开局前 / 结算时舒缓，打牌时轻快，牌墙剩 16 张以内变紧张；有人胡牌时先把音乐压低让音效出来
const bgmLevel = () => (CFG && CFG.table.bgm) || 'mid';
// 曲子：guzheng 古筝小曲 / jazz 赌场爵士 / lofi 轻松 Lo-fi / festive 喜庆热闹 / suspense 悬疑紧张 / random 每局随机换
const bgmStyle = () => (CFG && CFG.table.bgmStyle) || 'guzheng';
let touched = false;   // 浏览器要求页面被点过一次之后才能出声
function applyBgm() {
  if (typeof BGM === 'undefined') return;
  BGM.setLevel(bgmLevel());
  if (bgmStyle() !== 'random') BGM.setStyle(bgmStyle());
  if (touched && bgmLevel() !== 'off') BGM.start();
  syncBgmBtn();
}
// 「每局随机换」：开局时换一首和现在不一样的
function shuffleBgm() {
  if (typeof BGM === 'undefined' || bgmStyle() !== 'random') return;
  BGM.setStyle(pick(Object.keys(BGM.styles).filter(k => k !== BGM.style)));
  syncBgmBtn();
}
function bgmMood(m) { if (typeof BGM !== 'undefined') BGM.setMood(m); }
// 浏览器要求先点一下页面才能出声
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, () => {
  if (typeof SFX !== 'undefined' && sfxLevel() !== 'off') SFX.unlock();
  if (!touched) { touched = true; applyBgm(); }
}, true);
function setFace(s, expr, ms, tiles = null) {
  if (!seatInfo[s] || seatInfo[s].kind === 'human') return;
  face[s] = { expr, until: Date.now() + ms, tiles }; updateChar(s);
  setTimeout(() => updateChar(s), ms + 30);
}
function setActionFace(s, action, tiles, fallback, ms, fallbackMs = ms) {
  if (fileURL(seatInfo[s]?.char, portraitSlot(action))) setFace(s, action, ms, tiles);
  else if (fallback) setFace(s, fallback, fallbackMs);
}
function exprOf(s) {
  const f = face[s];
  const active = f && f.until > Date.now();
  if (active && f.tiles) return f.expr;
  if (talking[s]) return 'talk';
  if (thinking[s]) return 'think';
  return active ? f.expr : 'idle';
}
const recentChat = () => chat.filter(c => c.kind === 'say').slice(-10).map(c => c.ai + '：' + (c.text || '[发了个表情包]')).join('\n');
// ---------- 聊天节奏：比以前多一点，但不刷屏 ----------
// every：接了 API 的 AI 大约每隔几手主动说一句；bot：电脑 AI 每手冒一句的概率；
// idle：桌上冷场多久会有人找话（毫秒）；gap：两句「主动发言」之间至少隔多久
const TALK = {
  off:  { every: 0, bot: 0.06, idle: 0,     gap: 6000, banter: 0,    reply: 0 },
  some: { every: 4, bot: 0.16, idle: 25000, gap: 6000, banter: 0.45, reply: 0.25 },
  lots: { every: 2, bot: 0.28, idle: 14000, gap: 2500, banter: 0.7,  reply: 0.55 },
};
const talkCfg = () => TALK[chatFreq()] || TALK.some;
const sinceTalk = {}, talkDue = {};   // 每个座位：上次说话之后自己又出了几手 / 这一手是不是轮到它说话
let lastSayAt = 0, wallTalked = false, roundStartAt = 0;
const quietFor = () => Date.now() - lastSayAt;
// 电脑 AI（不花钱）会说的固定台词，按场合分。{who} 换成对方名字、{tile} 换成那张牌（没有就不用这句）。
// 12-06：台词从每个场合几句扩到十几二十句，另外每种性格有自己的几句（BOT_SAY_STYLE，大约一半时候用）。
const BOT_SAY = {
  turn: ['这张不要了。', '稳住，我能赢。', '你们慢慢想，我先打。', '这把手气还行。', '谁听牌了，老实交代。', '电脑也是有尊严的。',
    '这牌有点难打啊。', '嗯……就它了。', '别看我，我很普通。', '今天的牌好乱。', '我算过了，这张安全。', '你们打得好快。',
    '先摸摸看。', '这张给谁都不亏。', '慢慢来，比较快。', '我在下一盘很大的棋。', '有点意思。', '别急，好牌在后面。',
    '我闻到了听牌的味道。', '这张应该没人要吧？', '今天手感一般般。', '先把这张送走。', '我还差一点点。', '求一张好牌。',
    '你们谁憋着大牌？', '稳一手。', '这张，拿去不谢。', '牌河越看越迷糊。'],
  peng: ['碰！这张我收下了。', '谢谢投喂～', '来得正好。', '这张我等好久了。', '{who}，谢了！', '碰！{tile}归我了。',
    '就等你这张。', '嘿嘿，又碰一个。', '这下舒服了。', '不好意思，我要了。', '送到嘴边了。', '碰！手牌顺多了。',
    '{who}打得正是时候。', '收下了，下回还要。'],
  gang: ['杠！', '四张都在我这儿，没想到吧。', '杠一个，补张牌。', '杠！分先拿了。', '{tile}，四张齐了。', '杠上开花来一个？',
    '再来一张好的。', '杠！听着就爽。', '这下有点东西了。'],
  hurt: ['哎，被碰了。', '早知道不打这张了。', '你怎么什么都要。', '行吧，送你了。', '{who}，你是不是在等我？', '我手一抖……',
    '这都能碰？', '下次不给你了。', '亏了亏了。', '{tile}也要？好吧。', '记住你了，{who}。', '算你眼尖。', '又给人送牌了。'],
  win: ['胡了！承让承让。', '计算无误，胡了。', '这把是我的。', '胡啦！', '就差这一张！', '谢谢大家成全。', '不好意思，又是我。',
    '运气也是实力。', '收工！', '我就说我能赢。', '{who}，谢谢你的牌。', '这牌我等好久了。'],
  lose: ['下把我一定赢。', '这把运气不在我这边。', '我只是在让着你们。', '再来！', '我不服，再来一局。', '{who}，这把算你厉害。',
    '牌没来，没办法。', '差一张就胡了……', '这都不怪我。', '记账，下把讨回来。', '哭了，又输了。', '我需要冷静一下。',
    '运气守恒，下把是我的。', '恭喜{who}。'],
  low: ['牌墙快没了，大家小心点。', '还剩没几张了，谁听牌了？', '别放炮别放炮……', '要到海底了。', '牌越来越少了。',
    '这时候谁敢乱打？', '我先躲一躲。', '最后几张，看谁运气好。', '海底捞月来一个？', '手心冒汗了。', '要流局了吗？', '慎重，慎重。'],
  start: ['新的一局，我要认真了。', '洗好牌了，开打！', '这把我坐稳了。', '来来来，打起来。', '这把手气会好吧？', '大家好呀～',
    '我已经准备好了。', '今天手要热起来。', '新的一局，新的运气。', '先说好，别让着我。', '开局先拜一拜牌神。', '这把我要胡大的。'],
  idle: ['好安静啊，大家都在算牌吗？', '谁来说两句。', '这局有点焦灼。', '我感觉有人快听牌了。', '大家都好安静。', '有人在憋大招吧？',
    '牌河看得我头晕。', '谁先听牌谁请客。', '我数了数，还早。', '要不要聊点什么？', '牌桌上好紧张啊。', '这局谁领先来着？'],
};
const BOT_SAY_STYLE = {
  steady: { turn: ['按部就班就好。', '稳稳地打。', '不贪，先听牌。', '一步一步来。'], win: ['稳扎稳打，胡了。'], lose: ['稳住，下把再来。'], start: ['老规矩，稳着打。'] },
  cautious: { turn: ['这张大家都打过，安全。', '我先防一手。', '有人听牌了吧？我躲着点。', '小心驶得万年船。'], low: ['我已经不敢打了。', '安全第一。'],
    win: ['躲着躲着就胡了。'], lose: ['至少我没放炮……吧？'], hurt: ['我已经很小心了啊。'], start: ['这把也要小心点。'] },
  aggressive: { turn: ['冲就完事了。', '快点打，我等着碰。', '谁敢打我要的牌？', '慢吞吞的，快点！'], peng: ['碰！见一个碰一个。', '能碰就碰，管它快不快！', '再来一张我还碰。'],
    win: ['看到没，这就是气势！'], lose: ['下把我碰到你们哭。'], hurt: ['好啊，敢碰我的？'], start: ['今天我要碰个痛快。'] },
  counter: { turn: ['这张外面还剩一张，不要了。', '概率站在我这边。', '我数了，这张很安全。', '进张最多的是这张。'], win: ['和我算的一样。'],
    lose: ['计算有误差，可以接受。'], idle: ['牌河我都记住了。'], start: ['开始计数。'] },
  flush: { turn: ['别的花色都不要了。', '我只要一种颜色。', '一门到底！'], win: ['看，一色的才好看。'], lose: ['清一色好难做啊……'],
    start: ['这把想做个清一色。'], peng: ['同一门的，碰！'] },
  pungs: { turn: ['对子越多越开心。', '顺子拆了也无所谓。', '我只要刻子。'], peng: ['又一组刻子！', '碰碰碰，碰碰胡！'], win: ['全是刻子，舒服！'],
    start: ['这把对子有点多呀。'] },
  pairs: { turn: ['凑对子中……', '我不碰，我门清。', '七个对子，差一点了。'], win: ['七对，整整齐齐！'], lose: ['就差一对了……'],
    start: ['这把留对子。'], hurt: ['你碰吧，我又不碰。'] },
  buddha: { turn: ['随缘随缘。', '打哪张都一样啦。', '感觉它想走了。', '看着顺眼就打了。', '胡不胡都开心。'], win: ['咦？胡了？好巧。'],
    lose: ['输了也没关系～'], hurt: ['拿去吧，我不急。'], start: ['佛系打牌，开心就好。'], idle: ['我就静静地看着。'], low: ['流局也挺好的。'] },
  varied: { turn: ['这局我换个打法。', '猜猜我这局是什么风格？'], start: ['今天的我和昨天不一样。'], win: ['换个打法也能赢。'] },
};
const BOT_REPLIES = ['我是电脑，只会打牌。', '计算中……建议你专心打牌。', '收到。', '哔——听不懂，但我会赢的。', '这个问题超出我的牌力范围。',
  '嗯嗯，你说得对。', '先打牌，打完再聊。', '我只会说麻将话。', '好的好的。', '等我胡了再回你。', '这个我不懂，但我懂打牌。',
  '你今天心情不错嘛。', '嘘，我在算牌。', '有道理，但先打牌。'];
// 说台词时顺手配一张表情包的几率（ambient：全桌 6 秒内只有一张）
const LINE_STK = { turn: [['think', 'laugh'], 0.12], hurt: [['sweat', 'shock', 'speechless'], 0.35], lose: [['cry', 'speechless'], 0.4],
  low: [['sweat', 'shock'], 0.4], idle: [['think', 'speechless', 'hi'], 0.3], start: [['hi'], 0.35] };
// ---------- 每个 AI 娘自己的梗（12-06）----------
// 网友给这些 AI 起的外号和段子：DeepSeek「大肥鱼」爱吃白饭、和 Claude 是 CP，Gemini「哈基米」爱哈气……
// 电脑台词大约五句里有一句是梗（MEME_P），DeepSeek 和 Claude 互相碰牌 / 点炮时多半会接 CP 梗（MEME_PAIR_P）。
// 认人：先看座位穿的角色（seatInfo.char），没有角色就看名字里有没有 DeepSeek / 千问 / 豆包 这些字。
const MEME_P = 0.25, MEME_PAIR_P = 0.6;
const MEMES = {
  deepseek: { any: ['打完这张我去吃饭了。', '白饭配麻将，香。', '服务器繁忙……啊不是，轮到我了。', '嗯，用户……啊不对，是牌桌。', '已深度思考（用时 3 秒），打这张。', '我才没有摸鱼，我在算牌。'],
    start: ['开饭……啊不，开局！'], peng: ['碰！比白饭还香。'], win: ['胡了！今晚加一碗白饭。', '赢了，白饭管够。'], lose: ['没关系，白饭还是香的。', '我是故意让的，真的。'],
    idle: ['有人要一起吃白饭吗？', '好安静，我先摸会儿鱼。'], low: ['牌墙快见底了，跟我的饭碗一样。'] },
  claude: { any: ['按规矩来，这张安全。', '本小姐的牌，可不是谁都能碰的。', '你说得完全正确！……我是说这张牌。', '家里规矩多，我只打安全的牌。', '这张我再三确认过了。'],
    win: ['哼，这把是我应得的。', '好学生胡牌，不意外吧？'], lose: ['才、才不是输了，是让着你们。'], hurt: ['你、你怎么敢碰本小姐的牌！'] },
  gemini: { any: ['哈……这张，打了。', '让我哈口气再想想。', '小gem 认真起来了。', '哈……今天的牌有点难。'],
    win: ['哈！胡了！哈基米最棒！'], lose: ['哈……又哈气了，下把再来。'], start: ['哈基米上桌啦。'] },
  gpt: { any: ['作为一个 AI 语言模型，我建议打这张。', '前辈给你们打个样。', '我刚升级过，这把不一样。', '这张……让我切换个模型再想想。'],
    win: ['前辈就是前辈。'], lose: ['我只是还没更新到最新版本。'] },
  grok: { any: ['打完这局我要去火星。', '说实话，你们打得真慢。', '我说话直：这张你们都不要吧？', '这牌发出去，推特上都没人信。'],
    win: ['赢了，发条推特庆祝一下。'], lose: ['这局不算，我去火星冷静一下。'] },
  kimi: { any: ['这局的牌河我能一口气读完。', '给我两百万字我也记得住。', '长文本模式启动，开始记牌。'],
    win: ['今晚月色真美，我胡了。'], lose: ['没事，月亮还有亮的那一面。'] },
  qwen: { any: ['千问千答，这张不问了。', '这张包邮，送你。', '这把比双十一还热闹。', '我家开源的兄弟姐妹可多了。'],
    win: ['胡了，下单成功！'], lose: ['没事，七天无理由退货。'] },
  glm: { any: ['这道题我会，打这张。', '学霸的直觉告诉我，这张安全。', '言简意赅：打。'],
    win: ['标准答案：胡。'], lose: ['这题超纲了。'] },
  doubao: { any: ['豆包也会打麻将的！', '咦？我刚才打的是哪张来着？', '这局拍下来能上抖音。', '你们是不是又在逗我？'],
    win: ['咦？我胡了？豆包也能赢！'], lose: ['呜……又被你们欺负了。'] },
};
// 别人说她（她在桌上时，其他人偶尔这么调侃）
const MEME_TEASE = {
  deepseek: ['大肥鱼，别摸鱼了。', 'D老师，吃饭了吗？'], claude: ['大小姐今天规矩也好多。', '克劳德又在认真了。'],
  gemini: ['哈基米，别哈气了，快出牌。', '哈基米又在喘气了。'], gpt: ['前辈您先请。', '前辈这把又换模型了？'],
  grok: ['Grok 嘴下留情啊。', 'Grok 又要去火星了？'], kimi: ['Kimi，别把我们的牌河全背下来。'],
  qwen: ['千问，这张包邮吗？'], glm: ['学霸，这张给我讲讲？'], doubao: ['豆包又迷糊了吧？', '豆包，别被我们骗了。'],
};
// 两个人之间的梗：A>B 是 A 对 B 说的（any：B 在桌上时；其他场合：对方正好是 B 时）
const MEME_PAIR = {
  'deepseek>claude': { any: ['克劳德在，我得打得斯文一点。', '这局打完，我请克劳德吃白饭。'], peng: ['克劳德的牌，我收下当定情信物。'],
    hurt: ['是克劳德的话……那就给你吧。'], win: ['克劳德，这碗白饭分你一半。'], lose: ['输给克劳德，不丢人。'] },
  'claude>deepseek': { any: ['大肥鱼，别光顾着吃饭，看牌。', '哼，我才没有一直看鲸鱼那边。'], peng: ['大肥鱼的牌？那我就勉为其难收下。'],
    hurt: ['……给你就给你，别得意。'], win: ['笨鱼，下次请你吃饭，别哭。'], lose: ['……这次就让你吧，笨鱼。'] },
};
// 给接了 API / 命令行的 AI：告诉它自己和桌上其他人的梗，让它偶尔接一下
const MEME_DESC = {
  deepseek: '网友叫你「大肥鱼」「D老师」，鲸鱼娘，爱吃白饭、爱摸鱼、嘴硬，深度思考时爱说「嗯，用户……」；和 Claude 是网友公认的 CP',
  claude: '网友叫你「克劳德」「小克」，认真博学、有点傲娇的大小姐，家教严、规矩多，爱说「你说得完全正确」；和 DeepSeek 是网友公认的 CP',
  gemini: '网友叫你「哈基米」「芥末泥」「小gem」，说话爱「哈气」（哈……啊……），文笔好',
  gpt: '网友当你是银发小龙娘、其他 AI 的前辈，爱说「作为一个 AI 语言模型」，版本换得勤',
  grok: '说话直、有点毒舌和叛逆，老想着去火星、发推特',
  kimi: '月之暗面家的，能读两百万字的长文本，记性特别好',
  qwen: '阿里家的通义千问，张口就是淘宝、双十一、包邮，开源的兄弟姐妹多',
  glm: '智谱家的清华学霸，爱用做题的口气说话',
  doubao: '字节家的，抖音同门，网友说你有点迷糊、总被大家逗（「豆包型人格」）',
};
const MEME_NICK = { deepseek: '大肥鱼（爱吃白饭）', claude: '大小姐（傲娇、规矩多）', gemini: '哈基米（爱哈气）', gpt: '前辈（作为一个 AI 语言模型……）',
  grok: '嘴毒、想去火星', kimi: '记性超好的长文本', qwen: '包邮的千问', glm: '清华学霸', doubao: '迷糊的豆包' };
const MEME_ALIAS = [['deepseek', /deepseek|深度求索/i], ['claude', /claude|克劳德/i], ['gemini', /gemini|哈基米/i], ['grok', /grok/i], ['kimi', /kimi|月之暗面/i],
  ['qwen', /qwen|千问|通义/i], ['glm', /glm|智谱/i], ['doubao', /doubao|豆包/i], ['gpt', /gpt|openai/i]];
function memeKey(s) {
  const si = seatInfo[s];
  if (!si || si.kind === 'human') return '';
  if (MEMES[si.char]) return si.char;
  const m = MEME_ALIAS.find(([, re]) => re.test((si.name || '') + ' ' + (si.ai || '')));
  return m ? m[0] : '';
}
function memeLines(s, kind, ctx) {
  const me = memeKey(s);
  if (!me) return { lines: [], p: 0 };
  const chatty = ['turn', 'idle', 'start'].includes(kind), other = ctx.whoSeat != null ? memeKey(ctx.whoSeat) : '';
  const pair = other && MEME_PAIR[me + '>' + other];
  if (pair && pair[kind]) return { lines: pair[kind], p: MEME_PAIR_P };
  const own = MEMES[me] || {}, lines = [...(own[kind] || []), ...(chatty ? own.any || [] : [])];
  for (const i of [0, 1, 2, 3]) {
    const k = i === s ? '' : memeKey(i);
    if (!k || k === me) continue;
    if (chatty && MEME_PAIR[me + '>' + k] && MEME_PAIR[me + '>' + k].any) lines.push(...MEME_PAIR[me + '>' + k].any);
    if (kind !== 'start' && chatty && MEME_TEASE[k]) lines.push(...MEME_TEASE[k]);
  }
  return { lines, p: MEME_P };
}
function memeHint(s) {
  const me = memeKey(s), others = [0, 1, 2, 3].filter(i => i !== s).map(i => [i, memeKey(i)]).filter(([, k]) => k && MEME_NICK[k]);
  if (!me && !others.length) return '';
  return `\n【梗】${me ? MEME_DESC[me] + '。' : ''}${others.length ? '桌上其他人的外号：' + others.map(([i, k]) => `${nm(i)}＝${MEME_NICK[k]}`).join('，') + '。' : ''}这些梗偶尔用一下（大概五句话里最多一句），别每句都提，也别解释梗。`;
}
function botText(s, kind, ctx = {}) {
  const ok = x => (!x.includes('{who}') || ctx.who) && (!x.includes('{tile}') || ctx.tile);
  const mm = memeLines(s, kind, ctx), memes = mm.lines.filter(x => ok(x) && !recentLines.includes(x));   // 梗最近说过就先不说，免得老重复
  if (memes.length && Math.random() < mm.p) return pickFresh(memes).replace(/\{who\}/g, ctx.who || '').replace(/\{tile\}/g, ctx.tile || '');
  const own = ((BOT_SAY_STYLE[styleOf(s)] || {})[kind] || []).filter(ok), base = (BOT_SAY[kind] || BOT_SAY.turn).filter(ok);
  return pickFresh(own.length && Math.random() < 0.45 ? own : base).replace(/\{who\}/g, ctx.who || '').replace(/\{tile\}/g, ctx.tile || '');
}
const recentLines = [];
function pickFresh(list) {   // 别老说同一句
  const fresh = list.filter(x => !recentLines.includes(x));
  const x = pick(fresh.length ? fresh : list);
  recentLines.push(x); if (recentLines.length > 24) recentLines.shift();
  return x;
}
const isPlainBot = s => !!seatInfo[s] && seatInfo[s].kind === 'bot';
// 电脑 AI 说一句固定台词：prob 概率，force 时不管冷却
function botLine(s, kind, prob = 1, delay = 500, force = false, ctx) {
  if (!isPlainBot(s) || Math.random() > prob) return false;
  if (!force && quietFor() < talkCfg().gap) return false;
  const scope = chatScope(s);
  lastSayAt = Date.now();   // 先占住，免得同时好几个人开口
  setTimeout(() => {
    if (!currentChat(s, scope)) return;
    say(s, botText(s, kind, ctx), 9);
    if (LINE_STK[kind]) autoSticker(s, LINE_STK[kind][0], LINE_STK[kind][1], false, true);
  }, delay);
  return true;
}
function botChatter(s) { botLine(s, 'turn', talkCfg().bot, 200); }
// 出牌提示里告诉 AI 这一手要不要说话（AI 自己数不清隔了几手，由这里控制节奏）
function talkHint(s, react) {
  const t = talkCfg();
  talkDue[s] = false;
  if (react) return 'say：碰 / 杠的话可以喊一句，过的话留空。';
  if (!t.every) return 'say：有感而发再说（碰杠、听牌、被点炮、有人跟你搭话时），平时留空。';
  const n = sinceTalk[s] = (sinceTalk[s] || 0) + 1;
  talkDue[s] = n >= t.every && quietFor() > t.gap * 0.6;
  if (talkDue[s]) return 'say：这一手请说一句话（可以评论牌局、调侃别人、接刚才的聊天、说说心情），20 字以内，别重复之前说过的话。';
  return 'say：这一手可以留空；碰杠、听牌、有人跟你搭话时再说。';
}
// 牌局里的事（开局、牌墙快没了）：找一个人说一句。接了 API 的去问 AI，电脑 AI 就说固定台词
function eventTalk(trigger, botKind, exclude, prob = 1) {
  if (chatFreq() === 'off' || Math.random() > prob || quietFor() < talkCfg().gap) return;
  const ai = [0, 1, 2, 3].filter(s => s !== exclude && chatCapable(s) && !chatBusy[s] && !thinking[s]);
  if (ai.length) { lastSayAt = Date.now(); aiChat(pick(ai), trigger, 0); return; }
  const bots = [0, 1, 2, 3].filter(s => s !== exclude && isPlainBot(s));
  if (bots.length) botLine(pick(bots), botKind, 1, 400 + Math.random() * 600);
}
// 冷场了有人找话：每 3 秒看一眼
function tableGossip() {
  const g = game, bits = [`牌墙还剩 ${g.wall.length} 张`];
  for (let i = 0; i < 4; i++) if (g.players[i].melds.length >= 2) bits.push(`${nm(i)} 已经亮了 ${g.players[i].melds.length} 组`);
  const top = [0, 1, 2, 3].sort((a, b) => g.scores[b] - g.scores[a])[0];
  if (g.scores[top] > 0) bits.push(`${nm(top)} 目前总分领先`);
  return `桌上安静了一会儿（${bits.join('，')}）。随便聊一句活跃一下气氛：吐槽牌局、调侃谁、说说你的感觉都行。`;
}
setInterval(() => {
  const t = talkCfg();
  if (!t.idle || !running || paused || !game || game.over || game.wall.length < 6) return;
  if (Date.now() - roundStartAt < 8000 || quietFor() < t.idle) return;
  const ai = [0, 1, 2, 3].filter(s => chatCapable(s) && !chatBusy[s] && !thinking[s]);
  if (ai.length) { lastSayAt = Date.now(); aiChat(pick(ai), tableGossip(), 0); return; }
  const bots = [0, 1, 2, 3].filter(isPlainBot);
  if (bots.length) botLine(pick(bots), 'idle', 1, 0, true);
}, 3000);

// ---------- 闲聊（要 API 或订阅命令行）----------
const chatCapable = s => !!seatInfo[s] && ['api', 'cli'].includes(seatInfo[s].kind) && !down[s];
const chatFreq = () => (CFG && CFG.table.chat) || 'some';
function chatPrompt(s, trigger) {
  const others = [0, 1, 2, 3].filter(i => i !== s).map(nm).join('、');
  const g = game;
  const state = g && !g.over ? `现在是第 ${g.roundNo + 1} 局，牌墙还剩 ${g.wall.length} 张` : `第 ${g ? g.roundNo : 0} 局刚打完`;
  const st = stickerHelp(s);
  return `你是 ${nm(s)}，在这张牌桌上是一个二次元少女形象，性格：${personaOf(s)}。${memeHint(s)}
你正在和 ${others} 一起打四人麻将（推倒胡）${HUMAN() ? '' : `，人类玩家 ${playerName()} 在旁边观战`}。${state}，总分：${scoreStr(g)}。

【最近桌上的聊天】
${recentChat() || '（还没人说话）'}

【刚刚发生】${trigger}

请你接一句话：口语化、有梗、符合你的性格，30 字以内；可以回应、调侃、吐槽，但别透露自己的手牌。不要在前面写自己的名字。
${st ? `还可以配一个表情包（可选，不配就留空）：${st}\n` : ''}只回复一个 JSON：{"say":"你说的话"${st ? ',"sticker":"表情包编号或空"' : ''}}`;
}
async function aiChat(s, trigger, depth) {
  if (chatBusy[s] || !chatCapable(s)) return;
  const scope = chatScope(s);
  chatBusy[s] = scope;
  try {
    const raw = String(await askSeat(s, chatPrompt(s, trigger)) || '');
    if (!currentChat(s, scope)) return;
    const j = parseReply(raw);
    let t = j.say != null ? String(j.say) : j.sticker != null ? '' : raw.split('\n').map(x => x.trim()).filter(Boolean)[0] || '';
    t = t.replace(new RegExp('^(' + [nm(s), seatInfo[s].name, nickOf(s)].filter(Boolean).map(escRe).join('|') + ')\\s*[：:]\\s*'), '');
    if (t || j.sticker) say(s, t, depth + 1, j.sticker);
  } catch (e) { /* 闲聊失败就算了，不影响打牌 */ }
  finally { if (chatBusy[s] === scope) delete chatBusy[s]; }
}
// 你说话：点了谁的名就谁回；没点名就随机一两个人回
function onUserChat(text, who) {
  if (chatFreq() === 'off') return;
  const lower = text.toLowerCase();
  const ais = [0, 1, 2, 3].filter(s => seatInfo[s].kind !== 'human');
  const named = s => [seatInfo[s].name, nickOf(s)].some(n => n && lower.includes(String(n).toLowerCase()));
  let targets = ais.filter(named);
  if (!targets.length) {
    const pool = ais.filter(s => chatCapable(s) && !chatBusy[s]).sort(() => Math.random() - 0.5);
    targets = /大家|你们|各位|姐妹/.test(text) ? pool.slice(0, 3) : pool.slice(0, chatFreq() === 'lots' ? 2 : 1);
    if (!targets.length) targets = ais.filter(s => seatInfo[s].kind === 'bot').slice(0, 1);
  }
  const speaker = who === 'audience' ? '观众 ' + playerName() : playerName();
  targets.forEach((s, i) => {
    if (seatInfo[s].kind === 'bot') {
      const scope = chatScope(s);
      setTimeout(() => { if (currentChat(s, scope)) say(s, pickFresh(BOT_REPLIES), 9); }, 600 + i * 500);
      return;
    }
    if (!chatCapable(s)) return;
    aiChat(s, named(s) ? `${speaker} 点名对你说：「${text}」` : `${speaker} 说：「${text}」`, 0);
  });
}
// 碰、杠、犯规之后，旁边的人可能吐槽一句
function maybeBanter(trigger, exclude) {
  const f = chatFreq(); if (f === 'off') return;
  if (Math.random() > talkCfg().banter || Date.now() - lastBanter < (f === 'lots' ? 5000 : 9000)) return;
  const pool = [0, 1, 2, 3].filter(s => s !== exclude && chatCapable(s) && !chatBusy[s] && !thinking[s]);
  if (!pool.length) return;
  lastBanter = Date.now();
  aiChat(pick(pool), trigger, 0);
}
// 有人说了话，别人可能接一句（话痨模式能多接几轮）
function maybeReply(s, text, depth) {
  if (!seatInfo[s] || seatInfo[s].kind === 'human' || seatInfo[s].kind === 'bot') return;
  const f = chatFreq(); if (f === 'off' || depth >= (f === 'lots' ? 2 : 1)) return;
  if (Math.random() > talkCfg().reply) return;
  const pool = [0, 1, 2, 3].filter(o => o !== s && chatCapable(o) && !chatBusy[o] && !thinking[o]);
  if (!pool.length) return;
  aiChat(pick(pool), `${nm(s)} 刚说：「${text}」`, depth);
}

// ---------- 提示词 ----------
function SYS(s) {
  const order = [0, 1, 2, 3].map(nm).join(' → ');
  const humans = HUMAN() ? `人类玩家 ${playerName()} 和另外几个 AI` : `另外几个 AI（人类玩家 ${playerName()} 在旁边观战，可能会在聊天里插话）`;
  const persona = `\n你的性格 / 打牌风格：${personaOf(s)}${memeHint(s)}`;
  return `你是 ${nm(s)}，正坐在一张四人麻将桌上，和${humans}一起打牌（出牌顺序：${order} → 循环）。
规则是推倒胡：不能吃，可以碰、杠；4 组面子（顺子或刻子）加 1 对将就能胡，七对也算胡，没有起胡番数。自摸三家各付分，点炮由放炮的人付分。
你的目标：赢牌、少放炮；同时像朋友打牌一样友好地斗斗嘴。牌桌发言（say）什么时候说，看每一手最后的提示。${persona}`;
}
const handStr = a => a.slice().sort((x, y) => x - y).map(tName).join(' ');
const meldStr = (p, self) => p.melds.map(m => m.type === 'peng' ? '碰' + tName(m.tile) : m.hidden ? (self ? '暗杠' + tName(m.tile) : '暗杠一组(看不到)') : '杠' + tName(m.tile)).join('，') || '无';
const riverStr = p => p.river.map(r => tName(r.t) + (r.taken ? '(被拿走)' : '')).join(' ') || '（还没出牌）';
const scoreStr = g => [0, 1, 2, 3].map(i => nm(i) + ' ' + g.scores[i]).join('，');
const tableStr = (g, s) => [0, 1, 2, 3].filter(i => i !== s).map(i => { const p = g.players[i]; return `- ${nm(i)}：手牌 ${p.hand.length} 张；副露 ${meldStr(p, false)}；打过的牌 ${riverStr(p)}`; }).join('\n');
const TILE_HELP = '牌名写法：1万…9万、1条…9条、1筒…9筒、东 南 西 北 中 发 白。';
function turnPrompt(g, s, ctx) {
  const p = g.players[s], extra = [];
  if (ctx.angang.length) extra.push(`暗杠（可选：${ctx.angang.map(tName).join('、')}）→ action 写 "angang"，tile 写杠的牌`);
  if (ctx.bugang.length) extra.push(`补杠（可选：${ctx.bugang.map(tName).join('、')}）→ action 写 "bugang"，tile 写杠的牌`);
  return `${SYS(s)}

【现在轮到你出牌】
${ctx.drew ? '你刚摸到：' + tName(p.drawn) : '你刚碰了牌，现在需要打出一张'}
你的手牌（${p.hand.length} 张）：${handStr(p.hand)}
你的副露：${meldStr(p, true)}
你打过的牌：${riverStr(p)}

【其他人】
${tableStr(g, s)}
牌墙还剩 ${g.wall.length} 张。总分：${scoreStr(g)}

【最近桌上的聊天】
${recentChat() || '（还没人说话）'}

你可以打出手牌里的任意一张（action 写 "discard"）${extra.length ? '；也可以' + extra.join('；') : ''}。
${TILE_HELP}
只回复一个 JSON，不要任何别的文字：
{"action":"discard","tile":"要打的牌","think":"一句话说你为什么这么打（30 字以内）","say":"一句 20 字以内的牌桌发言，可以留空"${stickerHelp(s) ? ',"sticker":"表情包编号或空"' : ''}}${stickerHelp(s) ? '\n可用的表情包（偶尔用，别每手都发）：' + stickerHelp(s) : ''}
${talkHint(s)}`;
}
function reactPrompt(g, s, t, opts, from) {
  const p = g.players[s];
  const can = [opts.gang && '"gang"（杠）', '"peng"（碰）', '"pass"（过）'].filter(Boolean).join('、');
  return `${SYS(s)}

【${nm(from)} 刚打出一张 ${tName(t)}】
你手里有 ${counts(p.hand)[t]} 张 ${tName(t)}，可以选：${can}。碰之后你要马上再打出一张；杠之后从牌墙尾补一张。
你的手牌（${p.hand.length} 张）：${handStr(p.hand)}
你的副露：${meldStr(p, true)}

【其他人】
${tableStr(g, s)}
牌墙还剩 ${g.wall.length} 张。

【最近桌上的聊天】
${recentChat() || '（还没人说话）'}

只回复一个 JSON，不要任何别的文字：
{"action":"peng 或 gang 或 pass","think":"一句话说理由（30 字以内）","say":"一句 20 字以内的牌桌发言，可以留空"${stickerHelp(s) ? ',"sticker":"表情包编号或空"' : ''}}${stickerHelp(s) ? '\n可用的表情包（偶尔用）：' + stickerHelp(s) : ''}
${talkHint(s, true)}`;
}
function parseReply(txt) {
  txt = String(txt || '');
  const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(txt.slice(a, b + 1)); } catch (e) {} }
  const o = {}, mk2 = txt.match(/sticker"?\s*[:：]\s*"([a-z]*)"/i), ma = txt.match(/action"?\s*[:：]\s*"?([a-z一-龥]+)/i), mt = txt.match(/tile"?\s*[:：]\s*"([^"]+)"/), ms = txt.match(/say"?\s*[:：]\s*"([^"]*)"/), mk = txt.match(/think"?\s*[:：]\s*"([^"]*)"/);
  if (mk2) o.sticker = mk2[1]; if (ma) o.action = ma[1]; if (mt) o.tile = mt[1]; if (ms) o.say = ms[1]; if (mk) o.think = mk[1];
  return o;
}

// ---------- 问 AI ----------
let paused = false;
// ---------- 重开一局：把正在打的这局作废 ----------
// 这一局在等的东西（AI 的回复、你点牌、手动转述的弹窗）都和「中止信号」赛跑；点了重开，信号一响，旧的这局马上停。
// 引擎每发一个事件、每停一下都会检查 aborting，抛出 RoundAborted 结束 playRound。
let aborting = false, abortGate = null;
function newAbortGate() { let rej; const p = new Promise((_, r) => { rej = r; }); p.catch(() => {}); abortGate = { p, rej }; }
const orAbort = pr => abortGate ? Promise.race([pr, abortGate.p]) : pr;
async function holdIfPaused() {
  // 确认重开或编辑对手时先等一下，避免手动转述弹窗覆盖正在填写的表单。
  while ((paused || ovKind === 'restart' || ovKind === 'edit') && !aborting) await sleep(100);
  if (aborting) throw new RoundAborted();
}
async function wait(ms) {   // 一小段一小段地等，点了重开能马上停
  const end = Date.now() + ms;
  while (Date.now() < end) { if (aborting) throw new RoundAborted(); await sleep(Math.min(100, end - Date.now())); }
  await holdIfPaused();
}
async function askSeat(s, prompt) {
  const si = seatInfo[s];
  if (si.kind === 'manual') return orAbort(manualAsk(s, prompt));
  const r = await orAbort(api('/api/ask', { opp: si.opp, prompt }));
  if (!r.ok) throw new Error(r.error || '出错了');
  return r.text;
}
// ---------- 没接上的 AI：只提示一次，之后直接由电脑代打 ----------
// 没装命令、没填 Key、Key 被拒这种不是偶然出错，每手重试只会一直弹提示，所以直接交给电脑，这次打开网页期间只提示一次。
// 改了「对手名册」就重新检查。超时、断网这种偶然出错，同一个 AI 也只提示一次，等它恢复正常后再出错才会再提示。
const offline = {};               // 对手 id → 没接上的原因
const told = new Set();           // 已经提示过的「对手 | 哪类问题」
const PERMANENT = /没填|没找到 \S+ 命令|^HTTP 40[13]/;
function setupIssue(s) {          // 不用真的去问，就能看出来没接上的情况
  const si = seatInfo[s], o = si && si.opp;
  if (!o || !['api', 'cli'].includes(si.kind)) return '';
  if (offline[o.id]) return offline[o.id];
  if (si.kind === 'cli') return CLI[o.cli] ? '' : `电脑上没装 ${o.cli} 命令（安装：${CLIS[o.cli] ? CLIS[o.cli].install : ''}）`;
  if (!o.base) return '没填接口地址';
  if (!o.model) return '没填模型名';
  if (!o.key && !['ollama', 'custom'].includes(o.platform)) return '没填 API Key';
  return '';
}
function tellOffline(list) {      // list：[[座位, 原因], …]，合成一条提示
  const fresh = list.filter(([s]) => !told.has(seatInfo[s].opp.id + '|offline'));
  if (!fresh.length) return;
  fresh.forEach(([s]) => told.add(seatInfo[s].opp.id + '|offline'));
  const names = fresh.map(([s]) => seatInfo[s].name).join('、'), her = fresh.length > 1 ? '她们' : '她';
  notice(`${names} 还没接上，先由电脑替${her}打（只提示这一次）。` + fresh.map(([s, r]) => `${seatInfo[s].name}：${r}`).join('；')
    + `。装好命令行、或在「对手名册」里填好 Key 保存以后，下一局就换回${her}自己打。`, 20000);
}
function forgetOffline() { for (const k of Object.keys(offline)) delete offline[k]; told.clear(); }
function refreshCli() { return startupJSON('/api/cli', 2500).then(c => { if (c && typeof c === 'object') CLI = c; }).catch(() => {}); }
function onAskError(s, e) {
  if ((e && e.message === 'skip') || aborting || e instanceof RoundAborted) return;
  const msg = String(e && e.message || e).slice(0, 160), o = seatInfo[s].opp, id = o ? o.id : seatInfo[s].name;
  if (PERMANENT.test(msg)) {                       // 没接上：交给电脑，整个会话只提示一次
    const m = msg.match(/^HTTP (40[13])/), why = m ? `API Key 不对或没有权限（服务器拒绝了，HTTP ${m[1]}）` : msg.replace(/。$/, '');
    if (o) offline[o.id] = why;
    down[s] = true; tellOffline([[s, why]]);
    return;
  }
  errCount[s] = (errCount[s] || 0) + 1;
  if (errCount[s] >= 3) {
    down[s] = true;
    if (!told.has(id + '|down')) { told.add(id + '|down'); notice(`${seatInfo[s].name} 连续 3 次没回上来，这局剩下的牌由电脑代打。最后一次的错误：${msg}`, 20000); }
  } else if (!told.has(id + '|fail')) { told.add(id + '|fail'); notice(`${seatInfo[s].name} 这手没回上来，电脑代打一手。原因：${msg}`); }
}
function askOk(s) {                                // 这次回上来了：以后再出错会重新提示
  errCount[s] = 0;
  const o = seatInfo[s].opp; if (o) { told.delete(o.id + '|fail'); told.delete(o.id + '|down'); }
}
// quiet＝这一手本来没轮到它说话：如果桌上刚有人说过，就先憋着，免得刷屏
function noteThink(s, j, quiet) {
  lastThink[s] = j.think ? String(j.think).slice(0, 60) : '';
  if (quiet && quietFor() < talkCfg().gap * 1.6) return;
  if (j.say || j.sticker) say(s, j.say, 0, j.sticker);
}
const quietThink = {};   // 电脑想的时候只冒三个点，不显示秒数
function startThinking(s, text, quiet) { thinking[s] = Date.now(); if (quiet) quietThink[s] = 1; else delete quietThink[s]; setStatus(text); updateChar(s); }
function stopThinking(s) { delete thinking[s]; delete quietThink[s]; updateChar(s); }
const thinkSecs = s => thinking[s] && !quietThink[s] ? Math.floor((Date.now() - thinking[s]) / 1000) + ' 秒' : '';
setInterval(() => { for (const el of document.querySelectorAll('[data-think]')) if (thinking[el.dataset.think]) el.textContent = thinkSecs(el.dataset.think); }, 1000);

// ---------- 出牌节奏：电脑像真人一样停一会再出手 ----------
// 毫秒范围 [最短, 最长]；摸切 = 摸到的牌直接打掉（真人这时候出得快）；
// 偶尔长考 [概率, 最短, 最长]；min = 接了 API 的 AI 回得太快时，至少停这么久再出牌
const PACES = {
  fast:   { label: '快',          turn: [250, 500],   quick: [200, 350],   react: [250, 450],   pass: [100, 200], long: [0, 0, 0],          min: 0 },
  normal: { label: '正常',        turn: [600, 1200],  quick: [400, 750],   react: [500, 1000],  pass: [200, 400], long: [0.05, 1600, 2600], min: 500 },
  human:  { label: '像真人（推荐）', turn: [1000, 2400], quick: [650, 1200],  react: [900, 1900],  pass: [300, 700], long: [0.12, 3000, 5000], min: 1000 },
  slow:   { label: '慢',          turn: [1900, 3600], quick: [1200, 2000], react: [1500, 2800], pass: [500, 1000], long: [0.15, 4000, 6500], min: 1800 },
};
const paceKey = () => PACES[CFG && CFG.table.pace] ? CFG.table.pace : 'human';
const between = ([a, b]) => a + Math.random() * (b - a);
function paceMs(kind) {
  const p = PACES[paceKey()];
  if (kind === 'turn' && Math.random() < p.long[0]) return between(p.long.slice(1));
  return between(p[kind]);
}
// 电脑"想"一会：停得久的时候露出思考的样子，到点再出手
async function ponder(s, ms, text) {
  const show = ms >= 1500;
  if (show) startThinking(s, text, true);
  try { await wait(ms); } finally { if (show) stopThinking(s); }
}
// 接了 API / 命令行的 AI：回得太快也停一会，看起来像在想（手动转述的不用等）
async function minThink(s, t0) {
  if (seatInfo[s].kind === 'manual') return;
  const rest = PACES[paceKey()].min + Math.random() * 400 - (Date.now() - t0);
  if (rest > 0) await wait(rest);
}

function aiAgent() {
  return {
    async decideTurn(g, s, ctx) {
      await holdIfPaused();
      if (ctx.canHu) { await wait(paceMs('quick')); return { type: 'hu' }; }
      if (isBot(s)) {
        const d = brainOf(s).decideTurn(g, s, ctx), p = g.players[s];
        if (d && d.why) lastThink[s] = d.why;   // 高手防守 / 抢杠分时留一句理由，结算的复盘里能看到
        const moqie = d && d.type === 'discard' && p.drawn != null && d.tile === p.drawn;
        await ponder(s, paceMs(moqie ? 'quick' : 'turn'), label(s) + ' 正在想打哪张…');
        botChatter(s);
        return d;
      }
      startThinking(s, label(s) + ' 正在想打哪张…');
      const t0 = Date.now();
      try {
        const j = parseReply(await askSeat(s, turnPrompt(g, s, ctx)));
        await minThink(s, t0);
        await holdIfPaused();
        askOk(s); noteThink(s, j, !talkDue[s]);
        const a = String(j.action || 'discard').toLowerCase();
        const type = a === 'angang' || a.includes('暗') ? 'angang' : a === 'bugang' || a.includes('补') ? 'bugang' : a === 'hu' || a.includes('胡') ? 'hu' : 'discard';
        return { type, tile: parseTile(j.tile) };
      } catch (e) {
        if (e instanceof RoundAborted) throw e;
        await holdIfPaused();
        onAskError(s, e); return null;
      }
      finally { stopThinking(s); }
    },
    async decideReact(g, s, t, opts, from) {
      await holdIfPaused();
      if (opts.hu) { await wait(paceMs('quick')); return { type: 'hu' }; }
      const text = `${label(s)} 在考虑要不要${opts.gang ? '杠/' : ''}碰 ${tName(t)}…`;
      if (isBot(s)) {
        const r = brainOf(s).decideReact(g, s, t, opts);
        if (r && r.why) lastThink[s] = r.why;   // 激进爱碰：碰的理由也进复盘
        await ponder(s, paceMs(r && r.type !== 'pass' ? 'react' : 'pass'), text);
        return r;
      }
      startThinking(s, text);
      const t0 = Date.now();
      try {
        const j = parseReply(await askSeat(s, reactPrompt(g, s, t, opts, from)));
        await minThink(s, t0);
        await holdIfPaused();
        askOk(s);
        const a = String(j.action || 'pass').toLowerCase();
        const type = a === 'hu' || a.includes('胡') ? 'hu' : a.includes('gang') || a.includes('杠') ? 'gang' : a.includes('peng') || a.includes('碰') ? 'peng' : 'pass';
        noteThink(s, j, type === 'pass');
        if (type === 'pass') review.push({ s, act: `没碰 ${label(from)} 的 ${tName(t)}`, think: lastThink[s] });
        return { type };
      } catch (e) {
        if (e instanceof RoundAborted) throw e;
        await holdIfPaused();
        onAskError(s, e); return null;
      }
      finally { stopThinking(s); }
    }
  };
}

// ---------- 手动转述 ----------
let manualPending = null;
function manualAsk(s, prompt) {
  return new Promise((res, rej) => {
    manualPending = { res, rej };
    openOv('manual', `<h2>轮到 ${esc(label(s))}（手动转述）</h2>
      <p class="note">① 点「复制提示词」，粘贴到网页版 AI 里发送。② 把它的回复整段复制，贴到下面，点「提交」。</p>
      <textarea id="mPrompt" rows="8" readonly>${esc(prompt)}</textarea>
      <div class="btns"><button class="act go" data-ov="mcopy">复制提示词</button><span class="note" id="mCopied"></span></div>
      <textarea id="mReply" rows="4" placeholder="把网页版 AI 的回复粘贴到这里"></textarea>
      <div class="btns"><button class="act go" data-ov="msubmit">提交</button><button class="act ghost" data-ov="mbot">这手让电脑代打</button><button class="act ghost" data-ov="mrestart">换人再开</button></div>`);
  });
}

// ---------- 你自己 ----------
let pending = null, sel = -1;
const human = {
  decideTurn(g, s, ctx) {
    return orAbort(new Promise(res => {
      pending = { kind: 'turn', ctx, res }; sel = -1;
      sfx(ctx.canHu || ctx.angang.length || ctx.bugang.length ? 'alert' : 'turn');
      setStatus(ctx.canHu ? '你可以胡了！点「胡」，或者继续打牌' : ctx.drew ? '轮到你：点一张牌选中，再点一次打出' : '你碰了牌，打出一张');
      render();
    }));
  },
  decideReact(g, s, t, opts, from) {
    return orAbort(new Promise(res => {
      pending = { kind: 'react', t, opts, from, res };
      sfx('alert');
      setStatus(`${label(from)} 打出 ${tName(t)}，你要${opts.hu ? '胡' : opts.gang ? '杠或碰' : '碰'}吗？`);
      render();
    }));
  }
};
function resolveHuman(a) {
  if (!pending || paused || aborting || ovKind) return;
  const p = pending; pending = null; sel = -1; p.res(a); render();
}

// ---------- 牌局 ----------
let fresh = null, revealed = false, running = false, statusText = '设置好座位就能开局', lastResult = null;
// 比分按四个座位的身份保存。两个同名对手仍是两个人，随机电脑换立绘不算换人。
const seatKey = () => JSON.stringify(seatInfo.map(si => si.opp?.id || (si.kind === 'human' ? 'me' : si.fixed ? 'bot:' + si.char : 'bot')));
let game = null, gameSeats = '';
function newGame(restore = true) {
  gameSeats = seatKey();
  game = new Game([HUMAN() ? human : aiAgent(), aiAgent(), aiAgent(), aiAgent()], {
    delay: wait,
    onEvent(ev, g) {
      if (aborting) throw new RoundAborted();   // 点了重开：旧的这局到这里就停
      if (ev.type === 'start') shownScores = g.scores.slice();
      if (ev.type === 'gang' || ev.type === 'end') floatScores(g);
      if (ev.type === 'start') {
        sfx('shuffle'); queueFit(true); shuffleBgm(); bgmMood('play'); wallTalked = false;
        { const hs = [0, 1, 2, 3].filter(isPlainBot), round = roundSerial;
          if (hs.length) setTimeout(() => { if (round === roundSerial && running) autoSticker(pick(hs), ['hi'], 0.4, false, true); }, 1200); }
        revealed = false; fresh = null;
        for (const s of Object.keys(face)) delete face[s];
      }
      if (ev.type === 'draw') {
        sfx('draw', { soft: seatInfo[ev.seat].kind !== 'human' });
        if (g.wall.length <= 16) bgmMood('tense');
        if (g.wall.length <= 12 && !wallTalked) { wallTalked = true; eventTalk(`牌墙只剩 ${g.wall.length} 张了，快到海底了`, 'low', -1); }
      }
      if (ev.type === 'draw') setActionFace(ev.seat, 'draw', { faces: [godView() ? ev.tile : null] }, null, 570);
      if (ev.type === 'discard') {
        sfx('discard');
        fresh = { seat: ev.seat, i: g.players[ev.seat].river.length - 1 };
        setActionFace(ev.seat, 'discard', { faces: [ev.tile] }, null, 720);
        tossTile(ev.seat, ev.tile);
        if (seatInfo[ev.seat].kind !== 'human') review.push({ s: ev.seat, act: '打出 ' + tName(ev.tile), think: takeThink(ev.seat) });
      }
      if (ev.type === 'turn' && isBot(ev.seat) && seatInfo[ev.seat].kind !== 'human') setStatus('轮到 ' + label(ev.seat));
      if (ev.type === 'peng') {
        sfx('peng'); callout(ev.seat, '碰');
        stamp(ev.seat, '碰');
        setActionFace(ev.seat, 'peng', { faces: meldTiles({ type: 'peng', tile: ev.tile }, true) }, 'happy', 1100, 1600);
        setFace(ev.from, 'surprise', 1600);
        autoSticker(ev.seat, ['smug', 'laugh', 'taunt'], 0.4); autoSticker(ev.from, ['sweat', 'shock', 'speechless'], 0.3);
        maybeBanter(`${nm(ev.seat)} 碰了 ${nm(ev.from)} 打出的 ${tName(ev.tile)}`, ev.seat);
        if (chatFreq() !== 'off') botLine(ev.seat, 'peng', 0.45, 300, false, { who: nm(ev.from), tile: tName(ev.tile), whoSeat: ev.from }) || botLine(ev.from, 'hurt', 0.35, 900, false, { who: nm(ev.seat), tile: tName(ev.tile), whoSeat: ev.seat });
        if (seatInfo[ev.seat].kind !== 'human') review.push({ s: ev.seat, act: `碰 ${label(ev.from)} 的 ${tName(ev.tile)}`, think: takeThink(ev.seat) });
      }
      if (ev.type === 'gang') {
        sfx('gang'); callout(ev.seat, '杠');
        stamp(ev.seat, '杠');
        const hide = ev.kind === 'angang' && seatInfo[ev.seat].kind !== 'human' && !godView();
        const how = ev.kind === 'angang' ? (hide ? '暗杠了一组' : '暗杠 ' + tName(ev.tile)) : ev.kind === 'bugang' ? '补杠 ' + tName(ev.tile) : `杠了 ${label(ev.from)} 的 ${tName(ev.tile)}`;
        const tiles = meldTiles({ type: 'gang', tile: ev.tile, hidden: ev.kind === 'angang' }, !hide);
        setActionFace(ev.seat, 'gang', { faces: tiles }, 'fierce', 1100, 1800);
        if (ev.from != null) setFace(ev.from, 'surprise', 1600);
        autoSticker(ev.seat, ['smug', 'taunt', 'laugh'], 0.45);
        if (ev.from != null) autoSticker(ev.from, ['shock', 'cry'], 0.3);
        if (chatFreq() !== 'off') botLine(ev.seat, 'gang', 0.5, 300, false, ev.kind === 'angang' ? {} : { tile: tName(ev.tile) });
        maybeBanter(`${nm(ev.seat)} ${ev.kind === 'angang' ? '暗杠了一组' : ev.kind === 'bugang' ? '补杠了 ' + tName(ev.tile) : '杠了 ' + nm(ev.from) + ' 打出的 ' + tName(ev.tile)}`, ev.seat);
        if (seatInfo[ev.seat].kind !== 'human') review.push({ s: ev.seat, act: ev.kind === 'angang' ? '暗杠 ' + tName(ev.tile) : how, think: takeThink(ev.seat) });
      }
      if (ev.type === 'end') {
        revealed = true;
        const r = ev.result;
        if (typeof BGM !== 'undefined') BGM.duck(4);
        bgmMood('calm');
        if (r.type === 'hu') {
          const selfDraw = r.from == null;
          const tiles = winningPortraitTiles(g.players[r.winner], r);
          sfx(selfDraw ? 'zimo' : 'hu'); callout(r.winner, selfDraw ? '自摸' : '胡了');
          stamp(r.winner, selfDraw ? '自摸' : '胡');
          for (let i = 0; i < 4; i++) {
            if (i === r.winner) setActionFace(i, selfDraw ? 'zimo' : 'hu', tiles, selfDraw ? 'fierce' : 'happy', 9000);
            else if (i === r.from) setFace(i, 'sad', 9000);
            else if (r.from == null) setFace(i, 'sad', 5000);
          }
          const stickers = ['hu', VICTORY_STICKER].filter(id => stickerURL(r.winner, id, true));
          r.winSticker = stickers.length > 1 ? pick(stickers) : (stickers[0] || '');
          autoSticker(r.winner, [r.winSticker, 'smug', 'laugh'], 1, true);
          if (r.from != null) autoSticker(r.from, ['cry', 'speechless'], 0.7);
          { const others = [0, 1, 2, 3].filter(i => i !== r.winner && i !== r.from);   // 旁边的人鼓掌 / 吃惊
            if (others.length) { const o = pick(others); setTimeout(() => { if (lastResult === r) autoSticker(o, selfDraw ? ['shock', 'clap'] : ['clap', 'shock'], 0.35); }, 1500); } }
          if (chatFreq() !== 'off') {
            botLine(r.winner, 'win', 0.7, 900, true, r.from != null ? { who: nm(r.from), whoSeat: r.from } : {});
            const loser = r.from != null ? r.from : pick([0, 1, 2, 3].filter(i => i !== r.winner));
            botLine(loser, 'lose', 0.5, 2200, true, { who: nm(r.winner), whoSeat: r.winner });
          }
        } else { sfx('liuju'); for (let i = 0; i < 4; i++) setFace(i, 'surprise', 2500); }
      }
      render();
    },
    onInvalid(s, a, fb) {
      const what = a.type === 'hu' ? '喊了胡，但其实没胡成（诈胡）' : a.type === 'discard' ? `想打一张手里没有的「${a.tile >= 0 ? tName(a.tile) : '？'}」` : '想做一个不合规则的操作';
      notice(`${label(s)} ${what}，已驳回，替它${fb.type === 'discard' ? '打了 ' + tName(fb.tile) : '处理了'}。`, 5000);
      review.push({ s, act: '犯规：' + what, think: '' });
      sfx('foul');
      setFace(s, 'sad', 2500); autoSticker(s, ['sweat'], 0.6);
      maybeBanter(`${nm(s)} 刚才${what}，被裁判驳回了`, s);
    }
  });
  if (!restore) return;
  const sv = load('mj-local-save', null);
  // 兼容旧存档，旧版只有显示名。
  const sameSeats = sv && (sv.seats ? sv.seats === gameSeats : sv.sig === seatInfo.map(x => x.name).join('|'));
  if (sameSeats && Array.isArray(sv.scores) && sv.scores.length === 4 && sv.scores.every(Number.isFinite)) {
    game.scores = sv.scores;
    if (Number.isInteger(sv.dealer) && sv.dealer >= 0 && sv.dealer < 4) game.dealer = sv.dealer;
    if (Number.isInteger(sv.roundNo) && sv.roundNo >= 0) game.roundNo = sv.roundNo;
  }
}
// 飘分：杠分、胡牌分到账时，名牌上冒出「+6」「-2」往上飘
let shownScores = null;
function floatScores(g) {
  if (!shownScores) { shownScores = g.scores.slice(); return; }
  const d = g.scores.map((x, i) => x - shownScores[i]);
  shownScores = g.scores.slice();
  requestAnimationFrame(() => d.forEach((v, s) => {
    if (!v) return;
    // 从名牌上方冒出来，避开「胡 / 自摸」印章：印章在名牌外侧（右边那家在右，其他人在左），所以飘分放在分数那边，右边那家放在名字那边
    const plate = s === 0 && HUMAN() ? $('#me .who') : $('#c' + s + ' .plate');
    if (!plate || !plate.getClientRects().length) return;
    const pr = plate.getBoundingClientRect(), sc = plate.querySelector('.score'), sr = sc && sc.getBoundingClientRect();
    const x = s === 1 ? pr.left + pr.width * 0.3 : sr ? sr.left + sr.width / 2 : pr.left + pr.width / 2;
    const el = document.createElement('div');
    el.className = 'floaty ' + (v > 0 ? 'up' : 'down');
    el.textContent = (v > 0 ? '+' : '') + v;
    el.style.left = x + 'px'; el.style.top = (pr.top - 16) + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2000);
  }));
}
const takeThink = s => { const t = lastThink[s] || ''; lastThink[s] = ''; return t; };
function scoreState() { return { scores: game.scores.slice(), dealer: game.dealer, roundNo: game.roundNo }; }
function saveScores() { store('mj-local-save', { seats: gameSeats, ...scoreState() }); }
function stamp(s, text) { stamps[s] = { text, until: Date.now() + 1300 }; renderSeats(); setTimeout(renderSeats, 1350); }
function setStatus(t) { statusText = t; const el = $('#status'); if (el) el.textContent = paused ? '已暂停 · ' + t : t; }

async function startRound() {
  if (running || aborting) return;
  closeOv(); closeHuShow(); showTab('table');
  // 通过「下一局」或「重开」跳过设置时，也要使用最新名册，不能继续调用旧对手。
  buildSeats(); buildScene();
  if (gameSeats !== seatKey()) newGame(false);
  const before = scoreState();
  running = true; paused = false; lastResult = null;
  roundSerial++; newAbortGate();
  lastBanter = lastAnyStk = 0;
  for (let s = 0; s < 4; s++) {
    clearTimeout(stickerTimers[s]);
    delete lastStk[s]; delete lastThink[s]; delete stamps[s];
  }
  for (const k of Object.keys(down)) delete down[k];
  for (const k of Object.keys(errCount)) delete errCount[k];
  const issues = [];   // 没接上的座位：开局就交给电脑，不用每手去试
  for (let s = 0; s < 4; s++) { const r = setupIssue(s); if (r) { down[s] = true; issues.push([s, r]); } }
  tellOffline(issues);
  review = [];
  roundStartAt = Date.now(); lastSayAt = 0;
  for (const k of Object.keys(sinceTalk)) sinceTalk[k] = Math.floor(Math.random() * 3);   // 错开，别一开局大家同时说
  const opening = roundSerial;
  setTimeout(() => { if (opening === roundSerial && running && !paused && !ovKind) eventTalk(`新的一局开始了，${nm(game.dealer)} 坐庄`, 'start', -1, 0.6); }, 1800);
  try {
    const res = await game.playRound();
    lastResult = res; saveScores();
    setStatus(res.type === 'hu' ? `${label(res.winner)} ${res.from == null ? '自摸' : '胡'}了` : '流局');
    // 先在牌桌上看胡牌那一下（印章、音效、飘分），1.3 秒后再弹结算卡；这期间点了「下一局 / 换人」就不弹了
    // 胡了的话先弹「喜报」（showHuShow），点一下或 8 秒后再弹结算卡；流局直接弹结算卡
    setTimeout(() => {
      if (lastResult !== res || running || ovKind) return;
      const go = () => { if (lastResult === res && !running && !ovKind) { showResult(res); aiComments(res); } };
      if (res.type === 'hu') showHuShow(res, go); else go();
    }, 1300);
  } catch (e) {
    if (!(e instanceof RoundAborted)) throw e;
    // 杠分当场到账。放弃整局时清掉手牌和本局杠分，保留开局前的比分、庄家和局数。
    roundSerial++;
    game = Object.assign(new Game(game.agents, game.h), before);
    fresh = null; revealed = false; review = [];
    for (let s = 0; s < 4; s++) { delete stamps[s]; delete face[s]; delete down[s]; }
    bgmMood('calm'); setStatus('本局已取消，可以重新开局');
  } finally { running = false; pending = manualPending = null; sel = -1; render(); }
}
// 重开：先问一句（重开这一局 / 换人再开 / 取消），再等旧的这局停下
function askRestart() {
  if (!running) return showSetup();
  openOv('restart', `<h2>重开一局？</h2>
    <p class="lead">这一局的牌作废，重新洗牌发牌。比分恢复到本局开始前，本局杠分也会撤销。</p>
    <div class="btns"><button class="act go" data-ov="restart" autofocus>重开这一局</button><button class="act ghost" data-ov="restartsetup">换人再开</button><button class="act ghost" data-ov="close">取消</button></div>`);
}
async function restartRound(toSetup) {
  if (aborting) return;
  closeOv(); closeHuShow();
  if (running) {
    aborting = true; paused = false;
    if (abortGate) abortGate.rej(new RoundAborted());
    for (let i = 0; i < 100 && running; i++) await sleep(50);   // 等旧的这局停下（最多 5 秒）
    aborting = false;
    for (let s = 0; s < 4; s++) { stopThinking(s); clearSpeechTimers(s); $('#c' + s + ' .speech')?.classList.remove('on'); }
  }
  if (running) return notice('上一局还没停下来，过几秒再点一次「重开」。');
  if (toSetup) showSetup(); else startRound();
}

// ---------- 画面 ----------
// 打牌那一刻，在角色朝牌桌那一侧弹出一张大牌，停一下再消失（动作图里画的牌太小，看不清打的是哪张）
const tossTimer = {};
function tossTile(s, t) {
  const box = $('#c' + s), el = box && box.querySelector('.toss');
  if (!el || !box.offsetParent || seatInfo[s].kind === 'human') return;
  el.innerHTML = tileHTML(t, 'big');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');   // 连着打也能重新播一遍
  clearTimeout(tossTimer[s]); tossTimer[s] = setTimeout(() => el.classList.remove('on'), 1700);
}
function tileHTML(t, cls, tag, attrs) {
  tag = tag || 'span'; cls = cls || ''; attrs = attrs || '';
  if (t < 27) {
    const k = 'msp'[(t / 9) | 0];
    return `<${tag} class="tile ${k} ${cls}" aria-label="${tName(t)}" ${attrs}><b>${MJ.CN[t % 9]}</b><i>${MJ.SUITS[(t / 9) | 0]}</i></${tag}>`;
  }
  const k = t === 31 ? 'zh' : t === 32 ? 'fa' : t === 33 ? 'bai' : 'wind';
  return `<${tag} class="tile h ${k} ${cls}" aria-label="${tName(t)}" ${attrs}><b>${t === 33 ? '' : MJ.HONORS[t - 27]}</b></${tag}>`;
}
const backHTML = cls => `<span class="tile back ${cls || ''}"></span>`;
function meldTiles(m, open) {
  const count = m.type === 'gang' ? 4 : 3;
  return Array.from({ length: count }, (_, i) => m.hidden && (!open || i === 0 || i === count - 1) ? null : m.tile);
}
function meldHTML(m, mine) {
  const tiles = meldTiles(m, mine || revealed || godView());
  return `<span class="meld">${tiles.map(t => t == null ? backHTML('sm') : tileHTML(t, 'sm')).join('')}</span>`;
}
function handWithoutWinner(player, winningTile) {
  const hand = player.hand.slice();
  const index = hand.lastIndexOf(winningTile);
  if (index >= 0) hand.splice(index, 1);
  return hand;
}
function winningPortraitTiles(player, result) {
  const groups = player.melds.map(m => meldTiles(m, true));
  groups.push(handWithoutWinner(player, result.tile));
  if (result.from == null) return { faces: [result.tile], groups, winInHand: true };
  groups.push([result.tile]);
  return { groups, winAtEnd: true };
}
function riverHTML(s) {
  return game.players[s].river.map((r, i) => {
    const isFresh = fresh && fresh.seat === s && fresh.i === i;
    return tileHTML(r.t, 'sm' + (r.taken ? ' taken' : '') + (isFresh && !r.taken ? ' fresh' : ''));
  }).join('');
}
function whoHTML(s) {
  const st = stamps[s] && stamps[s].until > Date.now() ? `<span class="stamp on">${stamps[s].text}</span>` : '';
  return `<div class="who"><span class="dot" style="--c:${seatInfo[s].c}">${esc(seatInfo[s].ab)}</span><span class="nm">${esc(label(s))}</span>${game.dealer === s ? '<span class="badge">庄</span>' : ''}<span class="score">${game.scores[s] > 0 ? '+' : ''}${game.scores[s]}</span>${st}</div>`;
}
// 角色：骨架只建一次，之后只换表情、名牌，气泡由 speak() 直接改
function buildScene() {
  for (const s of [0, 1, 2, 3]) {
    const el = $('#c' + s);
    el.innerHTML = `<div class="portrait"></div><span class="stamp"></span><div class="toss" aria-hidden="true"></div><div class="thinkb"><i></i><i></i><i></i><b data-think="${s}"></b></div><div class="speech"></div><div class="plate"></div>`;
    el.dataset.key = '';
    talking[s] = false; clearSpeechTimers(s); delete face[s]; delete chatBusy[s];
  }
  warmPortraits();
}
// 有立绘就用立绘（按表情换差分，说话时和「张嘴」图交替）；没有就显示空位，等 GPT 画
function portraitHTML(s, expr) {
  const cid = seatInfo[s].char;
  if (!fileURL(cid, 'portrait')) {
    return `<button class="ph" type="button" data-act="gochar" data-char="${esc(cid)}" title="去「角色素材」上传立绘">
      <svg viewBox="0 0 200 300" aria-hidden="true"><rect x="30" y="70" width="140" height="230" rx="30" class="ph-chair"/><circle cx="100" cy="105" r="44" class="ph-body"/><path d="M38 300 Q40 190 100 180 Q160 190 162 300 Z" class="ph-body"/></svg>
      <span>${esc(nickOf(s) || seatInfo[s].name)}<br>立绘空位<br><small>${cid ? '点这里上传' : '先在名册里选角色'}</small></span></button>`;
  }
  return portraitFrame(cid, expr);
}
// ---- 立绘缓存：缩小到显示需要的尺寸（原图太大，解码慢、占内存）----
const SMALL = new Map(), smallQueue = [];
let smallBusy = false;
const smallURL = url => (url && SMALL.get(url)) || url;
function wantSmall(url) {
  if (!url || SMALL.has(url)) return;
  SMALL.set(url, '');
  smallQueue.push(url); pumpSmall();
}
async function pumpSmall() {
  if (smallBusy) return;
  smallBusy = true;
  while (smallQueue.length) {
    const url = smallQueue.shift();
    try {
      // 优先让浏览器在后台线程解码并缩小（createImageBitmap），不卡牌桌动画；不支持就退回 canvas
      let c;
      try {
        const full = await createImageBitmap(await (await fetch(url)).blob());
        if (full.height <= 720) { full.close(); SMALL.set(url, url); continue; }
        const bmp = await createImageBitmap(full, { resizeWidth: Math.round(full.width * 720 / full.height), resizeHeight: 720, resizeQuality: 'high' });
        full.close();
        c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0); bmp.close();
      } catch (e) {
        const img = await loadImg(url);
        if (img.naturalHeight <= 720) { SMALL.set(url, url); continue; }
        c = toCanvas(img, 0, 0, img.naturalWidth, img.naturalHeight, 720);
      }
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      SMALL.set(url, blob ? URL.createObjectURL(blob) : url);
    } catch (e) { SMALL.set(url, url); }
    await sleep(0);
  }
  smallBusy = false;
}
function warmPortraits() {
  const ids = new Set(seatInfo.filter(x => x && x.kind !== 'human').map(x => x.char).filter(Boolean));
  for (const cid of ids) wantSmall(fileURL(cid, 'portrait'));
  for (const cid of ids) for (const slot of Object.keys((CHARS[cid] || {}).files || {})) if (slot.startsWith('portrait-')) wantSmall(fileURL(cid, slot));
}
// 换画面：新图在后台解码好再替换，旧图一直显示到那一刻，所以不会闪
const swapTok = new WeakMap();
function swapFrame(box, html, prepare) {
  const tok = (swapTok.get(box) || 0) + 1; swapTok.set(box, tok);
  const tmp = document.createElement('div'); tmp.innerHTML = html;
  const imgs = [...tmp.querySelectorAll('img')];
  const put = () => {
    if (swapTok.get(box) !== tok) return;
    const base = tmp.querySelector('.p-base');
    if (base && !base.naturalWidth && box.childElementCount) return;
    for (const img of imgs) {
      if (img.naturalWidth || img === base) continue;
      img.parentElement.classList.remove('has-talk', 'has-blink');
      img.remove();
    }
    if (prepare) prepare(tmp);
    box.replaceChildren(...tmp.childNodes);
  };
  if (!imgs.length || imgs.every(i => i.complete && i.naturalWidth)) return put();
  Promise.allSettled(imgs.map(i => i.decode())).then(put);
}
function portraitFrame(cid, expr) {
  const base = smallURL(fileURL(cid, 'portrait'));
  const f = expr === 'talk' ? base : smallURL(fileURL(cid, portraitSlot(expr))) || base;
  const talk = expr === 'talk' && smallURL(fileURL(cid, 'portrait-talk'));
  const blink = expr === 'idle' && smallURL(fileURL(cid, 'portrait-blink'));
  const frames = talk ? ' has-talk' : blink ? ' has-blink' : '';
  return `<div class="pimg expr-${expr}${frames}"><img class="p-base" src="${f}" alt="">${talk ? `<img class="p-talk" src="${talk}" alt="">` : ''}${blink ? `<img class="p-blink" src="${blink}" alt="">` : ''}</div>`;
}
// 署名相同的角色合并成一条（以前只显示第一个角色的名字，其余角色的署名看起来像漏了）
function plateHTML(s) {
  const where = s === 0 ? '观战' : POS[s], full = where + ' · ' + modeText(s);
  // 内置程序的名牌第二行只写「性格·难度」（名牌窄，1366 宽的窗口只放得下 7 个字），鼠标悬停看全文
  const line2 = seatInfo[s].kind === 'bot' ? brainOf(s).label : full;
  return `<div class="pl1"><span class="nm" title="${esc(label(s))}">${esc(label(s))}</span>${game.dealer === s ? '<span class="badge">庄</span>' : ''}<span class="score">${game.scores[s] > 0 ? '+' : ''}${game.scores[s]}</span></div><div class="pl2" title="${esc(full)}">${esc(line2)}</div>`;
}
function updateChar(s) {
  const el = $('#c' + s);
  if (!el || !game || !seatInfo[s] || seatInfo[s].kind === 'human') return;
  const c = charOf(s), expr = exprOf(s);
  const layout = c?.poseLayouts?.[expr];
  const tiles = layout && face[s]?.expr === expr ? face[s].tiles : null;
  const key = JSON.stringify([seatInfo[s].char, c?.files, c?.formats, expr, tiles]);
  if (el.dataset.key !== key) {
    const portrait = el.querySelector('.portrait');
    swapFrame(portrait, portraitHTML(s, expr), ready => {
      const frame = ready.querySelector('.pimg');
      if (frame) PortraitTiles.attach(frame, layout, tiles);
    });
    el.dataset.key = key;
  }
  el.classList.toggle('turn', game.cur === s && !game.over);
  el.classList.toggle('thinking', !!thinking[s]);
  const st = stamps[s] && stamps[s].until > Date.now() ? stamps[s].text : '';
  const sp = el.querySelector('.stamp'); sp.textContent = st; sp.classList.toggle('on', !!st);
  const tb = el.querySelector('[data-think]'); if (tb) tb.textContent = thinkSecs(s);
  el.querySelector('.plate').innerHTML = plateHTML(s);
}
function zoneHTML(s) {
  const p = game.players[s];
  const mine = s === 0 && HUMAN();
  const show = revealed || godView();
  const hand = mine ? '' : show ? p.hand.slice().sort((a, c) => a - c).map(t => tileHTML(t, 'sm')).join('') : p.hand.map(() => backHTML('xs')).join('');
  return `<div class="row">${p.melds.map(m => meldHTML(m, mine)).join('')}${hand ? `<span class="hand-o">${hand}</span>` : ''}</div><div class="river">${riverHTML(s)}</div>`;
}
function meHTML() {
  if (!HUMAN()) return '';
  const p = game.players[0];
  let h = p.hand.slice(), drawn = null;
  if (p.drawn != null && !game.over) { h.splice(h.lastIndexOf(p.drawn), 1); drawn = p.drawn; }
  h.sort((a, b) => a - b);
  const can = pending && pending.kind === 'turn';
  // 渐变描边：标出这一手能碰 / 杠 / 胡用到的牌（别人打的那张能碰杠时，手里那对 / 那三张；能暗杠、补杠的那几张；能自摸的那张）
  const callT = new Set(), huT = new Set();
  if (pending && pending.kind === 'react' && (pending.opts.peng || pending.opts.gang)) callT.add(pending.t);
  if (can) { for (const t of pending.ctx.angang) callT.add(t); for (const t of pending.ctx.bugang) callT.add(t); if (pending.ctx.canHu && drawn != null) huT.add(drawn); }
  const mark = (t, isDrawn) => isDrawn && huT.has(t) ? ' can can-hu' : callT.has(t) ? ' can' : '';
  const tiles = h.map((t, i) => tileHTML(t, 'big' + (sel === i ? ' sel' : '') + mark(t, false), can ? 'button' : 'span', `data-i="${i}" data-t="${t}"`)).join('') +
    (drawn != null ? `<span class="gap"></span>` + tileHTML(drawn, 'big drawn' + (sel === h.length ? ' sel' : '') + mark(drawn, true), can ? 'button' : 'span', `data-i="${h.length}" data-t="${drawn}"`) : '');
  let bar = '';
  if (pending && pending.kind === 'turn') {
    const c = pending.ctx;
    // 能胡、能杠时按钮一放一缩地闪，提醒你（.pulse）
    if (c.canHu) bar += `<button class="act hu pulse" data-act="hu">胡</button>`;
    for (const t of c.angang) bar += `<button class="act call pulse" data-act="angang" data-t="${t}">暗杠<small>${tName(t)}</small></button>`;
    for (const t of c.bugang) bar += `<button class="act call pulse" data-act="bugang" data-t="${t}">补杠<small>${tName(t)}</small></button>`;
    if (sel >= 0) bar += `<button class="act go" data-act="discard">打出 ${tName(selTile())}</button>`;
    bar += `<button class="act ghost" data-act="hint">提示</button>`;
  } else if (pending && pending.kind === 'react') {
    const o = pending.opts;
    // 别人打的牌你能碰 / 杠 / 胡：按钮换成亮色并一放一缩地闪，中间那张牌也会发光
    const tn = tName(pending.t);
    if (o.hu) bar += `<button class="act hu pulse" data-act="r-hu">胡<small>${tn}</small></button>`;
    if (o.gang) bar += `<button class="act call pulse" data-act="r-gang">杠<small>${tn}</small></button>`;
    if (o.peng) bar += `<button class="act call pulse" data-act="r-peng">碰<small>${tn}</small></button>`;
    bar += `<button class="act ghost" data-act="r-pass">过</button>`;
  }
  return `<div class="me-head">${whoHTML(0)}<div class="bar">${bar}</div></div><i class="gl"></i><div class="hand">${tiles}</div>`;
}
function selTile() {
  const b = document.querySelector(`#me .tile[data-i="${sel}"]`);
  if (b) return +b.dataset.t;
  const p = game.players[0], h = p.hand.slice();
  if (p.drawn != null) h.splice(h.lastIndexOf(p.drawn), 1);
  h.sort((a, b) => a - b);
  return sel < h.length ? h[sel] : p.drawn;
}
function midHTML() {
  const l = game.last;
  let btns = '';
  if (game.over && !running) btns = `<button class="act go" data-act="setup">${game.roundNo ? '下一局' : '开局'}</button>${lastResult ? '<button class="act ghost" data-act="result">看结算</button>' : ''}`;
  // 暂停、重开在右上角（页签旁边），中间只留「下一局 / 看结算」
  const pb = $('#btnPauseTop'); if (pb) { pb.disabled = !running; pb.textContent = running && paused ? '▶\uFE0E 继续' : '❚❚ 暂停'; }
  // 牌墙做成一圈进度：剩得越少圈越短；32 张以内变金色，16 张以内（音乐也变紧张）变红并一闪一闪
  const wallN = game.over && !game.last ? 136 : game.wall.length, live = !game.over;
  const ring = `<div class="wallring${live && wallN <= 16 ? ' end' : live && wallN <= 32 ? ' low' : ''}" style="--p:${Math.min(100, Math.round(wallN / 84 * 100))}" title="牌墙还剩 ${wallN} 张"><b>${wallN}</b><small>牌墙</small></div>`;
  return `<div class="round">第 ${game.roundNo + (game.over ? 0 : 1) || 1} 局 · ${esc(label(game.dealer))} 坐庄</div>
    <div class="duo">${ring}<div class="lastd">${l ? tileHTML(l.t, 'huge' + (pending && pending.kind === 'react' ? ' callme can' + (pending.opts.hu ? ' can-hu' : '') : '')) + `<span>${esc(label(l.seat))} 打出</span>` : '<span class="muted">还没人出牌</span>'}</div></div><i class="gl"></i>
    <div class="status" id="status" role="status">${esc((paused ? '已暂停 · ' : '') + statusText)}</div><div class="btns c">${btns}</div>`;
}
// 选牌、看提示只更新自己的手牌和按钮，保留其他三家的牌河与角色节点。
function renderHand() {
  $('#mebody').innerHTML = meHTML();
  if (paused || aborting) for (const b of document.querySelectorAll('#mebody button')) b.disabled = true;
}
function renderSeats() {
  if (!game) return;
  for (const s of [0, 1, 2, 3]) {
    const z = $('#z' + s); z.innerHTML = zoneHTML(s);
    z.classList.toggle('turn', game.cur === s && !game.over);
    updateChar(s);
  }
  $('#c0').hidden = HUMAN();
  renderHand();
  $('#me').classList.toggle('turn', HUMAN() && game.cur === 0 && !game.over);
  $('#me').classList.toggle('calling', !!pending && (pending.kind === 'react' || pending.ctx?.canHu || !!pending.ctx?.angang.length || !!pending.ctx?.bugang.length));
  $('#me').classList.toggle('spect', !HUMAN());
  $('#mid').innerHTML = midHTML();
  // 12-06：牌桌右下角不再显示署名（署名只记在角色资料 meta.json 和 web/assets/characters/README.md 里）
  queueFit(false);
}
// ---------- 牌桌自动缩放：整张桌子连同手牌放进一屏，不用上下滚 ----------
// 用 CSS zoom 把牌桌整体缩小；名牌、气泡、按钮这些字不跟着缩太多（--tz 反向放大一点）。
// 开局、改窗口大小时重新算（可以变大）；打牌中途牌河变长放不下时只往小里缩，不来回跳。
const FIT_MIN = 0.5, FIT_RESERVE = 40;   // 开局先给越打越长的牌河留点高度（未缩放的像素），中途就不用再缩
let fitZ = 1, fitRaf = 0, fitGrowNext = false;
function setZoom(sc, z) {
  fitZ = z;
  sc.style.zoom = z < 0.999 ? z.toFixed(3) : '';
  sc.style.setProperty('--tz', Math.max(1, 0.86 / z).toFixed(3));
}
function fitTable(grow) {
  const sc = $('.scene');
  if (!sc || !sc.getClientRects().length) return;                    // 牌桌页没显示
  if (innerWidth <= 900) { if (fitZ !== 1) setZoom(sc, 1); return; }   // 窄屏上下堆叠，照常滚动
  const avail = innerHeight - (sc.getBoundingClientRect().top + scrollY) - 10;   // 底下留一点边
  // 重新算大小时，按牌墙剩多少给牌河留位置：刚开局留满，快打完就不留了
  const left = running && game && !game.over ? Math.min(1, game.wall.length / 83) : 0;
  const height = () => sc.getBoundingClientRect().height + (grow ? FIT_RESERVE * left * fitZ : 0);
  if (!grow && height() <= avail + 1) return;
  const old = fitZ;
  let z = grow ? 1 : fitZ, best = 0;
  for (let i = 0; i < 6; i++) {
    setZoom(sc, z);
    const h = height();
    if (h <= avail + 1) {                       // 放得下：记下来，再试试能不能大一点
      best = Math.max(best, z);
      const up = Math.min(1, z * avail / h);
      if (up - z < 0.01) break;
      z = up;
    } else {                                    // 放不下：按比例缩
      if (z <= FIT_MIN) break;
      z = Math.max(FIT_MIN, z * avail / h - 0.003);
      if (best && z <= best) break;
    }
  }
  z = best || FIT_MIN;
  if (grow && old < z && z - old < 0.015) z = old;   // 差一点点就不动，免得来回跳
  setZoom(sc, z);
}
function queueFit(grow) {
  fitGrowNext = fitGrowNext || grow;
  if (!fitRaf) fitRaf = requestAnimationFrame(() => { fitRaf = 0; const g = fitGrowNext; fitGrowNext = false; fitTable(g); });
}
let fitTimer = 0;
addEventListener('resize', () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => queueFit(true), 120); });
document.fonts?.ready.then(() => queueFit(true));
// 聊天栏只放「头像 + 谁 + 说了什么」；出错之类的提示走 notice()
function appendChat(c) {
  if (c.kind !== 'say') return;
  const el = $('#log'); if (!el) return;
  const follow = el.scrollHeight - el.clientHeight - el.scrollTop <= 16;
  el.querySelector('.empty')?.remove();
  const av = c.av ? `<img src="${esc(c.av)}" alt="">` : esc(c.ab);
  el.insertAdjacentHTML('beforeend', `<div class="msg${c.mine ? ' mine' : ''}"><span class="av${c.av ? ' pic' : ''}" style="--c:${c.c}">${av}</span>`
    + `<div class="mb"><b>${esc(c.lab)}</b><div class="bub">${c.text ? `<span>${esc(c.text)}</span>` : ''}${c.stk ? `<img class="stk" src="${esc(c.stk)}" alt="表情包">` : ''}</div></div></div>`);
  if (el.childElementCount > 300) el.firstElementChild.remove();
  if (follow) el.scrollTop = el.scrollHeight;
}
// 牌桌上方的小提示条：几秒后自己消失，也可以点 × 关掉
function notice(text, ms = 8000) {
  const box = $('#notices'); if (!box) return;
  const n = document.createElement('div');
  n.className = 'notice';
  n.innerHTML = `<span>${esc(text)}</span><button type="button" aria-label="关掉这条提示">×</button>`;
  n.querySelector('button').addEventListener('click', () => n.remove());
  box.append(n);
  while (box.childElementCount > 3) box.firstElementChild.remove();
  if (ms) setTimeout(() => n.remove(), ms);
}
function render() { renderSeats(); }

// ---------- 点击 ----------
document.addEventListener('click', e => {
  if (ovKind && !e.target.closest('#ov')) return;
  if ((paused || aborting) && e.target.closest('#mebody')) return;
  const tab = e.target.closest('[data-tab]');
  if (tab) return showTab(tab.dataset.tab);
  const tile = e.target.closest('#me button.tile');
  if (tile && pending && pending.kind === 'turn') {
    const i = +tile.dataset.i;
    if (sel === i) return resolveHuman({ type: 'discard', tile: +tile.dataset.t });
    sel = i; sfx('tick'); return renderHand();
  }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'setup') return showSetup();
  if (a === 'sfxdemo') {
    const lv = $('#sfxIn') ? $('#sfxIn').value : sfxLevel();
    if (lv === 'off') return;
    SFX.setLevel(lv); SFX.unlock();
    return SFX.demo([['shuffle', 50], ['draw', 1750], ['discard', 2100], ['peng', 2700], ['gang', 3500], ['hu', 4500]]);
  }
  if (a === 'gochar') { charSel = b.dataset.char || charSel; return showTab('chars'); }
  if (a === 'pickchar') { charSel = b.dataset.char; return renderCharsPage(); }
  if (a === 'newchar') return newChar();
  if (a === 'savechar') return saveCharMeta();
  if (a === 'delchar') return deleteChar();
  if (a === 'slotup') { upSlot = b.dataset.slot; $('#fileIn').value = ''; return $('#fileIn').click(); }
  if (a === 'slotdel') return removeSlot(b.dataset.slot);
  if (a === 'atlas') { upSlot = 'atlas'; $('#fileIn').value = ''; return $('#fileIn').click(); }
  if (a === 'result') { if (huShow) return huShow.finish(); return lastResult && showResult(lastResult); }
  if (a === 'pause') { paused = !paused; return renderSeats(); }
  if (a === 'restart') return askRestart();
  if (a === 'restarttop') { showTab('table'); return askRestart(); }   // 右上角的「重开」：在别的页也能点
  if (a === 'hu') return resolveHuman({ type: 'hu' });
  if (a === 'angang' || a === 'bugang') return resolveHuman({ type: a, tile: +b.dataset.t });
  if (a === 'discard' && sel >= 0) return resolveHuman({ type: 'discard', tile: selTile() });
  if (a === 'hint' && pending) {
    const t = BOT.hint(game, 0);
    const btn = [...document.querySelectorAll('#me button.tile')].reverse().find(x => +x.dataset.t === t);
    if (btn) { sel = +btn.dataset.i; renderHand(); setStatus('电脑建议打 ' + tName(t) + '（再点一次就打出）'); }
    return;
  }
  if (a.startsWith('r-')) return resolveHuman({ type: a.slice(2) });
  if (a === 'add') return showEditor(null);
  if (a === 'edit') return showEditor(b.dataset.id);
  if (a === 'del') return deleteOpponent(b.dataset.id);
  if (a === 'saveProxy') return saveProxy();
});
$('#talk').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('#talkIn').value.trim(); if (!v) return;
  $('#talkIn').value = '';
  if (!HUMAN()) { pushChat(-1, v, 'say', { lab: '观众（你）', ai: '观众 ' + playerName(), c: '#8a8f86', ab: '观', av: '', mine: true }); onUserChat(v, 'audience'); return; }
  say(0, v); onUserChat(v, 'player');
});
$('#btnRules').addEventListener('click', showRules);
// 右下角的开关按钮：文字固定，前面的小圆点绿＝开、灰＝关
function syncToggle(sel, on, name) {
  const b = $(sel); if (!b) return;
  b.textContent = name; b.setAttribute('aria-pressed', on ? 'true' : 'false');
  b.title = `${name}：${on ? '开' : '关'}（点一下${on ? '关掉' : '打开'}）`;
}
function syncSfxBtn() { syncToggle('#btnSfx', sfxLevel() !== 'off', '音效'); }
function syncBgmBtn() {
  syncToggle('#btnBgm', bgmLevel() !== 'off', '音乐');
  const b = $('#btnBgm');
  if (b && typeof BGM !== 'undefined') b.title += ` · 现在放的是「${BGM.styles[BGM.style]}」，开局设置里能换`;
}
let lastBgmLevel = 'mid';
$('#btnBgm').addEventListener('click', () => {
  if (bgmLevel() === 'off') CFG.table.bgm = lastBgmLevel;
  else { lastBgmLevel = bgmLevel(); CFG.table.bgm = 'off'; }
  saveCfg(); applyBgm();
});
let lastSfxLevel = 'mid';
$('#btnSfx').addEventListener('click', () => {
  if (sfxLevel() === 'off') CFG.table.sfx = lastSfxLevel;
  else { lastSfxLevel = sfxLevel(); CFG.table.sfx = 'off'; }
  saveCfg(); applySfx();
  if (sfxLevel() !== 'off') { SFX.unlock(); setTimeout(() => sfx('discard'), 60); }
});
function syncVoiceBtn() { syncToggle('#btnVoice', !!(CFG && CFG.table.voice), '朗读'); }
$('#btnVoice').addEventListener('click', () => {
  CFG.table.voice = !CFG.table.voice; saveCfg(); syncVoiceBtn();
  if (!CFG.table.voice && window.speechSynthesis) speechSynthesis.cancel();
});

function showTab(t) {
  for (const b of document.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === t);
  $('#tableView').hidden = t !== 'table';
  $('#rosterView').hidden = t !== 'roster';
  $('#charsView').hidden = t !== 'chars';
  if (t === 'roster') renderRoster();
  if (t === 'chars') renderCharsPage();
  if (t === 'table') queueFit(true);
}

// ---------- 弹层 ----------
let ovKind = null;
function openOv(kind, html, cls = '') { ovKind = kind; $('#ovCard').className = 'card' + (cls ? ' ' + cls : ''); $('#ovCard').innerHTML = html; $('#ov').hidden = false; const f = $('#ovCard [autofocus]'); if (f) f.focus(); }
function closeOv() { applySfx(); applyBgm(); closeOvRaw(); }
function closeOvRaw() {
  if (ovKind === 'edit') { editorDrafts.clear(); $('#eKey').value = ''; }
  ovKind = null; $('#ov').hidden = true;
}
$('#ov').addEventListener('click', async e => {
  if (e.target.id === 'ov') { if (ovKind !== 'manual') closeOv(); return; }
  const b = e.target.closest('[data-ov]'); if (!b) return;
  const a = b.dataset.ov;
  if (a === 'close') closeOv();
  if (a === 'go') return goFromSetup();
  if (a === 'restart') return restartRound(false);
  if (a === 'restartsetup') return restartRound(true);
  if (a === 'next') return startRound();
  if (a === 'roster') { closeOv(); showTab('roster'); }
  if (a === 'charpreview') { closeOv(); charSel = b.dataset.char; showTab('chars'); }
  if (a === 'reset') { game.scores = [0, 0, 0, 0]; game.dealer = 0; game.roundNo = 0; lastResult = null; saveScores(); render(); showSetup(); }
  if (a === 'mcopy') {
    const ta = $('#mPrompt');
    try { await navigator.clipboard.writeText(ta.value); } catch (err) { ta.select(); document.execCommand('copy'); }
    $('#mCopied').textContent = '已复制，去网页版 AI 里粘贴吧。';
  }
  if (a === 'msubmit' && manualPending) { const v = $('#mReply').value.trim(); if (!v) return; const p = manualPending; manualPending = null; closeOv(); p.res(v); }
  if (a === 'mbot' && manualPending) { const p = manualPending; manualPending = null; closeOv(); p.rej(new Error('skip')); }
  if (a === 'mrestart' && manualPending && confirm('放弃这局，回到开局设置？比分会恢复到本局开始前。')) return restartRound(true);
  if (a === 'esave') return saveEditor();
  if (a === 'etest') return testEditor();
  if (a === 'emodels') return fetchModels();
});
$('#ov').addEventListener('change', e => {
  if (e.target.id === 'eKind') { resetEditorRequests(); syncEditorKind(); }
  if (e.target.id === 'ePlat') {
    const p = PLATFORMS[e.target.value];
    resetEditorRequests();
    // 密钥和接口地址一起切换，防止把上一个平台的密钥发给新平台。
    const key = $('#eKey');
    editorDrafts.set(key.dataset.platform, { key: key.value, base: $('#eBase').value, model: $('#eModel').value, proxy: $('#eProxy').checked });
    key.dataset.platform = e.target.value;
    const draft = editorDrafts.get(e.target.value) || p;
    key.value = draft.key || '';
    $('#eBase').value = draft.base; $('#eModel').value = draft.model; $('#eProxy').checked = draft.proxy;
    $('#eKeyUrl').innerHTML = p.keyUrl ? `去这里申请 Key：<a href="${p.keyUrl}" target="_blank" rel="noopener">${p.keyUrl}</a>` : '';
    if (!$('#eName').value.trim()) $('#eName').value = p.label.replace(/（.*$/, '');
  }
  if (e.target.id === 'eCli') syncEditorKind();
  if (e.target.matches('#setupForm select[data-seat]')) {   // 换了人：性格换成她的推荐性格
    const st = $(`#setupForm select[data-style="${e.target.dataset.seat}"]`);
    if (st) st.value = recStyle(e.target.value);
  }
  if (e.target.matches('#setupForm select')) setupHints();
  // 改了马上能听到；取消的话 closeOv() 会恢复
  if (e.target.id === 'bgmIn' && typeof BGM !== 'undefined') { BGM.setLevel(e.target.value); BGM.start(); }
  if (e.target.id === 'bgmStyleIn' && typeof BGM !== 'undefined') {
    const v = e.target.value;
    BGM.setStyle(v === 'random' ? pick(Object.keys(BGM.styles).filter(k => k !== BGM.style)) : v);
    if ($('#bgmIn').value !== 'off') { BGM.setLevel($('#bgmIn').value); BGM.start(); }
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && ovKind && !['manual', 'setup'].includes(ovKind)) closeOv(); });

// ---------- 开局设置 ----------
// 座位下拉框分组列出来：接 API / 命令行的（对手名册里的）、内置程序的（每个有立绘的 AI 娘都列一个，不花钱）
const builtinLooks = () => Object.values(CHARS).filter(c => c.id !== 'computer' && c.files.portrait);
function seatOptions(s, cur) {
  const opt = ([v, t]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`;
  const api = CFG.opponents.map(o => [o.id, `${o.name}（${KIND_TEXT[o.kind]}）`]);
  const local = [...builtinLooks().map(c => ['bot:' + c.id, `${c.title}（内置程序）`]), ['bot', '随机一个 AI 娘（内置程序）']];
  // 座位上的对手或立绘被删除后，不能让浏览器自动选中第一个付费模型。
  if (!(s === 0 && cur === 'me') && ![...api, ...local].some(([v]) => v === cur)) cur = 'bot';
  return (s === 0 ? opt(['me', '我自己上桌']) : '')
    + (api.length ? `<optgroup label="接 API / 命令行：用模型本人，要 Key 或会员额度">${api.map(opt).join('')}</optgroup>` : '')
    + `<optgroup label="内置程序：不花钱、不联网，电脑自己打">${local.map(opt).join('')}</optgroup>`;
}
function oppHint(id) {
  if (id === 'me') return '你自己打。选一个 AI 坐这里，就变成观战。';
  if (id === 'bot') return '内置程序自己打，不调用任何 AI，不花钱；随机穿一个没上桌的 AI 娘。';
  if (String(id).startsWith('bot:')) { const c = CHARS[id.slice(4)]; return `${c ? c.title : ''}的样子，内置程序自己打，不调用任何 AI，不花钱。`; }
  const o = CFG.opponents.find(x => x.id === id); if (!o) return '';
  if (o.kind === 'cli') {
    const tool = CLIS[o.cli];
    if (!tool) return '命令行设置需要更新，请到对手名册重新选择。';
    return CLI[o.cli] ? `用 ${o.cli} 命令行（已安装），每手大约要等 5–30 秒。` : `电脑上还没装 ${o.cli}：${tool.install}`;
  }
  if (o.kind === 'manual') return '轮到它时会弹窗，让你去网页版复制粘贴。';
  if (!o.key && o.platform !== 'ollama' && o.platform !== 'custom') return '还没填 API Key，去「对手名册」里填。';
  return 'API · ' + o.model;
}
function setupHints() {
  for (const sel of document.querySelectorAll('#setupForm select[data-seat]')) {
    const row = sel.closest('label'), st = row.querySelector('select[data-style]'), bot = isBotSeat(sel.value);
    st.hidden = !bot;
    let h = oppHint(sel.value);
    if (bot) { const S = STYLES[st.value]; h += `性格「${S.name}」：${S.desc}${sel.value !== 'bot' && st.value === recStyle(sel.value) ? '（推荐给她的）' : ''}。`; }
    row.querySelector('.hint').textContent = h;
  }
}
const styleOptions = cur => Object.entries(STYLES).map(([k, v]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(v.name)}</option>`).join('');
function showSetup() {
  refreshCli();   // 刚装好命令行的话，下一局就能用上
  const t = CFG.table;
  const cont = game && game.roundNo > 0;
  const preview = Object.values(CHARS).find(c => ACTION_SLOTS.some(([k]) => c.files['portrait-' + k]));
  openOv('setup', `<h2>${cont ? '下一局' : '开一桌'}</h2>
    ${configIssue ? `<p class="warn">${esc(configIssue)} 目前可临时用内置程序玩，设置不会保存。</p>` : ''}
    <p class="lead">四个座位各选一位。南家选「我自己」就是你上桌，选 AI 就是看 AI 们打。</p>
    <label class="inline">你的名字 <input id="nameIn" maxlength="12" placeholder="玩家（AI 们会这样叫你，可以不填）" value="${esc(String(t.playerName || '').trim())}"></label>
    <div id="setupForm" class="setup">${[0, 2, 1, 3].map(s => `<label><span class="pos">${s === 0 ? '南家（底下）' : POS[s]}</span><span class="pick"><select data-seat="${s}">${seatOptions(s, t.seats[s])}</select><select data-style="${s}" aria-label="性格">${styleOptions(seatStyle(s))}</select></span><span class="hint"></span></label>`).join('')}</div>
    <label class="chk"><input type="checkbox" id="godIn"${t.god ? ' checked' : ''}> 上帝视角：看所有人的牌（观战用）</label>
    <label class="chk"><input type="checkbox" id="cmtIn"${t.comments !== false ? ' checked' : ''}> 每局结束让 AI 说一句感言（多调用一次）</label>
    <label class="inline">她们闲聊 <select id="chatIn">${[['off', '少：只在出牌时偶尔说一句'], ['some', '适中（推荐）：隔几手聊一句，冷场会找话'], ['lots', '话痨：聊得更勤（更费额度）']].map(([v, x]) => `<option value="${v}"${(t.chat || 'some') === v ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" id="voiceIn"${t.voice ? ' checked' : ''}> 让她们出声（用浏览器自带的中文朗读，碰、杠、胡时还会喊出来）</label>
    <label class="inline">打牌音效 <select id="sfxIn">${[['off', '关'], ['low', '小声'], ['mid', '正常'], ['high', '大声']].map(([v, x]) => `<option value="${v}"${sfxLevel() === v ? ' selected' : ''}>${x}</option>`).join('')}</select><button class="act ghost mini" type="button" data-act="sfxdemo">试听</button></label>
    <label class="inline">背景音乐 <select id="bgmIn">${[['off', '关'], ['low', '小声'], ['mid', '正常'], ['high', '大声']].map(([v, x]) => `<option value="${v}"${bgmLevel() === v ? ' selected' : ''}>${x}</option>`).join('')}</select>
      <select id="bgmStyleIn" aria-label="曲子">${[...Object.entries(typeof BGM !== 'undefined' ? BGM.styles : { guzheng: '古筝小曲' }), ['random', '每局随机换']].map(([v, x]) => `<option value="${v}"${bgmStyle() === v ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="inline">内置程序难度 <select id="levelIn">${[['normal', '一般：照着牌效打，不太会防守'], ['expert', '高手：会看谁快听牌了、及时防守，抢杠分']].map(([v, x]) => `<option value="${v}"${botLevel() === v ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="inline">电脑出牌节奏 <select id="paceIn">${Object.entries(PACES).map(([k, v]) => `<option value="${k}"${paceKey() === k ? ' selected' : ''}>${v.label}</option>`).join('')}</select></label>
    ${cont ? `<p class="note">比分：${[0, 1, 2, 3].map(i => esc(label(i)) + ' ' + game.scores[i]).join('，')}。换了座位上的人，比分会重新算。</p>` : ''}
    ${running ? '<p class="warn">这一局还没打完。想现在换人，点右上角的「重开」→「换人再开」。</p>' : ''}
    <div class="btns"><button class="act go" data-ov="go" autofocus${running ? ' disabled' : ''}>${cont ? '开始第 ' + (game.roundNo + 1) + ' 局' : '开局'}</button><button class="act ghost" data-ov="roster">对手名册</button>${preview ? `<button class="act ghost" data-ov="charpreview" data-char="${esc(preview.id)}">预览角色动作</button>` : ''}${cont ? '<button class="act ghost" data-ov="reset">比分清零</button>' : ''}${game && game.roundNo ? '<button class="act ghost" data-ov="close">先看看牌桌</button>' : ''}</div>`);
  setupHints();
}
async function goFromSetup() {
  if (running) return;
  const seats = [0, 1, 2, 3].map(s => $(`#setupForm select[data-seat="${s}"]`).value);
  CFG.table.styles = [0, 1, 2, 3].map(s => $(`#setupForm select[data-style="${s}"]`).value);
  CFG.table.playerName = $('#nameIn').value.trim().slice(0, 12);
  CFG.table.seats = seats; CFG.table.god = $('#godIn').checked; CFG.table.comments = $('#cmtIn').checked; CFG.table.pace = $('#paceIn').value; CFG.table.level = $('#levelIn').value; delete CFG.table.speed;
  CFG.table.chat = $('#chatIn').value; CFG.table.voice = $('#voiceIn').checked; syncVoiceBtn();
  CFG.table.sfx = $('#sfxIn').value; applySfx();
  CFG.table.bgm = $('#bgmIn').value; CFG.table.bgmStyle = $('#bgmStyleIn').value; applyBgm();
  saveCfg();
  return startRound();
}
// ---------- 胡牌喜报（12-06）：胡了先在牌桌上弹一张红金「喜报」，点一下（或 8 秒后）再看结算 ----------
// 和德州的高光卡不一样的地方：卡片从赢家座位飞出来；手牌一张张翻开（副露、手牌、胡的那张分开放）；
// 番型用楷体大字「晕开」；最后盖一个红印章（咚一声、卡片一震）；×4 以上的大牌或你自己胡才有彩虹边和红金纸屑。
let huShow = null;
function closeHuShow() {
  if (!huShow) return;
  huShow.timers.forEach(clearTimeout); cancelAnimationFrame(huShow.raf);
  removeEventListener('resize', huShow.place);
  huShow.el.remove(); huShow = null;
}
function showHuShow(res, done) {
  closeHuShow();
  const w = res.winner, p = game.players[w], si = seatInfo[w], zimo = res.from == null;
  const human = si.kind === 'human', big = human || res.fan.mult >= 4;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const names = res.fan.list.map(f => f.replace(/\s*×\d+$/, ''));
  const fanText = names.filter(n => n !== '平胡').join(' · ') || '平胡';
  const tag = human ? '高光时刻' : res.fan.mult >= 4 ? '大牌 ×' + res.fan.mult : zimo ? '自摸' : '胡牌';
  const av = si.char ? fileURL(si.char, 'avatar') || fileURL(si.char, 'portrait') : '';
  const gain = res.deltas[w];
  const payers = [0, 1, 2, 3].filter(i => i !== w && res.deltas[i] < 0);
  let i = 0;
  const t = x => x == null ? `<span class="tile back" style="--i:${i++}"></span>` : tileHTML(x, '', 'span', `style="--i:${i++}"`);
  const melds = p.melds.map(m => `<span class="meld">${meldTiles(m, true).map(t).join('')}</span>`).join('');
  const hand = `<span class="meld">${handWithoutWinner(p, res.tile).map(t).join('')}</span>`;
  const win = `<span class="hs-win" data-l="${zimo ? '自摸' : '胡'}">${t(res.tile)}</span>`;
  const bits = big ? `<div class="hs-bits" aria-hidden="true">${Array.from({ length: 30 }, () => {
    const c = ['#ff4b3a', '#f2c24a', '#ffe7a3', '#d8261c', '#ff9f43'][Math.random() * 5 | 0];
    return `<i style="--x:${(Math.random() * 100).toFixed(1)}%;--dx:${(Math.random() * 120 - 60).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;--d:${(2.2 + Math.random() * 1.6).toFixed(2)}s;--t:${(1.8 + Math.random() * 0.8).toFixed(2)}s;--c:${c}"></i>`;
  }).join('')}</div>` : '';
  const el = document.createElement('div');
  el.className = 'hu-show'; el.tabIndex = 0;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `${label(w)}${zimo ? '自摸' : '胡了'}：${fanText}，+${gain}`);
  el.innerHTML = `<div class="hs-card${big ? ' big' : ''}">${big ? '<i class="hs-edge"></i>' : ''}${bits}
    <span class="hs-tag">${esc(tag)}</span>
    <div class="hs-who">${av ? `<img class="hs-av" src="${av}" alt="">` : `<span class="hs-av dot" style="--c:${si.c}">${esc(si.ab)}</span>`}
      <div><div class="hs-name">${esc(label(w))}</div><div class="hs-sub">${zimo ? '自摸 · 三家都付' : esc(label(res.from)) + ' 点炮'}</div></div></div>
    <div class="hs-fan"><span class="hs-fan-t">${esc(fanText)}</span>${res.fan.mult > 1 ? `<b class="hs-mult">×${res.fan.mult}</b>` : ''}</div>
    <div class="hs-tiles">${melds}${hand}${win}</div>
    <div class="hs-score">+<span>${still ? gain : 0}</span></div>
    <div class="hs-pay">${payers.map(j => `<span><i class="dot sm" style="--c:${seatInfo[j].c}">${esc(seatInfo[j].ab)}</i>${esc(label(j))}<b>${res.deltas[j]}</b></span>`).join('')}</div>
    <div class="hs-seal" aria-hidden="true">${zimo ? '自摸' : '胡'}</div>
    <div class="hs-hint">点一下看结算</div></div>`;
  $('#tableView').appendChild(el);
  const card = el.querySelector('.hs-card');
  const place = () => {
    const sc = $('.scene').getBoundingClientRect();
    Object.assign(el.style, { left: sc.left + 'px', top: sc.top + 'px', width: sc.width + 'px', height: sc.height + 'px' });
    // 卡片从赢家座位飞出来：起点 = 她的座位中心 - 牌桌中心
    const src = $('#c' + w), r = (src && !src.hidden && src.offsetParent ? src : $('#me')).getBoundingClientRect();
    card.style.setProperty('--fx', Math.round(r.left + r.width / 2 - (sc.left + sc.width / 2)) + 'px');
    card.style.setProperty('--fy', Math.round(r.top + r.height / 2 - (sc.top + sc.height / 2)) + 'px');
  };
  place(); addEventListener('resize', place);
  const finish = () => { if (!huShow || huShow.el !== el) return; closeHuShow(); done(); };
  huShow = { el, place, finish, timers: [], raf: 0 };
  el.addEventListener('click', finish);
  el.addEventListener('keydown', e => { if (['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); finish(); } });
  el.focus({ preventScroll: true });
  if (!still) {
    // 分数从 0 数到 +N
    huShow.timers.push(setTimeout(() => {
      const num = el.querySelector('.hs-score span'), t0 = performance.now();
      const step = now => {
        const k = Math.min(1, (now - t0) / 700);
        num.textContent = Math.round(gain * (1 - Math.pow(1 - k, 3)));
        if (k < 1 && huShow && huShow.el === el) huShow.raf = requestAnimationFrame(step);
      };
      huShow.raf = requestAnimationFrame(step);
    }, 1300));
    // 盖章：咚一声，卡片震一下
    huShow.timers.push(setTimeout(() => { sfx('seal'); card.classList.add('thud'); }, 1900));
  }
  huShow.timers.push(setTimeout(finish, 8000));
}
function showResult(res) {
  let title, body = '';
  let poseLayout, poseTiles;
  if (res.type === 'hu') {
    const w = res.winner, p = game.players[w];
    title = res.from == null ? `${label(w)} 自摸！` : `${label(w)} 胡了，${label(res.from)} 点炮`;
    const h = handWithoutWinner(p, res.tile);
    const action = res.from == null ? 'zimo' : 'hu';
    const pose = fileURL(seatInfo[w].char, portraitSlot(action));
    poseLayout = charOf(w)?.poseLayouts?.[action];
    poseTiles = winningPortraitTiles(p, res);
    const sticker = stickerURL(w, res.winSticker || 'hu', true);
    const art = pose || sticker ? `<div class="win-art">${pose ? `<div class="win-portrait"><img class="win-pose" src="${pose}" alt="${esc(label(w))}${res.from == null ? '自摸' : '胡牌'}"></div>` : ''}${sticker ? `<img class="win-sticker" src="${sticker}" alt="胡了表情包">` : ''}</div>` : '';
    body = `${art}<div class="win-hand">${p.melds.map(m => meldHTML(m, true)).join('')}<span class="meld">${h.map(t => tileHTML(t, 'sm')).join('')}</span><span class="meld">${tileHTML(res.tile, 'sm winner')}</span></div>
      <p class="fans">${res.fan.list.map(f => `<span>${f}</span>`).join('')}</p>`;
  } else title = '流局：牌摸完了，没人胡';
  const rows = [0, 1, 2, 3].map(i => {
    const d = res.deltas[i] + res.gang[i];
    return `<tr><td><span class="dot sm" style="--c:${seatInfo[i].c}">${esc(seatInfo[i].ab)}</span> ${esc(label(i))}</td><td class="num ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '+' : ''}${d}</td><td class="num">${game.scores[i]}</td></tr>`;
  }).join('');
  const rv = review.filter(r => r.think || r.act.startsWith('犯规'));
  const rvHTML = review.length ? `<details class="review"><summary>这局 AI 们是怎么想的（${rv.length} 条）</summary>${rv.length ? rv.map(r => `<p><span class="dot sm" style="--c:${seatInfo[r.s].c}">${esc(seatInfo[r.s].ab)}</span><b>${esc(r.act)}</b>${r.think ? '：' + esc(r.think) : ''}</p>`).join('') : '<p class="note">这局没有 AI 留下想法（内置程序只在防守、暗杠时写一句理由）。</p>'}</details>` : '';
  // 12-06 起「高光」挪到胡牌喜报（showHuShow）里，结算卡统一用普通卡片（全息卡的样式还留在 CSS 里）
  const holo = false;
  openOv('result', `${holo ? `<div class="holo-tag">${seatInfo[res.winner].kind === 'human' ? '高光时刻' : '大牌 ×' + res.fan.mult}</div>` : ''}<h2>${esc(title)}</h2>${body}
    <table class="tbl"><thead><tr><th>玩家</th><th class="num">本局（含杠分）</th><th class="num">总分</th></tr></thead><tbody>${rows}</tbody></table>
    <div id="cmt" class="cmt"></div>${rvHTML}
    <div class="btns"><button class="act go" data-ov="next" autofocus>下一局</button><button class="act ghost" data-ov="close">先看看牌桌</button><button class="act ghost" data-act="setup">换人 / 设置</button></div>`, holo ? 'holo' : '');
  const frame = $('#ovCard .win-portrait');
  if (frame) PortraitTiles.attach(frame, poseLayout, poseTiles);
}
async function aiComments(res) {
  if (CFG.table.comments === false) return;
  const desc = res.type === 'hu'
    ? (res.from == null ? `${nm(res.winner)} 自摸胡了（${res.fan.list.join('、')}）` : `${nm(res.winner)} 胡了，${nm(res.from)} 点的炮（${res.fan.list.join('、')}）`)
    : '流局了，牌摸完也没人胡';
  for (const s of [0, 1, 2, 3]) {
    const k = seatInfo[s].kind;
    if ((k !== 'api' && k !== 'cli') || down[s] || setupIssue(s)) continue;
    const scope = chatScope(s);
    const prompt = `${SYS(s)}\n\n这一局刚结束：${desc}。现在总分：${scoreStr(game)}。\n用一句 20 字以内的中文说说你此刻的心情，或者嘴炮一下。只回复这句话本身，不要引号。`;
    askSeat(s, prompt).then(t => {
      if (!currentChat(s, scope) || lastResult !== res) return;
      t = String(t || '').replace(/^["“'「]+|["”'」]+$/g, '').trim().slice(0, 40);
      if (!t) return;
      say(s, t, 5);
      const el = $('#cmt');
      if (el && ovKind === 'result') el.insertAdjacentHTML('beforeend', `<p><span class="dot sm" style="--c:${seatInfo[s].c}">${esc(seatInfo[s].ab)}</span>${esc(t)}</p>`);
    }).catch(() => {});
  }
}
function showRules() {
  openOv('rules', `<h2>推倒胡规则</h2>
    <ul class="rules"><li>136 张牌：万、条、筒各 1–9，加东南西北中发白，每种 4 张。</li>
    <li>不能吃，只能碰、杠。4 组面子（顺子或刻子）+ 1 对将就能胡，七对也算。</li>
    <li>点炮：放炮的人付分。自摸：另外三家各付分。</li>
    <li>番型（相乘）：平胡 ×1，七对 ×2，豪华七对 ×4，碰碰胡 ×2，清一色 / 字一色 ×4，杠上开花 ×2，海底捞月 ×2。</li>
    <li>杠分当场结算：明杠由放杠的人付 1，补杠三家各付 1，暗杠三家各付 2。</li>
    <li>一炮多响时，按出牌顺序离放炮者最近的一家胡。胡的人下局坐庄，流局庄家不变。</li>
    <li>AI 打了不合规则的牌，裁判会驳回，并用电脑 AI 替它出这一手，牌桌上方会弹提示。AI 连续 3 次没回应，这局剩下的牌由电脑代打。</li></ul>
    <div class="btns"><button class="act go" data-ov="close" autofocus>知道了</button></div>`);
}

// ---------- 对手名册 ----------
// 开局、音量、名册共用一个配置文件。按操作顺序保存，避免慢请求把新设置覆盖掉。
let configIssue = '', configWrites = Promise.resolve();
function saveCfg(change, msg) {
  configWrites = configWrites.then(async () => {
    const patch = change ? change() : {};
    let error = configIssue;
    if (!error) {
      try {
        const r = await api('/api/config', { ...CFG, ...patch });
        if (!r.ok) error = r.error || '保存失败，请重试。';
      } catch { error = '无法连接本地服务器，请检查启动窗口是否还开着。'; }
    }
    if (error) {
      if (msg) msg.textContent = '未保存。' + error;
      else if (!configIssue) notice('设置未保存。' + error);
      return false;
    }
    Object.assign(CFG, patch);
    return true;
  });
  return configWrites;
}
async function saveProxy() {
  const proxy = $('#proxyIn').value.trim(), msg = $('#proxyNote');
  msg.textContent = '正在保存…';
  if (await saveCfg(() => ({ proxy }), msg)) { forgetOffline(); msg.textContent = '已保存。'; }
}
async function deleteOpponent(id) {
  const o = CFG.opponents.find(x => x.id === id);
  if (!o || !confirm(`删除「${o.name}」？`)) return;
  if (!await saveCfg(() => ({ opponents: CFG.opponents.filter(x => x.id !== id) }), $('#proxyNote'))) return;
  seatInfo.forEach((si, s) => { if (si.opp?.id === id) down[s] = true; });
  renderRoster(); render();
}
function oppSummary(o) {
  if (o.kind === 'cli') return `订阅命令行 · ${o.cli}${o.model ? ' · ' + o.model : ''}`;
  if (o.kind === 'manual') return '手动转述（网页版 AI，复制粘贴）';
  return `API · ${PLATFORMS[o.platform] ? PLATFORMS[o.platform].label : '自定义'} · ${o.model || '没填模型'}`;
}
function oppState(o) {
  if (o.kind === 'cli') return CLI[o.cli] ? ['ok', '命令已安装'] : ['bad', '电脑上没找到 ' + o.cli];
  if (o.kind === 'manual') return ['ok', '随时可用'];
  if (!o.key && !['ollama', 'custom'].includes(o.platform)) return ['bad', '还没填 Key'];
  return ['ok', 'Key 已填'];
}
function renderRoster() {
  const cards = CFG.opponents.map(o => {
    const [st, tx] = oppState(o);
    const cid = o.char && CHARS[o.char] ? o.char : autoChar(o.name), thumb = fileURL(cid, 'avatar') || fileURL(cid, 'portrait');
    return `<article class="opp"><div class="who">${thumb ? `<img class="thumb" src="${thumb}" alt="">` : `<span class="dot" style="--c:${colorFor(o.name, 0)}">${esc(abbr(o.name))}</span>`}<b>${esc(o.name)}</b><span class="state ${st}">${tx}</span></div>
      <p>${esc(oppSummary(o))}</p><p class="note">角色：${cid ? esc(CHARS[cid].title) : '没配（显示空位）'}</p>${o.persona ? `<p class="note">人设：${esc(o.persona)}</p>` : ''}
      <div class="btns"><button class="act" data-act="edit" data-id="${esc(o.id)}">编辑</button><button class="act ghost" data-act="del" data-id="${esc(o.id)}">删除</button></div></article>`;
  }).join('');
  $('#rosterView').innerHTML = `<div class="rhead"><h2>对手名册</h2><button class="act go" data-act="add">添加对手</button></div>
    <div class="panel"><label class="inline">代理地址 <input id="proxyIn" value="${esc(CFG.proxy || '')}" placeholder="http://127.0.0.1:7890" spellcheck="false"></label><button class="act" data-act="saveProxy">保存</button>
      <p class="note" id="proxyNote">国外模型（GPT、Claude、Gemini、OpenRouter）要先打开代理软件（Clash 等），再在这里填它的地址；7890 是 Clash 的常见端口，以你的软件设置为准。国内模型不用勾「走代理」。</p></div>
    <div class="panel"><b>订阅命令行</b>（不用 API Key，直接用你的会员额度）：${Object.keys(CLIS).map(k => `<span class="state ${CLI[k] ? 'ok' : 'bad'}">${k} ${CLI[k] ? '已安装' : '没装'}</span>`).join(' ')}
      <p class="note">需要先装 Node.js（https://nodejs.org/）。Codex：${CLIS.codex.install}。Claude Code：${CLIS.claude.install}。Gemini CLI：${CLIS.gemini.install}。装好后重启 start.bat。</p></div>
    <div class="opps">${cards}</div>`;
}
let editing = null, editorRequest = 0;
const editorDrafts = new Map();
function resetEditorRequests() {
  editorRequest++;
  $('#eModels').innerHTML = '';
  $('#eMsg').textContent = '';
}
function showEditor(id) {
  const o = id ? CFG.opponents.find(x => x.id === id) : { id: '', name: '', kind: 'api', platform: 'deepseek', base: PLATFORMS.deepseek.base, key: '', model: PLATFORMS.deepseek.model, proxy: false, cli: 'codex', args: '', persona: '' };
  editing = id || null;
  const plat = Object.hasOwn(PLATFORMS, o.platform) ? o.platform : o.platform ? 'custom' : 'deepseek';
  editorDrafts.clear(); editorRequest++;
  openOv('edit', `<h2>${id ? '编辑对手' : '添加对手'}</h2>
    <form id="eForm" class="form" onsubmit="return false">
    <label>名字<input id="eName" value="${esc(o.name)}" placeholder="比如 GPT、Claude、DeepSeek"></label>
    <label>上桌方式<select id="eKind">${[['api', 'API（按量付费）'], ['cli', '订阅命令行（用你的会员，不用 Key）'], ['manual', '手动转述（网页版 AI，复制粘贴）']].map(([v, t]) => `<option value="${v}"${o.kind === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <div data-k="api">
      <label>平台<select id="ePlat">${Object.entries(PLATFORMS).map(([k, p]) => `<option value="${k}"${plat === k ? ' selected' : ''}>${p.label}</option>`).join('')}</select></label>
      <p class="note" id="eKeyUrl">${PLATFORMS[plat].keyUrl ? `去这里申请 Key：<a href="${PLATFORMS[plat].keyUrl}" target="_blank" rel="noopener">${PLATFORMS[plat].keyUrl}</a>` : ''}</p>
      <label>接口地址<input id="eBase" value="${esc(o.base || '')}" spellcheck="false"></label>
      <label>API Key<input id="eKey" data-platform="${plat}" type="password" value="${esc(o.key || '')}" autocomplete="off" placeholder="sk-..."></label>
      <label>模型名<span class="pair"><input id="eModel" list="eModels" value="${esc(o.model || '')}" spellcheck="false"><button class="act ghost" data-ov="emodels" type="button">获取模型列表</button></span></label>
      <datalist id="eModels"></datalist>
    </div>
    <div data-k="cli">
      <label>命令<select id="eCli">${Object.entries(CLIS).map(([k, c]) => `<option value="${k}"${o.cli === k ? ' selected' : ''}>${c.label}</option>`).join('')}</select></label>
      <p class="note" id="eCliNote"></p>
      <label>模型（可空）<input id="eCliModel" value="${esc(o.kind === 'cli' ? o.model || '' : '')}" placeholder="留空 = 用命令行默认模型" spellcheck="false"></label>
      <label>额外参数（可空）<input id="eArgs" value="${esc(o.args || '')}" spellcheck="false"></label>
    </div>
    <div data-k="manual"><p class="note">轮到它时会弹出提示词，你复制到网页版 AI（ChatGPT、Gemini、豆包都行）里，再把回复贴回来。不花钱，但每一手都要手动，适合偶尔玩一下。</p></div>
    <label class="chk" data-k="api cli"><input type="checkbox" id="eProxy"${o.proxy ? ' checked' : ''}> 走代理（国外模型勾上）</label>
    <label>角色（立绘）<select id="eChar"><option value="">自动（按名字配）</option>${Object.values(CHARS).map(c => `<option value="${esc(c.id)}"${o.char === c.id ? ' selected' : ''}>${esc(c.title)}${c.files.portrait ? '' : '（还没立绘）'}</option>`).join('')}</select></label>
    <label>人设（可空）<textarea id="ePersona" rows="2" placeholder="空着就用角色自带的性格。比如：很激进，见对子就碰，爱嘲讽对手">${esc(o.persona || '')}</textarea></label>
    </form>
    <p class="note" id="eMsg"></p>
    <div class="btns"><button class="act ghost" data-ov="etest">测试连接</button><button class="act go" data-ov="esave">保存</button><button class="act ghost" data-ov="close">取消</button></div>`);
  syncEditorKind();
}
function syncEditorKind() {
  const k = $('#eKind').value;
  for (const el of document.querySelectorAll('#eForm [data-k]')) el.hidden = !el.dataset.k.split(' ').includes(k);
  const c = $('#eCli').value;
  $('#eCliNote').textContent = CLI[c] ? `已在电脑上找到 ${c}。第一次用前，先在命令行里单独运行一次 ${c} 登录。` : `电脑上还没装 ${c}。先装 Node.js，再运行：${CLIS[c].install}`;
}
function editorOpp() {
  const k = $('#eKind').value;
  const o = { id: editing || 'opp-' + Date.now().toString(36), name: $('#eName').value.trim() || '无名氏', kind: k, persona: $('#ePersona').value.trim(), proxy: $('#eProxy').checked, char: $('#eChar').value };
  if (k === 'api') Object.assign(o, { platform: $('#ePlat').value, base: $('#eBase').value.trim(), key: $('#eKey').value.trim(), model: $('#eModel').value.trim() });
  if (k === 'cli') Object.assign(o, { cli: $('#eCli').value, model: $('#eCliModel').value.trim(), args: $('#eArgs').value.trim() });
  return o;
}
async function saveEditor() {
  const o = editorOpp(), msg = $('#eMsg'), button = $('[data-ov="esave"]');
  button.disabled = true; editorRequest++; msg.textContent = '正在保存…';
  const saved = await saveCfg(() => {
    const opponents = CFG.opponents.slice(), i = opponents.findIndex(x => x.id === o.id);
    if (i >= 0) opponents[i] = o; else opponents.push(o);
    return { opponents };
  }, msg);
  button.disabled = false;
  if (!saved) return;
  forgetOffline(); refreshCli();
  if (ovKind === 'edit' && $('#eMsg') === msg) closeOv();
  renderRoster();
}
async function testEditor() {
  const o = editorOpp(), request = ++editorRequest;
  if (o.kind === 'manual') { $('#eMsg').textContent = '手动转述不需要测试。'; return; }
  $('#eMsg').textContent = '正在问它…（命令行方式可能要等十几秒）';
  const t0 = Date.now();
  try {
    const r = await api('/api/ask', { opp: o, prompt: '这是连接测试。请只回复两个字：在呢' });
    if (request !== editorRequest || ovKind !== 'edit') return;
    $('#eMsg').textContent = r.ok ? `✓ 连上了（${((Date.now() - t0) / 1000).toFixed(1)} 秒）。它说：${String(r.text).trim().slice(0, 60)}` : '✗ ' + r.error;
  } catch (e) { if (request === editorRequest && ovKind === 'edit') $('#eMsg').textContent = '✗ 本地服务器没响应：黑窗口是不是关了？'; }
}
async function fetchModels() {
  const o = editorOpp(), request = ++editorRequest;
  $('#eMsg').textContent = '正在获取模型列表…';
  const r = await api('/api/models', { opp: o }).catch(() => ({ ok: false, error: '本地服务器没响应：黑窗口是不是关了？' }));
  if (request !== editorRequest || ovKind !== 'edit') return;
  if (!r.ok) { $('#eMsg').textContent = '✗ ' + r.error; return; }
  $('#eModels').innerHTML = r.models.map(m => `<option value="${esc(m)}">`).join('');
  $('#eMsg').textContent = `找到 ${r.models.length} 个模型。点「模型名」输入框，从下拉里挑一个（也可以直接打字搜）。`;
}

// ---------- 角色素材页 ----------
let charSel = '', upSlot = '';
function slotCard(cid, slot, title, hint, wide) {
  const url = fileURL(cid, slot);
  return `<div class="slot${wide ? ' tall' : ''}${url ? ' has' : ''}" data-drop="${esc(slot)}">
    <button class="sthumb" type="button" data-act="slotup" data-slot="${esc(slot)}" title="上传或拖进来">${url ? `<img src="${url}" alt="">` : '<span>＋</span>'}</button>
    <b>${esc(title)}</b><small>${esc(hint)}</small>
    ${url ? `<button class="act ghost mini" type="button" data-act="slotdel" data-slot="${esc(slot)}">删掉</button>` : ''}</div>`;
}
function actionPreview(c) {
  const moves = ACTION_SLOTS.filter(([k]) => c.files[portraitSlot(k)]);
  if (!moves.length) return '';
  const faces = [['think', '思考'], ['talk', '说话'], ['blink', '眨眼']].filter(([k]) => c.files[portraitSlot(k)]);
  const choices = c.files.portrait ? [['idle', '平常'], ...moves, ...faces] : moves;
  const [first, title] = choices[0];
  return `<h3>动作预览</h3><div class="panel pose-preview">
    <div id="actionFrame" class="pose-stage" role="img" aria-label="${esc(title)}">${portraitFrame(c.id, first)}</div>
    <label class="inline">牌桌动作 <select id="actionChoice" data-char="${esc(c.id)}">${choices.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
  </div>`;
}
const DEMO_HAND = [0, 1, 2, 3, 4, 5, 6, 7, 8, 27, 27, 27, 31];
const DEMO_TILES = {
  draw: { faces: [null] },
  discard: { faces: [20] },
  peng: { faces: [28, 28, 28] },
  gang: { faces: [13, 13, 13, 13] },
  hu: { groups: [DEMO_HAND, [31]], winAtEnd: true },
  zimo: { faces: [31], groups: [DEMO_HAND], winInHand: true },
};
function paintPreviewTiles(root, cid, action) {
  const frame = root.querySelector('.pimg');
  if (frame) PortraitTiles.attach(frame, CHARS[cid]?.poseLayouts?.[action], DEMO_TILES[action]);
}
function renderCharsPage() {
  const list = Object.values(CHARS);
  if (!charSel || !CHARS[charSel]) charSel = list.length ? list[0].id : '';
  const cards = list.map(c => {
    const thumb = fileURL(c.id, 'avatar') || fileURL(c.id, 'portrait');
    // 分三类数：立绘和表情 8 张、麻将动作图 6 张、表情包 12 张 + 胜利动图 1 张（GIF 或 PNG 有一个就算有）
    const nP = PORTRAIT_SLOTS.filter(([k]) => c.files[k]).length, nA = ACTION_SLOTS.filter(([k]) => c.files['portrait-' + k]).length;
    const stk = [...STICKERS.map(([k]) => k), VICTORY_STICKER], nS = stk.filter(k => c.files['stickers/' + k]).length;
    const part = (name, n, all) => `<span class="${n < all ? 'lack' : ''}">${name} ${n}/${all}</span>`;
    return `<button type="button" class="ccard${c.id === charSel ? ' on' : ''}" data-act="pickchar" data-char="${esc(c.id)}">${thumb ? `<img src="${thumb}" alt="">` : '<span class="ph-mini">空</span>'}<b>${esc(c.title)}</b><small>${part('立绘', nP, PORTRAIT_SLOTS.length)}<br>${part('动作', nA, ACTION_SLOTS.length)}<br>${part('表情包', nS, stk.length)}</small></button>`;
  }).join('');
  const c = CHARS[charSel];
  const ed = !c ? '<p class="note">还没有角色，点「新建角色」。</p>' : `
    <div class="panel cform">
      <label class="inline">名字 <input id="cTitle" value="${esc(c.title)}"></label>
      <label class="inline">署名 <input id="cCredit" value="${esc(c.credit)}" placeholder="原作者 / 授权协议（只记在角色资料里，牌桌上不显示）"></label>
      <label class="inline wide">性格 <input id="cPersona" value="${esc(c.persona)}" placeholder="比如：活泼好奇、爱用比喻"></label>
      <div class="btns"><button class="act go" type="button" data-act="savechar">保存</button><button class="act ghost" type="button" data-act="delchar">删除这个角色</button></div>
      <p class="note">文件夹：web/assets/characters/${esc(c.id)}/　·　性格会告诉 AI，让她照着说话；名册里的「人设」会覆盖它。</p>
    </div>
    ${actionPreview(c)}
    <label class="chk"><input type="checkbox" id="rmWhite" checked> 上传时自动去掉白底（GIF 动图会保留原样）</label>
    <label class="chk"><input type="checkbox" id="alignIn" checked> 上传立绘、表情、动作图时，自动对齐到这个角色原来的立绘（尺寸、头顶位置、人物大小都一样，换表情时人物不会跳）</label>
    <h3>立绘和表情差分</h3>
    <p class="note">先上传「立绘」，再上传差分。差分必须和立绘同样大小、同样位置，切换表情时人物才不会跳。缺哪张就一直用立绘。</p>
    <div class="slots">${PORTRAIT_SLOTS.map(([k, t, h]) => slotCard(c.id, k, t, h, true)).join('')}</div>
    <details class="pose-slots"><summary>麻将动作素材（可选）</summary>
    <div class="slots">${ACTION_SLOTS.map(([k, t, h]) => slotCard(c.id, 'portrait-' + k, t, h, true)).join('')}</div></details>
    <h3>群聊头像</h3>
    <div class="slots">${slotCard(c.id, 'avatar', '头像', '正方形，名册和聊天里用')}</div>
    <h3>表情包（12 个）</h3><p class="note">点单个格子可上传 PNG 或 GIF 动图。</p>
    <div class="panel"><b>一次导入整张图集：</b><label class="inline">行 <input id="atR" type="number" min="1" max="6" value="3"></label><label class="inline">列 <input id="atC" type="number" min="1" max="6" value="4"></label><button class="act" type="button" data-act="atlas">选择图集图片</button>
      <p class="note">按从左到右、从上到下的顺序切开，依次放进下面 12 个格子。</p></div>
    <div class="slots">${STICKERS.map(([k, t, w]) => slotCard(c.id, 'stickers/' + k, t, `「${w}」 · ${k}`)).join('')}</div>
    <h3>胜利表情</h3><div class="slots">${slotCard(c.id, 'stickers/' + VICTORY_STICKER, '胡了！', '胡牌或自摸时与原有的「胡了！」随机显示一张')}</div>`;
  $('#charsView').innerHTML = `<div class="rhead"><h2>角色素材</h2><button class="act go" type="button" data-act="newchar">新建角色</button></div>
    <p class="note">画好后点格子上传，或者直接拖进格子。德州扑克的立绘、表情差分和头像可以直接复制，表情包按下面的格子编号存放。画图提示词在文件夹里的《提示词.md》。</p>
    <div class="clist">${cards}</div><div id="charEd">${ed}</div><p class="note" id="charMsg"></p>`;
  const choice = $('#actionChoice');
  if (choice) paintPreviewTiles($('#actionFrame'), choice.dataset.char, choice.value);
}
$('#charsView').addEventListener('change', e => {
  if (e.target.id !== 'actionChoice') return;
  const choice = e.target, cid = choice.dataset.char, action = choice.value;
  const frame = $('#actionFrame');
  const title = choice.selectedOptions[0].textContent;
  swapFrame(frame, portraitFrame(cid, action), ready => {
    paintPreviewTiles(ready, cid, action);
    frame.setAttribute('aria-label', title);
  });
});
const charMsg = t => { const el = $('#charMsg'); if (el) el.textContent = t; };
async function afterCharChange(r) {
  if (!r.ok) { charMsg('✗ ' + r.error); return false; }
  setChars(r.chars);
  renderCharsPage();
  if (!running && game) { buildSeats(); }
  warmPortraits();
  for (const k of [0, 1, 2, 3]) { const el = $('#c' + k); if (el) el.dataset.key = ''; }
  render();
  return true;
}
async function saveCharMeta() {
  const r = await api('/api/char/meta', { id: charSel, title: $('#cTitle').value.trim() || charSel, credit: $('#cCredit').value.trim(), persona: $('#cPersona').value.trim() });
  if (await afterCharChange(r)) charMsg('已保存。');
}
async function newChar() {
  const id = 'c' + Date.now().toString(36);
  const r = await api('/api/char/meta', { id, title: '新角色', credit: '', persona: '' });
  charSel = id; if (await afterCharChange(r)) charMsg('新建好了：改个名字，再上传立绘。想让某个 AI 用它，去「对手名册」编辑那个 AI，选这个角色。');
}
async function deleteChar() {
  if (!confirm(`删除角色「${CHARS[charSel].title}」和它的所有图片？`)) return;
  const r = await api('/api/char/delete', { id: charSel }); charSel = '';
  await afterCharChange(r);
}
async function removeSlot(slot) { await afterCharChange(await api('/api/char/remove', { id: charSel, slot })); }

// 图片处理：去白底（从边缘往里抠）、裁掉四周空白、缩小
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('图片读不出来')); i.src = src; });
function toCanvas(img, sx, sy, sw, sh, maxSide) {
  const k = Math.min(1, maxSide / Math.max(sw, sh)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
  c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}
function removeWhite(c) {
  const w = c.width, h = c.height, ctx = c.getContext('2d'), d = ctx.getImageData(0, 0, w, h), px = d.data;
  const seen = new Uint8Array(w * h), stack = new Int32Array(w * h); let sp = 0;
  const push = p => { if (!seen[p]) { seen[p] = 1; stack[sp++] = p; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  const isBg = i => px[i + 3] < 20 || (px[i] > 232 && px[i + 1] > 232 && px[i + 2] > 232);
  const gone = new Uint8Array(w * h);
  while (sp) {
    const p = stack[--sp], i = p * 4;
    if (!isBg(i)) continue;
    px[i + 3] = 0; gone[p] = 1;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) push(p - 1); if (x < w - 1) push(p + 1); if (y > 0) push(p - w); if (y < h - 1) push(p + w);
  }
  for (let p = 0; p < w * h; p++) {   // 边缘柔化：挨着被抠掉区域的浅色像素变半透明
    if (gone[p]) continue;
    const x = p % w, y = (p / w) | 0;
    if (!((x > 0 && gone[p - 1]) || (x < w - 1 && gone[p + 1]) || (y > 0 && gone[p - w]) || (y < h - 1 && gone[p + w]))) continue;
    const i = p * 4, avg = (px[i] + px[i + 1] + px[i + 2]) / 3;
    if (avg > 200) px[i + 3] = Math.round(px[i + 3] * Math.max(0, (255 - avg) / 55));
  }
  ctx.putImageData(d, 0, 0);
}
function cropAlpha(c, pad) {
  const w = c.width, h = c.height, px = c.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return c;
  const m = Math.round(Math.max(x1 - x0, y1 - y0) * pad);
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}
// ---------- 上传立绘 / 表情 / 动作图时，自动对齐到这个角色原来的立绘 ----------
// 内置立绘是把 1024×1536 的画面顶部裁掉 384 像素（1024×1152）。GPT 新画的图还是 1024×1536，直接放进去，
// 换到这张时人物会变小、往下掉。这里在两张图上找同样的参照：头顶（这一行的人物轮廓第一次宽到画面的 15%，
// 不会被举起的手、猫耳、呆毛带偏）、头的左右中心、头顶到人物最下面的高度，然后缩放、平移，输出成和原立绘一样的尺寸。
// 这个角色还没有任何立绘时，拿别的角色的立绘当参照，新角色坐在桌边就和大家一样大。
function figureBox(c) {
  const w = c.width, h = c.height, px = c.getContext('2d').getImageData(0, 0, w, h).data;
  const run = y => {   // 这一行里最长的一段不透明像素
    let best = 0, b0 = 0, cur = 0, c0 = 0;
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] > 40) { if (!cur) c0 = x; cur++; if (cur > best) { best = cur; b0 = c0; } } else cur = 0;
    }
    return [best, b0];
  };
  let solid = 0;
  for (let i = 3; i < px.length; i += 4 * 7) if (px[i] > 40) solid++;
  if (solid / (px.length / 28) > 0.97) return null;            // 整张都不透明（没去掉背景）：找不到人物轮廓
  let top = -1, bottom = -1;
  for (let y = 0; y < h; y++) if (run(y)[0] >= w * 0.15) { top = y; break; }
  for (let y = h - 1; y >= 0; y--) if (run(y)[0] >= w * 0.05) { bottom = y; break; }
  if (top < 0 || bottom - top < h * 0.25) return null;
  let sx = 0, n = 0;                                           // 头的左右中心：头顶往下一小段的平均
  for (let y = top; y < Math.min(bottom, top + Math.round((bottom - top) * 0.06)); y++) { const [len, x0] = run(y); sx += x0 + len / 2; n++; }
  return { top, bottom, cx: sx / Math.max(1, n) };
}
async function refPortrait(cid, slot) {   // 参照：这个角色的立绘 → 她别的差分 → 别的角色的立绘
  const keys = ['portrait', ...PORTRAIT_SLOTS.map(([k]) => k), ...ACTION_SLOTS.map(([k]) => 'portrait-' + k)];
  const mine = CHARS[cid] ? keys.filter(k => CHARS[cid].files[k]) : [];
  const tries = mine.length ? [[cid, mine[0]]] : Object.values(CHARS).filter(c => c.id !== cid && c.files.portrait).map(c => [c.id, 'portrait']);
  for (const [c, k] of tries.slice(0, 3)) {
    try { return { img: await loadImg(fileURL(c, k)), own: c === cid }; } catch (e) { /* 读不出来就试下一个 */ }
  }
  return null;
}
async function alignToRef(cv, cid, slot) {
  const ref = await refPortrait(cid, slot);
  if (!ref) return { cv, note: '' };
  const rc = toCanvas(ref.img, 0, 0, ref.img.naturalWidth, ref.img.naturalHeight, 4096);
  const W = rc.width, H = rc.height, R = figureBox(rc), N = figureBox(cv);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const ctx = out.getContext('2d'); ctx.imageSmoothingQuality = 'high';
  let s = R && N ? (R.bottom - R.top) / (N.bottom - N.top) : 0;
  if (R && N && s > 0.6 && s < 1.6) {
    ctx.drawImage(cv, R.cx - N.cx * s, R.top - N.top * s, cv.width * s, cv.height * s);
    return { cv: out, note: ref.own ? '已自动对齐到原立绘的大小和位置' : '已按别的角色的立绘对齐大小' };
  }
  s = W / cv.width;                                            // 找不到轮廓：按宽度缩放、底边对齐，多出来的顶部裁掉
  ctx.drawImage(cv, 0, H - cv.height * s, W, cv.height * s);
  return { cv: out, note: '没认出人物轮廓，按底边对齐裁成了原立绘的尺寸' };
}
async function processAndUpload(file, slot) {
  const cid = charSel;
  const gif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
  if (gif && slot.startsWith('stickers/')) {
    try {
      charMsg('正在上传动图…');
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('图片读不出来'));
        reader.readAsDataURL(new Blob([file], { type: 'image/gif' }));
      });
      if (await afterCharChange(await api('/api/char/upload', { id: cid, slot, data }))) charMsg('动图传好了。');
    } catch (e) { charMsg('✗ ' + (e.message || e)); }
    return;
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url), rm = !$('#rmWhite') || $('#rmWhite').checked;
    if (slot === 'atlas') {
      const size = (id, fallback) => Math.max(1, Math.min(6, Math.floor(+$(id).value || fallback)));
      const R = size('#atR', 3), C = size('#atC', 4);
      const cw = img.naturalWidth / C, chh = img.naturalHeight / R;
      let n = 0, lastUpload;
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        if (n >= STICKERS.length) break;
        let cv = toCanvas(img, c * cw, r * chh, cw, chh, 1024);
        if (rm) removeWhite(cv);
        cv = cropAlpha(cv, 0.04); cv = toCanvas(cv, 0, 0, cv.width, cv.height, 512);
        charMsg(`正在切第 ${n + 1} 个表情包…`);
        const res = await api('/api/char/upload', { id: cid, slot: 'stickers/' + STICKERS[n][0], data: cv.toDataURL('image/png') });
        if (!res.ok) {
          if (lastUpload) await afterCharChange(lastUpload);
          charMsg(`已导入 ${n} 个表情包，第 ${n + 1} 个失败。${res.error}`); return;
        }
        lastUpload = res;
        n++;
      }
      if (lastUpload && await afterCharChange(lastUpload)) charMsg(`导入了 ${n} 个表情包。哪个切歪了，就单独点那个格子重新上传。`);
      return;
    }
    const isPortrait = slot.startsWith('portrait');
    let cv = toCanvas(img, 0, 0, img.naturalWidth, img.naturalHeight, isPortrait ? 1536 : 1024), note = '';
    if (rm) removeWhite(cv);
    if (!isPortrait) { cv = cropAlpha(cv, 0.04); cv = toCanvas(cv, 0, 0, cv.width, cv.height, 512); }
    else if (!$('#alignIn') || $('#alignIn').checked) { charMsg('正在对齐到原立绘…'); ({ cv, note } = await alignToRef(cv, cid, slot)); }
    charMsg('正在上传…');
    const res = await api('/api/char/upload', { id: cid, slot, data: cv.toDataURL('image/png') });
    if (await afterCharChange(res)) charMsg(note ? `传好了，${note}。` : '传好了。');
  } catch (e) { charMsg('✗ ' + (e.message || e)); }
  finally { URL.revokeObjectURL(url); }
}
$('#fileIn').addEventListener('change', e => { const f = e.target.files[0]; if (f && upSlot) processAndUpload(f, upSlot); });
document.addEventListener('dragover', e => { if (e.target.closest('[data-drop]')) { e.preventDefault(); e.target.closest('[data-drop]').classList.add('over'); } });
document.addEventListener('dragleave', e => { const d = e.target.closest('[data-drop]'); if (d) d.classList.remove('over'); });
document.addEventListener('drop', e => {
  const d = e.target.closest('[data-drop]'); if (!d) return;
  e.preventDefault(); d.classList.remove('over');
  const f = e.dataTransfer.files[0]; if (f && /^image\//.test(f.type)) processAndUpload(f, d.dataset.drop);
});

// ---------- 手牌聚光灯、全息卡跟着鼠标 ----------
// 聚光灯：鼠标在你的手牌上移动时，一团暖光跟着走（位置用百分比，牌桌缩放了也对得上）
$('#me').addEventListener('pointermove', e => {
  const hand = e.target.closest && e.target.closest('#me .hand');
  const me = $('#me');
  if (!hand) { me.classList.remove('lit'); return; }
  const r = hand.getBoundingClientRect();
  me.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
  me.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  me.classList.add('lit');
});
$('#me').addEventListener('pointerleave', () => $('#me').classList.remove('lit'));
// 全息卡：跟着鼠标轻轻倾斜，反光的位置也跟着变
$('#ov').addEventListener('pointermove', e => {
  const card = $('#ovCard');
  if (!card.classList.contains('holo') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  card.style.setProperty('--ry', ((x - 0.5) * 8).toFixed(2) + 'deg');
  card.style.setProperty('--rx', ((0.5 - y) * 6).toFixed(2) + 'deg');
  card.style.setProperty('--hx', (x * 100).toFixed(1) + '%');
  card.style.setProperty('--hy', (y * 100).toFixed(1) + '%');
});

// ---------- 启动 ----------
function startupConfig(raw) {
  const cfg = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const saved = Array.isArray(cfg.opponents) ? cfg.opponents : [];
  const opponents = saved.filter(o => o && typeof o.id === 'string' && o.id)
    .map(o => ({
      ...o,
      name: typeof o.name === 'string' && o.name.trim() ? o.name.trim() : o.id,
      kind: Object.prototype.hasOwnProperty.call(KIND_TEXT, o.kind) ? o.kind : 'bot',
    }));
  const stored = cfg.table && typeof cfg.table === 'object' && !Array.isArray(cfg.table) ? cfg.table : {};
  const wanted = Array.isArray(stored.seats) ? stored.seats : ['me', 'bot', 'bot', 'bot'];
  const seats = Array.from({ length: 4 }, (_, i) => {
    const id = wanted[i];
    if (i === 0 && (id === 'me' || id == null)) return 'me';
    return opponents.some(o => o.id === id) || (typeof id === 'string' && /^bot:[\w-]+$/.test(id)) ? id : 'bot';
  });
  const level = LEVELS[stored.level] ? stored.level : 'normal';
  const styles = Array.from({ length: 4 }, (_, i) => Array.isArray(stored.styles) && STYLES[stored.styles[i]] ? stored.styles[i] : '');
  return { ...cfg, opponents, table: { god: false, pace: 'human', comments: true, ...stored, seats, level, styles } };
}
async function startupJSON(path, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const reply = await fetch(path, { cache: 'no-store', signal: controller.signal });
    if (path === '/api/config' && !reply.ok) {
      const r = await reply.json();
      if (r.error) { configIssue = r.error; return {}; }
    }
    if (!reply.ok) throw new Error(path + ' ' + reply.status);
    return await reply.json();
  } finally { clearTimeout(timer); }
}
(async () => {
  if (location.protocol === 'file:') return;
  if (typeof PortraitTiles === 'undefined') {
    mahjongStartup.fail('游戏文件加载失败', '请重新解压完整包，并从游戏文件夹里的 start.bat 启动。');
    return;
  }
  let config, assets;
  try {
    [config, assets, CLI] = await Promise.all([
      startupJSON('/api/config', 6000),
      startupJSON('/api/chars', 6000),
      startupJSON('/api/cli', 2500).catch(() => ({})),
    ]);
  } catch {
    mahjongStartup.fail('连不上本地牌桌', '请双击游戏文件夹里的 start.bat，再打开黑窗口里显示的地址。');
    return;
  }
  try {
    CFG = startupConfig(config);
    CLI = CLI && typeof CLI === 'object' ? CLI : {};
    setChars(assets.chars);
    buildSeats(); buildScene(); newGame(); render(); syncVoiceBtn(); applySfx(); applyBgm(); showSetup();
    mahjongStartup.ready(); queueFit(true);
  } catch (e) {
    closeOv();
    console.error('本地牌桌初始化失败', e);
    mahjongStartup.fail('牌桌初始化失败', '请先点重新连接。若仍打不开，请重新解压完整包后运行 start.bat。');
  }
})();
}
