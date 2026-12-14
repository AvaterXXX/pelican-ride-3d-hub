鹈鹕骑车 + 换汽车 · 十个版本，同一道题

**进入页：** <https://avaterxxx.github.io/pelican-ride-3d-hub/>

我们给 AI 同一道提示词，让它从零制作一个 Three.js 互动网页。鹈鹕先骑自行车，玩家点击按钮后，它会下车并坐进汽车驾驶座。玩家可以切换镜头，也可以随时接管驾驶。

本仓库收录了 6 家厂商的 10 个作品，每个版本都有独立目录。[只看 DeepSeek 1017 和 1214](https://avaterxxx.github.io/pelican-ride-3d-hub/#deepseek)。

## 十个版本

| # | 模型 | 厂商 | 构建工具 | 发布 | 耗时 | Token | 模型请求 | 成本 | 试玩 |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| 1 | DeepSeek V4.1 Flash 1017 | DeepSeek | dsh | 2026-10-18 | ~2 h | ≈ 80.73 M | 277 | ≈ US$2.44 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/deepseek-v4.1-flash-1017/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/deepseek-v4.1-flash-1017) |
| 2 | MiniMax M3.1 Flash | MiniMax | MiniMax Code | 2026-10-19 | 约 3 小时 | ≈ 101.15 M | 375 | — | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/minimax-m3.1-flash/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/minimax-m3.1-flash) |
| 3 | GLM-5.3-Flash | 智谱 GLM | ZCode | 2026-10-19 | 65 min 56 s | ≈ 11.06 M | 62 | — | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/glm-5.3-flash/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/glm-5.3-flash) |
| 4 | Kimi K3.1 Pro | Kimi | Kimi Code Desktop | 2026-10-24 | ~2 h 52 min | ≈ 37.07 M | 210 | ≈ US$9.81 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/kimi-k3.1-pro/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/kimi-k3.1-pro) |
| 5 | GLM-5.4 | 智谱 GLM | ZCode | 2026-12-01 | 54 min 35 s | ≈ 5.78 M | 48 | 订阅套餐 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/glm-5.4/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/glm-5.4) |
| 6 | MiniMax-M4 | MiniMax | MiniMax Code | 2026-12-03 | ~2 h 11 min（有效生成） | ≈ 51.10 M | 317 | ¥469 套餐 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/minimax-m4/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/minimax-m4) |
| 7 | Grok4.7 fast Xhigh思考 | xAI | Grok Build | 2026-12-05 | 46 min 14 s | ≈ 23.05 M | 164 | ≥ US$4.82 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/grok-4.7-fast-xhigh/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/grok-4.7-fast-xhigh) |
| 8 | GPT-6.3 Astra | OpenAI | Codex Desktop | 2026-12-12 | 16 min 40 s | ≈ 1.69 M | 35 | ≈ US$2.25 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/gpt-6.3-astra/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/gpt-6.3-astra) |
| 9 | DeepSeek V4.1 Flash 1214 | DeepSeek | dsh | 2026-12-14 | 1 h 4 min 4 s | ≈ 139.51 M | 257 | ¥4.96 ≈ US$0.74 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/deepseek-v4.1-flash-1214/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/deepseek-v4.1-flash-1214) |
| 10 | Grok 4.7 | xAI | Grok Build | 2026-12-15 | 32 min | ≈ 3.62 M | 31 | ≈ US$2.13（Neon 标价） | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/grok-4.7/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/grok-4.7) |

### Grok 4.7（2026-12-15）

这一版没有 xAI 账单。Token 从会话日志还原，费用按 [Gemini 4 Neon](https://aistudio.google.com/docs/pricing) 标准价计算：未缓存输入 $3 / 百万，隐式缓存读取 $0.15 / 百万，输出 $15 / 百万。日志可核对的合计是 **3,624,494 Tokens、US$2.13**。思考 token 没有写进日志；若按可见输出的一半估算，再加 38,253 tokens、US$0.57，合计约 US$2.70。上传到本仓库的这一轮不计入。

### DeepSeek V4.1 Flash 1214

[并排查看两个 DeepSeek 版本的试玩入口](https://avaterxxx.github.io/pelican-ride-3d-hub/#deepseek)。1017 是沙漠公路版，1214 是黄金海岸版。

1214 版的 DSH 账单记录了 **139,506,628 Tokens、257 次 API 请求、¥4.96**。按[2026 年 12 月 14 日人民币汇率中间价](https://www.chinamoney.org.cn/chinese/bkccpr/index.html?tab=2)（1 美元兑 6.7057 元人民币）折合约 **US$0.74**。从提交提示词到交付共 1 小时 4 分 4 秒，会话记录包含 290 次工具调用。

## 目录结构

```text
pelican-ride-3d-hub/
├─ index.html                      ← 进入页（单文件，自带样式与脚本，无外部依赖）
├─ shots/                          ← 十个版本的缩略图（JPEG）
├─ deepseek-v4.1-flash-1017/       ← DeepSeek V4.1 Flash 1017 · dsh
├─ deepseek-v4.1-flash-1214/       ← DeepSeek V4.1 Flash 1214 · dsh
├─ minimax-m3.1-flash/             ← MiniMax M3.1 Flash · MiniMax Code
├─ glm-5.3-flash/                  ← GLM-5.3-Flash · ZCode
├─ kimi-k3.1-pro/                  ← Kimi K3.1 Pro · Kimi Code Desktop
├─ glm-5.4/                        ← GLM-5.4 · ZCode
├─ minimax-m4/                     ← MiniMax-M4 · MiniMax Code
├─ grok-4.7-fast-xhigh/            ← Grok4.7 fast Xhigh思考 · Grok Build
├─ gpt-6.3-astra/                  ← GPT-6.3 Astra · Codex Desktop
└─ grok-4.7/                       ← Grok 4.7 · Grok Build（2026-12-15）
```

前七个版本目录是原先独立仓库的完整内容，原样合并进来（保留了各自的提交历史）。GPT-6.3 Astra 是后来补进总入口的，目录里是 Codex Desktop 当时写出的成品和源码。
`index.html` 是可直接打开的成品，`source/` 是可编辑源码，预览图保存在各版本目录或 `preview/` 中，`README.md` 记录该版本的说明。
这些成品放在本仓库的子目录下可以直接运行。

缩略图来源：GLM-5.3-Flash、GLM-5.4、MiniMax-M4、Grok4.7、GPT-6.3 Astra 为发布时的实测截图，DeepSeek 1214 取自 DSH 成品的海岸骑行预览，其余三个取自各目录自带的 `preview.png`。

## 共用的提示词

> 你给我做一个网页 3D展示的鹈鹕骑自行车 注意镜头应该可以移动，且整体感觉要类似好莱坞大片 背景等内容你自行创造
> 功能以及自行车动作等应该有多种选项 同时应该存在骑车按钮，点击后鹈鹕从自行车上下来进入骑车驾驶位开始开汽车
> 这里应该有车内视角和车外视角多种可选 也可以自动驾驶以及人工手动接管驾驶
