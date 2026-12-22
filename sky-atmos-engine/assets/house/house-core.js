(function () {
  'use strict';

  var NS = window.__SKY_HOUSE_CORE__ = {};
  var DOUBLE_SIDE = 2;
  var FRONT_SIDE = 0;
  var REPEAT = 1000;
  var CLAMP = 1001;

  function seededRand(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function hash2(x, y, seed) {
    var n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function smoothNoise(x, y, seed, period) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
    var x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    var a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
    var c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  function fbm(x, y, seed, baseP, octaves) {
    var val = 0, amp = 0.5, freq = 1, norm = 0;
    for (var i = 0; i < octaves; i++) {
      val += amp * smoothNoise(x * freq, y * freq, seed + i * 17, Math.max(1, baseP * freq));
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return val / norm;
  }

  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function clamp255(v) { return v < 0 ? 0 : (v > 255 ? 255 : v | 0); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function heightToNormalCanvas(h, w, ht, strength) {
    var c = document.createElement('canvas');
    c.width = w; c.height = ht;
    var ctx = c.getContext('2d');
    var img = ctx.createImageData(w, ht);
    var d = img.data;
    for (var y = 0; y < ht; y++) {
      var ym = (y - 1 + ht) % ht, yp = (y + 1) % ht;
      for (var x = 0; x < w; x++) {
        var xm = (x - 1 + w) % w, xp = (x + 1) % w;
        var dx = (h[ym * w + xp] + 2 * h[y * w + xp] + h[yp * w + xp] - (h[ym * w + xm] + 2 * h[y * w + xm] + h[yp * w + xm])) * strength;
        var dy = (h[yp * w + xm] + 2 * h[yp * w + x] + h[yp * w + xp] - (h[ym * w + xm] + 2 * h[ym * w + x] + h[ym * w + xp])) * strength;
        var nx = -dx, ny = dy, nz = 1.0;
        var inv = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        var i = (y * w + x) * 4;
        d[i] = clamp255((nx * inv * 0.5 + 0.5) * 255);
        d[i + 1] = clamp255((ny * inv * 0.5 + 0.5) * 255);
        d[i + 2] = clamp255((nz * inv * 0.5 + 0.5) * 255);
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function makeTex(C, canvas, isSRGB, repX, repY, maxAniso, clamp) {
    var t = new C.CanvasTexture(canvas);
    t.wrapS = clamp ? CLAMP : REPEAT;
    t.wrapT = clamp ? CLAMP : REPEAT;
    if (!clamp && t.repeat && t.repeat.set) t.repeat.set(repX || 1, repY || 1);
    if (isSRGB) t.colorSpace = (C.colorSpace !== undefined && C.colorSpace !== null) ? C.colorSpace : 'srgb';
    t.anisotropy = Math.min(16, maxAniso || 8);
    t.needsUpdate = true;
    return t;
  }

  function makePBRSet(C, size, normalStr, maxAniso, painter) {
    var cAlb = document.createElement('canvas'); cAlb.width = cAlb.height = size;
    var ctxA = cAlb.getContext('2d'); var imgA = ctxA.createImageData(size, size);
    var cRgh = document.createElement('canvas'); cRgh.width = cRgh.height = size;
    var ctxR = cRgh.getContext('2d'); var imgR = ctxR.createImageData(size, size);
    var h = new Float32Array(size * size);
    painter(size, imgA.data, imgR.data, h);
    ctxA.putImageData(imgA, 0, 0);
    ctxR.putImageData(imgR, 0, 0);
    return {
      map: makeTex(C, cAlb, true, 1, 1, maxAniso, false),
      normalMap: makeTex(C, heightToNormalCanvas(h, size, size, normalStr), false, 1, 1, maxAniso, false),
      roughnessMap: makeTex(C, cRgh, false, 1, 1, maxAniso, false),
    };
  }

  function setRepeat(texSet, rx, ry) {
    var out = {};
    for (var k in texSet) {
      if (!texSet.hasOwnProperty(k)) continue;
      var t = texSet[k];
      if (!t || !t.clone) { out[k] = t; continue; }
      var c = t.clone();
      c.wrapS = REPEAT; c.wrapT = REPEAT;
      c.repeat.set(rx, ry); c.needsUpdate = true;
      out[k] = c;
    }
    return out;
  }

  function makeMat(C, set, opts) {
    opts = opts || {};
    var p = {
      color: opts.color !== undefined ? opts.color : 0xffffff,
      roughness: opts.roughness !== undefined ? opts.roughness : 1.0,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.0,
      side: opts.side !== undefined ? opts.side : FRONT_SIDE,
    };
    if (set) {
      if (set.map) p.map = set.map;
      if (set.normalMap) p.normalMap = set.normalMap;
      if (set.roughnessMap) p.roughnessMap = set.roughnessMap;
    }
    if (opts.emissive !== undefined) p.emissive = opts.emissive;
    if (opts.emissiveIntensity !== undefined) p.emissiveIntensity = opts.emissiveIntensity;
    if (opts.transparent) {
      p.transparent = true;
      p.opacity = opts.opacity !== undefined ? opts.opacity : 1.0;
    }
    var m = new C.Std(p);
    if (set && set.normalMap && m.normalScale && m.normalScale.set) {
      var ns = opts.normalScale !== undefined ? opts.normalScale : 1.0;
      m.normalScale.set(ns, ns);
    }
    return m;
  }

  // ---- High-Detail Procedural PBR Library (512px hero textures!) ----
  NS.createMaterials = function (C, maxAniso) {
    var M = {};
    var T = {};

    // 1. Architectural Asphalt Shingles (512px — staggered laminate tabs + fine granules)
    T.shingle = makePBRSet(C, 512, 3.6, maxAniso, function (S, A, R, H) {
      var rows = 12, rowH = S / rows;
      for (var y = 0; y < S; y++) {
        var row = Math.floor(y / rowH), ry = (y % rowH) / rowH;
        var shift = (row % 2) * 97 + Math.floor(hash2(row, 3, 11) * 80);
        for (var x = 0; x < S; x++) {
          var sx = (x + shift) % S;
          var tabW = S / 6;
          var tab = Math.floor(sx / tabW), tx = (sx % tabW) / tabW;
          var sub = hash2(tab, row, 5) > 0.42 && tx > 0.46 ? 1 : 0;
          var tone = hash2(tab * 3 + sub, row, 19);
          var gran = hash2(x, y, 71);
          var streak = fbm(x / 64, y / 16, 13, 8, 3);
          var moss = clamp01((fbm(x / 48, y / 48, 37, 8, 3) - 0.68) * 2.2) * (1 - ry) * 0.25;
          var lap = ry < 0.12 ? lerp(0.36, 1.0, ry / 0.12) : 1.0;
          var gap = (tx < 0.02 || (Math.abs(tx - 0.46) < 0.016 && ry > 0.22)) ? 0.48 : 1.0;
          var shade = (0.72 + tone * 0.28 + (streak - 0.5) * 0.14 + (gran - 0.5) * 0.16) * lap * gap;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255((62 + tone * 14) * shade + moss * 18);
          A[i + 1] = clamp255((66 + tone * 12) * shade + moss * 26);
          A[i + 2] = clamp255((74 + tone * 10) * shade + moss * 8);
          A[i + 3] = 255;
          var rgh = clamp01(0.86 + (gran - 0.5) * 0.12 + (1 - lap) * 0.08);
          R[i] = R[i + 1] = R[i + 2] = clamp255(rgh * 255); R[i + 3] = 255;
          H[idx] = clamp01((0.38 + 0.42 * (1 - ry) + sub * 0.08 + (gran - 0.5) * 0.12) * gap);
        }
      }
    });

    // 2. Painted Fiber-Cement Lap Siding (512px — crisp shadow lines + subtle woodgrain)
    T.siding = makePBRSet(C, 512, 2.8, maxAniso, function (S, A, R, H) {
      var boards = 10, bh = S / boards;
      for (var y = 0; y < S; y++) {
        var b = Math.floor(y / bh), by = (y % bh) / bh;
        var bTone = (hash2(b, 1, 23) - 0.5) * 0.032;
        var underShadow = by < 0.10 ? lerp(0.54, 1.0, by / 0.10) : 1.0;
        var lip = by > 0.94 ? 1.04 : 1.0;
        for (var x = 0; x < S; x++) {
          var grain = fbm(x / 96, y / 10, 31, 4, 3);
          var weather = fbm(x / 80, y / 80, 41, 6, 2);
          var speck = (hash2(x, y, 47) - 0.5) * 0.018;
          var s = (0.98 + bTone + (grain - 0.5) * 0.04 + (weather - 0.5) * 0.04 + speck) * underShadow * lip;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(216 * s); A[i + 1] = clamp255(210 * s); A[i + 2] = clamp255(198 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.64 + (grain - 0.5) * 0.1 + (1 - underShadow) * 0.16) * 255); R[i + 3] = 255;
          H[idx] = clamp01((by < 0.08 ? 0.10 : 0.22 + 0.74 * by) + (grain - 0.5) * 0.035);
        }
      }
    });

    // 3. Board-and-Batten vertical siding (256px)
    T.boardBatten = makePBRSet(C, 256, 2.8, maxAniso, function (S, A, R, H) {
      var cols = 8, cw = S / cols;
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var cx = (x % cw) / cw;
          var isBat = cx < 0.16;
          var ao = (!isBat && (cx < 0.22 || cx > 0.94)) ? 0.76 : 1.0;
          var grain = fbm(x / 8, y / 64, 59, 4, 3);
          var s = (0.98 + (grain - 0.5) * 0.045) * ao * (isBat ? 1.02 : 0.97);
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(228 * s); A[i + 1] = clamp255(224 * s); A[i + 2] = clamp255(214 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255((0.64 + (grain - 0.5) * 0.08) * 255); R[i + 3] = 255;
          H[idx] = clamp01((isBat ? 0.85 : 0.26) + (grain - 0.5) * 0.04);
        }
      }
    });

    // 4. Organic Irregular Dry-Stack Ledgestone (512px — NO waffle/grid blocks!)
    T.stone = makePBRSet(C, 512, 3.0, maxAniso, function (S, A, R, H) {
      var rnd = seededRand(887);
      // Pre-generate 16 organic irregular courses with varied heights
      var courses = [];
      var yc = 0;
      while (yc < S) {
        var ch = Math.min(S - yc, 22 + Math.floor(rnd() * 24));
        if (S - (yc + ch) < 18) ch = S - yc;
        var stones = [];
        var xc = 0;
        while (xc < S) {
          var sw = Math.min(S - xc, 48 + Math.floor(rnd() * 112));
          if (S - (xc + sw) < 38) sw = S - xc;
          var sBase = 134 + rnd() * 52;
          var sWarm = (rnd() - 0.35) * 14;
          stones.push({
            x0: xc, x1: xc + sw,
            r: sBase + Math.max(0, sWarm),
            g: sBase + sWarm * 0.45,
            b: sBase - 6 - Math.max(0, sWarm * 0.6),
            elev: 0.42 + rnd() * 0.48,
            seed: Math.floor(rnd() * 200),
          });
          xc += sw;
        }
        courses.push({ y0: yc, y1: yc + ch, stones: stones });
        yc += ch;
      }
      var rowMap = new Int16Array(S);
      courses.forEach(function (cr, idx) { for (var yy = cr.y0; yy < cr.y1; yy++) rowMap[yy] = idx; });
      for (var y = 0; y < S; y++) {
        var ci = rowMap[y], cr = courses[ci];
        var ry = y - cr.y0, rh = cr.y1 - cr.y0;
        for (var x = 0; x < S; x++) {
          var st = cr.stones[cr.stones.length - 1];
          for (var si = 0; si < cr.stones.length; si++) {
            if (x < cr.stones[si].x1) { st = cr.stones[si]; break; }
          }
          var rx = x - st.x0, rw = st.x1 - st.x0;
          var n = fbm(x / 20, y / 12, st.seed + 13, 8, 4);
          var fine = fbm(x / 6, y / 6, st.seed + 41, 16, 2);
          var edgeX = Math.min(rx, rw - rx);
          var edgeY = Math.min(ry, rh - ry);
          var jit = (n - 0.5) * 4.5;
          var joint = (edgeX + jit < 2.2) || (edgeY + jit * 0.5 < 2.0);
          var idx = y * S + x, i = idx * 4;
          if (joint) {
            var ms = 0.72 + (fine - 0.5) * 0.22;
            A[i] = clamp255(94 * ms); A[i + 1] = clamp255(90 * ms); A[i + 2] = clamp255(84 * ms); A[i + 3] = 255;
            R[i] = R[i + 1] = R[i + 2] = 242; R[i + 3] = 255;
            H[idx] = 0.14;
          } else {
            var bevel = clamp01(Math.min(edgeX / 7.0, edgeY / 5.5));
            var face = 0.78 + (n - 0.5) * 0.30 + (fine - 0.5) * 0.12;
            A[i] = clamp255(st.r * face * (0.86 + 0.14 * bevel));
            A[i + 1] = clamp255(st.g * face * (0.86 + 0.14 * bevel));
            A[i + 2] = clamp255(st.b * face * (0.86 + 0.14 * bevel));
            A[i + 3] = 255;
            R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.84 + (fine - 0.5) * 0.14) * 255); R[i + 3] = 255;
            H[idx] = clamp01(st.elev * (0.55 + 0.45 * bevel) + (n - 0.5) * 0.18 + (fine - 0.5) * 0.08);
          }
        }
      }
    });

    // 5. Wide-plank European White Oak Hardwood Floor (512px — soft micro-bevels, satin sheen)
    T.oakFloor = makePBRSet(C, 512, 1.5, maxAniso, function (S, A, R, H) {
      var planks = 6, pw = S / planks;
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var p = Math.floor(x / pw), px = (x % pw) / pw;
          var jointOff = Math.floor(hash2(p, 7, 131) * S);
          var jy = (y + jointOff) % S;
          var seg = Math.floor((y + jointOff) / S);
          var seam = px < 0.016 || px > 0.984 || jy < 2;
          var tone = hash2(p, seg + 1, 137);
          var g1 = fbm(x / 16, y / 140, 149 + p * 7, 4, 4);
          var g2 = fbm(x / 6, y / 40, 163 + p * 11, 8, 2);
          var ring = Math.sin((px * 5.2 + g1 * 3.4) * Math.PI) * 0.5 + 0.5;
          var s = 0.86 + tone * 0.16 + (ring - 0.5) * 0.085 + (g1 - 0.5) * 0.065 + (g2 - 0.5) * 0.04;
          if (seam) s *= 0.62;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(186 * s); A[i + 1] = clamp255(150 * s); A[i + 2] = clamp255(112 * s); A[i + 3] = 255;
          var rgh = seam ? 0.78 : clamp01(0.30 + (1 - ring) * 0.07 + (g2 - 0.5) * 0.06);
          R[i] = R[i + 1] = R[i + 2] = clamp255(rgh * 255); R[i + 3] = 255;
          H[idx] = seam ? 0.25 : clamp01(0.72 + (ring - 0.5) * 0.07 + (g2 - 0.5) * 0.04);
        }
      }
    });

    // 6. Roller-stippled Eggshell Drywall (256px)
    T.drywall = makePBRSet(C, 256, 0.85, maxAniso, function (S, A, R, H) {
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var n = fbm(x / 32, y / 32, 173, 8, 3);
          var stip = (hash2(x, y, 181) - 0.5) * 0.032;
          var s = 0.98 + (n - 0.5) * 0.032 + stip * 0.35;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(232 * s); A[i + 1] = clamp255(227 * s); A[i + 2] = clamp255(218 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.80 + stip) * 255); R[i + 3] = 255;
          H[idx] = clamp01(0.5 + (n - 0.5) * 0.14 + stip * 0.5);
        }
      }
    });

    // 7. Carrara Marble Floor Tile (512px — crisp delicate veining, honed sheen)
    T.carraraTile = makePBRSet(C, 512, 1.4, maxAniso, function (S, A, R, H) {
      var tiles = 2, ts = S / tiles;
      for (var y = 0; y < S; y++) {
        var ty = (y % ts) / ts;
        for (var x = 0; x < S; x++) {
          var tx = (x % ts) / ts;
          var grout = tx < 0.012 || tx > 0.988 || ty < 0.012 || ty > 0.988;
          var tid = hash2(Math.floor(x / ts), Math.floor(y / ts), 211);
          var w = fbm(x / 64 + tid * 3.1, y / 64 + tid * 1.7, 223, 6, 4);
          var v1 = Math.pow(clamp01(1.0 - Math.abs(Math.sin((x / S * 2.4 + y / S * 1.9 + w * 2.8) * Math.PI))), 8.0);
          var v2 = Math.pow(clamp01(1.0 - Math.abs(Math.sin((x / S * 1.1 - y / S * 2.6 + w * 2.1) * Math.PI))), 13.0) * 0.55;
          var idx = y * S + x, i = idx * 4;
          if (grout) {
            A[i] = 166; A[i + 1] = 165; A[i + 2] = 162; A[i + 3] = 255;
            R[i] = R[i + 1] = R[i + 2] = 228; R[i + 3] = 255;
            H[idx] = 0.20;
          } else {
            var base = 228 - (v1 + v2) * 62 + (w - 0.5) * 14 + (tid - 0.5) * 6;
            A[i] = clamp255(base); A[i + 1] = clamp255(base - (v1 + v2) * 2); A[i + 2] = clamp255(base + 4); A[i + 3] = 255;
            R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.24 + (v1 + v2) * 0.08) * 255); R[i + 3] = 255;
            H[idx] = 0.86 - (v1 + v2) * 0.04;
          }
        }
      }
    });

    // 8. Glossy Hand-Glazed Subway Tile (512px — subtle variation, clean soft grout)
    T.subway = makePBRSet(C, 512, 2.2, maxAniso, function (S, A, R, H) {
      var rows = 10, rh = S / rows, cols = 5, cw = S / cols;
      for (var y = 0; y < S; y++) {
        var r = Math.floor(y / rh), ry = (y % rh) / rh;
        var shift = (r % 2) * (cw * 0.5);
        for (var x = 0; x < S; x++) {
          var sx = (x + shift) % S;
          var cx = (sx % cw) / cw;
          var grout = ry < 0.055 || ry > 0.945 || cx < 0.025 || cx > 0.975;
          var idx = y * S + x, i = idx * 4;
          if (grout) {
            A[i] = 178; A[i + 1] = 176; A[i + 2] = 170; A[i + 3] = 255;
            R[i] = R[i + 1] = R[i + 2] = 232; R[i + 3] = 255;
            H[idx] = 0.16;
          } else {
            var bev = clamp01(Math.min(ry - 0.055, 0.945 - ry, cx - 0.025, 0.975 - cx) * 16);
            var wv = (fbm(x / 36, y / 36, 239, 6, 2) - 0.5) * 0.045;
            var t = (hash2(Math.floor(sx / cw), r, 241) - 0.5) * 8;
            var s = 234 + t + wv * 40;
            A[i] = clamp255(s); A[i + 1] = clamp255(s - 1); A[i + 2] = clamp255(s - 5); A[i + 3] = 255;
            R[i] = R[i + 1] = R[i + 2] = 48; R[i + 3] = 255;
            H[idx] = 0.48 + bev * 0.46 + wv;
          }
        }
      }
    });

    // 9. Calacatta Gold Quartz Countertop (512px — bold organic readable veins!)
    T.quartz = makePBRSet(C, 512, 0.5, maxAniso, function (S, A, R, H) {
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var w = fbm(x / 72, y / 72, 257, 6, 4);
          var w2 = fbm(x / 24, y / 24, 263, 12, 3);
          var v1 = Math.pow(clamp01(1 - Math.abs(Math.sin((x / S * 2.2 - y / S * 1.3 + w * 2.8 + w2 * 0.28) * Math.PI))), 7.5);
          var v2 = Math.pow(clamp01(1 - Math.abs(Math.sin((x / S * 0.8 + y / S * 2.1 + w * 2.1) * Math.PI))), 11.0) * 0.82;
          var gold = clamp01(fbm(x / 48, y / 48, 269, 6, 2) * 1.6 - 0.35);
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(240 - v1 * 76 - v2 * (42 - gold * 12));
          A[i + 1] = clamp255(238 - v1 * 78 - v2 * (48 + gold * 2));
          A[i + 2] = clamp255(234 - v1 * 72 - v2 * (56 + gold * 22));
          A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.12 + v1 * 0.06) * 255); R[i + 3] = 255;
          H[idx] = 0.85 - v1 * 0.04;
        }
      }
    });

    // 10. Brushed Driveway Concrete (512px)
    T.concrete = makePBRSet(C, 512, 1.8, maxAniso, function (S, A, R, H) {
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var n = fbm(x / 64, y / 64, 271, 8, 4);
          var micro = fbm(x / 12, y / 12, 277, 16, 2);
          var broom = (hash2(x >> 1, y, 281) - 0.5) * 0.03;
          var speck = (hash2(x, y, 293) - 0.5) * 0.06;
          var s = 0.88 + (n - 0.5) * 0.16 + (micro - 0.5) * 0.08 + broom + speck;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(172 * s); A[i + 1] = clamp255(169 * s); A[i + 2] = clamp255(162 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.86 + (n - 0.5) * 0.1) * 255); R[i + 3] = 255;
          H[idx] = clamp01(0.5 + (n - 0.5) * 0.22 + micro * 0.1 + speck);
        }
      }
    });

    // 11. Realistic Natural Lawn Turf (512px — ZERO checkerboard/stripes! Organic olive/sage/fescue breakup!)
    T.lawn = makePBRSet(C, 512, 3.0, maxAniso, function (S, A, R, H) {
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var macro = fbm(x / 88, y / 88, 307, 4, 4);
          var patch = fbm(x / 34, y / 34, 311, 8, 3);
          var tuft = fbm(x / 10, y / 10, 317, 16, 2);
          var blade = hash2(x, y, 313);
          var dry = clamp01((macro - 0.50) * 1.9 + (patch - 0.5) * 0.45);
          var dark = clamp01((0.46 - macro) * 1.6);
          var rBase = lerp(84, 118, dry) - dark * 16;
          var gBase = lerp(102, 112, dry) - dark * 14;
          var bBase = lerp(60, 62, dry) - dark * 10;
          var s = 0.78 + tuft * 0.30 + (blade - 0.5) * 0.24 + (patch - 0.5) * 0.14;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(rBase * s);
          A[i + 1] = clamp255(gBase * s);
          A[i + 2] = clamp255(bBase * s);
          A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.90 + (blade - 0.5) * 0.08) * 255); R[i + 3] = 255;
          H[idx] = clamp01(0.28 + tuft * 0.42 + blade * 0.30);
        }
      }
    });

    // 12. Weathered Natural Cedar Grain (512px — fence & rear deck)
    T.cedar = makePBRSet(C, 512, 2.5, maxAniso, function (S, A, R, H) {
      var planks = 6, pw = S / planks;
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var p = Math.floor(x / pw), px = (x % pw) / pw;
          var gap = px < 0.04 || px > 0.96;
          var tone = hash2(p, 2, 331);
          var g = fbm(x / 14, y / 110, 337 + p * 5, 4, 4);
          var streak = Math.sin((px * 8 + g * 3.2) * Math.PI) * 0.5 + 0.5;
          var s = 0.76 + tone * 0.28 + (streak - 0.5) * 0.14 + (g - 0.5) * 0.12;
          if (gap) s *= 0.24;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(166 * s); A[i + 1] = clamp255(124 * s); A[i + 2] = clamp255(88 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(gap ? 0.96 : 0.74 + (1 - streak) * 0.12) * 255); R[i + 3] = 255;
          H[idx] = gap ? 0.06 : clamp01(0.60 + (streak - 0.5) * 0.20 + (g - 0.5) * 0.12);
        }
      }
    });

    // 13. Single-Board Fence Picket Wood (256px — zero internal plank gaps, paired with real geometry gaps!)
    T.fenceWood = makePBRSet(C, 256, 2.2, maxAniso, function (S, A, R, H) {
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var g = fbm(x / 10, y / 96, 349, 4, 4);
          var ring = Math.sin((x / S * 5.0 + g * 3.6) * Math.PI) * 0.5 + 0.5;
          var speck = (hash2(x, y, 353) - 0.5) * 0.06;
          var s = 0.78 + ring * 0.26 + (g - 0.5) * 0.18 + speck;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(172 * s); A[i + 1] = clamp255(132 * s); A[i + 2] = clamp255(96 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.76 + (1 - ring) * 0.14) * 255); R[i + 3] = 255;
          H[idx] = clamp01(0.45 + ring * 0.32 + (g - 0.5) * 0.15);
        }
      }
    });

    // 14. Tactile Woven Bouclé Fabric (256px)
    T.boucle = makePBRSet(C, 256, 3.2, maxAniso, function (S, A, R, H) {
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var wx = Math.sin(x * 0.9) * 0.5 + 0.5, wy = Math.sin(y * 0.9) * 0.5 + 0.5;
          var loop = (wx * wy) * 0.55 + hash2(x >> 1, y >> 1, 359) * 0.45;
          var n = fbm(x / 24, y / 24, 367, 8, 2);
          var s = 0.88 + (loop - 0.5) * 0.18 + (n - 0.5) * 0.08;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(228 * s); A[i + 1] = clamp255(221 * s); A[i + 2] = clamp255(208 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.93 + (1 - loop) * 0.06) * 255); R[i + 3] = 255;
          H[idx] = clamp01(loop);
        }
      }
    });

    // 15. Quilted Waffle-Weave Linen (256px — tactile bedding & pillows!)
    T.linen = makePBRSet(C, 256, 2.8, maxAniso, function (S, A, R, H) {
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var warp = ((x % 4) === 0 ? 1 : 0) * 0.5 + ((y % 4) === 0 ? 1 : 0) * 0.5;
          var qx = Math.sin((x / S) * Math.PI * 16), qy = Math.sin((y / S) * Math.PI * 16);
          var quilt = clamp01(1.0 - Math.abs(qx * qy)) * 0.14;
          var slub = fbm(x / 32, y / 8, 379, 6, 2) * 0.5 + fbm(x / 8, y / 32, 389, 6, 2) * 0.5;
          var crease = fbm(x / 40, y / 40, 397, 6, 3);
          var s = 0.88 + (warp - 0.5) * 0.10 + (slub - 0.5) * 0.10 + (crease - 0.5) * 0.12 - quilt * 0.45;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(232 * s); A[i + 1] = clamp255(228 * s); A[i + 2] = clamp255(220 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = 238; R[i + 3] = 255;
          H[idx] = clamp01(0.32 + warp * 0.25 + crease * 0.28 + (1 - quilt * 3.0) * 0.22);
        }
      }
    });

    // 16. Dark Shredded Bark Mulch (256px)
    T.mulch = makePBRSet(C, 256, 3.8, maxAniso, function (S, A, R, H) {
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var chip = fbm(x / 18, y / 6, 401, 10, 3);
          var speck = hash2(x, y, 409);
          var s = 0.62 + chip * 0.58 + (speck - 0.5) * 0.24;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(74 * s); A[i + 1] = clamp255(52 * s); A[i + 2] = clamp255(36 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = 244; R[i + 3] = 255;
          H[idx] = clamp01(chip * 0.7 + speck * 0.3);
        }
      }
    });

    // 17. Rich Walnut Furniture Grain (512px)
    T.walnut = makePBRSet(C, 512, 1.4, maxAniso, function (S, A, R, H) {
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var g = fbm(x / 22, y / 120, 421, 4, 4);
          var ring = Math.sin((x / S * 9 + g * 4.4) * Math.PI) * 0.5 + 0.5;
          var s = 0.76 + ring * 0.30 + (g - 0.5) * 0.16;
          var idx = y * S + x, i = idx * 4;
          A[i] = clamp255(98 * s); A[i + 1] = clamp255(68 * s); A[i + 2] = clamp255(46 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.32 + (1 - ring) * 0.08) * 255); R[i + 3] = 255;
          H[idx] = clamp01(0.6 + (ring - 0.5) * 0.16);
        }
      }
    });

    // 18. Vintage Woven Area Rugs (512px)
    var makeRugTex = function (baseHex, accentHex, borderHex, seed) {
      var S = 512;
      var c = document.createElement('canvas'); c.width = c.height = S;
      var ctx = c.getContext('2d');
      ctx.fillStyle = baseHex; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = borderHex; ctx.lineWidth = 28; ctx.strokeRect(28, 28, S - 56, S - 56);
      ctx.strokeStyle = accentHex; ctx.lineWidth = 5; ctx.strokeRect(56, 56, S - 112, S - 112);
      ctx.strokeStyle = borderHex; ctx.lineWidth = 3; ctx.strokeRect(72, 72, S - 144, S - 144);
      ctx.strokeStyle = accentHex; ctx.globalAlpha = 0.32; ctx.lineWidth = 3;
      for (var gy = 96; gy < S - 96; gy += 64) {
        for (var gx = 96; gx < S - 96; gx += 64) {
          ctx.beginPath();
          ctx.moveTo(gx, gy - 26); ctx.lineTo(gx + 26, gy);
          ctx.lineTo(gx, gy + 26); ctx.lineTo(gx - 26, gy); ctx.closePath(); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1.0;
      var img = ctx.getImageData(0, 0, S, S), d = img.data;
      var h = new Float32Array(S * S);
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var pile = hash2(x, y, seed) * 0.6 + ((x + y) % 2) * 0.4;
          var worn = fbm(x / 64, y / 64, seed + 13, 8, 3);
          var f = 0.85 + (pile - 0.5) * 0.14 + (worn - 0.5) * 0.18;
          var i = (y * S + x) * 4;
          d[i] = clamp255(d[i] * f); d[i + 1] = clamp255(d[i + 1] * f); d[i + 2] = clamp255(d[i + 2] * f);
          h[y * S + x] = pile * 0.6 + worn * 0.4;
        }
      }
      ctx.putImageData(img, 0, 0);
      return {
        map: makeTex(C, c, true, 1, 1, maxAniso, true),
        normalMap: makeTex(C, heightToNormalCanvas(h, S, S, 1.8), false, 1, 1, maxAniso, true),
      };
    };

    // Soft radial contact shadow decal (zero extra shadow passes -> 60 FPS!)
    var sc = document.createElement('canvas'); sc.width = sc.height = 128;
    var sctx = sc.getContext('2d');
    var sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    sg.addColorStop(0, 'rgba(18,14,10,0.46)');
    sg.addColorStop(0.55, 'rgba(18,14,10,0.22)');
    sg.addColorStop(1, 'rgba(18,14,10,0.0)');
    sctx.fillStyle = sg; sctx.fillRect(0, 0, 128, 128);
    M.contactShadow = new C.Std({
      map: makeTex(C, sc, true, 1, 1, maxAniso, true),
      transparent: true, depthWrite: false, roughness: 1.0, metalness: 0.0,
    });

    // Subtle painted woodgrain texture for sage Shaker cabinets & navy vanity
    T.cabinetPaint = makePBRSet(C, 256, 0.7, maxAniso, function (S, A, R, H) {
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var g = fbm(x / 18, y / 96, 487, 4, 3);
          var brush = (hash2(x >> 2, y, 491) - 0.5) * 0.02;
          var s = 0.96 + (g - 0.5) * 0.06 + brush;
          var idx = y * S + x, i = idx * 4;
          A[i] = A[i + 1] = A[i + 2] = clamp255(245 * s); A[i + 3] = 255;
          R[i] = R[i + 1] = R[i + 2] = clamp255(clamp01(0.36 + (g - 0.5) * 0.08) * 255); R[i + 3] = 255;
          H[idx] = clamp01(0.5 + (g - 0.5) * 0.16 + brush);
        }
      }
    });

    function makeArtCanvas(kind) {
      var W = 512, Ht = 384;
      var c = document.createElement('canvas'); c.width = W; c.height = Ht;
      var ctx = c.getContext('2d');
      var rnd = seededRand(kind === 'coastal' ? 511 : kind === 'botanical' ? 613 : 719);
      if (kind === 'coastal') {
        var g1 = ctx.createLinearGradient(0, 0, 0, Ht);
        g1.addColorStop(0, '#c2d3dc'); g1.addColorStop(0.45, '#e8e4da');
        g1.addColorStop(0.56, '#7498a4'); g1.addColorStop(0.75, '#486c78');
        g1.addColorStop(0.78, '#d4c8b4'); g1.addColorStop(1, '#b8a68d');
        ctx.fillStyle = g1; ctx.fillRect(0, 0, W, Ht);
        for (var i = 0; i < 110; i++) {
          ctx.fillStyle = i < 50 ? 'rgba(250,248,242,0.20)' : 'rgba(255,255,255,0.14)';
          ctx.fillRect(rnd() * W, (i < 50 ? 35 : 215) + rnd() * 110, 44 + rnd() * 120, 5 + rnd() * 8);
        }
      } else if (kind === 'botanical') {
        ctx.fillStyle = '#f2ede2'; ctx.fillRect(0, 0, W, Ht);
        ctx.fillStyle = '#e4dcce'; ctx.fillRect(32, 32, W - 64, Ht - 64);
        ctx.strokeStyle = '#485742'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(W * 0.48, Ht - 48);
        ctx.quadraticCurveTo(W * 0.42, Ht * 0.55, W * 0.56, 60); ctx.stroke();
        [[0.47,0.72,-0.8],[0.45,0.62,0.7],[0.46,0.52,-0.7],[0.48,0.44,0.8],[0.50,0.34,-0.6],[0.53,0.26,0.5]].forEach(function (lf) {
          ctx.save(); ctx.translate(W * lf[0], Ht * lf[1]); ctx.rotate(lf[2]);
          ctx.fillStyle = rnd() > 0.5 ? '#556a4d' : '#6f8264';
          ctx.beginPath(); ctx.ellipse(44, 0, 48, 20, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        });
      } else {
        var tg = ctx.createLinearGradient(0, 0, W, Ht);
        tg.addColorStop(0, '#182630'); tg.addColorStop(0.5, '#354f5d'); tg.addColorStop(1, '#c49364');
        ctx.fillStyle = tg; ctx.fillRect(0, 0, W, Ht);
        ctx.fillStyle = '#121820';
        ctx.beginPath(); ctx.moveTo(0, Ht); ctx.lineTo(0, Ht * 0.64);
        ctx.lineTo(W * 0.28, Ht * 0.45); ctx.lineTo(W * 0.55, Ht * 0.62);
        ctx.lineTo(W * 0.8, Ht * 0.39); ctx.lineTo(W, Ht * 0.56); ctx.lineTo(W, Ht); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,216,162,0.70)';
        ctx.beginPath(); ctx.arc(W * 0.68, Ht * 0.34, 28, 0, Math.PI * 2); ctx.fill();
      }
      return makeTex(C, c, true, 1, 1, maxAniso, true);
    }

    // Export materials
    M.shingle = makeMat(C, setRepeat(T.shingle, 4.4, 2.0), { roughness: 1.0, normalScale: 1.15 });
    M.shinglePorch = makeMat(C, setRepeat(T.shingle, 3.2, 0.9), { roughness: 1.0, normalScale: 1.1 });
    M.siding = makeMat(C, setRepeat(T.siding, 2.8, 1.15), { roughness: 1.0, normalScale: 1.05 });
    M.boardBatten = makeMat(C, setRepeat(T.boardBatten, 2.4, 1.4), { roughness: 1.0, normalScale: 0.95 });
    M.stone = makeMat(C, setRepeat(T.stone, 1.3, 1.0), { roughness: 1.0, normalScale: 1.15 });
    M.stoneFound = makeMat(C, setRepeat(T.stone, 4.2, 0.4), { roughness: 1.0, normalScale: 1.1 });
    M.oakFloor = makeMat(C, setRepeat(T.oakFloor, 4.6, 3.8), { roughness: 1.0, normalScale: 0.48 });
    M.drywall = makeMat(C, setRepeat(T.drywall, 3.5, 1.8), { roughness: 1.0, normalScale: 0.25, color: 0xece6db });
    M.drywallBed = makeMat(C, setRepeat(T.drywall, 3.0, 1.8), { roughness: 1.0, normalScale: 0.25, color: 0xd0d6d0 });
    M.drywallBath = makeMat(C, setRepeat(T.drywall, 3.0, 1.8), { roughness: 1.0, normalScale: 0.25, color: 0xdce1e0 });
    M.ceiling = makeMat(C, setRepeat(T.drywall, 4.5, 3.8), { roughness: 1.0, normalScale: 0.18, color: 0xf4f0e8 });
    M.carrara = makeMat(C, setRepeat(T.carraraTile, 3.2, 2.6), { roughness: 0.85, normalScale: 0.4 });
    M.subway = makeMat(C, setRepeat(T.subway, 2.6, 1.4), { roughness: 0.85, normalScale: 0.65 });
    M.subwayShower = makeMat(C, setRepeat(T.subway, 1.8, 2.2), { roughness: 0.85, normalScale: 0.68 });
    M.quartz = makeMat(C, setRepeat(T.quartz, 1.4, 0.9), { roughness: 0.85, normalScale: 0.14 });
    M.concrete = makeMat(C, setRepeat(T.concrete, 2.0, 4.2), { roughness: 1.0, normalScale: 0.7 });
    M.flagstone = makeMat(C, setRepeat(T.stone, 0.8, 0.8), { color: 0xa4aab0, roughness: 0.9, normalScale: 0.85 });
    M.lawn = makeMat(C, setRepeat(T.lawn, 9.5, 9.5), { roughness: 1.0, normalScale: 1.05 });
    M.lawnFar = makeMat(C, setRepeat(T.lawn, 28, 28), { color: 0x869076, roughness: 1.0, normalScale: 0.45 });
    M.cedar = makeMat(C, setRepeat(T.cedar, 3.0, 2.4), { roughness: 1.0, normalScale: 0.85 });
    M.cedarFence = makeMat(C, setRepeat(T.fenceWood, 1.0, 1.5), { color: 0xf4eee6, roughness: 1.0, normalScale: 0.95 });
    M.mulch = makeMat(C, setRepeat(T.mulch, 3.5, 1.8), { roughness: 1.0, normalScale: 1.25 });
    M.walnut = makeMat(C, setRepeat(T.walnut, 1.4, 1.4), { roughness: 1.0, normalScale: 0.42 });
    M.whiteOak = makeMat(C, setRepeat(T.oakFloor, 1.4, 1.2), { color: 0xd8c29e, roughness: 1.0, normalScale: 0.36 });

    M.trim = new C.Std({ color: 0xefebe4, roughness: 0.36, metalness: 0.0 });
    M.doorWhite = new C.Std({ color: 0xebe6de, roughness: 0.38, metalness: 0.0 });
    M.frontDoor = new C.Std({ color: 0x243645, roughness: 0.32, metalness: 0.04 });
    M.sageCabinet = makeMat(C, setRepeat(T.cabinetPaint, 1.0, 1.0), { color: 0x677969, roughness: 1.0, normalScale: 0.35 });
    M.sageCabinetGap = new C.Std({ color: 0x3b483d, roughness: 0.72, metalness: 0.0 });
    M.navyVanity = makeMat(C, setRepeat(T.cabinetPaint, 1.0, 1.0), { color: 0x324450, roughness: 1.0, normalScale: 0.35 });
    M.gutter = new C.Std({ color: 0x3c4146, roughness: 0.42, metalness: 0.55 });
    M.fascia = new C.Std({ color: 0xe6e0d6, roughness: 0.42, metalness: 0.0 });
    M.blackMetal = new C.Std({ color: 0x1b1e22, roughness: 0.34, metalness: 0.85 });
    M.brass = new C.Std({ color: 0xd4a454, roughness: 0.22, metalness: 0.94 });
    M.stainless = new C.Std({ color: 0xc2c6ca, roughness: 0.26, metalness: 0.92 });
    M.porcelain = new C.Std({ color: 0xf4f4f0, roughness: 0.14, metalness: 0.0, side: DOUBLE_SIDE });
    M.terracotta = new C.Std({ color: 0xb06042, roughness: 0.84, metalness: 0.0 });
    M.terracottaPot = new C.Std({ color: 0xb46a49, roughness: 0.78, metalness: 0.0 });
    // Procedural silvered-glass interior reflection so mirrors never render as black rectangles
    var mc = document.createElement('canvas'); mc.width = 256; mc.height = 256;
    var mctx = mc.getContext('2d');
    var mg = mctx.createLinearGradient(0, 0, 256, 256);
    mg.addColorStop(0.0, '#d8e4ec');
    mg.addColorStop(0.28, '#eaf0f3');
    mg.addColorStop(0.54, '#cdd6da');
    mg.addColorStop(0.76, '#b6c1c4');
    mg.addColorStop(1.0, '#9fa9ac');
    mctx.fillStyle = mg; mctx.fillRect(0, 0, 256, 256);
    // Soft diagonal window-reflection sheen + warm ceiling bounce
    var mr = mctx.createLinearGradient(20, 0, 190, 240);
    mr.addColorStop(0.0, 'rgba(255,252,244,0.0)');
    mr.addColorStop(0.32, 'rgba(255,252,244,0.34)');
    mr.addColorStop(0.46, 'rgba(255,255,255,0.52)');
    mr.addColorStop(0.56, 'rgba(255,255,255,0.08)');
    mr.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    mctx.fillStyle = mr; mctx.fillRect(0, 0, 256, 256);
    mctx.fillStyle = 'rgba(255,248,236,0.22)'; mctx.fillRect(168, 34, 58, 72);
    var mirrorTex = makeTex(C, mc, true, 1, 1, maxAniso, true);
    M.mirror = new C.Std({
      map: mirrorTex,
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.28,
      emissive: 0x3b444a,
      emissiveIntensity: 0.24,
    });
    M.bookA = new C.Std({ color: 0x455664, roughness: 0.82 });
    M.bookB = new C.Std({ color: 0x93533d, roughness: 0.82 });
    M.bookC = new C.Std({ color: 0x546650, roughness: 0.82 });
    M.bookD = new C.Std({ color: 0xd2c6b0, roughness: 0.86 });
    M.leafDark = new C.Std({ color: 0x314a28, roughness: 0.78, side: DOUBLE_SIDE });
    M.leafMid = new C.Std({ color: 0x466334, roughness: 0.74, side: DOUBLE_SIDE });
    M.leafSage = new C.Std({ color: 0x5f7452, roughness: 0.80, side: DOUBLE_SIDE });
    M.grassTuft = new C.Std({ color: 0x5c6e42, roughness: 0.88, side: DOUBLE_SIDE });
    M.flowerCream = new C.Std({ color: 0xf2ebdc, roughness: 0.65 });
    M.flowerLav = new C.Std({ color: 0x8974ac, roughness: 0.68 });
    M.flowerBlush = new C.Std({ color: 0xd2949c, roughness: 0.68 });

    // Real photographic PBR materials (seeded with procedural fallback, upgraded async from assets/city/*.jpg!)
    M.concreteReal = makeMat(C, setRepeat(T.concrete, 2.0, 2.0), { roughness: 1.0, normalScale: 0.9 });
    M.sidewalkReal = makeMat(C, setRepeat(T.concrete, 8.0, 0.8), { roughness: 1.0, normalScale: 0.85 });
    M.asphaltReal = makeMat(C, setRepeat(T.concrete, 12.0, 1.4), { color: 0x3f4348, roughness: 0.92, normalScale: 0.95 });

    // Upgrade street, driveway, walkway & porch with real scanned CC0/CC-BY PBR maps already in the repo
    function resolveAssetUrl(relPath) {
      try {
        var el = document.querySelector('link[data-sky-asset="' + relPath + '"]');
        if (el && /^https?:\/\//i.test(el.href || '')) return el.href;
        var entries = performance.getEntriesByType('resource');
        for (var i = 0; i < entries.length; i++) {
          var n = entries[i].name || '';
          var hi = n.indexOf('/assets/house/house-core.js');
          if (hi > 0) return n.slice(0, hi + 1) + relPath;
          var ai = n.indexOf('/assets/app.js');
          if (ai > 0) return n.slice(0, ai + 1) + relPath;
        }
        var scripts = document.querySelectorAll('script[src]');
        for (var j = 0; j < scripts.length; j++) {
          var src = scripts[j].src || '';
          var hsi = src.indexOf('/assets/house/house-core.js');
          if (hsi > 0) return src.slice(0, hsi + 1) + relPath;
          var asi = src.indexOf('/assets/app.js');
          if (asi > 0) return src.slice(0, asi + 1) + relPath;
        }
        if (document.baseURI) return new URL(relPath, document.baseURI).href;
      } catch (e) {}
      return relPath;
    }
    function loadRealTex(relPath, isSRGB, repX, repY, onTex) {
      var url = resolveAssetUrl(relPath);
      function applySource(srcImg) {
        try {
          var tex = new C.CanvasTexture(srcImg);
          tex.wrapS = REPEAT; tex.wrapT = REPEAT;
          if (tex.repeat && tex.repeat.set) tex.repeat.set(repX, repY);
          if (isSRGB) tex.colorSpace = (C.colorSpace !== undefined && C.colorSpace !== null) ? C.colorSpace : 'srgb';
          tex.anisotropy = Math.min(16, maxAniso || 8);
          tex.needsUpdate = true;
          onTex(tex);
        } catch (e) {}
      }
      function viaImage() {
        try {
          var img = new Image();
          img.onload = function () { applySource(img); };
          img.onerror = function () {};
          img.src = url;
        } catch (e) {}
      }
      try {
        if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
          fetch(url).then(function (res) {
            if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : '?'));
            return res.blob();
          }).then(function (blob) {
            return createImageBitmap(blob);
          }).then(function (bmp) {
            var c = document.createElement('canvas');
            c.width = bmp.width; c.height = bmp.height;
            c.getContext('2d').drawImage(bmp, 0, 0);
            if (bmp.close) bmp.close();
            applySource(c);
          }).catch(viaImage);
          return;
        }
      } catch (e) {}
      viaImage();
    }
    function upgradeMatPBR(mat, base, repX, repY, isColorHex) {
      loadRealTex(base + 'color.jpg', true, repX, repY, function (t) {
        mat.map = t; if (isColorHex) mat.color.setHex(0xffffff); mat.needsUpdate = true;
      });
      loadRealTex(base + 'normal.jpg', false, repX, repY, function (t) {
        mat.normalMap = t; mat.needsUpdate = true;
      });
      loadRealTex(base + 'roughness.jpg', false, repX, repY, function (t) {
        mat.roughnessMap = t; mat.needsUpdate = true;
      });
    }
    function upgradeMatPBRGL(mat, base, repX, repY) {
      loadRealTex(base + 'color.jpg', true, repX, repY, function (t) {
        mat.map = t; mat.color.setHex(0xffffff); mat.needsUpdate = true;
      });
      loadRealTex(base + 'normalgl.jpg', false, repX, repY, function (t) {
        mat.normalMap = t; mat.needsUpdate = true;
      });
      loadRealTex(base + 'roughness.jpg', false, repX, repY, function (t) {
        mat.roughnessMap = t; mat.needsUpdate = true;
      });
    }
    upgradeMatPBRGL(M.concreteReal, 'assets/city/concrete048_2k_', 1.5, 1.5);
    upgradeMatPBR(M.sidewalkReal, 'assets/city/american-sidewalk_', 10.0, 0.8, true);
    upgradeMatPBR(M.asphaltReal, 'assets/city/american-asphalt_', 14.0, 1.4, true);

    // Extra realistic architectural & decor materials
    M.shutter = new C.Std({ color: 0x2c363e, roughness: 0.52, metalness: 0.04 });
    M.coirMat = makeMat(C, setRepeat(T.mulch, 2.5, 1.6), { color: 0xc29e70, roughness: 0.98, normalScale: 1.4 });
    M.ceramicSage = new C.Std({ color: 0x6f8072, roughness: 0.24, metalness: 0.04 });
    M.darkSteel = new C.Std({ color: 0x24282c, roughness: 0.32, metalness: 0.86 });
    M.espressoBody = new C.Std({ color: 0x3b4046, roughness: 0.22, metalness: 0.88 });
    M.edisonBulb = new C.Std({ color: 0xffe8b8, roughness: 0.14, emissive: 0xffb858, emissiveIntensity: 2.3 });

    // Soft linear wall-floor / wall-ceiling crevice AO gradient decal (zero GPU shadow cost!)
    var aoc = document.createElement('canvas'); aoc.width = 16; aoc.height = 128;
    var actx = aoc.getContext('2d');
    var ag = actx.createLinearGradient(0, 0, 0, 128);
    ag.addColorStop(0.0, 'rgba(20,16,12,0.0)');
    ag.addColorStop(0.65, 'rgba(20,16,12,0.10)');
    ag.addColorStop(1.0, 'rgba(20,16,12,0.34)');
    actx.fillStyle = ag; actx.fillRect(0, 0, 16, 128);
    M.aoStrip = new C.Std({
      map: makeTex(C, aoc, true, 1, 1, maxAniso, true),
      transparent: true, depthWrite: false, roughness: 1.0, metalness: 0.0, side: DOUBLE_SIDE,
    });

    // Soft warm sunlit window floor patch decal (instant architectural photography warmth!)
    var spc = document.createElement('canvas'); spc.width = 256; spc.height = 256;
    var spctx = spc.getContext('2d');
    var spg = spctx.createRadialGradient(128, 128, 18, 128, 128, 122);
    spg.addColorStop(0.0, 'rgba(255,238,196,0.22)');
    spg.addColorStop(0.55, 'rgba(255,232,182,0.12)');
    spg.addColorStop(1.0, 'rgba(255,224,168,0.0)');
    spctx.fillStyle = spg; spctx.fillRect(0, 0, 256, 256);
    M.sunPatch = new C.Std({
      map: makeTex(C, spc, true, 1, 1, maxAniso, true),
      transparent: true, depthWrite: false, roughness: 1.0, metalness: 0.0,
      emissive: 0xffe4ad, emissiveIntensity: 0.65,
    });

    M.boucle = makeMat(C, setRepeat(T.boucle, 4.2, 4.2), { color: 0xeae1d4, roughness: 1.0, normalScale: 1.15 });
    M.linenOat = makeMat(C, setRepeat(T.linen, 3.5, 3.5), { color: 0xddd3c4, roughness: 1.0, normalScale: 1.1 });
    M.linenWhite = makeMat(C, setRepeat(T.linen, 4.0, 4.0), { color: 0xeeebe4, roughness: 1.0, normalScale: 0.9 });
    M.linenSage = makeMat(C, setRepeat(T.linen, 3.2, 3.2), { color: 0x768572, roughness: 1.0, normalScale: 1.2 });
    M.linenTerracotta = makeMat(C, setRepeat(T.linen, 2.8, 2.8), { color: 0xa66248, roughness: 1.0, normalScale: 1.05 });
    M.linenNavy = makeMat(C, setRepeat(T.linen, 2.8, 2.8), { color: 0x354655, roughness: 1.0, normalScale: 1.05 });
    M.leather = new C.Std({ color: 0x754428, roughness: 0.36, metalness: 0.04 });
    M.curtain = makeMat(C, setRepeat(T.linen, 2.4, 5.0), { color: 0xe8e2d6, roughness: 0.92, normalScale: 0.65, side: DOUBLE_SIDE });
    M.livingRug = makeMat(C, makeRugTex('#dbd2c2', '#869084', '#a89c8a', 461), { roughness: 0.96, normalScale: 1.0 });
    M.bedRug = makeMat(C, makeRugTex('#dcd7ce', '#8f9896', '#b0a89b', 479), { roughness: 0.96, normalScale: 0.95 });
    M.artCoastal = new C.Std({ map: makeArtCanvas('coastal'), roughness: 0.58 });
    M.artBotanical = new C.Std({ map: makeArtCanvas('botanical'), roughness: 0.58 });
    M.tvScreen = new C.Std({ map: makeArtCanvas('tv'), roughness: 0.12, metalness: 0.25, emissive: 0x1e1c1a, emissiveIntensity: 0.35 });

    M.lampShade = new C.Std({ color: 0xffecd0, roughness: 0.85, emissive: 0xffbf72, emissiveIntensity: 1.15, side: DOUBLE_SIDE });
    M.warmBulb = new C.Std({ color: 0xfff2d8, roughness: 0.18, emissive: 0xffc87e, emissiveIntensity: 2.2 });
    M.ledStrip = new C.Std({ color: 0xfff0d4, roughness: 0.18, emissive: 0xffcc88, emissiveIntensity: 1.85 });
    M.lanternGlass = new C.Std({ color: 0xffecc4, roughness: 0.16, emissive: 0xffc06a, emissiveIntensity: 1.75, transparent: true, opacity: 0.88 });

    var Phys = (window.__SKY_THREE__ && window.__SKY_THREE__.Physical) || C.Std;
    M.glass = new Phys({
      color: 0xb6d2e0, roughness: 0.04, metalness: 0.18,
      transparent: true, opacity: 0.34, side: DOUBLE_SIDE, depthWrite: false,
    });
    if ('clearcoat' in M.glass) { M.glass.clearcoat = 1.0; M.glass.clearcoatRoughness = 0.03; }
    M.showerGlass = new Phys({
      color: 0xcfe4ec, roughness: 0.04, metalness: 0.12,
      transparent: true, opacity: 0.24, side: DOUBLE_SIDE, depthWrite: false,
    });
    if ('clearcoat' in M.showerGlass) { M.showerGlass.clearcoat = 1.0; M.showerGlass.clearcoatRoughness = 0.03; }
    M.frostedGlass = new Phys({
      color: 0xdce8ec, roughness: 0.52, metalness: 0.0,
      transparent: true, opacity: 0.68, side: DOUBLE_SIDE,
    });
    return M;
  };

  // Real PMREMGenerator IBL environment map applied ONLY to House materials (zero impact on Beach/Meadow/City!)
  NS.applyHouseEnv = function (renderer, THREE, M) {
    if (!renderer || !THREE || !THREE.PMREM || !THREE.RoomEnv || !M) return null;
    var prevTarget = null;
    var pmrem = null;
    try {
      var envTex = NS._cachedEnvTex && NS._cachedEnvRenderer === renderer ? NS._cachedEnvTex : null;
      if (!envTex) {
        if (renderer.getRenderTarget) prevTarget = renderer.getRenderTarget();
        pmrem = new THREE.PMREM(renderer);
        var envScene = new THREE.RoomEnv();
        var rt = pmrem.fromScene(envScene, 0.035);
        envTex = rt && rt.texture ? rt.texture : null;
        if (envTex) {
          NS._cachedEnvTex = envTex;
          NS._cachedEnvRenderer = renderer;
        }
      }
      if (!envTex) return null;
      var intensityMap = {
        mirror: 1.25, glass: 1.65, showerGlass: 1.45, frostedGlass: 0.72,
        brass: 1.45, stainless: 1.28, darkSteel: 1.15, espressoBody: 1.25, blackMetal: 1.05, gutter: 0.85,
        quartz: 0.65, carrara: 0.52, subway: 0.55, subwayShower: 0.55, porcelain: 0.78, ceramicSage: 0.80,
        tvScreen: 0.85, leather: 0.52, frontDoor: 0.58, sageCabinet: 0.42, navyVanity: 0.48,
        oakFloor: 0.34, walnut: 0.40, whiteOak: 0.34, trim: 0.28, doorWhite: 0.28,
        siding: 0.24, boardBatten: 0.22, shingle: 0.20, shinglePorch: 0.20, stone: 0.22, stoneFound: 0.22,
        cedar: 0.24, cedarFence: 0.20, concrete: 0.20, concreteReal: 0.22, sidewalkReal: 0.22, asphaltReal: 0.26,
        drywall: 0.16, drywallBed: 0.16, drywallBath: 0.18, ceiling: 0.18,
        lawn: 0.14, lawnFar: 0.12, mulch: 0.12, boucle: 0.14, linenOat: 0.14, linenWhite: 0.15,
        linenSage: 0.14, linenTerracotta: 0.14, linenNavy: 0.14, livingRug: 0.12, bedRug: 0.12,
      };
      Object.keys(M).forEach(function (k) {
        var mat = M[k];
        if (!mat || !mat.isMeshStandardMaterial && !mat.isMeshPhysicalMaterial && typeof mat.envMapIntensity !== 'number') return;
        if (k === 'contactShadow' || k === 'aoStrip' || k === 'sunPatch' || k === 'lampShade' || k === 'warmBulb' || k === 'ledStrip' || k === 'edisonBulb') return;
        mat.envMap = envTex;
        mat.envMapIntensity = intensityMap[k] !== undefined ? intensityMap[k] : 0.40;
        mat.needsUpdate = true;
      });
      return envTex;
    } catch (e) {
      if (window.console && console.warn) {
        console.warn('[SkyAtmos] house PMREM env skipped:', e && e.message ? e.message : e);
      }
      return null;
    } finally {
      try { if (pmrem) pmrem.dispose(); } catch (e2) {}
      try { if (renderer && renderer.setRenderTarget) renderer.setRenderTarget(prevTarget || null); } catch (e3) {}
    }
  };

  // ---- Pure-Math Shaped Geometry Builders ----
  NS.makeBeveledBox = function (C, w, h, d, radius, segs) {
    var r = Math.min(radius || 0.02, w * 0.45, h * 0.45, d * 0.45);
    var s = Math.max(2, segs || 4);
    var geo = new C.Box(w, h, d, s, s, s);
    var pos = geo.getAttribute('position');
    var hw = w * 0.5 - r, hh = h * 0.5 - r, hd = d * 0.5 - r;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var cx = Math.max(-hw, Math.min(hw, x));
      var cy = Math.max(-hh, Math.min(hh, y));
      var cz = Math.max(-hd, Math.min(hd, z));
      var dx = x - cx, dy = y - cy, dz = z - cz;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len > 1e-6) pos.setXYZ(i, cx + (dx / len) * r, cy + (dy / len) * r, cz + (dz / len) * r);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  };

  NS.makePillow = function (C, w, h, d, segs) {
    var s = segs || 10;
    var geo = new C.Box(w, h, d, s, s, 4);
    var pos = geo.getAttribute('position');
    var hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var nx = x / hw, ny = y / hh, nz = z / hd;
      var puff = Math.cos(nx * Math.PI * 0.48) * Math.cos(ny * Math.PI * 0.48);
      var waist = 1.0 - 0.14 * Math.pow(nx * ny, 2);
      var pinch = 0.18 + 0.88 * Math.pow(Math.max(0, puff), 0.72);
      pos.setXYZ(i, x * waist, y * waist, nz * hd * pinch);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  };

  NS.makeLathe = function (C, profile, radialSegs) {
    var rs = radialSegs || 24, n = profile.length;
    var verts = [], uvs = [], idx = [];
    for (var j = 0; j < n; j++) {
      var r = profile[j][0], y = profile[j][1], v = j / (n - 1);
      for (var i = 0; i <= rs; i++) {
        var u = i / rs, ang = u * Math.PI * 2;
        verts.push(Math.cos(ang) * r, y, Math.sin(ang) * r);
        uvs.push(u, v);
      }
    }
    var stride = rs + 1;
    for (var j2 = 0; j2 < n - 1; j2++) {
      for (var i2 = 0; i2 < rs; i2++) {
        var a = j2 * stride + i2, b = a + stride;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    var geo = new C.BufferGeometry();
    geo.setAttribute('position', new C.BufferAttribute(new Float32Array(verts), 3));
    geo.setAttribute('uv', new C.BufferAttribute(new Float32Array(uvs), 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  NS.makeTube = function (C, pts, radius, segs, radialSegs) {
    var seg = segs || 20, rs = radialSegs || 10;
    function cr(p0, p1, p2, p3, t) {
      var t2 = t * t, t3 = t2 * t;
      return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    }
    function sample(u) {
      var f = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i;
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      return [cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t), cr(p0[2], p1[2], p2[2], p3[2], t)];
    }
    var verts = [], uvs = [], idx = [];
    for (var i = 0; i <= seg; i++) {
      var u = i / seg, c = sample(u);
      var c2 = sample(Math.min(1, u + 0.01)), c0 = sample(Math.max(0, u - 0.01));
      var tx = c2[0] - c0[0], ty = c2[1] - c0[1], tz = c2[2] - c0[2];
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      var upx = Math.abs(ty) > 0.9 ? 1 : 0, upy = Math.abs(ty) > 0.9 ? 0 : 1, upz = 0;
      var nx = ty * upz - tz * upy, ny = tz * upx - tx * upz, nz = tx * upy - ty * upx;
      var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      var bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      var rad = typeof radius === 'function' ? radius(u) : radius;
      for (var j = 0; j <= rs; j++) {
        var v = j / rs, ang = v * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
        verts.push(c[0] + (nx * ca + bx * sa) * rad, c[1] + (ny * ca + by * sa) * rad, c[2] + (nz * ca + bz * sa) * rad);
        uvs.push(u, v);
      }
    }
    var stride = rs + 1;
    for (var ii = 0; ii < seg; ii++) {
      for (var jj = 0; jj < rs; jj++) {
        var a = ii * stride + jj, b = a + stride;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    var geo = new C.BufferGeometry();
    geo.setAttribute('position', new C.BufferAttribute(new Float32Array(verts), 3));
    geo.setAttribute('uv', new C.BufferAttribute(new Float32Array(uvs), 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  NS.makeCurtainPanel = function (C, w, h, pleats, depth) {
    var geo = new C.Plane(w, h, 24, 10);
    var pos = geo.getAttribute('position'), dp = depth || 0.055;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i);
      var u = (x / w) + 0.5, v = 1.0 - ((y / h) + 0.5);
      var flare = 0.72 + 0.35 * v;
      pos.setXYZ(i, x * (1 + 0.06 * v), y, Math.sin(u * Math.PI * 2 * (pleats || 4.5)) * dp * flare);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  };

  NS.makeDrapedCloth = function (C, w, d, drop, folds) {
    var geo = new C.Plane(w, d, 24, 18);
    geo.rotateX(-Math.PI * 0.5);
    var pos = geo.getAttribute('position');
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      var nx = x / (w * 0.5), nz = z / (d * 0.5);
      var edge = Math.max(Math.abs(nx), Math.abs(nz));
      var dy = Math.sin(x * (folds || 5.2)) * 0.018 + Math.cos(z * 3.4) * 0.014;
      if (edge > 0.76) {
        var t = (edge - 0.76) / 0.24;
        dy -= t * t * drop + Math.sin(x * 9.0 + z * 7.0) * 0.01 * t;
      }
      pos.setY(i, dy);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  };

  NS.addMesh = function (parent, C, geo, mat, x, y, z, rx, ry, rz, castS, recvS) {
    var m = new C.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    if (castS) m.castShadow = true;
    if (recvS !== false) m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  NS.addContactShadow = function (parent, C, M, x, y, z, w, d) {
    var p = new C.Plane(w, d);
    p.rotateX(-Math.PI * 0.5);
    var m = new C.Mesh(p, M.contactShadow);
    m.position.set(x, y, z);
    m.renderOrder = 1;
    parent.add(m);
    return m;
  };

  NS.addCornerAO = function (parent, C, M, x, y, z, len, h, rotY, flipV) {
    var p = new C.Plane(len, h);
    var m = new C.Mesh(p, M.aoStrip);
    m.position.set(x, y, z);
    if (rotY) m.rotation.y = rotY;
    if (flipV) m.rotation.x = Math.PI;
    m.renderOrder = 1;
    parent.add(m);
    return m;
  };

  NS.addSunPatch = function (parent, C, M, x, y, z, w, d, rotY) {
    var p = new C.Plane(w, d);
    p.rotateX(-Math.PI * 0.5);
    var m = new C.Mesh(p, M.sunPatch);
    m.position.set(x, y, z);
    if (rotY) m.rotation.y = rotY;
    m.renderOrder = 2;
    parent.add(m);
    return m;
  };

  NS.makeWallWithOpenings = function (C, len, h, thick, openings, matOut, matIn, matTrim, matSill) {
    var g = new C.Group();
    var xs = [-len * 0.5, len * 0.5];
    var ops = openings || [];
    ops.forEach(function (o) { xs.push(o.x - o.w * 0.5, o.x + o.w * 0.5); });
    xs.sort(function (a, b) { return a - b; });
    var uxs = [xs[0]];
    for (var i = 1; i < xs.length; i++) if (xs[i] - uxs[uxs.length - 1] > 0.005) uxs.push(xs[i]);
    function addSeg(x0, x1, y0, y1) {
      var sw = x1 - x0, sh = y1 - y0;
      if (sw < 0.005 || sh < 0.005) return;
      var cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5;
      NS.addMesh(g, C, new C.Box(sw, sh, thick - 0.012), matTrim || matIn, cx, cy, 0, 0, 0, 0, true, true);
      NS.addMesh(g, C, new C.Plane(sw, sh), matOut, cx, cy, thick * 0.5, 0, 0, 0, true, true);
      NS.addMesh(g, C, new C.Plane(sw, sh), matIn, cx, cy, -thick * 0.5, 0, Math.PI, 0, false, true);
    }
    for (var s = 0; s < uxs.length - 1; s++) {
      var x0 = uxs[s], x1 = uxs[s + 1], xm = (x0 + x1) * 0.5;
      var active = ops.filter(function (o) {
        return xm > o.x - o.w * 0.5 + 0.001 && xm < o.x + o.w * 0.5 - 0.001;
      }).sort(function (a, b) { return a.y - b.y; });
      var yCur = 0;
      active.forEach(function (o) {
        if (o.y > yCur + 0.005) addSeg(x0, x1, yCur, o.y);
        yCur = Math.max(yCur, o.y + o.h);
      });
      if (h > yCur + 0.005) addSeg(x0, x1, yCur, h);
    }
    ops.forEach(function (o) {
      if (o.noTrim) return;
      var jc = matTrim || matIn, cw = 0.095, cd = 0.026;
      var topY = o.y + o.h, botY = o.y;
      [-1, 1].forEach(function (side) {
        var zPos = side * (thick * 0.5 + cd * 0.45);
        var headW = side > 0 ? o.w + cw * 2 + 0.08 : o.w + cw * 2;
        NS.addMesh(g, C, NS.makeBeveledBox(C, headW, cw + (side > 0 ? 0.03 : 0), cd + (side > 0 ? 0.015 : 0), 0.006, 2), jc, o.x, topY + cw * 0.5, zPos, 0, 0, 0, side > 0, true);
        if (side > 0 && o.exterior) {
          NS.addMesh(g, C, NS.makeBeveledBox(C, headW + 0.06, 0.035, 0.065, 0.005, 2), jc, o.x, topY + cw + 0.025, zPos + 0.02, 0, 0, 0, true, true);
        }
        NS.addMesh(g, C, NS.makeBeveledBox(C, cw, o.h, cd, 0.006, 2), jc, o.x - o.w * 0.5 - cw * 0.5, o.y + o.h * 0.5, zPos, 0, 0, 0, side > 0, true);
        NS.addMesh(g, C, NS.makeBeveledBox(C, cw, o.h, cd, 0.006, 2), jc, o.x + o.w * 0.5 + cw * 0.5, o.y + o.h * 0.5, zPos, 0, 0, 0, side > 0, true);
        if (!o.isDoor) {
          NS.addMesh(g, C, NS.makeBeveledBox(C, o.w + cw * 2 + (side > 0 ? 0.06 : 0.04), 0.045, 0.09, 0.008, 2), matSill || jc, o.x, botY - 0.02, side * (thick * 0.5 + 0.032), 0, 0, 0, side > 0, true);
        }
      });
    });
    return g;
  };

  NS.makeFramedWindow = function (C, w, h, cols, rows, M, frosted) {
    var g = new C.Group(), ft = 0.055, fd = 0.068;
    NS.addMesh(g, C, new C.Box(w, ft, fd), M.trim, 0, h * 0.5 - ft * 0.5, 0, 0, 0, 0, true, true);
    NS.addMesh(g, C, new C.Box(w, ft, fd), M.trim, 0, -h * 0.5 + ft * 0.5, 0, 0, 0, 0, true, true);
    NS.addMesh(g, C, new C.Box(ft, h - ft * 2, fd), M.trim, -w * 0.5 + ft * 0.5, 0, 0, 0, 0, 0, true, true);
    NS.addMesh(g, C, new C.Box(ft, h - ft * 2, fd), M.trim, w * 0.5 - ft * 0.5, 0, 0, 0, 0, 0, true, true);
    for (var c = 1; c < cols; c++) {
      NS.addMesh(g, C, new C.Box(0.036, h - ft * 2, fd * 0.72), M.trim, -w * 0.5 + (w / cols) * c, 0, 0, 0, 0, 0, false, true);
    }
    for (var r = 1; r < rows; r++) {
      NS.addMesh(g, C, new C.Box(w - ft * 2, r === Math.floor(rows / 2) ? 0.042 : 0.026, fd * 0.70), M.trim, 0, -h * 0.5 + (h / rows) * r, 0, 0, 0, 0, false, true);
    }
    var glass = new C.Mesh(new C.Plane(w - ft * 1.5, h - ft * 1.5), frosted ? M.frostedGlass : M.glass);
    g.add(glass);
    return g;
  };

  NS.makePanelDoor = function (C, w, h, matDoor, matHw, withGlassTop) {
    var g = new C.Group(), t = 0.048, leaf = new C.Group();
    leaf.position.set(w * 0.5, h * 0.5, 0);
    g.add(leaf);
    NS.addMesh(leaf, C, NS.makeBeveledBox(C, w, h, t, 0.004, 2), matDoor, 0, 0, 0, 0, 0, 0, true, true);
    var pw = w * 0.34;
    if (withGlassTop) {
      NS.addMesh(leaf, C, NS.makeBeveledBox(C, w * 0.72, h * 0.34, t + 0.014, 0.006, 2), matDoor, 0, -h * 0.24, 0, 0, 0, 0, false, true);
      NS.addMesh(leaf, C, new C.Box(w * 0.62, h * 0.36, t + 0.008), M_tempGlass || matDoor, 0, h * 0.22, 0, 0, 0, 0, false, false);
    } else {
      [-1, 1].forEach(function (sx) {
        [0.29, -0.02, -0.32].forEach(function (sy, idx) {
          NS.addMesh(leaf, C, NS.makeBeveledBox(C, pw, idx === 1 ? h * 0.22 : h * 0.2, t + 0.014, 0.008, 2), matDoor, sx * w * 0.21, sy * h, 0, 0, 0, 0, false, true);
        });
      });
    }
    [-1, 1].forEach(function (side) {
      NS.addMesh(leaf, C, new C.Box(0.04, 0.14, 0.012), matHw, w * 0.36, -0.08, side * (t * 0.5 + 0.008), 0, 0, 0, false, true);
      NS.addMesh(leaf, C, NS.makeBeveledBox(C, 0.11, 0.024, 0.032, 0.008, 2), matHw, w * 0.32, -0.08, side * (t * 0.5 + 0.042), 0, 0, 0, false, true);
    });
    return g;
  };
  var M_tempGlass = null;
  NS.setDoorGlass = function (mat) { M_tempGlass = mat; };

  // Pronounced Shaker door/drawer with dark reveal backing + beveled frame + brass pull
  NS.makeShakerDoor = function (C, w, h, matFace, matPull, pullPos, matGap) {
    var g = new C.Group(), t = 0.028, rim = Math.min(0.056, w * 0.18, h * 0.22);
    if (matGap) {
      NS.addMesh(g, C, new C.Box(w + 0.014, h + 0.014, 0.008), matGap, 0, 0, -t * 0.45, 0, 0, 0, false, true);
    }
    NS.addMesh(g, C, new C.Box(w - rim * 1.4, h - rim * 1.4, t * 0.5), matFace, 0, 0, -t * 0.16, 0, 0, 0, false, true);
    NS.addMesh(g, C, NS.makeBeveledBox(C, w, rim, t, 0.005, 2), matFace, 0, h * 0.5 - rim * 0.5, 0, 0, 0, 0, false, true);
    NS.addMesh(g, C, NS.makeBeveledBox(C, w, rim, t, 0.005, 2), matFace, 0, -h * 0.5 + rim * 0.5, 0, 0, 0, 0, false, true);
    NS.addMesh(g, C, NS.makeBeveledBox(C, rim, h - rim * 2, t, 0.005, 2), matFace, -w * 0.5 + rim * 0.5, 0, 0, 0, 0, 0, false, true);
    NS.addMesh(g, C, NS.makeBeveledBox(C, rim, h - rim * 2, t, 0.005, 2), matFace, w * 0.5 - rim * 0.5, 0, 0, 0, 0, 0, false, true);
    var px = 0, py = 0, horiz = true;
    if (pullPos === 'left') { px = -w * 0.36; py = h * 0.22; horiz = false; }
    else if (pullPos === 'right') { px = w * 0.36; py = h * 0.22; horiz = false; }
    else if (pullPos === 'top') { px = 0; py = h * 0.25; horiz = true; }
    else if (pullPos === 'bottom') { px = 0; py = -h * 0.24; horiz = true; }
    else if (pullPos === 'center') { px = 0; py = 0; horiz = true; }
    if (pullPos !== 'none') {
      var barGeo = horiz ? NS.makeBeveledBox(C, 0.16, 0.016, 0.026, 0.006, 2) : NS.makeBeveledBox(C, 0.016, 0.16, 0.026, 0.006, 2);
      NS.addMesh(g, C, barGeo, matPull, px, py, t * 0.5 + 0.022, 0, 0, 0, false, true);
      // Standoffs
      var off = 0.055;
      [-1, 1].forEach(function (so) {
        NS.addMesh(g, C, new C.Box(0.012, 0.012, 0.024), matPull, horiz ? px + so * off : px, horiz ? py : py + so * off, t * 0.5 + 0.008, 0, 0, 0, false, false);
      });
    }
    return g;
  };
})();
