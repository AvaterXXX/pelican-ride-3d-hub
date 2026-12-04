# PELECANUS: COASTAL ESCAPE · 好莱坞海岸狂飙（GLM-5.4 版）

**在线试玩：** <https://avaterxxx.github.io/pelican-ride-3d-hub/glm-5.4/>
**目录（GitHub）：** <https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/glm-5.4>

[![PELECANUS: COASTAL ESCAPE 在线预览](preview.png)](https://avaterxxx.github.io/pelican-ride-3d-hub/glm-5.4/)

一个**单文件、可离线运行**的 Three.js 3D 互动网页：一只戴墨镜、系红围巾的鹈鹕骑着特技公路车，
在黄金日落的海岸高架公路上巡航，可以随时切到午夜霓虹或雷暴追击。
点「🏎️ 换开汽车」，它滑行停靠、下车、走向一辆鸥翼门 GT 超跑、跃入驾驶座、关门点火，开始飙车；
也可以随时停靠换回自行车。全模式可拖动镜头，车内外多种机位，自动驾驶与人工手动接管随时切换。

**100% built with ZCode · GLM-5.4 · 54 min 35 s · ≈ 5.78 M tokens · 0 外部美术素材**

> 本目录是同题材作品的 **GLM-5.4 版本**，与其余五个版本同题不同模型，见文末「同一道题的六个版本」。
> 六个版本的总入口：<https://avaterxxx.github.io/pelican-ride-3d-hub/>
> 所有模型、场景、材质、音效均由代码程序化生成，不含任何外部贴图或模型文件。

---

## 构建信息

| 项目 | 数据 |
| --- | --- |
| 构建工具 | ZCode Desktop 0.18.0（Windows，内置浏览器实测） |
| 构建模型 | `GLM-5.4`（智谱 BigModel 个人 Coding Plan 订阅，不按 token 计费） |
| 推理档位 | `max` |
| 构建时段 | 2026-12-01 14:18:45 → 15:13:20（**54 分 35 秒**） |
| 有效生成 | 一轮对话、一条提示词一次成型，中途无需人工介入；模型请求累计 50 min 34 s（占 92.6%） |
| 模型请求 | 48 次 LLM 调用 · 77 次工具调用（Edit 23 · Write 15 · 浏览器自动化 25 · Bash 10 · Read 2 · 其它 2） |
| 上下文峰值 | 186,439 tokens |
| 外部依赖 | 仅 `three`（构建期打包进单文件），运行时零依赖 |

### 过程

| 阶段 | 时间 | 内容 |
| --- | --- | --- |
| 搭建 | 14:18 → 14:45 | 规划 → 装依赖 → 环境、公路、音效、粒子 → 鹈鹕 / 自行车 / 超跑 → 镜头系统 → HUD 与主引擎，14:45 首次打包出单文件 |
| 首轮巡检与重构 | 14:45 → 14:58 | 内置浏览器截图发现过曝、初始机位偏后、按钮换行；调 Bloom 阈值、重塑鹈鹕建模与翅膀 IK、精简渲染管线后重新打包 |
| 复检与精修 | 14:58 → 15:05 | 逐项实测 7 种特技、换车过场、车内外视角；抬高车顶加装天窗、调整主驾视野与大灯光柱 |
| 收尾 | 15:05 → 15:13 | 最后两项复检（副驾特写、午夜霓虹下手动接管与换回单车）后输出交付说明 |

### Token 用量明细

数据来源：ZCode 本地用量记录（`model_usage` 表）逐条聚合（n = 48）。

| 计量项 | Tokens | 占输入比 | 说明 |
| --- | ---: | ---: | --- |
| 新鲜输入（未命中缓存） | 158,584 | 2.80 % | 每轮新增的提示词与上下文 |
| 缓存命中输入 | 5,502,080 | **97.20 %** | 复用已缓存前缀 |
| 缓存写入 | 0 | 0.00 % | 记录中缓存写入恒为 0 |
| **输入合计** | **5,660,664** | 100 % | |
| **输出**（含思维链） | **117,159** | 占总量 2.03 % | 接口未单列推理 token |
| **Token 总量** | **5,777,823** | | |

> 缓存命中率 **97.20%** —— 566 万输入里只有 15.9 万是真正新增的，其余全部命中前缀缓存。
>
> **未计入**：有 2 次已完成的请求没有回报用量（14:20–14:23 的长规划输出、14:57–14:58 的一次批量修改），
> 实际总量略高于此。另有 1 次请求触发速率限制后重试 2 次成功，重试本身不计。

---

## 亮点

| 能力 | 说明 |
| --- | --- |
| 场景 | 太平洋海岸一号公路：无限弯曲的湿润反光海岸高架、悬崖与加州棕榈、GLSL 动态波光海洋、跨海悬索大桥与城市天际线、盘旋海鸥、AI 车流 |
| 电影氛围 | 黄金日落 / 午夜霓虹 / 雷暴追击，三种一键切换（雷暴含动态斜雨丝与周期闪电雷鸣） |
| 后期 | ACES Filmic 色调映射、高阈值 Bloom、2.39:1 宽银幕黑边（`L`）、0.28x 子弹时间（`T`）、高速动态 FOV、速度线粒子与镜头微震 |
| 音效 | 纯 Web Audio API 合成：V8 引擎、车铃、鹈鹕鸣叫、鸥翼门液压、漂移胎噪、雷声 |
| 鹈鹕 | 流线长喙与动态喉囊、金色飞行员墨镜开关（`G`）、迎风飘舞的红围巾、双腿与双翼 2-bone IK（精确踩踏板、握车把 / 方向盘） |
| 自行车特技 | 7 种（`1`–`7`）：巡航骑行、涡轮冲刺、单轮翘头、展翅无手、空中飞跃、极速甩尾、前轮倒立；骑行节奏倍率 0.5x–1.8x |
| 换车过场 | 「换开汽车」（`V`）：滑行停靠 → 鸥翼门液压掀开 84° → 下车走向车门 → 跃入桶形驾驶座 → 关门点火起步；可随时停靠换回 |
| 镜头 | 自行车 5 机位（电影智能运镜 / 自由环绕 / 低空英雄追拍 / 海岸侧面跟拍 / 无人机航拍）；汽车 6 机位（车尾追拍 / 环拍 / 航拍 / 自由环绕 + 车内主驾 POV / 副驾特写）；全模式左键拖拽、滚轮缩放、右键升降、双击回正 |
| 驾驶 | 默认自动驾驶（自动巡航、侦测慢车并变道超车）；`P` 或直接按 `WASD` 无缝接管；`Space` 手刹漂移、`Shift` 氮气冲刺 |

## 快速开始

```bash
cd source
npm install          # 安装依赖（three + vite + vite-plugin-singlefile）
npm run dev          # 开发模式（热更新）
npm run build        # 产出单文件 dist/index.html
```

把 `source/dist/index.html` 复制为仓库根目录的 `index.html` 即完成发布更新。
已验证：从本目录 `source/` 重新构建出的文件与 `index.html` 逐字节一致。

## 文件结构

```text
glm-5.4/
├─ index.html         ← 部署用成品：整个网页压进一个文件（710 KB，零外部请求）
├─ preview.png        ← 预览图（骑行）
├─ preview-car.png    ← 预览图（驾驶）
├─ source/            ← 可编辑源码
│  ├─ index.html                 页面骨架与电影级 HUD 界面
│  ├─ src/
│  │  ├─ main.js                 主渲染管线、Bloom 后期与一镜到底换车状态机
│  │  ├─ styles.css              电影级暗色 UI、宽银幕黑边与交互样式
│  │  ├─ camera/CameraDirector.js    自由可移动多机位导演镜头与过场分镜控制
│  │  ├─ entities/Pelican.js         鹈鹕建模与 2-bone IK 骑行 / 步行 / 驾驶动画
│  │  ├─ entities/Bicycle.js         特技公路自行车模型与 7 种特技
│  │  ├─ entities/Supercar.js        全景天窗鸥翼门 GT 超跑、动态仪表盘内饰、自动驾驶与手动物理
│  │  ├─ entities/ParticleSystem.js  氮气尾焰、漂移胎烟、碰撞火星与速度线粒子池
│  │  ├─ world/Environment.js        天空穹顶、GLSL 动态波光海洋、跨海大桥远景与三种天气氛围
│  │  ├─ world/RoadSystem.js         无限蜿蜒海岸公路曲面、悬崖棕榈路灯与 AI 车流
│  │  └─ audio/SoundEngine.js        纯 Web Audio API 程序化音效引擎
│  ├─ vite.config.js             vite + vite-plugin-singlefile（base: './'，资源全部内联）
│  ├─ package.json
│  ├─ package-lock.json
│  └─ README.md                  源码说明
├─ .nojekyll          ← 让 GitHub Pages 原样托管静态产物
├─ .gitignore
└─ README.md
```

- **本地打开**：双击 `index.html` 即可，不需要服务器，也不需要联网。
- **发布**：随总仓库 [`pelican-ride-3d-hub`](https://github.com/AvaterXXX/pelican-ride-3d-hub) 一起发布（GitHub Pages，`main` 分支根目录），线上地址为 <https://avaterxxx.github.io/pelican-ride-3d-hub/glm-5.4/>。

## 键盘操作

| 按键 / 操作 | 功能 |
| --- | --- |
| 左键拖拽 / 滚轮 / 右键拖拽 | 任何机位下旋转 / 缩放 / 升降镜头，双击回正 |
| `1`–`7` | 自行车动作：巡航 / 涡轮冲刺 / 单轮翘头 / 展翅无手 / 空中飞跃 / 极速甩尾 / 前轮倒立 |
| `V` | 换开汽车 / 停靠换回自行车 |
| `C` | 循环切换机位 |
| `P` | 自动驾驶 / 手动接管（自动驾驶中直接按驾驶键也会接管） |
| `W` `S` `A` `D` 或方向键 | 油门 / 刹车 / 转向（手动接管时） |
| `Space` / `Shift` | 手刹漂移 / 氮气冲刺 |
| `L` / `T` | 宽银幕黑边 / 子弹时间慢动作 |
| `G` / `H` | 墨镜开关 / 隐藏面板 |

## 提示词

> 你给我做一个网页 3D展示的鹈鹕骑自行车 注意镜头应该可以移动，且整体感觉要类似好莱坞大片 背景等内容你自行创造 功能以及自行车动作等应该有多种选项
> 同时应该存在骑车按钮，点击后鹈鹕从自行车上下来进入骑车驾驶位开始开汽车 这里应该有车内视角和车外视角多种可选 也可以自动驾驶以及人工手动接管驾驶
> 放到glm5.4目录中

（前两行与其余版本完全相同，最后一行是本次追加的目录要求。）

---

## 同一道题的六个版本

六个版本现已合并进同一个仓库 [`pelican-ride-3d-hub`](https://github.com/AvaterXXX/pelican-ride-3d-hub)，每个版本一个目录；
总入口与完整对照表见 <https://avaterxxx.github.io/pelican-ride-3d-hub/>。

| 版本 | 构建模型 | 构建工具 | 耗时 | Token | 进入 |
| --- | --- | --- | ---: | ---: | --- |
| DeepSeek 版 | DeepSeek V4.1 Flash 1017 | dsh | 38 min 38 s | ≈ 80.73 M | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/deepseek-v4.1-flash-1017/) |
| MiniMax 版 | MiniMax M3.1 Flash | MiniMax Code | 58 min 51 s | ≈ 101.15 M | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/minimax-m3.1-flash/) |
| GLM 版 | GLM-5.3-Flash | ZCode | 65 min 56 s | ≈ 11.06 M | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/glm-5.3-flash/) |
| Kimi 版 | Kimi K3.1 Pro | Kimi Code Desktop | ~2 h 52 min | ≈ 37.07 M | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/kimi-k3.1-pro/) |
| GLM 版 | GLM-5.4 | ZCode | 54 min 35 s | ≈ 5.78 M | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/glm-5.4/) |
| MiniMax 版 | MiniMax-M4 | MiniMax Code | ~2 h 11 min（有效生成） | ≈ 51.10 M | [进入](https://avaterxxx.github.io/pelican-ride-3d-hub/minimax-m4/) |

Token 为「输入（含缓存命中）+ 输出」的合计；耗时与 Token 取自各版本的会话日志（Kimi 版取自其 README），明细见各目录的 README。

---

## 许可

代码与美术均为程序化生成，随仓库以公开形式发布。
