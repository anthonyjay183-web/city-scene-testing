(function () {
  'use strict';

  if (window.__SKY_CITY_BENCH__) return;

  var flags = {
    sky: false,
    clouds: false,
    fog: false,
    reflections: false,
    shadow: false,
    shadowFreeze: false,
    softShadows: false,
    post: false,
    gtao: false,
    bloom: false,
    grade: false,
    aa: false,
    ground: false,
    vehicles: false,
    trees: false,
    furniture: false,
    walls: false,
    skyline: false,
    ui: false,
  };

  var TOGGLES = [
    { id: 'sky', key: '1', label: 'Sky dome' },
    { id: 'clouds', key: '2', label: 'Clouds' },
    { id: 'fog', key: '3', label: 'Fog' },
    { id: 'reflections', key: '4', label: 'Wet reflections' },
    { id: 'shadow', key: '5', label: 'Shadow pass' },
    { id: 'softShadows', key: '6', label: 'Soft shadows' },
    { id: 'shadowFreeze', key: null, label: 'Shadow re-render' },
    { id: 'post', key: '7', label: 'Post FX (all)' },
    { id: 'gtao', key: '8', label: 'GTAO' },
    { id: 'bloom', key: '9', label: 'Bloom' },
    { id: 'grade', key: '0', label: 'Grade/sharpen' },
    { id: 'aa', key: null, label: 'AA (SMAA/FXAA)' },
    { id: 'ground', key: null, label: 'Ground & Roads' },
    { id: 'vehicles', key: null, label: 'Vehicles & Traffic' },
    { id: 'trees', key: null, label: 'Trees' },
    { id: 'furniture', key: null, label: 'Street Furniture' },
    { id: 'walls', key: null, label: 'Street Walls' },
    { id: 'skyline', key: null, label: 'Skyline' },
    { id: 'ui', key: null, label: 'Editor UI' },
  ];

  var GROUP_MAP = {
    ground: 'Ground & Roads',
    vehicles: 'Vehicles',
    trees: 'Trees',
    furniture: 'Street Furniture',
    walls: 'Street Walls',
    skyline: 'Skyline',
  };

  var PHASES = [
    { id: 'baseline', label: 'Baseline (everything on)', settleMs: 1400, measureMs: 2200 },
    { id: 'post', label: 'Post FX off (whole EffectComposer)', settleMs: 900, measureMs: 1800 },
    { id: 'gtao', label: 'GTAO (ambient occlusion) off', settleMs: 900, measureMs: 1800 },
    { id: 'bloom', label: 'Bloom off', settleMs: 800, measureMs: 1600 },
    { id: 'grade', label: 'Color grade / sharpen off', settleMs: 800, measureMs: 1600 },
    { id: 'aa', label: 'AA (SMAA / FXAA) off', settleMs: 800, measureMs: 1600 },
    { id: 'reflections', label: 'Wet-road planar reflections off', settleMs: 1000, measureMs: 1800 },
    { id: 'shadow', label: 'Shadow pass off (full shadow map)', settleMs: 1400, measureMs: 2000 },
    { id: 'shadowFreeze', label: 'Shadow re-render off (keep cached)', settleMs: 800, measureMs: 1600 },
    { id: 'softShadows', label: 'Soft shadows off (hard PCF)', settleMs: 1000, measureMs: 1600 },
    { id: 'sky', label: 'Sky dome off', settleMs: 800, measureMs: 1600 },
    { id: 'clouds', label: 'Clouds dome off', settleMs: 800, measureMs: 1600 },
    { id: 'fog', label: 'Fog off', settleMs: 800, measureMs: 1500 },
    { id: 'vehicles', label: 'Vehicles & instanced traffic off', settleMs: 800, measureMs: 1600 },
    { id: 'trees', label: 'Trees off', settleMs: 800, measureMs: 1600 },
    { id: 'furniture', label: 'Street furniture off', settleMs: 800, measureMs: 1600 },
    { id: 'walls', label: 'Street walls off', settleMs: 800, measureMs: 1600 },
    { id: 'skyline', label: 'Skyline buildings off', settleMs: 800, measureMs: 1600 },
    { id: 'ground', label: 'Ground & roads off', settleMs: 800, measureMs: 1600 },
    { id: 'ui', label: 'Editor UI overlays off', settleMs: 700, measureMs: 1500 },
  ];

  // Runtime stats & wrappers
  var installed = false;
  var origRender = null;
  var origFitShadow = null;
  var origFog = null;
  var origShadowEnabled = true;
  var origSunCastShadow = true;
  var origSoftShadows = true;
  var origPostOn = true;
  var origReflectionsOn = true;
  var origSkyOn = true;
  var origSkyVisible = true;
  var origCloudsMatVisible = true;
  var lastQuality = null;
  var uiHiddenEls = [];
  var passDefaults = {};
  var prevFrameAt = 0;
  var frameSamples = [];
  var timing = {
    fps: 0,
    frameMs: 0,
    cpuMs: 0,
    gpuMs: null,
    gpuSeq: 0,
    calls: 0,
    tris: 0,
    programs: 0,
    geometries: 0,
    textures: 0,
    lastError: '',
  };

  var contextLost = false;
  var blackNoticeEl = null;
  var probeState = null; // { reason, step, timer, pending, origFlags }
  var probeTimer = null;
  var probeSamples = new Uint8Array(4);
  var PROBE_STEPS = [
    { id: 'baseline', label: 'initial frame' },
    { id: 'aa', label: 'AA (SMAA/FXAA)' },
    { id: 'grade', label: 'Grade / 3D LUT' },
    { id: 'bloom', label: 'Bloom' },
    { id: 'gtao', label: 'GTAO' },
    { id: 'reflections', label: 'Wet reflections' },
    { id: 'post', label: 'Post FX (EffectComposer)' },
    { id: 'direct', label: 'Direct WebGL render + sky' },
  ];

  function hideBlackNotice() {
    if (blackNoticeEl && blackNoticeEl.parentNode) {
      blackNoticeEl.style.display = 'none';
    }
  }

  function showBlackNotice(msg, detail) {
    if (!document.body) return;
    if (!blackNoticeEl) {
      blackNoticeEl = document.createElement('div');
      blackNoticeEl.id = 'sky-city-black-notice';
      blackNoticeEl.style.cssText =
        'position:fixed;left:50%;top:52px;transform:translateX(-50%);z-index:100000;' +
        'max-width:min(94vw,680px);background:rgba(30,10,12,0.95);color:#fecaca;' +
        'border:1px solid rgba(248,113,113,0.7);border-radius:8px;padding:8px 12px;' +
        'font:11.5px/1.4 ui-monospace,Menlo,Consolas,monospace;display:none;' +
        'box-shadow:0 10px 28px rgba(0,0,0,0.6)';
      document.body.appendChild(blackNoticeEl);
    }
    blackNoticeEl.innerHTML = '';
    var txt = document.createElement('div');
    txt.style.whiteSpace = 'pre-wrap';
    txt.textContent = msg + (detail ? '\n' + detail : '');
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;margin-top:6px';
    var openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.textContent = 'Open Bench';
    openBtn.style.cssText = 'background:#3b1515;color:#fecaca;border:1px solid rgba(248,113,113,0.55);border-radius:5px;padding:3px 8px;font:600 10.5px ui-monospace,Menlo,Consolas,monospace;cursor:pointer';
    openBtn.addEventListener('click', function () { setOpen(true); });
    var dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.textContent = 'Dismiss';
    dismissBtn.style.cssText = 'background:#1f2937;color:#e5e7eb;border:1px solid rgba(255,255,255,0.25);border-radius:5px;padding:3px 8px;font:600 10.5px ui-monospace,Menlo,Consolas,monospace;cursor:pointer';
    dismissBtn.addEventListener('click', hideBlackNotice);
    row.appendChild(openBtn);
    row.appendChild(dismissBtn);
    blackNoticeEl.appendChild(txt);
    blackNoticeEl.appendChild(row);
    blackNoticeEl.style.display = 'block';
  }

  function syncRendererSize(g) {
    if (!g || !g.renderer || contextLost) return;
    try {
      var canvas = g.renderer.domElement;
      var sz = { x: 0, y: 0, set: function (x, y) { this.x = x; this.y = y; return this; } };
      g.renderer.getSize(sz);
      var w = Math.max(1, Math.round(sz.x || (canvas && canvas.clientWidth) || 1));
      var h = Math.max(1, Math.round(sz.y || (canvas && canvas.clientHeight) || 1));
      var pr = g.renderer.getPixelRatio() || 1;
      var targetW = Math.max(1, Math.floor(w * pr));
      var targetH = Math.max(1, Math.floor(h * pr));
      var needCanvas = canvas && (canvas.width !== targetW || canvas.height !== targetH);
      var needComposer = g.composer && (
        g.composer._width !== w ||
        g.composer._height !== h ||
        Math.abs((g.composer._pixelRatio || 1) - pr) >= 0.001
      );
      if (!needCanvas && !needComposer) return;
      g.renderer.setRenderTarget(null);
      if (needCanvas) {
        g.renderer.setSize(w, h, false);
      }
      if (needComposer && g.composer) {
        g.composer._pixelRatio = pr;
        if (typeof g.resize === 'function') {
          g.resize(w, h);
        } else if (typeof g.composer.setSize === 'function') {
          g.composer.setSize(w, h);
        }
      }
    } catch (e) {
      timing.lastError = String((e && e.message) || e);
    }
  }

  function collectGlDiag(g, deep) {
    var parts = [];
    try {
      var canvas = g && g.renderer ? g.renderer.domElement : null;
      var gl = g && g.renderer && g.renderer.getContext ? g.renderer.getContext() : null;
      parts.push('quality=' + (g ? g.quality : '?'));
      parts.push('PR=' + fmt(g && g.renderer ? g.renderer.getPixelRatio() : NaN, 2));
      parts.push('scale=' + fmt(g ? g.renderScale : NaN, 2));
      if (canvas) parts.push('buf=' + canvas.width + 'x' + canvas.height + ' css=' + canvas.clientWidth + 'x' + canvas.clientHeight);
      if (gl && deep) {
        parts.push('lost=' + (contextLost || (gl.isContextLost && gl.isContextLost()) ? 'YES' : 'no'));
        var vp = gl.getParameter(gl.VIEWPORT);
        if (vp) parts.push('vp=' + vp[0] + ',' + vp[1] + ',' + vp[2] + ',' + vp[3]);
        var err = gl.getError();
        if (err) parts.push('glErr=' + err);
      } else if (contextLost) {
        parts.push('lost=YES');
      }
      if (g) {
        parts.push('post=' + (g.postOn ? 'on' : 'off'));
        parts.push('sky=' + (g.sky && g.sky.visible ? 'on' : 'off'));
        parts.push('refl=' + (g.reflector && g.reflector.visible ? 'on' : 'off'));
        parts.push('gtao=' + (g.gtao ? (g.gtao.enabled ? 'on' : 'off') : 'n/a'));
        parts.push('bloom=' + (g.bloom ? (g.bloom.enabled ? 'on' : 'off') : 'n/a'));
        parts.push('grade=' + (g.grade ? (g.grade.enabled ? 'on' : 'off') : 'n/a'));
        parts.push('aa=' + (g.aa ? (g.aa.enabled ? 'on' : 'off') : 'n/a'));
      }
      if (timing.lastError) parts.push('err=' + timing.lastError);
    } catch (e) {}
    return parts.join(' ');
  }

  function sampleCanvasMaxRgb(g) {
    if (!g || !g.renderer || !g.renderer.getContext) return -1;
    var gl = g.renderer.getContext();
    if (!gl || (gl.isContextLost && gl.isContextLost())) return -2;
    var w = gl.drawingBufferWidth || 0;
    var h = gl.drawingBufferHeight || 0;
    if (w < 4 || h < 4) return -3;
    var maxVal = 0;
    try {
      for (var yi = 1; yi <= 5; yi++) {
        for (var xi = 1; xi <= 5; xi++) {
          var px = Math.min(w - 1, Math.max(0, Math.floor((w * xi) / 6)));
          var py = Math.min(h - 1, Math.max(0, Math.floor((h * yi) / 6)));
          gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probeSamples);
          var sum = probeSamples[0] + probeSamples[1] + probeSamples[2];
          if (sum > maxVal) maxVal = sum;
        }
      }
    } catch (e) {
      return -1;
    }
    return maxVal;
  }

  function scheduleBlackProbe(reason, delayMs) {
    if (probeTimer) clearTimeout(probeTimer);
    probeTimer = setTimeout(function () {
      probeTimer = null;
      if (bench) return;
      var s = api();
      var g = graphics();
      if (!s || !s.ready || !g || !g.renderer) return;
      probeState = {
        reason: reason,
        step: 0,
        origFlags: Object.assign({}, flags),
        settledFrames: 0,
      };
    }, delayMs || 600);
  }

  function applyProbeStep(g, stepObj) {
    if (!stepObj) return;
    if (stepObj.id === 'baseline') return;
    if (stepObj.id === 'direct') {
      flags.post = true;
      flags.reflections = true;
      flags.sky = false;
      if (g.sky) g.sky.visible = true;
      if (!g.scene.background && window.__SHOWCASE__ && window.__SHOWCASE__.THREE) {
        g.scene.background = new window.__SHOWCASE__.THREE.Color(0x9fb4c8);
      }
      applyFlagsToScene(g);
      return;
    }
    // Reset to origFlags and disable only this single candidate (except post which disables EffectComposer)
    var keys = Object.keys(probeState.origFlags);
    for (var i = 0; i < keys.length; i++) flags[keys[i]] = probeState.origFlags[keys[i]];
    flags[stepObj.id] = true;
    applyFlagsToScene(g);
  }

  function runBlackProbeAfterRender(g) {
    if (!probeState) return;
    if (bench) { probeState = null; return; }
    // Wait 1 extra frame after changing a pass so WebGL finishes presenting
    if (probeState.settledFrames < 1) {
      probeState.settledFrames++;
      return;
    }
    var maxRgb = sampleCanvasMaxRgb(g);
    if (maxRgb === -2) {
      var diagLost = collectGlDiag(g, true);
      timing.lastError = 'WebGL context lost';
      showBlackNotice('WebGL context was lost during quality change.', diagLost);
      probeState = null;
      return;
    }
    if (maxRgb < 0) {
      probeState = null;
      return;
    }
    var cur = PROBE_STEPS[probeState.step];
    if (maxRgb > 12) {
      if (probeState.step === 0) {
        hideBlackNotice();
      } else {
        var msg = 'Recovered from black screen (' + probeState.reason + '): disabled ' + cur.label + '.';
        timing.lastError = msg;
        showBlackNotice(msg, collectGlDiag(g, true));
        refreshToggleButtons();
        if (open && !bench) renderPanel();
      }
      probeState = null;
      return;
    }
    // Still black: try next candidate
    probeState.step++;
    while (probeState.step < PROBE_STEPS.length) {
      var next = PROBE_STEPS[probeState.step];
      if (next.id === 'aa' && !g.aa) { probeState.step++; continue; }
      if (next.id === 'grade' && !g.grade) { probeState.step++; continue; }
      if (next.id === 'bloom' && !g.bloom) { probeState.step++; continue; }
      if (next.id === 'gtao' && !g.gtao) { probeState.step++; continue; }
      if (next.id === 'reflections' && !g.reflector) { probeState.step++; continue; }
      if (next.id === 'post' && !g.postOn && !origPostOn) { probeState.step++; continue; }
      break;
    }
    if (probeState.step >= PROBE_STEPS.length) {
      var diagAll = collectGlDiag(g, true);
      timing.lastError = 'Canvas still black after bypassing all passes';
      showBlackNotice('City canvas rendered black even with post FX bypassed.', diagAll);
      probeState = null;
      return;
    }
    probeState.settledFrames = 0;
    applyProbeStep(g, PROBE_STEPS[probeState.step]);
  }

  // GPU timer (EXT_disjoint_timer_query_webgl2)
  var gpuExt = null;
  var gpuChecked = false;
  var gpuActive = null;
  var gpuQueries = [];
  var gpuTimerOn = false;

  function api() {
    return window.__SHOWCASE__ || null;
  }

  function graphics() {
    var s = api();
    return s && s.graphics ? s.graphics : null;
  }

  function gpuCtx() {
    var g = graphics();
    return g && g.renderer && g.renderer.getContext ? g.renderer.getContext() : null;
  }

  function gpuTimerDisable(gl) {
    gpuExt = null;
    gpuActive = null;
    if (gl) {
      for (var i = 0; i < gpuQueries.length; i++) {
        try { gl.deleteQuery(gpuQueries[i]); } catch (e) {}
      }
    }
    gpuQueries = [];
  }

  function gpuBegin() {
    if (!gpuTimerOn) return;
    var gl = gpuCtx();
    if (!gl) return;
    try {
      if (!gpuChecked) {
        gpuChecked = true;
        try { gpuExt = gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch (e) { gpuExt = null; }
        if (
          gpuExt &&
          (!gpuExt.TIME_ELAPSED_EXT ||
            typeof gl.createQuery !== 'function' ||
            typeof gl.beginQuery !== 'function' ||
            typeof gl.endQuery !== 'function' ||
            typeof gl.getQueryParameter !== 'function')
        ) {
          gpuExt = null;
        }
      }
      if (!gpuExt || gpuActive) return;
      while (gpuQueries.length) {
        var q = gpuQueries[0];
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        gpuQueries.shift();
        if (!gl.getParameter(gpuExt.GPU_DISJOINT_EXT)) {
          timing.gpuMs = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
          timing.gpuSeq++;
        }
        gl.deleteQuery(q);
      }
      gpuActive = gl.createQuery();
      gl.beginQuery(gpuExt.TIME_ELAPSED_EXT, gpuActive);
    } catch (e) {
      gpuTimerDisable(gl);
    }
  }

  function gpuEnd() {
    if (!gpuActive) return;
    var gl = gpuCtx();
    if (!gl || !gpuExt) { gpuActive = null; return; }
    try {
      gl.endQuery(gpuExt.TIME_ELAPSED_EXT);
      gpuQueries.push(gpuActive);
      gpuActive = null;
      if (gpuQueries.length > 8) gl.deleteQuery(gpuQueries.shift());
    } catch (e) {
      gpuTimerDisable(gl);
    }
  }

  function snapshotDefaults(g) {
    if (!g) return;
    origFog = g.scene.fog || origFog;
    origShadowEnabled = !!g.renderer.shadowMap.enabled;
    origSunCastShadow = !!(g.sun && g.sun.castShadow);
    origSoftShadows = !!g.shadowsSoft;
    origPostOn = !!g.postOn;
    origReflectionsOn = !!g.reflectionsOn;
    origSkyOn = !!g.skyOn;
    origSkyVisible = !!(g.sky && g.sky.visible);
    origCloudsMatVisible = !!(g.clouds && g.clouds.material && g.clouds.material.visible !== false);
    passDefaults = {
      gtao: g.gtao ? g.gtao.enabled !== false : false,
      bloom: g.bloom ? g.bloom.enabled !== false : false,
      grade: g.grade ? g.grade.enabled !== false : false,
      aa: g.aa ? g.aa.enabled !== false : false,
    };
  }

  function setUiHidden(hidden) {
    if (!hidden) {
      for (var i = 0; i < uiHiddenEls.length; i++) {
        uiHiddenEls[i].el.style.display = uiHiddenEls[i].display;
      }
      uiHiddenEls = [];
      return;
    }
    if (uiHiddenEls.length) return;
    var root = document.getElementById('root');
    if (!root) return;
    var header = root.querySelector('header');
    if (header) {
      uiHiddenEls.push({ el: header, display: header.style.display });
      header.style.display = 'none';
    }
    // Hide docked/floating editor side panels without hiding the WebGL canvas
    var canvas = root.querySelector('canvas');
    var all = root.querySelectorAll('div');
    for (var j = 0; j < all.length; j++) {
      var el = all[j];
      if (!el || el === header) continue;
      if (canvas && (el === canvas || el.contains(canvas))) continue;
      var style = window.getComputedStyle(el);
      if (style.position === 'absolute' || style.position === 'fixed') {
        if (el.offsetWidth > 0 && el.offsetHeight > 0 && el.style.display !== 'none') {
          uiHiddenEls.push({ el: el, display: el.style.display });
          el.style.display = 'none';
        }
      }
    }
    var back = document.getElementById('sky-engine-back');
    if (back) {
      uiHiddenEls.push({ el: back, display: back.style.display });
      back.style.display = 'none';
    }
  }

  function applyFlagsToScene(g) {
    if (!g) return;
    // Sky dome & fog & clouds
    if (g.sky) {
      g.sky.visible = flags.sky ? false : !!g.skyOn;
      if (flags.sky) {
        if (!g.scene.background && window.__SHOWCASE__ && window.__SHOWCASE__.THREE) {
          g.scene.background = new window.__SHOWCASE__.THREE.Color(0x9fb4c8);
        }
      } else if (g.skyOn) {
        g.scene.background = null;
      }
    }
    if (g.clouds && g.clouds.material) {
      g.clouds.material.visible = flags.clouds ? false : origCloudsMatVisible;
    }
    if (flags.fog) {
      if (g.scene.fog) origFog = g.scene.fog;
      g.scene.fog = null;
    } else if (!g.scene.fog && origFog) {
      g.scene.fog = origFog;
    }

    // Wet-road planar reflections
    if (g.reflector) {
      g.reflector.visible = flags.reflections ? false : origReflectionsOn;
    }

    // Shadows (full pass vs soft blur)
    if (flags.shadow) {
      g.renderer.shadowMap.enabled = false;
      if (g.sun) g.sun.castShadow = false;
    } else {
      g.renderer.shadowMap.enabled = origShadowEnabled;
      if (g.sun) g.sun.castShadow = origSunCastShadow;
      if (g.sun && g.sun.shadow) {
        var wantSoft = flags.softShadows ? false : origSoftShadows;
        if (g.shadowsSoft !== wantSoft) {
          g.shadowsSoft = wantSoft;
          g.sun.shadow.radius = wantSoft ? (g.isIntegratedGpu ? 2 : 4) : 1;
          g.sun.shadow.blurSamples = wantSoft ? 12 : 4;
          g.renderer.shadowMap.needsUpdate = true;
        }
      }
    }

    // Post FX composer and individual passes
    g.postOn = flags.post ? false : origPostOn;
    if (g.gtao) g.gtao.enabled = flags.gtao ? false : passDefaults.gtao;
    if (g.bloom) g.bloom.enabled = flags.bloom ? false : passDefaults.bloom;
    if (g.grade) g.grade.enabled = flags.grade ? false : passDefaults.grade;
    if (g.aa) g.aa.enabled = flags.aa ? false : passDefaults.aa;

    // Scene geometry groups
    var keys = Object.keys(GROUP_MAP);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var grp = g.scene.getObjectByName(GROUP_MAP[k]);
      if (grp) grp.visible = !flags[k];
    }

    // UI overlays
    setUiHidden(flags.ui);
  }

  function restoreAllFlags(g) {
    var keys = Object.keys(flags);
    for (var i = 0; i < keys.length; i++) flags[keys[i]] = false;
    if (g) {
      if (g.sky) g.sky.visible = origSkyOn;
      if (g.clouds && g.clouds.material) g.clouds.material.visible = origCloudsMatVisible;
      if (origFog) g.scene.fog = origFog;
      if (g.reflector) g.reflector.visible = origReflectionsOn;
      g.renderer.shadowMap.enabled = origShadowEnabled;
      if (g.sun) {
        g.sun.castShadow = origSunCastShadow;
        if (g.sun.shadow) {
          g.shadowsSoft = origSoftShadows;
          g.sun.shadow.radius = origSoftShadows ? (g.isIntegratedGpu ? 2 : 4) : 1;
          g.sun.shadow.blurSamples = origSoftShadows ? 12 : 4;
        }
      }
      g.renderer.shadowMap.needsUpdate = true;
      g.postOn = origPostOn;
      if (g.gtao) g.gtao.enabled = passDefaults.gtao;
      if (g.bloom) g.bloom.enabled = passDefaults.bloom;
      if (g.grade) g.grade.enabled = passDefaults.grade;
      if (g.aa) g.aa.enabled = passDefaults.aa;
      var gKeys = Object.keys(GROUP_MAP);
      for (var j = 0; j < gKeys.length; j++) {
        var grp = g.scene.getObjectByName(GROUP_MAP[gKeys[j]]);
        if (grp) grp.visible = true;
      }
    }
    setUiHidden(false);
    refreshToggleButtons();
  }

  function anyFlagOn() {
    var keys = Object.keys(flags);
    for (var i = 0; i < keys.length; i++) if (flags[keys[i]]) return true;
    return false;
  }

  function installHook() {
    if (installed) return true;
    var g = graphics();
    if (!g || typeof g.render !== 'function') return false;
    installed = true;
    snapshotDefaults(g);
    if (g.renderer && g.renderer.domElement) {
      g.renderer.domElement.addEventListener('webglcontextlost', function (ev) {
        contextLost = true;
        timing.lastError = 'WebGL context lost';
        showBlackNotice('WebGL context lost — GPU dropped the canvas during rendering.', collectGlDiag(g));
        if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
      });
      g.renderer.domElement.addEventListener('webglcontextrestored', function () {
        contextLost = false;
        hideBlackNotice();
        scheduleBlackProbe('context restored', 500);
      });
    }
    origRender = g.render.bind(g);
    origFitShadow = typeof g.fitShadow === 'function' ? g.fitShadow.bind(g) : null;

    g.fitShadow = function () {
      if (flags.shadow || flags.shadowFreeze) return;
      if (origFitShadow) return origFitShadow();
    };

    g.render = function () {
      var now = performance.now();
      if (prevFrameAt > 0) {
        var dt = now - prevFrameAt;
        if (dt > 0 && dt < 1000) {
          frameSamples.push(dt);
          if (frameSamples.length > 40) frameSamples.shift();
          var sum = 0;
          for (var i = 0; i < frameSamples.length; i++) sum += frameSamples[i];
          timing.frameMs = sum / frameSamples.length;
          timing.fps = Math.round(1000 / Math.max(0.001, timing.frameMs));
        }
      }
      prevFrameAt = now;

      // Only override scene flags while a diagnostic toggle or benchmark is active
      if (!anyFlagOn() && !bench) {
        lastQuality = g.quality;
        snapshotDefaults(g);
      } else {
        applyFlagsToScene(g);
      }

      var t0 = performance.now();
      try {
        g.renderer.setRenderTarget(null);
        g.renderer.autoClear = true;
      } catch (e) {}
      gpuBegin();
      try {
        origRender();
      } catch (err) {
        timing.lastError = String((err && err.message) || err);
        try {
          g.renderer.setRenderTarget(null);
          g.renderer.autoClear = true;
          g.renderer.render(g.scene, g.camera);
        } catch (err2) {}
      }
      gpuEnd();
      timing.cpuMs = performance.now() - t0;

      if (probeState && !bench) {
        runBlackProbeAfterRender(g);
      }

      // Re-assert post-render clouds/sky/fog overrides so te.render() doesn't drift
      var info = api() && api().info ? api().info() : null;
      if (info) {
        timing.calls = info.calls || 0;
        timing.tris = info.triangles || 0;
        timing.programs = info.programs || 0;
        timing.geometries = info.geometries || 0;
        timing.textures = info.textures || 0;
      }

      if (bench && typeof bench.onFrame === 'function') {
        bench.onFrame(now);
      }
    };

    return true;
  }

  function countGroups() {
    var g = graphics();
    if (!g || !g.scene) return [];
    var out = [];
    var keys = Object.keys(GROUP_MAP);
    for (var i = 0; i < keys.length; i++) {
      var id = keys[i];
      var grp = g.scene.getObjectByName(GROUP_MAP[id]);
      if (!grp) continue;
      var meshes = 0;
      var instMeshes = 0;
      var instances = 0;
      grp.traverse(function (obj) {
        if (!obj.isMesh) return;
        meshes++;
        if (obj.isInstancedMesh) {
          instMeshes++;
          instances += obj.count || 0;
        }
      });
      out.push(
        GROUP_MAP[id] + ': ' + meshes + ' meshes' +
        (instMeshes ? ' (' + instances + ' inst)' : '')
      );
    }
    return out;
  }

  function gpuString() {
    try {
      var gl = gpuCtx();
      if (!gl) return 'unknown';
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    } catch (e) {
      return 'unknown';
    }
  }

  function fmt(n, d) {
    return typeof n === 'number' && isFinite(n) ? n.toFixed(d) : '—';
  }

  function mean(arr) {
    if (!arr.length) return NaN;
    var s = 0;
    for (var i = 0; i < arr.length; i++) s += arr[i];
    return s / arr.length;
  }

  function median(arr) {
    if (!arr.length) return NaN;
    var s = arr.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  // ---- UI (matches Meadow/Forest diag panel look) ----
  var barWrap = document.createElement('div');
  barWrap.id = 'sky-city-bench-launch';
  barWrap.style.cssText =
    'position:fixed;left:calc(50% + 165px);bottom:12px;z-index:99999;display:flex;gap:6px;align-items:center';
  var launchBtn = document.createElement('button');
  launchBtn.type = 'button';
  launchBtn.textContent = 'Bench (B)';
  launchBtn.title = 'Open City FPS diagnostic & culprit benchmark (` / F9 / B)';
  launchBtn.style.cssText =
    'padding:6px 11px;border-radius:8px;background:rgba(5,10,8,0.88);color:#b7f4c8;' +
    'border:1px solid rgba(120,255,170,0.45);font:600 12px ui-monospace,Menlo,Consolas,monospace;' +
    'cursor:pointer;line-height:1.25';
  barWrap.appendChild(launchBtn);

  function positionLaunch() {
    var back = document.getElementById('sky-engine-back');
    if (back) {
      var rect = back.getBoundingClientRect();
      if (rect.width > 0) {
        barWrap.style.left = Math.min(window.innerWidth - 110, Math.round(rect.right + 8)) + 'px';
        barWrap.style.bottom = '12px';
        return;
      }
    }
    barWrap.style.left = '12px';
  }

  var panel = document.createElement('div');
  panel.id = 'sky-city-diag';
  panel.style.cssText =
    'position:fixed;left:12px;bottom:48px;z-index:99998;display:none;' +
    'background:rgba(5,10,8,0.94);color:#b7f4c8;border:1px solid rgba(120,255,170,0.38);' +
    'border-radius:8px;padding:10px 12px;font:11px/1.5 ui-monospace,Menlo,Consolas,monospace;' +
    'width:min(95vw,600px);max-height:calc(100vh - 70px);overflow:auto;pointer-events:auto;' +
    'box-shadow:0 12px 36px rgba(0,0,0,0.55)';

  var textEl = document.createElement('div');
  textEl.style.whiteSpace = 'pre-wrap';

  var actionRow = document.createElement('div');
  actionRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px';

  function makeBtn(parent, label) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText =
      'background:#123524;color:#d8ffe2;border:1px solid rgba(120,255,170,0.55);' +
      'border-radius:6px;padding:6px 10px;font:600 11px ui-monospace,Menlo,Consolas,monospace;cursor:pointer';
    parent.appendChild(b);
    return b;
  }

  var runBtn = makeBtn(actionRow, 'Run FPS culprit test (B) — ~30s');
  var resetBtn = makeBtn(actionRow, 'Restore all');
  var copyBtn = makeBtn(actionRow, 'Copy results');
  copyBtn.style.display = 'none';
  var closeBtn = makeBtn(actionRow, 'Close');

  // Clear any previously stored auto-quality / quality-preset keys so nothing locks or switches quality
  try {
    window.localStorage.removeItem('sky-city-auto-quality');
    window.localStorage.removeItem('sky-city-quality');
  } catch (e) {}

  var toggleHeader = document.createElement('div');
  toggleHeader.style.cssText = 'margin-top:10px;margin-bottom:4px;color:#86efac;font-weight:700';
  toggleHeader.textContent = 'Toggle one system (click or keys 1-9, 0):';

  var toggleGrid = document.createElement('div');
  toggleGrid.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px';
  var toggleBtns = {};

  TOGGLES.forEach(function (t) {
    var b = document.createElement('button');
    b.type = 'button';
    b.style.cssText =
      'border-radius:5px;padding:4px 7px;font:600 10.5px ui-monospace,Menlo,Consolas,monospace;cursor:pointer;' +
      'border:1px solid rgba(120,255,170,0.35);background:#0b2418;color:#b7f4c8';
    b.addEventListener('click', function () {
      if (bench) return;
      installHook();
      flags[t.id] = !flags[t.id];
      window.__SKY_RF_DIRTY__ = true;
      var g = graphics();
      if (g) applyFlagsToScene(g);
      refreshToggleButtons();
      renderPanel();
    });
    toggleBtns[t.id] = b;
    toggleGrid.appendChild(b);
  });

  var boundRow = document.createElement('div');
  boundRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-top:8px';
  var drawPresets = [650, 920, 1500];
  var shadowPresets = [35, 44, 65, 95];
  var drawBtns = {};
  var shadowBtns = {};

  function makeBoundLabel(text) {
    var sp = document.createElement('span');
    sp.style.cssText = 'color:#86efac;font-weight:700;margin-right:2px';
    sp.textContent = text;
    boundRow.appendChild(sp);
  }
  makeBoundLabel('Draw:');
  drawPresets.forEach(function (d) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = d + 'm';
    b.style.cssText = 'border-radius:5px;padding:3px 7px;font:600 10.5px ui-monospace,Menlo,Consolas,monospace;cursor:pointer;border:1px solid rgba(120,255,170,0.35);background:#0b2418;color:#b7f4c8';
    b.addEventListener('click', function () {
      var g = graphics();
      if (g && typeof g.setDrawDistance === 'function') g.setDrawDistance(d);
      refreshToggleButtons();
      renderPanel();
    });
    drawBtns[d] = b;
    boundRow.appendChild(b);
  });
  makeBoundLabel(' Shadow:');
  shadowPresets.forEach(function (d) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = d + 'm';
    b.style.cssText = 'border-radius:5px;padding:3px 7px;font:600 10.5px ui-monospace,Menlo,Consolas,monospace;cursor:pointer;border:1px solid rgba(120,255,170,0.35);background:#0b2418;color:#b7f4c8';
    b.addEventListener('click', function () {
      var g = graphics();
      if (g && typeof g.setShadowDistance === 'function') g.setShadowDistance(d);
      refreshToggleButtons();
      renderPanel();
    });
    shadowBtns[d] = b;
    boundRow.appendChild(b);
  });

  var resultsEl = document.createElement('div');
  resultsEl.style.cssText = 'display:none;margin-top:10px;white-space:normal;border-top:1px solid rgba(120,255,170,0.25);padding-top:8px';

  panel.appendChild(textEl);
  panel.appendChild(actionRow);
  panel.appendChild(toggleHeader);
  panel.appendChild(toggleGrid);
  panel.appendChild(boundRow);
  panel.appendChild(resultsEl);

  var open = false;
  var uiTimer = null;
  var bench = null;
  var lastResultsText = '';

  function refreshToggleButtons() {
    TOGGLES.forEach(function (t) {
      var b = toggleBtns[t.id];
      if (!b) return;
      var off = !!flags[t.id];
      var prefix = t.key ? t.key + ' ' : '';
      b.textContent = prefix + t.label + ': ' + (off ? 'OFF' : 'ON');
      b.style.background = off ? '#3b1515' : '#0b2418';
      b.style.color = off ? '#fca5a5' : '#b7f4c8';
      b.style.borderColor = off ? 'rgba(248,113,113,0.65)' : 'rgba(120,255,170,0.35)';
    });
    var g = graphics();
    var dd = g && typeof g.drawDist === 'number' ? g.drawDist : 920;
    var sd = g && typeof g.shadowDist === 'number' ? g.shadowDist : (g && g.isIntegratedGpu ? 44 : 65);
    drawPresets.forEach(function (d) {
      var b = drawBtns[d];
      if (!b) return;
      var active = Math.abs(dd - d) < 1;
      b.style.background = active ? '#155e75' : '#0b2418';
      b.style.color = active ? '#e0f2fe' : '#b7f4c8';
    });
    shadowPresets.forEach(function (d) {
      var b = shadowBtns[d];
      if (!b) return;
      var active = Math.abs(sd - d) < 1;
      b.style.background = active ? '#155e75' : '#0b2418';
      b.style.color = active ? '#e0f2fe' : '#b7f4c8';
    });
  }

  function renderPanel() {
    if (bench) return;
    var s = api();
    var g = graphics();
    var canvas = g && g.renderer ? g.renderer.domElement : null;
    var gov = s && s.governor ? s.governor : null;
    var preset = g && g.preset ? g.preset : null;

    var lines = [];
    lines.push('CITY DIAG  (` or F9 to close, B to benchmark)');
    if (!s || !s.ready) {
      lines.push('status: loading city assets…');
    } else {
      lines.push(
        'fps ' + (timing.fps || '—') +
        '  (frame ~' + fmt(timing.frameMs, 1) + 'ms avg, target 60 FPS / 16.7ms)' +
        '  cpu submit ~' + fmt(timing.cpuMs, 2) + 'ms' +
        (timing.gpuMs != null ? '  gpu ~' + fmt(timing.gpuMs, 2) + 'ms' : '')
      );
      lines.push(
        'preset: ' + (g ? g.quality.toUpperCase() : '?') +
        '  governor: ' + (gov ? (gov.enabled ? 'AUTO' : 'PAUSED') : '—') +
        '  pixelRatio: ' + fmt(g ? g.renderer.getPixelRatio() : NaN, 2) +
        '  renderScale: ' + fmt(g ? g.renderScale : NaN, 2) +
        '  DPR: ' + fmt(window.devicePixelRatio || 1, 2)
      );
      if (canvas) {
        lines.push(
          'buffer: ' + canvas.width + 'x' + canvas.height +
          ' on css ' + canvas.clientWidth + 'x' + canvas.clientHeight +
          '  gpu: ' + gpuString()
        );
      }
      lines.push(
        'draw: ' + timing.calls + ' calls, ' +
        (timing.tris / 1e3).toFixed(1) + 'k tris, ' +
        timing.programs + ' programs, ' +
        timing.geometries + ' geom, ' +
        timing.textures + ' tex'
      );
      if (preset) {
        var igpuTag = g.isIntegratedGpu ? ' (iGPU)' : '';
        var hasMsaa = false;
        try {
          var glAttr = g.renderer && g.renderer.getContext && g.renderer.getContext().getContextAttributes ? g.renderer.getContext().getContextAttributes() : null;
          hasMsaa = !!(glAttr && glAttr.antialias);
        } catch (e) {}
        lines.push(
          'passes: shadow ' + preset.shadowMapSize + 'px (' + (g.shadowsSoft ? 'soft' : 'hard') + igpuTag + '), ' +
          'refl ' + (g.reflector && g.reflector.visible ? Math.round(preset.reflectionScale * 100) + '%' : 'off') + ', ' +
          'GTAO ' + (g.gtao && g.gtao.enabled ? Math.round(preset.aoScale * 100) + '%' : 'off' + (g.isIntegratedGpu && !g.gtao ? ' (iGPU)' : '')) + ', ' +
          'bloom ' + (g.bloom && g.bloom.enabled ? (g.isIntegratedGpu ? 'fast 1/4' : 'on') : 'off') + ', ' +
          'grade ' + (g.grade && g.grade.enabled ? (g.outputPass && !g.outputPass.enabled ? 'fused' : 'on') : 'off') + ', ' +
          'AA ' + (g.aa && g.aa.enabled ? (preset.smaa ? 'SMAA' : 'FXAA' + igpuTag) : 'off') + (hasMsaa ? ' +MSAA' : ' (no MSAA)')
        );
      }
      var nowTs = performance.now();
      if (!renderPanel._groups || nowTs - (renderPanel._groupsAt || 0) > 2000) {
        renderPanel._groups = countGroups();
        renderPanel._groupsAt = nowTs;
      }
      var groupCounts = renderPanel._groups;
      if (groupCounts.length) {
        lines.push('groups: ' + groupCounts.join(' · '));
      }
      if (window.__SKY_CITY_OPT__ && window.__SKY_CITY_OPT__.stats && window.__SKY_CITY_OPT__.stats.applied) {
        var os = window.__SKY_CITY_OPT__.stats;
        lines.push(
          'opt: ' + os.meshesBefore + '->' + os.meshesAfter + ' meshes ' +
          '(veh ' + (os.vehMeshesBefore || 0) + '->' + (os.vehMeshesAfter || 0) +
          ', furn ' + (os.furnMeshesBefore || 0) + '->' + (os.furnMeshesAfter || 0) + '), ' +
          Math.round(os.trisBefore / 1000) + 'k->' + Math.round(os.trisAfter / 1000) + 'k tris ' +
          '(veh ' + Math.round((os.vehTrisAfter || 0) / 1000) + 'k, tree ' +
          Math.round((os.treeTrisAfter || 0) / 1000) + 'k, furn ' +
          Math.round((os.furnTrisAfter || 0) / 1000) + 'k), ' +
          (os.reflCulled || 0) + ' refl-culled, ' +
          (os.shadowCulled || 0) + ' shadow-culled'
        );
      }
      if (g) {
        lines.push(
          'bounds: draw ' + (g.drawDist || 920) + 'm (' + (g.distCulledCount || 0) + ' objs culled)' +
          ' · shadow ' + (g.shadowDist || 44) + 'm / ' + (g.shadowBox || 76) + 'm box (' + (g.shadowDistCulledCount || 0) + ' far casters culled)'
        );
      }
      if (timing.lastError) {
        lines.push('status note: ' + timing.lastError);
      }
      lines.push('gl: ' + collectGlDiag(g, false));
      lines.push('B = auto-benchmark: locks governor & camera, turns one system off at a time, ranks by mean frame-ms saved.');
    }
    textEl.textContent = lines.join('\n');
    refreshToggleButtons();
  }

  function setOpen(next) {
    open = next;
    gpuTimerOn = open || !!bench;
    panel.style.display = open ? 'block' : 'none';
    if (open) {
      installHook();
      renderPanel();
      if (!uiTimer) uiTimer = setInterval(renderPanel, 500);
    } else if (uiTimer) {
      clearInterval(uiTimer);
      uiTimer = null;
    }
  }

  function activePhases() {
    var g = graphics();
    return PHASES.filter(function (p) {
      if (p.id === 'baseline' || p.id === 'ui') return true;
      if (p.id === 'post') return !!origPostOn;
      if (p.id === 'gtao') return !!(origPostOn && g && g.gtao);
      if (p.id === 'bloom') return !!(origPostOn && g && g.bloom);
      if (p.id === 'grade') return !!(origPostOn && g && g.grade);
      if (p.id === 'aa') return !!(origPostOn && g && g.aa);
      if (p.id === 'reflections') return !!(g && g.reflector && origReflectionsOn);
      if (p.id === 'shadow' || p.id === 'shadowFreeze') return !!origShadowEnabled;
      if (p.id === 'softShadows') return !!(origShadowEnabled && g && g.shadowsSoft);
      if (GROUP_MAP[p.id]) return !!(g && g.scene.getObjectByName(GROUP_MAP[p.id]));
      return true;
    });
  }

  function startBench(lockQuality) {
    var s = api();
    var g = graphics();
    if (!s || !g || !s.ready) {
      setOpen(true);
      textEl.textContent = 'City scene is still loading assets — try again in a moment.';
      return;
    }
    if (bench) {
      cancelBench();
      return;
    }
    installHook();
    setOpen(true);
    restoreAllFlags(g);
    snapshotDefaults(g);

    var saved = {
      quality: g.quality,
      renderScale: g.renderScale,
      govEnabled: s.governor ? s.governor.enabled : false,
      camPos: { x: s.camera.position.x, y: s.camera.position.y, z: s.camera.position.z },
      camRot: { x: s.camera.rotation.x, y: s.camera.rotation.y, z: s.camera.rotation.z },
    };

    if (s.governor) s.governor.enabled = false;
    if (lockQuality && g.quality !== lockQuality) {
      g.setQuality(lockQuality);
      g.setRenderScale(1);
      snapshotDefaults(g);
    }

    var phases = activePhases();
    var state = {
      saved: saved,
      phases: phases,
      idx: 0,
      stage: 'settle',
      stageStart: performance.now(),
      lastFrame: 0,
      frameMs: [],
      cpuMs: [],
      gpuMs: [],
      lastGpuSeq: timing.gpuSeq,
      results: [],
      done: false,
      lockedLabel: g.quality.toUpperCase() + ' (scale ' + fmt(g.renderScale, 2) + ', PR ' + fmt(g.renderer.getPixelRatio(), 2) + ')',
      onFrame: function (now) {
        if (!bench || bench.done) return;
        var phase = bench.phases[bench.idx];
        var elapsed = now - bench.stageStart;
        if (bench.stage === 'settle') {
          bench.lastFrame = now;
          if (elapsed >= phase.settleMs) {
            bench.stage = 'measure';
            bench.stageStart = now;
            bench.frameMs = [];
            bench.cpuMs = [];
            bench.gpuMs = [];
            bench.lastGpuSeq = timing.gpuSeq;
          }
        } else {
          if (bench.lastFrame > 0) {
            var dt = now - bench.lastFrame;
            if (dt > 0 && dt < 500) {
              bench.frameMs.push(dt);
              bench.cpuMs.push(timing.cpuMs);
              if (timing.gpuMs != null && timing.gpuSeq !== bench.lastGpuSeq) {
                bench.lastGpuSeq = timing.gpuSeq;
                bench.gpuMs.push(timing.gpuMs);
              }
            }
          }
          bench.lastFrame = now;
          if (elapsed >= phase.measureMs) {
            bench.results.push({
              id: phase.id,
              label: phase.label,
              meanMs: mean(bench.frameMs),
              medMs: median(bench.frameMs),
              cpuMs: mean(bench.cpuMs),
              gpuMs: bench.gpuMs.length ? mean(bench.gpuMs) : null,
              samples: bench.frameMs.length,
              calls: timing.calls,
              tris: timing.tris,
            });
            bench.idx++;
            if (bench.idx >= bench.phases.length) {
              finishBench(false);
              return;
            }
            applyBenchPhase(bench.phases[bench.idx].id);
            bench.stage = 'settle';
            bench.stageStart = now;
            bench.lastFrame = now;
          }
        }
        renderBenchProgress();
      },
    };

    bench = state;
    gpuTimerOn = true;
    runBtn.textContent = 'Cancel benchmark (Esc / B)';
    resultsEl.style.display = 'none';
    copyBtn.style.display = 'none';
    applyBenchPhase(phases[0].id);
    renderBenchProgress();
  }

  function applyBenchPhase(id) {
    var keys = Object.keys(flags);
    for (var i = 0; i < keys.length; i++) flags[keys[i]] = false;
    if (id !== 'baseline') flags[id] = true;
    var g = graphics();
    if (g) applyFlagsToScene(g);
    refreshToggleButtons();
  }

  function renderBenchProgress() {
    if (!bench) return;
    var p = bench.phases[bench.idx];
    var pct = Math.round(((bench.idx + (bench.stage === 'measure' ? 0.6 : 0.2)) / bench.phases.length) * 100);
    textEl.textContent =
      'CITY BENCHMARK RUNNING — ' + pct + '% (' + (bench.idx + 1) + '/' + bench.phases.length + ')\n' +
      'locked: ' + bench.lockedLabel + ' · governor PAUSED\n' +
      'phase: ' + p.label + ' [' + bench.stage + ']\n' +
      'samples: ' + bench.frameMs.length + ' · current avg ' + fmt(mean(bench.frameMs), 1) + 'ms · press Esc/B to cancel';
  }

  function restoreAfterBench() {
    var g = graphics();
    restoreAllFlags(g);
    runBtn.textContent = 'Run FPS culprit test (B) — ~30s';
  }

  function cancelBench() {
    if (!bench) return;
    var saved = bench.saved;
    bench.done = true;
    bench = null;
    gpuTimerOn = open;
    restoreAfterBench(saved);
    textEl.textContent = 'Benchmark cancelled — all systems and governor restored.';
    setTimeout(renderPanel, 700);
  }

  function finishBench() {
    if (!bench) return;
    var results = bench.results.slice();
    var saved = bench.saved;
    var lockedLabel = bench.lockedLabel;
    bench.done = true;
    bench = null;
    gpuTimerOn = open;
    restoreAfterBench(saved);

    var base = results[0] || { meanMs: NaN, fps: NaN, calls: 0, tris: 0, gpuMs: null };
    var baseFps = 1000 / Math.max(0.001, base.meanMs);
    var rows = results.slice(1).map(function (r) {
      var savedMs = base.meanMs - r.meanMs;
      var savedPct = base.meanMs > 0 ? (savedMs / base.meanMs) * 100 : 0;
      return {
        id: r.id,
        label: r.label,
        meanMs: r.meanMs,
        fps: 1000 / Math.max(0.001, r.meanMs),
        cpuMs: r.cpuMs,
        gpuMs: r.gpuMs,
        calls: r.calls,
        tris: r.tris,
        savedMs: savedMs,
        savedPct: savedPct,
      };
    });
    rows.sort(function (a, b) { return b.savedMs - a.savedMs; });

    var maxAbs = 1;
    rows.forEach(function (r) { if (Math.abs(r.savedMs) > maxAbs) maxAbs = Math.abs(r.savedMs); });

    var report = [];
    report.push('CITY FPS CULPRIT REPORT');
    report.push('Locked: ' + lockedLabel + ' · GPU: ' + gpuString());
    report.push(
      'Baseline: ' + fmt(base.meanMs, 2) + ' ms/frame (' + fmt(baseFps, 1) + ' FPS)' +
      (base.gpuMs != null ? ', gpu ' + fmt(base.gpuMs, 2) + 'ms' : '') +
      ', ' + base.calls + ' calls, ' + (base.tris / 1e3).toFixed(1) + 'k tris'
    );
    report.push('--- Ranked by mean frame-ms saved when turned OFF ---');
    rows.forEach(function (r, idx) {
      report.push(
        (idx + 1) + '. ' + r.label + ': ' +
        (r.savedMs >= 0 ? '+' : '') + fmt(r.savedMs, 2) + 'ms (' +
        (r.savedPct >= 0 ? '+' : '') + fmt(r.savedPct, 1) + '%) -> ' +
        fmt(r.meanMs, 2) + 'ms / ' + fmt(r.fps, 1) + ' FPS' +
        ' [' + r.calls + ' calls, ' + (r.tris / 1e3).toFixed(0) + 'k tris]'
      );
    });
    lastResultsText = report.join('\n');

    // Render visual bar table
    resultsEl.innerHTML = '';
    var hdr = document.createElement('div');
    hdr.style.cssText = 'color:#86efac;font-weight:700;margin-bottom:6px';
    hdr.textContent =
      'Baseline: ' + fmt(base.meanMs, 2) + ' ms (' + fmt(baseFps, 1) + ' FPS) · ' +
      lockedLabel;
    resultsEl.appendChild(hdr);

    rows.forEach(function (r) {
      var row = document.createElement('div');
      row.style.cssText = 'margin-bottom:5px';
      var top = document.createElement('div');
      top.style.cssText = 'display:flex;justify-content:space-between;gap:8px';
      var nameSpan = document.createElement('span');
      nameSpan.textContent = r.label;
      var valSpan = document.createElement('span');
      valSpan.style.fontWeight = '700';
      valSpan.style.whiteSpace = 'nowrap';
      valSpan.style.color = r.savedMs > 1.0 ? '#fca5a5' : r.savedMs > 0.3 ? '#fde68a' : '#a7f3d0';
      valSpan.textContent =
        (r.savedMs >= 0 ? 'saves ' : '') + fmt(r.savedMs, 2) + 'ms (' +
        fmt(r.savedPct, 0) + '%) → ' + fmt(r.fps, 1) + ' FPS';
      top.appendChild(nameSpan);
      top.appendChild(valSpan);

      var barBg = document.createElement('div');
      barBg.style.cssText = 'height:5px;border-radius:3px;background:rgba(255,255,255,0.08);overflow:hidden;margin-top:2px';
      var bar = document.createElement('div');
      var w = Math.max(2, Math.round((Math.max(0, r.savedMs) / maxAbs) * 100));
      bar.style.cssText =
        'height:100%;border-radius:3px;width:' + w + '%;background:' +
        (r.savedMs > 1.5 ? '#ef4444' : r.savedMs > 0.5 ? '#f59e0b' : '#22c55e');
      barBg.appendChild(bar);

      row.appendChild(top);
      row.appendChild(barBg);
      resultsEl.appendChild(row);
    });

    resultsEl.style.display = 'block';
    copyBtn.style.display = 'inline-block';
    renderPanel();
  }

  function copyResults() {
    if (!lastResultsText) return;
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = lastResultsText;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(lastResultsText).catch(fallback);
    } else {
      fallback();
    }
    var old = copyBtn.textContent;
    copyBtn.textContent = 'Copied!';
    setTimeout(function () { copyBtn.textContent = old; }, 1200);
  }

  launchBtn.addEventListener('click', function () {
    setOpen(!open);
  });
  runBtn.addEventListener('click', function () {
    startBench(null);
  });
  resetBtn.addEventListener('click', function () {
    if (bench) cancelBench();
    restoreAllFlags(graphics());
    renderPanel();
  });
  copyBtn.addEventListener('click', copyResults);
  closeBtn.addEventListener('click', function () {
    if (bench) cancelBench();
    else setOpen(false);
  });

  window.addEventListener('keydown', function (event) {
    var target = event.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '`' || event.key === 'F9') {
      event.preventDefault();
      setOpen(!open);
      return;
    }
    if (event.key === 'Escape') {
      if (bench) {
        event.preventDefault();
        cancelBench();
      } else if (open) {
        event.preventDefault();
        setOpen(false);
      }
      return;
    }
    if (event.key === 'b' || event.key === 'B') {
      event.preventDefault();
      if (bench) cancelBench();
      else startBench(null);
      return;
    }
    if (open && !bench) {
      for (var i = 0; i < TOGGLES.length; i++) {
        var t = TOGGLES[i];
        if (t.key && event.key === t.key) {
          event.preventDefault();
          installHook();
          flags[t.id] = !flags[t.id];
          window.__SKY_RF_DIRTY__ = true;
          var g = graphics();
          if (g) applyFlagsToScene(g);
          refreshToggleButtons();
          renderPanel();
          return;
        }
      }
    }
  });

  function mount() {
    if (!document.body) return;
    if (!barWrap.parentNode) document.body.appendChild(barWrap);
    if (!panel.parentNode) document.body.appendChild(panel);
    positionLaunch();
    window.addEventListener('resize', positionLaunch);
    refreshToggleButtons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  // Wait for showcase to initialize, then attach passive render hook
  var initPoll = setInterval(function () {
    mount();
    positionLaunch();
    var s = api();
    if (s && s.governor) {
      s.governor.enabled = false;
      s.governor.scaleIdx = 0;
    }
    if (installHook() && s && s.ready) {
      launchBtn.style.borderColor = 'rgba(120,255,170,0.7)';
      clearInterval(initPoll);
    }
  }, 250);

  window.__SKY_CITY_BENCH__ = {
    open: function () { setOpen(true); },
    close: function () { setOpen(false); },
    run: function (lockQuality) { startBench(lockQuality || null); },
    cancel: cancelBench,
    flags: flags,
    timing: timing,
  };
})();
