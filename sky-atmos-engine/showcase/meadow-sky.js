(function () {
  'use strict';

  if (window.__SKY_MEADOW_SKY__) return;

  function hash2(x, y, mask, seed) {
    var i = x & mask;
    var s = y & mask;
    var r = Math.imul(i, 374761393) + Math.imul(s, 668265263) + Math.imul(seed, 1442695041);
    r = (r ^ (r >>> 13)) | 0;
    r = Math.imul(r, 1274126177);
    return ((r ^ (r >>> 16)) >>> 0) / 4294967295;
  }

  function tileNoise2D(size, period, seed) {
    var grid = new Float32Array(period * period);
    var mask = period - 1;
    for (var y = 0; y < period; y++) {
      for (var x = 0; x < period; x++) {
        grid[y * period + x] = hash2(x, y, mask, seed);
      }
    }
    var out = new Float32Array(size * size);
    var scale = period / size;
    for (var u = 0; u < size; u++) {
      var fy = u * scale;
      var y0 = Math.floor(fy) & mask;
      var y1 = (y0 + 1) & mask;
      var ty = fy - Math.floor(fy);
      var wy = ty * ty * (3 - 2 * ty);
      var row0 = y0 * period;
      var row1 = y1 * period;
      for (var b = 0; b < size; b++) {
        var fx = b * scale;
        var x0 = Math.floor(fx) & mask;
        var x1 = (x0 + 1) & mask;
        var tx = fx - Math.floor(fx);
        var wx = tx * tx * (3 - 2 * tx);
        var a0 = grid[row0 + x0];
        var a1 = grid[row0 + x1];
        var b0 = grid[row1 + x0];
        var b1 = grid[row1 + x1];
        out[u * size + b] = a0 + (a1 - a0) * wx + (b0 - a0) * wy + (a0 - a1 - b0 + b1) * wx * wy;
      }
    }
    return out;
  }

  function hash3(x, y, z, seed) {
    var h =
      Math.imul(x, 374761393) ^
      Math.imul(y, 668265263) ^
      Math.imul(z, 2147483647) ^
      Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function worley3D(size, period, seed) {
    var count = period * period * period;
    var px = new Float32Array(count);
    var py = new Float32Array(count);
    var pz = new Float32Array(count);
    for (var z = 0; z < period; z++) {
      for (var y = 0; y < period; y++) {
        for (var x = 0; x < period; x++) {
          var idx = (z * period + y) * period + x;
          px[idx] = x + hash3(x, y, z, seed);
          py[idx] = y + hash3(x, y, z, seed + 101);
          pz[idx] = z + hash3(x, y, z, seed + 211);
        }
      }
    }
    var out = new Float32Array(size * size * size);
    var scale = period / size;
    for (var iz = 0; iz < size; iz++) {
      var fz = iz * scale;
      var cz = Math.floor(fz);
      for (var iy = 0; iy < size; iy++) {
        var fy = iy * scale;
        var cy = Math.floor(fy);
        for (var ix = 0; ix < size; ix++) {
          var fx = ix * scale;
          var cx = Math.floor(fx);
          var minD2 = 4;
          for (var dz = -1; dz <= 1; dz++) {
            var nz = (((cz + dz) % period) + period) % period;
            var oz = cz + dz - nz;
            for (var dy = -1; dy <= 1; dy++) {
              var ny = (((cy + dy) % period) + period) % period;
              var oy = cy + dy - ny;
              for (var dx = -1; dx <= 1; dx++) {
                var nx = (((cx + dx) % period) + period) % period;
                var ox = cx + dx - nx;
                var cell = (nz * period + ny) * period + nx;
                var ddx = fx - (px[cell] + ox);
                var ddy = fy - (py[cell] + oy);
                var ddz = fz - (pz[cell] + oz);
                var d2 = ddx * ddx + ddy * ddy + ddz * ddz;
                if (d2 < minD2) minD2 = d2;
              }
            }
          }
          out[(iz * size + iy) * size + ix] = Math.max(0, Math.min(1, 1 - Math.sqrt(minD2) * 0.9));
        }
      }
    }
    return out;
  }

  function value3D(size, period, seed) {
    var mask = period - 1;
    var grid = new Float32Array(period * period * period);
    for (var z = 0; z < period; z++) {
      for (var y = 0; y < period; y++) {
        for (var x = 0; x < period; x++) {
          grid[(z * period + y) * period + x] = hash3(x & mask, y & mask, z & mask, seed);
        }
      }
    }
    var out = new Float32Array(size * size * size);
    var scale = period / size;
    for (var iz = 0; iz < size; iz++) {
      var fz = iz * scale;
      var z0 = Math.floor(fz) & mask;
      var z1 = (z0 + 1) & mask;
      var tz = fz - Math.floor(fz);
      var wz = tz * tz * (3 - 2 * tz);
      for (var iy = 0; iy < size; iy++) {
        var fy = iy * scale;
        var y0 = Math.floor(fy) & mask;
        var y1 = (y0 + 1) & mask;
        var ty = fy - Math.floor(fy);
        var wy = ty * ty * (3 - 2 * ty);
        for (var ix = 0; ix < size; ix++) {
          var fx = ix * scale;
          var x0 = Math.floor(fx) & mask;
          var x1 = (x0 + 1) & mask;
          var tx = fx - Math.floor(fx);
          var wx = tx * tx * (3 - 2 * tx);
          var c000 = grid[(z0 * period + y0) * period + x0];
          var c001 = grid[(z0 * period + y0) * period + x1];
          var c010 = grid[(z0 * period + y1) * period + x0];
          var c011 = grid[(z0 * period + y1) * period + x1];
          var c100 = grid[(z1 * period + y0) * period + x0];
          var c101 = grid[(z1 * period + y0) * period + x1];
          var c110 = grid[(z1 * period + y1) * period + x0];
          var c111 = grid[(z1 * period + y1) * period + x1];
          var x00 = c000 + (c001 - c000) * wx;
          var x01 = c010 + (c011 - c010) * wx;
          var x10 = c100 + (c101 - c100) * wx;
          var x11 = c110 + (c111 - c110) * wx;
          var y00 = x00 + (x01 - x00) * wy;
          var y10 = x10 + (x11 - x10) * wy;
          out[(iz * size + iy) * size + ix] = y00 + (y10 - y00) * wz;
        }
      }
    }
    return out;
  }

  function buildWeatherTex(THREE) {
    var data = new Uint8Array(512 * 512 * 4);
    var n0 = tileNoise2D(512, 4, 101);
    var n1 = tileNoise2D(512, 8, 211);
    var n2 = tileNoise2D(512, 16, 307);
    var n3 = tileNoise2D(512, 32, 401);
    var n4 = tileNoise2D(512, 64, 503);
    for (var i = 0; i < 262144; i++) {
      var r = n0[i] * 0.3 + n1[i] * 0.38 + n2[i] * 0.22 + n3[i] * 0.1;
      var g = n0[i] * 0.48 + n1[i] * 0.36 + n2[i] * 0.16;
      var b = n1[i] * 0.3 + n2[i] * 0.36 + n3[i] * 0.22 + n4[i] * 0.12;
      var a = n2[i] * 0.44 + n3[i] * 0.34 + n4[i] * 0.22;
      var o = i * 4;
      data[o] = Math.max(0, Math.min(255, Math.round(r * 255)));
      data[o + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
      data[o + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      data[o + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
    }
    var tex = new THREE.DataTexture(data, 512, 512, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  function buildCloudVol(THREE) {
    var p0 = value3D(64, 4, 311);
    var p1 = value3D(64, 8, 521);
    var w0 = worley3D(64, 4, 17);
    var w1 = worley3D(64, 8, 53);
    var w2 = worley3D(64, 12, 97);
    var w3 = worley3D(64, 16, 149);
    var data = new Uint8Array(64 * 48 * 64 * 4);
    for (var y = 0; y < 48; y++) {
      var sy = Math.min(63, Math.round((y / 48) * 64));
      for (var z = 0; z < 64; z++) {
        for (var x = 0; x < 64; x++) {
          var src = (z * 64 + sy) * 64 + x;
          var dst = (z * 48 + y) * 64 + x;
          var perlin = p0[src] * 0.62 + p1[src] * 0.38;
          var worley = w0[src] * 0.6 + w1[src] * 0.28 + w2[src] * 0.12;
          var shape = Math.max(0, Math.min(1, perlin * 0.45 + worley * 0.55 + (perlin * worley - 0.26) * 0.28));
          var fbm = Math.max(0, Math.min(1, w0[src] * 0.22 + w1[src] * 0.52 + w2[src] * 0.26));
          var detail = w1[src] * 0.28 + w2[src] * 0.44 + w3[src] * 0.28;
          var o = dst * 4;
          data[o] = Math.round(shape * 255);
          data[o + 1] = Math.round(fbm * 255);
          data[o + 2] = Math.round(detail * 255);
          data[o + 3] = Math.round(perlin * 255);
        }
      }
    }
    var tex = new THREE.Data3DTexture(data, 64, 48, 64);
    tex.format = THREE.RGBAFormat;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.wrapR = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    return tex;
  }

  var CLOUD_COMMON_GLSL = [
    'float shellRayDist(float up, float h) {',
    '  const float R = 320.0;',
    '  float s = R * up;',
    '  return sqrt(s * s + 2.0 * R * h + h * h) - s;',
    '}',
    'float hgPhase(float cosTheta, float g) {',
    '  float g2 = g * g;',
    '  float denom = max(0.001, 1.0 + g2 - 2.0 * g * cosTheta);',
    '  return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));',
    '}',
    'float remap(float val, float lo, float hi) {',
    '  return clamp((val - lo) / max(0.0001, hi - lo), 0.0, 1.0);',
    '}',
    'float sampleCloudCov(vec3 p, vec2 wind, out float anvilTop, out float covMacroOut) {',
    '  vec2 wUv = (p.xz + wind) * 0.020;',
    '  vec4 weather = texture(uWeatherTex, wUv);',
    '  vec2 warp = (weather.ba - 0.5) * 0.10;',
    '  vec4 weatherBroken = texture(uWeatherTex, wUv * 1.42 + warp);',
    '  float deckT = clamp(uCloudCover, 0.0, 1.0);',
    '  anvilTop = mix(mix(0.55, 1.0, weather.g), mix(0.82, 1.0, weather.g), deckT);',
    '  float covMacro = weather.r * 0.62 + weatherBroken.g * 0.25 + weatherBroken.b * 0.13;',
    '  covMacroOut = covMacro;',
    '  if (uCloudCover <= -0.999) return 0.0;',
    '  float covLo = uCloudCover >= 0.0 ? mix(0.42, -0.10, uCloudCover) : mix(0.42, 0.78, -uCloudCover);',
    '  float covHi = uCloudCover >= 0.0 ? mix(0.66, 0.22, uCloudCover) : mix(0.66, 1.02, -uCloudCover);',
    '  return smoothstep(covLo, covHi, covMacro);',
    '}',
    'float sampleCloudDensityCov(vec3 p, float hFrac, vec2 wind, bool useDetail, float cov, float anvilTop, float covMacro) {',
    '  if (cov <= 0.003) return 0.0;',
    '  float hNorm = clamp(hFrac / max(0.48, anvilTop), 0.0, 1.0);',
    '  float heightGrad = smoothstep(0.0, 0.26, hNorm) * (1.0 - smoothstep(0.48, 0.98, hNorm));',
    '  if (heightGrad <= 0.003) return 0.0;',
    '  vec3 volUVW = vec3((p.x + wind.x) * 0.044, hFrac * 0.68 + (anvilTop - 0.74) * 0.08, (p.z + wind.y) * 0.044);',
    '  vec4 baseVol = texture(uCloudVol, volUVW);',
    '  float baseShape = mix(baseVol.r, baseVol.g, 0.30) * heightGrad;',
    '  float shaped = remap(baseShape, 1.0 - cov * 0.92, 0.82);',
    '  if (uCloudCover > 0.001) {',
    '    float deckGrad = smoothstep(0.0, 0.14, hNorm) * (1.0 - smoothstep(0.72, 1.0, hNorm));',
    '    float deck = clamp(0.62 + (covMacro - 0.5) * 0.95 + (baseShape - 0.30) * 0.65, 0.34, 1.0) * deckGrad;',
    '    shaped = mix(shaped, max(shaped, deck), clamp(uCloudCover, 0.0, 1.0));',
    '  }',
    '  if (shaped <= 0.003) return 0.0;',
    '  if (!useDetail) return shaped * 0.85;',
    '  vec3 detUVW = vec3((p.x + wind.x) * 0.115, hFrac * 1.15, (p.z + wind.y) * 0.115);',
    '  vec4 detVol = texture(uCloudVol, detUVW);',
    '  vec4 fine2D = texture(uWeatherTex, (p.xz + wind) * 0.16 + vec2(hFrac * 0.08, -hFrac * 0.06));',
    '  float detail = detVol.b * 0.56 + fine2D.b * 0.26 + fine2D.a * 0.18;',
    '  float erodeAmt = mix(0.36, 0.12, shaped) * (uCloudCover >= 0.0 ? mix(1.0, 0.55, uCloudCover) : mix(1.0, 1.35, -uCloudCover));',
    '  float d = remap(shaped, detail * erodeAmt, 1.0);',
    '  return pow(d, 0.78) * 1.18;',
    '}',
  ].join('\n');

  var CACHE_VERT = [
    'out vec2 vCacheUv;',
    'void main() {',
    '  vCacheUv = uv;',
    '  gl_Position = vec4(position.xy, 0.0, 1.0);',
    '}',
  ].join('\n');

  var CACHE_FRAG = [
    'precision highp float;',
    'precision highp sampler3D;',
    'uniform float uTime;',
    'uniform float uCloudCover;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uCamPos;',
    'uniform vec3 uHorizonColor;',
    'uniform vec2 uElevRange;',
    'uniform sampler2D uWeatherTex;',
    'uniform sampler3D uCloudVol;',
    'in vec2 vCacheUv;',
    'out vec4 fragColor;',
    CLOUD_COMMON_GLSL,
    'void main() {',
    '  float az = (vCacheUv.x * 2.0 - 1.0) * 3.14159265;',
    '  float el = mix(uElevRange.x, uElevRange.y, vCacheUv.y);',
    '  float cosEl = cos(el);',
    '  vec3 dir = vec3(sin(az) * cosEl, sin(el), -cos(az) * cosEl);',
    '  if (dir.y <= -0.02) {',
    '    fragColor = vec4(0.0, 0.0, 0.0, 1.0);',
    '    return;',
    '  }',
    '  float up = clamp(dir.y, -1.0, 1.0);',
    '  float sunDot = clamp(dot(dir, uSunDir), -1.0, 1.0);',
    '  float posSunDot = max(sunDot, 0.0);',
    '  float sunsetT = 1.0 - smoothstep(0.18, 0.48, uSunDir.y);',
    '  vec3 dayMist = mix(uHorizonColor * vec3(0.62, 0.74, 0.95), vec3(0.145, 0.285, 0.525), 0.72);',
    '  vec3 sunsetMist = mix(vec3(0.20, 0.14, 0.22), vec3(0.95, 0.29, 0.14), pow(posSunDot, 1.55));',
    '  vec3 horizonMist = mix(dayMist, sunsetMist, sunsetT);',
    '  float horizonBand = exp(-max(up, 0.0) * 6.8);',
    '  float antiSun = clamp(-sunDot, 0.0, 1.0);',
    '  vec3 dayHorizon = mix(dayMist, vec3(0.42, 0.40, 0.36), pow(posSunDot, 4.0) * horizonBand * 0.45);',
    '  dayHorizon = mix(dayHorizon, vec3(0.085, 0.205, 0.435), antiSun * antiSun * 0.45);',
    '  vec3 sunsetHorizon = mix(sunsetMist, vec3(1.18, 0.36, 0.15), pow(posSunDot, 2.8) * horizonBand * 0.65);',
    '  sunsetHorizon = mix(sunsetHorizon, vec3(0.14, 0.14, 0.24), antiSun * antiSun * 0.58);',
    '  vec3 horizonColor = mix(dayHorizon, sunsetHorizon, sunsetT);',
    '  const float R = 320.0;',
    '  const float H_MIN = 4.8;',
    '  const float H_MAX = 12.2;',
    '  float tStart = shellRayDist(up, H_MIN);',
    '  float aerialFade = exp(-max(0.0, tStart - 38.0) * 0.0085) * smoothstep(0.010, 0.055, up);',
    '  aerialFade = mix(aerialFade, max(aerialFade, smoothstep(-0.02, 0.004, up) * 0.99), clamp(uCloudCover, 0.0, 1.0));',
    '  float transmittance = 1.0;',
    '  vec3 cachePremult = vec3(0.0);',
    '  if (aerialFade > 0.015 && uCloudCover > -0.999) {',
    '    vec2 wind = vec2(uTime * 0.11, uTime * 0.032);',
    '    vec3 camOff = uCamPos * 0.18;',
    '    float tEnd = shellRayDist(up, H_MAX);',
    '    float marchSpan = min(tEnd - tStart, 24.0);',
    '    float fineStep = marchSpan / 32.0;',
    '    float coarseStep = fineStep * 2.0;',
    '    float phase = min(0.88, mix(hgPhase(sunDot, 0.68), hgPhase(sunDot, -0.22), 0.30));',
    '    vec3 sunLightCol = mix(vec3(2.42, 2.32, 2.16), vec3(2.45, 0.92, 0.50), sunsetT);',
    '    vec3 skyAmbTop = mix(vec3(0.32, 0.40, 0.52), vec3(0.44, 0.22, 0.26), sunsetT);',
    '    vec3 skyAmbBase = mix(vec3(0.125, 0.165, 0.240), vec3(0.13, 0.105, 0.175), sunsetT);',
    '    float rayJitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);',
    '    vec3 cloudAccum = vec3(0.0);',
    '    float t = tStart + rayJitter * fineStep;',
    '    float tMax = tStart + marchSpan;',
    '    for (int i = 0; i < 40; i++) {',
    '      if (t >= tMax || transmittance < 0.025) break;',
    '      vec3 p = camOff + dir * t;',
    '      float alt = length(vec3(p.x - camOff.x, R + (p.y - camOff.y), p.z - camOff.z)) - R;',
    '      float hFrac = clamp((alt - H_MIN) / (H_MAX - H_MIN), 0.0, 1.0);',
    '      float anvilTop;',
    '      float macroHere;',
    '      float covHere = sampleCloudCov(p, wind, anvilTop, macroHere);',
    '      if (covHere <= 0.003) { t += coarseStep; continue; }',
    '      float stepU = (t - tStart) / max(0.001, marchSpan);',
    '      float d = sampleCloudDensityCov(p, hFrac, wind, true, covHere, anvilTop, macroHere) * smoothstep(0.0, 0.08, stepU);',
    '      if (d <= 0.002) { t += fineStep; continue; }',
    '      float sunTau = 0.0;',
    '      for (int s = 0; s < 3; s++) {',
    '        float st = s == 0 ? 0.60 : (s == 1 ? 1.65 : 3.25);',
    '        vec3 sp = p + uSunDir * st;',
    '        float sAlt = length(vec3(sp.x - camOff.x, R + (sp.y - camOff.y), sp.z - camOff.z)) - R;',
    '        float sFrac = clamp((sAlt - H_MIN) / (H_MAX - H_MIN), 0.0, 1.0);',
    '        float wStep = s == 0 ? 0.90 : (s == 1 ? 1.35 : 1.85);',
    '        sunTau += sampleCloudDensityCov(sp, sFrac, wind, false, covHere, anvilTop, macroHere) * wStep;',
    '      }',
    '      float beer = exp(-sunTau * 2.45);',
    '      float multiScatter = max(beer, 0.17 * exp(-sunTau * 0.45));',
    '      float powder = 1.0 - 0.54 * exp(-d * 3.8);',
    '      float scatterTerm = multiScatter * powder;',
    '      float topLit = mix(0.42, 1.15, smoothstep(0.06, 0.72, hFrac));',
    '      vec3 directCol = sunLightCol * (scatterTerm * 0.76 + beer * powder * phase * 0.88) * topLit;',
    '      float heightAO = mix(0.78, 1.0, smoothstep(0.05, 0.60, hFrac));',
    '      vec3 ambientCol = mix(skyAmbBase, skyAmbTop, smoothstep(0.08, 0.78, hFrac)) * heightAO * mix(1.0, 0.85, clamp(uCloudCover, 0.0, 1.0));',
    '      vec3 sampleCol = directCol + ambientCol;',
    '      sampleCol *= mix(1.0, 0.55 + 0.80 * macroHere, clamp(uCloudCover, 0.0, 1.0));',
    '      float stepTrans = exp(-d * fineStep * 0.88);',
    '      cloudAccum += transmittance * sampleCol * (1.0 - stepTrans);',
    '      transmittance *= stepTrans;',
    '      t += fineStep;',
    '    }',
    '    if (transmittance < 0.998) {',
    '      float cloudWeight = (1.0 - transmittance) * aerialFade;',
    '      vec3 finalCloudCol = cloudAccum / max(1.0 - transmittance, 0.0001);',
    '      vec3 hazeBlend = mix(horizonColor, finalCloudCol, mix(mix(0.44, 0.90, clamp(uCloudCover, 0.0, 1.0)), 1.0, smoothstep(0.012, 0.14, up)));',
    '      cachePremult = hazeBlend * cloudWeight;',
    '      transmittance = 1.0 - cloudWeight;',
    '    }',
    '  }',
    '  fragColor = vec4(cachePremult, transmittance);',
    '}',
  ].join('\n');

  var COMP_VERT = [
    'out vec3 vWorldDir;',
    'void main() {',
    '  vWorldDir = position;',
    '  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '  gl_Position = vec4(p.xy, p.w - 0.0001, p.w);',
    '}',
  ].join('\n');

  var COMP_FRAG = [
    'precision highp float;',
    'precision highp sampler3D;',
    'uniform float uTime;',
    'uniform float uCloudCover;',
    'uniform float uExposureScale;',
    'uniform float uUseCache;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uCamDir;',
    'uniform vec3 uHorizonColor;',
    'uniform vec2 uElevRange;',
    'uniform vec2 uDrift;',
    'uniform vec3 uCamDelta;',
    'uniform sampler2D uWeatherTex;',
    'uniform sampler3D uCloudVol;',
    'uniform sampler2D uSkyTexA;',
    'in vec3 vWorldDir;',
    'out vec4 fragColor;',
    CLOUD_COMMON_GLSL,
    'void main() {',
    '  vec3 dir = normalize(vWorldDir);',
    '  float up = clamp(dir.y, -1.0, 1.0);',
    '  float sunDot = clamp(dot(dir, uSunDir), -1.0, 1.0);',
    '  float posSunDot = max(sunDot, 0.0);',
    '  float sunsetT = 1.0 - smoothstep(0.18, 0.48, uSunDir.y);',
    '  vec3 zenithColor = mix(vec3(0.020, 0.085, 0.240), vec3(0.032, 0.042, 0.108), sunsetT);',
    '  vec3 midSkyColor = mix(vec3(0.030, 0.120, 0.305), vec3(0.185, 0.078, 0.135), sunsetT);',
    '  vec3 lowSkyColor = mix(vec3(0.052, 0.160, 0.372), vec3(0.46, 0.145, 0.115), sunsetT);',
    '  vec3 sunWarmHaze = mix(vec3(1.06, 1.00, 0.90), vec3(1.18, 0.48, 0.28), sunsetT);',
    '  vec3 dayMist = mix(uHorizonColor * vec3(0.62, 0.74, 0.95), vec3(0.145, 0.285, 0.525), 0.72);',
    '  vec3 sunsetMist = mix(vec3(0.20, 0.14, 0.22), vec3(0.95, 0.29, 0.14), pow(posSunDot, 1.55));',
    '  vec3 horizonMist = mix(dayMist, sunsetMist, sunsetT);',
    '  float horizonBand = exp(-max(up, 0.0) * 6.8);',
    '  float antiSun = clamp(-sunDot, 0.0, 1.0);',
    '  vec3 dayHorizon = mix(dayMist, vec3(0.42, 0.40, 0.36), pow(posSunDot, 4.0) * horizonBand * 0.45);',
    '  dayHorizon = mix(dayHorizon, vec3(0.085, 0.205, 0.435), antiSun * antiSun * 0.45);',
    '  vec3 sunsetHorizon = mix(sunsetMist, vec3(1.18, 0.36, 0.15), pow(posSunDot, 2.8) * horizonBand * 0.65);',
    '  sunsetHorizon = mix(sunsetHorizon, vec3(0.14, 0.14, 0.24), antiSun * antiSun * 0.58);',
    '  vec3 horizonColor = mix(dayHorizon, sunsetHorizon, sunsetT);',
    '  vec3 groundColor = mix(vec3(0.055, 0.075, 0.085), vec3(0.085, 0.052, 0.055), sunsetT);',
    '  vec3 skyCol;',
    '  if (up >= 0.0) {',
    '    skyCol = mix(horizonColor, lowSkyColor, smoothstep(0.0, 0.11, up));',
    '    skyCol = mix(skyCol, midSkyColor, smoothstep(0.08, 0.34, up));',
    '    skyCol = mix(skyCol, zenithColor, smoothstep(0.30, 0.85, up));',
    '    skyCol *= 0.94 + 0.09 * sunDot * sunDot;',
    '    skyCol = mix(skyCol, skyCol * mix(vec3(1.08, 1.02, 0.93), vec3(1.24, 0.68, 0.48), sunsetT), pow(posSunDot, 2.6) * horizonBand * 0.48);',
    '    skyCol = mix(skyCol, skyCol * mix(vec3(0.86, 0.95, 1.08), vec3(0.88, 0.86, 1.02), sunsetT), antiSun * antiSun * 0.38);',
    '  } else {',
    '    skyCol = mix(horizonMist, groundColor, smoothstep(0.0, -0.25, up));',
    '  }',
    '  vec3 sunDisc = vec3(0.0);',
    '  if (sunDot > 0.35) {',
    '    float mieBroad = pow(posSunDot, 6.0) * mix(0.015, 0.038, sunsetT);',
    '    float mieMed = pow(posSunDot, 28.0) * mix(0.042, 0.082, sunsetT);',
    '    float mieNear = pow(posSunDot, 200.0) * mix(0.110, 0.145, sunsetT);',
    '    float mieCore = pow(posSunDot, 720.0) * mix(0.095, 0.130, sunsetT);',
    '    skyCol += sunWarmHaze * (mieBroad + mieMed + mieNear + mieCore);',
    '    float sunAng = sqrt(max(0.0, 2.0 * (1.0 - sunDot)));',
    '    if (sunAng < 0.22) {',
    '      float discPlateau = (1.0 - smoothstep(0.024, 0.046, sunAng)) * 2.1;',
    '      float bloomPeak = exp(-pow(sunAng / 0.022, 2.0)) * 4.2;',
    '      float bloomShoulder = exp(-pow(sunAng / 0.052, 2.0)) * 0.85;',
    '      float bloomSkirt = exp(-sunAng / 0.085) * 0.14 * (1.0 - smoothstep(0.11, 0.18, sunAng));',
    '      vec3 sunTint = mix(vec3(1.0, 0.992, 0.968), vec3(1.0, 0.78, 0.54), sunsetT);',
    '      sunDisc = sunTint * (discPlateau + bloomPeak + bloomShoulder + bloomSkirt);',
    '    }',
    '  }',
    '  float transmittance = 1.0;',
    '  if (up > 0.010) {',
    '    float tCirrus = shellRayDist(up, 18.0);',
    '    vec2 cirUv = dir.xz * tCirrus * 0.012 + vec2(uTime * 0.0012, uTime * 0.0004);',
    '    vec4 cir1 = texture(uWeatherTex, cirUv * 1.25);',
    '    vec4 cir2 = texture(uWeatherTex, cirUv * 2.15 + (cir1.rg - 0.5) * 0.12);',
    '    float cirMask = smoothstep(0.58, 0.86, cir1.b * 0.55 + cir2.a * 0.45) * smoothstep(0.06, 0.30, up) * exp(-tCirrus * 0.008) * smoothstep(-1.0, -0.25, uCloudCover);',
    '    vec3 cirCol = mix(vec3(0.95, 0.99, 1.08), vec3(1.02, 0.38, 0.30), sunsetT);',
    '    skyCol = mix(skyCol, cirCol, cirMask * mix(0.12, 0.28, sunsetT));',
    '  }',
    '  if (up > -0.02) {',
    '    if (uUseCache > 0.5) {',
    '      vec3 shellP = dir * shellRayDist(up, 7.4);',
    '      vec3 sdir = normalize(shellP + uCamDelta - vec3(uDrift.x, 0.0, uDrift.y));',
    '      float az = atan(sdir.x, -sdir.z);',
    '      vec2 domeUv = vec2(az / 6.28318531 + 0.5, clamp((asin(clamp(sdir.y, -1.0, 1.0)) - uElevRange.x) / (uElevRange.y - uElevRange.x), 0.001, 0.999));',
    '      vec4 cache = texture(uSkyTexA, domeUv);',
    '      transmittance = clamp(cache.a, 0.0, 1.0);',
    '      skyCol = skyCol * transmittance + cache.rgb;',
    '    } else {',
    '      float aerialFade = exp(-max(0.0, shellRayDist(up, 4.8) - 38.0) * 0.0085) * smoothstep(0.010, 0.055, up);',
    '      if (aerialFade > 0.02 && uCloudCover > -0.999) {',
    '        vec2 wind = vec2(uTime * 0.11, uTime * 0.032);',
    '        float tMid = shellRayDist(up, 7.2);',
    '        vec3 pRefl = cameraPosition * 0.05 + dir * tMid;',
    '        float anvilTop; float macroHere;',
    '        float cov = sampleCloudCov(pRefl, wind, anvilTop, macroHere);',
    '        float dFast = sampleCloudDensityCov(pRefl, 0.44, wind, true, cov, anvilTop, macroHere);',
    '        float covW = clamp(dFast * 1.45, 0.0, 1.0) * aerialFade * 0.90;',
    '        vec3 fastBase = mix(vec3(0.20, 0.27, 0.38), vec3(0.16, 0.11, 0.19), sunsetT);',
    '        vec3 fastTop = mix(vec3(1.45, 1.41, 1.34), vec3(1.68, 0.68, 0.38), sunsetT);',
    '        vec3 fastCol = mix(fastBase, fastTop, clamp(dFast * 1.15, 0.0, 1.0));',
    '        skyCol = mix(skyCol, fastCol, covW);',
    '        transmittance = 1.0 - covW;',
    '      }',
    '    }',
    '  }',
    '  float aurFloor = mix(0.30, 0.05, clamp(uCloudCover, 0.0, 1.0));',
    '  float sunVis = aurFloor + (1.0 - aurFloor) * transmittance;',
    '  if (sunDot > 0.86) {',
    '    float ang = sqrt(max(0.0, 2.0 * (1.0 - sunDot)));',
    '    float aurWin = 1.0 - smoothstep(0.34, 0.52, ang);',
    '    float aurTight = exp(-pow(ang / 0.062, 2.0)) * mix(0.45, 0.58, sunsetT);',
    '    float aurMid = exp(-pow(ang / 0.135, 2.0)) * mix(0.12, 0.18, sunsetT);',
    '    float aurWide = exp(-ang / 0.19) * mix(0.032, 0.055, sunsetT);',
    '    vec3 aurTCol = mix(vec3(1.07, 1.01, 0.92), vec3(1.18, 0.56, 0.34), sunsetT);',
    '    vec3 aurMCol = mix(vec3(1.02, 1.00, 0.96), vec3(1.06, 0.44, 0.34), sunsetT);',
    '    vec3 aurWCol = mix(vec3(0.94, 0.97, 1.04), vec3(0.92, 0.36, 0.40), sunsetT);',
    '    skyCol += (aurTCol * aurTight + aurMCol * aurMid + aurWCol * aurWide) * aurWin * sunVis;',
    '    vec3 upAxis = abs(uSunDir.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);',
    '    vec3 t1 = normalize(cross(uSunDir, upAxis));',
    '    vec3 t2 = cross(uSunDir, t1);',
    '    float phi = atan(dot(dir, t2), dot(dir, t1)) + 0.42;',
    '    phi += 0.12 * sin(phi * 3.0 + 1.7) + 0.06 * sin(phi * 5.0 - 0.6);',
    '    float arc = max(ang, 0.030);',
    '    float sector = 6.28318531 / 10.0;',
    '    float rayIdx = floor(phi / sector + 0.5);',
    '    float dPhi = abs(phi - rayIdx * sector);',
    '    float rayId = mod(rayIdx, 10.0);',
    '    float rndA = fract(sin(rayId * 127.1) * 43758.5453);',
    '    float rndB = fract(sin(rayId * 311.7) * 12543.1234);',
    '    float rayLen = mix(0.08, 0.25, rndA * rndA);',
    '    float rayAmp = mix(0.08, 0.36, pow(rndB, 1.5)) * mix(1.0, 1.15, sunsetT);',
    '    float rayW = mix(0.007, 0.013, rndA);',
    '    float rayCore = exp(-pow(dPhi * arc / rayW, 2.0));',
    '    float raySkirt = exp(-pow(dPhi * arc / (rayW * 2.4), 2.0)) * 0.28;',
    '    float rays = (rayCore + raySkirt) * exp(-ang / rayLen) * rayAmp;',
    '    rays *= smoothstep(0.015, 0.055, ang) * (1.0 - smoothstep(0.28, 0.46, ang));',
    '    vec3 rayCol = mix(vec3(1.0, 0.99, 0.96), vec3(1.0, 0.68, 0.46), sunsetT);',
    '    skyCol += rayCol * rays * sunVis;',
    '  }',
    '  skyCol += sunDisc * transmittance;',
    '  float sunCam = dot(uSunDir, uCamDir);',
    '  if (sunCam > 0.30) {',
    '    float gv = smoothstep(0.30, 0.80, sunCam) * sunVis;',
    '    vec3 axis = uCamDir - uSunDir;',
    '    vec3 g1 = normalize(uCamDir + axis * 0.55);',
    '    vec3 g2 = normalize(uCamDir + axis * 1.15);',
    '    vec3 g3 = normalize(uCamDir + axis * 1.75);',
    '    vec3 g4 = normalize(uCamDir + axis * 2.35);',
    '    float a1 = sqrt(max(0.0, 2.0 * (1.0 - dot(dir, g1))));',
    '    float a2 = sqrt(max(0.0, 2.0 * (1.0 - dot(dir, g2))));',
    '    float a3 = sqrt(max(0.0, 2.0 * (1.0 - dot(dir, g3))));',
    '    float a4 = sqrt(max(0.0, 2.0 * (1.0 - dot(dir, g4))));',
    '    float orb1 = exp(-pow((a1 - 0.150) / 0.060, 2.0)) * 0.42 + exp(-pow(a1 / 0.170, 2.0)) * 0.38;',
    '    float orb2 = exp(-pow((a2 - 0.110) / 0.048, 2.0)) * 0.42 + exp(-pow(a2 / 0.130, 2.0)) * 0.38;',
    '    float orb3 = exp(-pow((a3 - 0.180) / 0.070, 2.0)) * 0.42 + exp(-pow(a3 / 0.200, 2.0)) * 0.38;',
    '    float orb4 = exp(-pow((a4 - 0.090) / 0.040, 2.0)) * 0.42 + exp(-pow(a4 / 0.105, 2.0)) * 0.38;',
    '    skyCol += gv * (vec3(0.62, 0.28, 0.42) * 0.085 * orb1 + vec3(0.22, 0.52, 0.58) * 0.075 * orb2 + vec3(0.42, 0.28, 0.62) * 0.065 * orb3 + vec3(0.58, 0.42, 0.24) * 0.045 * orb4);',
    '  }',
    '  // Sub-LSB dither to prevent 8-bit sky gradient banding',
    '  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.002;',
    '  fragColor = vec4(max(skyCol * uExposureScale + dither, 0.0), 1.0);',
    '}',
  ].join('\n');

  function install() {
    var api = window.__SHOWCASE__;
    if (!api || !api.ready || !api.graphics || !api.scene || !api.camera || !api.THREE) {
      return false;
    }
    var g = api.graphics;
    var THREE = api.THREE;
    var scene = api.scene;
    var camera = api.camera;
    var renderer = g.renderer;
    if (!renderer || g.__skyMeadowSkyInstalled) return true;
    g.__skyMeadowSkyInstalled = true;

    try {
      var weatherTex = buildWeatherTex(THREE);
      var cloudVol = buildCloudVol(THREE);
      var horizonColor = new THREE.Color('#c86056');
      var elevMin = -0.03;
      var elevMax = Math.PI * 0.5;
      var elevRange = new THREE.Vector2(elevMin, elevMax);
      var camDir = new THREE.Vector3(0, 0, -1);
      // Cinematic crimson golden-hour sunset: low Meadow sun left of the Chicago skyline
      var SUNSET_DIR = new THREE.Vector3(-0.79, 0.18, -0.58).normalize();
      var DAY_DIR = g.sunDir ? g.sunDir.clone().normalize() : new THREE.Vector3(-0.42, 0.62, 0.66).normalize();
      var sunDir = SUNSET_DIR.clone();
      var fogDayColor = new THREE.Color(0x8bb2da);
      var fogSunsetColor = new THREE.Color(0x9b7274);
      var sunDayColor = new THREE.Color(0xffe9cc);
      var sunSunsetColor = new THREE.Color(0xff8f5c);
      var hemiDaySky = new THREE.Color(0xe6dccd);
      var hemiSunsetSky = new THREE.Color(0x9fb8d8);
      var hemiDayGround = new THREE.Color(0x8a7258);
      var hemiSunsetGround = new THREE.Color(0x4a4854);
      var startTimeMs = performance.now();

      function applyAtmosphereForSun() {
        var t = 1 - Math.max(0, Math.min(1, (sunDir.y - 0.18) / (0.48 - 0.18)));
        t = t * t * (3 - 2 * t);
        if (g.sun) {
          if (g.sun.color) g.sun.color.copy(sunDayColor).lerp(sunSunsetColor, t);
          g.sun.intensity = 8.5 - 0.7 * t;
        }
        if (g.hemi) {
          if (g.hemi.color) g.hemi.color.copy(hemiDaySky).lerp(hemiSunsetSky, t);
          if (g.hemi.groundColor) g.hemi.groundColor.copy(hemiDayGround).lerp(hemiSunsetGround, t);
          g.hemi.intensity = 0.25 + 0.37 * t;
        }
        if (scene.fog && scene.fog.color) {
          scene.fog.color.copy(fogDayColor).lerp(fogSunsetColor, t);
        }
      }

      if (g.sunDir) {
        g.sunDir.copy(sunDir);
        if (g.renderer && g.renderer.shadowMap) g.renderer.shadowMap.needsUpdate = true;
      }
      applyAtmosphereForSun();

      var useCache = !g.softwareGl && typeof THREE.WebGLRenderTarget === 'function';
      var cacheW = 768;
      var cacheH = 192;
      var rtType = THREE.HalfFloatType && renderer.capabilities && renderer.capabilities.isWebGL2
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType;
      var rtA = null;
      var rtB = null;
      var cacheScene = null;
      var cacheCam = null;
      var cacheMat = null;
      var cacheSlices = 20;
      var cacheSliceIdx = 0;
      var displayEpochT = 0;
      var buildEpochT = 0;
      var displayCamPos = camera.position.clone();
      var buildCamPos = camera.position.clone();
      var driftVec = new THREE.Vector2();
      var camDelta = new THREE.Vector3();

      if (useCache) {
        try {
          rtA = new THREE.WebGLRenderTarget(cacheW, cacheH, {
            type: rtType,
            format: THREE.RGBAFormat,
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            depthBuffer: false,
            stencilBuffer: false,
            wrapS: THREE.RepeatWrapping,
            wrapT: THREE.ClampToEdgeWrapping,
          });
          rtB = rtA.clone();
          cacheMat = new THREE.ShaderMaterial({
            glslVersion: THREE.GLSL3,
            uniforms: {
              uTime: { value: 0 },
              uCloudCover: { value: -0.08 },
              uSunDir: { value: sunDir.clone() },
              uCamPos: { value: camera.position.clone() },
              uHorizonColor: { value: horizonColor.clone() },
              uElevRange: { value: elevRange.clone() },
              uWeatherTex: { value: weatherTex },
              uCloudVol: { value: cloudVol },
            },
            vertexShader: CACHE_VERT,
            fragmentShader: CACHE_FRAG,
            depthTest: false,
            depthWrite: false,
            fog: false,
          });
          cacheScene = new THREE.Scene();
          var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cacheMat);
          quad.frustumCulled = false;
          cacheScene.add(quad);
          cacheCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        } catch (err) {
          useCache = false;
          if (window.console && console.warn) {
            console.warn('[MeadowSky] Cloud cache unavailable, using fast direct mode:', err);
          }
        }
      }

      function renderFullCache(tSec) {
        if (!useCache || !rtA || !cacheMat) return;
        var prevRT = renderer.getRenderTarget();
        var prevAutoClear = renderer.autoClear;
        var prevScissor = renderer.getScissorTest();
        try {
          cacheMat.uniforms.uTime.value = tSec;
          cacheMat.uniforms.uSunDir.value.copy(sunDir);
          cacheMat.uniforms.uCamPos.value.copy(camera.position);
          renderer.autoClear = false;
          renderer.setScissorTest(false);
          renderer.setRenderTarget(rtA);
          renderer.render(cacheScene, cacheCam);
          displayEpochT = tSec;
          buildEpochT = tSec;
          displayCamPos.copy(camera.position);
          buildCamPos.copy(camera.position);
          cacheSliceIdx = 0;
          if (compMat) compMat.uniforms.uSkyTexA.value = rtA.texture;
        } catch (err) {
          useCache = false;
          if (compMat) compMat.uniforms.uUseCache.value = 0;
          if (window.console && console.warn) {
            console.warn('[MeadowSky] Full cache bake failed, falling back:', err);
          }
        } finally {
          renderer.setScissorTest(prevScissor);
          renderer.autoClear = prevAutoClear;
          renderer.setRenderTarget(prevRT);
        }
      }

      function stepCacheSlice(tSec) {
        if (!useCache || !rtB || !cacheMat) return;
        var prevRT = renderer.getRenderTarget();
        var prevAutoClear = renderer.autoClear;
        var prevScissor = renderer.getScissorTest();
        var sw = Math.ceil(cacheW / cacheSlices);
        var x0 = cacheSliceIdx * sw;
        var w = Math.min(sw, cacheW - x0);
        try {
          if (cacheSliceIdx === 0) {
            buildEpochT = tSec + 0.5;
            buildCamPos.copy(camera.position);
          }
          cacheMat.uniforms.uTime.value = buildEpochT;
          cacheMat.uniforms.uSunDir.value.copy(sunDir);
          cacheMat.uniforms.uCamPos.value.copy(buildCamPos);
          renderer.autoClear = false;
          renderer.setRenderTarget(rtB);
          renderer.setScissorTest(true);
          renderer.setScissor(x0, 0, w, cacheH);
          renderer.render(cacheScene, cacheCam);
          cacheSliceIdx++;
          if (cacheSliceIdx >= cacheSlices) {
            cacheSliceIdx = 0;
            var tmp = rtA;
            rtA = rtB;
            rtB = tmp;
            displayEpochT = buildEpochT;
            displayCamPos.copy(buildCamPos);
            if (compMat) compMat.uniforms.uSkyTexA.value = rtA.texture;
          }
        } catch (err) {
          useCache = false;
          if (compMat) compMat.uniforms.uUseCache.value = 0;
        } finally {
          renderer.setScissorTest(prevScissor);
          renderer.autoClear = prevAutoClear;
          renderer.setRenderTarget(prevRT);
        }
      }

      var exposureScale = 1.08 / Math.max(renderer.toneMappingExposure || 0.74, 0.35);
      var compMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: {
          uTime: { value: 0 },
          uCloudCover: { value: -0.08 },
          uExposureScale: { value: exposureScale },
          uUseCache: { value: useCache ? 1 : 0 },
          uSunDir: { value: sunDir.clone() },
          uCamDir: { value: camDir.clone() },
          uHorizonColor: { value: horizonColor.clone() },
          uElevRange: { value: elevRange.clone() },
          uDrift: { value: driftVec },
          uCamDelta: { value: camDelta },
          uWeatherTex: { value: weatherTex },
          uCloudVol: { value: cloudVol },
          uSkyTexA: { value: rtA ? rtA.texture : weatherTex },
        },
        vertexShader: COMP_VERT,
        fragmentShader: COMP_FRAG,
        side: THREE.BackSide,
        depthTest: true,
        depthWrite: false,
        depthFunc: THREE.LessEqualDepth,
        fog: false,
      });

      var meadowMesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), compMat);
      meadowMesh.name = 'MeadowVolumetricSky';
      meadowMesh.frustumCulled = false;
      meadowMesh.renderOrder = -10;
      meadowMesh.userData.system = true;
      meadowMesh.position.copy(camera.position);
      scene.add(meadowMesh);

      // Move City's legacy sky & flat clouds off all active camera/reflection layers
      if (g.sky && g.sky.layers) g.sky.layers.set(31);
      if (g.clouds && g.clouds.layers) g.clouds.layers.set(31);

      // Bake initial volumetric cloud dome once immediately
      var t0 = (performance.now() - startTimeMs) * 0.001;
      renderFullCache(t0);

      function syncFrame() {
        var tSec = (performance.now() - startTimeMs) * 0.001;
        if (g.sunDir) sunDir.copy(g.sunDir).normalize();
        camera.getWorldDirection(camDir);
        meadowMesh.visible = !!g.skyOn;
        meadowMesh.position.copy(camera.position);
        compMat.uniforms.uTime.value = tSec;
        compMat.uniforms.uSunDir.value.copy(sunDir);
        compMat.uniforms.uCamDir.value.copy(camDir);
        compMat.uniforms.uExposureScale.value =
          1.08 / Math.max(renderer.toneMappingExposure || 0.74, 0.35);
        if (useCache) {
          stepCacheSlice(tSec);
          var dt = tSec - displayEpochT;
          driftVec.set(dt * 0.11, dt * 0.032);
          camDelta.subVectors(camera.position, displayCamPos).multiplyScalar(0.18);
        }
        applyAtmosphereForSun();
      }

      if (typeof g.render === 'function' && !g.__skyMeadowRenderWrapped) {
        g.__skyMeadowRenderWrapped = true;
        var origRender = g.render.bind(g);
        g.render = function () {
          syncFrame();
          return origRender();
        };
      }

      if (typeof g.setSunDirection === 'function' && !g.__skyMeadowSunWrapped) {
        g.__skyMeadowSunWrapped = true;
        var origSetSun = g.setSunDirection.bind(g);
        g.setSunDirection = function (dir) {
          var res = origSetSun(dir);
          if (g.sunDir) sunDir.copy(g.sunDir).normalize();
          compMat.uniforms.uSunDir.value.copy(sunDir);
          applyAtmosphereForSun();
          renderFullCache((performance.now() - startTimeMs) * 0.001);
          window.__SKY_RF_DIRTY__ = true;
          return res;
        };
      }

      window.__SKY_MEADOW_SKY__ = {
        active: true,
        mesh: meadowMesh,
        setSunset: function (enabled) {
          var target = enabled ? SUNSET_DIR : DAY_DIR;
          if (typeof g.setSunDirection === 'function') {
            g.setSunDirection(target);
          } else {
            sunDir.copy(target).normalize();
            applyAtmosphereForSun();
            renderFullCache((performance.now() - startTimeMs) * 0.001);
          }
          if (window.__SKY_WORLD_REFLECTIONS__ && typeof window.__SKY_WORLD_REFLECTIONS__.bake === 'function') {
            window.__SKY_WORLD_REFLECTIONS__.bake();
          }
          window.__SKY_RF_DIRTY__ = true;
        },
        setCloudCover: function (v) {
          var clamped = Math.max(-1, Math.min(1, Number(v) || 0));
          compMat.uniforms.uCloudCover.value = clamped;
          if (cacheMat) cacheMat.uniforms.uCloudCover.value = clamped;
          renderFullCache((performance.now() - startTimeMs) * 0.001);
          if (window.__SKY_WORLD_REFLECTIONS__ && typeof window.__SKY_WORLD_REFLECTIONS__.bake === 'function') {
            window.__SKY_WORLD_REFLECTIONS__.bake();
          }
          window.__SKY_RF_DIRTY__ = true;
        },
        rebake: function () {
          renderFullCache((performance.now() - startTimeMs) * 0.001);
        },
      };

      // Refresh live world reflection cubemap so PBR buildings, Willis Tower, cars & wet road reflect the Meadow sky
      if (window.__SKY_WORLD_REFLECTIONS__ && typeof window.__SKY_WORLD_REFLECTIONS__.bake === 'function') {
        window.__SKY_WORLD_REFLECTIONS__.bake();
      }
      window.__SKY_RF_DIRTY__ = true;

      if (window.console && console.info) {
        console.info('[MeadowSky] Imported Meadow volumetric sky into City (cache=' + useCache + ')');
      }
      return true;
    } catch (err) {
      if (g.sky && g.sky.layers) g.sky.layers.set(0);
      if (g.clouds && g.clouds.layers) g.clouds.layers.set(0);
      if (window.console && console.warn) {
        console.warn('[MeadowSky] Init failed, keeping legacy City sky:', err);
      }
      return true;
    }
  }

  var poll = setInterval(function () {
    if (install()) clearInterval(poll);
  }, 50);
})();
