# 源码（source/）

这是 [鹈鹕：公路之王 · PELICAN: KING OF THE ROAD](https://avaterxxx.github.io/pelican-ride-3d-hub/minimax-m4/) 的可编辑源码，
由 MiniMax-M4 从零生成，发布时原样收录（未做人工修改）。

## 构建

```bash
npm install          # 首次使用：安装 three + esbuild
npm run build        # node build.mjs → dist/pelican-cinema.html
```

`build.mjs` 做的事：用 esbuild 把 `three` 与 `src/main.js` 打成一个 IIFE（压缩），
再内联进 `src/index.template.html` 的 `/*__BUNDLE__*/` 占位处，产出一个**没有任何外部依赖的单文件**（约 897 KB）。

发布时把 `dist/pelican-cinema.html` 复制为上级目录的 `index.html` 即可。
已验证：本目录重新构建出的文件与仓库根目录的 `index.html` 逐字节一致。

## 目录

```
src/
  main.js             入口：各系统装配、主循环、指针 / 滚轮 / 触控输入
  game.js             主逻辑：骑行、上下车过场、驾驶（自动驾驶 / 人工接管）、碰撞、特效与声音驱动
  world.js            世界：天空、太阳、海洋、公路、地形、路边景物、时间预设
  road.js             公路中心线与地形剖面
  pelican.js          鹈鹕：程序化建模 + 姿态动画（翅膀 / 腿两段 IK、脖子、喙与喉囊、围巾）
  bike.js             自行车：程序化建模 + 动画
  car.js              敞篷跑车：程序化建模（可开合车门、内饰、方向盘、车灯、车轮）
  traffic.js          路上的其他车辆（双向车流），会避让前车与鹈鹕
  camera.js           镜头系统：导演模式自动分镜、固定机位、车载机位
  post.js             后期处理：HDR → 辉光 → 变形宽银幕拉丝 → 调色 / 暗角 / 颗粒 / 色散 / ACES
  fx.js               特效：贴图生成、粒子（烟尘 / 火花）、速度线、镜头光晕
  audio.js            声音：全部用 WebAudio 实时合成
  ui.js               界面：导演台面板、机位切换、状态显示、字幕、片头字卡、按键绑定
  util.js             通用数学与噪声工具
  index.template.html 页面模板（内联打包脚本用）
```

页面暴露了调试接口 `window.__pelican`（`advance(秒)` 可按固定步长推进游戏时间，`hold(true)` 暂停主循环），
是模型自测时留下的，不影响正常使用。
