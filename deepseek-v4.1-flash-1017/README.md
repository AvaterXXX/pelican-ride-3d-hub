# PELICAN · RIDE / 鹈鹕公路

**在线试玩：** <https://avaterxxx.github.io/pelican-ride-3d-hub/deepseek-v4.1-flash-1017/>
**目录（GitHub）：** <https://github.com/AvaterXXX/pelican-ride-3d-hub/tree/main/deepseek-v4.1-flash-1017>

[![PELICAN · RIDE 在线预览](preview.png)](https://avaterxxx.github.io/pelican-ride-3d-hub/deepseek-v4.1-flash-1017/)

一个单文件、可离线运行的 Three.js 3D 互动网页：鹈鹕骑自行车、换乘敞篷跑车，并支持可移动电影镜头、自动/手动驾驶以及昼夜调节。

**100% built with DeepSeek V4.1 Flash 1017 · ~2 h · approx. US$2.44**

## 构建信息

- **构建模型**：DeepSeek V4.1 Flash 1017
- **构建耗时**：约 2 小时（含编码、调试、视觉验证与修复）
- **构建成本**：约 US$2.44

## 文件结构

```text
pelican-ride-app/
├─ index.html           ← 部署用成品，整个游戏都在这一个文件里
├─ source/              ← 可编辑源码
│  ├─ src/
│  ├─ build.mjs
│  ├─ build.cmd
│  ├─ inline.mjs
│  ├─ package.json
│  ├─ package-lock.json
│  └─ node_modules/
├─ .gitignore
└─ README.md
```

- **本地打开**：双击 `index.html` 即可，不需要服务器。
- **发布时**：把 `index.html` 作为站点入口；GitHub Pages 可直接从仓库根目录发布。
- **重新构建**：

```powershell
cd source
# 首次使用或 node_modules 丢失时：
npm install

node build.mjs
Copy-Item dist\pelican-ride.html ..\index.html -Force
```

`index.html` 是完整成品；`source/` 只用于继续修改。

## 操作

| 按键 / 操作 | 功能 |
| --- | --- |
| 鼠标拖拽 / 滚轮 | 移动、缩放镜头 |
| `1`–`9` | 切换当前载具的镜头 |
| `Space` | 上车 / 下车 |
| `W` | 油门 |
| `S` | 刹车 |
| `A` / `D` | 左转 / 右转 |
| `P` | 自动驾驶 / 手动驾驶 |
| `N` | 循环白昼、黄金时刻、黄昏、星夜 |
| `H` | 隐藏 / 显示全部界面 |
| `M` | 静音 / 取消静音 |