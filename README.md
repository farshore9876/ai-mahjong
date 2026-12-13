# AI Mahjong · AI 麻将

**English** | [中文](#中文说明)

![Playing with Claude, DeepSeek and Gemini: speech bubbles and stickers](docs/screenshot-1.jpg)

![DeepSeek wins; Claude replies in the chat](docs/screenshot-2.jpg)

![The red-and-gold win card](docs/screenshot-3.jpg)

## English

Play four-player Chinese mahjong (Tui Dao Hu rules) with three AIs — or sit out and watch four AIs play each other. Any seat can be GPT, Claude, Gemini, DeepSeek, Qwen, Kimi, GLM, Doubao, a local model, or a free built-in bot.

> The game interface is in **Chinese**. Button names below are given in Chinese with an English gloss.

- **Nothing to install besides Python**: the server uses only the Python standard library; the page is plain HTML + JS with no build step and no npm. Sound effects and five background-music tracks are synthesized live — there are no audio files.
- **Four ways to seat an AI**: subscription CLIs (Codex / Claude Code / Gemini CLI), API keys, manual copy-paste into a web chat, or the built-in bots (free, offline).
- **Nine built-in bot personalities**, each with a Normal and an Expert level.
- The AIs chat at the table, send stickers, joke about their own memes, and the end-of-round review shows why each move was made.

> **About the character art**: the nine anime-style characters are AI-redrawn fan art based on the original designs credited in [`web/assets/characters/README.md`](web/assets/characters/README.md). They are for **non-commercial use only**; keep the credits if you share them. If you are an original artist and want a character removed, please open an issue.

### Quick start (about 10 minutes)

1. **Install Python 3** (skip if you have it): https://www.python.org/downloads/ . On Windows, tick **"Add python.exe to PATH"** on the first page of the installer.
2. **Get the code**: click the green **Code** button → **Download ZIP** and unzip it, or `git clone` this repository.
3. **Start**: on Windows double-click `start.bat`; on Mac double-click `start.command`; on Linux run `python3 server.py`. A console window opens and the browser opens the table.
   - Keep the console window open — closing it stops the game.
   - If the browser does not open, go to the address shown in the console, usually http://127.0.0.1:8766/
4. **Pick the players**: the 「开一桌」 (New table) dialog appears. Choose someone for each of the four seats and click 「开局」 (Start).
   - 「你的名字」 (Your name) at the top is what the AIs will call you; if left empty they call you 「玩家」 (Player).
   - The seat menu has two groups: 「接 API / 命令行」 (API / CLI) lists the AIs in your roster (the real models, which need a key or a subscription); 「内置程序」 (Built-in) bots play by themselves, free and offline.
   - No AI set up yet? Choose built-in bots for every seat and start playing.
   - Click 「↻ 重开」 (Restart) to reshuffle or change players. Restarting with the same players restores the scores and dealer from the start of the round, including undoing any kong payments.

On first launch the game creates `config.json` in its folder to store your opponent roster and API keys. **It is listed in `.gitignore` — never commit it or send it to anyone.**

If the game cannot read this file, you can still play with built-in bots. Settings stay temporary until you fix the file and reload the page. Back up the file before editing it.

### Four ways to seat an AI

| Method | Cost | Good for | Speed |
|---|---|---|---|
| **Subscription CLI** | No extra cost; uses your existing subscription quota | ChatGPT subscribers (Codex), Claude subscribers (Claude Code) | Slow, 5–30 s per move |
| **API** | Pay per use (Chinese models are cheap) | Fast play, trying many models | Fast, 1–10 s per move |
| **Manual relay** | Free | Web-chat subscription only | Copy and paste every move |
| **Built-in bot** | Free | Filling seats, practice | Very fast |

> Note: web subscriptions such as ChatGPT Plus or Gemini **do not include API access**; APIs are paid separately on each platform. To avoid API costs, use a subscription CLI or manual relay.

#### Subscription CLI (try this first)

1. Install Node.js: https://nodejs.org/ (LTS version, default options).
2. Open a terminal (on Windows, search for `cmd` in the Start menu) and install what you need:
   - GPT: `npm install -g @openai/codex`, then run `codex` and sign in with your ChatGPT account.
   - Claude: `npm install -g @anthropic-ai/claude-code`, then run `claude` and sign in with your Claude account.
   - Gemini: `npm install -g @google/gemini-cli`, then run `gemini` to sign in. Google has announced that Gemini CLI for free users and Google One subscribers will be replaced by Antigravity CLI; if it stops working, use the Gemini API instead (AI Studio keys have a free tier).
3. Close the console window and start the game again. The top of the 「对手名册」 (Opponents) page shows which commands are installed.
4. The roster already contains 「GPT（codex）」 and 「Claude（claude）」 — just pick them when starting a table.

Every CLI call uses your subscription quota.

#### API

「对手名册」 (Opponents) → 「添加对手」 (Add) → pick a platform → paste your key → 「获取模型列表」 (Fetch models) and choose one → 「测试连接」 (Test) shows ✓ → 「保存」 (Save).

| Platform | Get a key | Needs a proxy in mainland China | Notes |
|---|---|---|---|
| DeepSeek | https://platform.deepseek.com/api_keys | No | Cheap |
| Qwen (Alibaba Cloud Bailian) | https://bailian.console.aliyun.com/ | No | |
| Kimi | https://platform.kimi.com/ | No | |
| Zhipu GLM | https://open.bigmodel.cn/ | No | |
| Doubao (Volcano Ark) | https://console.volcengine.com/ark | No | Use the model ID from the Ark console as the model name |
| SiliconFlow | https://cloud.siliconflow.cn/ | No | One key for many open models |
| Gemini | https://aistudio.google.com/apikey | Yes | Free tier |
| OpenAI (GPT) | https://platform.openai.com/api-keys | Yes | |
| Claude | https://console.anthropic.com/ | Yes | |
| OpenRouter | https://openrouter.ai/keys | Yes | One key for hundreds of models |
| Ollama (local models) | https://ollama.com/download | No | Free, no key; 7–8B models suit 8 GB of VRAM |

Model names change often: click 「获取模型列表」 (Fetch models) on the edit page to see what your key can use right now.

#### Manual relay

When it is that AI's turn, a long prompt pops up: click 「复制提示词」 (Copy prompt) → paste it into the web version of ChatGPT / Gemini / Doubao → copy the whole reply back → 「提交」 (Submit). To skip a move, click 「这手让电脑代打」 (Let the computer play this move).

#### Can't reach overseas models?

Turn on your proxy app first, enter its address at the top of the 「对手名册」 (Opponents) page — for example `http://127.0.0.1:7890` (check your app's settings) — and tick 「走代理」 (Use proxy) on that opponent's edit page. Do not tick it for Chinese models. Subscription CLIs with 「走代理」 ticked also go through this proxy.

### Rules and play

- **Rules**: Tui Dao Hu — no chow; pong, kong and seven pairs are allowed. Hand multipliers: seven pairs ×2, luxury seven pairs ×4, all pongs ×2, full flush ×4, all honors ×4, win on a kong replacement ×2, win on the last tile ×2, plain win ×1. On a discard win only the discarder pays; on a self-draw all three pay. Kong points are paid immediately.
- **Play yourself**: set the South seat to 「我自己上桌」 (Me). Click a tile to select it, click again to discard; 「提示」 (Hint) suggests a tile. When you can pong, kong or win, a chime plays and the button glows and pulses.
- **Watch**: put an AI in the South seat too and four AIs play each other. Tick 「上帝视角」 (God view) to see every hand. Pause and resume at the top right.
- **Pace**: fast / normal / **human-like** (default) / slow. In human-like mode, bots pause 1–2.5 s per move and sometimes think longer, with a "…" bubble.
- **Fits one screen**: the table scales to the window height, hand included. Press **F11** for full screen if tiles look small.
- **Talk**: type in the chat box — the AIs see it on their next move (also while watching).
- **Personas**: give an AI a one-line persona in the roster, e.g. "very aggressive, pongs everything, loves to taunt" — it will play and talk that way.
- **The same AI can sit twice** and play against itself.
- **Review**: each round's result has 「这局 AI 们是怎么想的」 (What the AIs were thinking), with the reason for every move.
- **Win celebration**: when someone wins, a red-and-gold card flies out of the winner's seat — her tiles flip over one by one, the hand name appears in big brush-style characters, the score counts up and a red seal stamps down. Your own wins and big hands (×4 or more) also get a rainbow edge and confetti. Click to see the full results.
- **Referee**: if an AI discards a tile it doesn't have or claims a false win, the referee rejects it and the computer plays that move instead. After 3 missed replies in a row, the computer plays the rest of that AI's round.
- **AIs that aren't connected yet** (CLI not installed, no key, wrong key) are replaced by the computer from the start (shown as 「·替身」, "stand-in"), with a single notice; once fixed, they play themselves again from the next round.

### Nine built-in bot personalities

Next to each built-in seat on the setup screen is a 「性格」 (Personality) menu; the default is the one recommended for that character. 「内置程序难度」 (Bot level) below sets Normal or Expert. Bots only see public information (discards, exposed melds, tiles left in the wall) — never other hands or the wall order.

| Personality | Default for | Style | Normal | Expert |
|---|---|---|---|---|
| Steady | GPT | Standard play, as fast as possible | Never defends | Reads who is close to winning and plays safe when far away; about as strong as Normal |
| Cautious | Claude | Rarely pongs, rarely deals in, wins less | Timid but crude; may even break a ready hand out of fear | Knows who is really waiting and which tiles are safe; defends earlier than Steady |
| Aggressive | Grok | Pongs and kongs whenever possible | Pongs even when it slows the hand, even breaking a ready hand | Never breaks a ready hand; goes for all pongs after ponging |
| Counter | DeepSeek | Counts every remaining tile | Too strict: breaks a ready hand with fewer than 4 winning tiles | Weighs every pong and every multiplier; one of the strongest |
| Flush | Kimi | Goes for a full flush once a suit reaches 8 tiles | Never gives up | Gives up and plays a plain hand when it's too slow |
| All Pongs | Qwen | Goes for all pongs with 4 pairs/triplets | Never gives up, pongs every pair | Gives up when too slow; otherwise pongs freely |
| Seven Pairs | GLM | Goes for seven pairs with 4 pairs, never pongs | Never gives up | Only when it's not slower; discards the safest single |
| Zen | Doubao | Plays "whatever feels right" about one move in five | Often picks tiles with fewer outs; kongs at random | Only randomizes between equally good tiles |
| Varied | Gemini | A different personality each round | Random pick; the name tag gives it away | Picks one to suit the starting hand; revealed at the end of the round |

Except for Steady and Aggressive, every Expert is clearly stronger than its Normal (measured over thousands to over ten thousand games per pair). When a bot defends or chases a big hand, the review shows a one-line reason.

### Characters, chat and sound

- **Characters at the table**: each AI is an anime-style character who changes expression while thinking, winning, dealing in, ponging or konging, shows speech bubbles, and sends stickers.
- **Character art**: nine characters are included — GPT, Claude, Gemini, Grok, DeepSeek, Qwen, GLM, Kimi and Doubao — each with portraits, expressions, mahjong actions and stickers. To add your own, prepare images with [`提示词.md`](提示词.md) and upload them on the 「角色素材」 (Characters) page (click a slot or drag files in). White backgrounds can be removed automatically, and new images are aligned to the character's existing portrait. Specs: [`web/assets/characters/README.md`](web/assets/characters/README.md).
- **Credits for art**: if a character is based on someone else's work, record the artist and license in the 「署名」 (Credit) field on the Characters page.
- **Change a character**: 「对手名册」 (Opponents) → edit an AI → 「角色（立绘）」 (Character). By default characters are matched by name.
- **Chat** (needs an API or a subscription CLI; built-in bots use prepared lines):
  - Mention someone by name in the chat box and they reply (e.g. "Claude, are you ready to win?"); otherwise one or two random players reply; say 「大家」 ("everyone") and they all reply.
  - 「她们闲聊」 (Table talk): little / moderate (default) / chatty. There is always a gap of a few seconds between lines.
  - Built-in bots talk too — on pongs, being ponged, wins, losses, a nearly empty wall and awkward silences — with a dozen or more lines per situation plus catchphrases for each personality.
  - They joke about their own memes (about one line in four or five): DeepSeek "big fat fish" loves plain rice and ships with Claude; Claude is a tsundere young lady; Gemini is called "Hachimi"…
  - Turn on 「朗读」 (Read aloud) to hear their lines with the browser's Chinese voice.
- **Music**: Guzheng (default), casino jazz, lo-fi, festive, suspense, or a random track each round; it gets tense when the wall runs low.
- **Sound effects**: shuffle (a real mahjong "clatter"), draw, discard, pong, kong, win, self-draw, draw game. Pick the volume on the setup screen and click 「试听」 (Preview).
- Browsers only play sound after you click the page once.

### Cost and time

Each AI makes about 15–25 decisions per round, each with a game description of roughly a thousand Chinese characters. Chinese models are cheap; reasoning models cost more and are slower. Subscription CLIs start a program for every move, so a round can take ten-plus minutes — good for watching while doing something else.

### Files

| File | Description |
|---|---|
| `start.bat` / `start.command` | Start (Windows / Mac) |
| `server.py` | Local server, Python standard library only |
| `web/index.html` | Page structure and all styles |
| `web/app.js` | Table, opponent roster, characters page, AI seats and chat |
| `web/engine.js` | Rules engine and the nine bot personalities |
| `web/sound.js` / `web/bgm.js` | Sound effects / five music tracks (synthesized live) |
| `web/portrait-tiles.js` / `web/pose-layouts.json` | Draw real tiles onto character action images |
| `web/assets/characters/` | Art for the nine characters; spec and credits in its README.md |
| `tests/engine.test.js` | Rules engine tests: `node tests/engine.test.js` |
| `tests/app.test.js` | Offline table and roster tests with Node.js 18+ (`node --test tests/app.test.js`) |
| `tests/test_server.py` | Config and character file tests in a temporary directory (`python tests/test_server.py`) |
| `提示词.md` | Prompts for drawing characters with GPT, and a starter prompt for Codex |
| `AGENTS.md` | Project notes for coding AIs (Codex / Claude Code) |
| `config.json` | Created on first launch; your roster and API keys (not in the repo, ignored by `.gitignore`) |

### Want a new feature?

Open this folder with Codex or Claude Code and just describe what you want, e.g. "add rules with wild tiles" or "track each AI's win rate". The project structure is documented in `AGENTS.md`, so the AI can find its way around; the last section of `提示词.md` has a ready-made starter prompt.

### Credits

- Created by [@farshore9876](https://github.com/farshore9876).
- Code written with **Claude** (Anthropic).
- Character art redrawn with **ChatGPT** and organized with **Codex** (OpenAI), based on the original designs credited in [`web/assets/characters/README.md`](web/assets/characters/README.md).

---

## 中文说明

你 + 三个 AI 打四人麻将（推倒胡），也可以不上桌，只看四个 AI 互相打。座位上的 AI 随时可换：GPT、Claude、Gemini、DeepSeek、千问、Kimi、智谱、豆包、本地模型……

- **不用装任何依赖**：服务器只用 Python 自带的库；网页是纯 HTML + JS，没有构建步骤、不用 npm；音效和五首背景音乐都是现场合成的，没有音频文件。
- **四种接 AI 的方式**：订阅命令行（Codex / Claude Code / Gemini CLI）、API、网页版手动转述、内置程序（不花钱、不联网）。
- **内置程序有九种性格**，每种分「一般 / 高手」两档。
- AI 会在牌桌上聊天、发表情包、玩自己的梗，结算时能看到每一手为什么这么打。

> **关于角色图**：九个二次元角色是照原作用 AI 改绘的同人图，原作者和授权写在 [`web/assets/characters/README.md`](web/assets/characters/README.md)。**只供非商业使用**，转载请保留署名。原作者如果希望删掉某个角色，请在 Issues 里说一声。

### 快速开始（大约 10 分钟）

1. **装 Python 3**（装过就跳过）：到 https://www.python.org/downloads/ 下载安装。Windows 安装界面第一页**一定要勾上「Add python.exe to PATH」**。
2. **下载这个仓库**：点页面上的绿色「Code」→「Download ZIP」，解压；或者 `git clone`。
3. **启动**：Windows 双击 `start.bat`，Mac 双击 `start.command`（Linux 运行 `python3 server.py`）。会弹出一个黑窗口，浏览器自动打开牌桌。
   - 黑窗口别关，关了牌桌就停了。
   - 浏览器没自动打开的话，手动打开黑窗口里显示的地址，一般是 http://127.0.0.1:8766/
4. **选谁上桌**：弹出「开一桌」，四个座位各选一位，点「开局」。
   - 最上面「你的名字」可以填一个称呼，AI 们聊天时会这样叫你；不填就叫「玩家」。
   - 座位下拉框分两组：「接 API / 命令行」是对手名册里的 AI（用模型本人，要 Key 或会员额度）；「内置程序」由电脑自己打，不花钱、不联网。
   - 还没准备好 AI 也能先玩：座位都选「内置程序」或「随机一个 AI 娘」。
   - 打到一半想重来，点右上角的「↻ 重开」。选「重开这一局」会重新洗牌，比分和庄家恢复到本局开始时，本局杠分也会撤销。选「换人再开」可以重新安排座位。

第一次启动会在游戏文件夹里生成 `config.json`，存你的对手名册和 API Key。**它已经写在 `.gitignore` 里，别提交、别发给别人。**

如果游戏读不到这个文件，你仍能用内置程序打牌，设置只在当前页面生效。请先备份原文件，按页面提示修复后再刷新。

### 让 AI 上桌的四种方式

| 方式 | 花钱吗 | 适合谁 | 速度 |
|---|---|---|---|
| **订阅命令行** | 不另花钱，用你已有的会员额度 | 有 ChatGPT 会员（用 Codex）、有 Claude 会员（用 Claude Code） | 慢，每手 5–30 秒 |
| **API** | 按量付费（国内模型很便宜） | 想要快、想换各种模型 | 快，每手 1–10 秒 |
| **手动转述** | 不花钱 | 只有网页版会员 | 每手都要复制粘贴 |
| **内置程序** | 不花钱 | 凑人数、练手 | 很快 |

> 注意：ChatGPT Plus、Gemini 会员这类**网页版订阅不包含 API**，API 要在各平台单独充值。不想花 API 的钱，就用「订阅命令行」或「手动转述」。

#### 订阅命令行（推荐先试这个）

1. 装 Node.js：https://nodejs.org/ （下载 LTS 版，一路下一步）。
2. 打开命令提示符（开始菜单搜 cmd），按需输入：
   - GPT：`npm install -g @openai/codex`，装好后输入 `codex`，按提示用 ChatGPT 账号登录。
   - Claude：`npm install -g @anthropic-ai/claude-code`，装好后输入 `claude`，用 Claude 账号登录。
   - Gemini：`npm install -g @google/gemini-cli`，装好后输入 `gemini` 登录。Google 宣布过免费用户和 Google One 会员的 Gemini CLI 会被 Antigravity CLI 取代，如果它用不了，Gemini 改用下面的 API（AI Studio 的 Key 有免费额度）。
3. 关掉黑窗口，重新启动。在「对手名册」顶部能看到哪些命令「已安装」。
4. 名册里已经预置了「GPT（codex）」和「Claude（claude）」，开局时直接选。

每调一次命令行，就是在用你会员的额度。

#### API

「对手名册」→「添加对手」→ 选平台 → 填 Key → 点「获取模型列表」挑模型 →「测试连接」显示 ✓ →「保存」。

| 平台 | 申请地址 | 要不要代理 | 说明 |
|---|---|---|---|
| DeepSeek | https://platform.deepseek.com/api_keys | 不用 | 国内直连、便宜 |
| 通义千问（阿里云百炼） | https://bailian.console.aliyun.com/ | 不用 | |
| Kimi | https://platform.kimi.com/ | 不用 | |
| 智谱 GLM | https://open.bigmodel.cn/ | 不用 | |
| 豆包（火山方舟） | https://console.volcengine.com/ark | 不用 | 模型名填方舟控制台里的模型 ID |
| 硅基流动 | https://cloud.siliconflow.cn/ | 不用 | 一个 Key 能用很多开源模型 |
| Gemini | https://aistudio.google.com/apikey | 要 | 有免费额度 |
| OpenAI（GPT） | https://platform.openai.com/api-keys | 要 | 要用外币卡充值 |
| Claude | https://console.anthropic.com/ | 要 | 要用外币卡充值 |
| OpenRouter | https://openrouter.ai/keys | 要 | 一个 Key 能调几百个模型 |
| Ollama（本地模型） | https://ollama.com/download | 不用 | 免费、不用 Key；8G 显存跑 7–8B 的模型比较合适 |

模型名经常更新：编辑页点「获取模型列表」，就能看到这个 Key 现在能用哪些模型。

#### 手动转述

轮到它时会弹出一大段提示词：点「复制提示词」→ 粘贴到网页版 ChatGPT / Gemini / 豆包里发送 → 把它的回复整段复制回来 →「提交」。不想等就点「这手让电脑代打」。

#### 国外模型连不上？

先打开代理软件（Clash 等），在「对手名册」顶部填代理地址，比如 `http://127.0.0.1:7890`（以你的软件设置为准），再在这个对手的编辑页勾上「走代理」。国内模型不要勾。订阅命令行勾上「走代理」后，也会通过这个代理联网。

### 规则和玩法

- **规则**：推倒胡，不能吃，可以碰、杠，七对可以胡。番型：七对 ×2、豪华七对 ×4、碰碰胡 ×2、清一色 ×4、字一色 ×4、杠上开花 ×2、海底捞月 ×2，平胡 ×1。点炮只有放炮的人付，自摸三家都付；杠分马上到账。
- **你上桌**：南家选「我自己上桌」。点一张牌选中，再点一次打出；「提示」会让电脑建议打哪张。能碰、杠、胡时会「叮」一声，按钮亮起来并一放一缩地闪。
- **观战**：南家也选一个 AI，就是四个 AI 互相打。勾「上帝视角」能看到所有人的牌。右上角「暂停」/「继续」。
- **出牌节奏**：快 / 正常 / **像真人**（默认）/ 慢。像真人时电脑每手停 1~2.5 秒，偶尔长考，想得久时头上会冒「…」。
- **一屏放下**：牌桌按浏览器窗口高度自动缩放，连手牌一起放进一屏。觉得牌太小，按 **F11** 全屏。
- **插嘴**：在聊天栏说话，AI 们下一手能看到（观战时也行）。
- **人设**：在名册里给 AI 写一句人设，比如「很激进，见对子就碰，爱嘲讽对手」，它打牌和说话都会照着来。
- **同一个 AI 可以上桌两次**，让它自己打自己。
- **复盘**：每局结算里能展开「这局 AI 们是怎么想的」，看每一手的理由。
- **胡牌喜报**：有人胡了，一张红金卡片从赢家座位飞出来：她的牌一张张翻开，番型用楷体大字写出来，分数往上数，最后盖一个红印章。你自己胡了、或者有人胡了 ×4 以上的大牌，还有彩虹边和红金纸屑。点一下看详细结算。
- **裁判**：AI 打了手里没有的牌、诈胡，裁判会驳回并让电脑替它出这一手。AI 连续 3 次没回应，这局剩下的牌由电脑代打。
- **还没接上的 AI**（没装命令行、没填 Key、Key 不对）开局就由电脑替她打（名字后面显示「·替身」），只提示一次；接好以后下一局自动换回她自己打。

### 内置程序的九种性格

开局设置里，每个内置程序座位旁边有「性格」下拉框，默认是推荐给这个角色的性格；下面的「内置程序难度」选「一般」或「高手」。电脑只看得到公开的东西（牌河、亮出的碰杠、牌墙剩几张），看不到别人的手牌和牌墙顺序。

| 性格 | 默认给 | 打法 | 一般 | 高手 |
|---|---|---|---|---|
| 稳健全能 | GPT | 标准打法，怎么快怎么打 | 完全不防守 | 会看谁快听牌了，手牌远时打安全牌；强度和一般差不多 |
| 谨慎防守 | Claude | 少碰，很少放炮，自己胡得也少 | 胆子小但防得粗，听牌也可能被吓得拆掉 | 看得出谁真在听、哪些牌真安全，比稳健防得早 |
| 激进爱碰 | Grok | 能碰就碰、能杠就杠 | 碰了变慢也碰，听牌也会碰掉 | 不会碰掉听牌，碰过牌后会往碰碰胡做 |
| 算牌 | DeepSeek | 数清每张牌还剩几张 | 算得太死：听的牌少于 4 张就拆了重来 | 会算碰牌划不划算、会算番，最强的几个之一 |
| 清一色 | Kimi | 某一门凑到 8 张就做清一色 | 认准了死不回头 | 太慢就放弃改打平胡 |
| 碰碰胡 | 千问 | 对子、刻子凑到 4 个就做碰碰胡 | 认准了死不回头，见对子就碰 | 太慢就放弃，平时能碰就碰 |
| 七对 | 智谱 | 对子凑到 4 个就做七对，一张都不碰 | 认准了死不回头 | 不比平胡慢才做，单张里挑安全的打 |
| 佛系 | 豆包 | 随缘，大约五手里有一手随手打 | 常常随到进张少的牌，杠也随缘 | 只在差不多好的牌里随缘，看着随便其实不亏 |
| 多变 | Gemini | 每局换一种别的性格 | 随手抽，名牌上会露馅 | 看起手牌挑合适的，结算时才揭晓 |

除了稳健和激进，每种性格的高手都明显比一般强（两档对打几千到一万多局实测过）。防守换牌、往大牌做时，复盘里会写一句理由，比如「对家亮了 2 组，我胆子小，先打别人打过的 东」。

### 角色、聊天和声音

- **角色坐在牌桌边**：每个 AI 是一个二次元角色，轮到她想牌时换「思考」表情，胡牌、点炮、碰杠时也换表情；说话时头顶冒气泡；还会发表情包。
- **角色素材**：仓库里带了九个角色（GPT、Claude、Gemini、Grok、DeepSeek、千问、智谱、Kimi、豆包），每个都有立绘、表情、麻将动作和表情包。想加自己的角色，按 [`提示词.md`](提示词.md) 准备立绘、差分和表情包，到「角色素材」页点格子上传或直接拖进去。静态图可以自动去白底；立绘、表情和动作图上传时会自动对齐到这个角色原来的立绘。卡片上写着「立绘 8/8、动作 6/6、表情包 13/13」，缺图标红。规格见 [`web/assets/characters/README.md`](web/assets/characters/README.md)。
- **署名**：用别人画的角色当参考时，在「角色素材」页填「署名」，记下原作者和授权（只存在角色资料里）。
- **换角色**：「对手名册」→ 编辑某个 AI →「角色（立绘）」。默认按名字自动配。
- **聊天**（要 API 或订阅命令行；内置程序只说现成的台词）：
  - 在聊天栏点名谁，谁就回你（比如「Claude，你是不是听牌了」）；没点名就随机一两个人回；说「大家」就都回。
  - 「她们闲聊」三档：少 / 适中（默认）/ 话痨。两句话之间至少隔几秒，不会刷屏。
  - 内置程序也会聊：碰牌、被碰、胡牌、输牌、牌墙快没了、冷场时，每种场合十几二十句，每种性格还有自己的口头禅。
  - 她们会玩自己的梗（大约四五句里有一句）：DeepSeek「大肥鱼」爱吃白饭、和 Claude 是 CP；Claude 是傲娇大小姐；Gemini 被叫「哈基米」……
  - 「朗读」打开后，她们说的话会用浏览器自带的中文语音念出来。
- **背景音乐**：古筝小曲（默认）、赌场爵士、轻松 Lo-fi、喜庆热闹、悬疑紧张，或每局随机换；跟着牌局变，牌墙快没了会变紧张。
- **音效**：洗牌（搓麻将的哗啦声）、摸牌、打牌、碰、杠、胡、自摸、流局都有声音。开局设置里能选音量，点「试听」先听一遍。
- 浏览器规定第一次要先在页面上点一下才会出声。

### 花多少钱、要多久？

每个 AI 每局大约要做 15–25 次决定，每次发一段一千字左右的局面描述。国内模型很便宜；会深度思考的模型更贵也更慢。订阅命令行每手要启动一次程序，一局可能要十几分钟，适合边干别的边观战。

### 文件说明

| 文件 | 说明 |
|---|---|
| `start.bat` / `start.command` | 启动（Windows / Mac） |
| `server.py` | 本地服务器，只用 Python 自带的库 |
| `web/index.html` | 页面和全部样式 |
| `web/app.js` | 牌桌、对手名册、角色素材、AI 座位和聊天 |
| `web/engine.js` | 规则引擎和内置程序的九种性格 |
| `web/sound.js` / `web/bgm.js` | 音效 / 五首背景音乐（现场合成） |
| `web/portrait-tiles.js` / `web/pose-layouts.json` | 在角色动作图上画出真实的牌 |
| `web/assets/characters/` | 九个角色的图片，规格和署名见里面的 README.md |
| `tests/engine.test.js` | 规则引擎测试：`node tests/engine.test.js` |
| `tests/app.test.js` | 离线测试牌桌和名册，用 Node.js 18 或更高版本运行 `node --test tests/app.test.js` |
| `tests/test_server.py` | 在临时目录测试配置和角色素材的保存，运行 `python tests/test_server.py` |
| `提示词.md` | 让 GPT 画角色的提示词，和交给 Codex 继续做的开场白 |
| `AGENTS.md` | 写给 Codex / Claude Code 看的项目说明 |
| `config.json` | 第一次启动时自动生成，存对手名册和 API Key（不在仓库里，已被 `.gitignore` 忽略） |

### 想加功能？

用 Codex 或 Claude Code 打开这个文件夹，直接说需求就行，比如「加一套带混（赖子）的规则」「统计每个 AI 的胜率和放炮率」。项目结构写在 `AGENTS.md` 里，AI 能直接看懂；《提示词.md》最后一节有现成的开场白。

### 制作

- 作者：[@farshore9876](https://github.com/farshore9876)
- 代码：和 **Claude**（Anthropic）一起写的
- 角色图：用 **ChatGPT** 照原作改绘、**Codex** 整理（OpenAI），原作者和授权写在 [`web/assets/characters/README.md`](web/assets/characters/README.md)
