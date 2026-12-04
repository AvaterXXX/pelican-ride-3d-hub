# PELICAN ODYSSEY · 鹈鹕公路狂想（Kimi K3.1 Pro 版）

**在线试玩：** <https://avaterxxx.github.io/pelican-ride-3d-hub/kimi-k3.1-pro/>
**目录（GitHub）：** <https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/kimi-k3.1-pro>

[![PELICAN ODYSSEY 在线预览](preview.png)](https://avaterxxx.github.io/pelican-ride-3d-hub/kimi-k3.1-pro/)

一个**单文件、可离线运行**的 Three.js 3D 互动网页：一只鹈鹕骑着自行车沿着海岸公路前行，
按下「驾车出发」后它换上一辆跑车，切换到公路驾驶章节。电影化的胶片颗粒、暗角、遮幅，
导演镜头自动运镜，车内 / 车外 / 车头多机位可选，支持自动驾驶与人工接管。

**100% built with Kimi Code · K3.1 Pro · ~2 h 52 min · ≈ 37.07 M tokens · approx. US$9.81 · 0 外部美术素材**

> 本目录是同题材作品的 **Kimi K3.1 Pro 版本**，与
> [minimax-m3.1-flash](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/minimax-m3.1-flash) ·
> [glm-5.3-flash](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/glm-5.3-flash) ·
> [deepseek-v4.1-flash-1017](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/deepseek-v4.1-flash-1017)（DeepSeek 版）同题不同作者。
> 所有模型、场景、材质、音效均由代码程序化生成，不含任何外部贴图或模型文件。

---

## 构建信息

| 项目 | 数据 |
| --- | --- |
| 构建工具 | Kimi Code Desktop |
| 构建模型 | `k3.1-pro`（Kimi For Coding / Kimi K3.1 Pro） |
| 推理档位 | `max`（K3.1 Pro 思维链常开，推理 token 计入输出） |
| 构建时段 | 2026-10-24 11:51 → 14:43（约 2 小时 52 分） |
| 有效生成 | 约 1 小时 17 分（两段 turn：51 分 34 秒 + 25 分 01 秒） |
| 模型请求 | 210 次 LLM 调用 · 207 个 step 完成 · 258 次工具调用 |
| 上下文峰值 | 240,582 tokens（K3.1 Pro 窗口 1,048,576） |
| 外部依赖 | 仅 `three`（构建期打包进单文件），运行时零依赖 |

### Token 用量明细

数据来源：Kimi Code 会话日志 `wire.jsonl` 的 `usage.record` 逐条聚合（n = 208），
并与事件日志 `turn.step.completed`（n = 207）交叉校验，两源差异 **0.47%**。

| 计量项 | Tokens | 占输入比 | 说明 |
| --- | ---: | ---: | --- |
| 新鲜输入（未命中缓存） | 672,861 | 1.82 % | 每轮新增的提示词与上下文，按基础输入价计费 |
| 缓存命中输入 | 36,278,272 | **98.18 %** | 复用已缓存前缀，按缓存命中价计费 |
| 缓存写入 | 0 | 0.00 % | 本次会话无新增缓存写入计费 |
| **输入合计** | **36,951,133** | 100 % | |
| **输出**（含推理 token） | **120,675** | 占总量 0.33 % | |
| **Token 总量** | **37,071,808** | | |

> 缓存命中率 **98.18%** —— 也就是说 36.95 M 的输入里只有 0.67 M 是真正新生成的，
> 其余全部命中前缀缓存，这是长程 Agent 会话最关键的成本优化点。

### 按官方 API 价格换算

官方定价 [`kimi-k3.1-pro`](https://platform.kimi.com/docs/pricing/chat)：
输入 **¥13.00 / MTok**（US$2.00）· 缓存命中 **¥1.30 / MTok**（US$0.20）·
缓存写入 5min **¥13.00 / MTok**（US$2.00）· 输出 **¥68.00 / MTok**（US$10.00）。

| 计量项 | Tokens | 单价 | 折算费用 |
| --- | ---: | ---: | ---: |
| 新鲜输入 | 672,861 | ¥13.00 / MTok | **¥8.75** |
| 缓存命中 | 36,278,272 | ¥1.30 / MTok | **¥47.16** |
| 缓存写入 | 0 | ¥13.00 / MTok | **¥0.00** |
| 输出 | 120,675 | ¥68.00 / MTok | **¥8.21** |
| **合计** | **37,071,808** | | **¥64.11 ≈ US$9.81** |

> **缓存省了 86.9%**：若这 36.95 M 输入一次都没命中缓存，全部按 ¥13 / MTok 计费，
> 同样这一次会话要花 **¥488.57 ≈ US$75.11**。命中缓存后实际只花了零头。
>
> 交叉校验口径（事件日志 n = 207）：**¥63.81 ≈ US$9.78**，与主口径一致。
>
> 注：本次实际通过 Kimi Code 订阅套餐调用，此处为**官方按量 API 价的等效折算**，
> 用于横向比较各版本构建成本，不代表实际账单。

---

## 同一题目的四个版本

| 版本 | 构建模型 | 耗时 | 成本 | 目录 |
| --- | --- | ---: | ---: | --- |
| **Kimi 版（本目录）** | Kimi K3.1 Pro | ~2 h 52 min | ~US$9.81 | [kimi-k3.1-pro](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/kimi-k3.1-pro) |
| MiniMax 版 | MiniMax M3.1 Flash | ~3 h | — | [minimax-m3.1-flash](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/minimax-m3.1-flash) |
| GLM 版 | GLM-5.3-Flash | — | — | [glm-5.3-flash](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/glm-5.3-flash) |
| DeepSeek 版 | DeepSeek V4.1 Flash 1017 | ~2 h | ~US$2.44 | [deepseek-v4.1-flash-1017](https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/deepseek-v4.1-flash-1017) |

---

## 亮点

| 能力 | 说明 |
| --- | --- |
| 双章节结构 | CHAPTER 01 自在骑行 → CHAPTER 02 公路驰骋，一键换车过场 |
| 鹈鹕动作 | 自由踩踏 / 张开双翼 / 站立骑行 / 挥手致意 |
| 速度档位 | 骑行：悠游 / 巡航 / 疾驰；驾驶：舒适 / 巡航 / 运动 |
| 镜头系统 | 骑行：导演 / 自由 / 特写；驾驶：跟拍 / 自由 / 车内第一人称 / 车头 |
| 驾驶模式 | 自动驾驶 ⇄ 人工接管（`M` 键或按钮切换），触屏设备有虚拟方向盘 |
| 光线氛围 | 日落 / 蓝调 / 星夜三档实时切换 |
| 电影化质感 | 胶片颗粒、暗角、2.39:1 遮幅、场景压暗层、加载动画 |
| 交互细节 | 拖拽旋转、滚轮缩放、镜头复位、全屏、画面快照、暂停、环境音开关 |
| UI | 速度表、章节标题卡、场景坐标卡、操作指南弹窗、移动端自适应 |

---

## 快速开始

```bash
npm install      # 安装依赖（three + vite）
npm run dev      # 开发模式
npm run build    # 生产构建 → dist/
npm run preview  # 预览构建产物
```

---

## 文件结构

```text
pelican-ride-3d-kimi-k3.1-pro/
├─ index.html         ← 部署用成品：整个游戏压进一个文件（638 KB，零外部请求）
├─ preview.png        ← 预览图
├─ source/            ← 可编辑源码
│  ├─ src/
│  │  ├─ main.js      UI 状态机、控制台绑定、章节切换、键盘 / 触屏交互
│  │  ├─ scene.js     场景：鹈鹕 / 自行车 / 跑车、赛道、光照、动画与转场调度
│  │  ├─ models.js    程序化建模：鹈鹕骨架与姿态、自行车、跑车、路面道具
│  │  └─ style.css    电影化 UI 样式
│  ├─ index.html      页面骨架 + 内联 SVG 图标精灵
│  ├─ tools/inline.mjs 单文件打包脚本
│  ├─ package.json
│  └─ package-lock.json
├─ .nojekyll          ← 让 GitHub Pages 原样托管静态产物
└─ .gitignore
```

### 重新打包成单文件

```bash
cd source
npm install
npm run build
node tools/inline.mjs     # CSS / JS 内联进 dist/index.html
```

---

## 键盘操作

| 按键 | 功能 |
| --- | --- |
| `C` | 驾车出发（骑行 ⇄ 驾驶） |
| `M` | 自动驾驶 ⇄ 手动接管 |
| `V` | 切换镜头 |
| `Space` | 暂停 / 恢复（手动驾驶时为空格刹车） |
| `R` | 重置镜头 |
| `W` `A` `S` `D` / 方向键 | 油门、转向、刹车（手动模式） |

---

## 许可

代码与美术均为程序化生成，随仓库以公开形式发布。
