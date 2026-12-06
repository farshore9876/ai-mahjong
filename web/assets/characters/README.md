# 角色素材规格

每个角色一个文件夹：`web/assets/characters/<角色编号>/`。编号只能用小写字母、数字、`-`、`_`。第一次启动时会自动建好 gpt、claude、gemini、deepseek、qwen、kimi、doubao、glm、computer（电脑 AI 用）这几个空文件夹。

最省事的做法是在游戏的「角色素材」页上传。静态图会转成 PNG，默认去白底，表情包和头像会自动裁掉四周空白。单张 GIF 表情包会保留原始背景和帧。也可以直接把素材放进文件夹，使用下表中的文件名。

完整包的内置静态图片用同名的 WebP。内置立绘从原本 1024×1536 的画面顶部裁去 384 像素（变成 1024×1152），动作和表情用同一裁切范围。在「角色素材」页上传立绘、表情或动作图时，游戏会自动对齐到这个角色原来的立绘（尺寸、头顶位置、人物大小都一样），GPT 画的 1024×1536 直接传就行。直接把图片放进文件夹的话，要自己先裁成和原立绘一样的尺寸与位置。

| 文件 | 必需吗 | 规格 | 什么时候用 |
|---|---|---|---|
| `meta.json` | 自动生成 | `{"title":"名字","persona":"性格","credit":"署名"}` | 名字显示在牌桌上；性格会告诉 AI；署名只记在资料里，牌桌上不显示 |
| `portrait.png` | 必需 | 竖版，透明背景，半身像；内置的是 1024×1152（上传页会自动对齐成这个尺寸） | 平常 |
| `portrait-happy.png` | 可选 | 和立绘同尺寸、同位置 | 胡牌、碰牌 |
| `portrait-sad.png` | 可选 | 同上 | 点炮、被自摸 |
| `portrait-think.png` | 可选 | 同上 | 轮到她想牌 |
| `portrait-shock.png` | 可选 | 同上 | 被碰、流局 |
| `portrait-fierce.png` | 可选 | 同上 | 杠牌、自摸 |
| `portrait-talk.png` | 可选 | 同上，只有嘴巴张开 | 说话时和立绘来回切换 |
| `portrait-blink.png` | 可选 | 同上，只有眼睛闭上 | 每隔几秒眨一下眼 |
| `portrait-draw.png` | 可选 | 和立绘同尺寸、同位置 | 摸牌 |
| `portrait-discard.png` | 可选 | 同上 | 打牌 |
| `portrait-peng.png` | 可选 | 同上 | 碰牌 |
| `portrait-gang.png` | 可选 | 同上 | 明杠、暗杠、补杠 |
| `portrait-hu.png` | 可选 | 同上 | 胡别人的牌 |
| `portrait-zimo.png` | 可选 | 同上 | 自摸 |
| `avatar.png` | 可选 | 正方形 | 对手名册、角色列表 |
| `stickers/<编号>.png` 或 `.gif` | 可选 | 正方形左右，透明背景 | 聊天和气泡里的表情包，同编号优先播放 GIF |

表情包编号（图集从左到右、从上到下也是这个顺序）：

`hi` 打招呼 · `smug` 得意 · `laugh` 大笑 · `cry` 哭哭 · `shock` 震惊 · `think` 思考 · `hu` 胡了 · `sweat` 心虚 · `speechless` 无语 · `taunt` 挑衅 · `clap` 鼓掌 · `bye` 再见

- 缺哪张就不用哪张：没有差分就一直用立绘，没有立绘就显示空位剪影。
- 有麻将动作图的角色可以在「角色素材 → 动作预览」里切换动作。牌局里会在对应事件发生时自动切换。
- 内置角色的动作牌面由游戏按这一手自动绘制。素材页用示例牌预览，普通视角的对手摸牌和暗杠显示牌背。
- AI 只会被告知这个角色**有的**表情包，所以不会发出空图。
- 没接 API 的座位（电脑 AI）也会在胡牌、碰杠、点炮时自动发对应的表情包。
- 仓库里的角色图是照下面列出的原作改绘的，只供非商业使用；转载请保留署名。原作者如果希望删掉某个角色，请在 GitHub 的 Issues 里说一声。

## GPT 白龙娘素材署名

