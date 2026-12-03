# 赛博许愿龟池 素材需求文档

导出日期：2026-11-04 · 在线版：https://claude.ai/artifact/3XdkxaTWLmvkaEBQHVEb8c

## 项目概述

赛博许愿龟池是一个多人在线的许愿小游戏：玩家扮演小金龟，在中式园林池边走动，向池中赑屃投币许愿。本文档只覆盖图片、动画与音效素材，不含程序和服务端需求。

- **核心玩法**：多人同屏走动 → 走到栏杆边投币 → 硬币落水、赑屃发光 → 许愿并获得祝福卡
- **平台**：网页端优先，横屏 16:9 起步，场景可横向滚动
- **当前阶段**：已有场景主图和角色主图，可搭原型；上线前需补齐 P0 素材
- **待定**：产品正式名称（决定 Logo、加载页、分享图）

## 美术风格规范

所有素材以现有场景主图（中式园林龟池）和小金龟主图为基准，保持同一套画风。

| 维度 | 规范 |
| --- | --- |
| 画风 | 治愈系风格化 3D 渲染，圆润、柔和、细节适中 |
| 光照 | 黄昏暖光，主光来自右后上方；角色素材需与场景光向一致，或在引擎内统一调色 |
| 主色调 | 暖金、樱花粉、竹青、池水碧绿、汉白玉白 |
| 核心元素 | 赑屃（铜钱纹龟壳）、月洞门、水榭、风铃、灯笼、荷花、锦鲤、小金龟 |
| 角色比例 | 小金龟在场景中约占画面高度 8%–12%，不得遮挡水面中心 |
| 禁用元素 | 光头僧人、寺庙殿宇、佛像、梵钟、木地板（maru）意象 |

## 版权与合规要求

