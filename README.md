鹈鹕骑车 + 换汽车 · 六个模型，同一道题

**进入页：** <https://avaterxxx.github.io/pelican-ride-3d-hub/>

同一道提示词，交给 6 个模型各自从零写一个 Three.js 3D 网页：一只鹈鹕骑自行车，按一下就下车换开汽车。
六个版本都在**这一个仓库**里，一个版本一个目录；根目录是进入页，按厂商把它们区分开。

## 六个版本

| # | 模型 | 厂商 | 构建工具 | 发布 | 耗时 | Token | 模型请求 | 成本 | 试玩 |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| 1 | DeepSeek V4.1 Flash 1017 | DeepSeek | dsh | 2026-10-18 | 38 min 38 s | ≈ 80.73 M | 277 | ≈ US$2.44 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/deepseek-v4.1-flash-1017/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/deepseek-v4.1-flash-1017) |
| 2 | MiniMax M3.1 Flash | MiniMax | MiniMax Code | 2026-10-19 | 58 min 51 s | ≈ 101.15 M | 375 | — | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/minimax-m3.1-flash/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/minimax-m3.1-flash) |
| 3 | GLM-5.3-Flash | 智谱 GLM | ZCode | 2026-10-19 | 65 min 56 s | ≈ 11.06 M | 62 | — | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/glm-5.3-flash/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/glm-5.3-flash) |
| 4 | Kimi K3.1 Pro | Kimi | Kimi Code Desktop | 2026-10-24 | ~2 h 52 min | ≈ 37.07 M | 210 | ≈ US$9.81 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/kimi-k3.1-pro/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/kimi-k3.1-pro) |
| 5 | GLM-5.4 | 智谱 GLM | ZCode | 2026-12-01 | 54 min 35 s | ≈ 5.78 M | 48 | 订阅套餐 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/glm-5.4/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/glm-5.4) |
| 6 | MiniMax-M4 | MiniMax | MiniMax Code | 2026-12-03 | ~2 h 11 min（有效生成） | ≈ 51.10 M | 317 | ¥469 套餐 | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/minimax-m4/) · [目录](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/minimax-m4) |

## 目录结构

```text
pelican-ride-3d-hub/
├─ index.html                      ← 进入页（单文件，自带样式与脚本，无外部依赖）
├─ shots/                          ← 六个版本的缩略图（JPEG）
├─ deepseek-v4.1-flash-1017/       ← DeepSeek V4.1 Flash 1017 · dsh
├─ minimax-m3.1-flash/             ← MiniMax M3.1 Flash · MiniMax Code
├─ glm-5.3-flash/                  ← GLM-5.3-Flash · ZCode
├─ kimi-k3.1-pro/                  ← Kimi K3.1 Pro · Kimi Code Desktop
├─ glm-5.4/                        ← GLM-5.4 · ZCode
└─ minimax-m4/                     ← MiniMax-M4 · MiniMax Code
```

每个版本目录都是原先独立仓库的完整内容，原样合并进来（保留了各自的提交历史）：
`index.html` 是单文件成品，`source/` 是可编辑源码，`preview.png` 是预览图，`README.md` 记录该版本的构建数据与操作说明。
六个单文件成品都不依赖所在路径，所以在本仓库的子目录下可以直接运行。

缩略图来源：GLM-5.3-Flash、GLM-5.4、MiniMax-M4 为发布时的实测截图，其余三个取自各目录自带的 `preview.png`。

## 数据口径

- **耗时**：从提示词发出到成品交付的那一轮对话的时长；MiniMax-M4 为 5 段对话时长之和（不含等待与隔夜空闲）。
- **Token**：「输入（含缓存命中）+ 输出」的合计。
- 除 Kimi 版取自其 README 外，其余五个版本都取自本机构建会话的日志，逐条聚合；明细见各目录的 README。
- DeepSeek 版与 MiniMax M3.1 Flash 版的 README 里自述的耗时（约 2 h / 约 3 小时）是当时的估算，与日志不一致，上表以日志为准；
  这两个会话之后的清理、发布等对话（整段会话合计 133.70 M / 121.21 M tokens）未计入。
- 成本一栏取自各 README 记录的等效折算；GLM-5.4 与 MiniMax-M4 走订阅套餐，不按量计费。

## 共用的提示词

> 你给我做一个网页 3D展示的鹈鹕骑自行车 注意镜头应该可以移动，且整体感觉要类似好莱坞大片 背景等内容你自行创造
> 功能以及自行车动作等应该有多种选项 同时应该存在骑车按钮，点击后鹈鹕从自行车上下来进入骑车驾驶位开始开汽车
> 这里应该有车内视角和车外视角多种可选 也可以自动驾驶以及人工手动接管驾驶

- GLM-5.3-Flash、MiniMax M3.1 Flash：与上面完全一致。
- DeepSeek：末尾多了四项要求——手动接管应该支持 WASD 键盘按键、禁止穿模、动作要灵活、白天黑夜应该可调节。
- GLM-5.4：末尾多了「放到glm5.4目录中」。
- MiniMax-M4：末尾多了「禁止读取项目内的其他代码 你自己从头做」。
- Kimi：当时使用的提示词未记录。
