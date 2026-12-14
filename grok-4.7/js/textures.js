(function () {
  window.PelicanCinema = window.PelicanCinema || {};

  function createAsphaltTextures() {
    const THREE = window.THREE;
    const width = 1024;
    const height = 1024;

    // Color / Albedo canvas
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = width;
    colorCanvas.height = height;
    const ctx = colorCanvas.getContext('2d');

    // Deep dark asphalt base
    ctx.fillStyle = '#1b1f28';
    ctx.fillRect(0, 0, width, height);

    // Asphalt micro-aggregate grain
    for (let i = 0; i < 42000; i++) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      const v = 22 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle darker tire-wear tracks across 4 lanes
    const laneCenters = [0.16, 0.37, 0.63, 0.84];
    laneCenters.forEach((lc) => {
      const cx = lc * width;
      const grad = ctx.createLinearGradient(cx - 75, 0, cx + 75, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.28, 'rgba(7,9,13,0.38)');
      grad.addColorStop(0.5, 'rgba(18,22,30,0.06)');
      grad.addColorStop(0.72, 'rgba(7,9,13,0.38)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - 75, 0, 150, height);
    });

    // Subtle longitudinal asphalt seams
    ctx.strokeStyle = 'rgba(8, 10, 15, 0.45)';
    ctx.lineWidth = 3;
    [0.26, 0.5, 0.74].forEach((p) => {
      ctx.beginPath();
      ctx.moveTo(p * width, 0);
      ctx.lineTo(p * width, height);
      ctx.stroke();
    });

    // Crisp outer solid white shoulder lines
    ctx.fillStyle = 'rgba(240, 244, 250, 0.88)';
    ctx.fillRect(width * 0.045, 0, 14, height);
    ctx.fillRect(width * 0.955 - 14, 0, 14, height);

    // Double yellow center highway line
    ctx.fillStyle = '#f2b12e';
    ctx.fillRect(width * 0.5 - 15, 0, 11, height);
    ctx.fillRect(width * 0.5 + 4, 0, 11, height);

    // White dashed lane dividers (left pair & right pair)
    ctx.fillStyle = 'rgba(235, 240, 248, 0.82)';
    const dashCount = 4;
    const step = height / dashCount;
    for (let i = 0; i < dashCount; i++) {
      const y = i * step + step * 0.16;
      const h = step * 0.46;
      ctx.fillRect(width * 0.27 - 5, y, 10, h);
      ctx.fillRect(width * 0.73 - 5, y, 10, h);
    }

    // Roughness canvas (lower = shinier wet specular patches for blockbuster reflection)
    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = 512;
    roughCanvas.height = 512;
    const rctx = roughCanvas.getContext('2d');
    rctx.fillStyle = '#9a9a9a';
    rctx.fillRect(0, 0, 512, 512);

    // Glossy polished wheel tracks & subtle damp patches
    laneCenters.forEach((lc) => {
      const cx = lc * 512;
      const g = rctx.createLinearGradient(cx - 42, 0, cx + 42, 0);
      g.addColorStop(0, 'rgba(155,155,155,0)');
      g.addColorStop(0.5, 'rgba(62,62,62,0.75)');
      g.addColorStop(1, 'rgba(155,155,155,0)');
      rctx.fillStyle = g;
      rctx.fillRect(cx - 42, 0, 84, 512);
    });
    for (let i = 0; i < 65; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 16 + Math.random() * 44;
      const g = rctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(55,55,55,0.45)');
      g.addColorStop(1, 'rgba(150,150,150,0)');
      rctx.fillStyle = g;
      rctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    const map = new THREE.CanvasTexture(colorCanvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;

    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.anisotropy = 4;

    return { map, roughnessMap };
  }

  function createCarbonTexture() {
    const THREE = window.THREE;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#14171f';
    ctx.fillRect(0, 0, 64, 64);

    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        const alt = ((x + y) / 8) % 2 === 0;
        ctx.fillStyle = alt ? '#232833' : '#10131a';
        ctx.fillRect(x, y, 7, 7);
        ctx.fillStyle = alt ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(x, y, 7, 3);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createGlowSpriteTexture(innerColor, midColor) {
    const THREE = window.THREE;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, innerColor || 'rgba(255,255,255,1)');
    g.addColorStop(0.32, midColor || 'rgba(255,200,120,0.55)');
    g.addColorStop(0.7, 'rgba(255,120,40,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createSmokeTexture() {
    const THREE = window.THREE;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    g.addColorStop(0, 'rgba(245, 245, 250, 0.72)');
    g.addColorStop(0.45, 'rgba(210, 215, 225, 0.36)');
    g.addColorStop(1, 'rgba(180, 185, 200, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
  }

  function createHighwaySignTexture(mainText, subText) {
    const THREE = window.THREE;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0d4e36';
    ctx.fillRect(0, 0, 1024, 256);

    ctx.strokeStyle = '#eef7f2';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, 992, 224);

    // Route shield on left
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(48, 52, 118, 152);
    ctx.fillStyle = '#0d4e36';
    ctx.fillRect(56, 60, 102, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PCH', 107, 85);
    ctx.fillStyle = '#111';
    ctx.font = '900 76px sans-serif';
    ctx.fillText('1', 107, 174);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '900 62px "Segoe UI", sans-serif';
    ctx.fillText(mainText || 'PACIFIC COAST HWY', 200, 124);

    ctx.fillStyle = '#ffcf5c';
    ctx.font = '700 34px "Segoe UI", sans-serif';
    ctx.fillText(subText || 'SUNSET OVERDRIVE  •  HOLLYWOOD VISTA  ▲', 200, 188);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // Real-time animated CanvasTexture for the Supercar's interior digital cluster
  function createDashboardDisplay() {
    const THREE = window.THREE;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    let frameCounter = 0;

    function update(state) {
      frameCounter++;
      if (frameCounter % 2 !== 0) return; // 30Hz crisp cluster update

      const speedKmh = Math.max(0, Math.round(state.speedKmh || 0));
      const rpm = Math.max(0.08, Math.min(1, state.rpm || 0.2));
      const gear = state.gear || 'N';
      const autopilot = !!state.autopilot;
      const nitro = Math.max(0, Math.min(1, state.nitro ?? 1));
      const steer = state.steer || 0;
      const boosting = !!state.boosting;

      // Dark cockpit glass backing
      ctx.fillStyle = '#050912';
      ctx.fillRect(0, 0, 512, 192);

      // Subtle glowing horizon grid
      ctx.strokeStyle = 'rgba(45, 226, 255, 0.14)';
      ctx.lineWidth = 1;
      for (let y = 24; y < 192; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }

      // Left Gauge: RPM Tachometer Arc
      const cx1 = 104, cy1 = 104, r1 = 68;
      ctx.beginPath();
      ctx.arc(cx1, cy1, r1, Math.PI * 0.78, Math.PI * 2.22);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 12;
      ctx.stroke();

      const rpmEnd = Math.PI * (0.78 + 1.44 * rpm);
      const rpmGrad = ctx.createLinearGradient(30, 140, 170, 40);
      rpmGrad.addColorStop(0, '#2de2ff');
      rpmGrad.addColorStop(0.65, '#ff9d2e');
      rpmGrad.addColorStop(1, '#ff2d55');
      ctx.beginPath();
      ctx.arc(cx1, cy1, r1, Math.PI * 0.78, rpmEnd);
      ctx.strokeStyle = rpmGrad;
      ctx.lineWidth = 12;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 40px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(gear), cx1, cy1 + 10);
      ctx.fillStyle = '#7ea6c8';
      ctx.font = '700 13px sans-serif';
      ctx.fillText('GEAR', cx1, cy1 + 32);

      // Center: Speedometer + Mode Badge
      ctx.fillStyle = boosting ? '#4ef4ff' : '#ffffff';
      ctx.font = '900 66px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(speedKmh), 256, 108);

      ctx.fillStyle = '#ff9d2e';
      ctx.font = '800 15px sans-serif';
      ctx.fillText('KM / H', 256, 130);

      // Autopilot / Manual pill
      const badgeColor = autopilot ? '#19d3ff' : '#ff8c2b';
      ctx.fillStyle = autopilot ? 'rgba(25, 211, 255, 0.2)' : 'rgba(255, 140, 43, 0.22)';
      ctx.fillRect(172, 14, 168, 28);
      ctx.strokeStyle = badgeColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(172, 14, 168, 28);
      ctx.fillStyle = badgeColor;
      ctx.font = '800 14px sans-serif';
      ctx.fillText(autopilot ? 'AI AUTOPILOT' : 'MANUAL CONTROL', 256, 33);

      // Nitro Bar at center bottom
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(176, 152, 160, 12);
      ctx.fillStyle = boosting ? '#ff3b5c' : '#2de2ff';
      ctx.fillRect(176, 152, 160 * nitro, 12);
      ctx.fillStyle = '#a4c4df';
      ctx.font = '700 11px sans-serif';
      ctx.fillText('TWIN-TURBO NITRO', 256, 180);

      // Right Panel: Mini Lane Assist Radar
      const rx = 414, ry = 104;
      ctx.strokeStyle = 'rgba(45, 226, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx - 44, ry + 56);
      ctx.quadraticCurveTo(rx - 20 + steer * 24, ry, rx - 14 + steer * 38, ry - 60);
      ctx.moveTo(rx + 44, ry + 56);
      ctx.quadraticCurveTo(rx + 20 + steer * 24, ry, rx + 14 + steer * 38, ry - 60);
      ctx.stroke();

      // Ego car marker
      ctx.fillStyle = '#ff9d2e';
      ctx.fillRect(rx - 10, ry + 18, 20, 32);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12px sans-serif';
      ctx.fillText('PCH RADAR', rx, 32);

      texture.needsUpdate = true;
    }

    return { canvas, texture, update };
  }

  window.PelicanCinema.Textures = {
    createAsphaltTextures,
    createCarbonTexture,
    createGlowSpriteTexture,
    createSmokeTexture,
    createHighwaySignTexture,
    createDashboardDisplay
  };
})();
