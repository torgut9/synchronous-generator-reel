/* ============================================================================
 *  SYNCHRONOUS GENERATOR — FULL-BLEED 3D CEL-SHADED CINEMATIC WORLD (Three.js)
 *  ITERATION 2: Silky C1/C2 Spline Camera, Dense Continuous Animation,
 *               Balanced Cel Lighting, Jagged HV Lightning & Zero-Clip Framing
 *  100% Deterministic: ZERO requestAnimationFrame / Math.random / Date.now
 * ============================================================================ */
(function () {
  "use strict";

  const W = 1080;
  const H = 1920;

  // --------------------------------------------------------------------------
  // Deterministic math & easing helpers
  // --------------------------------------------------------------------------
  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }
  function lerp(a, b, u) {
    return a + (b - a) * clamp01(u);
  }
  function smoothstep(u) {
    const x = clamp01(u);
    return x * x * (3 - 2 * x);
  }
  function smootherstep(u) {
    const x = clamp01(u);
    return x * x * x * (x * (x * 6 - 15) + 10);
  }
  function easeOutBack(u) {
    const x = clamp01(u);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }
  function hash01(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }
  function smoothPulse(t, t0, t1, ramp) {
    const r = ramp || 0.35;
    return smoothstep((t - t0) / r) * (1 - smoothstep((t - t1) / r));
  }

  // Exact analytic integral of a raised-cosine slowdown dip for deterministic variable-speed spin
  function dipIntegral(t, a, b) {
    if (t <= a) return 0;
    const len = b - a;
    if (t >= b) return 0.5 * len;
    const x = t - a;
    return 0.5 * x - (len / (4 * Math.PI)) * Math.sin((2 * Math.PI * x) / len);
  }

  // Deterministic cumulative shaft angle (rad)
  function computeShaftAngle(t) {
    const baseSpeed = 4.8;
    const slow1 = dipIntegral(t, 51.6, 58.2) * 3.25; // Scene 4 frequency drop
    const slow2 = dipIntegral(t, 74.5, 84.2) * 1.55; // Scene 5 heavy A/C load drag
    return baseSpeed * t - slow1 - slow2;
  }

  // --------------------------------------------------------------------------
  // Cel-Shaded Gradient Map & Procedural Canvas Textures (100% Deterministic)
  // --------------------------------------------------------------------------
  function createToonGradient() {
    // Crisp 3-band cel shading tuned for calibrated ~1.0 daylight rig (rich saturated tones, zero whiteout!)
    const data = new Uint8Array([
      105, 105, 105, 255,
      175, 175, 175, 255,
      244, 244, 244, 255,
    ]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  function makeCanvasTex(w, h, drawFn, repeatX, repeatY) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    if (repeatX || repeatY) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX || 1, repeatY || 1);
    }
    tex.needsUpdate = true;
    return tex;
  }

  function createSkyTexture() {
    return makeCanvasTex(32, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.0, "#2A8CE2");
      g.addColorStop(0.28, "#52B2F8");
      g.addColorStop(0.47, "#9AD8FC");
      g.addColorStop(0.54, "#DDF2FF");
      g.addColorStop(0.62, "#A8DBA2");
      g.addColorStop(1.0, "#4BA349");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }

  function createPoleLetterTex(letter, bgHex, offsetXFrac, rotRad) {
    const fx = typeof offsetXFrac === "number" ? offsetXFrac : 0.5;
    const rot = typeof rotRad === "number" ? rotRad : 0;
    return makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#151E30";
      ctx.lineWidth = 18;
      ctx.strokeRect(9, 9, w - 18, h - 18);
      ctx.save();
      ctx.translate(w * fx, h / 2);
      if (rot !== 0) ctx.rotate(rot);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "900 148px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "#151E30";
      ctx.lineWidth = 14;
      ctx.strokeText(letter, 0, 8);
      ctx.fillText(letter, 0, 8);
      ctx.restore();
    });
  }

  function createPlaqueTex(label, bgHex, txtHex) {
    return makeCanvasTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#141B2D";
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.fillStyle = txtHex || "#141B2D";
      ctx.font = "900 72px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, w / 2, h / 2 + 4);
    });
  }

  function createIndustrialWallTex() {
    return makeCanvasTex(512, 512, (ctx, w, h) => {
      // Rich cel-shaded industrial ribbed slate-blue power plant interior wall
      ctx.fillStyle = "#7D92AB";
      ctx.fillRect(0, 0, w, h);

      // Vertical architectural steel ribs
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = "#6C829C";
        ctx.fillRect(x, 0, 10, h);
        ctx.fillStyle = "#8FA4BC";
        ctx.fillRect(x + 10, 0, 5, h);
      }

      // Lower concrete dado wainscot band
      ctx.fillStyle = "#5B6F87";
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
      ctx.fillStyle = "#FFC42E";
      ctx.fillRect(0, h * 0.72 - 8, w, 10);
      ctx.fillStyle = "#1A2538";
      ctx.fillRect(0, h * 0.72 - 12, w, 4);
      ctx.fillRect(0, h * 0.72 + 2, w, 4);

      // Upper industrial clerestory skylight windows
      for (let i = 0; i < 4; i++) {
        const wx = 26 + i * 122;
        const wy = 44;
        const ww = 92;
        const wh = 104;
        ctx.fillStyle = "#1E2B40";
        ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
        const wg = ctx.createLinearGradient(0, wy, 0, wy + wh);
        wg.addColorStop(0, "#8AD4FC");
        wg.addColorStop(1, "#D2F0FF");
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = "#2A3A54";
        ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
        ctx.fillRect(wx, wy + wh / 2 - 3, ww, 6);
      }

      // Horizontal structural girder beam line
      ctx.fillStyle = "#485B73";
      ctx.fillRect(0, 182, w, 18);
      ctx.fillStyle = "#1B2538";
      ctx.fillRect(0, 180, w, 4);
      ctx.fillRect(0, 200, w, 4);
    });
  }

  function createCopperWindTex(baseHex, stripeHex) {
    return makeCanvasTex(
      128,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = stripeHex;
        for (let y = 0; y < h; y += 16) {
          ctx.fillRect(0, y, w, 6);
        }
        ctx.strokeStyle = "rgba(21,30,48,0.48)";
        ctx.lineWidth = 3;
        for (let y = 0; y < h; y += 16) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      },
      2,
      3
    );
  }

  function createShaftStripeTex() {
    return makeCanvasTex(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = "#CFDCEB";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#2B3A52";
        for (let i = -256; i < 512; i += 64) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + 24, 0);
          ctx.lineTo(i + 152, h);
          ctx.lineTo(i + 128, h);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = "#FFC42E";
        for (let i = -256; i < 512; i += 128) {
          ctx.beginPath();
          ctx.moveTo(i + 24, 0);
          ctx.lineTo(i + 35, 0);
          ctx.lineTo(i + 163, h);
          ctx.lineTo(i + 152, h);
          ctx.closePath();
          ctx.fill();
        }
      },
      1,
      3
    );
  }

  function createWaterTex() {
    return makeCanvasTex(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = "#1FA2D9";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#4AC6F5";
        for (let i = 0; i < 14; i++) {
          const x = (i * 53) % w;
          const y = (i * 29) % h;
          ctx.beginPath();
          ctx.roundRect(x, y, 64, 11, 5);
          ctx.fill();
        }
        ctx.fillStyle = "rgba(255,255,255,0.82)";
        for (let i = 0; i < 10; i++) {
          const x = (i * 71 + 16) % (w - 44);
          const y = (i * 41 + 8) % (h - 14);
          ctx.beginPath();
          ctx.roundRect(x, y, 46, 7, 4);
          ctx.fill();
        }
      },
      2,
      8
    );
  }

  function createWaterfallTex() {
    return makeCanvasTex(
      128,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = "#3DBEEB";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#D4F6FF";
        for (let i = 0; i < 18; i++) {
          const x = (i * 23) % (w - 14);
          const y = (i * 37) % h;
          ctx.fillRect(x, y, 12, 56);
        }
        ctx.fillStyle = "#FFFFFF";
        for (let i = 0; i < 12; i++) {
          const x = (i * 31 + 7) % (w - 10);
          const y = (i * 53 + 12) % h;
          ctx.fillRect(x, y, 7, 76);
        }
      },
      3,
      2
    );
  }

  function createBuildingWindowTex(cols, rows, baseColor, winLitColor) {
    return makeCanvasTex(256, 512, (ctx, w, h) => {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);
      const padX = 20;
      const padY = 24;
      const cellW = (w - padX * 2) / cols;
      const cellH = (h - padY * 2) / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = padX + c * cellW + 5;
          const y = padY + r * cellH + 6;
          const ww = cellW - 10;
          const wh = cellH - 12;
          ctx.fillStyle = "#172033";
          ctx.fillRect(x - 2, y - 2, ww + 4, wh + 4);
          ctx.fillStyle = winLitColor;
          ctx.fillRect(x, y, ww, wh);
        }
      }
    });
  }

  function createWindowEmissiveTex(cols, rows) {
    return makeCanvasTex(256, 512, (ctx, w, h) => {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, w, h);
      const padX = 20;
      const padY = 24;
      const cellW = (w - padX * 2) / cols;
      const cellH = (h - padY * 2) / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = padX + c * cellW + 5;
          const y = padY + r * cellH + 6;
          const ww = cellW - 10;
          const wh = cellH - 12;
          const k = hash01(r * 19 + c * 7 + cols);
          ctx.fillStyle = k > 0.16 ? "#FFD54F" : "#7B6124";
          ctx.fillRect(x, y, ww, wh);
        }
      }
    });
  }

  function createDynamicAvrController() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 384;
    const ctx = c.getContext("2d");
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    let lastKey = "";

    function draw(line1, line2, col1, col2, ledColors, headerBg) {
      const key = line1 + "|" + line2 + "|" + col1 + "|" + col2 + "|" + headerBg;
      if (key === lastKey) return;
      lastKey = key;

      const w = 256;
      const h = 384;
      ctx.fillStyle = "#223047";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#141B2D";
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);

      ctx.fillStyle = headerBg || "#2EA8FF";
      ctx.fillRect(24, 24, w - 48, 62);
      ctx.strokeStyle = "#141B2D";
      ctx.lineWidth = 6;
      ctx.strokeRect(24, 24, w - 48, 62);
      ctx.fillStyle = "#141B2D";
      ctx.font = "900 40px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("AVR / DC", w / 2, 57);

      ctx.fillStyle = "#0E1626";
      ctx.fillRect(24, 108, w - 48, 128);
      ctx.strokeStyle = col1;
      ctx.lineWidth = 5;
      ctx.strokeRect(24, 108, w - 48, 128);
      ctx.fillStyle = col1;
      ctx.font = "900 38px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(line1, w / 2, 155);
      ctx.fillStyle = col2;
      ctx.font = "800 26px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(line2, w / 2, 204);

      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ledColors[i];
        ctx.beginPath();
        ctx.arc(64 + i * 64, 272, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#141B2D";
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.fillStyle = "#141B2D";
      for (let y = 310; y < 358; y += 14) {
        ctx.fillRect(32, y, w - 64, 7);
      }
      tex.needsUpdate = true;
    }

    draw("13.8 kV", "EXCITER ON", "#22C55E", "#2EA8FF", ["#22C55E", "#2EA8FF", "#FFC42E"], "#2EA8FF");
    return { tex: tex, draw: draw };
  }

  function createHazardFloorTex() {
    return makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = "#8C9DB2";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#FFC42E";
      ctx.lineWidth = 22;
      ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = "#1B2538";
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.strokeRect(25, 25, w - 50, h - 50);
    });
  }

  function createClapboardTex() {
    return makeCanvasTex(
      128,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = "#F3BF38";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#DDA222";
        for (let y = 0; y < h; y += 22) {
          ctx.fillRect(0, y + 17, w, 5);
        }
      },
      2,
      2
    );
  }

  function createWoodFloorTex() {
    return makeCanvasTex(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = "#B87A45";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#7C4B24";
        ctx.lineWidth = 4;
        for (let y = 0; y < h; y += 32) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
      },
      2,
      2
    );
  }

  // --------------------------------------------------------------------------
  // Terrain Height Field (Flat in all 3 zones, carved river, scenic mountains!)
  // --------------------------------------------------------------------------
  function riverCenterX(z) {
    if (z < -19) return -4;
    const u = (z + 19) / 85;
    return -4 - 28 * Math.pow(clamp01(u), 0.72) - Math.sin(u * Math.PI * 2.1) * 5.2;
  }

  function terrainHeight(x, z) {
    const dHouse = Math.hypot((x + 62) / 17, (z - 18) / 16);
    const dPlant = Math.hypot((x - 6) / 34, (z - 1) / 18);
    const dCity = Math.hypot((x - 82) / 32, (z + 6) / 28);
    const flatMask =
      smoothstep((dHouse - 0.85) / 0.55) *
      smoothstep((dPlant - 0.88) / 0.55) *
      smoothstep((dCity - 0.88) / 0.55);

    let h =
      (Math.sin(x * 0.045 + 0.6) * Math.cos(z * 0.055) * 4.5 +
        Math.sin(x * 0.09 - z * 0.07) * 2.0 +
        2.6) *
      flatMask;

    if (z < -22) {
      const mRamp = smoothstep((-22 - z) / 24);
      const damValley = smoothstep((Math.abs(x + 4) - 14) / 11);
      const ridge =
        (18 +
          14 * Math.abs(Math.sin(x * 0.052 + 0.4)) +
          8 * Math.cos(z * 0.045 + x * 0.03)) *
        mRamp *
        (0.24 + 0.76 * damValley);
      h = Math.max(h, ridge);
    }

    // Natural canyon abutment hills flanking BOTH sides of the hydro dam so reservoir lake is cradled inside mountains!
    const leftAbut = Math.exp(-Math.pow((x + 27) / 14, 2) - Math.pow((z + 36) / 18, 2)) * 22.0;
    const leftRidge = Math.exp(-Math.pow((x + 48) / 22, 2) - Math.pow((z + 44) / 24, 2)) * 25.0;
    const rightAbut = Math.exp(-Math.pow((x - 19) / 14, 2) - Math.pow((z + 42) / 22, 2)) * 21.0;
    h = Math.max(h, leftAbut, leftRidge, rightAbut);

    if (z > -21 && z < 88) {
      const rx = riverCenterX(z);
      const distR = Math.abs(x - rx);
      const riverCut = 1 - smoothstep((distR - 3.6) / 4.2);
      h = lerp(h, -1.5, riverCut);
    }

    if (z <= -30 && z >= -95 && Math.abs(x + 4) < 17) {
      const resMask = 1 - smoothstep((Math.abs(x + 4) - 11) / 6);
      h = lerp(h, 6.0, resMask);
    }

    return h;
  }

  // --------------------------------------------------------------------------
  // Helper: Build crisp sharp-cornered multi-segment jagged 3D lightning bolt
  // --------------------------------------------------------------------------
  function buildJaggedBoltGroup(pts, radius, mat) {
    const g = new THREE.Group();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      if (len < 0.001) continue;
      const rTop = radius * (1 - (i + 1) / (pts.length + 1) * 0.45);
      const rBot = radius * (1 - i / (pts.length + 1) * 0.45);
      const segGeo = new THREE.CylinderGeometry(rTop, rBot, len, 5);
      const seg = new THREE.Mesh(segGeo, mat);
      seg.position.copy(a).add(b).multiplyScalar(0.5);
      seg.quaternion.setFromUnitVectors(up, dir.clone().normalize());
      g.add(seg);
    }
    return g;
  }

  // --------------------------------------------------------------------------
  // Main 3D World Initialization
  // --------------------------------------------------------------------------
  function initWorld3D(canvas) {
    const renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x52b2f8, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x9bd7ff, 0.00082);

    const camera = new THREE.PerspectiveCamera(56, W / H, 0.35, 580);
    camera.position.set(-60, 7, 36);

    const gradMap = createToonGradient();
    const inkEdgeMat = new THREE.LineBasicMaterial({ color: 0x141b2d });
    const inkHullMat = new THREE.MeshBasicMaterial({
      color: 0x141b2d,
      side: THREE.BackSide,
    });

    function toonMat(colorHex, extra) {
      return new THREE.MeshToonMaterial(
        Object.assign({ color: colorHex, gradientMap: gradMap }, extra || {})
      );
    }

    function addCel(parent, geo, mat, opts) {
      const o = opts || {};
      const mesh = new THREE.Mesh(geo, mat);
      if (o.pos) mesh.position.set(o.pos[0], o.pos[1], o.pos[2]);
      if (o.rot) mesh.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
      if (o.scale) {
        if (typeof o.scale === "number") mesh.scale.setScalar(o.scale);
        else mesh.scale.set(o.scale[0], o.scale[1], o.scale[2]);
      }
      if (o.edges !== false) {
        const thresh = typeof o.edges === "number" ? o.edges : 24;
        const eGeo = new THREE.EdgesGeometry(geo, thresh);
        const lines = new THREE.LineSegments(eGeo, inkEdgeMat);
        mesh.add(lines);
      }
      if (o.hull && o.hull > 0) {
        geo.computeBoundingBox();
        const bb = geo.boundingBox;
        const sx = Math.max(0.15, bb.max.x - bb.min.x);
        const sy = Math.max(0.15, bb.max.y - bb.min.y);
        const sz = Math.max(0.15, bb.max.z - bb.min.z);
        const cx = (bb.max.x + bb.min.x) * 0.5;
        const cy = (bb.max.y + bb.min.y) * 0.5;
        const cz = (bb.max.z + bb.min.z) * 0.5;
        const hull = new THREE.Mesh(geo, inkHullMat);
        const fx = (sx + o.hull * 2) / sx;
        const fy = (sy + o.hull * 2) / sy;
        const fz = (sz + o.hull * 2) / sz;
        hull.scale.set(fx, fy, fz);
        hull.position.set(cx * (1 - fx), cy * (1 - fy), cz * (1 - fz));
        mesh.add(hull);
      }
      parent.add(mesh);
      return mesh;
    }

    // ------------------------------------------------------------------------
    // CALIBRATED DAYLIGHT LIGHTING RIG (~1.0 total — rich cel saturation!)
    // ------------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight(0xd0ebff, 0x2d5e31, 0.38);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4dc, 0.56);
    sunLight.position.set(55, 110, 75);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x7ab8f5, 0.16);
    rimLight.position.set(-70, 48, -60);
    scene.add(rimLight);

    const skyGeo = new THREE.SphereGeometry(350, 24, 18);
    const skyMat = new THREE.MeshBasicMaterial({
      map: createSkyTexture(),
      side: THREE.BackSide,
      fog: false,
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(14, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff099, fog: false })
    );
    sunDisc.position.set(110, 125, -165);
    scene.add(sunDisc);

    // ------------------------------------------------------------------------
    // TERRAIN, WINDING RIVER, ANIMATED FOAM, COHESIVE CLOUDS, ROAD & SWAYING TREES
    // ------------------------------------------------------------------------
    const terrainGeo = new THREE.PlaneGeometry(340, 260, 84, 64);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    const colArr = new Float32Array(posAttr.count * 3);
    const cMeadow = new THREE.Color(0x3b9c42);
    const cHill = new THREE.Color(0x2b7e38);
    const cRock = new THREE.Color(0x4e6073);
    const cSnow = new THREE.Color(0xe6f2ff);
    const cSand = new THREE.Color(0xb8a372);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = terrainHeight(x, z);
      posAttr.setY(i, y);

      if (y < -0.35) tmpCol.copy(cSand);
      else if (y < 4.5) tmpCol.copy(cMeadow);
      else if (y < 16.0) tmpCol.copy(cHill);
      else if (y < 29.5) tmpCol.copy(cRock);
      else tmpCol.copy(cSnow);

      colArr[i * 3] = tmpCol.r;
      colArr[i * 3 + 1] = tmpCol.g;
      colArr[i * 3 + 2] = tmpCol.b;
    }
    terrainGeo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
    terrainGeo.computeVertexNormals();
    scene.add(
      new THREE.Mesh(
        terrainGeo,
        new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradMap })
      )
    );

    // Winding Turquoise 3D River Ribbon + Gliding Surface Ripple Strips
    const waterTex = createWaterTex();
    const riverMat = new THREE.MeshToonMaterial({
      color: 0x2fb9eb,
      map: waterTex,
      gradientMap: gradMap,
      emissive: 0x0b4b6c,
      emissiveIntensity: 0.22,
    });
    const rSegs = 48;
    const rVerts = [];
    const rUvs = [];
    const rIndices = [];
    for (let i = 0; i <= rSegs; i++) {
      const z = -20 + (i / rSegs) * 105;
      const cx = riverCenterX(z);
      const halfW = 4.5 + Math.sin(i * 0.25) * 0.7;
      rVerts.push(cx - halfW, -0.32, z, cx + halfW, -0.32, z);
      rUvs.push(0, i / 4, 1, i / 4);
      if (i < rSegs) {
        const b = i * 2;
        rIndices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const riverGeo = new THREE.BufferGeometry();
    riverGeo.setAttribute("position", new THREE.Float32BufferAttribute(rVerts, 3));
    riverGeo.setAttribute("uv", new THREE.Float32BufferAttribute(rUvs, 2));
    riverGeo.setIndex(rIndices);
    riverGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(riverGeo, riverMat));

    // Animated white foam chevrons flowing continuously downstream
    const riverRipples = [];
    const ripMat = new THREE.MeshBasicMaterial({ color: 0xe6faff, transparent: true, opacity: 0.78 });
    const ripGeo = new THREE.BoxGeometry(2.4, 0.08, 0.42);
    for (let i = 0; i < 12; i++) {
      const rm = new THREE.Mesh(ripGeo, ripMat);
      scene.add(rm);
      riverRipples.push({ mesh: rm, offset: i / 12, lane: (i % 3 - 1) * 1.4 });
    }

    // Paved Asphalt Road connecting House -> Plant -> City
    const roadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-82, 0.08, 30),
      new THREE.Vector3(-56, 0.08, 30),
      new THREE.Vector3(-28, 0.08, 22),
      new THREE.Vector3(6, 0.08, 16),
      new THREE.Vector3(38, 0.08, 15),
      new THREE.Vector3(68, 0.08, 16),
      new THREE.Vector3(110, 0.08, 14),
    ]);
    const roadTex = makeCanvasTex(
      128,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = "#475569";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(0, 0, 8, h);
        ctx.fillRect(w - 8, 0, 8, h);
        ctx.fillStyle = "#FFC42E";
        ctx.fillRect(w / 2 - 4, 16, 8, 110);
      },
      1,
      28
    );
    const roadPts = roadCurve.getPoints(70);
    const rdVerts = [];
    const rdUvs = [];
    const rdIdx = [];
    for (let i = 0; i < roadPts.length; i++) {
      const p = roadPts[i];
      const next = roadPts[Math.min(roadPts.length - 1, i + 1)];
      const dx = next.x - p.x;
      const dz = next.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const overRiver = Math.abs(p.x - riverCenterX(p.z)) < 7.0;
      const py = overRiver ? 0.55 : 0.09;
      rdVerts.push(p.x - nx * 2.2, py, p.z - nz * 2.2, p.x + nx * 2.2, py, p.z + nz * 2.2);
      rdUvs.push(0, i / 2.5, 1, i / 2.5);
      if (i < roadPts.length - 1) {
        const b = i * 2;
        rdIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const rdGeo = new THREE.BufferGeometry();
    rdGeo.setAttribute("position", new THREE.Float32BufferAttribute(rdVerts, 3));
    rdGeo.setAttribute("uv", new THREE.Float32BufferAttribute(rdUvs, 2));
    rdGeo.setIndex(rdIdx);
    rdGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(rdGeo, toonMat(0xffffff, { map: roadTex })));

    // Cohesive Fluffy Cel-Shaded 3D Clouds (Tightly overlapped puffs + cool sky-blue base — ZERO split golf balls!)
    const cloudsGroup = new THREE.Group();
    scene.add(cloudsGroup);
    const cloudTopMat = toonMat(0xffffff, { emissive: 0xd8f0ff, emissiveIntensity: 0.22 });
    const cloudBaseMat = toonMat(0xcde8fc, { emissive: 0x9bd2fa, emissiveIntensity: 0.14 });
    const cloudSph = new THREE.SphereGeometry(1, 12, 10);
    const cloudData = [];
    for (let i = 0; i < 14; i++) {
      const cg = new THREE.Group();
      const baseR = 3.1 + hash01(i * 11) * 1.6;
      // Wide flat cohesive cloud belly
      const belly = new THREE.Mesh(cloudSph, cloudBaseMat);
      belly.scale.set(baseR * 2.15, baseR * 0.62, baseR * 1.05);
      belly.position.set(0, -baseR * 0.22, 0);
      cg.add(belly);

      // Tightly overlapped puffy top clusters (spacing = 0.58 * baseR so zero gaps!)
      const puffSpecs = [
        [0, baseR * 0.25, 0, 1.15, 0.92, 0.95],
        [-baseR * 0.95, baseR * 0.02, 0.15, 0.88, 0.72, 0.82],
        [baseR * 0.95, baseR * 0.04, -0.1, 0.92, 0.75, 0.84],
        [-baseR * 1.55, -baseR * 0.12, 0.05, 0.65, 0.55, 0.7],
        [baseR * 1.58, -baseR * 0.1, 0.05, 0.68, 0.56, 0.72],
      ];
      puffSpecs.forEach((ps) => {
        const m = new THREE.Mesh(cloudSph, cloudTopMat);
        m.scale.set(baseR * ps[3], baseR * ps[4], baseR * ps[5]);
        m.position.set(ps[0], ps[1], ps[2]);
        cg.add(m);
      });

      const x0 = -125 + (i / 14) * 260;
      const y0 = 50 + hash01(i * 17) * 17;
      const z0 = -100 + hash01(i * 23) * 105;
      cg.position.set(x0, y0, z0);
      cloudsGroup.add(cg);
      cloudData.push({ g: cg, x0: x0, y0: y0, speed: 0.42 + hash01(i * 31) * 0.36, phase: i * 1.3 });
    }

    // Stylized Swaying 3D Pine & Broadleaf Trees (kept clear of Substation Breaker background sightline!)
    const treesGroup = new THREE.Group();
    scene.add(treesGroup);
    const trunkMat = toonMat(0x7c4b27);
    const pineMat1 = toonMat(0x21894e);
    const pineMat2 = toonMat(0x186f42);
    const leafMat = toonMat(0x3fb349);
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.8, 7);
    const coneGeo1 = new THREE.ConeGeometry(1.75, 2.8, 7);
    const coneGeo2 = new THREE.ConeGeometry(1.35, 2.4, 7);
    const coneGeo3 = new THREE.ConeGeometry(0.95, 1.9, 7);
    const bushSph = new THREE.SphereGeometry(1.35, 8, 7);
    const treeEntries = [];

    function spawnTree(x, z, scale, isPine, seed) {
      const y = terrainHeight(x, z);
      if (y < 0.0 || y > 16.0) return;
      const tg = new THREE.Group();
      tg.position.set(x, y, z);
      tg.scale.setScalar(scale);
      addCel(tg, trunkGeo, trunkMat, { pos: [0, 0.9, 0], edges: false });
      const canopy = new THREE.Group();
      tg.add(canopy);
      if (isPine) {
        addCel(canopy, coneGeo1, pineMat2, { pos: [0, 2.4, 0], hull: 0.08, edges: false });
        addCel(canopy, coneGeo2, pineMat1, { pos: [0, 3.8, 0], hull: 0.07, edges: false });
        addCel(canopy, coneGeo3, pineMat1, { pos: [0, 5.0, 0], hull: 0.06, edges: false });
      } else {
        addCel(canopy, bushSph, leafMat, { pos: [0, 2.8, 0], hull: 0.09, edges: false });
        addCel(canopy, bushSph, pineMat1, { pos: [0.8, 2.4, 0.4], scale: 0.72, hull: 0.07, edges: false });
        addCel(canopy, bushSph, leafMat, { pos: [-0.7, 2.5, -0.3], scale: 0.68, hull: 0.07, edges: false });
      }
      treesGroup.add(tg);
      treeEntries.push({ canopy: canopy, phase: seed * 1.73 });
    }

    for (let i = 0; i < 128; i++) {
      const tx = -112 + hash01(i * 13 + 3) * 235;
      const tz = -52 + hash01(i * 19 + 7) * 105;
      if (Math.hypot(tx + 62, tz - 18) < 15.0) continue;
      if (tx > -16 && tx < 36 && tz > -20 && tz < 19) continue;
      // Clear background hills behind Substation Circuit Breaker (99s & 106s) so no lone tree pokes into captions!
      if (tx > 14 && tx < 40 && tz > -56 && tz < -6) continue;
      if (tx > 52 && tx < 110 && tz > -32 && tz < 20) continue;
      if (Math.abs(tx - riverCenterX(tz)) < 7.0) continue;
      if (tz > 12 && tz < 34 && tx > -75 && tx < 95 && Math.abs(tz - 21) < 5.0) continue;
      spawnTree(tx, tz, 0.85 + hash01(i * 29) * 0.78, hash01(i * 37) > 0.35, i);
    }
    // Hand-placed picturesque yard & riverbank trees
    [
      [-75, 13, 1.15, false],
      [-73, 24, 0.95, true],
      [-49, 25, 1.05, false],
      [-53, 8, 1.25, true],
      [-42, 22, 1.1, true],
      [-17, 16, 1.05, false],
      [-19, 28, 1.2, true],
      [-12, 34, 1.0, false],
      [8, 25, 1.15, true],
      [26, 22, 1.05, false],
      [46, 10, 1.1, false],
      [52, 18, 0.95, true],
    ].forEach((tr, idx) => spawnTree(tr[0], tr[1], tr[2], tr[3], 200 + idx));

    // ========================================================================
    // ZONE A — 3D SUBURBAN CUTAWAY HOUSE & LIVING ROOM (x = -62, z = +18)
    // ========================================================================
    const houseGroup = new THREE.Group();
    houseGroup.position.set(-62, 0, 18);
    scene.add(houseGroup);

    addCel(houseGroup, new THREE.BoxGeometry(22, 0.25, 18), toonMat(0x47ab4a), { pos: [0, 0.12, 1], edges: 35 });
    addCel(houseGroup, new THREE.BoxGeometry(3.2, 0.28, 7.5), toonMat(0xcbd5e1), { pos: [0, 0.14, 7.5] });

    const clapMat = toonMat(0xffffff, { map: createClapboardTex() });
    const plasterMat = toonMat(0xebd8b0); // Rich warm cream interior walls (never bleaches white!)
    const roofMat = toonMat(0x3f506b);
    const trimMat = toonMat(0xf1f5f9);

    addCel(houseGroup, new THREE.BoxGeometry(15.2, 0.55, 10.2), toonMat(0xffffff, { map: createWoodFloorTex() }), {
      pos: [0, 0.52, 0],
    });
    addCel(houseGroup, new THREE.BoxGeometry(15.2, 8.6, 0.65), plasterMat, { pos: [0, 5.05, -4.8] });
    addCel(houseGroup, new THREE.BoxGeometry(0.65, 8.6, 10.2), clapMat, { pos: [-7.35, 5.05, 0] });
    addCel(houseGroup, new THREE.BoxGeometry(0.65, 8.6, 10.2), clapMat, { pos: [7.35, 5.05, 0] });
    addCel(houseGroup, new THREE.BoxGeometry(15.6, 0.45, 10.4), trimMat, { pos: [0, 9.45, 0] });

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-8.8, 0);
    roofShape.lineTo(0, 4.4);
    roofShape.lineTo(8.8, 0);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 11.4, bevelEnabled: false });
    roofGeo.translate(0, 0, -5.7);
    addCel(houseGroup, roofGeo, roofMat, { pos: [0, 9.6, 0], edges: 20 });
    addCel(houseGroup, new THREE.BoxGeometry(1.7, 3.6, 1.7), toonMat(0xb84c3a), { pos: [-4.6, 12.2, -1.6], hull: 0.06 });

    // Living Room Props
    addCel(
      houseGroup,
      new THREE.BoxGeometry(3.2, 3.0, 0.25),
      toonMat(0x70c7fa, { emissive: 0x2ea0eb, emissiveIntensity: 0.2 }),
      { pos: [-4.2, 5.8, -4.38] }
    );
    addCel(houseGroup, new THREE.BoxGeometry(3.4, 0.22, 0.34), trimMat, { pos: [-4.2, 5.8, -4.32] });
    addCel(houseGroup, new THREE.BoxGeometry(0.22, 3.2, 0.34), trimMat, { pos: [-4.2, 5.8, -4.32] });

    addCel(houseGroup, new THREE.BoxGeometry(2.1, 1.6, 0.16), toonMat(0x3f4e66), { pos: [0.3, 6.2, -4.4] });
    addCel(houseGroup, new THREE.BoxGeometry(1.75, 1.25, 0.19), toonMat(0xf5c542), { pos: [0.3, 6.2, -4.38], edges: false });

    addCel(houseGroup, new THREE.BoxGeometry(7.2, 0.08, 4.4), toonMat(0xf6e6b8), { pos: [-1.0, 0.84, 0.5] });

    // Rich Emerald Sofa + Coral Cushions
    const sofaMat = toonMat(0x1f826d);
    const sofaDarkMat = toonMat(0x176656);
    const cushionMat = toonMat(0xeb6a38);
    addCel(houseGroup, new THREE.BoxGeometry(6.4, 1.2, 2.5), sofaMat, { pos: [-1.2, 1.45, -2.5], hull: 0.05 });
    addCel(houseGroup, new THREE.BoxGeometry(6.4, 1.7, 0.75), sofaMat, { pos: [-1.2, 2.55, -3.4], hull: 0.05 });
    addCel(houseGroup, new THREE.BoxGeometry(0.85, 1.9, 2.6), sofaDarkMat, { pos: [-4.45, 1.85, -2.5], hull: 0.05 });
    addCel(houseGroup, new THREE.BoxGeometry(0.85, 1.9, 2.6), sofaDarkMat, { pos: [2.05, 1.85, -2.5], hull: 0.05 });
    addCel(houseGroup, new THREE.BoxGeometry(1.35, 1.1, 0.55), cushionMat, {
      pos: [-2.8, 2.55, -2.75],
      rot: [-0.15, 0.12, 0.1],
      hull: 0.04,
    });
    addCel(houseGroup, new THREE.BoxGeometry(1.35, 1.1, 0.55), cushionMat, {
      pos: [0.4, 2.55, -2.75],
      rot: [-0.15, -0.14, -0.08],
      hull: 0.04,
    });

    // Coffee Table
    addCel(houseGroup, new THREE.BoxGeometry(3.2, 0.25, 1.5), toonMat(0x9a5d30), { pos: [-1.2, 1.75, 0.9], hull: 0.04 });
    [[-2.5, 0.3], [0.1, 0.3], [-2.5, 1.5], [0.1, 1.5]].forEach((lp) => {
      addCel(houseGroup, new THREE.CylinderGeometry(0.1, 0.1, 0.9, 6), toonMat(0x6e401e), {
        pos: [lp[0], 1.25, lp[1]],
        edges: false,
      });
    });

    // Potted Plant
    addCel(houseGroup, new THREE.CylinderGeometry(0.6, 0.44, 1.1, 8), toonMat(0xc96528), {
      pos: [-5.8, 1.35, -2.6],
      hull: 0.04,
    });
    addCel(houseGroup, new THREE.SphereGeometry(0.95, 8, 7), leafMat, { pos: [-5.8, 2.5, -2.6], hull: 0.05, edges: false });

    // 3D Wall Conduit Pipes: Feed (Right Wall -> Switch) & Switched Run (Switch -> Ceiling -> Bulb)
    const preSwitchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(7.1, 4.9, -4.3),
      new THREE.Vector3(5.8, 4.9, -4.3),
      new THREE.Vector3(4.6, 4.9, -4.3),
    ]);
    const postSwitchCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(4.5, 5.1, -4.3),
        new THREE.Vector3(4.5, 8.95, -4.3),
        new THREE.Vector3(0.0, 8.95, -4.3),
        new THREE.Vector3(0.0, 8.95, -0.6),
        new THREE.Vector3(0.0, 7.65, -0.6),
      ],
      false,
      "catmullrom",
      0.04
    );
    const conduitMat = toonMat(0x2b364d);
    addCel(houseGroup, new THREE.TubeGeometry(preSwitchCurve, 12, 0.14, 8, false), conduitMat, { edges: false });
    addCel(houseGroup, new THREE.TubeGeometry(postSwitchCurve, 44, 0.14, 8, false), conduitMat, { edges: false });

    const beadGeo = new THREE.SphereGeometry(0.24, 8, 8);
    const beadMat = new THREE.MeshBasicMaterial({ color: 0xffd43b });
    const preBeads = [];
    for (let i = 0; i < 3; i++) {
      const bm = new THREE.Mesh(beadGeo, beadMat);
      houseGroup.add(bm);
      preBeads.push(bm);
    }
    const houseBeads = [];
    for (let i = 0; i < 10; i++) {
      const bm = new THREE.Mesh(beadGeo, beadMat);
      houseGroup.add(bm);
      houseBeads.push(bm);
    }

    // 3D Wall Light Switch
    const switchGroup = new THREE.Group();
    switchGroup.position.set(4.5, 4.6, -4.32);
    houseGroup.add(switchGroup);
    addCel(switchGroup, new THREE.BoxGeometry(1.15, 1.75, 0.24), toonMat(0xeef2f7), { hull: 0.04 });
    const switchLeverMat = toonMat(0xe63946);
    const switchLever = addCel(switchGroup, new THREE.BoxGeometry(0.42, 0.72, 0.42), switchLeverMat, {
      pos: [0, 0, 0.22],
      hull: 0.03,
    });

    // 3D Hanging Ceiling Pendant Bulb
    const bulbGroup = new THREE.Group();
    bulbGroup.position.set(0, 7.6, -0.6);
    houseGroup.add(bulbGroup);
    addCel(bulbGroup, new THREE.CylinderGeometry(0.08, 0.08, 1.6, 8), toonMat(0x1f2937), { pos: [0, 0.85, 0], edges: false });
    addCel(bulbGroup, new THREE.CylinderGeometry(0.44, 0.52, 0.65, 12), toonMat(0x64748b), { pos: [0, 0.05, 0], hull: 0.04 });
    const bulbGlassMat = toonMat(0xcfd9e6, { emissive: 0xffcc29, emissiveIntensity: 0.0 });
    addCel(bulbGroup, new THREE.SphereGeometry(0.92, 16, 14), bulbGlassMat, {
      pos: [0, -0.92, 0],
      hull: 0.06,
      edges: false,
    });
    const bulbHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffe466,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const bulbHalo = new THREE.Mesh(new THREE.SphereGeometry(2.35, 16, 14), bulbHaloMat);
    bulbHalo.position.set(0, -0.92, 0);
    bulbGroup.add(bulbHalo);

    const bulbRays = new THREE.Group();
    bulbRays.position.set(0, -0.92, 0);
    bulbGroup.add(bulbRays);
    const rayMat = new THREE.MeshBasicMaterial({ color: 0xffc824, transparent: true, opacity: 0.0 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.15, 6), rayMat);
      ray.position.set(Math.cos(ang) * 1.9, Math.sin(ang) * 1.9, 0);
      ray.rotation.z = ang - Math.PI / 2;
      bulbRays.add(ray);
    }
    // Calibrated gentle warm point light (max 0.55 intensity so living room NEVER bleaches white!)
    const houseBulbLight = new THREE.PointLight(0xffd24c, 0.0, 14);
    houseBulbLight.position.set(-62, 6.5, 17.5);
    scene.add(houseBulbLight);

    // Side Picket Fence
    for (let i = 0; i < 7; i++) {
      addCel(houseGroup, new THREE.BoxGeometry(0.24, 1.5, 0.24), trimMat, { pos: [8.4 + i * 0.75, 0.85, 2.5], edges: false });
    }
    addCel(houseGroup, new THREE.BoxGeometry(5.2, 0.2, 0.18), trimMat, { pos: [10.6, 1.25, 2.5], edges: false });
    addCel(houseGroup, new THREE.BoxGeometry(5.2, 0.2, 0.18), trimMat, { pos: [10.6, 0.65, 2.5], edges: false });

    // ========================================================================
    // ZONE B — HYDROELECTRIC DAM, COOLING TOWER, POWER PLANT, HERO GENERATOR & SUBSTATION
    // ========================================================================

    // 1. Curved Concrete Hydroelectric Dam + Reservoir + Animated Spillway Waterfall
    const damGroup = new THREE.Group();
    damGroup.position.set(-4, 0, -30);
    scene.add(damGroup);

    const concreteMat = toonMat(0xbecad8);
    const concreteDarkMat = toonMat(0x7d8fa6);

    // Mountain-cradled Hydro Reservoir Lake (+Y maps to -Z behind dam after rotateX(-PI/2)!)
    const lakeShape = new THREE.Shape();
    lakeShape.moveTo(-11.5, 0);
    lakeShape.bezierCurveTo(-12.0, 12, -9.5, 26, -6.0, 38);
    lakeShape.bezierCurveTo(-1.5, 42, 4.5, 42, 9.0, 36);
    lakeShape.bezierCurveTo(12.0, 24, 12.5, 12, 11.5, 0);
    lakeShape.closePath();
    const lakeGeo = new THREE.ShapeGeometry(lakeShape, 16);
    lakeGeo.rotateX(-Math.PI / 2);
    const lakeMesh = new THREE.Mesh(
      lakeGeo,
      toonMat(0x219cd6, { emissive: 0x0b4c6f, emissiveIntensity: 0.18 })
    );
    lakeMesh.position.set(0, 13.8, -1.4);
    damGroup.add(lakeMesh);

    for (let i = -4; i <= 4; i++) {
      const ang = i * 0.13;
      const dx = Math.sin(ang) * 28;
      const dz = (1 - Math.cos(ang)) * 12;
      addCel(damGroup, new THREE.BoxGeometry(4.6, 17.5, 5.2), concreteMat, {
        pos: [dx, 8.75, dz],
        rot: [0, -ang, 0],
        edges: 26,
      });
      if (i % 2 === 0) {
        addCel(damGroup, new THREE.BoxGeometry(1.5, 17.5, 3.2), concreteDarkMat, {
          pos: [dx, 8.5, dz + 3.2],
          rot: [0.16, -ang, 0],
        });
      }
    }
    addCel(damGroup, new THREE.BoxGeometry(36, 1.1, 4.2), concreteDarkMat, { pos: [0, 17.9, 0.4] });
    [-8, 0, 8].forEach((gx) => {
      addCel(damGroup, new THREE.BoxGeometry(2.6, 3.4, 2.8), toonMat(0x52647d), { pos: [gx, 19.6, 0.2], hull: 0.05 });
    });

    // Animated White-Foam Spillway Waterfall Chute
    const wfTex = createWaterfallTex();
    const wfMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: wfTex,
      gradientMap: gradMap,
      emissive: 0x4cc7fa,
      emissiveIntensity: 0.28,
    });
    const wfGeo = new THREE.PlaneGeometry(11.5, 19.2, 6, 12);
    const wfPos = wfGeo.attributes.position;
    for (let i = 0; i < wfPos.count; i++) {
      const py = wfPos.getY(i);
      const u = clamp01((9.6 - py) / 19.2);
      wfPos.setZ(i, Math.pow(u, 1.65) * 6.8);
    }
    wfGeo.computeVertexNormals();
    const waterfallMesh = new THREE.Mesh(wfGeo, wfMat);
    waterfallMesh.position.set(0, 7.6, 2.7);
    damGroup.add(waterfallMesh);

    const mistPuffs = [];
    const mistMat = toonMat(0xffffff, { transparent: true, opacity: 0.85 });
    for (let i = 0; i < 10; i++) {
      const mp = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 8), mistMat);
      mp.position.set(-5.2 + i * 1.15, 0.7, 9.6 + (i % 2) * 1.1);
      damGroup.add(mp);
      mistPuffs.push(mp);
    }

    // Dark Steel Penstock Intake Pipe with Bolted Flanges connecting Dam -> Power Plant Turbine!
    const penstockCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1, 10.5, -28),
      new THREE.Vector3(0, 10.5, -18),
      new THREE.Vector3(0, 10.6, -11.5),
      new THREE.Vector3(0, 8.6, -8.6),
    ]);
    const penstockSteelMat = toonMat(0x475569);
    const flangeMat = toonMat(0x334155);
    addCel(scene, new THREE.TubeGeometry(penstockCurve, 30, 1.25, 14, false), penstockSteelMat, { edges: 35 });
    // Bolted steel pipe flange rings along penstock
    [0.25, 0.55, 0.78, 0.92].forEach((u) => {
      const pt = penstockCurve.getPoint(u);
      const tan = penstockCurve.getTangent(u).normalize();
      const fg = new THREE.CylinderGeometry(1.58, 1.58, 0.36, 16);
      const fm = addCel(scene, fg, flangeMat, { edges: 30 });
      fm.position.copy(pt);
      fm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    });

    // 2. Industrial Hyperbolic Cooling Tower with Structural Concrete Bands & Soft Fading Vapor Plume
    const coolPts = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const r = 4.6 - 1.9 * Math.sin(u * Math.PI * 0.85) + 0.55 * u;
      coolPts.push(new THREE.Vector2(r, u * 15.5));
    }
    const coolGroup = new THREE.Group();
    coolGroup.position.set(14.5, 0, -15.5);
    scene.add(coolGroup);
    addCel(coolGroup, new THREE.LatheGeometry(coolPts, 18), toonMat(0xbcc9d8), { edges: 32 });
    // Darker structural concrete band rings
    [4.2, 9.5, 14.9].forEach((by) => {
      const u = by / 15.5;
      const r = 4.65 - 1.9 * Math.sin(u * Math.PI * 0.85) + 0.55 * u;
      addCel(coolGroup, new THREE.TorusGeometry(r, 0.2, 8, 22), toonMat(0x64748b), {
        pos: [0, by, 0],
        rot: [Math.PI / 2, 0, 0],
        edges: false,
      });
    });
    // Soft widening & fading translucent vapor clouds (ZERO snowcone stack!)
    const coolVapor = [];
    const vapSph = new THREE.SphereGeometry(1.0, 10, 8);
    for (let i = 0; i < 8; i++) {
      const vm = new THREE.MeshBasicMaterial({
        color: 0xf4faff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const vg = new THREE.Group();
      const m1 = new THREE.Mesh(vapSph, vm);
      m1.scale.set(1.6, 0.85, 1.4);
      const m2 = new THREE.Mesh(vapSph, vm);
      m2.scale.set(1.15, 0.72, 1.1);
      m2.position.set(0.9, 0.15, 0.3);
      const m3 = new THREE.Mesh(vapSph, vm);
      m3.scale.set(1.1, 0.68, 1.05);
      m3.position.set(-0.85, -0.1, -0.25);
      vg.add(m1, m2, m3);
      scene.add(vg);
      coolVapor.push({ group: vg, mat: vm, idx: i });
    }

    // 3. Industrial 3D Power Plant Hall (x = 0, y = 0, z = 0)
    const hallGroup = new THREE.Group();
    scene.add(hallGroup);

    // Deepened Industrial Concrete Base + Hazard-Striped Generator Deck
    addCel(hallGroup, new THREE.BoxGeometry(24, 0.6, 23), toonMat(0x7f91a6), { pos: [0, 0.3, -1] });
    addCel(hallGroup, new THREE.BoxGeometry(11.5, 0.16, 17.5), toonMat(0xffffff, { map: createHazardFloorTex() }), {
      pos: [0, 0.66, -2.5],
      edges: false,
    });

    // Permanent Rear Structural Columns (back wall) + Overhead Yellow Gantry Crane
    const beamMat = toonMat(0x3f4e66);
    const yellowSteelMat = toonMat(0xf4b622);
    [[-11.2, -11.5], [11.2, -11.5]].forEach((p) => {
      addCel(hallGroup, new THREE.BoxGeometry(0.95, 13.0, 0.95), beamMat, { pos: [p[0], 6.8, p[1]] });
    });
    addCel(hallGroup, new THREE.BoxGeometry(22.6, 0.75, 0.9), yellowSteelMat, { pos: [0, 12.2, -2.5] });
    addCel(hallGroup, new THREE.BoxGeometry(22.6, 0.45, 0.5), beamMat, { pos: [0, 13.2, -11.5] });

    // Overhead Industrial High-Bay Work Lamps above Front Stator Deck (clear of turbine/valve sightlines!)
    const hallLampBulbMat = toonMat(0xfff1a8, { emissive: 0xffd43b, emissiveIntensity: 0.95 });
    const hallLampBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffe47a,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const hallLampHoodMat = toonMat(0x2c3b52);
    [-4.9, 4.9].forEach((lx) => {
      addCel(hallGroup, new THREE.CylinderGeometry(0.14, 0.14, 1.3, 8), beamMat, { pos: [lx, 12.1, 1.5], edges: false });
      addCel(hallGroup, new THREE.ConeGeometry(0.92, 0.68, 12), hallLampHoodMat, { pos: [lx, 11.35, 1.5], hull: 0.04 });
      addCel(hallGroup, new THREE.SphereGeometry(0.4, 10, 8), hallLampBulbMat, { pos: [lx, 10.95, 1.5], edges: false });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.5, 4.8, 12, 1, true), hallLampBeamMat);
      cone.position.set(lx, 8.55, 1.5);
      hallGroup.add(cone);
    });
    const hallLampLight = new THREE.PointLight(0xffe07a, 0.35, 22);
    hallLampLight.position.set(0, 10.4, 2.0);
    scene.add(hallLampLight);

    // Rich Procedural Cel-Shaded Industrial Ribbed Slate-Blue Back Wall!
    const backWallMat = toonMat(0xffffff, { map: createIndustrialWallTex() });
    addCel(hallGroup, new THREE.BoxGeometry(23.2, 13.2, 0.6), backWallMat, { pos: [0, 6.9, -12.1] });

    // Exterior West-Wall 3-Insulator Steel Bushing Bracket (clean anchor for West Transmission Lines!)
    const westBracketGroup = new THREE.Group();
    westBracketGroup.position.set(-11.8, 11.1, 4.0);
    hallGroup.add(westBracketGroup);
    addCel(westBracketGroup, new THREE.BoxGeometry(1.1, 0.7, 5.4), beamMat, { pos: [-0.35, 0, 0] });
    [-2.0, 0, 2.0].forEach((bz) => {
      addCel(westBracketGroup, new THREE.CylinderGeometry(0.2, 0.28, 1.4, 10), toonMat(0x8d5336), {
        pos: [-1.15, 0.15, bz],
        rot: [0, 0, Math.PI / 2],
        hull: 0.04,
      });
      addCel(westBracketGroup, new THREE.SphereGeometry(0.26, 8, 8), toonMat(0xffc42e), {
        pos: [-1.85, 0.15, bz],
        edges: false,
      });
    });

    // Cutaway Removable Outer Walls, Side/Front Structural Columns & Roof Shell (fades cleanly when camera approaches!)
    const hallCoverGroup = new THREE.Group();
    hallGroup.add(hallCoverGroup);
    const hallWallMat = toonMat(0xb8c7d8, { transparent: true, opacity: 1.0 });
    const hallBeamMat = toonMat(0x3f4e66, { transparent: true, opacity: 1.0 });
    const hallRoofMat = toonMat(0x354761, { transparent: true, opacity: 1.0 });
    const hallGlassMat = toonMat(0x6ac6f8, { transparent: true, opacity: 0.72 });

    [[-11.2, 0], [11.4, -5.8], [-11.2, 9.5], [11.4, 9.5]].forEach((p) => {
      const colMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 13.0, 0.95), hallBeamMat);
      colMesh.position.set(p[0], 6.8, p[1]);
      hallCoverGroup.add(colMesh);
    });

    const leftHallWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 13.0, 22.0), hallWallMat);
    leftHallWall.position.set(-11.7, 6.8, -1.0);
    hallCoverGroup.add(leftHallWall);

    const rightHallWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 13.0, 22.0), hallWallMat);
    rightHallWall.position.set(11.7, 6.8, -1.0);
    hallCoverGroup.add(rightHallWall);

    const hallRoofL = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.55, 22.8), hallRoofMat);
    hallRoofL.position.set(-5.8, 14.3, -1.0);
    hallRoofL.rotation.z = 0.22;
    hallCoverGroup.add(hallRoofL);

    const hallRoofR = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.55, 22.8), hallRoofMat);
    hallRoofR.position.set(5.8, 14.3, -1.0);
    hallRoofR.rotation.z = -0.22;
    hallCoverGroup.add(hallRoofR);

    const skylight = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.4, 16.0), hallGlassMat);
    skylight.position.set(0, 15.65, -1.0);
    hallCoverGroup.add(skylight);

    // ========================================================================
    // 4. HERO 3D SYNCHRONOUS GENERATOR ASSEMBLY (Shaft along Z at x=0, y=4.6)
    // ========================================================================
    const genRoot = new THREE.Group();
    genRoot.position.set(0, 4.6, 0);
    scene.add(genRoot);

    // Twin-Rail Industrial Generator Bedplate (clean center channel keeps bottom Coil A plaque 100% visible!)
    const pedestalMat = toonMat(0x313f57);
    addCel(genRoot, new THREE.BoxGeometry(2.1, 1.25, 5.8), pedestalMat, { pos: [-3.15, -3.35, 0.5] });
    addCel(genRoot, new THREE.BoxGeometry(2.1, 1.25, 5.8), pedestalMat, { pos: [3.15, -3.35, 0.5] });
    addCel(genRoot, new THREE.BoxGeometry(8.4, 0.34, 6.0), pedestalMat, { pos: [0, -3.82, 0.5] });
    addCel(genRoot, new THREE.BoxGeometry(2.6, 2.8, 1.2), pedestalMat, { pos: [0, -2.6, -4.4] });
    addCel(genRoot, new THREE.BoxGeometry(2.8, 2.8, 1.4), pedestalMat, { pos: [0, -2.6, -10.8] });
    addCel(genRoot, new THREE.CylinderGeometry(0.95, 0.95, 1.25, 14), toonMat(0x5b6c84), {
      pos: [0, 0, -4.4],
      rot: [Math.PI / 2, 0, 0],
      hull: 0.05,
    });

    // Main Chrome Helical-Striped Spinning Shaft (z = -10.8 .. +2.85, slim front hub so N/S never clips!)
    const shaftGroup = new THREE.Group();
    genRoot.add(shaftGroup);
    const shaftGeo = new THREE.CylinderGeometry(0.46, 0.46, 13.7, 18);
    shaftGeo.rotateX(Math.PI / 2);
    addCel(shaftGroup, shaftGeo, toonMat(0xffffff, { map: createShaftStripeTex() }), {
      pos: [0, 0, -3.95],
      hull: 0.04,
      edges: false,
    });
    // Compact gleaming gold front shaft nose cap (radius 0.44 at z = 2.85 — ZERO clipping on N/S!)
    addCel(shaftGroup, new THREE.CylinderGeometry(0.44, 0.44, 0.34, 16), toonMat(0xffc42e), {
      pos: [0, 0, 2.88],
      rot: [Math.PI / 2, 0, 0],
      hull: 0.04,
    });

    // --- 4A. OUTER RIBBED STATOR HOUSING & LAMINATED IRON CORE (z = +0.5) ---
    const statorGroup = new THREE.Group();
    statorGroup.position.set(0, 0, 0.5);
    genRoot.add(statorGroup);

    const ringShape = new THREE.Shape();
    ringShape.absarc(0, 0, 3.65, 0, Math.PI * 2, false);
    const ringHole = new THREE.Path();
    ringHole.absarc(0, 0, 2.68, 0, Math.PI * 2, true);
    ringShape.holes.push(ringHole);
    const coreGeo = new THREE.ExtrudeGeometry(ringShape, {
      depth: 4.9,
      bevelEnabled: true,
      bevelSize: 0.08,
      bevelThickness: 0.08,
      curveSegments: 32,
    });
    coreGeo.translate(0, 0, -2.45);
    addCel(statorGroup, coreGeo, toonMat(0x3a516e), { edges: 24 });

    const housingMat = toonMat(0x215773);
    const housingFinGeo = new THREE.BoxGeometry(0.32, 0.48, 5.1);
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      addCel(statorGroup, housingFinGeo, housingMat, {
        pos: [Math.cos(ang) * 3.82, Math.sin(ang) * 3.82, 0],
        rot: [0, 0, ang],
        edges: 35,
      });
    }
    addCel(statorGroup, new THREE.BoxGeometry(1.6, 1.5, 4.6), toonMat(0x215773), { pos: [-3.2, -2.45, 0] });
    addCel(statorGroup, new THREE.BoxGeometry(1.6, 1.5, 4.6), toonMat(0x215773), { pos: [3.2, -2.45, 0] });

    // --- 4B. 3-PHASE WOUND COPPER STATOR COILS ---
    const coilMatA = toonMat(0xffffff, { map: createCopperWindTex("#F5B324", "#D4701C"), emissive: 0xffb714, emissiveIntensity: 0.12 });
    const coilMatB = toonMat(0xffffff, { map: createCopperWindTex("#2BA2F7", "#1472BA"), emissive: 0x2ea8ff, emissiveIntensity: 0.12 });
    const coilMatC = toonMat(0xffffff, { map: createCopperWindTex("#F75252", "#BD2B2B"), emissive: 0xff4b4b, emissiveIntensity: 0.12 });

    function makeCoilPair(angleDeg, mat, letter, badgeBg) {
      const g = new THREE.Group();
      const rad = (angleDeg * Math.PI) / 180;
      const c1 = new THREE.Group();
      const c2 = new THREE.Group();

      const blockGeo = new THREE.BoxGeometry(1.18, 0.86, 5.35);
      const capGeo = new THREE.BoxGeometry(1.24, 0.92, 0.14);
      // Counter-rotate letter inside each coil cap so ALL 6 plaques (A, A, B, B, C, C) read 100% upright!
      const rot1 = rad - Math.PI / 2;
      const rot2 = rad + Math.PI - Math.PI / 2;
      const capMat1 = toonMat(0xffffff, { map: createPoleLetterTex(letter, badgeBg, 0.5, rot1) });
      const capMat2 = toonMat(0xffffff, { map: createPoleLetterTex(letter, badgeBg, 0.5, rot2) });

      addCel(c1, blockGeo, mat, { hull: 0.05 });
      addCel(c1, capGeo, capMat1, { pos: [0, 0, 2.72], edges: false });
      addCel(c2, blockGeo, mat, { hull: 0.05 });
      addCel(c2, capGeo, capMat2, { pos: [0, 0, 2.72], edges: false });

      c1.userData.baseAngle = rad;
      c2.userData.baseAngle = rad + Math.PI;
      g.add(c1, c2);
      g.userData.c1 = c1;
      g.userData.c2 = c2;
      statorGroup.add(g);
      return g;
    }

    const phaseAGroup = makeCoilPair(90, coilMatA, "A", "#F5B324");
    const phaseBGroup = makeCoilPair(210, coilMatB, "B", "#2BA2F7");
    const phaseCGroup = makeCoilPair(330, coilMatC, "C", "#F54E4E");

    function placeCoilPair(pairGroup, radialOffset, scaleVal) {
      [pairGroup.userData.c1, pairGroup.userData.c2].forEach((c) => {
        const a = c.userData.baseAngle;
        const r = 2.95 + radialOffset;
        c.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        c.rotation.z = a - Math.PI / 2;
        c.scale.setScalar(Math.max(0.001, scaleVal));
      });
      pairGroup.visible = scaleVal > 0.02;
    }
    placeCoilPair(phaseAGroup, 0, 1);
    placeCoilPair(phaseBGroup, 4, 0);
    placeCoilPair(phaseCGroup, 4, 0);

    const arc120Mat = new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.0 });
    const arc120Mesh = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.11, 10, 28, (120 * Math.PI) / 180),
      arc120Mat
    );
    arc120Mesh.position.set(0, 0, 2.95);
    arc120Mesh.rotation.z = Math.PI / 2;
    statorGroup.add(arc120Mesh);

    // --- 4C. HERO 3D SPINNING ROTOR + 3D CYAN MAGNETIC FLUX TOROIDS & CONE ARROWHEADS! ---
    const rotorPivot = new THREE.Group();
    rotorPivot.position.set(0, 0, 0.5);
    genRoot.add(rotorPivot);

    // Shift N slightly left (0.40) and S slightly right (0.60) so center hub NEVER clips N or S!
    const texN = createPoleLetterTex("N", "#DC2F3C", 0.40);
    const texS = createPoleLetterTex("S", "#1468C9", 0.60);
    const matNRed = toonMat(0xdc2f3c);
    const matSBlue = toonMat(0x1468c9);
    const matNFace = toonMat(0xffffff, { map: texN });
    const matSFace = toonMat(0xffffff, { map: texS });

    // State 1: Bold Red/Blue Bar Magnet (Scenes 0 & 1)
    const barMagGroup = new THREE.Group();
    rotorPivot.add(barMagGroup);
    const poleGeo = new THREE.BoxGeometry(2.12, 1.24, 4.3);
    addCel(barMagGroup, poleGeo, [matNRed, matNRed, matNRed, matNRed, matNFace, matNFace], {
      pos: [-1.08, 0, 0],
      hull: 0.06,
    });
    addCel(barMagGroup, poleGeo, [matSBlue, matSBlue, matSBlue, matSBlue, matSFace, matSFace], {
      pos: [1.08, 0, 0],
      hull: 0.06,
    });

    // State 2: Weak Dull Grey Permanent Magnet (19.0 - 24.3s)
    const weakMagGroup = new THREE.Group();
    rotorPivot.add(weakMagGroup);
    const texNWeak = createPoleLetterTex("N", "#7C8A9E", 0.42);
    const texSWeak = createPoleLetterTex("S", "#5F6C7F", 0.58);
    const matWeak1 = toonMat(0x7c8a9e);
    const matWeak2 = toonMat(0x5f6c7f);
    const weakGeo = new THREE.BoxGeometry(1.48, 0.95, 3.4);
    addCel(weakMagGroup, weakGeo, [matWeak1, matWeak1, matWeak1, matWeak1, toonMat(0xffffff, { map: texNWeak }), matWeak1], {
      pos: [-0.76, 0, 0],
      hull: 0.05,
    });
    addCel(weakMagGroup, weakGeo, [matWeak2, matWeak2, matWeak2, matWeak2, toonMat(0xffffff, { map: texSWeak }), matWeak2], {
      pos: [0.76, 0, 0],
      hull: 0.05,
    });
    weakMagGroup.visible = false;

    // State 3: Heavy Wound Salient-Pole Electromagnet Rotor (24.3s+)
    const emagGroup = new THREE.Group();
    rotorPivot.add(emagGroup);
    addCel(emagGroup, new THREE.BoxGeometry(3.4, 1.05, 4.25), toonMat(0x313f57), { hull: 0.05 });
    const fieldCoilMat = toonMat(0xffffff, {
      map: createCopperWindTex("#DB7624", "#AD4B10"),
      emissive: 0x2ea8ff,
      emissiveIntensity: 0.15,
    });
    [-1.12, -0.58, 0.58, 1.12].forEach((cx) => {
      addCel(emagGroup, new THREE.BoxGeometry(0.42, 1.62, 4.5), fieldCoilMat, { pos: [cx, 0, 0], hull: 0.04 });
    });
    const texNShoe = createPoleLetterTex("N", "#DC2F3C", 0.5);
    const texSShoe = createPoleLetterTex("S", "#1468C9", 0.5);
    addCel(emagGroup, new THREE.BoxGeometry(0.68, 1.48, 4.4), [matNRed, matNRed, matNRed, matNRed, toonMat(0xffffff, { map: texNShoe }), matNRed], {
      pos: [-1.85, 0, 0],
      hull: 0.05,
    });
    addCel(emagGroup, new THREE.BoxGeometry(0.68, 1.48, 4.4), [matSBlue, matSBlue, matSBlue, matSBlue, toonMat(0xffffff, { map: texSShoe }), matSBlue], {
      pos: [1.85, 0, 0],
      hull: 0.05,
    });
    emagGroup.visible = false;

    // 3D Glowing Cyan Magnetic Flux Toroid Loops WITH Crisp 3D Cone Arrowheads (N -> S)!
    const fluxGroup = new THREE.Group();
    rotorPivot.add(fluxGroup);
    const fluxMat = new THREE.MeshBasicMaterial({ color: 0x28b5ff, transparent: true, opacity: 0.78 });
    const fluxArrowGeo = new THREE.ConeGeometry(0.18, 0.44, 8);
    const ringSpecs = [
      { y: 1.18, z: 0.0, sx: 1.65, sy: 0.78 },
      { y: -1.18, z: 0.0, sx: 1.65, sy: 0.78 },
      { y: 1.56, z: 1.15, sx: 1.95, sy: 0.94 },
      { y: -1.56, z: 1.15, sx: 1.95, sy: 0.94 },
      { y: 1.56, z: -1.15, sx: 1.95, sy: 0.94 },
      { y: -1.56, z: -1.15, sx: 1.95, sy: 0.94 },
    ];
    const fluxTorusGeo = new THREE.TorusGeometry(1.0, 0.062, 8, 28);
    ringSpecs.forEach((rs) => {
      const m = new THREE.Mesh(fluxTorusGeo, fluxMat);
      m.position.set(0, rs.y, rs.z);
      m.scale.set(rs.sx, rs.sy, 1.0);
      fluxGroup.add(m);
      // Outer apex cone arrowhead pointing N (-X) -> S (+X) along the flux loop!
      const signY = rs.y >= 0 ? 1 : -1;
      const arr = new THREE.Mesh(fluxArrowGeo, fluxMat);
      arr.position.set(0.0, rs.y + signY * rs.sy, rs.z);
      arr.rotation.z = -Math.PI / 2; // Tip points +X (N -> S!)
      fluxGroup.add(arr);
    });
    const fluxLight = new THREE.PointLight(0x2ea8ff, 0.55, 13);
    fluxLight.position.set(0, 4.6, 2.2);
    scene.add(fluxLight);

    // --- 4D. 3D HYDRO/STEAM TURBINE & GIANT RED ROTATING GOVERNOR HANDWHEEL VALVE ---
    const turbHouseGroup = new THREE.Group();
    turbHouseGroup.position.set(0, 0, -8.6);
    genRoot.add(turbHouseGroup);

    const turbArch = new THREE.TorusGeometry(3.75, 0.55, 10, 24, Math.PI * 1.25);
    addCel(turbHouseGroup, turbArch, toonMat(0x2d627d), { rot: [0, 0, -Math.PI * 0.65], edges: 28 });
    addCel(turbHouseGroup, new THREE.CylinderGeometry(3.85, 3.85, 0.65, 22), toonMat(0x25344b), {
      pos: [0, 0, -1.3],
      rot: [Math.PI / 2, 0, 0],
      edges: 28,
    });

    // Under-Frequency Red Strobe Trip Beacon mounted prominently atop Shaft Bearing Block (dead-center at 0:53-0:55!)
    addCel(genRoot, new THREE.CylinderGeometry(0.48, 0.58, 0.42, 12), toonMat(0x25344b), {
      pos: [0.0, 1.12, -4.4],
      hull: 0.04,
    });
    const tripBeaconMat = toonMat(0x52627a, { emissive: 0xff2222, emissiveIntensity: 0.0 });
    addCel(genRoot, new THREE.SphereGeometry(0.46, 12, 10), tripBeaconMat, {
      pos: [0.0, 1.62, -4.4],
      hull: 0.04,
      edges: false,
    });
    const tripHaloMat = new THREE.MeshBasicMaterial({
      color: 0xff3b3b,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const tripHalo = new THREE.Mesh(new THREE.SphereGeometry(1.45, 14, 12), tripHaloMat);
    tripHalo.position.set(0.0, 1.62, -4.4);
    genRoot.add(tripHalo);
    const tripLight = new THREE.PointLight(0xff2e2e, 0.0, 18);
    tripLight.position.set(0.0, 6.4, -4.4);
    scene.add(tripLight);

    // 14-Blade 3D Metallic Spinning Turbine Wheel
    const turbineWheel = new THREE.Group();
    turbineWheel.position.set(0, 0, -8.6);
    shaftGroup.add(turbineWheel);
    addCel(turbineWheel, new THREE.CylinderGeometry(1.15, 1.15, 1.35, 16), toonMat(0x7c8fa6), {
      rot: [Math.PI / 2, 0, 0],
      hull: 0.05,
    });
    const bladeGeo = new THREE.BoxGeometry(0.24, 2.45, 0.92);
    const bladeMat = toonMat(0xb0c0d4);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const bWrap = new THREE.Group();
      bWrap.rotation.z = a;
      addCel(bWrap, bladeGeo, bladeMat, { pos: [0, 2.15, 0], rot: [0, 0.42, 0], hull: 0.03 });
      turbineWheel.add(bWrap);
    }

    // Giant Deep-Red 3D Governor Handwheel Valve on Dark Steel Intake Pipe
    const govValveGroup = new THREE.Group();
    govValveGroup.position.set(-1.35, 3.85, -7.8);
    govValveGroup.rotation.set(0.12, -0.58, 0.0);
    genRoot.add(govValveGroup);
    addCel(govValveGroup, new THREE.CylinderGeometry(0.65, 0.78, 1.8, 12), toonMat(0xc98a1c), {
      pos: [0, 0, -0.6],
      rot: [Math.PI / 2, 0, 0],
      hull: 0.05,
    });
    const valveWheelPivot = new THREE.Group();
    valveWheelPivot.position.set(0, 0, 0.65);
    govValveGroup.add(valveWheelPivot);
    const redValveMat = toonMat(0xd92626, { emissive: 0x3b0505, emissiveIntensity: 0.14 });
    valveWheelPivot.add(
      new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.22, 10, 24), redValveMat),
      new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.28, 10, 24), inkHullMat)
    );
    for (let s = 0; s < 4; s++) {
      addCel(valveWheelPivot, new THREE.CylinderGeometry(0.12, 0.12, 2.7, 8), redValveMat, {
        rot: [0, 0, (s * Math.PI) / 4],
        edges: false,
      });
    }
    addCel(valveWheelPivot, new THREE.CylinderGeometry(0.36, 0.36, 0.44, 12), toonMat(0xffc42e), {
      rot: [Math.PI / 2, 0, 0],
      hull: 0.04,
    });

    // Crisp Billowing White 3D Steam Puffs pouring into & swirling out of Turbine!
    const steamPuffs = [];
    const steamMat = toonMat(0xffffff, { emissive: 0xd9ecff, emissiveIntensity: 0.35, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.64, 9, 8), steamMat);
      genRoot.add(m);
      steamPuffs.push(m);
    }

    // --- 4E. 3D AVR CONTROL CABINET, SLIP-RING EXCITER HUB & GLOWING CYAN DC CONDUITS ---
    addCel(shaftGroup, new THREE.CylinderGeometry(0.88, 0.88, 0.32, 16), toonMat(0xd98026), {
      pos: [0, 0, -3.5],
      rot: [Math.PI / 2, 0, 0],
      hull: 0.04,
    });
    addCel(shaftGroup, new THREE.CylinderGeometry(0.88, 0.88, 0.32, 16), toonMat(0xd98026), {
      pos: [0, 0, -4.0],
      rot: [Math.PI / 2, 0, 0],
      hull: 0.04,
    });

    const avrGroup = new THREE.Group();
    avrGroup.position.set(6.6, -4.0, -3.6);
    avrGroup.rotation.y = -0.35;
    genRoot.add(avrGroup);
    const avrDisplay = createDynamicAvrController();
    const avrFrontMat = toonMat(0xffffff, { map: avrDisplay.tex });
    const avrBodyMat = toonMat(0x233047);
    addCel(
      avrGroup,
      new THREE.BoxGeometry(3.2, 5.4, 2.4),
      [avrBodyMat, avrBodyMat, avrBodyMat, avrBodyMat, avrFrontMat, avrBodyMat],
      { pos: [0, 2.7, 0], hull: 0.06 }
    );
    const avrBeaconMat = toonMat(0x2ea8ff, { emissive: 0x2ea8ff, emissiveIntensity: 0.55 });
    addCel(avrGroup, new THREE.CylinderGeometry(0.36, 0.42, 0.55, 12), avrBeaconMat, { pos: [0, 5.68, 0], hull: 0.04 });

    // Glowing Cyan DC Busbars from AVR Cabinet -> Copper Slip-Ring Hub
    const dcCurve1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(5.0, -0.35, -3.5),
      new THREE.Vector3(2.9, -0.35, -3.5),
      new THREE.Vector3(1.1, 0.0, -3.5),
    ]);
    const dcCurve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(5.0, -0.95, -4.0),
      new THREE.Vector3(2.9, -0.95, -4.0),
      new THREE.Vector3(1.1, 0.0, -4.0),
    ]);
    const dcPipeMat = toonMat(0x1b8ae0, { emissive: 0x2ea8ff, emissiveIntensity: 0.52 });
    addCel(genRoot, new THREE.TubeGeometry(dcCurve1, 18, 0.18, 8, false), dcPipeMat, { edges: false });
    addCel(genRoot, new THREE.TubeGeometry(dcCurve2, 18, 0.18, 8, false), dcPipeMat, { edges: false });

    const dcBeads = [];
    const dcBeadMat = new THREE.MeshBasicMaterial({ color: 0x8ae8ff });
    for (let i = 0; i < 12; i++) {
      const db = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), dcBeadMat);
      genRoot.add(db);
      dcBeads.push(db);
    }

    // 3-Phase Overhead Output Busbars (Stator Top-Right -> Substation Step-Up Transformer HV Bushings)
    const busColors = [0xffc42e, 0x2ea8ff, 0xff5c5c];
    const busCurves = [];
    const busBeads = [];
    for (let b = 0; b < 3; b++) {
      const bz = -0.2 + b * 1.15;
      const by = 7.4 + (b - 1) * 0.45;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.9, 6.9, bz),
        new THREE.Vector3(5.6, by + 0.8, bz),
        new THREE.Vector3(12.2, by + 0.5, bz),
        new THREE.Vector3(17.2, 6.45, -0.2 + b * 1.2),
      ]);
      busCurves.push(curve);
      addCel(scene, new THREE.TubeGeometry(curve, 24, 0.14, 8, false), toonMat(busColors[b]), { edges: false });
      const bMat = new THREE.MeshBasicMaterial({ color: busColors[b] });
      for (let k = 0; k < 5; k++) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), bMat);
        scene.add(sp);
        busBeads.push({ mesh: sp, curveIdx: b, offset: k / 5 });
      }
    }

    // ========================================================================
    // 5. OUTDOOR 3D SUBSTATION YARD & GIANT MECHANICAL CIRCUIT BREAKER
    // ========================================================================
    const subGroup = new THREE.Group();
    subGroup.position.set(22, 0, 1);
    scene.add(subGroup);

    addCel(subGroup, new THREE.BoxGeometry(20, 0.35, 14), toonMat(0x98a8bc), { pos: [0, 0.17, 0] });

    // 3D Step-Up Transformer
    const txGroup = new THREE.Group();
    txGroup.position.set(-4.8, 0.35, 0);
    subGroup.add(txGroup);
    addCel(txGroup, new THREE.BoxGeometry(4.2, 4.2, 4.8), toonMat(0x485a73), { pos: [0, 2.1, 0], hull: 0.06 });
    for (let f = -1.8; f <= 1.81; f += 0.72) {
      addCel(txGroup, new THREE.BoxGeometry(0.22, 3.2, 5.6), toonMat(0x5e728e), { pos: [f, 2.1, 0], edges: 35 });
    }
    [-1.2, 0, 1.2].forEach((bz) => {
      addCel(txGroup, new THREE.CylinderGeometry(0.22, 0.34, 2.1, 10), toonMat(0x8d5030), { pos: [0, 5.2, bz], hull: 0.04 });
      addCel(txGroup, new THREE.SphereGeometry(0.32, 8, 8), toonMat(0xffc42e), { pos: [0, 6.3, bz], edges: false });
    });

    // Giant 3D Mechanical Grid Circuit Breaker (with crisp GEN / GRID Plinth Plaques!)
    const brkGroup = new THREE.Group();
    brkGroup.position.set(2.5, 0.35, 0);
    subGroup.add(brkGroup);
    addCel(brkGroup, new THREE.BoxGeometry(8.4, 1.65, 3.6), toonMat(0x2b3950), { pos: [0, 0.82, 0], hull: 0.06 });

    // Crisp GEN (Gold) & GRID (Cyan) plaques mounted prominently near top of breaker plinth (cleanly above bottom synchroscope!)
    addCel(brkGroup, new THREE.BoxGeometry(2.3, 1.0, 0.14), toonMat(0xffffff, { map: createPlaqueTex("GEN", "#FFC42E", "#141B2D") }), {
      pos: [-2.7, 1.12, 1.84],
      edges: false,
    });
    addCel(brkGroup, new THREE.BoxGeometry(2.3, 1.0, 0.14), toonMat(0xffffff, { map: createPlaqueTex("GRID", "#2EA8FF", "#141B2D") }), {
      pos: [2.7, 1.12, 1.84],
      edges: false,
    });

    function addInsulatorColumn(xPos, topColor) {
      addCel(brkGroup, new THREE.CylinderGeometry(0.45, 0.62, 3.6, 12), toonMat(0x7c4529), { pos: [xPos, 3.25, 0], hull: 0.05 });
      for (let r = 0; r < 5; r++) {
        addCel(brkGroup, new THREE.CylinderGeometry(0.76, 0.76, 0.22, 12), toonMat(0xa8633e), {
          pos: [xPos, 2.05 + r * 0.62, 0],
          edges: false,
        });
      }
      addCel(brkGroup, new THREE.BoxGeometry(1.15, 0.92, 1.22), toonMat(topColor), { pos: [xPos, 5.35, 0], hull: 0.05 });
    }
    addInsulatorColumn(-2.9, 0xffc42e); // Generator Bus (Gold)
    addInsulatorColumn(2.9, 0x2ea8ff);  // Live Grid Bus (Cyan)

    // Clean Dark Metallic Receiving Contact Jaw on the right GRID post!
    addCel(brkGroup, new THREE.BoxGeometry(0.65, 0.52, 0.86), toonMat(0x1f293d), { pos: [2.35, 5.55, 0], hull: 0.04 });

    addCel(subGroup, new THREE.CylinderGeometry(0.16, 0.16, 4.6, 8), toonMat(0xffc42e), {
      pos: [-2.6, 5.95, 0],
      rot: [0, 0, Math.PI / 2],
      edges: false,
    });
    addCel(subGroup, new THREE.CylinderGeometry(0.16, 0.16, 4.2, 8), toonMat(0x2ea8ff), {
      pos: [7.4, 5.95, 0],
      rot: [0, 0, Math.PI / 2],
      edges: false,
    });

    // Clean Pivoting Heavy Copper Knife-Blade Arm (NO stray floating red box — sleek brass hinge + copper blade!)
    const breakerPivot = new THREE.Group();
    breakerPivot.position.set(-2.9, 5.45, 0);
    brkGroup.add(breakerPivot);
    const bladeArmMat = toonMat(0xe68422, { emissive: 0x000000 });
    addCel(breakerPivot, new THREE.BoxGeometry(5.85, 0.44, 0.52), bladeArmMat, { pos: [2.9, 0, 0], hull: 0.05 });
    addCel(breakerPivot, new THREE.CylinderGeometry(0.36, 0.36, 0.72, 12), toonMat(0x334155), {
      rot: [Math.PI / 2, 0, 0],
      hull: 0.04,
    });

    // Clean Emerald Sync Lock Halo Ring (105.82s+)
    const syncRingMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.0 });
    const syncRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.16, 10, 24), syncRingMat);
    syncRing.position.set(2.9, 5.45, 0);
    brkGroup.add(syncRing);

    // SHARP MULTI-SEGMENT JAGGED HIGH-VOLTAGE 3D LIGHTNING BOLTS & STARBURST FLASH (98.0 - 101.25s!)
    const faultGroup = new THREE.Group();
    faultGroup.position.set(2.65, 5.45, 0.15);
    brkGroup.add(faultGroup);
    const boltCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const boltGoldMat = new THREE.MeshBasicMaterial({ color: 0xffe44d });
    const boltCyanMat = new THREE.MeshBasicMaterial({ color: 0x45d6ff });
    const boltRedMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });

    // Crisp Cel-Shaded Radial Starburst Electric Arc Flash (replaces blocky octahedron!)
    function makeStarburstMesh(points, outerR, innerR, colorHex, depth, withOutline) {
      const sh = new THREE.Shape();
      for (let i = 0; i < points * 2; i++) {
        const a = (i / (points * 2)) * Math.PI * 2;
        const r = i % 2 === 0 ? outerR : innerR;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) sh.moveTo(px, py);
        else sh.lineTo(px, py);
      }
      sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: depth, bevelEnabled: false });
      geo.translate(0, 0, -depth * 0.5);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colorHex }));
      if (withOutline) {
        const eGeo = new THREE.EdgesGeometry(geo, 22);
        mesh.add(new THREE.LineSegments(eGeo, inkEdgeMat));
      }
      return mesh;
    }

    const flashOuter = makeStarburstMesh(12, 2.35, 0.85, 0xffd426, 0.14, true);
    const flashMid = makeStarburstMesh(10, 1.65, 0.62, 0x45d6ff, 0.18, false);
    flashMid.position.z = 0.08;
    const flashCore = makeStarburstMesh(8, 1.12, 0.42, 0xffffff, 0.22, false);
    flashCore.position.z = 0.16;
    const flashCross = makeStarburstMesh(10, 1.85, 0.68, 0xffe44d, 0.12, false);
    flashCross.rotation.y = Math.PI / 2;
    faultGroup.add(flashOuter, flashMid, flashCore, flashCross);

    const bolts = [];
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + 0.18;
      const pts = [new THREE.Vector3(0, 0, 0)];
      let curX = 0;
      let curY = 0;
      let curZ = 0;
      const stepLen = 0.85 + hash01(i * 13) * 0.35;
      for (let s = 1; s <= 5; s++) {
        // Sharp zig-zag perpendicular offset alternating + / - for unmistakable jagged lightning!
        const zigSign = s % 2 === 0 ? 1 : -1;
        const zigMag = (0.45 + hash01(i * 29 + s * 17) * 0.55) * zigSign;
        const px = -Math.sin(ang);
        const py = Math.cos(ang);
        curX = Math.cos(ang) * (s * stepLen) + px * zigMag;
        curY = Math.sin(ang) * (s * stepLen) + py * zigMag;
        curZ = (hash01(i * 31 + s * 11) - 0.5) * 1.1;
        pts.push(new THREE.Vector3(curX, curY, curZ));
      }
      const bMat = i % 4 === 0 ? boltCoreMat : i % 4 === 1 ? boltGoldMat : i % 4 === 2 ? boltCyanMat : boltRedMat;
      const bg = buildJaggedBoltGroup(pts, i % 4 === 0 ? 0.11 : 0.085, bMat);
      faultGroup.add(bg);
      bolts.push(bg);
    }

    const sparks = [];
    for (let i = 0; i < 28; i++) {
      const sm = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 6, 6),
        i % 3 === 0 ? boltCoreMat : i % 3 === 1 ? boltGoldMat : boltRedMat
      );
      faultGroup.add(sm);
      sparks.push({
        mesh: sm,
        dx: (hash01(i * 7 + 1) - 0.5) * 2.2,
        dy: hash01(i * 11 + 2) * 1.9 - 0.4,
        dz: (hash01(i * 13 + 3) - 0.5) * 1.8,
        spd: 3.8 + hash01(i * 17) * 5.2,
      });
    }
    const sparkLight = new THREE.PointLight(0xffe066, 0.0, 28);
    sparkLight.position.set(27.0, 6.2, 2.2);
    scene.add(sparkLight);
    faultGroup.visible = false;

    // Substation Steel H-Frame Gantry
    const steelMat = toonMat(0x52637c);
    addCel(subGroup, new THREE.BoxGeometry(0.65, 13.5, 0.65), steelMat, { pos: [9.0, 6.9, -2.8] });
    addCel(subGroup, new THREE.BoxGeometry(0.65, 13.5, 0.65), steelMat, { pos: [9.0, 6.9, 2.8] });
    addCel(subGroup, new THREE.BoxGeometry(0.85, 0.75, 7.6), steelMat, { pos: [9.0, 12.2, 0] });

    // ========================================================================
    // 6. STEEL LATTICE TRANSMISSION PYLONS (100% DRY SOLID TERRAIN!) & ENERGY LINES
    // ========================================================================
    const pylonsGroup = new THREE.Group();
    scene.add(pylonsGroup);

    function buildPylon(x, z, rotY) {
      const y = Math.max(0, terrainHeight(x, z));
      const pg = new THREE.Group();
      pg.position.set(x, y, z);
      pg.rotation.y = rotY || 0;

      const legGeo = new THREE.CylinderGeometry(0.14, 0.24, 15.2, 6);
      [
        [-1.3, -1.3, 0.07, -0.07],
        [1.3, -1.3, -0.07, -0.07],
        [-1.3, 1.3, 0.07, 0.07],
        [1.3, 1.3, -0.07, 0.07],
      ].forEach((lo) => {
        addCel(pg, legGeo, steelMat, {
          pos: [lo[0] * 0.65, 7.5, lo[1] * 0.65],
          rot: [lo[3], 0, lo[2]],
          edges: false,
        });
      });
      [3.5, 7.0, 10.5, 13.8].forEach((hy, idx) => {
        const w = 2.6 - idx * 0.45;
        addCel(pg, new THREE.BoxGeometry(w, 0.22, w), steelMat, { pos: [0, hy, 0], edges: false });
      });
      addCel(pg, new THREE.BoxGeometry(0.42, 0.42, 6.8), steelMat, { pos: [0, 13.6, 0] });
      addCel(pg, new THREE.BoxGeometry(0.38, 0.38, 5.0), steelMat, { pos: [0, 11.2, 0] });
      [-3.0, 0, 3.0].forEach((iz) => {
        addCel(pg, new THREE.CylinderGeometry(0.16, 0.16, 0.9, 6), toonMat(0x2ea8ff), { pos: [0, 13.0, iz], edges: false });
      });
      pylonsGroup.add(pg);
      return [
        new THREE.Vector3(x, y + 12.6, z - 3.0),
        new THREE.Vector3(x, y + 12.6, z),
        new THREE.Vector3(x, y + 12.6, z + 3.0),
      ];
    }

    // West Line: House <- Dry West-Bank Pylon (-47, 15) <- Dry West-Bank Pylon (-31, 9) <- Exterior Wall Bushing Bracket (-13.65, 11.25, 2..6)!
    // Checked: riverCenterX(9) = -20.85 -> |-31 - (-20.85)| = 10.15 > 8.0 (100% DRY!)
    // Checked: riverCenterX(15) = -20.97 -> |-47 - (-20.97)| = 26.03 > 8.0 (100% DRY!)
    const westNodes = [
      [new THREE.Vector3(-54.6, 7.2, 13.5), new THREE.Vector3(-54.6, 7.2, 13.7), new THREE.Vector3(-54.6, 7.2, 13.9)],
      buildPylon(-47, 15, -0.18),
      buildPylon(-31, 9, -0.14),
      [new THREE.Vector3(-13.65, 11.25, 2.0), new THREE.Vector3(-13.65, 11.25, 4.0), new THREE.Vector3(-13.65, 11.25, 6.0)],
    ];
    // East Line: Substation Gantry -> Dry East Pylons -> City!
    const eastNodes = [
      [new THREE.Vector3(31.0, 12.2, -1.8), new THREE.Vector3(31.0, 12.2, 1.0), new THREE.Vector3(31.0, 12.2, 3.8)],
      buildPylon(41, -1, 0.12),
      buildPylon(53, -4, 0.12),
      [new THREE.Vector3(64, 15.0, -5.5), new THREE.Vector3(64, 15.0, -3.0), new THREE.Vector3(64, 15.0, -0.5)],
    ];

    const cableMat = new THREE.MeshBasicMaterial({ color: 0x1b2436 });
    const gridEnergyBeads = [];
    const gridBeadMat = new THREE.MeshBasicMaterial({ color: 0xffd43b });
    const gridBeadGeo = new THREE.SphereGeometry(0.36, 8, 8);

    function connectTowerLine(nodeList, dirSign) {
      for (let i = 0; i < nodeList.length - 1; i++) {
        for (let phase = 0; phase < 3; phase++) {
          const p0 = nodeList[i][phase];
          const p1 = nodeList[i + 1][phase];
          const mid = p0.clone().lerp(p1, 0.5);
          mid.y -= 1.85;
          const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
          scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.085, 5, false), cableMat));
          for (let k = 0; k < 3; k++) {
            const bm = new THREE.Mesh(gridBeadGeo, gridBeadMat);
            scene.add(bm);
            gridEnergyBeads.push({ mesh: bm, curve: curve, offset: (k + phase * 0.33) / 3, dir: dirSign });
          }
        }
      }
    }
    connectTowerLine(westNodes, -1);
    connectTowerLine(eastNodes, +1);

    // ========================================================================
    // ZONE C — 3D SUNLIT CITY SKYLINE & FOREGROUND ROOFTOP A/C UNITS
    // ========================================================================
    const cityGroup = new THREE.Group();
    scene.add(cityGroup);

    addCel(cityGroup, new THREE.BoxGeometry(54, 0.35, 50), toonMat(0x7c8fa6), { pos: [82, 0.17, -6] });

    const cityWindowMats = [];
    const bldgSpecs = [
      [68, -10, 7.5, 22, 7.5, "#546985", 3, 7],
      [77, -14, 8.5, 31, 8.5, "#465B78", 4, 9],
      [87, -18, 9.0, 35, 9.0, "#506D91", 4, 10],
      [97, -12, 8.0, 26, 8.0, "#CC8460", 3, 8],
      [75, -2, 7.0, 20, 7.0, "#667E9C", 3, 6],
      [85, -3, 8.5, 29, 8.5, "#445D7B", 4, 9],
      [95, -1, 7.5, 23, 7.5, "#5A7C9E", 3, 7],
      [104, -5, 7.0, 19, 7.0, "#BA6E56", 3, 6],
      [74, 9, 6.8, 17, 6.8, "#526B8A", 3, 5],
      [84, 10, 7.8, 22, 7.8, "#435975", 3, 7],
      [94, 9, 7.2, 18, 7.2, "#C48A5C", 3, 6],
      [65, -22, 7.2, 24, 7.2, "#486182", 3, 8],
      [80, -25, 8.5, 28, 8.5, "#3E5470", 4, 9],
      [96, -24, 8.0, 24, 8.0, "#587694", 3, 8],
    ];

    bldgSpecs.forEach((b, idx) => {
      const [bx, bz, bw, bh, bd, colHex, cols, rows] = b;
      const wallTex = createBuildingWindowTex(cols, rows, colHex, "#24334A");
      const emTex = createWindowEmissiveTex(cols, rows);
      const sideMat = toonMat(0xffffff, {
        map: wallTex,
        emissive: 0xffcf40,
        emissiveMap: emTex,
        emissiveIntensity: 0.9,
      });
      const topMat = toonMat(colHex);
      cityWindowMats.push(sideMat);

      addCel(
        cityGroup,
        new THREE.BoxGeometry(bw, bh, bd),
        [sideMat, sideMat, topMat, topMat, sideMat, sideMat],
        { pos: [bx, bh * 0.5 + 0.3, bz], hull: 0.14 }
      );
      if (bh >= 24) {
        addCel(cityGroup, new THREE.BoxGeometry(bw * 0.45, 2.2, bd * 0.45), toonMat(0x324259), {
          pos: [bx, bh + 1.4, bz],
        });
        if (idx % 2 === 0) {
          addCel(cityGroup, new THREE.CylinderGeometry(0.1, 0.22, 6.0, 6), toonMat(0xdbe4ef), {
            pos: [bx, bh + 5.2, bz],
            edges: false,
          });
        }
      }
    });

    // HERO FOREGROUND CITY ROOFTOP TOWER WITH 4 DETAILED 3D A/C UNITS (x = 62, z = +7.5)
    const acTowerGroup = new THREE.Group();
    acTowerGroup.position.set(62, 0.3, 7.5);
    cityGroup.add(acTowerGroup);
    const acWallTex = createBuildingWindowTex(4, 5, "#506988", "#223047");
    const acEmTex = createWindowEmissiveTex(4, 5);
    const acWallMat = toonMat(0xffffff, {
      map: acWallTex,
      emissive: 0xffcf40,
      emissiveMap: acEmTex,
      emissiveIntensity: 0.9,
    });
    cityWindowMats.push(acWallMat);
    addCel(
      acTowerGroup,
      new THREE.BoxGeometry(13.6, 14.2, 8.8),
      [acWallMat, acWallMat, toonMat(0xb6c4d4), toonMat(0x3f4f66), acWallMat, acWallMat],
      { pos: [0, 7.1, 0], hull: 0.12 }
    );
    addCel(acTowerGroup, new THREE.BoxGeometry(14.0, 0.65, 0.45), toonMat(0x3f4f66), { pos: [0, 14.5, 4.3] });
    addCel(acTowerGroup, new THREE.BoxGeometry(14.0, 0.65, 0.45), toonMat(0x3f4f66), { pos: [0, 14.5, -4.3] });

    const acUnits = [];
    for (let i = 0; i < 4; i++) {
      const ux = -4.5 + i * 3.0;
      const ug = new THREE.Group();
      ug.position.set(ux, 14.25, 0.2);
      acTowerGroup.add(ug);

      addCel(ug, new THREE.BoxGeometry(2.35, 1.95, 2.35), toonMat(0xdce5f0), { pos: [0, 0.98, 0], hull: 0.06 });
      addCel(ug, new THREE.BoxGeometry(1.7, 1.25, 0.14), toonMat(0x2c3a50), { pos: [0, 0.95, 1.18] });
      addCel(ug, new THREE.CylinderGeometry(0.95, 0.95, 0.26, 16), toonMat(0x1b2436), { pos: [0, 2.02, 0] });

      const fanPivot = new THREE.Group();
      fanPivot.position.set(0, 2.12, 0);
      ug.add(fanPivot);
      const fanMat = toonMat(0x28a4fa);
      addCel(fanPivot, new THREE.BoxGeometry(1.65, 0.1, 0.34), fanMat, { edges: false });
      addCel(fanPivot, new THREE.BoxGeometry(0.34, 0.1, 1.65), fanMat, { edges: false });
      addCel(fanPivot, new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10), toonMat(0xffc42e), { edges: false });

      const ledMat = toonMat(0x475569, { emissive: 0xff3333, emissiveIntensity: 0.0 });
      addCel(ug, new THREE.SphereGeometry(0.22, 8, 8), ledMat, { pos: [0.85, 1.65, 1.15], edges: false });

      const surgeBoltMat = new THREE.MeshBasicMaterial({ color: 0xff3f3f, transparent: true, opacity: 0.0 });
      const surgeRing = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.13, 8, 20), surgeBoltMat);
      surgeRing.rotation.x = Math.PI / 2;
      surgeRing.position.set(0, 2.3, 0);
      ug.add(surgeRing);

      acUnits.push({
        group: ug,
        fan: fanPivot,
        ledMat: ledMat,
        surgeMat: surgeBoltMat,
        surgeRing: surgeRing,
        onTime: 72.55 + i * 0.3,
      });
    }

    // ========================================================================
    // SILKY-SMOOTH C1/C2 CAMERA WAYPOINT CHOREOGRAPHY (0.00 -> 120.00s)
    // ========================================================================
    const CAM_KEYS = [
      // SCENE 0 (0 - 7.15s): Cutaway House -> Aerial flight over River/Dam -> Dive into Power Plant!
      { t: 0.0,   pos: [-60.5, 6.8, 44.5], look: [-62.0, 5.4, 17.5], fov: 56 },
      { t: 1.1,   pos: [-58.8, 5.4, 34.5], look: [-61.2, 5.3, 16.5], fov: 55 },
      { t: 2.1,   pos: [-62.4, 6.4, 30.8], look: [-62.0, 6.2, 17.2], fov: 54 },
      { t: 2.74,  pos: [-60.0, 8.2, 34.0], look: [-56.0, 6.0, 16.0], fov: 56 },
      { t: 4.1,   pos: [-36.0, 22.0, 42.0], look: [-5.0, 7.5, -14.0], fov: 58 },
      { t: 5.7,   pos: [-15.0, 15.5, 22.0], look: [-1.0, 5.5, -5.0], fov: 57 },
      { t: 7.15,  pos: [4.2, 6.4, 17.2],   look: [0.0, 4.1, 0.5], fov: 56 },

      // SCENE 1 (7.15 - 19.00s): Continuous Hero Orbit around Cutaway Rotor & Stator
      { t: 9.8,   pos: [-4.6, 6.8, 16.2],  look: [0.0, 4.1, 0.5], fov: 55 },
      { t: 12.8,  pos: [2.8, 5.2, 15.6],   look: [0.0, 4.3, 0.5], fov: 54 },
      { t: 15.8,  pos: [-2.8, 5.8, 15.8],  look: [0.0, 4.6, 0.5], fov: 54 }, // Clean headroom above Coil A for "ROTOR & STATOR"
      { t: 18.6,  pos: [5.4, 6.5, 16.8],   look: [0.0, 4.4, 0.5], fov: 55 }, // "STATOR"

      // SCENE 2 (19.00 - 34.25s): Weak Grey Magnet -> Dim City -> Electromagnet + DC Boost -> Heroic Pylons+Gold City!
      { t: 20.1,  pos: [1.8, 5.2, 14.5],   look: [0.0, 4.4, 0.5], fov: 54 },
      { t: 21.8,  pos: [48.0, 19.5, 34.0], look: [82.0, 13.5, -6.0], fov: 57 },
      { t: 23.6,  pos: [58.0, 16.5, 37.5], look: [84.0, 13.0, -7.0], fov: 57 },
      { t: 24.7,  pos: [7.6, 7.0, 15.8],   look: [1.4, 4.4, -0.8], fov: 56 },
      { t: 27.6,  pos: [6.4, 6.4, 14.4],   look: [1.2, 4.3, -0.6], fov: 55 },
      { t: 29.8,  pos: [-3.2, 6.2, 14.8],  look: [0.4, 4.2, 0.0], fov: 55 },
      { t: 31.3,  pos: [37.0, 25.0, 42.0], look: [74.0, 13.0, -6.0], fov: 58 }, // Distinct crane framing energized pylons -> blazing skyline!
      { t: 32.6,  pos: [45.0, 22.0, 44.0], look: [74.0, 13.0, -6.0], fov: 58 },
      { t: 33.7,  pos: [8.4, 6.8, 14.8],   look: [2.2, 4.3, -1.5], fov: 56 },

      // SCENE 3 (34.25 - 51.30s): 1-Coil 0V Flicker -> 3-Phase 120° Coils Fly In!
      { t: 35.4,  pos: [-1.8, 5.2, 16.8],  look: [0.0, 4.0, 0.5], fov: 56 },
      { t: 38.0,  pos: [2.8, 5.8, 16.2],   look: [0.0, 4.0, 0.5], fov: 56 },
      { t: 40.9,  pos: [-3.4, 6.4, 17.6],  look: [0.0, 4.1, 0.5], fov: 57 },
      { t: 43.8,  pos: [3.2, 5.8, 16.4],   look: [0.0, 4.1, 0.5], fov: 56 },
      { t: 47.4,  pos: [-2.4, 6.0, 15.8],  look: [0.0, 4.1, 0.5], fov: 55 },
      { t: 50.4,  pos: [3.8, 7.2, 17.2],   look: [0.4, 4.2, 0.5], fov: 56 },

      // SCENE 4 (51.30 - 72.10s): Unobstructed Interior Turbine Shaft Arc -> Math Lock -> Synchronous Generator (ZERO wall/stator clip!)
      { t: 51.5,  pos: [-6.6, 8.6, 8.2],    look: [-0.4, 4.6, -2.5], fov: 56 }, // Clean sweep around stator front-left
      { t: 52.6,  pos: [-10.0, 8.4, -2.8],  look: [0.2, 4.8, -6.6], fov: 57 },  // Inside open hall: full 14-blade turbine + helical shaft + trip beacon!
      { t: 54.6,  pos: [-9.6, 7.8, -1.6],   look: [0.2, 4.8, -6.4], fov: 56 },
      { t: 56.4,  pos: [-11.8, 8.8, 11.4],  look: [0.0, 4.4, -1.0], fov: 56 },  // Wide heroic 3/4 arc — zero stator graze!
      { t: 58.2,  pos: [-6.4, 7.2, 15.2],   look: [0.0, 4.4, -1.5], fov: 56 },
      { t: 62.5,  pos: [6.2, 6.6, 16.6],   look: [0.0, 4.1, 0.2], fov: 56 },
      { t: 66.0,  pos: [-4.0, 5.8, 15.6],  look: [0.0, 4.1, 0.5], fov: 55 },
      { t: 69.2,  pos: [7.8, 8.6, 18.8],   look: [0.0, 4.4, -2.0], fov: 57 },
      { t: 71.8,  pos: [12.0, 9.8, 20.5],  look: [0.5, 4.6, -2.5], fov: 58 },

      // SCENE 5 (72.10 - 93.70s): Rooftop 4 A/C Units -> High Clear Arc -> Governor Steam Valve -> AVR Cabinet + Glowing Cyan DC Conduits!
      { t: 73.1,  pos: [52.5, 22.8, 24.5], look: [62.0, 15.6, 7.5], fov: 55 },
      { t: 75.8,  pos: [71.0, 23.2, 25.2], look: [62.0, 15.4, 7.5], fov: 55 },
      { t: 77.1,  pos: [24.0, 21.5, 29.0], look: [2.0, 6.5, -2.0], fov: 57 },  // High unobstructed arc over substation & busbars!
      { t: 78.5,  pos: [-9.2, 9.2, 11.4],  look: [-0.8, 5.4, -6.2], fov: 56 }, // Clean entry inside open hall!
      { t: 81.4,  pos: [-9.6, 10.0, 1.6],  look: [-1.0, 7.8, -7.8], fov: 53 },
      { t: 84.8,  pos: [-8.2, 9.4, 4.8],   look: [-0.8, 7.2, -7.6], fov: 54 },
      { t: 87.6,  pos: [9.8, 6.3, 12.2],   look: [3.6, 4.1, -2.5], fov: 55 },  // Unoccluded view of AVR + glowing cyan DC feed + slip rings!
      { t: 91.0,  pos: [7.6, 6.0, 11.8],   look: [3.6, 4.1, -2.5], fov: 55 },
      { t: 93.3,  pos: [14.5, 8.8, 19.2],  look: [13.5, 4.6, 0.2], fov: 56 },  // Clean outdoor transition to substation breaker!

      // SCENE 6 (93.70 - 108.65s): Outdoor Substation Yard & Giant 3D Circuit Breaker!
      { t: 95.0,  pos: [24.2, 9.4, 21.8],  look: [24.0, 3.9, 1.0], fov: 56 },
      { t: 98.2,  pos: [22.8, 7.6, 18.4],  look: [24.5, 4.1, 1.0], fov: 55 },
      { t: 100.4, pos: [26.2, 7.2, 18.8],  look: [24.5, 4.1, 1.0], fov: 55 },
      { t: 103.2, pos: [30.2, 8.2, 19.8],  look: [24.2, 4.0, 1.0], fov: 56 },
      { t: 106.1, pos: [25.6, 7.2, 18.2],  look: [24.5, 4.1, 1.0], fov: 55 },
      { t: 108.4, pos: [28.0, 9.2, 21.5],  look: [23.5, 4.4, 1.0], fov: 57 },

      // SCENE 7 (108.65 - 120.00s): Continuous Sweeping Drone Pullback Revealing Cutaway House + River + Dam + Plant + Golden City!
      { t: 109.8, pos: [-16.0, 16.5, 25.0], look: [-1.0, 6.2, -6.5], fov: 57 },
      { t: 112.4, pos: [8.0, 20.5, 36.0],   look: [2.5, 5.2, -2.5], fov: 58 },
      { t: 115.6, pos: [-80.0, 25.5, 64.0], look: [0.5, 8.0, -2.5], fov: 60 }, // Sweeps open cutaway house cleanly into foreground-left!
      { t: 117.8, pos: [-92.0, 31.5, 69.0], look: [-0.5, 8.4, -2.8], fov: 60 },
      { t: 120.0, pos: [-104.0, 37.5, 74.0], look: [-1.0, 8.8, -3.0], fov: 60 }, // Active fluid rising pullback through 120.0s!
    ];

    // Time-weighted C1 Catmull-Rom / cubic Hermite camera spline (silky smooth across every beat!)
    function evalCamera(t) {
      let i = 0;
      while (i < CAM_KEYS.length - 2 && t >= CAM_KEYS[i + 1].t) i++;
      const k0 = CAM_KEYS[Math.max(0, i - 1)];
      const k1 = CAM_KEYS[i];
      const k2 = CAM_KEYS[Math.min(CAM_KEYS.length - 1, i + 1)];
      const k3 = CAM_KEYS[Math.min(CAM_KEYS.length - 1, i + 2)];

      const dt1 = Math.max(0.001, k2.t - k1.t);
      const dt0 = Math.max(0.001, k1.t - k0.t);
      const dt2 = Math.max(0.001, k3.t - k2.t);
      const u = clamp01((t - k1.t) / dt1);

      // Detect long cross-zone aerial flights (dist > 28) vs local orbits so fast flights stay crisp without looping
      const segDist = Math.hypot(k2.pos[0] - k1.pos[0], k2.pos[1] - k1.pos[1], k2.pos[2] - k1.pos[2]);
      const isLongFlight = segDist > 28;
      const tension = isLongFlight ? 0.12 : 0.42;

      function interpAxis(idx, prop) {
        const p0 = k0[prop][idx];
        const p1 = k1[prop][idx];
        const p2 = k2[prop][idx];
        const p3 = k3[prop][idx];

        if (isLongFlight) {
          // Ultra-silky quintic ease-in-out on cross-world swoops
          const s = smootherstep(u);
          return p1 + (p2 - p1) * s;
        }
        // Time-weighted C1 Catmull-Rom Hermite tangents for continuous buttery velocity!
        const vPrev = i === 0 ? (p2 - p1) / dt1 : (p1 - p0) / dt0;
        const vCurr = (p2 - p1) / dt1;
        const vNext = i >= CAM_KEYS.length - 2 ? (p2 - p1) / dt1 : (p3 - p2) / dt2;

        // Clamp tangents if adjacent segment is a long flight so local orbits never inherit cross-world momentum
        const prevDist = Math.hypot(k1.pos[0] - k0.pos[0], k1.pos[1] - k0.pos[1], k1.pos[2] - k0.pos[2]);
        const nextDist = Math.hypot(k3.pos[0] - k2.pos[0], k3.pos[1] - k2.pos[1], k3.pos[2] - k2.pos[2]);
        const m1 = (prevDist > 28 ? vCurr * 0.5 : (vPrev + vCurr) * 0.5) * dt1 * (1 - tension);
        const m2 = (nextDist > 28 ? vCurr * 0.5 : (vCurr + vNext) * 0.5) * dt1 * (1 - tension);

        const s = smoothstep(u) * 0.35 + u * 0.65;
        const s2 = s * s;
        const s3 = s2 * s;
        return (2 * s3 - 3 * s2 + 1) * p1 + (s3 - 2 * s2 + s) * m1 + (-2 * s3 + 3 * s2) * p2 + (s3 - s2) * m2;
      }

      // Gentle continuous living camera parallax breathing
      const driftX = Math.sin(t * 0.92) * 0.36;
      const driftY = Math.cos(t * 0.68) * 0.22;

      // Short-circuit blast shake (98.05 - 101.25s)
      const isFaultShake = t >= 98.05 && t <= 101.25;
      const shakeAmp = isFaultShake ? 0.55 * (1 - clamp01((t - 100.4) / 0.85)) : 0;
      const shX = shakeAmp * Math.sin(t * 78.0);
      const shY = shakeAmp * Math.cos(t * 94.0);

      camera.position.set(
        interpAxis(0, "pos") + driftX + shX,
        interpAxis(1, "pos") + driftY + shY,
        interpAxis(2, "pos")
      );
      camera.lookAt(
        interpAxis(0, "look") + shX * 0.5,
        interpAxis(1, "look") + shY * 0.5,
        interpAxis(2, "look")
      );
      const fov = lerp(k1.fov, k2.fov, smootherstep(u));
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }

    const projVec = new THREE.Vector3();
    function projectToScreen(wx, wy, wz) {
      projVec.set(wx, wy, wz).project(camera);
      return {
        x: (projVec.x * 0.5 + 0.5) * W,
        y: (-projVec.y * 0.5 + 0.5) * H,
        visible: projVec.z < 1.0 && projVec.z > -1.0,
      };
    }

    // ------------------------------------------------------------------------
    // PER-FRAME DETERMINISTIC WORLD UPDATE + SYNCHRONOUS RENDER
    // ------------------------------------------------------------------------
    function update(t) {
      // 1. Update Silky-Smooth Camera
      evalCamera(t);

      // 2. Living Nature (Drifting/bobbing clouds, swaying trees, flowing river + foam chevrons, waterfall, cooling vapor)
      for (let i = 0; i < cloudData.length; i++) {
        const cd = cloudData[i];
        cd.g.position.x = ((cd.x0 + t * cd.speed + 145) % 290) - 145;
        cd.g.position.y = cd.y0 + Math.sin(t * 0.65 + cd.phase) * 0.65;
      }
      for (let i = 0; i < treeEntries.length; i++) {
        const te = treeEntries[i];
        te.canopy.rotation.z = Math.sin(t * 1.45 + te.phase) * 0.036;
        te.canopy.rotation.x = Math.cos(t * 1.12 + te.phase) * 0.022;
      }
      waterTex.offset.y = -t * 0.48;
      wfTex.offset.y = t * 1.65;
      for (let i = 0; i < riverRipples.length; i++) {
        const rr = riverRipples[i];
        const u = (t * 0.095 + rr.offset) % 1;
        const rz = -18 + u * 96;
        const rx = riverCenterX(rz) + rr.lane;
        rr.mesh.position.set(rx, -0.24, rz);
        const rxNext = riverCenterX(rz + 1.5);
        rr.mesh.rotation.y = Math.atan2(rxNext - riverCenterX(rz), 1.5);
      }
      for (let i = 0; i < mistPuffs.length; i++) {
        const sc = 0.85 + 0.35 * Math.sin(t * 4.8 + i * 1.1);
        mistPuffs[i].scale.set(sc * 1.25, sc * 0.85, sc);
        mistPuffs[i].position.y = 0.55 + 0.35 * Math.abs(Math.sin(t * 4.0 + i * 0.9));
      }
      for (let i = 0; i < coolVapor.length; i++) {
        const cv = coolVapor[i];
        const u = (t * 0.22 + i / coolVapor.length) % 1;
        cv.group.position.set(
          14.5 + u * 4.2 + Math.sin(u * 4.0 + i) * 0.6,
          15.4 + u * 9.5,
          -15.5 - u * 2.2
        );
        const sc = 0.9 + u * 2.1;
        cv.group.scale.set(sc, sc * 0.72, sc);
        // Smooth fade-in at rim & soft fade-out in sky!
        cv.mat.opacity = Math.sin(u * Math.PI) * 0.58 * (1 - u * 0.35);
      }

      // 3. Zone A Suburban Cutaway House (Switch flip 0.50s -> Progressive Conduit Wavefront -> Bulb Lights at 1.72s!)
      const swOn = t >= 0.5;
      switchLever.rotation.x = swOn ? -0.45 : 0.45;
      switchLever.position.y = swOn ? 0.14 : -0.14;
      switchLeverMat.color.setHex(swOn ? 0x22c55e : 0xe63946);

      // Pre-switch live service beads always gently flow up to the switch!
      for (let i = 0; i < preBeads.length; i++) {
        const u = (t * 0.55 + i / preBeads.length) % 1;
        preSwitchCurve.getPoint(u, preBeads[i].position);
      }
      // Post-switch beads progressively race from Switch (u=0 at 0.50s) -> Bulb (u=1 at 1.72s), then flow continuously!
      const frontU = clamp01((t - 0.5) / 1.22);
      for (let i = 0; i < houseBeads.length; i++) {
        if (!swOn) {
          houseBeads[i].visible = false;
        } else {
          const u = (t * 0.72 + i / houseBeads.length) % 1;
          // Before wavefront reaches bulb (0.50 -> 1.72s), ONLY render beads behind the racing wavefront!
          const active = u <= frontU;
          houseBeads[i].visible = active;
          if (active) {
            postSwitchCurve.getPoint(u, houseBeads[i].position);
          }
        }
      }

      const bulbLit = t >= 112.0 ? 1.0 : clamp01((t - 1.72) / 0.24);
      const bulbPower = swOn ? bulbLit : 0;
      bulbGlassMat.color.setHex(bulbPower > 0.35 ? 0xffe466 : 0xcfd9e6);
      bulbGlassMat.emissiveIntensity = bulbPower * 1.15;
      bulbHaloMat.opacity = bulbPower * 0.34;
      bulbHalo.scale.setScalar(0.86 + bulbPower * 0.24 + 0.06 * Math.sin(t * 8));
      rayMat.opacity = bulbPower * 0.9;
      bulbRays.rotation.z = t * 0.48;
      // Capped at 0.55 intensity so living room keeps rich cozy contrast (ZERO whiteout!)
      houseBulbLight.intensity = bulbPower * 0.55;

      // 4. Cutaway Power Plant Hall Cover (Walls, Side/Front Columns & Roof fade cleanly when camera approaches!)
      const camDistPlant = Math.hypot(camera.position.x, camera.position.z);
      const coverOp = smoothstep((camDistPlant - 38) / 18);
      hallCoverGroup.visible = coverOp > 0.03;
      hallWallMat.opacity = coverOp * 0.92;
      hallBeamMat.opacity = coverOp * 0.96;
      hallRoofMat.opacity = coverOp * 0.95;
      hallGlassMat.opacity = coverOp * 0.62;

      // 5. Hero Synchronous Generator Spin + Physical Single-Coil Shudder (34.4-40.2s) & Short-Circuit Jolt (98-101.2s)!
      const shaftAng = computeShaftAngle(t);
      const isShortJolt = t >= 98.05 && t <= 101.25;
      const isSingleCoilShudder = t >= 34.4 && t <= 40.4;
      const zeroDip = 1 - Math.abs(Math.sin(shaftAng)); // Peaks twice per spin when 1-coil power hits 0 V!
      const shudderAng = isSingleCoilShudder ? Math.sin(t * 44) * 0.075 * zeroDip : 0;
      const shudderPos = isSingleCoilShudder ? Math.sin(t * 52) * 0.055 * zeroDip : 0;
      const shaftShake = isShortJolt ? Math.sin(t * 68) * 0.24 : 0;

      shaftGroup.rotation.z = shaftAng + shaftShake + shudderAng;
      rotorPivot.rotation.z = shaftAng + shaftShake + shudderAng;
      statorGroup.position.x = shudderPos + (isShortJolt ? Math.sin(t * 74) * 0.08 : 0);

      // Rotor Visual State
      const isWeakMode = t >= 19.0 && t < 24.3;
      const isEmagMode = t >= 24.3;
      barMagGroup.visible = !isWeakMode && !isEmagMode;
      weakMagGroup.visible = isWeakMode;
      emagGroup.visible = isEmagMode;

      // DC Excitation strength & Magnetic Flux Expansion
      const dcRamp1 = clamp01((t - 28.38) / 3.2);
      const acLoadSag = smoothPulse(t, 74.8, 88.2, 1.6);
      const avrBoost = smoothstep((t - 87.8) / 2.6);
      let dcLevel = 0.65;
      if (isWeakMode) dcLevel = 0.16;
      else if (t >= 24.3 && t < 34.25) dcLevel = lerp(0.32, 1.0, dcRamp1);
      else if (t >= 74.5 && t <= 93.7) dcLevel = 0.82 - 0.18 * acLoadSag + 0.24 * avrBoost;
      else dcLevel = 0.92;

      const fluxPulse = 1 + 0.045 * Math.sin(t * 7.5);
      fluxGroup.scale.setScalar(lerp(0.56, 1.18, dcLevel) * fluxPulse);
      fluxMat.opacity = lerp(0.24, 0.92, dcLevel);
      fluxLight.intensity = lerp(0.18, 1.1, dcLevel);
      fieldCoilMat.emissiveIntensity = lerp(0.08, 0.72, dcLevel);

      // Sync 3D AVR / DC Cabinet Screen & Top Beacon 100% with Live HUD Voltage/Exciter State!
      if (isWeakMode) {
        avrDisplay.draw("OFF / WEAK", "LOW VOLTAGE", "#FF4B4B", "#FF8585", ["#FF4B4B", "#334155", "#334155"], "#FF5454");
        avrBeaconMat.color.setHex(0xff4b4b);
        avrBeaconMat.emissive.setHex(0xff3333);
        avrBeaconMat.emissiveIntensity = 0.45 + 0.35 * Math.sin(t * 10);
      } else if (t >= 24.3 && t < 34.25) {
        const kv2 = lerp(4.2, 13.8, dcRamp1);
        const dcPct2 = Math.round(lerp(25, 96, dcRamp1));
        const c1 = kv2 >= 13.2 ? "#22C55E" : kv2 >= 8.0 ? "#FFC42E" : "#60C6FF";
        const st2 = dcRamp1 < 0.05 ? "DC: " + dcPct2 + "%" : dcRamp1 < 0.95 ? "DC: " + dcPct2 + "%" : "EXCITER ON";
        avrDisplay.draw(kv2.toFixed(1) + " kV", st2, c1, "#2EA8FF", [c1, "#2EA8FF", "#FFC42E"], "#2EA8FF");
        avrBeaconMat.color.setHex(0x2ea8ff);
        avrBeaconMat.emissive.setHex(0x2ea8ff);
        avrBeaconMat.emissiveIntensity = lerp(0.35, 1.35, dcRamp1);
      } else if (t >= 74.8 && t <= 93.7) {
        const sag5 = clamp01((t - 74.8) / 1.8);
        const fix5 = clamp01((t - 88.0) / 2.6);
        const kv5 = 13.8 - 1.4 * sag5 * (1 - fix5);
        const isSag = kv5 < 13.4;
        const isBoosting = fix5 > 0.02 && fix5 < 0.98;
        const c1 = isSag ? "#FF4B4B" : "#22C55E";
        const st5 = isBoosting ? "AVR BOOST" : isSag ? "VOLT SAG!" : "EXCITER ON";
        const c2 = isBoosting ? "#60C6FF" : isSag ? "#FF7A7A" : "#2EA8FF";
        avrDisplay.draw(
          kv5.toFixed(1) + " kV",
          st5,
          c1,
          c2,
          [isSag ? "#FF4B4B" : "#22C55E", isBoosting ? "#60C6FF" : "#2EA8FF", "#FFC42E"],
          isSag && !isBoosting ? "#FF5454" : "#2EA8FF"
        );
        avrBeaconMat.color.setHex(isSag && !isBoosting ? 0xff4b4b : 0x2ea8ff);
        avrBeaconMat.emissive.setHex(isSag && !isBoosting ? 0xff3333 : 0x2ea8ff);
        avrBeaconMat.emissiveIntensity = isBoosting ? 1.55 : isSag ? 0.95 : 0.75;
      } else {
        avrDisplay.draw("13.8 kV", "EXCITER ON", "#22C55E", "#2EA8FF", ["#22C55E", "#2EA8FF", "#FFC42E"], "#2EA8FF");
        avrBeaconMat.color.setHex(0x2ea8ff);
        avrBeaconMat.emissive.setHex(0x2ea8ff);
        avrBeaconMat.emissiveIntensity = 0.65;
      }

      const dcSpeed = lerp(0.4, 1.45, dcLevel);
      for (let i = 0; i < dcBeads.length; i++) {
        const c = i % 2 === 0 ? dcCurve1 : dcCurve2;
        const u = (t * dcSpeed + i / dcBeads.length) % 1;
        c.getPoint(u, dcBeads[i].position);
        dcBeads[i].scale.setScalar(lerp(0.6, 1.28, dcLevel));
        dcBeads[i].visible = t >= 24.3 || t < 7.0;
      }

      // 6. 3-Phase Stator Coils with Spring Overshoot Fly-In (`easeOutBack`) + Single-Coil 0V Hall Flicker!
      const rawB = t >= 40.95 ? clamp01((t - 40.95) / 0.58) : t < 7.15 ? 1.0 : 0.0;
      const rawC = t >= 41.45 ? clamp01((t - 41.45) / 0.58) : t < 7.15 ? 1.0 : 0.0;
      const springB = rawB > 0 && rawB < 1 ? easeOutBack(rawB) : rawB;
      const springC = rawC > 0 && rawC < 1 ? easeOutBack(rawC) : rawC;

      placeCoilPair(phaseAGroup, 0, 1.0);
      placeCoilPair(phaseBGroup, (1 - springB) * 5.2, clamp01(rawB * 1.4));
      placeCoilPair(phaseCGroup, (1 - springC) * 5.2, clamp01(rawC * 1.4));

      const singleCoilWave = Math.abs(Math.sin(shaftAng));
      const inSingleFlicker = t >= 34.4 && t <= 40.75;
      const flickerPower = inSingleFlicker ? Math.pow(singleCoilWave, 1.65) : 1.0;

      coilMatA.emissiveIntensity = inSingleFlicker ? 0.86 * flickerPower : 0.12 + 0.58 * singleCoilWave;
      coilMatB.emissiveIntensity = 0.12 + 0.58 * Math.abs(Math.sin(shaftAng - (2 * Math.PI) / 3));
      coilMatC.emissiveIntensity = 0.12 + 0.58 * Math.abs(Math.sin(shaftAng - (4 * Math.PI) / 3));

      // Overhead industrial hall lamps & ambient wash visibly flicker dark-to-bright twice/spin at 0:34-0:40!
      hallLampBulbMat.color.setHex(flickerPower > 0.22 ? 0xfff1a8 : 0x56647a);
      hallLampBulbMat.emissiveIntensity = inSingleFlicker ? 1.25 * flickerPower : 0.85;
      hallLampBeamMat.opacity = inSingleFlicker ? 0.22 * flickerPower : 0.11;
      hallLampLight.intensity = inSingleFlicker ? 0.65 * flickerPower : 0.32;
      sunLight.intensity = inSingleFlicker ? 0.36 + 0.22 * flickerPower : 0.56;
      hemiLight.intensity = inSingleFlicker ? 0.26 + 0.13 * flickerPower : 0.38;

      const arcVis = smoothPulse(t, 43.05, 51.1, 0.3);
      arc120Mat.opacity = arcVis * 0.94;
      arc120Mesh.visible = arcVis > 0.02;

      for (let i = 0; i < busBeads.length; i++) {
        const bb = busBeads[i];
        const showPhase = bb.curveIdx === 0 || (bb.curveIdx === 1 && rawB > 0.5) || (bb.curveIdx === 2 && rawC > 0.5);
        bb.mesh.visible = showPhase;
        if (showPhase) {
          const u = (t * 0.78 + bb.offset) % 1;
          busCurves[bb.curveIdx].getPoint(u, bb.mesh.position);
          bb.mesh.scale.setScalar(inSingleFlicker && bb.curveIdx === 0 ? 0.32 + 0.95 * flickerPower : 1.0);
        }
      }

      // Under-Frequency Trip Strobe Beacon on Turbine Casing (synced to 54.2 Hz TRIP! at 0:52.5 - 0:56.8)
      const freqDrop = clamp01((t - 51.8) / 2.2) * (1 - clamp01((t - 56.6) / 1.4));
      const isFreqTrip = freqDrop > 0.26;
      const tripFlash = isFreqTrip ? 0.5 + 0.5 * Math.sin(t * 22.0) : 0.0;
      tripBeaconMat.color.setHex(isFreqTrip ? 0xff3b3b : 0x52627a);
      tripBeaconMat.emissiveIntensity = isFreqTrip ? 0.4 + 1.4 * tripFlash : 0.0;
      tripHaloMat.opacity = isFreqTrip ? 0.18 + 0.44 * tripFlash : 0.0;
      tripHalo.scale.setScalar(0.85 + 0.5 * tripFlash);
      tripLight.intensity = isFreqTrip ? 0.55 + 1.15 * tripFlash : 0.0;

      // 7. Governor Red Handwheel Valve & Billowing White 3D Steam Puffs!
      const govOpen = smoothstep((t - 80.9) / 3.2);
      valveWheelPivot.rotation.z = govOpen * Math.PI * 2.5;
      const steamBoost = t >= 80.9 && t <= 93.8 ? lerp(0.58, 1.42, govOpen) : 0.8;
      for (let i = 0; i < steamPuffs.length; i++) {
        const u = (t * (0.9 * steamBoost) + i / steamPuffs.length) % 1;
        if (i < 9) {
          steamPuffs[i].position.set(
            Math.sin(u * 6.5 + i) * 0.45,
            5.7 - u * 4.9,
            -8.6 + Math.cos(u * 5.2 + i) * 0.48
          );
        } else {
          const ang = u * Math.PI * 1.45 + i;
          steamPuffs[i].position.set(
            Math.cos(ang) * (2.6 + u * 1.35),
            Math.sin(ang) * (2.6 + u * 1.35),
            -8.2 + u * 1.6
          );
        }
        steamPuffs[i].scale.setScalar((0.55 + Math.sin(u * Math.PI) * 0.68) * steamBoost);
      }

      // 8. Outdoor Substation Circuit Breaker, Sharp Jagged HV Lightning & Clean Close!
      const isShort = t >= 98.0 && t <= 101.25;
      const isClosedClean = t >= 105.82;
      const inSyncScene = t >= 93.7 && t < 108.65;
      let bAngleDeg = 0;
      if (inSyncScene) {
        if (isShort) bAngleDeg = 4;
        else if (isClosedClean) bAngleDeg = lerp(42, 0, smoothstep((t - 105.82) / 0.16));
        else bAngleDeg = 42;
      }
      breakerPivot.rotation.z = (bAngleDeg * Math.PI) / 180;
      bladeArmMat.emissive.setHex(isShort ? 0xff4422 : isClosedClean && inSyncScene ? 0x22c55e : 0x000000);
      bladeArmMat.emissiveIntensity = isShort ? 1.1 : isClosedClean && inSyncScene ? 0.45 : 0.0;

      faultGroup.visible = isShort;
      sparkLight.intensity = isShort ? 2.4 + 1.2 * Math.sin(t * 55) : 0.0;
      if (isShort) {
        const ft = t - 98.0;
        faultGroup.rotation.z = Math.sin(t * 46) * 0.42;
        flashCore.rotation.z = t * 18;
        flashCore.scale.setScalar(0.88 + 0.36 * Math.sin(t * 62));
        flashMid.rotation.z = -t * 14;
        flashMid.scale.setScalar(0.92 + 0.38 * Math.cos(t * 50));
        flashOuter.rotation.z = t * 9;
        flashOuter.scale.setScalar(0.94 + 0.34 * Math.sin(t * 42 + 1.1));
        flashCross.scale.setScalar(0.85 + 0.4 * Math.cos(t * 56));
        for (let i = 0; i < bolts.length; i++) {
          const bScale = 0.75 + 0.52 * Math.sin(t * 52 + i * 2.1);
          bolts[i].scale.setScalar(bScale);
        }
        for (let i = 0; i < sparks.length; i++) {
          const sp = sparks[i];
          const cyc = (ft * 2.5 + i * 0.17) % 1;
          sp.mesh.position.set(
            sp.dx * cyc * sp.spd,
            sp.dy * cyc * sp.spd - 2.6 * cyc * cyc,
            sp.dz * cyc * sp.spd
          );
          sp.mesh.scale.setScalar(Math.max(0.05, 1.15 - cyc));
        }
      }

      const syncGlow = inSyncScene && isClosedClean ? smoothstep((t - 105.86) / 0.16) : 0;
      syncRing.visible = syncGlow > 0.02;
      syncRingMat.opacity = syncGlow * (0.78 + 0.22 * Math.sin(t * 14));
      syncRing.scale.setScalar(0.8 + syncGlow * 0.55);

      // 9. Transmission Line Golden Energy Orbs
      const gridPowerLive = !inSyncScene || isClosedClean;
      const lineSpeed = gridPowerLive ? 0.62 : 0.14;
      for (let i = 0; i < gridEnergyBeads.length; i++) {
        const gb = gridEnergyBeads[i];
        let u = (t * lineSpeed + gb.offset) % 1;
        if (gb.dir < 0) u = 1 - u;
        gb.curve.getPoint(u, gb.mesh.position);
        gb.mesh.scale.setScalar(isWeakMode ? 0.55 : gridPowerLive ? 1.08 : 0.45);
      }

      // 10. Zone C 3D Sunlit City Windows & 4 Rooftop A/C Condenser Units
      let cityGlow = 0.95;
      if (isWeakMode) {
        cityGlow = 0.1 + 0.08 * Math.sin(t * 22);
      } else if (t >= 24.3 && t < 34.25) {
        cityGlow = lerp(0.28, 1.55, dcRamp1);
      } else if (isFreqTrip) {
        // Under-frequency trip offline flicker on city buildings!
        cityGlow = 0.35 + 0.25 * Math.sin(t * 28);
      } else if (t >= 74.5 && t <= 91.5) {
        cityGlow = 0.95 - 0.35 * acLoadSag + 0.38 * avrBoost;
      } else if (t >= 114.0) {
        cityGlow = 1.48;
      }
      for (let i = 0; i < cityWindowMats.length; i++) {
        // During under-frequency trip, drop alternate buildings darker to show grid equipment tripping offline
        const bldgDim = isFreqTrip && i % 3 === 0 ? 0.08 : 1.0;
        cityWindowMats[i].emissiveIntensity = cityGlow * bldgDim;
      }

      for (let i = 0; i < acUnits.length; i++) {
        const ac = acUnits[i];
        const on = t >= ac.onTime;
        const acBlast = on && t <= 79.5;
        const speed = acBlast ? 15.0 : on ? 6.5 : 1.5;
        ac.fan.rotation.y = t * speed + i * 0.9;
        ac.ledMat.color.setHex(acBlast ? 0xff3b3b : on ? 0x22c55e : 0x64748b);
        ac.ledMat.emissiveIntensity = acBlast ? 1.4 : 0.0;
        const pulseU = (t * 2.9 + i * 0.25) % 1;
        ac.surgeMat.opacity = acBlast ? (1 - pulseU) * 0.96 : 0;
        ac.surgeRing.scale.setScalar(0.8 + pulseU * 1.0);
        ac.surgeRing.position.y = 2.2 + pulseU * 1.85;
      }

      // 11. SYNCHRONOUS WEBGL RENDER
      renderer.render(scene, camera);
    }

    const bladeMidVec = new THREE.Vector3();
    function getBreakerBladePos() {
      breakerPivot.updateWorldMatrix(true, false);
      bladeMidVec.set(2.9, 0, 0).applyMatrix4(breakerPivot.matrixWorld);
      return { x: bladeMidVec.x, y: bladeMidVec.y, z: bladeMidVec.z };
    }

    update(0);

    return {
      update: update,
      project: projectToScreen,
      getBreakerBladePos: getBreakerBladePos,
    };
  }

  window.initWorld3D = initWorld3D;
})();
