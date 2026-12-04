# 源码（source/）

这是 [PELECANUS: COASTAL ESCAPE](https://avaterxxx.github.io/pelican-ride-3d-hub/glm-5.4/) 的可编辑源码，
由 GLM-5.4（ZCode）从零生成，发布时原样收录（未做人工修改）。

## 构建

```bash
npm install          # 首次使用：安装 three + vite + vite-plugin-singlefile
npm run dev          # 开发模式（热更新）
npm run build        # vite build → dist/index.html（单文件）
npm run preview      # 预览构建产物
```

`vite.config.js` 启用了 `vite-plugin-singlefile`，并把 `assetsInlineLimit` 拉满：
CSS、JS 与 three.js 全部内联进 `dist/index.html`，产出一个**没有任何外部依赖的单文件**（约 710 KB）。

发布时把 `dist/index.html` 复制为上级目录的 `index.html` 即可。
已验证：本目录重新构建出的文件与仓库根目录的 `index.html` 逐字节一致。

## 目录

```
index.html                页面骨架与电影级 HUD 界面（开发时直接打开它）
vite.config.js
src/
  main.js                 主渲染管线、Bloom 后期与一镜到底换车状态机
  styles.css              电影级暗色 UI、宽银幕黑边与交互样式
  camera/CameraDirector.js    自由可移动多机位导演镜头与过场分镜控制
  entities/Pelican.js         鹈鹕建模与 2-bone IK 骑行 / 步行 / 驾驶动画
  entities/Bicycle.js         特技公路自行车模型与 7 种特技
  entities/Supercar.js        全景天窗鸥翼门 GT 超跑、动态仪表盘内饰、自动驾驶与手动物理
  entities/ParticleSystem.js  氮气尾焰、漂移胎烟、碰撞火星与速度线粒子池
  world/Environment.js        天空穹顶、GLSL 动态波光海洋、跨海大桥远景与三种天气氛围
  world/RoadSystem.js         无限蜿蜒海岸公路曲面、悬崖棕榈路灯与 AI 车流
  audio/SoundEngine.js        纯 Web Audio API 程序化音效引擎
```

页面暴露了调试对象 `window.__pelicanApp`（`animate()` 为主循环，`clock` 可手动拨动以推进游戏时间），
是模型自测时留下的，不影响正常使用。
