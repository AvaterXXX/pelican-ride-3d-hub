# 鹈鹕骑车 + 换汽车 · 总入口

**进入页：** <https://avaterxxx.github.io/pelican-ride-3d-hub/>

同一道提示词，交给 6 个模型各自从零写一个 Three.js 3D 网页：一只鹈鹕骑自行车，按一下就下车换开汽车。
每个版本一个独立仓库、独立发布，本仓库只有**一个进入页**，按厂商把它们区分开。

| # | 模型 | 厂商 | 构建工具 | 发布 | 耗时 | Token | 试玩 |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| 1 | DeepSeek V4.1 Flash 1017 | DeepSeek | — | 2026-10-18 | ~2 h | — | [进入](https://avaterxxx.github.io/pelican-ride-3d/) · [仓库](https://github.com/AvaterXXX/pelican-ride-3d) |
| 2 | MiniMax M3.1 Flash | MiniMax | — | 2026-10-19 | ~3 h | — | [进入](https://avaterxxx.github.io/pelican-ride-3d-minimaxM3.1-flash/) · [仓库](https://github.com/AvaterXXX/pelican-ride-3d-minimaxM3.1-flash) |
| 3 | GLM-5.3-Flash | 智谱 GLM | ZCode | 2026-10-19 | — | — | [进入](https://avaterxxx.github.io/pelican-ride-3d-glm-5.3-flash/) · [仓库](https://github.com/AvaterXXX/pelican-ride-3d-glm-5.3-flash) |
| 4 | Kimi K3.1 Pro | Kimi | Kimi Code Desktop | 2026-10-24 | ~2 h 52 min | ≈ 37.07 M | [进入](https://avaterxxx.github.io/pelican-ride-3d-kimi-k3.1-pro/) · [仓库](https://github.com/AvaterXXX/pelican-ride-3d-kimi-k3.1-pro) |
| 5 | GLM-5.4 | 智谱 GLM | ZCode | 2026-12-01 | 54 min 35 s | ≈ 5.78 M | [进入](https://avaterxxx.github.io/pelican-ride-3d-glm-5.4/) · [仓库](https://github.com/AvaterXXX/pelican-ride-3d-glm-5.4) |
| 6 | MiniMax-M4 | MiniMax | MiniMax Code | 2026-12-03 | ~2 h 11 min（有效生成） | ≈ 51.10 M | [进入](https://avaterxxx.github.io/pelican-ride-3d-minimaxM4/) · [仓库](https://github.com/AvaterXXX/pelican-ride-3d-minimaxM4) |

「—」表示该版本发布时未记录。Token 为「输入（含缓存命中）+ 输出」的合计，口径与明细见各仓库 README。

## 仓库内容

```text
pelican-ride-3d-hub/
├─ index.html   ← 进入页（单文件，自带样式与脚本，无外部依赖）
├─ shots/       ← 六个版本的缩略图（JPEG）
├─ .nojekyll
└─ README.md
```

缩略图来源：GLM-5.3-Flash、GLM-5.4、MiniMax-M4 为发布时的实测截图，其余三个取自各仓库自带的 `preview.png`。

## 共用的提示词

> 你给我做一个网页 3D展示的鹈鹕骑自行车 注意镜头应该可以移动，且整体感觉要类似好莱坞大片 背景等内容你自行创造
> 功能以及自行车动作等应该有多种选项 同时应该存在骑车按钮，点击后鹈鹕从自行车上下来进入骑车驾驶位开始开汽车
> 这里应该有车内视角和车外视角多种可选 也可以自动驾驶以及人工手动接管驾驶

本仓库不含任何游戏代码；各作品的代码、构建数据与说明见其仓库。