参考产品为 [sansatemple.com](https://sansatemple.com/)（산사，韩国线上寺庙）。玩法可以借鉴，具体表达必须原创。以下为硬性要求，商用前建议请知识产权律师复核。多地区法律细节见 `legal-compliance.md`。

**与参考产品去相似化**

- 不使用 Q 版小和尚角色，尤其是合掌姿势（对方主视觉即为合掌小和尚）
- 不抓取、热链、临摹对方的图片、分享图、图标、音效、字体；不用对方截图做图生图参考
- 不直译或近义改写对方名称"산사/山寺"、标语"잠깐 쉬어가요"、简介"安静地一起坐着的线上寺庙"、加载文案"正在打开法堂"
- 分享图构图、主题色（#24251f）不沿用

**第三方 IP**

- 小金龟避免向杰尼龟靠拢：不用蓝色、不加卷尾、不做叉腰姿势
- 避免与"一禅小和尚"等现有 Q 版形象相似

**AI 生成素材权属**

- 确认所用生图工具允许商用，且生成内容权利归我方
- 保留提示词、迭代记录、修图过程，作为人工创作投入的证据
- 角色定稿建议由画师精修后做作品登记，并注册角色名与形象商标

**宗教合规（国内上线必看）**

- 《互联网宗教信息服务管理办法》限制非宗教机构提供线上烧香、供奉类服务
- 产品定位为"许愿池小游戏"，建筑用"许愿亭"，避免寺、殿、佛、僧等字样和形象

## 现有素材盘点

现有素材够搭原型，但都不能直接上线。文件位于本包 `assets/` 目录。

| 素材 | 文件 | 状态 | 问题 | 处理 |
| --- | --- | --- | --- | --- |
| 场景主图（园林龟池，16:9） | `assets/reference/scene_garden_pond_v2.png` | 可用于原型 | 步道太窄无法走人；未分层；牌匾文字为乱码 | 出宽版场景并分层；牌匾留空由程序叠字 |
| 小金龟主图（举铜钱） | `assets/reference/turtle_hero.png` | 定为设计稿 | 左上打光与场景逆光不一致 | 作为角色基准，拆件做骨骼动画 |
| 小金龟序列帧（待机/走/抛币/许愿/坐） | `assets/reference/turtle_spritesheet_draft.png` | 仅原型占位 | 与主图形象不一致；帧间大小和基线不稳；硬币画在帧内 | 按主图重做，硬币单独出素材 |
| 旧版场景（小和尚 + 祈愿殿） | `assets/deprecated_do_not_ship/scene_monks_v1.png` | 废弃 | 角色与参考产品高度相似；宗教元素过重 | 不得进入代码或产品，只作反例 |

## 素材清单

P0 共 14 项，是上线的最低要求；P1 提升体验；P2 可在上线后迭代。

### P0 上线必需

| 编号 | 类别 | 素材 | 规格要求 |
| --- | --- | --- | --- |
| S-01 | 场景 | 宽版可行走场景 | 21:9 或可横向滚动长卷；前景步道占画面下方 25%–30%，空无一人 |
| S-02 | 场景 | 场景分层 | 远景（亭、树、月洞门）/ 水面 / 赑屃 / 前景栏杆，各自独立 PNG |
| S-03 | 场景 | 空白牌匾 | 去掉乱码字，文字由程序叠加 |
| S-04 | 场景 | 赑屃发光遮罩 | 眼睛与龟壳铜钱纹的发光层，用于投中反馈 |
| C-01 | 角色 | 小金龟动作 | 待机、走路（侧面，左右翻转复用）、抛币、许愿（合爪闭眼）、坐下；与主图形象一致 |
| C-02 | 角色 | 角色阴影 | 椭圆软阴影，单独一层 |
| C-03 | 角色 | 昵称气泡 | 角色头顶名牌样式 |
| E-01 | 特效 | 硬币 | 单独素材，含旋转帧（正、侧、背） |
| E-02 | 特效 | 落水 | 水花、涟漪、光点 |
| U-01 | UI | Logo 与产品名 | 待定名后制作 |
| U-02 | UI | 主按钮 | 投币、许愿、静音；常态与按下态 |
| U-03 | UI | 顶部信息条 | 在线人数、今日投币数的底框与图标 |
| U-04 | UI | 加载页 | 原创插画与文案，不用"开门"意象 |
| U-05 | UI | 分享图 | 1200×630，用于链接卡片 |

### P1 体验提升

| 编号 | 类别 | 素材 | 规格要求 |
| --- | --- | --- | --- |
| U-06 | UI | 许愿结果卡 | 签文或祝福卡，适合截图分享 |
| S-05 | 场景 | 环境动画 | 锦鲤游动、荷花摆动、花瓣飘落、风铃晃动 |
| C-04 | 角色 | NPC 小金龟 | 场景内小金龟的待机与欢呼动画 |
| S-06 | 场景 | 池底铜钱 | 按今日投币量分 3–4 档堆积程度 |
| U-07 | UI | 互动表情 | 点赞、比心、撒花等气泡 |
| A-01 | 音频 | 基础音效 | 投币、落水、风铃、环境白噪音（水声、鸟鸣）；自录或有商用授权 |

### P2 后续迭代

| 编号 | 类别 | 素材 | 规格要求 |
| --- | --- | --- | --- |
| C-05 | 角色 | 换装配件 | 龟壳配色、斗笠、小花、灯笼等（若收费，先看 legal-compliance.md 第 3 节） |
| S-07 | 场景 | 时段版本 | 清晨、黄昏、夜晚（夜晚可加赛博光效） |
| S-08 | 场景 | 节日装饰 | 春节、中秋、七夕 |
| U-08 | UI | App 图标 | 各平台尺寸 |

## 生图提示词参考

英文提示词出图更稳定。每次生成后对照"美术风格规范"和"版权与合规要求"检查。不得在提示词中写入任何现有角色、品牌、艺术家或参考产品的名字。

**S-01 宽版可行走场景**

```
A serene Chinese classical garden wishing pond at golden hour, cozy stylized 3D render, soft warm lighting, high detail. Center: a large ancient stone bixi (dragon-headed turtle) statue on a mossy rock island, its shell carved with old copper-coin patterns, small flowers in the cracks. Background: a Chinese garden waterside pavilion with a moon gate, blank wooden plaque, glowing paper lanterns, wind chimes, bamboo grove on the left, pink blossom tree. Wider foreground: a broad paved stone promenade along the bottom third of the image, running left to right in front of a white marble balustrade, empty and walkable. Clear open water in the center with gentle ripples, koi, lotus. No people, no monks, no temple, no text, no UI, no coins. Ultra-wide panoramic composition, 21:9.
```

负面提示词：`monk, bald child, buddhist temple, bell, wooden deck, text, watermark, UI, logo`

**C-01 小金龟动作**（以主图为参考图，逐个动作单独生成）

```
Cute chibi golden baby turtle character, same design as the reference image, golden scales, cloud-swirl motifs on head, carved brown shell, [ACTION], side view, stylized 3D render, warm golden-hour lighting from upper right, full body, transparent background, no text, no coin.
```

`[ACTION]` 依次替换为：standing idle / walking mid-stride / raising one arm to toss / paws together praying with eyes closed / sitting down.

**E-01 硬币**

```
Ancient Chinese round copper coin with a square hole and cloud motifs, shiny gold, stylized 3D render, front view, transparent background, no text.
```

## 交付规范

所有素材按下表交付，文件名以清单编号开头，便于程序对照。

| 类型 | 格式 | 尺寸 / 帧率 | 其他要求 |
| --- | --- | --- | --- |
| 场景分层 | PNG（透明通道） | 宽版高度不低于 1440px | 各层对齐同一画布，附 PSD 源文件 |
| 角色动画 | Spine 或 Live2D 工程 + 导出文件；或 PNG 序列帧 | 序列帧单帧 512×512，12–24 fps | 脚底基线统一，锚点在脚底中心 |
| 特效 | PNG 序列帧或粒子贴图 | 单帧 256×256 | 透明背景，循环帧首尾衔接 |
| UI | PNG @1x/@2x，图标优先 SVG | 按设计稿 | 按钮含常态与按下态 |
| 分享图 | PNG / JPG | 1200×630 | 主体居中，四周留安全边距 |
| 音效 | OGG + MP3 | 44.1kHz | 附授权证明或录制说明 |

**命名示例**：`S-02_layer_foreground_balustrade.png`、`C-01_walk_01.png`、`E-02_splash_04.png`

**随交付附带**：生图工具名称与版本、提示词、授权说明，登记到 `assets/CREDITS.md`（规则见 `fonts-and-images.md`）。

## 排期与里程碑

按四个阶段推进，每阶段通过验收后再进入下一阶段。具体日期待定。

1. **原型验证**：用现有场景主图和角色主图搭可玩 Demo，验证"走动 + 投币 + 落水"手感。验收：核心循环跑通
2. **场景与定名**：确定产品名；完成 S-01 至 S-04 宽版场景与分层。验收：角色可在步道走动，栏杆遮挡正确
3. **角色与特效**：完成 C-01 至 C-03、E-01、E-02。验收：形象与主图一致，动作无抖动，投中有反馈
4. **UI 与上线准备**：完成 U-01 至 U-05 及 P1 中的许愿结果卡、基础音效；完成版权与合规自查。验收：P0 全部交付，合规清单逐项打勾

**待确认**

- [ ] 产品正式名称（需在各目标地区做商标检索）
- [ ] 角色动画方案：骨骼动画还是序列帧
- [ ] 生图工具的商用授权条款
- [ ] 首发地区与是否面向国内用户