角色设计为 ZipZipPipe。成人立绘参考原画第 4 张，Q 版造型参考原作者视频约 23 秒的形象。麻将动作和表情包为 AI 改绘，仅供非商业使用。 [GitHub 汇总仓库（从网上收集整理，不是原画作者）](https://github.com/shuaizenge/ai-girls/tree/main/characters/gpt) · [Pixiv 原画](https://www.pixiv.net/artworks/148186519) · [Q 版视频](https://www.bilibili.com/video/BV1tE9XBbErS/)

## Claude 橙发书娘素材署名

角色设计为 ZipZipPipe。成人造型参考原画第 3 张，Q 版造型参考原作者视频约 17 秒的形象。麻将动作和表情包为 AI 改绘，仅供非商业使用。 [GitHub 汇总仓库（从网上收集整理，不是原画作者）](https://github.com/shuaizenge/ai-girls/tree/main/characters/claude) · [Pixiv 原画](https://www.pixiv.net/artworks/148186519) · [Q 版视频](https://www.bilibili.com/video/BV1tE9XBbErS/)

## Gemini 星星猫娘素材署名

角色设计为 ZipZipPipe。成人造型参考原画第 5 张，Q 版造型参考原作者视频约 11 秒的形象。麻将动作和表情包为 AI 改绘，仅供非商业使用。 [GitHub 汇总仓库（从网上收集整理，不是原画作者）](https://github.com/shuaizenge/ai-girls/tree/main/characters/gemini) · [Pixiv 原画](https://www.pixiv.net/artworks/148186519) · [Q 版视频](https://www.bilibili.com/video/BV1tE9XBbErS/)

## Grok 金发蝠翼素材署名

角色设计为 ZipZipPipe。成人造型参考原画第 8 张，Q 版造型参考原作者视频约 29 秒的形象。麻将动作和表情包为 AI 改绘，仅供非商业使用。 [GitHub 汇总仓库（从网上收集整理，不是原画作者）](https://github.com/shuaizenge/ai-girls/tree/main/characters/grok) · [Pixiv 原画](https://www.pixiv.net/artworks/148186519) · [Q 版视频](https://www.bilibili.com/video/BV1tE9XBbErS/)

## DeepSeek 蓝色鲸娘素材署名

鲸鱼娘原设由上善无形创作，DeepSeek 女仆造型由 ZipZipPipe 改编。成人造型参考原画第 1 张，Q 版造型参考视频约 5 秒的形象。麻将动作和表情包为 AI 改绘，改编素材沿用 CC BY-NC-SA 4.0。 [GitHub 汇总仓库的来源说明（仓库是从网上收集整理的，原画另有作者）](https://github.com/shuaizenge/ai-girls/blob/main/NOTICE.md#deepseek-的完整创作链) · [GitHub 汇总仓库（从网上收集整理，不是原画作者）](https://github.com/shuaizenge/ai-girls/tree/main/characters/deepseek) · [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)

## 千问蓝白折扇素材署名

角色设计为 ZipZipPipe。成人造型参考原画第 13 张，Q 版造型参考原作者视频约 53 秒的形象。麻将动作和表情包为 AI 改绘，仅供非商业使用。 [GitHub 汇总仓库（从网上收集整理，不是原画作者）](https://github.com/shuaizenge/ai-girls/tree/main/characters/qwen) · [Pixiv 原画](https://www.pixiv.net/artworks/148186519) · [Q 版视频](https://www.bilibili.com/video/BV1tE9XBbErS/)

## 智谱黑白笔记本素材署名

角色设计为 ZipZipPipe。成人造型参考原画第 7 张，Q 版造型参考原作者视频约 35 秒的形象。麻将动作和表情包为 AI 改绘，仅供非商业使用。 [GitHub 汇总仓库（从网上收集整理，不是原画作者）](https://github.com/shuaizenge/ai-girls/tree/main/characters/glm) · [Pixiv 原画](https://www.pixiv.net/artworks/148186519) · [Q 版视频](https://www.bilibili.com/video/BV1tE9XBbErS/)

## Kimi 星月披肩素材署名

角色设计为 ZipZipPipe。成人造型参考原画第 6 张，Q 版造型参考原作者视频约 41 秒的形象。麻将动作和表情包为 AI 改绘，仅供非商业使用。 [GitHub 汇总仓库（从网上收集整理，不是原画作者）](https://github.com/shuaizenge/ai-girls/tree/main/characters/kimi) · [Pixiv 原画](https://www.pixiv.net/artworks/148186519) · [Q 版视频](https://www.bilibili.com/video/BV1tE9XBbErS/)

## 豆包素材署名

形象参考：豆包官方头像（豆包 / 字节跳动）· 素材整理：ai-girls · 麻将动作和表情包为个人非商业改绘。
