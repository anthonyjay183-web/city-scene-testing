(function () {
  'use strict';

  if (window.__SKY_CITY_PERF_HOOKS__) return;

  function detectIntegratedGpu(renderer) {
    try {
      var gl = renderer && renderer.getContext ? renderer.getContext() : null;
      if (!gl) return false;
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      var raw = String(
        ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
      );
      return /Intel|UHD|Iris|HD Graphics|Vega|Radeon\(TM\) Graphics|SwiftShader|llvmpipe|softpipe|Software|Basic Render|ANGLE.*(Intel|Direct3D11.*Intel)/i.test(
        raw
      );
    } catch (e) {
      return false;
    }
  }

  function install() {
    var api = window.__SHOWCASE__;
    if (!api || !api.ready || !api.graphics || !api.scene || !api.camera || !api.THREE) {
      return false;
    }
    var g = api.graphics;
    var THREE = api.THREE;
    var scene = api.scene;
    var cam = api.camera;
    if (g.__skyPerfHooksInstalled) return true;
    g.__skyPerfHooksInstalled = true;

    var isIgpu = detectIntegratedGpu(g.renderer);
    g.isIntegratedGpu = isIgpu;
    g.drawDist = typeof g.drawDist === 'number' ? g.drawDist : 920;
    g.shadowDist = typeof g.shadowDist === 'number' ? g.shadowDist : (isIgpu ? 44 : 65);
    g.shadowBox = Math.min(110, Math.max(56, Math.round(g.shadowDist * 1.72)));
    g.distCulledCount = 0;
    g.shadowDistCulledCount = 0;
    g._distKey = '';

    // Match 2K shadow map cap and tuned soft-shadow radius
    function applyShadowMapCap() {
      if (!g.sun || !g.sun.shadow) return;
      if (g.sun.shadow.mapSize.x > 2048 || g.sun.shadow.mapSize.y > 2048) {
        g.sun.shadow.mapSize.setScalar(2048);
        if (g.sun.shadow.map && typeof g.sun.shadow.map.dispose === 'function') {
          g.sun.shadow.map.dispose();
        }
        g.sun.shadow.map = null;
        if (g.renderer && g.renderer.shadowMap) g.renderer.shadowMap.needsUpdate = true;
      }
      g.sun.shadow.radius = g.shadowsSoft ? (isIgpu ? 1.5 : 3) : 1;
      g.sun.shadow.blurSamples = g.shadowsSoft ? (isIgpu ? 6 : 8) : 4;
    }
    applyShadowMapCap();

    var rfDirtyEpoch = 1;
    var gtaoDirtyEpoch = 1;
    function syncDirtyFlags() {
      if (window.__SKY_RF_DIRTY__) {
        window.__SKY_RF_DIRTY__ = false;
        rfDirtyEpoch++;
        gtaoDirtyEpoch++;
      }
      if (window.__SKY_GTAO_DIRTY__) {
        window.__SKY_GTAO_DIRTY__ = false;
        gtaoDirtyEpoch++;
      }
    }

    // Track original castShadow state for dynamic distance culling (never overrides __shadowLocked)
    var CULLED_GROUPS = ['Vehicles', 'Trees', 'Street Furniture', 'Street Walls', 'Skyline'];
    var tmpPos = new THREE.Vector3();

    function applyShadowBox() {
      if (!g.sun || !g.sun.shadow || !g.sun.shadow.camera) return;
      var box = Math.min(110, Math.max(56, Math.round(g.shadowDist * 1.72)));
      g.shadowBox = box;
      var half = box / 2;
      var sc = g.sun.shadow.camera;
      if (sc.left !== -half || sc.right !== half || sc.top !== half || sc.bottom !== -half) {
        sc.left = -half;
        sc.right = half;
        sc.top = half;
        sc.bottom = -half;
        sc.updateProjectionMatrix();
        g.shadowKey = '';
        if (g.renderer && g.renderer.shadowMap) g.renderer.shadowMap.needsUpdate = true;
      }
    }

    g.applyDrawDistance = function (force) {
      var cx = cam.position.x;
      var cz = cam.position.z;
      var key =
        Math.round(cx / 4) +
        ',' +
        Math.round(cz / 4) +
        ',' +
        g.drawDist +
        ',' +
        g.shadowDist +
        ',' +
        (window.__SKY_CASTERS_DIRTY__ ? 'd' : '');
      if (!force && key === g._distKey) return;
      g._distKey = key;

      var drawMaxSq = g.drawDist * g.drawDist;
      var shadowMaxSq = g.shadowDist * g.shadowDist;
      var distCulled = 0;
      var shadowCulled = 0;

      for (var gi = 0; gi < CULLED_GROUPS.length; gi++) {
        var grpName = CULLED_GROUPS[gi];
        var grp = scene.getObjectByName(grpName);
        if (!grp) continue;
        var isSkyline = grpName === 'Skyline';

        grp.traverse(function (obj) {
          if (!obj.isMesh || !obj.geometry) return;
          if (!obj.geometry.boundingSphere) {
            try {
              obj.geometry.computeBoundingSphere();
            } catch (e) {}
          }
          var bs = obj.geometry.boundingSphere;
          var rad = bs ? bs.radius : 0;
          if (obj.matrixWorld) {
            var e = obj.matrixWorld.elements;
            var ms = Math.max(
              Math.hypot(e[0], e[1], e[2]),
              Math.hypot(e[4], e[5], e[6]),
              Math.hypot(e[8], e[9], e[10])
            );
            if (ms > 0) rad *= ms;
          }

          if (obj.isInstancedMesh) {
            // Do not hide whole instanced batches using their origin
            return;
          }

          if (obj.matrixWorld) {
            tmpPos.setFromMatrixPosition(obj.matrixWorld);
          } else {
            obj.getWorldPosition(tmpPos);
          }
          var dx = tmpPos.x - cx;
          var dz = tmpPos.z - cz;
          var dSq = dx * dx + dz * dz;
          var effectiveDraw = g.drawDist + rad;

          if (!isSkyline || !/willis/i.test(obj.name || '')) {
            var tooFar = dSq > effectiveDraw * effectiveDraw;
            if (tooFar) {
              if (!obj.userData.__distCulled) {
                obj.userData.__distCulled = true;
                obj.userData.__origVisibleBeforeCull = obj.visible;
              }
              obj.visible = false;
              distCulled++;
            } else if (obj.userData.__distCulled) {
              obj.userData.__distCulled = false;
              obj.visible = obj.userData.__origVisibleBeforeCull !== false;
            }
          }

          if (!obj.userData.__shadowLocked) {
            if (obj.userData.__origCastShadow === undefined) {
              obj.userData.__origCastShadow = !!obj.castShadow;
            }
            if (obj.userData.__origCastShadow) {
              var sLim = g.shadowDist + Math.min(rad, 10);
              var sFar = dSq > sLim * sLim;
              obj.castShadow = !sFar;
              if (sFar) shadowCulled++;
            }
          }
        });
      }

      g.distCulledCount = distCulled;
      g.shadowDistCulledCount = shadowCulled;
      if (window.__SKY_CASTERS_DIRTY__) {
        window.__SKY_CASTERS_DIRTY__ = false;
        g.shadowKey = '';
        if (g.renderer && g.renderer.shadowMap) g.renderer.shadowMap.needsUpdate = true;
      }
      syncDirtyFlags();
    };

    g.setDrawDistance = function (d) {
      var next = Math.max(200, Math.min(3000, Number(d) || 920));
      g.drawDist = next;
      g._distKey = '';
      g.applyDrawDistance(true);
      return next;
    };

    g.setShadowDistance = function (d) {
      var next = Math.max(20, Math.min(140, Number(d) || (isIgpu ? 44 : 65)));
      g.shadowDist = next;
      applyShadowBox();
      g._distKey = '';
      g.applyDrawDistance(true);
      return next;
    };

    // Respect mx.__paused set by optimize.js on distant tree/bench AnimationMixers
    if (api.registry && typeof api.registry.update === 'function' && !api.registry.__skyMixersWrapped) {
      api.registry.__skyMixersWrapped = true;
      api.registry.update = function (dt) {
        if (!this.mixers) return;
        this.mixers.forEach(function (mx) {
          if (mx && !mx.__paused && typeof mx.update === 'function') {
            mx.update(dt);
          }
        });
      };
    }

    // Cache & throttle wet-road planar reflection pass (skips full Layer-0 re-render on stationary frames)
    function installReflectorHooks() {
      var rf = g.reflector;
      if (!rf || rf.__skyOptWrapped || typeof rf.onBeforeRender !== 'function') return;
      rf.__skyOptWrapped = true;
      var origOnBefore = rf.onBeforeRender.bind(rf);
      var lastRfKey = '';
      var lastRfEpoch = -1;
      var rfWarmup = 4;
      var rfHasCache = false;
      var rfMotionToggle = 0;
      var rfStale = false;

      rf.onBeforeRender = function (renderer, sc, camera, geometry, material, group) {
        if (sc && sc.overrideMaterial) return;
        syncDirtyFlags();
        var rt = typeof rf.getRenderTarget === 'function' ? rf.getRenderTarget() : null;
        var m = camera && camera.matrixWorld ? camera.matrixWorld.elements : cam.matrixWorld.elements;
        var sun = g.sunDir;
        var rfKey =
          (rt ? rt.width + 'x' + rt.height : '0x0') + '|' +
          m[0].toFixed(3) + ',' + m[1].toFixed(3) + ',' + m[2].toFixed(3) + ',' +
          m[4].toFixed(3) + ',' + m[5].toFixed(3) + ',' + m[6].toFixed(3) + ',' +
          m[8].toFixed(3) + ',' + m[9].toFixed(3) + ',' + m[10].toFixed(3) + ',' +
          m[12].toFixed(2) + ',' + m[13].toFixed(2) + ',' + m[14].toFixed(2) + '|' +
          (camera && camera.fov ? camera.fov.toFixed(2) : '') + '|' +
          (sun ? sun.x.toFixed(3) + ',' + sun.y.toFixed(3) + ',' + sun.z.toFixed(3) : '');

        var dirty = rfDirtyEpoch !== lastRfEpoch;
        if (dirty) {
          lastRfEpoch = rfDirtyEpoch;
          rfWarmup = Math.max(rfWarmup, 2);
        }
        if (rfWarmup > 0 || !rfHasCache || dirty) {
          if (rfWarmup > 0) rfWarmup--;
          lastRfKey = rfKey;
          rfHasCache = true;
          rfMotionToggle = 0;
          rfStale = false;
          return origOnBefore(renderer, sc, camera, geometry, material, group);
        }
        if (rfKey !== lastRfKey) {
          rfMotionToggle = (rfMotionToggle + 1) & 1;
          if (rfMotionToggle === 1) {
            lastRfKey = rfKey;
            rfStale = false;
            return origOnBefore(renderer, sc, camera, geometry, material, group);
          }
          rfStale = true;
          return;
        }
        if (rfStale) {
          rfStale = false;
          return origOnBefore(renderer, sc, camera, geometry, material, group);
        }
        // Stationary frame: keep exact cached tDiffuse & textureMatrix without re-rendering the scene
      };
    }

    // Optimize Post FX (GTAO + quarter-res Bloom + fused OutputPass + iGPU FXAA/no-sharpen)
    function applyComposerHooks() {
      if (g.outputPass) {
        g.outputPass.enabled = false;
      }
      if (g.grade && g.grade.uniforms) {
        if (g.grade.uniforms.uExposure && g.renderer) {
          g.grade.uniforms.uExposure.value = g.renderer.toneMappingExposure || 0.74;
        }
        if (g.grade.uniforms.uSharpen) {
          g.grade.uniforms.uSharpen.value = 0;
        }
        if (g.grade.uniforms.uWarm) {
          g.grade.uniforms.uWarm.value = 0.018;
        }
        if (g.grade.uniforms.uSat) {
          g.grade.uniforms.uSat.value = 0.94;
        }
        if (g.grade.uniforms.uContrast) {
          g.grade.uniforms.uContrast.value = 1.04;
        }
        if (g.grade.uniforms.uVignette) {
          g.grade.uniforms.uVignette.value = 0.22;
        }
      }
      if (g.bloom) {
        g.bloom.strength = 0.032;
        g.bloom.radius = 0.22;
        g.bloom.threshold = 4.2;
      }
      if (g.bloom && !g.bloom.__skyQuarterWrapped && typeof g.bloom.setSize === 'function') {
        g.bloom.__skyQuarterWrapped = true;
        var origBloomSetSize = g.bloom.setSize.bind(g.bloom);
        g.bloom.setSize = function (w, h) {
          return origBloomSetSize(Math.max(1, Math.round(w * 0.25)), Math.max(1, Math.round(h * 0.25)));
        };
        if (g.renderer) {
          var bsz = { x: 0, y: 0, set: function (x, y) { this.x = x; this.y = y; return this; } };
          g.renderer.getSize(bsz);
          if (bsz.x > 0 && bsz.y > 0) g.bloom.setSize(bsz.x, bsz.y);
        }
      }
      if (g.gtao && typeof g.gtao.render === 'function' && !g.gtao.__skyOptWrapped) {
        var gtao = g.gtao;
        gtao.__skyOptWrapped = true;
        var targetSamples = isIgpu ? 3 : 4;
        var targetPdSamples = 4;
        var targetPdRings = 1;
        if (typeof gtao.updateGtaoMaterial === 'function') {
          gtao.updateGtaoMaterial({
            radius: 0.35,
            distanceExponent: 1.5,
            thickness: 1.2,
            scale: 1,
            samples: targetSamples,
          });
        }
        if (typeof gtao.updatePdMaterial === 'function') {
          gtao.updatePdMaterial({
            samples: targetPdSamples,
            rings: targetPdRings,
          });
        }
        if (g.renderer && typeof gtao.setSize === 'function') {
          var sz = { x: 0, y: 0, set: function (x, y) { this.x = x; this.y = y; return this; } };
          g.renderer.getSize(sz);
          if (sz.x > 0 && sz.y > 0) gtao.setSize(sz.x, sz.y);
        }

        var origGtaoRender = gtao.render.bind(gtao);
        var lastCamKey = '';
        var lastGtaoEpoch = -1;
        var warmupFrames = 6;
        var hasValidCache = false;
        var motionToggle = 0;
        var aoStale = false;
        gtao.render = function (renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
          var outputMode = gtao.output;
          // Only apply cache/throttle in Default composite mode (blend AO onto scene color)
          if (outputMode !== 0 || !gtao.pdRenderTarget || !gtao.copyMaterial || !gtao.blendMaterial) {
            return origGtaoRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
          }
          syncDirtyFlags();
          var m = cam.matrixWorld.elements;
          var w = gtao.gtaoRenderTarget ? gtao.gtaoRenderTarget.width : 0;
          var h = gtao.gtaoRenderTarget ? gtao.gtaoRenderTarget.height : 0;
          var camKey =
            w + 'x' + h + '|' +
            m[0].toFixed(3) + ',' + m[1].toFixed(3) + ',' + m[2].toFixed(3) + ',' +
            m[4].toFixed(3) + ',' + m[5].toFixed(3) + ',' + m[6].toFixed(3) + ',' +
            m[8].toFixed(3) + ',' + m[9].toFixed(3) + ',' + m[10].toFixed(3) + ',' +
            m[12].toFixed(2) + ',' + m[13].toFixed(2) + ',' + m[14].toFixed(2) + '|' +
            (cam.fov ? cam.fov.toFixed(2) : '');
          var dirty = gtaoDirtyEpoch !== lastGtaoEpoch;
          if (dirty) {
            lastGtaoEpoch = gtaoDirtyEpoch;
            warmupFrames = Math.max(warmupFrames, 2);
          }
          if (warmupFrames > 0 || !hasValidCache || dirty) {
            if (warmupFrames > 0) warmupFrames--;
            lastCamKey = camKey;
            hasValidCache = true;
            motionToggle = 0;
            aoStale = false;
            return origGtaoRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
          }
          if (camKey !== lastCamKey) {
            motionToggle = (motionToggle + 1) & 1;
            if (motionToggle === 1) {
              // Motion throttle: recompute AO at most every 2nd frame while camera is moving
              lastCamKey = camKey;
              aoStale = false;
              return origGtaoRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
            }
            aoStale = true;
          } else if (aoStale) {
            // Camera settled after a throttled motion frame: refresh AO once for crisp stationary output
            aoStale = false;
            return origGtaoRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
          }
          // Stationary or throttled motion frame: reuse cached denoised AO texture with a single blend pass
          var dest = gtao.renderToScreen ? null : writeBuffer;
          gtao.copyMaterial.uniforms.tDiffuse.value = readBuffer.texture;
          gtao.copyMaterial.blending = 0;
          gtao._renderPass(renderer, gtao.copyMaterial, dest);
          gtao.blendMaterial.uniforms.intensity.value = gtao.blendIntensity;
          gtao.blendMaterial.uniforms.tDiffuse.value = gtao.pdRenderTarget.texture;
          gtao._renderPass(renderer, gtao.blendMaterial, dest);
        };
      }
      installReflectorHooks();
    }

    // Wrap buildComposer & setQuality so iGPU uses FXAA (single-pass) + 0.25 aoScale and all hooks re-apply
    function enforceIgpuPreset() {
      if (!isIgpu || !g.preset) return false;
      var changed = false;
      if (typeof g.preset.aoScale === 'number' && g.preset.aoScale > 0.35) {
        g.preset.aoScale = 0.35;
        changed = true;
      }
      if (typeof g.preset.reflectionScale === 'number' && g.preset.reflectionScale > 0.35) {
        g.preset.reflectionScale = 0.35;
        changed = true;
      }
      return changed;
    }

    if (typeof g.setReflections === 'function' && !g.__skyReflSetWrapped) {
      g.__skyReflSetWrapped = true;
      var origSetReflections = g.setReflections.bind(g);
      g.setReflections = function (on) {
        var res = origSetReflections(on);
        installReflectorHooks();
        rfDirtyEpoch++;
        return res;
      };
    }

    if (typeof g.setSunDirection === 'function' && !g.__skySunDirWrapped) {
      g.__skySunDirWrapped = true;
      var origSetSunDir = g.setSunDirection.bind(g);
      g.setSunDirection = function (dir) {
        var res = origSetSunDir(dir);
        if (window.__SKY_WORLD_REFLECTIONS__ && typeof window.__SKY_WORLD_REFLECTIONS__.bake === 'function') {
          window.__SKY_WORLD_REFLECTIONS__.bake();
        }
        rfDirtyEpoch++;
        gtaoDirtyEpoch++;
        return res;
      };
    }

    if (typeof g.buildComposer === 'function' && !g.__skyComposerWrapped) {
      g.__skyComposerWrapped = true;
      var origBuildComposer = g.buildComposer.bind(g);
      g.buildComposer = function () {
        enforceIgpuPreset();
        var res = origBuildComposer();
        applyComposerHooks();
        return res;
      };
    }

    if (typeof g.setQuality === 'function' && !g.__skyQualityWrapped) {
      g.__skyQualityWrapped = true;
      var origSetQuality = g.setQuality.bind(g);
      g.setQuality = function (q) {
        var res = origSetQuality(q);
        applyShadowMapCap();
        if (enforceIgpuPreset() && typeof g.buildComposer === 'function') {
          g.buildComposer();
        } else {
          applyComposerHooks();
        }
        rfDirtyEpoch++;
        gtaoDirtyEpoch++;
        return res;
      };
    }

    // Apply immediately on first load (switching SMAA -> FXAA and tighter aoScale on iGPU once)
    if (enforceIgpuPreset() && typeof g.buildComposer === 'function') {
      g.buildComposer();
      if (g.reflector && typeof g.setReflections === 'function' && g.reflectionsOn) {
        g.setReflections(true);
      }
    } else {
      applyComposerHooks();
    }

    // Wrap fitShadow to apply distance culling and tight shadow frustum
    if (typeof g.fitShadow === 'function' && !g.__skyFitWrapped) {
      g.__skyFitWrapped = true;
      var origFit = g.fitShadow.bind(g);
      g.fitShadow = function () {
        g.applyDrawDistance(false);
        return origFit();
      };
    }

    applyShadowBox();
    g.applyDrawDistance(true);
    window.__SKY_CITY_PERF_HOOKS__ = { active: true, isIntegratedGpu: isIgpu };
    if (window.console && console.info) {
      console.info(
        '[SkyCityPerf] Hooks active (iGPU=' +
          isIgpu +
          ', shadowMap=2048, drawDist=' +
          g.drawDist +
          'm, shadowDist=' +
          g.shadowDist +
          'm, shadowBox=' +
          g.shadowBox +
          'm)'
      );
    }
    return true;
  }

  var poll = setInterval(function () {
    try {
      if (install()) clearInterval(poll);
    } catch (e) {
      clearInterval(poll);
      if (window.console && console.warn) {
        console.warn('[SkyCityPerf] Hook init warning:', e);
      }
    }
  }, 150);
})();
