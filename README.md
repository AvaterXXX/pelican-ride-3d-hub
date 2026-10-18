# PELICAN · RIDE / 鹈鹕公路

**在线试玩：** <https://avaterxxx.github.io/pelican-ride-3d/>
**GitHub 仓库：** <https://github.com/AvaterXXX/pelican-ride-3d>

[![PELICAN · RIDE 在线预览](preview.png)](https://avaterxxx.github.io/pelican-ride-3d/)

一个单文件、可离线运行的 Three.js 3D 互动网页：鹈鹕骑自行车、换乘敞篷跑车，并支持可移动电影镜头、自动/手动驾驶以及昼夜调节。

**Built by DeepSeek V4.1 Flash 1017 · ~16 h · approx. US$0.44**

## 构建信息

- **构建模型**：DeepSeek V4.1 Flash 1017
- **构建周期**：约 16 小时（2026-10-17 21:19 至 2026-10-18 13:22，含多轮调试、视觉验证与修复）
- **估算成本**：约 US$0.44
- 说明：时长为项目文件创建至最终构建之间的跨度；成本为估算值，不是平台账单金额。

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

> 这是按桌面键盘操作设计的体验，建议用桌面版 Chrome / Edge，并确保浏览器启用了 WebGL。手机上页面能显示，但完整镜头与驾驶操作仍以电脑为佳。

## 免费发布选项

这个项目是纯静态单文件：没有后端、数据库或外部资源请求。因此任意静态托管都可以免费跑起来，以下方案不需要买服务器。

### 1. EdgeOne Pages Drop（国内访问优先推荐）

腾讯云 EdgeOne 的静态托管拖放服务，官方说明免费、无需信用卡，支持拖放目录、自动签发 HTTPS，并提供 `.edgeone.app` 子域名和自定义域名。

1. 打开 <https://pages.edgeone.ai/zh/drop>
2. 注册 / 登录 EdgeOne 账号（按平台注册要求完成验证）
3. 把包含 `index.html` 的本项目文件夹拖进去
4. 获得免费网址，可选自定义子域名

适合：主要给国内朋友看，想尽量少配置。

> 用平台提供的 `.edgeone.app` 域名通常可以直接上线；如果之后绑定自己的域名并使用中国大陆节点，域名备案等合规要求请以腾讯云当前规则为准。

### 2. Cloudflare Pages（全球访问，推荐）

Cloudflare Pages 免费计划支持直接上传静态文件，自动 HTTPS 和全球 CDN。官方免费额度包含每月 500 次构建、每个站点最多 20,000 个文件、单文件最大 25 MiB；当前项目只有一个约 0.64 MB 的 HTML，完全够用。

1. 登录 <https://dash.cloudflare.com/>
2. Workers & Pages → Create → Pages → Upload assets
3. 上传包含 `index.html` 的项目根目录
4. 获得 `*.pages.dev` 地址，可绑定自己的域名

适合：想让各地访问都比较稳定，或以后绑定自己的域名。

### 3. itch.io（最适合当“游戏”发布）

itch.io 支持单个 HTML5 文件直接上传，官方文档明确说明：单文件 HTML 可以直接上传，不必压缩。平台会提供游戏详情页、全屏启动、截图和社区曝光位。

1. 打开 <https://itch.io/game/new>
2. Kind of Game 选择 **HTML Game**
3. 直接上传 `index.html`
4. 建议选择 **Click to launch in fullscreen**（全屏启动）
5. 上传封面后发布

适合：想按独立游戏的方式展示、收集反馈，或以后参加 Game Jam。

### 4. Netlify Drop（最省事的临时发布）

Netlify 免费计划 `$0`，有全球 CDN 和自定义域名；Drop 页面支持直接拖入一个文件夹即可上线。免费计划每月 300 credits，其中一次生产部署消耗 15 credits，简单展示完全足够。

1. 打开 <https://app.netlify.com/drop>
2. 把包含 `index.html` 的项目文件夹拖进去
3. 立刻得到 `*.netlify.app` 地址

适合：现在就想发一个链接给朋友测试，不想配置 Git。

### 5. GitHub Pages（本项目当前使用的发布方式）

GitHub Pages 对公开仓库免费，官方限制为站点最大 1 GB、每月约 100 GB 软带宽上限。适合把源码和成品一起托管，用 Git 管理版本。

本项目已发布在：

- 在线试玩：<https://avaterxxx.github.io/pelican-ride-3d/>
- 源码仓库：<https://github.com/AvaterXXX/pelican-ride-3d>

以后更新时：

1. 修改并重新构建 `index.html`
2. `git add -A && git commit -m "update"`
3. `git push origin main`
4. GitHub Pages 会自动重新发布

## 选择建议

| 需求 | 推荐 |
| --- | --- |
| 主要发给国内用户、操作最简单 | **EdgeOne Pages Drop** |
| 全球访问、以后绑自己的域名 | **Cloudflare Pages** |
| 当作独立游戏发布、获取反馈 | **itch.io** |
| 不想注册新平台、只想先给朋友看 | **Netlify Drop** |
| 想长期开源维护 | **GitHub Pages** |

国内网络访问海外托管服务（GitHub Pages、Netlify、Cloudflare 等）的速度和稳定性会因地区、运营商而异；如果主要受众在国内，优先尝试 EdgeOne Pages。

> 免费套餐的额度和地区可用性可能随时间调整，正式发布前请以各平台当前的官方定价 / 限制页面为准。

## 官方资料

- [EdgeOne Pages Drop 发布说明](https://pages.edgeone.ai/zh/resources/announcing-pages-drop-free-static-website-hosting)
- [Cloudflare Pages 免费计划限制](https://developers.cloudflare.com/pages/platform/limits/)
- [itch.io HTML5 上传文档](https://itch.io/docs/creators/html5)
- [Netlify 定价（Free 计划）](https://www.netlify.com/pricing/)
- [Netlify Drop 快速开始](https://docs.netlify.com/start/quickstarts/netlify-drop-quickstart/)
- [GitHub Pages 使用限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
