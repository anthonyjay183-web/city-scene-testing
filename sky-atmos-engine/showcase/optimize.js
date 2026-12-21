(function () {
  'use strict';

  if (window.__SKY_CITY_OPT__) return;

  var stats = {
    applied: false,
    lodsApplied: false,
    trisBefore: 0,
    trisAfter: 0,
    meshesBefore: 0,
    meshesAfter: 0,
    vehMeshesBefore: 0,
    vehMeshesAfter: 0,
    furnMeshesBefore: 0,
    furnMeshesAfter: 0,
    transmissionFixed: 0,
    clearcoatSimplified: 0,
    frontSideSet: 0,
    hiddenOccluded: 0,
    mergedMeshesSaved: 0,
    trafficMergedSaved: 0,
    lodCarsSwapped: 0,
    skinsBaked: 0,
    contactShadows: 0,
    treesOptimized: 0,
    treeMixersPaused: 0,
    treeInstancedSaved: 0,
    treeMorphsStripped: 0,
    furnInstancedSaved: 0,
    furnMixersPaused: 0,
    reflCulled: 0,
    shadowCulled: 0,
    vehTrisAfter: 0,
    treeTrisAfter: 0,
    furnTrisAfter: 0,
  };

  // Vehicles are optimized losslessly (zero triangles removed/hidden)
  var GLASS_MAT_RE = /(glass|windshield|window|okno|steklo|CGphong8SG1|CGphong1SG1|orange_glass|BACKHEADLIGHT_GLASS)/i;
  var HERO_NAMES = {
    'WD van': true,
    'Silver SUV': true,
    'Silver pickup': true,
    'Dark sedan': true,
  };
  var PLAZA_CENTER = { x: -20, z: 0 };

  var LOD_CAR_SPECS = {
    sedan: { url: '/assets/city/cars/car-sedan-lod.glb', dims: { x: 4.6, y: 1.47, z: 1.82 }, fit: 'length', defaultPaint: 1842206 },
    taxi: { url: '/assets/city/cars/car-sedan-lod.glb', dims: { x: 4.8, y: 1.5, z: 1.85 }, fit: 'length', defaultPaint: 0xf2b705 },
    pickup: { url: '/assets/city/cars/car-pickup-lod.glb', dims: { x: 5.9, y: 1.96, z: 2.03 }, fit: 'height', defaultPaint: 0xb9b9b6 },
    suv: { url: '/assets/city/cars/car-suv-lod.glb', dims: { x: 5.1, y: 1.9, z: 2.0 }, fit: 'length', defaultPaint: 0xb5b3ae },
  };

  function triCountOf(geom) {
    if (!geom || !geom.attributes || !geom.attributes.position) return 0;
    return geom.index ? geom.index.count / 3 : geom.attributes.position.count / 3;
  }

  function distXZ(x, z, cx, cz) {
    return Math.hypot(x - cx, z - cz);
  }

  function worldRadiusOf(THREE, obj) {
    if (!obj || !obj.geometry) return 0;
    if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
    var bs = obj.geometry.boundingSphere;
    if (!bs) return 0;
    var s = obj.scale;
    var maxScale = Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)) || 1;
    if (obj.matrixWorld) {
      var e = obj.matrixWorld.elements;
      var sx = Math.hypot(e[0], e[1], e[2]);
      var sy = Math.hypot(e[4], e[5], e[6]);
      var sz = Math.hypot(e[8], e[9], e[10]);
      maxScale = Math.max(sx, sy, sz) || maxScale;
    }
    return bs.radius * maxScale;
  }

  // Shared vertex-color PBR material buckets reused across foreground vehicles & street furniture
  function createSharedOpaqueMaterials(THREE) {
    return {
      chrome: new THREE.MeshStandardMaterial({
        name: '__opt_vc_chrome',
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.16,
        metalness: 0.90,
        envMapIntensity: 1.5,
        side: THREE.FrontSide,
      }),
      glossy: new THREE.MeshStandardMaterial({
        name: '__opt_vc_glossy',
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.22,
        metalness: 0.35,
        envMapIntensity: 1.35,
        side: THREE.FrontSide,
      }),
      satin: new THREE.MeshStandardMaterial({
        name: '__opt_vc_satin',
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.55,
        metalness: 0.12,
        envMapIntensity: 1.0,
        side: THREE.FrontSide,
      }),
      matte: new THREE.MeshStandardMaterial({
        name: '__opt_vc_matte',
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.04,
        envMapIntensity: 0.70,
        side: THREE.FrontSide,
      }),
      trafficPaint: new THREE.MeshStandardMaterial({
        name: '__opt_traffic_paint',
        color: 0xffffff,
        roughness: 0.24,
        metalness: 0.35,
        envMapIntensity: 1.35,
        side: THREE.FrontSide,
      }),
    };
  }

  // Dedicated vehicle PBR buckets so car exteriors receive real-world CubeCamera PMREM reflections
  // without altering street furniture, walls, or skyline lighting.
  // Note: explicit mat.envMap bypasses scene.environmentIntensity (0.3), so intensities are calibrated directly.
  function createVehicleSharedMaterials(THREE) {
    return {
      chrome: new THREE.MeshStandardMaterial({
        name: '__opt_veh_chrome',
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.06,
        metalness: 0.94,
        envMapIntensity: 1.15,
        side: THREE.FrontSide,
      }),
      glossy: new THREE.MeshStandardMaterial({
        name: '__opt_veh_glossy',
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.085,
        metalness: 0.42,
        envMapIntensity: 0.96,
        side: THREE.FrontSide,
      }),
      satin: new THREE.MeshStandardMaterial({
        name: '__opt_veh_satin',
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.38,
        metalness: 0.16,
        envMapIntensity: 0.48,
        side: THREE.FrontSide,
      }),
      matte: new THREE.MeshStandardMaterial({
        name: '__opt_veh_matte',
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.84,
        metalness: 0.04,
        envMapIntensity: 0.30,
        side: THREE.FrontSide,
      }),
    };
  }

  var _worldReflState = {
    pmrem: null,
    envRT: null,
    vehSharedMats: null,
    api: null,
    THREE: null,
  };

  function applyWorldEnvMap(THREE, scene, vehSharedMats, envTex) {
    if (!envTex) return 0;
    var applied = 0;
    if (vehSharedMats) {
      ['chrome', 'glossy', 'satin', 'matte'].forEach(function (k) {
        if (vehSharedMats[k]) {
          vehSharedMats[k].envMap = envTex;
          vehSharedMats[k].needsUpdate = true;
          applied++;
        }
      });
    }

    var seenMats = new Set();
    var vehGroup = scene.getObjectByName('Vehicles');
    if (vehGroup) {
      vehGroup.traverse(function (obj) {
        if (!obj.isMesh || !obj.material) return;
        if (obj.userData && obj.userData.__contactShadow) return;
        var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (var i = 0; i < mats.length; i++) {
          var mat = mats[i];
          if (!mat || seenMats.has(mat.uuid) || mat.isMeshBasicMaterial) continue;
          seenMats.add(mat.uuid);
          var mName = mat.name || '';
          var isSharedVehBucket = /^__opt_veh_/.test(mName);
          if (isSharedVehBucket) continue;

          var isGlass = GLASS_MAT_RE.test(mName) || (mat.transparent && !/decal|sticker|badge|logo|sign/i.test(mName));
          mat.envMap = envTex;
          if (isGlass) {
            if (mat.color && !/orange|red|amber|tail/i.test(mName)) {
              mat.color.setHex(0x0d1520);
            }
            mat.roughness = 0.025;
            mat.metalness = Math.max(typeof mat.metalness === 'number' ? mat.metalness : 0.24, 0.24);
            mat.opacity = /orange|amber/i.test(mName) ? 0.90 : 0.56;
            mat.envMapIntensity = 1.08;
            mat.depthWrite = false;
            if (/orange|amber/i.test(mName) && mat.emissive) {
              mat.emissive.setHex(0xff7a18);
              mat.emissiveIntensity = 1.1;
            }
          } else if (/front_headlights|right_front_light/i.test(mName)) {
            if (mat.color) mat.color.setHex(0xfff4dc);
            if (mat.emissive) {
              mat.emissive.setHex(0xffe6b8);
              mat.emissiveIntensity = 3.2;
            }
            mat.roughness = 0.08;
            mat.envMapIntensity = 1.0;
          } else if (/interior|seat|salon|dash|staring/i.test(mName)) {
            if (mat.emissive) {
              mat.emissive.setHex(0x5c3a1c);
              mat.emissiveIntensity = 0.92;
            }
            mat.envMapIntensity = Math.min(typeof mat.envMapIntensity === 'number' ? mat.envMapIntensity : 0.30, 0.30);
          } else if (/tire|tyre|rubber|matt|matte|carpet|plastic/i.test(mName)) {
            mat.envMapIntensity = Math.min(typeof mat.envMapIntensity === 'number' ? mat.envMapIntensity : 0.32, 0.32);
          } else {
            // Textured exterior paint, chrome trims, headlights, and body decals
            var isChrome = /chrome|mirror|metal|rim|wheel|alloy/i.test(mName);
            mat.envMapIntensity = isChrome ? 1.15 : 0.88;
            if (!mat.roughnessMap && typeof mat.roughness === 'number') {
              mat.roughness = Math.min(mat.roughness, isChrome ? 0.07 : 0.11);
            }
          }
          mat.needsUpdate = true;
          applied++;
        }
      });
    }

    // Also reflect the real skyline/street world on all building facades, glass, and metallic trim
    ['Skyline', 'Street Walls'].forEach(function (gName) {
      var grp = scene.getObjectByName(gName);
      if (!grp) return;
      grp.traverse(function (obj) {
        if (!obj.isMesh || !obj.material) return;
        var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (var i = 0; i < mats.length; i++) {
          var mat = mats[i];
          if (!mat || seenMats.has(mat.uuid) || mat.isMeshBasicMaterial) continue;
          var mName = mat.name || '';
          var isGlass = GLASS_MAT_RE.test(mName);
          var isPackFacade = mName === 'material' || /pack_bldg|skyline|midrise/i.test(obj.name || '');
          var isProcFacade = /^facade_/i.test(mName);
          var isTrimMetal = (mat.metalness || 0) >= 0.5 && !/^__opt_/.test(mName);
          if (!isGlass && !isPackFacade && !isProcFacade && !isTrimMetal) continue;
          seenMats.add(mat.uuid);
          mat.envMap = envTex;
          if (isGlass) {
            mat.envMapIntensity = Math.max(mat.envMapIntensity || 0, 1.35);
            mat.roughness = Math.min(typeof mat.roughness === 'number' ? mat.roughness : 0.12, 0.12);
          } else if (isPackFacade) {
            mat.envMapIntensity = Math.max(mat.envMapIntensity || 0, 1.65);
          } else if (isProcFacade) {
            mat.envMapIntensity = Math.max(mat.envMapIntensity || 0, /darkTower|glass/i.test(mName) ? 1.55 : 1.25);
          } else if (isTrimMetal) {
            mat.envMapIntensity = Math.max(mat.envMapIntensity || 0, 1.4);
          }
          mat.needsUpdate = true;
          applied++;
        }
      });
    });

    return applied;
  }

  function bakeVehicleWorldReflections(THREE, api, vehSharedMats) {
    if (!THREE || !api || !api.scene || !api.graphics || !api.graphics.renderer) return false;
    if (typeof THREE.CubeCamera !== 'function' || typeof THREE.WebGLCubeRenderTarget !== 'function') return false;

    var g = api.graphics;
    var renderer = g.renderer;
    var scene = api.scene;
    var isIgpu = !!g.isIntegratedGpu;
    var res = isIgpu ? 256 : 512;

    var pmrem = g.pmrem || _worldReflState.pmrem;
    if (!pmrem && typeof THREE.PMREMGenerator === 'function') {
      pmrem = new THREE.PMREMGenerator(renderer);
      if (typeof pmrem.compileCubemapShader === 'function') pmrem.compileCubemapShader();
      _worldReflState.pmrem = pmrem;
    }
    if (!pmrem || typeof pmrem.fromCubemap !== 'function') return false;

    var useHalfFloat = !!(THREE.HalfFloatType && renderer.capabilities && renderer.capabilities.isWebGL2);
    var cubeRT = new THREE.WebGLCubeRenderTarget(res, {
      type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    var cubeCam = new THREE.CubeCamera(0.4, 2200, cubeRT);
    // Centered at hood/window height between WD van, Silver SUV, Silver pickup, and Dark sedan
    cubeCam.position.set(-7.0, 1.35, -1.5);
    cubeCam.layers.enable(3);
    if (cubeCam.children) {
      for (var ci = 0; ci < cubeCam.children.length; ci++) {
        if (cubeCam.children[ci] && cubeCam.children[ci].layers) {
          cubeCam.children[ci].layers.enable(3);
        }
      }
    }

    var vehGroup = scene.getObjectByName('Vehicles');
    var prevVehVis = vehGroup ? vehGroup.visible : true;
    var prevReflVis = g.reflector ? g.reflector.visible : false;
    var prevShadowAuto = renderer.shadowMap ? renderer.shadowMap.autoUpdate : true;
    var meadowSkyMesh = window.__SKY_MEADOW_SKY__ && window.__SKY_MEADOW_SKY__.mesh ? window.__SKY_MEADOW_SKY__.mesh : null;
    var prevCloudsPos = g.clouds && g.clouds.position ? g.clouds.position.clone() : null;
    var prevMeadowSkyPos = meadowSkyMesh && meadowSkyMesh.position ? meadowSkyMesh.position.clone() : null;
    var prevRT = renderer.getRenderTarget ? renderer.getRenderTarget() : null;

    var newEnvRT = null;
    try {
      if (vehGroup) vehGroup.visible = false;
      if (g.reflector) g.reflector.visible = false;
      if (g.clouds && g.clouds.position) g.clouds.position.copy(cubeCam.position);
      if (meadowSkyMesh && meadowSkyMesh.position) meadowSkyMesh.position.copy(cubeCam.position);
      if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;

      scene.add(cubeCam);
      cubeCam.update(renderer, scene);
      scene.remove(cubeCam);

      newEnvRT = pmrem.fromCubemap(cubeRT.texture);
    } catch (e) {
      if (window.console && console.warn) {
        console.warn('[SkyCityOpt] World reflection probe warning:', e);
      }
    } finally {
      if (cubeCam.parent) cubeCam.parent.remove(cubeCam);
      if (vehGroup) vehGroup.visible = prevVehVis;
      if (g.reflector) g.reflector.visible = prevReflVis;
      if (g.clouds && prevCloudsPos) g.clouds.position.copy(prevCloudsPos);
      if (meadowSkyMesh && prevMeadowSkyPos) meadowSkyMesh.position.copy(prevMeadowSkyPos);
      if (renderer.shadowMap) renderer.shadowMap.autoUpdate = prevShadowAuto;
      if (renderer.setRenderTarget) renderer.setRenderTarget(prevRT);
      cubeRT.dispose();
    }

    if (!newEnvRT || !newEnvRT.texture) return false;
    if (_worldReflState.envRT && _worldReflState.envRT !== newEnvRT) {
      _worldReflState.envRT.dispose();
    }
    _worldReflState.envRT = newEnvRT;
    _worldReflState.vehSharedMats = vehSharedMats || _worldReflState.vehSharedMats;
    _worldReflState.api = api;
    _worldReflState.THREE = THREE;

    var count = applyWorldEnvMap(THREE, scene, _worldReflState.vehSharedMats, newEnvRT.texture);
    window.__SKY_RF_DIRTY__ = true;
    window.__SKY_WORLD_REFLECTIONS__ = {
      active: true,
      resolution: res,
      materialsUpdated: count,
      envMap: newEnvRT.texture,
      bake: function () {
        return bakeVehicleWorldReflections(_worldReflState.THREE, _worldReflState.api, _worldReflState.vehSharedMats);
      },
    };
    if (window.console && console.info) {
      console.info(
        '[SkyCityOpt] World reflections baked (' + res + 'px cube -> PMREM, ' + count + ' exterior/window materials updated).'
      );
    }
    return true;
  }

  function isMergeableUntexturedOpaque(mat) {
    if (!mat || Array.isArray(mat)) return false;
    if (mat.isMeshBasicMaterial) return false;
    if (mat.transparent || mat.alphaTest > 0) return false;
    if (GLASS_MAT_RE.test(mat.name || '')) return false;
    if (
      mat.map ||
      mat.normalMap ||
      mat.roughnessMap ||
      mat.metalnessMap ||
      mat.emissiveMap ||
      mat.aoMap ||
      mat.bumpMap
    ) {
      return false;
    }
    if (mat.emissive && (mat.emissiveIntensity === undefined || mat.emissiveIntensity > 0.05)) {
      var eSum = (mat.emissive.r || 0) + (mat.emissive.g || 0) + (mat.emissive.b || 0);
      if (eSum > 0.05) return false;
    }
    return true;
  }

  function classifyOpaqueBucket(mat) {
    var r = typeof mat.roughness === 'number' ? mat.roughness : 0.5;
    var m = typeof mat.metalness === 'number' ? mat.metalness : 0.1;
    if (m >= 0.65 && r <= 0.45) return 'chrome';
    if (r <= 0.42) return 'glossy';
    if (r <= 0.72) return 'satin';
    return 'matte';
  }

  function buildMergedGeometry(THREE, items, opts) {
    opts = opts || {};
    var includeColors = !!opts.includeColors;
    var includeUvs = !!opts.includeUvs;
    var totalVerts = 0;

    for (var i = 0; i < items.length; i++) {
      var g0 = items[i].geom;
      if (!g0 || !g0.attributes || !g0.attributes.position) continue;
      totalVerts += g0.index ? g0.index.count : g0.attributes.position.count;
    }
    if (totalVerts <= 0) return null;

    var posOut = new Float32Array(totalVerts * 3);
    var norOut = new Float32Array(totalVerts * 3);
    var colOut = includeColors ? new Float32Array(totalVerts * 3) : null;
    var uvOut = includeUvs ? new Float32Array(totalVerts * 2) : null;

    var vOffset = 0;
    var normMat = new THREE.Matrix3();
    var tmpA = new THREE.Vector3();
    var tmpB = new THREE.Vector3();
    var tmpC = new THREE.Vector3();
    var e1 = new THREE.Vector3();
    var e2 = new THREE.Vector3();
    var fn = new THREE.Vector3();
    var tmpN = new THREE.Vector3();

    for (var mIdx = 0; mIdx < items.length; mIdx++) {
      var item = items[mIdx];
      var geom = item.geom;
      if (!geom || !geom.attributes || !geom.attributes.position) continue;
      var localMat = item.localMat;
      var det = localMat.determinant();
      var flipWinding = det < 0;
      if (Math.abs(det) > 1e-8) normMat.getNormalMatrix(localMat);
      else normMat.identity();

      var pos = geom.attributes.position;
      var nor = geom.attributes.normal;
      var col = geom.attributes.color;
      var uv = geom.attributes.uv;
      var idx = geom.index;
      var count = idx ? idx.count : pos.count;

      var mr = 1, mg = 1, mb = 1;
      if (item.bakeColor && item.mat && item.mat.color) {
        mr = isFinite(item.mat.color.r) ? item.mat.color.r : 1;
        mg = isFinite(item.mat.color.g) ? item.mat.color.g : 1;
        mb = isFinite(item.mat.color.b) ? item.mat.color.b : 1;
      }

      for (var t = 0; t + 2 < count; t += 3) {
        var i0 = idx ? idx.getX(t) : t;
        var i1 = idx ? idx.getX(flipWinding ? t + 2 : t + 1) : (flipWinding ? t + 2 : t + 1);
        var i2 = idx ? idx.getX(flipWinding ? t + 1 : t + 2) : (flipWinding ? t + 1 : t + 2);

        tmpA.fromBufferAttribute(pos, i0).applyMatrix4(localMat);
        tmpB.fromBufferAttribute(pos, i1).applyMatrix4(localMat);
        tmpC.fromBufferAttribute(pos, i2).applyMatrix4(localMat);

        var p0 = (vOffset + t) * 3;
        var p1 = p0 + 3;
        var p2 = p0 + 6;
        posOut[p0] = isFinite(tmpA.x) ? tmpA.x : 0;
        posOut[p0 + 1] = isFinite(tmpA.y) ? tmpA.y : 0;
        posOut[p0 + 2] = isFinite(tmpA.z) ? tmpA.z : 0;
        posOut[p1] = isFinite(tmpB.x) ? tmpB.x : 0;
        posOut[p1 + 1] = isFinite(tmpB.y) ? tmpB.y : 0;
        posOut[p1 + 2] = isFinite(tmpB.z) ? tmpB.z : 0;
        posOut[p2] = isFinite(tmpC.x) ? tmpC.x : 0;
        posOut[p2 + 1] = isFinite(tmpC.y) ? tmpC.y : 0;
        posOut[p2 + 2] = isFinite(tmpC.z) ? tmpC.z : 0;

        if (nor) {
          var indices = [i0, i1, i2];
          for (var cIdx = 0; cIdx < 3; cIdx++) {
            tmpN.fromBufferAttribute(nor, indices[cIdx]).applyMatrix3(normMat);
            var nLen = tmpN.length();
            if (nLen > 1e-6 && isFinite(nLen)) tmpN.divideScalar(nLen);
            else tmpN.set(0, 1, 0);
            var np = p0 + cIdx * 3;
            norOut[np] = tmpN.x;
            norOut[np + 1] = tmpN.y;
            norOut[np + 2] = tmpN.z;
          }
        } else {
          e1.subVectors(tmpB, tmpA);
          e2.subVectors(tmpC, tmpA);
          fn.crossVectors(e1, e2);
          var fl = fn.length();
          if (fl > 1e-8 && isFinite(fl)) fn.divideScalar(fl);
          else fn.set(0, 1, 0);
          for (var fIdx = 0; fIdx < 3; fIdx++) {
            var fp = p0 + fIdx * 3;
            norOut[fp] = fn.x;
            norOut[fp + 1] = fn.y;
            norOut[fp + 2] = fn.z;
          }
        }

        if (colOut) {
          var cVerts = [i0, i1, i2];
          for (var k = 0; k < 3; k++) {
            var cp = p0 + k * 3;
            if (col) {
              var vi = cVerts[k];
              var cr = col.getX(vi);
              var cg = col.getY(vi);
              var cb = col.getZ(vi);
              colOut[cp] = (isFinite(cr) ? cr : 1) * mr;
              colOut[cp + 1] = (isFinite(cg) ? cg : 1) * mg;
              colOut[cp + 2] = (isFinite(cb) ? cb : 1) * mb;
            } else {
              colOut[cp] = mr;
              colOut[cp + 1] = mg;
              colOut[cp + 2] = mb;
            }
          }
        }

        if (uvOut && uv) {
          var uVerts = [i0, i1, i2];
          for (var u = 0; u < 3; u++) {
            var up = (vOffset + t + u) * 2;
            var uvi = uVerts[u];
            uvOut[up] = isFinite(uv.getX(uvi)) ? uv.getX(uvi) : 0;
            uvOut[up + 1] = isFinite(uv.getY(uvi)) ? uv.getY(uvi) : 0;
          }
        }
      }

      vOffset += Math.floor(count / 3) * 3;
    }

    if (vOffset <= 0) return null;
    if (vOffset !== totalVerts) {
      posOut = posOut.subarray(0, vOffset * 3);
      norOut = norOut.subarray(0, vOffset * 3);
      if (colOut) colOut = colOut.subarray(0, vOffset * 3);
      if (uvOut) uvOut = uvOut.subarray(0, vOffset * 2);
    }

    var merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(norOut, 3));
    if (colOut) merged.setAttribute('color', new THREE.BufferAttribute(colOut, 3));
    if (uvOut) merged.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }

  function createContactShadowTexture() {
    var size = 128;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.scale(1.0, 0.88);
    var grad = ctx.createRadialGradient(0, 0, size * 0.14, 0, 0, size * 0.52);
    grad.addColorStop(0.0, 'rgba(6, 10, 14, 0.72)');
    grad.addColorStop(0.55, 'rgba(6, 10, 14, 0.44)');
    grad.addColorStop(0.82, 'rgba(6, 10, 14, 0.14)');
    grad.addColorStop(1.0, 'rgba(6, 10, 14, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return canvas;
  }

  function bakeStaticSkinnedMesh(THREE, skinned) {
    if (!skinned || !skinned.isSkinnedMesh || !skinned.geometry || !skinned.skeleton) return null;
    try {
      skinned.updateMatrixWorld(true);
      skinned.skeleton.update();
      var src = skinned.geometry;
      var pos = src.attributes.position;
      if (!pos) return null;
      var nor = src.attributes.normal;
      var uv = src.attributes.uv;
      var hasSkin = !!src.attributes.skinIndex && !!src.attributes.skinWeight;
      var vCount = pos.count;

      var newPos = new Float32Array(vCount * 3);
      var newNor = nor ? new Float32Array(vCount * 3) : null;
      var newUv = uv ? new Float32Array(vCount * 2) : null;
      var v = new THREE.Vector3();
      var n = new THREE.Vector3();

      for (var i = 0; i < vCount; i++) {
        v.fromBufferAttribute(pos, i);
        if (hasSkin && typeof skinned.applyBoneTransform === 'function') {
          skinned.applyBoneTransform(i, v);
        }
        newPos[i * 3] = isFinite(v.x) ? v.x : 0;
        newPos[i * 3 + 1] = isFinite(v.y) ? v.y : 0;
        newPos[i * 3 + 2] = isFinite(v.z) ? v.z : 0;
        if (newNor && nor) {
          n.fromBufferAttribute(nor, i);
          var len = n.length();
          if (len > 1e-6 && isFinite(len)) n.divideScalar(len);
          else n.set(0, 1, 0);
          newNor[i * 3] = n.x;
          newNor[i * 3 + 1] = n.y;
          newNor[i * 3 + 2] = n.z;
        }
        if (newUv && uv) {
          newUv[i * 2] = isFinite(uv.getX(i)) ? uv.getX(i) : 0;
          newUv[i * 2 + 1] = isFinite(uv.getY(i)) ? uv.getY(i) : 0;
        }
      }

      var geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
      if (newNor) geom.setAttribute('normal', new THREE.BufferAttribute(newNor, 3));
      if (newUv) geom.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
      if (src.index) geom.setIndex(src.index.clone());
      geom.computeBoundingBox();
      geom.computeBoundingSphere();

      var mesh = new THREE.Mesh(geom, skinned.material);
      mesh.name = skinned.name;
      mesh.position.copy(skinned.position);
      mesh.quaternion.copy(skinned.quaternion);
      mesh.scale.copy(skinned.scale);
      mesh.castShadow = skinned.castShadow;
      mesh.receiveShadow = skinned.receiveShadow;
      mesh.layers.mask = skinned.layers.mask;
      if (skinned.parent) {
        skinned.parent.add(mesh);
        skinned.parent.remove(skinned);
      }
      stats.skinsBaked++;
      return mesh;
    } catch (e) {
      return null;
    }
  }

  function tuneVehicleMaterial(THREE, mat) {
    if (!mat) return;
    var name = mat.name || '';
    var dirty = false;

    if (typeof mat.transmission === 'number' && mat.transmission > 0) {
      mat.transmission = 0;
      if (typeof mat.thickness === 'number') mat.thickness = 0;
      mat.transparent = true;
      mat.opacity = 0.84;
      mat.depthWrite = false;
      mat.roughness = Math.min(typeof mat.roughness === 'number' ? mat.roughness : 0.1, 0.1);
      mat.metalness = Math.max(typeof mat.metalness === 'number' ? mat.metalness : 0.2, 0.25);
      mat.envMapIntensity = Math.max(mat.envMapIntensity || 1, 1.35);
      if (mat.color && name !== 'orange_glass') mat.color.setHex(0x0d131a);
      dirty = true;
      stats.transmissionFixed++;
    } else if (GLASS_MAT_RE.test(name) && mat.transparent) {
      if (mat.color && !/orange|red|amber|tail/i.test(name)) {
        mat.color.setHex(0x0d131a);
      }
      mat.opacity = Math.max(mat.opacity || 0.72, 0.84);
      mat.depthWrite = false;
      mat.roughness = Math.min(typeof mat.roughness === 'number' ? mat.roughness : 0.1, 0.12);
      mat.envMapIntensity = Math.max(mat.envMapIntensity || 1, 1.35);
    }

    if (typeof mat.clearcoat === 'number' && mat.clearcoat > 0) {
      mat.clearcoat = 0;
      mat.clearcoatRoughness = 0;
      mat.roughness = Math.min(typeof mat.roughness === 'number' ? mat.roughness : 0.25, 0.24);
      mat.metalness = Math.max(typeof mat.metalness === 'number' ? mat.metalness : 0.35, 0.38);
      mat.envMapIntensity = Math.max(mat.envMapIntensity || 1, 1.45);
      dirty = true;
      stats.clearcoatSimplified++;
    }

    if (!mat.transparent && mat.side !== THREE.FrontSide) {
      mat.side = THREE.FrontSide;
      dirty = true;
      stats.frontSideSet++;
    }

    if (dirty) mat.needsUpdate = true;
  }

  function mergeVehicleGroup(THREE, rootObj, sharedMats, isFarParked) {
    rootObj.updateMatrixWorld(true);
    var invRoot = new THREE.Matrix4().copy(rootObj.matrixWorld).invert();
    var vcBuckets = { chrome: [], glossy: [], satin: [], matte: [] };
    var exactBuckets = new Map();

    rootObj.traverse(function (obj) {
      if (!obj.isMesh || !obj.visible || obj.isInstancedMesh || obj.isSkinnedMesh) return;
      if (obj.userData && obj.userData.__contactShadow) return;
      if (Array.isArray(obj.material) || !obj.geometry || !obj.geometry.attributes.position) return;
      var mat = obj.material;
      if (isMergeableUntexturedOpaque(mat)) {
        var bName = classifyOpaqueBucket(mat);
        vcBuckets[bName].push(obj);
      } else {
        var hasU = !!obj.geometry.attributes.uv;
        var key = mat.uuid + '|' + (hasU ? 'U' : '');
        var list = exactBuckets.get(key);
        if (!list) {
          list = { mat: mat, hasU: hasU, meshes: [] };
          exactBuckets.set(key, list);
        }
        list.meshes.push(obj);
      }
    });

    var container = null;
    var saved = 0;

    function ensureContainer() {
      if (!container) {
        container = new THREE.Group();
        container.name = '__merged_vehicle';
        rootObj.add(container);
      }
      return container;
    }

    var vcNames = ['chrome', 'glossy', 'satin', 'matte'];
    for (var bi = 0; bi < vcNames.length; bi++) {
      var bucketName = vcNames[bi];
      var meshes = vcBuckets[bucketName];
      if (!meshes.length) continue;
      var items = [];
      for (var i = 0; i < meshes.length; i++) {
        var m = meshes[i];
        items.push({
          geom: m.geometry,
          localMat: new THREE.Matrix4().multiplyMatrices(invRoot, m.matrixWorld),
          mat: m.material,
          bakeColor: true,
        });
      }
      var mergedGeo = buildMergedGeometry(THREE, items, { includeColors: true, includeUvs: false });
      if (!mergedGeo) continue;
      var mergedMesh = new THREE.Mesh(mergedGeo, sharedMats[bucketName]);
      mergedMesh.name = (rootObj.name || 'veh') + '_' + bucketName;
      var r = mergedGeo.boundingSphere ? mergedGeo.boundingSphere.radius : 0;
      // Keep main body silhouette shadow & wet reflection on glossy/satin body; skip dense chrome/matte tires & trim in shadow/refl passes
      var isBodyShadowBucket = bucketName === 'glossy' || (bucketName === 'satin' && r > 1.2);
      mergedMesh.castShadow = !isFarParked && isBodyShadowBucket && r > 0.65;
      if (!mergedMesh.castShadow) {
        mergedMesh.userData.__shadowLocked = true;
        stats.shadowCulled++;
      }
      mergedMesh.receiveShadow = !isFarParked;
      if (isFarParked || (bucketName !== 'glossy' && !(bucketName === 'satin' && r > 1.2))) {
        mergedMesh.layers.set(3);
        stats.reflCulled++;
      } else {
        mergedMesh.layers.set(0);
      }
      ensureContainer().add(mergedMesh);
      for (var k = 0; k < meshes.length; k++) {
        if (meshes[k].parent) meshes[k].parent.remove(meshes[k]);
      }
      saved += Math.max(0, meshes.length - 1);
    }

    exactBuckets.forEach(function (bucket) {
      if (bucket.meshes.length < 2) return;
      var items = [];
      for (var i = 0; i < bucket.meshes.length; i++) {
        var m = bucket.meshes[i];
        items.push({
          geom: m.geometry,
          localMat: new THREE.Matrix4().multiplyMatrices(invRoot, m.matrixWorld),
          mat: bucket.mat,
          bakeColor: false,
        });
      }
      var mergedGeo = buildMergedGeometry(THREE, items, { includeColors: false, includeUvs: bucket.hasU });
      if (!mergedGeo) return;
      var mergedMesh = new THREE.Mesh(mergedGeo, bucket.mat);
      mergedMesh.name = bucket.mat.name || 'merged_tex';
      var isGlass = GLASS_MAT_RE.test(bucket.mat.name || '') || !!bucket.mat.transparent;
      var rad = mergedGeo.boundingSphere ? mergedGeo.boundingSphere.radius : 0;
      mergedMesh.castShadow = !isFarParked && !isGlass && rad > 1.1;
      if (!mergedMesh.castShadow) {
        mergedMesh.userData.__shadowLocked = true;
        stats.shadowCulled++;
      }
      mergedMesh.receiveShadow = !isFarParked && !isGlass;
      if (isFarParked || isGlass || rad <= 1.1) {
        mergedMesh.layers.set(3);
        stats.reflCulled++;
      }
      ensureContainer().add(mergedMesh);
      for (var k = 0; k < bucket.meshes.length; k++) {
        if (bucket.meshes[k].parent) bucket.meshes[k].parent.remove(bucket.meshes[k]);
      }
      saved += bucket.meshes.length - 1;
    });

    stats.mergedMeshesSaved += saved;
  }

  // Convert a Body diffuse texture to grayscale luminance with bright highlights
  // so Three.js material.color / instanceColor tints any paint shade accurately.
  function makeTintableTexture(THREE, tex) {
    if (!tex || !tex.image) return tex;
    try {
      var img = tex.image;
      var w = img.width || img.naturalWidth || 256;
      var h = img.height || img.naturalHeight || 256;
      if (w < 2 || h < 2) return tex;
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      var id = ctx.getImageData(0, 0, w, h);
      var d = id.data;
      var maxL = 1;
      for (var i = 0; i < d.length; i += 4) {
        var l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (l > maxL) maxL = l;
      }
      // Normalize against bright panel pixels while preserving dark trim/seams
      var boost = maxL > 30 ? Math.min(2.2, 240 / maxL) : 1.0;
      for (var j = 0; j < d.length; j += 4) {
        var lum = (0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]) * boost;
        var out = lum > 255 ? 255 : lum < 0 ? 0 : lum;
        d[j] = out;
        d[j + 1] = out;
        d[j + 2] = out;
      }
      ctx.putImageData(id, 0, 0);
      var grayTex = new THREE.CanvasTexture(canvas);
      grayTex.colorSpace = THREE.SRGBColorSpace;
      grayTex.flipY = tex.flipY;
      grayTex.wrapS = tex.wrapS;
      grayTex.wrapT = tex.wrapT;
      grayTex.needsUpdate = true;
      return grayTex;
    } catch (e) {
      return tex;
    }
  }

  // Build compact 4-mesh template (Body, Wheels, Optics, Glass) from an artist-made car-*-lod.glb
  function buildLodTemplate(THREE, api, gltfScene, spec) {
    var fitted = api.fitObjectToSlot(gltfScene.clone(true), spec.dims, spec.fit);
    fitted.updateMatrixWorld(true);
    var invRoot = new THREE.Matrix4().copy(fitted.matrixWorld).invert();

    var bodyItems = [];
    var wheelItems = [];
    var opticsItems = [];
    var glassItems = [];
    var bodyMat = null;
    var wheelMat = null;
    var opticsMat = null;

    fitted.traverse(function (obj) {
      if (!obj.isMesh || !obj.geometry || Array.isArray(obj.material)) return;
      var mat = obj.material;
      var mName = (mat.name || '').toLowerCase();
      var item = {
        geom: obj.geometry,
        localMat: new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld),
        mat: mat,
        bakeColor: false,
      };
      if (mName.indexOf('glass') !== -1) {
        glassItems.push(item);
      } else if (mName.indexOf('optic') !== -1) {
        if (!opticsMat) opticsMat = mat;
        opticsItems.push(item);
      } else if (mName.indexOf('wheel') !== -1) {
        if (!wheelMat) wheelMat = mat;
        wheelItems.push(item);
      } else {
        if (!bodyMat) bodyMat = mat;
        bodyItems.push(item);
      }
    });

    var parts = [];
    if (bodyItems.length) {
      var bGeo = buildMergedGeometry(THREE, bodyItems, { includeColors: false, includeUvs: true });
      var bMat = bodyMat ? bodyMat.clone() : new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.3 });
      if (bMat.map) bMat.map = makeTintableTexture(THREE, bMat.map);
      bMat.color.setHex(0xffffff);
      bMat.roughness = 0.26;
      bMat.metalness = 0.32;
      bMat.envMapIntensity = 1.3;
      bMat.side = THREE.FrontSide;
      bMat.needsUpdate = true;
      parts.push({ key: 'body', geom: bGeo, mat: bMat, tintable: true });
    }
    if (wheelItems.length) {
      var wGeo = buildMergedGeometry(THREE, wheelItems, { includeColors: false, includeUvs: true });
      var wMat = wheelMat ? wheelMat.clone() : new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.75 });
      wMat.side = THREE.FrontSide;
      wMat.needsUpdate = true;
      parts.push({ key: 'wheels', geom: wGeo, mat: wMat, tintable: false });
    }
    if (opticsItems.length) {
      var oGeo = buildMergedGeometry(THREE, opticsItems, { includeColors: false, includeUvs: true });
      var oMat = opticsMat ? opticsMat.clone() : new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.2 });
      oMat.side = THREE.FrontSide;
      oMat.needsUpdate = true;
      parts.push({ key: 'optics', geom: oGeo, mat: oMat, tintable: false });
    }
    if (glassItems.length) {
      var gGeo = buildMergedGeometry(THREE, glassItems, { includeColors: false, includeUvs: false });
      var gMat = new THREE.MeshStandardMaterial({
        name: '__lod_glass',
        color: 0x0b1016,
        roughness: 0.12,
        metalness: 0.35,
        envMapIntensity: 1.4,
        side: THREE.FrontSide,
      });
      parts.push({ key: 'glass', geom: gGeo, mat: gMat, tintable: false });
    }
    return parts;
  }

  function applyDistantVehicleLods(THREE, api, scene, registry) {
    if (typeof api.loadExternalGlb !== 'function' || typeof api.fitObjectToSlot !== 'function') {
      return Promise.resolve(false);
    }
    var vehiclesGroup = scene.getObjectByName('Vehicles');
    if (!vehiclesGroup) return Promise.resolve(false);

    var hasTraffic = !!(registry && registry.batches && ['sedan', 'suv', 'taxi', 'pickup'].some(function (k) {
      var list = registry.batches.get(k);
      return list && list.some(function (b) { return b && b.items && b.items.length > 0; });
    }));
    var hasDistantSingle = vehiclesGroup.children.some(function (ch) {
      return ch && /Far parked|Parked sedan 2|Driving sedan/i.test(ch.name || '');
    });
    if (!hasTraffic && !hasDistantSingle) {
      stats.lodsApplied = true;
      return Promise.resolve(false);
    }

    var uniqueUrls = [
      '/assets/city/cars/car-sedan-lod.glb',
      '/assets/city/cars/car-pickup-lod.glb',
      '/assets/city/cars/car-suv-lod.glb',
    ];

    return Promise.all(uniqueUrls.map(function (u) { return api.loadExternalGlb(u); })).then(function (gltfs) {
      var gltfByUrl = {
        '/assets/city/cars/car-sedan-lod.glb': gltfs[0].scene,
        '/assets/city/cars/car-pickup-lod.glb': gltfs[1].scene,
        '/assets/city/cars/car-suv-lod.glb': gltfs[2].scene,
      };

      var templates = {};
      Object.keys(LOD_CAR_SPECS).forEach(function (typeKey) {
        var spec = LOD_CAR_SPECS[typeKey];
        var srcScene = gltfByUrl[spec.url];
        if (srcScene) {
          templates[typeKey] = buildLodTemplate(THREE, api, srcScene, spec);
        }
      });

      var rotQ = new THREE.Quaternion();
      var upAxis = new THREE.Vector3(0, 1, 0);
      var oneScale = new THREE.Vector3(1, 1, 1);
      var posV = new THREE.Vector3();
      var col = new THREE.Color();
      var m4 = new THREE.Matrix4();

      // 1. Replace Traffic (sedan/suv/taxi/pickup) batches with 4 clean InstancedMeshes each
      if (registry && registry.batches) {
        ['sedan', 'suv', 'taxi', 'pickup'].forEach(function (typeKey) {
          var batchList = registry.batches.get(typeKey);
          var parts = templates[typeKey];
          var spec = LOD_CAR_SPECS[typeKey];
          if (!batchList || !parts || !parts.length) return;

          for (var b = 0; b < batchList.length; b++) {
            var batch = batchList[b];
            if (!batch || !batch.group || !batch.items || !batch.items.length) continue;
            var grp = batch.group;
            var items = batch.items;

            while (grp.children.length) {
              var ch = grp.children[0];
              grp.remove(ch);
              if (ch.dispose) ch.dispose();
            }

            for (var p = 0; p < parts.length; p++) {
              var part = parts[p];
              if (!part.geom) continue;
              var inst = new THREE.InstancedMesh(part.geom, part.mat, items.length);
              inst.name = 'traffic_' + typeKey + '_lod_' + part.key;
              for (var k = 0; k < items.length; k++) {
                var it = items[k];
                rotQ.setFromAxisAngle(upAxis, it.rotY || 0);
                posV.set(it.x || 0, 0, it.z || 0);
                m4.compose(posV, rotQ, oneScale);
                inst.setMatrixAt(k, m4);
                if (part.tintable) {
                  col.setHex(it.paint !== undefined ? it.paint : spec.defaultPaint);
                  inst.setColorAt(k, col);
                }
              }
              inst.instanceMatrix.needsUpdate = true;
              if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
              inst.computeBoundingSphere();
              inst.castShadow = false;
              inst.receiveShadow = false;
              inst.userData.__shadowLocked = true;
              inst.layers.set(3); // Skip blurred wet-road reflection for far traffic
              inst.userData.selectable = false;
              grp.add(inst);
            }
            stats.lodCarsSwapped += items.length;
          }
        });
      }

      // 2. Replace distant single cars (Parked sedan 2 at 35m, Driving sedan at 58m, Far parked *) with clean 4-mesh LODs & no shadow casting
      var DISTANT_SINGLE = {
        'Parked sedan 2': { type: 'sedan', paint: 6033427, far: true },
        'Far parked sedan 1': { type: 'sedan', paint: 2764083, far: true },
        'Far parked sedan 2': { type: 'sedan', paint: 7040885, far: true },
        'Far parked SUV': { type: 'suv', paint: 0xb5b3ae, far: true },
        'Driving sedan': { type: 'sedan', paint: 0xd9d7d2, far: true },
      };

      for (var c = 0; c < vehiclesGroup.children.length; c++) {
        var anchor = vehiclesGroup.children[c];
        if (!anchor) continue;
        var cfg = DISTANT_SINGLE[anchor.name || ''];
        if (!cfg) continue;
        var lodParts = templates[cfg.type];
        if (!lodParts || !lodParts.length) continue;

        while (anchor.children.length) {
          anchor.remove(anchor.children[0]);
        }

        var content = new THREE.Group();
        content.name = '__content';
        for (var lp = 0; lp < lodParts.length; lp++) {
          var lPart = lodParts[lp];
          if (!lPart.geom) continue;
          var useMat = lPart.tintable ? lPart.mat.clone() : lPart.mat;
          if (lPart.tintable) {
            useMat.color.setHex(cfg.paint);
            useMat.needsUpdate = true;
          }
          var mesh = new THREE.Mesh(lPart.geom, useMat);
          mesh.name = anchor.name + '_' + lPart.key;
          mesh.castShadow = false;
          mesh.userData.__shadowLocked = true;
          mesh.receiveShadow = lPart.key !== 'glass';
          mesh.layers.set(3);
          content.add(mesh);
        }
        anchor.add(content);
        stats.lodCarsSwapped++;
      }

      stats.lodsApplied = true;
      window.__SKY_CASTERS_DIRTY__ = true;
      updateOptStats(api.scene);
      if (api.graphics && api.graphics.renderer && api.graphics.renderer.shadowMap) {
        api.graphics.renderer.shadowMap.needsUpdate = true;
      }
      window.__SKY_RF_DIRTY__ = true;

      if (window.console && console.info) {
        console.info(
          '[SkyCityOpt] Distant LOD swap complete: veh ' +
            stats.vehMeshesBefore + '->' + stats.vehMeshesAfter + ' meshes, ' +
            Math.round(stats.vehTrisAfter / 1000) + 'k tris (' +
            stats.lodCarsSwapped + ' distant cars).'
        );
      }
      return true;
    }).catch(function (err) {
      if (window.console && console.warn) {
        console.warn('[SkyCityOpt] Distant car LOD load warning:', err);
      }
      return false;
    });
  }

  function batchAnchorsIntoInstanced(THREE, parentGroup, anchors, batchName, opts) {
    if (!anchors || anchors.length < 2) return 0;
    opts = opts || {};
    parentGroup.updateMatrixWorld(true);
    var invParent = new THREE.Matrix4().copy(parentGroup.matrixWorld).invert();

    var refAnchor = anchors[0];
    var refMeshes = [];
    refAnchor.traverse(function (m) {
      if (m.isMesh && !m.isInstancedMesh && m.visible && !Array.isArray(m.material)) {
        refMeshes.push(m);
      }
    });
    if (!refMeshes.length) return 0;

    var anchorMeshes = [];
    for (var i = 0; i < anchors.length; i++) {
      var list = [];
      anchors[i].traverse(function (m) {
        if (m.isMesh && !m.isInstancedMesh && m.visible && !Array.isArray(m.material)) {
          list.push(m);
        }
      });
      if (list.length !== refMeshes.length) return 0;
      anchorMeshes.push(list);
    }

    var container = new THREE.Group();
    container.name = batchName;
    var mat4 = new THREE.Matrix4();
    var saved = 0;

    if (opts.mergeUntextured && opts.sharedMats) {
      refAnchor.updateMatrixWorld(true);
      var invRef = new THREE.Matrix4().copy(refAnchor.matrixWorld).invert();
      var vcBuckets = { chrome: [], glossy: [], satin: [], matte: [] };
      var otherIndices = [];

      for (var s = 0; s < refMeshes.length; s++) {
        var proto = refMeshes[s];
        var mat = proto.material;
        if (isMergeableUntexturedOpaque(mat)) {
          vcBuckets[classifyOpaqueBucket(mat)].push({
            geom: proto.geometry,
            localMat: new THREE.Matrix4().multiplyMatrices(invRef, proto.matrixWorld),
            mat: mat,
            bakeColor: true,
          });
        } else {
          otherIndices.push(s);
        }
      }

      var anchorWorlds = [];
      for (var a = 0; a < anchors.length; a++) {
        anchors[a].updateMatrixWorld(true);
        anchorWorlds.push(new THREE.Matrix4().multiplyMatrices(invParent, anchors[a].matrixWorld));
      }

      var created = 0;
      var vcNames = ['chrome', 'glossy', 'satin', 'matte'];
      for (var bi = 0; bi < vcNames.length; bi++) {
        var bKey = vcNames[bi];
        var bList = vcBuckets[bKey];
        if (!bList.length) continue;
        var mergedGeo = buildMergedGeometry(THREE, bList, { includeColors: true, includeUvs: false });
        if (!mergedGeo) continue;
        var inst = new THREE.InstancedMesh(mergedGeo, opts.sharedMats[bKey], anchors.length);
        inst.name = batchName + '_' + bKey;
        var rad = mergedGeo.boundingSphere ? mergedGeo.boundingSphere.radius : 0;
        inst.castShadow = typeof opts.mergedCastShadow === 'function'
          ? opts.mergedCastShadow(bKey, rad)
          : !!opts.mergedCastShadow;
        if (!inst.castShadow) inst.userData.__shadowLocked = true;
        inst.receiveShadow = !!opts.receiveShadow;
        if (opts.layer === 3 || (typeof opts.mergedLayer === 'function' && opts.mergedLayer(bKey, rad) === 3)) {
          inst.layers.set(3);
          stats.reflCulled += anchors.length;
        }
        for (var ak = 0; ak < anchors.length; ak++) {
          inst.setMatrixAt(ak, anchorWorlds[ak]);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        container.add(inst);
        created++;
      }

      for (var oi = 0; oi < otherIndices.length; oi++) {
        var idx = otherIndices[oi];
        var oProto = refMeshes[idx];
        var oMat = oProto.material;
        var oInst = new THREE.InstancedMesh(oProto.geometry, oMat, anchors.length);
        oInst.name = (oProto.name || 'part') + '_inst';
        oInst.castShadow = typeof opts.castShadow === 'function' ? opts.castShadow(oProto, oMat) : !!opts.castShadow;
        if (!oInst.castShadow) oInst.userData.__shadowLocked = true;
        oInst.receiveShadow = typeof opts.receiveShadow === 'function' ? opts.receiveShadow(oProto, oMat) : !!opts.receiveShadow;
        if (opts.layer === 3 || (typeof opts.layer === 'function' && opts.layer(oProto, oMat) === 3)) {
          oInst.layers.set(3);
          stats.reflCulled += anchors.length;
        }
        for (var oa = 0; oa < anchors.length; oa++) {
          var src = anchorMeshes[oa][idx];
          src.updateMatrixWorld(true);
          mat4.multiplyMatrices(invParent, src.matrixWorld);
          oInst.setMatrixAt(oa, mat4);
        }
        oInst.instanceMatrix.needsUpdate = true;
        oInst.computeBoundingSphere();
        container.add(oInst);
        created++;
      }

      saved = Math.max(0, refMeshes.length * anchors.length - created);
    } else {
      for (var rs = 0; rs < refMeshes.length; rs++) {
        var rProto = refMeshes[rs];
        var rMat = rProto.material;
        if (opts.onMaterial) opts.onMaterial(rMat, rProto);
        var rGeo = typeof opts.mapGeometry === 'function' ? opts.mapGeometry(rProto.geometry, rProto, rMat) : rProto.geometry;

        var rInst = new THREE.InstancedMesh(rGeo, rMat, anchors.length);
        rInst.name = (rProto.name || 'part') + '_inst';
        rInst.castShadow = typeof opts.castShadow === 'function' ? opts.castShadow(rProto, rMat) : !!rProto.castShadow;
        if (!rInst.castShadow) rInst.userData.__shadowLocked = true;
        rInst.receiveShadow = typeof opts.receiveShadow === 'function' ? opts.receiveShadow(rProto, rMat) : !!opts.receiveShadow;
        if (opts.layer === 3 || (typeof opts.layer === 'function' && opts.layer(rProto, rMat) === 3)) {
          rInst.layers.set(3);
          stats.reflCulled += anchors.length;
        }
        if (!rInst.castShadow && rProto.castShadow) stats.shadowCulled += anchors.length;

        for (var ra = 0; ra < anchors.length; ra++) {
          var rSrc = anchorMeshes[ra][rs];
          rSrc.updateMatrixWorld(true);
          mat4.multiplyMatrices(invParent, rSrc.matrixWorld);
          rInst.setMatrixAt(ra, mat4);
        }
        rInst.instanceMatrix.needsUpdate = true;
        rInst.computeBoundingSphere();
        container.add(rInst);
        saved += anchors.length - 1;
      }
    }

    parentGroup.add(container);
    for (var rk = 0; rk < anchors.length; rk++) {
      if (anchors[rk].parent) anchors[rk].parent.remove(anchors[rk]);
    }
    return saved;
  }

  function addContactShadows(THREE, vehiclesGroup) {
    var canvas = createContactShadowTexture();
    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    var shadowMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    var planeGeo = new THREE.PlaneGeometry(1, 1);
    planeGeo.rotateX(-Math.PI / 2);

    var box = new THREE.Box3();
    var size = new THREE.Vector3();
    var center = new THREE.Vector3();
    var shadowGroup = new THREE.Group();
    shadowGroup.name = '__vehicle_contact_shadows';

    for (var i = 0; i < vehiclesGroup.children.length; i++) {
      var child = vehiclesGroup.children[i];
      if (!child || /^Traffic \(/.test(child.name || '') || child.name === '__vehicle_contact_shadows') continue;
      box.setFromObject(child);
      if (box.isEmpty()) continue;
      box.getSize(size);
      box.getCenter(center);
      var quad = new THREE.Mesh(planeGeo, shadowMat);
      quad.position.set(center.x, 0.02, center.z);
      quad.scale.set(Math.max(1.8, size.x * 1.12), 1, Math.max(1.8, size.z * 1.18));
      quad.renderOrder = 1;
      quad.layers.set(3);
      quad.userData.__contactShadow = true;
      shadowGroup.add(quad);
      stats.contactShadows++;
    }

    var mat4 = new THREE.Matrix4();
    var pos = new THREE.Vector3();
    var quat = new THREE.Quaternion();
    var scl = new THREE.Vector3();
    var seenKeys = new Set();

    vehiclesGroup.traverse(function (obj) {
      if (!obj.isInstancedMesh || !obj.count) return;
      var parentName = obj.parent && obj.parent.name ? obj.parent.name : '';
      if (!/^Traffic \(/.test(parentName)) return;
      if (seenKeys.has(parentName)) return;
      seenKeys.add(parentName);

      var w = /pickup/i.test(parentName) ? 6.2 : /suv/i.test(parentName) ? 5.5 : 5.0;
      var d = 2.45;
      var instShadow = new THREE.InstancedMesh(planeGeo, shadowMat, obj.count);
      instShadow.name = parentName + ' shadows';
      instShadow.renderOrder = 1;
      instShadow.layers.set(3);
      instShadow.userData.__contactShadow = true;
      for (var k = 0; k < obj.count; k++) {
        obj.getMatrixAt(k, mat4);
        mat4.premultiply(obj.matrixWorld);
        mat4.decompose(pos, quat, scl);
        pos.y = 0.02;
        scl.set(w, 1, d);
        mat4.compose(pos, quat, scl);
        instShadow.setMatrixAt(k, mat4);
        stats.contactShadows++;
      }
      instShadow.instanceMatrix.needsUpdate = true;
      instShadow.computeBoundingSphere();
      shadowGroup.add(instShadow);
    });

    vehiclesGroup.add(shadowGroup);
  }

  function optimizeVehicles(THREE, scene, sharedMats) {
    var vehiclesGroup = scene.getObjectByName('Vehicles');
    if (!vehiclesGroup) return;
    vehiclesGroup.updateMatrixWorld(true);

    // Pass 0: Bake static SkinnedMeshes if present
    var skinnedList = [];
    vehiclesGroup.traverse(function (obj) {
      if (obj.isSkinnedMesh) skinnedList.push(obj);
    });
    for (var sIdx = 0; sIdx < skinnedList.length; sIdx++) {
      bakeStaticSkinnedMesh(THREE, skinnedList[sIdx]);
    }

    // Pass 1: Tune materials losslessly (ZERO vehicle triangles hidden or deleted)
    var tunedMats = new Set();

    vehiclesGroup.traverse(function (obj) {
      if (!obj.isMesh) return;
      var top = obj;
      while (top.parent && top.parent !== vehiclesGroup) top = top.parent;
      var topName = top.name || '';
      var isTraffic = /^Traffic \(/.test(topName);
      var isFarParked = /Far parked|Parked sedan 2|Driving sedan/i.test(topName);

      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      var mName = mats[0] && mats[0].name ? mats[0].name : '';

      for (var i = 0; i < mats.length; i++) {
        var mat = mats[i];
        if (!mat || tunedMats.has(mat.uuid)) continue;
        tunedMats.add(mat.uuid);
        tuneVehicleMaterial(THREE, mat);
      }

      var isGlass = GLASS_MAT_RE.test(mName) || (mats[0] && mats[0].transparent);
      var r = worldRadiusOf(THREE, obj);

      var isBigBody = r >= 0.7;
      if (isTraffic || isFarParked || isGlass || !isBigBody) {
        if (obj.castShadow) stats.shadowCulled++;
        obj.castShadow = false;
        obj.userData.__shadowLocked = true;
      } else {
        obj.castShadow = true;
      }
      obj.receiveShadow = !isTraffic && !isFarParked && !isGlass && r >= 0.5;

      if (isTraffic || isFarParked || isGlass || r < 0.55) {
        obj.layers.set(3);
        stats.reflCulled++;
      }
    });

    // Pass 2: Collapse hero vehicle draw calls losslessly via shared vertex-color PBR materials
    for (var c = 0; c < vehiclesGroup.children.length; c++) {
      var v = vehiclesGroup.children[c];
      if (!v || /^Traffic \(/.test(v.name || '')) continue;
      if (HERO_NAMES[v.name]) {
        mergeVehicleGroup(THREE, v, sharedMats, false);
      }
    }

    // Pass 3: Contact shadow quads
    addContactShadows(THREE, vehiclesGroup);
  }

  // Stride-thin distant foliage triangle soup cleanly (keeps every Nth complete triangle)
  function decimateTriangleIndices(THREE, geom, keepStep) {
    if (!geom || !geom.attributes || !geom.attributes.position || keepStep <= 1) return geom;
    var srcIdx = geom.index;
    if (srcIdx && srcIdx.count >= keepStep * 3) {
      var triTotal = Math.floor(srcIdx.count / 3);
      var kept = [];
      for (var t = 0; t < triTotal; t += keepStep) {
        var base = t * 3;
        kept.push(srcIdx.getX(base), srcIdx.getX(base + 1), srcIdx.getX(base + 2));
      }
      if (kept.length >= 3) {
        var clone = geom.clone();
        clone.setIndex(kept);
        clone.computeBoundingBox();
        clone.computeBoundingSphere();
        return clone;
      }
    }
    return geom;
  }

  var MEADOW_TREE_TYPES = [
    {
      id: 'island_tree_01',
      url: '/assets/trees/island_tree_01.glb',
      lodUrl: '/assets/trees/island_tree_01_lod.glb',
    },
    {
      id: 'island_tree_02',
      url: '/assets/trees/island_tree_02.glb',
      lodUrl: '/assets/trees/island_tree_02_lod.glb',
    },
  ];
  var capturedTreeSlots = null;

  var _meadowTreesPromise = null;

  function prefetchMeadowTrees(api) {
    if (_meadowTreesPromise) return _meadowTreesPromise;
    if (!api || typeof api.loadExternalGlb !== 'function') return null;
    var urls = [];
    MEADOW_TREE_TYPES.forEach(function (t) {
      urls.push(t.url, t.lodUrl);
    });
    _meadowTreesPromise = Promise.all(
      urls.map(function (u) {
        return api.loadExternalGlb(u);
      })
    ).then(function (gltfs) {
      var byUrl = {};
      for (var i = 0; i < urls.length; i++) byUrl[urls[i]] = gltfs[i].scene;
      return byUrl;
    }).catch(function (err) {
      _meadowTreesPromise = null;
      throw err;
    });
    return _meadowTreesPromise;
  }

  function captureTreeSlots(THREE, treesGroup) {
    if (!treesGroup || capturedTreeSlots) return;
    treesGroup.updateMatrixWorld(true);
    var slots = [];
    var box = new THREE.Box3();
    var size = new THREE.Vector3();
    for (var i = 0; i < treesGroup.children.length; i++) {
      var tr = treesGroup.children[i];
      if (!tr) continue;
      var content = tr.getObjectByName && tr.getObjectByName('__content');
      var explicitH = (tr.userData && tr.userData.targetHeight) ||
        (content && content.userData && content.userData.targetHeight) || 0;
      var h = explicitH;
      if (!(h > 2)) {
        box.setFromObject(tr);
        box.getSize(size);
        h = size.y > 2 ? size.y : 12;
      }
      slots.push({
        name: tr.name || ('tree_' + (i + 1)),
        x: tr.position.x,
        y: tr.position.y,
        z: tr.position.z,
        rotY: tr.rotation.y || 0,
        height: h,
        idx: i,
      });
    }
    capturedTreeSlots = slots;
  }

  function applyAnisotropyToMat(THREE, mat, maxAniso) {
    if (!mat) return;
    var maps = [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap, mat.bumpMap];
    for (var i = 0; i < maps.length; i++) {
      var tex = maps[i];
      if (!tex) continue;
      var changed = false;
      if (maxAniso > 1 && (!tex.anisotropy || tex.anisotropy < maxAniso)) {
        tex.anisotropy = maxAniso;
        changed = true;
      }
      if (THREE && tex.minFilter !== THREE.LinearMipmapLinearFilter) {
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = true;
        changed = true;
      }
      if (THREE && tex.magFilter !== THREE.LinearFilter) {
        tex.magFilter = THREE.LinearFilter;
        changed = true;
      }
      if (changed) tex.needsUpdate = true;
    }
  }

  // Ported from Meadow (assets/app.js): leaf JPEGs sit on a black background with no alpha,
  // so hardware mipmaps average green leaves toward black and make far trees look bare/stippled.
  // Flood-filling background pixels with nearest leaf green keeps mipmaps lush green-on-green.
  var __skyLeafDilateCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function dilateLeafTexture(THREE, tex, maxAniso) {
    try {
      if (!tex || !tex.image) return tex;
      var img = tex.image;
      var w = img.width, h = img.height;
      if (!w || !h || w > 2048 || h > 2048) return tex;
      if (__skyLeafDilateCache && __skyLeafDilateCache.has(img)) {
        return __skyLeafDilateCache.get(img);
      }
      var cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      var ctx = cv.getContext('2d', { willReadFrequently: true });
      if (!ctx) return tex;
      ctx.drawImage(img, 0, 0);
      var id = ctx.getImageData(0, 0, w, h);
      var px = id.data;
      var n = w * h;
      var known = new Uint8Array(n);
      var queue = new Int32Array(n);
      var qh = 0, qt = 0, knownCount = 0;
      for (var i = 0; i < n; i++) {
        var o = i * 4;
        if (px[o + 3] > 20 && Math.max(px[o], px[o + 1], px[o + 2]) > 24) {
          known[i] = 1;
          queue[qt++] = i;
          knownCount++;
        }
      }
      if (knownCount < n * 0.02 || knownCount > n * 0.96) return tex;
      while (qh < qt) {
        var cur = queue[qh++];
        var cx = cur % w;
        var cy = (cur / w) | 0;
        var co = cur * 4;
        if (cx > 0 && !known[cur - 1]) {
          known[cur - 1] = 1;
          queue[qt++] = cur - 1;
          var nl = (cur - 1) * 4;
          px[nl] = px[co]; px[nl + 1] = px[co + 1]; px[nl + 2] = px[co + 2];
        }
        if (cx < w - 1 && !known[cur + 1]) {
          known[cur + 1] = 1;
          queue[qt++] = cur + 1;
          var nr = (cur + 1) * 4;
          px[nr] = px[co]; px[nr + 1] = px[co + 1]; px[nr + 2] = px[co + 2];
        }
        if (cy > 0 && !known[cur - w]) {
          known[cur - w] = 1;
          queue[qt++] = cur - w;
          var nu = (cur - w) * 4;
          px[nu] = px[co]; px[nu + 1] = px[co + 1]; px[nu + 2] = px[co + 2];
        }
        if (cy < h - 1 && !known[cur + w]) {
          known[cur + w] = 1;
          queue[qt++] = cur + w;
          var nd = (cur + w) * 4;
          px[nd] = px[co]; px[nd + 1] = px[co + 1]; px[nd + 2] = px[co + 2];
        }
      }
      ctx.putImageData(id, 0, 0);
      var out = new THREE.CanvasTexture(cv);
      out.colorSpace = tex.colorSpace !== undefined ? tex.colorSpace : THREE.SRGBColorSpace;
      out.wrapS = tex.wrapS;
      out.wrapT = tex.wrapT;
      out.flipY = tex.flipY;
      out.generateMipmaps = true;
      out.minFilter = THREE.LinearMipmapLinearFilter;
      out.magFilter = THREE.LinearFilter;
      if (maxAniso > 1) out.anisotropy = maxAniso;
      if (tex.repeat && out.repeat) out.repeat.copy(tex.repeat);
      if (tex.offset && out.offset) out.offset.copy(tex.offset);
      out.needsUpdate = true;
      if (__skyLeafDilateCache) __skyLeafDilateCache.set(img, out);
      return out;
    } catch (e) {
      return tex;
    }
  }

  function applyMeadowLeafShader(THREE, mat, api) {
    if (!mat || (mat.userData && mat.userData.__meadowLeafStyled)) return;
    mat.userData = mat.userData || {};
    mat.userData.__meadowLeafStyled = true;
    var sunVec = (api && api.graphics && api.graphics.sunDir) ? api.graphics.sunDir : new THREE.Vector3(-0.79, 0.18, -0.58).normalize();
    mat.customProgramCacheKey = function () { return 'city-meadow-leaf-sunset-v1'; };
    mat.onBeforeCompile = function (shader) {
      shader.uniforms.uLeafSunDir = { value: sunVec };
      shader.vertexShader =
        'varying vec3 vCityLeafWP;\n' +
        'varying vec3 vCityLeafWN;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n' +
          '#ifdef USE_INSTANCING\n' +
          '  vec4 clWP = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n' +
          '  vCityLeafWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);\n' +
          '#else\n' +
          '  vec4 clWP = modelMatrix * vec4(transformed, 1.0);\n' +
          '  vCityLeafWN = normalize(mat3(modelMatrix) * normal);\n' +
          '#endif\n' +
          'vCityLeafWP = clWP.xyz;\n'
        );
      shader.fragmentShader =
        'uniform vec3 uLeafSunDir;\n' +
        'varying vec3 vCityLeafWP;\n' +
        'varying vec3 vCityLeafWN;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            '#include <color_fragment>\n' +
            'diffuseColor.rgb = pow(clamp(diffuseColor.rgb, 0.0, 1.0), vec3(1.10)) * 1.48;\n' +
            'float clLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));\n' +
            'diffuseColor.rgb = clamp(mix(vec3(clLuma), diffuseColor.rgb, 1.38) * vec3(0.94, 1.12, 0.66), 0.0, 1.0);\n' +
            'float clCamDist = length(cameraPosition - vCityLeafWP);\n' +
            'diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(0.085, 0.145, 0.055)), smoothstep(18.0, 85.0, clCamDist) * 0.72);\n' +
            'if (!gl_FrontFacing) diffuseColor.rgb *= 0.88;\n'
          )
          .replace(
            '#include <lights_fragment_end>',
            '#include <lights_fragment_end>\n' +
            'vec3 clV = normalize(cameraPosition - vCityLeafWP);\n' +
            'vec3 clN = normalize(vCityLeafWN);\n' +
            'if (!gl_FrontFacing) clN = -clN;\n' +
            'float clBack = pow(clamp(dot(clV, -uLeafSunDir), 0.0, 1.0), 2.2);\n' +
            'float clRim = pow(1.0 - abs(dot(clV, clN)), 2.0);\n' +
            'float clHemi = clamp(clN.y * 0.5 + 0.5, 0.0, 1.0);\n' +
            'float clSunset = 1.0 - smoothstep(0.18, 0.48, uLeafSunDir.y);\n' +
            'vec3 clSssCol = mix(vec3(0.55, 0.96, 0.22), vec3(1.15, 0.46, 0.18), clSunset);\n' +
            'reflectedLight.directDiffuse += diffuseColor.rgb * clSssCol * (clBack * 0.58 + clRim * clBack * 0.52 + (gl_FrontFacing ? 0.0 : 0.14));\n' +
            'vec3 clAmbLo = mix(vec3(0.22, 0.28, 0.14), vec3(0.26, 0.17, 0.19), clSunset);\n' +
            'vec3 clAmbHi = mix(vec3(0.24, 0.34, 0.44), vec3(0.48, 0.25, 0.28), clSunset);\n' +
            'reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse, diffuseColor.rgb * mix(clAmbLo, clAmbHi, clHemi));\n' +
            'reflectedLight.directSpecular *= 0.16;\n'
          )
          .replace(
            '#include <opaque_fragment>',
            '{\n' +
            '  float clAir = smoothstep(42.0, 170.0, length(cameraPosition - vCityLeafWP)) * 0.24;\n' +
            '  float clAirSun = 1.0 - smoothstep(0.18, 0.48, uLeafSunDir.y);\n' +
            '  vec3 clAirCol = mix(vec3(0.46, 0.62, 0.80), vec3(0.56, 0.28, 0.28), clAirSun);\n' +
            '  outgoingLight = mix(outgoingLight, clAirCol, clAir);\n' +
            '}\n' +
            '#include <opaque_fragment>\n'
          );
    };
    mat.needsUpdate = true;
  }

  function styleMeadowTreeScene(THREE, root, isNear, maxAniso, api) {
    root.traverse(function (obj) {
      if (!obj.isMesh) return;
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      var mName = mats[0] && mats[0].name ? mats[0].name : '';
      var isLeaves = /leaf|leaves/i.test(mName);
      var isBranches = /branch/i.test(mName);
      for (var i = 0; i < mats.length; i++) {
        var mat = mats[i];
        if (!mat) continue;
        mat.transparent = false;
        mat.alphaTest = 0;
        mat.depthWrite = true;
        mat.side = isLeaves ? THREE.DoubleSide : mat.side;
        mat.envMapIntensity = isLeaves ? 0.55 : 0.42;
        if (typeof mat.roughness === 'number') {
          mat.roughness = Math.max(mat.roughness, isLeaves ? 0.78 : 0.90);
        }
        if (isLeaves && mat.map) {
          mat.map = dilateLeafTexture(THREE, mat.map, maxAniso);
          applyMeadowLeafShader(THREE, mat, api);
        }
        applyAnisotropyToMat(THREE, mat, maxAniso);
        mat.needsUpdate = true;
      }
      if (isNear) {
        // Opaque geometry leaves/branches/trunk cast crisp dappled leaf shadows onto ground & cars
        obj.castShadow = true;
        obj.receiveShadow = false;
        obj.userData.__shadowLocked = false;
      } else {
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.userData.__shadowLocked = true;
      }
      if (!isNear || isLeaves) {
        obj.layers.set(3);
      } else {
        obj.layers.set(0);
      }
    });
  }

  function addFillerLeafCrown(THREE, targetGroup, srcLod, specScale, maxAniso, api) {
    if (!srcLod) return;
    srcLod.updateMatrixWorld(true);
    var lBox = new THREE.Box3();
    var lCenter = new THREE.Vector3();
    srcLod.traverse(function (m) {
      if (!m.isMesh || !m.geometry) return;
      var mats = Array.isArray(m.material) ? m.material : [m.material];
      var mName = mats[0] && mats[0].name ? mats[0].name : '';
      if (!/leaf|leaves/i.test(mName)) return;
      lBox.setFromObject(m);
      lBox.getCenter(lCenter);
      var matClone = mats[0].clone();
      matClone.transparent = false;
      matClone.alphaTest = 0;
      matClone.depthWrite = true;
      matClone.side = THREE.DoubleSide;
      matClone.roughness = 0.80;
      matClone.envMapIntensity = 0.55;
      if (matClone.map) {
        matClone.map = dilateLeafTexture(THREE, matClone.map, maxAniso);
        applyMeadowLeafShader(THREE, matClone, api);
      }
      applyAnisotropyToMat(THREE, matClone, maxAniso);
      // Single rotated low-poly leaf crown nestled around the real canopy center (keeps 30 FPS solid)
      [
        { rot: 2.15, sc: 0.94, dy: 0.04 },
      ].forEach(function (cfg, idx) {
        var fill = new THREE.Mesh(m.geometry, matClone);
        fill.name = 'canopy_fill_' + idx;
        var pivot = new THREE.Group();
        pivot.position.set(lCenter.x * specScale, (lCenter.y + cfg.dy) * specScale, lCenter.z * specScale);
        pivot.rotation.y = cfg.rot;
        pivot.scale.setScalar(specScale * cfg.sc);
        fill.position.set(-lCenter.x, -lCenter.y, -lCenter.z);
        fill.castShadow = false;
        fill.receiveShadow = false;
        fill.userData.__shadowLocked = true;
        fill.layers.set(3);
        pivot.add(fill);
        targetGroup.add(pivot);
      });
    });
  }

  function applyMeadowTrees(THREE, api, scene, registry) {
    if (typeof api.loadExternalGlb !== 'function') return Promise.resolve(false);
    var treesGroup = scene.getObjectByName('Trees');
    if (!treesGroup || !capturedTreeSlots || !capturedTreeSlots.length) return Promise.resolve(false);

    var treesPromise = prefetchMeadowTrees(api);
    if (!treesPromise) return Promise.resolve(false);

    return treesPromise.then(function (byUrl) {

      // Remove all existing City trees and clear old Tree Animate animation mixers
      for (var c = 0; c < treesGroup.children.length; c++) {
        if (registry && registry.mixers) registry.mixers.delete(treesGroup.children[c]);
      }
      while (treesGroup.children.length) {
        treesGroup.remove(treesGroup.children[0]);
      }

      var box = new THREE.Box3();
      var size = new THREE.Vector3();
      var farByType = MEADOW_TREE_TYPES.map(function () { return []; });
      var replaced = 0;

      var gpuMaxAniso = 16;
      if (api.graphics && api.graphics.renderer && api.graphics.renderer.capabilities && api.graphics.renderer.capabilities.getMaxAnisotropy) {
        gpuMaxAniso = Math.max(4, Math.min(16, api.graphics.renderer.capabilities.getMaxAnisotropy()));
      }

      for (var s = 0; s < capturedTreeSlots.length; s++) {
        var slot = capturedTreeSlots[s];
        var typeIdx = s % MEADOW_TREE_TYPES.length;
        var spec = MEADOW_TREE_TYPES[typeIdx];
        var camDist = distXZ(slot.x, slot.z, 0, 7.5);
        var isNear = camDist <= 165;

        if (isNear) {
          var srcHero = byUrl[spec.url];
          if (!srcHero) continue;
          var clone = srcHero.clone(true);
          clone.updateMatrixWorld(true);
          box.setFromObject(clone);
          box.getSize(size);
          var sc = slot.height / Math.max(0.5, size.y);
          clone.scale.setScalar(sc);
          clone.position.set(0, -box.min.y * sc, 0);
          styleMeadowTreeScene(THREE, clone, true, gpuMaxAniso, api);

          var anchor = new THREE.Group();
          anchor.name = slot.name + ' (Meadow ' + spec.id + ')';
          anchor.position.set(slot.x, slot.y, slot.z);
          anchor.rotation.y = slot.rotY;
          anchor.userData.selectable = true;
          anchor.add(clone);
          // Add lightweight rotated leaf crowns inside the canopy so midground trees stay full & leafy
          if (byUrl[spec.lodUrl]) {
            var fillWrap = new THREE.Group();
            fillWrap.position.set(0, -box.min.y * sc, 0);
            addFillerLeafCrown(THREE, fillWrap, byUrl[spec.lodUrl], sc, gpuMaxAniso, api);
            anchor.add(fillWrap);
          }
          treesGroup.add(anchor);
          replaced++;
        } else {
          farByType[typeIdx].push(slot);
        }
      }

      // Instance distant Meadow _lod.glb trees by species (with 3x layered leaf crowns so distant trees stay lush!)
      var rotQ = new THREE.Quaternion();
      var upAxis = new THREE.Vector3(0, 1, 0);
      var posV = new THREE.Vector3();
      var sclV = new THREE.Vector3();
      var m4 = new THREE.Matrix4();
      var localM4 = new THREE.Matrix4();
      var extraM4 = new THREE.Matrix4();
      var extraRot = new THREE.Quaternion();
      var extraPos = new THREE.Vector3();
      var extraScl = new THREE.Vector3();

      for (var ti = 0; ti < MEADOW_TREE_TYPES.length; ti++) {
        var fSlots = farByType[ti];
        if (!fSlots.length) continue;
        var fSpec = MEADOW_TREE_TYPES[ti];
        var srcLod = byUrl[fSpec.lodUrl];
        if (!srcLod) continue;

        srcLod.updateMatrixWorld(true);
        box.setFromObject(srcLod);
        box.getSize(size);
        var rawH = Math.max(0.5, size.y);
        var rawMinY = box.min.y;

        var lodMeshes = [];
        srcLod.traverse(function (m) {
          if (m.isMesh && m.geometry) lodMeshes.push(m);
        });

        var batchGrp = new THREE.Group();
        batchGrp.name = 'Meadow ' + fSpec.id + '_lod (' + fSlots.length + ' inst)';
        var invSrc = new THREE.Matrix4().copy(srcLod.matrixWorld).invert();

        for (var mi = 0; mi < lodMeshes.length; mi++) {
          var proto = lodMeshes[mi];
          var mat = Array.isArray(proto.material) ? proto.material.map(function (mm) { return mm.clone(); }) : proto.material.clone();
          var matsArr = Array.isArray(mat) ? mat : [mat];
          var isLeafPart = /leaf|leaves/i.test((matsArr[0] && matsArr[0].name) || '');
          for (var j = 0; j < matsArr.length; j++) {
            matsArr[j].transparent = false;
            matsArr[j].alphaTest = 0;
            matsArr[j].depthWrite = true;
            matsArr[j].side = isLeafPart ? THREE.DoubleSide : matsArr[j].side;
            matsArr[j].envMapIntensity = isLeafPart ? 0.55 : 0.42;
            if (typeof matsArr[j].roughness === 'number') matsArr[j].roughness = Math.max(matsArr[j].roughness, isLeafPart ? 0.78 : 0.88);
            if (isLeafPart && matsArr[j].map) {
              matsArr[j].map = dilateLeafTexture(THREE, matsArr[j].map, gpuMaxAniso);
              applyMeadowLeafShader(THREE, matsArr[j], api);
            }
            applyAnisotropyToMat(THREE, matsArr[j], gpuMaxAniso);
            matsArr[j].needsUpdate = true;
          }

          var layers = isLeafPart ? 3 : 1;
          var inst = new THREE.InstancedMesh(proto.geometry, mat, fSlots.length * layers);
          inst.name = fSpec.id + '_lod_part_' + mi;
          localM4.multiplyMatrices(invSrc, proto.matrixWorld);
          var outIdx = 0;
          var leafCfgs = [
            { rot: 0, sc: 1.0, dy: 0 },
            { rot: 2.09, sc: 0.98, dy: 0.08 },
            { rot: 4.19, sc: 0.90, dy: -0.05 },
          ];
          for (var k = 0; k < fSlots.length; k++) {
            var sl = fSlots[k];
            var fSc = sl.height / rawH;
            for (var li = 0; li < layers; li++) {
              var lc = leafCfgs[li];
              rotQ.setFromAxisAngle(upAxis, sl.rotY);
              posV.set(sl.x, sl.y - rawMinY * fSc, sl.z);
              sclV.set(fSc, fSc, fSc);
              m4.compose(posV, rotQ, sclV);
              if (li > 0) {
                extraRot.setFromAxisAngle(upAxis, lc.rot);
                extraPos.set(0, lc.dy, 0);
                extraScl.set(lc.sc, lc.sc, lc.sc);
                extraM4.compose(extraPos, extraRot, extraScl);
                m4.multiply(extraM4);
              }
              m4.multiply(localM4);
              inst.setMatrixAt(outIdx++, m4);
            }
          }
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere();
          inst.castShadow = false;
          inst.receiveShadow = false;
          inst.userData.__shadowLocked = true;
          inst.layers.set(3);
          batchGrp.add(inst);
        }
        treesGroup.add(batchGrp);
        freezeStaticTransforms(batchGrp);
        replaced += fSlots.length;
      }

      freezeStaticTransforms(treesGroup);
      window.__SKY_CASTERS_DIRTY__ = true;
      updateOptStats(scene);
      if (api.graphics) {
        api.graphics._distKey = '';
        api.graphics.shadowKey = '';
        if (typeof api.graphics.applyDrawDistance === 'function') api.graphics.applyDrawDistance(true);
        if (typeof api.graphics.fitShadow === 'function') api.graphics.fitShadow();
        if (api.graphics.renderer && api.graphics.renderer.shadowMap) {
          api.graphics.renderer.shadowMap.needsUpdate = true;
        }
      }
      window.__SKY_RF_DIRTY__ = true;
      window.__SKY_GTAO_DIRTY__ = true;

      if (window.console && console.info) {
        console.info(
          '[SkyCityOpt] Replaced ' + replaced + ' trees with Meadow trees: tree tris ' +
            Math.round((stats.treeTrisAfter || 0) / 1000) + 'k.'
        );
      }
      return true;
    }).catch(function (err) {
      if (window.console && console.warn) {
        console.warn('[SkyCityOpt] Meadow tree swap warning:', err);
      }
      return false;
    });
  }

  function optimizeTrees(THREE, scene, registry) {
    var treesGroup = scene.getObjectByName('Trees');
    if (!treesGroup) return;
    treesGroup.updateMatrixWorld(true);
    captureTreeSlots(THREE, treesGroup);

    // Skip optimizing/decimating placeholder trees — applyMeadowTrees replaces them immediately
    var hasMeshes = false;
    treesGroup.traverse(function (o) {
      if (o.isMesh) hasMeshes = true;
    });
    if (!hasMeshes) return;

    var farAnchors = [];
    var tunedMats = new Set();

    for (var i = 0; i < treesGroup.children.length; i++) {
      var tree = treesGroup.children[i];
      if (!tree) continue;
      var tName = tree.name || '';
      var pos = tree.position;
      var camDist = distXZ(pos.x, pos.z, 0, 7.5);
      var isFar = /^far_tree_/i.test(tName) || camDist > 52;

      tree.traverse(function (obj) {
        if (!obj.isMesh) return;
        var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        var mName = mats[0] && mats[0].name ? mats[0].name : '';
        var isBark = /bark|trunk|wood/i.test(mName) || /bark|trunk/i.test(obj.name || '');
        var isFoliage = !isBark && (
          /leaf|leaves|branch|foliage|canopy/i.test(mName + ' ' + (obj.name || '')) ||
          (mats[0] && (mats[0].alphaTest > 0 || mats[0].transparent || mats[0].alphaMap))
        );

        for (var m = 0; m < mats.length; m++) {
          var mat = mats[m];
          if (!mat || tunedMats.has(mat.uuid)) continue;
          tunedMats.add(mat.uuid);
          if (isBark) {
            if (mat.side !== THREE.FrontSide) {
              mat.side = THREE.FrontSide;
              mat.needsUpdate = true;
              stats.frontSideSet++;
            }
          } else if (isFoliage) {
            // Strict alpha-test cutout (no alpha blending / no alphaToCoverage)
            mat.transparent = false;
            mat.blending = THREE.NormalBlending;
            mat.alphaToCoverage = false;
            mat.depthWrite = true;
            mat.alphaTest = Math.max(mat.alphaTest || 0, 0.45);
            mat.needsUpdate = true;
          }
        }

        // Disable castShadow on ALL leaf/branch cards across all trees to prevent alpha-discard stalls in 4096px shadow pass
        if (isFoliage) {
          if (obj.castShadow) stats.shadowCulled++;
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.userData.__shadowLocked = true;
          if (camDist > 38) {
            obj.layers.set(3);
            stats.reflCulled++;
          }
        }

        if (isFar) {
          if (obj.castShadow) stats.shadowCulled++;
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.userData.__shadowLocked = true;
          obj.layers.set(3);
          stats.reflCulled++;
          if (obj.morphTargetInfluences) {
            obj.morphTargetInfluences = undefined;
            if (obj.geometry && obj.geometry.morphAttributes && Object.keys(obj.geometry.morphAttributes).length) {
              var staticGeo = obj.geometry.clone();
              staticGeo.morphAttributes = {};
              obj.geometry = staticGeo;
              stats.treeMorphsStripped++;
            }
          }
        } else if (isBark) {
          // Near tree solid trunks keep shadow casting cleanly
          obj.castShadow = true;
        }
      });

      if (isFar) {
        if (registry && registry.mixers && registry.mixers.has(tree)) {
          var mx = registry.mixers.get(tree);
          if (mx) {
            mx.__paused = true;
            stats.treeMixersPaused++;
          }
        }
        farAnchors.push(tree);
      }
      stats.treesOptimized++;
    }

    var midTrees = [];
    var ultraFarTrees = [];
    for (var fi = 0; fi < farAnchors.length; fi++) {
      var ft = farAnchors[fi];
      if (distXZ(ft.position.x, ft.position.z, 0, 7.5) > 125) ultraFarTrees.push(ft);
      else midTrees.push(ft);
    }
    if (ultraFarTrees.length === 1 && midTrees.length >= 1) {
      midTrees.push(ultraFarTrees.pop());
    }
    function mapTreeLodGeo(geom, proto, mat) {
      var mName = (mat && mat.name ? mat.name : '') + ' ' + (proto && proto.name ? proto.name : '');
      if (/bark|trunk|wood/i.test(mName)) return geom;
      if (/branch/i.test(mName)) return decimateTriangleIndices(THREE, geom, 2);
      return decimateTriangleIndices(THREE, geom, 3);
    }
    if (midTrees.length >= 2) {
      stats.treeInstancedSaved += batchAnchorsIntoInstanced(THREE, treesGroup, midTrees, 'Mid trees (instanced)', {
        castShadow: false,
        receiveShadow: false,
        layer: 3,
        mapGeometry: mapTreeLodGeo,
      });
    }
    if (ultraFarTrees.length >= 2) {
      stats.treeInstancedSaved += batchAnchorsIntoInstanced(THREE, treesGroup, ultraFarTrees, 'Horizon trees (instanced)', {
        castShadow: false,
        receiveShadow: false,
        layer: 3,
        mapGeometry: mapTreeLodGeo,
      });
    }
  }

  function optimizeSimpleMaterial(THREE, mat, opts) {
    if (!mat) return;
    opts = opts || {};
    var dirty = false;
    if (typeof mat.transmission === 'number' && mat.transmission > 0) {
      mat.transmission = 0;
      if (typeof mat.thickness === 'number') mat.thickness = 0;
      mat.transparent = true;
      mat.opacity = Math.max(mat.opacity || 0.75, 0.82);
      mat.depthWrite = false;
      dirty = true;
      stats.transmissionFixed++;
    }
    if (typeof mat.clearcoat === 'number' && mat.clearcoat > 0) {
      mat.clearcoat = 0;
      mat.clearcoatRoughness = 0;
      dirty = true;
      stats.clearcoatSimplified++;
    }
    if (!mat.transparent && mat.side !== THREE.FrontSide) {
      mat.side = THREE.FrontSide;
      dirty = true;
      stats.frontSideSet++;
    }
    if (opts.maxAniso) {
      var maps = [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap, mat.bumpMap];
      for (var mi = 0; mi < maps.length; mi++) {
        var tex = maps[mi];
        if (!tex) continue;
        var texDirty = false;
        if (typeof tex.anisotropy === 'number' && tex.anisotropy < opts.maxAniso) {
          tex.anisotropy = opts.maxAniso;
          texDirty = true;
        }
        if (THREE && tex.minFilter !== THREE.LinearMipmapLinearFilter) {
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.generateMipmaps = true;
          texDirty = true;
        }
        if (THREE && tex.magFilter !== THREE.LinearFilter) {
          tex.magFilter = THREE.LinearFilter;
          texDirty = true;
        }
        if (texDirty) tex.needsUpdate = true;
      }
    }
    if (dirty) mat.needsUpdate = true;
  }

  function mergeStaticMeshesLossless(THREE, rootObj, sharedMats, opts) {
    if (!rootObj) return 0;
    opts = opts || {};
    rootObj.updateMatrixWorld(true);
    var invRoot = new THREE.Matrix4().copy(rootObj.matrixWorld).invert();
    var vcBuckets = { chrome: [], glossy: [], satin: [], matte: [] };
    var exactBuckets = new Map();

    rootObj.traverse(function (obj) {
      if (!obj.isMesh || !obj.visible || obj.isInstancedMesh || obj.isSkinnedMesh) return;
      if (Array.isArray(obj.material) || !obj.geometry || !obj.geometry.attributes.position) return;
      var mat = obj.material;
      var layerKey = obj.layers.mask;
      var rx = obj.receiveShadow ? 'R' : 'N';
      if (sharedMats && isMergeableUntexturedOpaque(mat) && opts.allowVcBuckets !== false) {
        var bKey = classifyOpaqueBucket(mat);
        if (!vcBuckets[bKey].__groups) vcBuckets[bKey].__groups = new Map();
        var gKey = layerKey + '|' + rx;
        var gList = vcBuckets[bKey].__groups.get(gKey);
        if (!gList) {
          gList = { layerMask: layerKey, receiveShadow: !!obj.receiveShadow, meshes: [] };
          vcBuckets[bKey].__groups.set(gKey, gList);
        }
        gList.meshes.push(obj);
      } else {
        var hasU = !!obj.geometry.attributes.uv;
        var hasC = !!obj.geometry.attributes.color;
        var key = mat.uuid + '|' + layerKey + '|' + rx + '|' + (hasU ? 'U' : '') + (hasC ? 'C' : '');
        var list = exactBuckets.get(key);
        if (!list) {
          list = { mat: mat, layerMask: layerKey, receiveShadow: !!obj.receiveShadow, hasU: hasU, hasC: hasC, meshes: [] };
          exactBuckets.set(key, list);
        }
        list.meshes.push(obj);
      }
    });

    var container = null;
    var saved = 0;
    function ensureContainer() {
      if (!container) {
        container = new THREE.Group();
        container.name = opts.name || '__merged_static';
        rootObj.add(container);
      }
      return container;
    }

    var vcNames = ['chrome', 'glossy', 'satin', 'matte'];
    for (var bi = 0; bi < vcNames.length; bi++) {
      var bucketName = vcNames[bi];
      var grpMap = vcBuckets[bucketName].__groups;
      if (!grpMap) continue;
      grpMap.forEach(function (gEntry) {
        var meshes = gEntry.meshes;
        if (meshes.length < 2) return;
        var items = [];
        for (var i = 0; i < meshes.length; i++) {
          var m = meshes[i];
          items.push({
            geom: m.geometry,
            localMat: new THREE.Matrix4().multiplyMatrices(invRoot, m.matrixWorld),
            mat: m.material,
            bakeColor: true,
          });
        }
        var mergedGeo = buildMergedGeometry(THREE, items, { includeColors: true, includeUvs: false });
        if (!mergedGeo) return;
        var mergedMesh = new THREE.Mesh(mergedGeo, sharedMats[bucketName]);
        mergedMesh.name = (opts.prefix || 'static') + '_' + bucketName;
        mergedMesh.castShadow = false;
        mergedMesh.receiveShadow = gEntry.receiveShadow;
        mergedMesh.userData.__shadowLocked = true;
        mergedMesh.layers.mask = gEntry.layerMask;
        ensureContainer().add(mergedMesh);
        for (var k = 0; k < meshes.length; k++) {
          if (meshes[k].parent) meshes[k].parent.remove(meshes[k]);
        }
        saved += meshes.length - 1;
      });
    }

    exactBuckets.forEach(function (bucket) {
      if (bucket.meshes.length < 2) return;
      var items = [];
      for (var i = 0; i < bucket.meshes.length; i++) {
        var m = bucket.meshes[i];
        items.push({
          geom: m.geometry,
          localMat: new THREE.Matrix4().multiplyMatrices(invRoot, m.matrixWorld),
          mat: bucket.mat,
          bakeColor: false,
        });
      }
      var mergedGeo = buildMergedGeometry(THREE, items, { includeColors: bucket.hasC, includeUvs: bucket.hasU });
      if (!mergedGeo) return;
      var mergedMesh = new THREE.Mesh(mergedGeo, bucket.mat);
      mergedMesh.name = (opts.prefix || 'static') + '_' + (bucket.mat.name || 'mat');
      mergedMesh.castShadow = false;
      mergedMesh.receiveShadow = bucket.receiveShadow;
      mergedMesh.userData.__shadowLocked = true;
      mergedMesh.layers.mask = bucket.layerMask;
      ensureContainer().add(mergedMesh);
      for (var k = 0; k < bucket.meshes.length; k++) {
        if (bucket.meshes[k].parent) bucket.meshes[k].parent.remove(bucket.meshes[k]);
      }
      saved += bucket.meshes.length - 1;
    });

    stats.mergedMeshesSaved += saved;
    return saved;
  }

  var BUILDING_PACK_SPECS = [
    { key: 'bldg-brick', url: '/assets/city/buildings/bldg-brick.glb', lodUrl: '/assets/city/buildings/bldg-brick-lod.glb' },
    { key: 'bldg-shop', url: '/assets/city/buildings/bldg-shop.glb', lodUrl: '/assets/city/buildings/bldg-shop-lod.glb' },
    { key: 'bldg-derelict-shop', url: '/assets/city/buildings/bldg-derelict-shop.glb', lodUrl: '/assets/city/buildings/bldg-derelict-shop-lod.glb' },
    { key: 'bldg-oldhouse', url: '/assets/city/buildings/bldg-oldhouse.glb', lodUrl: '/assets/city/buildings/bldg-oldhouse-lod.glb' },
    { key: 'bldg-warehouse', url: '/assets/city/buildings/bldg-warehouse.glb', lodUrl: '/assets/city/buildings/bldg-warehouse-lod.glb' },
    { key: 'bldg-towerblock', url: '/assets/city/buildings/bldg-towerblock.glb', lodUrl: '/assets/city/buildings/bldg-towerblock-lod.glb' },
    { key: 'bldg-towerblock-b', url: '/assets/city/buildings/bldg-towerblock-b.glb', lodUrl: '/assets/city/buildings/bldg-towerblock-b-lod.glb' },
  ];
  var _buildingPacksPromise = null;
  var capturedWallSlots = null;

  function prefetchBuildingPacks(api) {
    if (_buildingPacksPromise) return _buildingPacksPromise;
    if (!api || typeof api.loadExternalGlb !== 'function') return null;
    var urls = [];
    BUILDING_PACK_SPECS.forEach(function (b) {
      urls.push(b.url, b.lodUrl);
    });
    _buildingPacksPromise = Promise.all(
      urls.map(function (u) { return api.loadExternalGlb(u); })
    ).then(function (gltfs) {
      var byUrl = {};
      for (var i = 0; i < urls.length; i++) byUrl[urls[i]] = gltfs[i].scene;
      return byUrl;
    }).catch(function (err) {
      _buildingPacksPromise = null;
      throw err;
    });
    return _buildingPacksPromise;
  }

  function captureStreetWallSlots(THREE, wallsGroup) {
    if (!wallsGroup || capturedWallSlots) return;
    wallsGroup.updateMatrixWorld(true);
    var slots = [];
    var box = new THREE.Box3();
    var size = new THREE.Vector3();
    var center = new THREE.Vector3();
    for (var i = 0; i < wallsGroup.children.length; i++) {
      var b = wallsGroup.children[i];
      if (!b) continue;
      var name = b.name || '';
      var prevRotY = b.rotation ? b.rotation.y : 0;
      if (b.rotation) b.rotation.y = 0;
      b.updateMatrixWorld(true);
      box.setFromObject(b);
      box.getSize(size);
      box.getCenter(center);
      if (b.rotation) b.rotation.y = prevRotY;
      b.updateMatrixWorld(true);
      if (!(size.x > 2 && size.y > 2 && size.z > 2)) continue;
      var rotY = prevRotY;
      if (/^far_wall_/i.test(name)) {
        rotY = Math.PI;
      } else if (/^stone_lowrise_A/i.test(name)) {
        rotY = 0;
      } else if (/^stone_lowrise_B/i.test(name)) {
        rotY = Math.PI / 2;
      }
      slots.push({
        name: name,
        x: center.x,
        y: box.min.y,
        z: center.z,
        w: size.x,
        h: size.y,
        d: size.z,
        rotY: rotY,
        idx: i,
      });
    }
    capturedWallSlots = slots;
  }

  function pickBuildingPackKey(slot) {
    if (/brick mid-rise/i.test(slot.name)) {
      return slot.h > 28 ? 'bldg-towerblock' : 'bldg-brick';
    }
    var pool;
    if (slot.h <= 14.5) {
      pool = ['bldg-shop', 'bldg-brick', 'bldg-derelict-shop'];
    } else if (slot.h <= 22) {
      pool = ['bldg-brick', 'bldg-derelict-shop', 'bldg-warehouse', 'bldg-oldhouse'];
    } else {
      pool = ['bldg-towerblock', 'bldg-towerblock-b', 'bldg-oldhouse', 'bldg-warehouse'];
    }
    return pool[slot.idx % pool.length];
  }

  function applyBuildingPacks(THREE, api, scene) {
    if (typeof api.loadExternalGlb !== 'function') return Promise.resolve(false);
    var wallsGroup = scene.getObjectByName('Street Walls');
    if (!wallsGroup || !capturedWallSlots || !capturedWallSlots.length) return Promise.resolve(false);
    var packPromise = prefetchBuildingPacks(api);
    if (!packPromise) return Promise.resolve(false);

    return packPromise.then(function (byUrl) {
      var specByKey = {};
      BUILDING_PACK_SPECS.forEach(function (sp) { specByKey[sp.key] = sp; });

      var gpuMaxAniso = 16;
      if (api.graphics && api.graphics.renderer && api.graphics.renderer.capabilities && api.graphics.renderer.capabilities.getMaxAnisotropy) {
        gpuMaxAniso = Math.max(4, Math.min(16, api.graphics.renderer.capabilities.getMaxAnisotropy()));
      }

      // Measure raw bounding box of each building pack (hero & lod) once
      var rawBoxCache = {};
      function getRawBox(url) {
        if (rawBoxCache[url]) return rawBoxCache[url];
        var src = byUrl[url];
        if (!src) return null;
        src.updateMatrixWorld(true);
        var b = new THREE.Box3().setFromObject(src);
        var sz = new THREE.Vector3();
        var ct = new THREE.Vector3();
        b.getSize(sz);
        b.getCenter(ct);
        rawBoxCache[url] = { minY: b.min.y, cx: ct.x, cz: ct.z, w: Math.max(0.1, sz.x), h: Math.max(0.1, sz.y), d: Math.max(0.1, sz.z) };
        return rawBoxCache[url];
      }

      // Add natural sunset sunlight + warm-ground/cool-sky Global Illumination (GI) bounce tint to building packs
      function applyBuildingSunGIShader(mat) {
        if (!mat || (mat.userData && mat.userData.__bldgGI)) return;
        mat.userData = mat.userData || {};
        mat.userData.__bldgGI = true;
        var sunVec = (api && api.graphics && api.graphics.sunDir) ? api.graphics.sunDir : new THREE.Vector3(-0.79, 0.18, -0.58).normalize();
        mat.customProgramCacheKey = function () { return 'bldg-pack-gi-v1'; };
        mat.onBeforeCompile = function (shader) {
          shader.uniforms.uBldgSunDir = { value: sunVec };
          shader.vertexShader =
            'varying vec3 vBldgWP;\n' +
            'varying vec3 vBldgWN;\n' +
            shader.vertexShader.replace(
              '#include <worldpos_vertex>',
              '#include <worldpos_vertex>\n' +
              'vBldgWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n' +
              'vBldgWN = normalize(mat3(modelMatrix) * objectNormal);\n'
            );
          shader.fragmentShader =
            'uniform vec3 uBldgSunDir;\n' +
            'varying vec3 vBldgWP;\n' +
            'varying vec3 vBldgWN;\n' +
            shader.fragmentShader.replace(
              '#include <lights_fragment_end>',
              '#include <lights_fragment_end>\n' +
              '{\n' +
              '  vec3 bgN = normalize(vBldgWN);\n' +
              '  float bgSunWrap = max(dot(bgN, uBldgSunDir) * 0.82 + 0.18, 0.0);\n' +
              '  float bgAnti = clamp(-dot(bgN, uBldgSunDir), 0.0, 1.0);\n' +
              '  float bgUp = smoothstep(-0.25, 0.85, bgN.y);\n' +
              '  float bgH = exp(-max(vBldgWP.y, 0.0) / 42.0);\n' +
              '  float bgSunset = 1.0 - smoothstep(0.18, 0.48, uBldgSunDir.y);\n' +
              '  vec3 giSky = mix(vec3(0.30, 0.40, 0.56), vec3(0.30, 0.36, 0.56), bgSunset);\n' +
              '  vec3 giGround = mix(vec3(0.32, 0.30, 0.26), vec3(0.58, 0.30, 0.22), bgSunset);\n' +
              '  vec3 giAnti = mix(vec3(0.20, 0.26, 0.36), vec3(0.25, 0.28, 0.44), bgSunset);\n' +
              '  vec3 sunWarm = mix(vec3(1.0, 0.96, 0.90), vec3(1.18, 0.82, 0.62), bgSunset);\n' +
              '  reflectedLight.directDiffuse += diffuseColor.rgb * sunWarm * bgSunWrap * 0.26;\n' +
              '  vec3 giBounce = mix(giGround * bgH, giSky, bgUp * 0.72 + 0.18) + giAnti * bgAnti * 0.32;\n' +
              '  reflectedLight.indirectDiffuse += diffuseColor.rgb * giBounce * 0.38;\n' +
              '}\n'
            );
        };
      }

      // Style materials once per source GLB so clones share clean PBR materials
      var styledSrcUrls = {};
      function stylePackSource(url) {
        if (styledSrcUrls[url]) return;
        styledSrcUrls[url] = true;
        var src = byUrl[url];
        if (!src) return;
        src.traverse(function (obj) {
          if (!obj.isMesh) return;
          var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (var mi = 0; mi < mats.length; mi++) {
            var mat = mats[mi];
            if (!mat) continue;
            var mName = mat.name || '';
            var isGlass = /glass|window/i.test(mName);
            applyAnisotropyToMat(THREE, mat, gpuMaxAniso);
            if (isGlass) {
              mat.envMapIntensity = 1.2;
              if (typeof mat.roughness === 'number') mat.roughness = Math.min(mat.roughness, 0.14);
            } else {
              mat.envMapIntensity = 0.62;
            }
            applyBuildingSunGIShader(mat);
            mat.needsUpdate = true;
          }
        });
      }

      while (wallsGroup.children.length) {
        wallsGroup.remove(wallsGroup.children[0]);
      }

      var replaced = 0;
      for (var si = 0; si < capturedWallSlots.length; si++) {
        var slot = capturedWallSlots[si];
        var key = pickBuildingPackKey(slot);
        var spec = specByKey[key] || BUILDING_PACK_SPECS[0];
        var camDist = distXZ(slot.x, slot.z, 0, 7.5);
        var useLod = camDist > 90 && !/brick mid-rise/i.test(slot.name);
        var url = (useLod && byUrl[spec.lodUrl]) ? spec.lodUrl : spec.url;
        var src = byUrl[url];
        if (!src) continue;
        stylePackSource(url);
        var rb = getRawBox(url);
        if (!rb) continue;

        var clone = src.clone(true);
        // Facade local +Z; match rotated slot width/depth properly
        var rotSwap = Math.abs(Math.sin(slot.rotY)) > 0.7;
        var targetW = rotSwap ? slot.d : slot.w;
        var targetD = rotSwap ? slot.w : slot.d;
        var sx = targetW / rb.w;
        var sy = slot.h / rb.h;
        var sz = targetD / rb.d;
        clone.scale.set(sx, sy, sz);
        clone.position.set(-rb.cx * sx, -rb.minY * sy, -rb.cz * sz);
        clone.traverse(function (obj) {
          if (!obj.isMesh) return;
          obj.castShadow = false;
          obj.receiveShadow = camDist <= 55;
          obj.userData.__shadowLocked = true;
          if (camDist > 85) {
            obj.layers.set(3);
            stats.reflCulled++;
          }
        });

        var anchor = new THREE.Group();
        anchor.name = slot.name + ' (' + spec.key + ')';
        anchor.position.set(slot.x, slot.y, slot.z);
        anchor.rotation.y = slot.rotY;
        anchor.userData.selectable = true;
        anchor.add(clone);
        wallsGroup.add(anchor);
        replaced++;
      }

      freezeStaticTransforms(wallsGroup);
      window.__SKY_RF_DIRTY__ = true;
      if (window.console && console.info) {
        console.info('[SkyCityOpt] Replaced ' + replaced + ' procedural background buildings with 3D building packs.');
      }
      return true;
    }).catch(function (err) {
      if (window.console && console.warn) {
        console.warn('[SkyCityOpt] Building pack swap warning:', err);
      }
      return false;
    });
  }

  function optimizeBuildings(THREE, scene, sharedMats) {
    var tunedMats = new Set();
    var skylineGroup = scene.getObjectByName('Skyline');
    if (skylineGroup) {
      skylineGroup.updateMatrixWorld(true);
      var skyWp = new THREE.Vector3();
      for (var si = 0; si < skylineGroup.children.length; si++) {
        var bldg = skylineGroup.children[si];
        if (!bldg) continue;
        bldg.getWorldPosition(skyWp);
        var skyDist = distXZ(skyWp.x, skyWp.z, 0, 7.5);
        var isNearSkyline = /willis/i.test(bldg.name || '') || skyDist <= 420;
        bldg.traverse(function (obj) {
          if (!obj.isMesh) return;
          var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (var mi = 0; mi < mats.length; mi++) {
            var mat = mats[mi];
            if (!mat || tunedMats.has(mat.uuid)) continue;
            tunedMats.add(mat.uuid);
            optimizeSimpleMaterial(THREE, mat, { maxAniso: 16 });
          }
          if (obj.castShadow) stats.shadowCulled++;
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.userData.__shadowLocked = true;
          if (!isNearSkyline) {
            obj.layers.set(3);
            stats.reflCulled++;
          }
        });
        mergeStaticMeshesLossless(THREE, bldg, sharedMats, {
          name: '__merged_building',
          prefix: (bldg.name || 'bldg').slice(0, 18),
        });
      }
      freezeStaticTransforms(skylineGroup);
    }

    var wallsGroup = scene.getObjectByName('Street Walls');
    if (wallsGroup) {
      captureStreetWallSlots(THREE, wallsGroup);
    }
  }

  function optimizeStreetFurniture(THREE, scene, registry, sharedMats) {
    var furnGroup = scene.getObjectByName('Street Furniture');
    if (!furnGroup) return;
    furnGroup.updateMatrixWorld(true);

    var lampAnchors = [];
    var benchAnchors = [];
    var binAnchors = [];
    var bollardAnchors = [];
    var signAnchors = [];
    var planterAnchors = [];
    var fenceAnchors = [];
    var tunedMats = new Set();

    for (var i = 0; i < furnGroup.children.length; i++) {
      var child = furnGroup.children[i];
      if (!child) continue;
      var slotId = (child.userData && (child.userData.slotId || child.userData.id)) || '';
      var name = child.name || '';
      var key = (slotId + ' ' + name).toLowerCase();

      if (/bench/.test(key) && registry && registry.mixers && registry.mixers.has(child)) {
        var bmx = registry.mixers.get(child);
        if (bmx) {
          bmx.__paused = true;
          stats.furnMixersPaused++;
        }
      }

      var meshCount = 0;
      var firstMatName = '';
      child.traverse(function (m) {
        if (!m.isMesh) return;
        meshCount++;
        if (!firstMatName && m.material && m.material.name) firstMatName = m.material.name;
        var mats = Array.isArray(m.material) ? m.material : [m.material];
        for (var j = 0; j < mats.length; j++) {
          var mat = mats[j];
          if (!mat || tunedMats.has(mat.uuid)) continue;
          tunedMats.add(mat.uuid);
          optimizeSimpleMaterial(THREE, mat, { maxAniso: 4 });
        }
      });

      if (/street_lamp|lamp/.test(key) || (meshCount >= 20 && /steel|galvanized|bolt|lamp|concrete_aggregate/i.test(firstMatName))) {
        lampAnchors.push(child);
      } else if (/bench/.test(key) || /parkchair/i.test(firstMatName)) {
        benchAnchors.push(child);
      } else if (/trash_bin|trash/.test(key) || /garbage_bin/i.test(firstMatName)) {
        binAnchors.push(child);
      } else if (/bollard/.test(key)) {
        bollardAnchors.push(child);
      } else if (/sign_post|parking sign/.test(key)) {
        signAnchors.push(child);
      } else if (/planter_block|planter/.test(key)) {
        planterAnchors.push(child);
      } else if (/construction_fence|construction fence/.test(key)) {
        fenceAnchors.push(child);
      } else {
        // Gate remaining small street clutter out of 2K shadow frustum & wet reflection
        child.traverse(function (m) {
          if (!m.isMesh) return;
          if (m.castShadow) stats.shadowCulled++;
          m.castShadow = false;
          m.userData.__shadowLocked = true;
          var r = worldRadiusOf(THREE, m);
          if (r < 1.5) {
            m.layers.set(3);
            stats.reflCulled++;
          }
        });
      }
    }

    // Turn on all street-lamp cobra-head lenses and collect exact bulb coordinates BEFORE instancing
    var lampBulbPositions = [];
    var lampTmpBox = new THREE.Box3();
    var lampTmpCenter = new THREE.Vector3();
    var lampTunedLensMats = new Set();
    for (var li = 0; li < lampAnchors.length; li++) {
      var lp = lampAnchors[li];
      lp.updateMatrixWorld(true);
      var anchorBulbs = [];
      var highestY = -Infinity;
      var highestCenter = null;
      lp.traverse(function (m) {
        if (!m.isMesh || !m.geometry) return;
        var mats = Array.isArray(m.material) ? m.material : [m.material];
        var hasLens = false;
        for (var j = 0; j < mats.length; j++) {
          var mat = mats[j];
          if (!mat) continue;
          var mn = mat.name || '';
          if (/translucent_glass|bulb|lamp_glass|light_lens|head_glass/i.test(mn)) {
            hasLens = true;
            if (!lampTunedLensMats.has(mat.uuid)) {
              lampTunedLensMats.add(mat.uuid);
              if (mat.color) mat.color.setHex(0xfff0cf);
              if (mat.emissive) {
                mat.emissive.setHex(0xffca78);
                mat.emissiveIntensity = 3.8;
              }
              mat.transparent = false;
              mat.opacity = 1.0;
              mat.roughness = 0.14;
              mat.needsUpdate = true;
            }
          }
        }
        lampTmpBox.setFromObject(m);
        if (!lampTmpBox.isEmpty()) {
          lampTmpBox.getCenter(lampTmpCenter);
          if (lampTmpBox.max.y > highestY) {
            highestY = lampTmpBox.max.y;
            if (!highestCenter) highestCenter = new THREE.Vector3();
            highestCenter.copy(lampTmpCenter);
          }
          if (hasLens) {
            // Deduplicate multi-pane glass on the same cobra head (~0.9m) while keeping double-arm lamps separate
            var dup = false;
            for (var bi = 0; bi < anchorBulbs.length; bi++) {
              if (anchorBulbs[bi].distanceToSquared(lampTmpCenter) < 0.81) {
                anchorBulbs[bi].lerp(lampTmpCenter, 0.5);
                dup = true;
                break;
              }
            }
            if (!dup) anchorBulbs.push(lampTmpCenter.clone());
          }
        }
      });
      if (!anchorBulbs.length && highestCenter) {
        anchorBulbs.push(highestCenter);
      }
      for (var abi = 0; abi < anchorBulbs.length; abi++) {
        lampBulbPositions.push(anchorBulbs[abi]);
      }
    }
    if (lampBulbPositions.length > 0) {
      addStreetLightGlows(THREE, scene, lampBulbPositions);
    }

    var nearLamps = [];
    var farLamps = [];
    for (var li2 = 0; li2 < lampAnchors.length; li2++) {
      var lp2 = lampAnchors[li2];
      if (distXZ(lp2.position.x, lp2.position.z, 0, 7.5) <= 36) nearLamps.push(lp2);
      else farLamps.push(lp2);
    }
    if (nearLamps.length >= 2) {
      stats.furnInstancedSaved += batchAnchorsIntoInstanced(THREE, furnGroup, nearLamps, 'Street lamps near (instanced)', {
        mergeUntextured: true,
        sharedMats: sharedMats,
        mergedCastShadow: false,
        castShadow: false,
        receiveShadow: false,
        mergedLayer: function (bKey) { return bKey === 'glossy' ? 0 : 3; },
        layer: 3,
      });
      stats.shadowCulled += nearLamps.length;
    }
    if (farLamps.length >= 2) {
      stats.furnInstancedSaved += batchAnchorsIntoInstanced(THREE, furnGroup, farLamps, 'Street lamps far (instanced)', {
        mergeUntextured: true,
        sharedMats: sharedMats,
        mergedCastShadow: false,
        castShadow: false,
        receiveShadow: false,
        layer: 3,
      });
      stats.shadowCulled += farLamps.length;
    }

    var batchSpecs = [
      { list: benchAnchors, name: 'Benches (instanced)' },
      { list: binAnchors, name: 'Trash bins (instanced)' },
      { list: bollardAnchors, name: 'Bollards (instanced)' },
      { list: signAnchors, name: 'Sign posts (instanced)' },
      { list: planterAnchors, name: 'Planter blocks (instanced)' },
      { list: fenceAnchors, name: 'Construction fences (instanced)' },
    ];
    for (var bs = 0; bs < batchSpecs.length; bs++) {
      var spec = batchSpecs[bs];
      if (spec.list.length >= 2) {
        stats.furnInstancedSaved += batchAnchorsIntoInstanced(THREE, furnGroup, spec.list, spec.name, {
          mergeUntextured: true,
          sharedMats: sharedMats,
          mergedCastShadow: false,
          castShadow: false,
          receiveShadow: false,
          layer: 3,
        });
        stats.shadowCulled += spec.list.length;
      } else if (spec.list.length === 1) {
        spec.list[0].traverse(function (m) {
          if (!m.isMesh) return;
          if (m.castShadow) stats.shadowCulled++;
          m.castShadow = false;
          m.userData.__shadowLocked = true;
          m.layers.set(3);
          stats.reflCulled++;
        });
      }
    }
  }

  function measureScene(scene, names) {
    var meshes = 0;
    var tris = 0;
    for (var i = 0; i < names.length; i++) {
      var grp = scene.getObjectByName(names[i]);
      if (!grp) continue;
      grp.traverse(function (obj) {
        if (!obj.isMesh || !obj.visible) return;
        meshes++;
        tris += Math.round(triCountOf(obj.geometry) * (obj.isInstancedMesh ? obj.count : 1));
      });
    }
    return { meshes: meshes, tris: tris };
  }

  function updateOptStats(scene) {
    var groups = ['Vehicles', 'Trees', 'Street Furniture'];
    var after = measureScene(scene, groups);
    var vehAfter = measureScene(scene, ['Vehicles']);
    var treeAfter = measureScene(scene, ['Trees']);
    var furnAfter = measureScene(scene, ['Street Furniture']);

    stats.meshesAfter = after.meshes;
    stats.trisAfter = after.tris;
    stats.vehMeshesAfter = vehAfter.meshes;
    stats.furnMeshesAfter = furnAfter.meshes;
    stats.vehTrisAfter = vehAfter.tris;
    stats.treeTrisAfter = treeAfter.tris;
    stats.furnTrisAfter = furnAfter.tris;
  }

  function freezeStaticTransforms(root) {
    if (!root) return;
    root.updateMatrixWorld(true);
    root.traverse(function (obj) {
      if (!obj || (obj.userData && obj.userData.selectable)) return;
      obj.updateMatrix();
      obj.matrixAutoUpdate = false;
    });
  }

  function optimizeCity() {
    var api = window.__SHOWCASE__;
    if (!api || !api.ready || !api.scene || !api.THREE || stats.applied) return false;
    var THREE = api.THREE;
    var groups = ['Vehicles', 'Trees', 'Street Furniture'];
    if (!api.scene.getObjectByName('Vehicles')) return false;

    stats.applied = true;
    var before = measureScene(api.scene, groups);
    var vehBefore = measureScene(api.scene, ['Vehicles']);
    var furnBefore = measureScene(api.scene, ['Street Furniture']);
    stats.meshesBefore = before.meshes;
    stats.trisBefore = before.tris;
    stats.vehMeshesBefore = vehBefore.meshes;
    stats.furnMeshesBefore = furnBefore.meshes;

    var sharedMats = createSharedOpaqueMaterials(THREE);
    var vehSharedMats = createVehicleSharedMaterials(THREE);

    optimizeVehicles(THREE, api.scene, vehSharedMats);
    optimizeTrees(THREE, api.scene, api.registry);
    optimizeStreetFurniture(THREE, api.scene, api.registry, sharedMats);

    // Optimize skyline buildings and street walls losslessly (FrontSide, simplified materials, capped aniso, static merge, shadow/refl culling)
    optimizeBuildings(THREE, api.scene, sharedMats);

    var groundGroup = api.scene.getObjectByName('Ground & Roads');
    if (groundGroup) {
      var groundAniso = 16;
      if (api.graphics && api.graphics.renderer && api.graphics.renderer.capabilities && api.graphics.renderer.capabilities.getMaxAnisotropy) {
        groundAniso = Math.max(4, Math.min(16, api.graphics.renderer.capabilities.getMaxAnisotropy()));
      }
      var texLoader = typeof THREE.TextureLoader === 'function' ? new THREE.TextureLoader() : null;
      var loadGroundTex = function (url, isColor, rep) {
        if (!texLoader) return null;
        var t = texLoader.load(url, function () {
          t.needsUpdate = true;
          window.__SKY_RF_DIRTY__ = true;
        });
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.anisotropy = groundAniso;
        if (isColor) t.colorSpace = THREE.SRGBColorSpace;
        if (rep && t.repeat) t.repeat.set(rep[0], rep[1]);
        return t;
      };
      var sidewalkMat = null;
      var concreteBlockMat = null;
      var cityFloorMat = null;
      var curbMat = null;
      var curbPaintMat = null;
      if (texLoader) {
        var swMap = loadGroundTex('/assets/city/american-sidewalk_color.jpg', true, [1, 1]);
        var swNorm = loadGroundTex('/assets/city/american-sidewalk_normal.jpg', false, [1, 1]);
        var swRough = loadGroundTex('/assets/city/american-sidewalk_roughness.jpg', false, [1, 1]);
        sidewalkMat = new THREE.MeshStandardMaterial({
          name: 'sidewalk_pbr',
          map: swMap,
          normalMap: swNorm,
          normalScale: new THREE.Vector2(0.42, 0.42),
          roughnessMap: swRough,
          roughness: 1.0,
          metalness: 0.0,
          envMapIntensity: 0.30,
          color: new THREE.Color().setRGB(1.40, 1.32, 1.24),
        });
        sidewalkMat.customProgramCacheKey = function () { return 'sidewalk-pbr-v2'; };
        sidewalkMat.onBeforeCompile = function (shader) {
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <roughnessmap_fragment>',
              '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.78, 0.96, roughnessFactor);\n'
            )
            .replace(
              '#include <map_fragment>',
              '#include <map_fragment>\n{ float swL = dot(diffuseColor.rgb, vec3(0.299,0.587,0.114)); diffuseColor.rgb = clamp(mix(vec3(swL), diffuseColor.rgb, 1.08), 0.0, 1.0); }\n'
            );
        };

        var cbMap = loadGroundTex('/assets/city/concrete048_2k_color.jpg', true, [1.0, 1.0]);
        var cbNorm = loadGroundTex('/assets/city/concrete048_2k_normalgl.jpg', false, [1.0, 1.0]);
        var cbRough = loadGroundTex('/assets/city/concrete048_2k_roughness.jpg', false, [1.0, 1.0]);
        concreteBlockMat = new THREE.MeshStandardMaterial({
          name: 'block_concrete_pbr',
          map: cbMap,
          normalMap: cbNorm,
          normalScale: new THREE.Vector2(0.44, 0.44),
          roughnessMap: cbRough,
          roughness: 1.0,
          metalness: 0.0,
          envMapIntensity: 0.28,
          color: new THREE.Color().setRGB(0.95, 0.90, 0.85),
        });
        concreteBlockMat.customProgramCacheKey = function () { return 'block-concrete-pbr-v2'; };
        concreteBlockMat.onBeforeCompile = function (shader) {
          shader.vertexShader =
            'varying vec3 vBlkW;\n' +
            shader.vertexShader.replace(
              '#include <worldpos_vertex>',
              '#include <worldpos_vertex>\nvBlkW=(modelMatrix*vec4(transformed,1.0)).xyz;\n'
            );
          shader.fragmentShader =
            'varying vec3 vBlkW;\n' +
            shader.fragmentShader
              .replace(
                '#include <map_fragment>',
                '#include <map_fragment>\n' +
                '{\n' +
                '  float jtX = smoothstep(0.0, 0.055, abs(fract(vBlkW.x / 3.0) - 0.5) * 2.0);\n' +
                '  float jtZ = smoothstep(0.0, 0.055, abs(fract(vBlkW.z / 3.0) - 0.5) * 2.0);\n' +
                '  float slabSeam = mix(0.84, 1.0, min(jtX, jtZ));\n' +
                '  float macVar = 0.90 + 0.14 * sin(vBlkW.x * 0.11 + vBlkW.z * 0.09) * cos(vBlkW.z * 0.13);\n' +
                '  diffuseColor.rgb *= slabSeam * macVar;\n' +
                '}\n'
              )
              .replace(
                '#include <roughnessmap_fragment>',
                '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.80, 0.96, roughnessFactor);\n'
              );
        };

        var cfMap = loadGroundTex('/assets/city/concrete048_2k_color.jpg', true, [1.6, 1.6]);
        var cfNorm = loadGroundTex('/assets/city/concrete048_2k_normalgl.jpg', false, [1.6, 1.6]);
        var cfRough = loadGroundTex('/assets/city/concrete048_2k_roughness.jpg', false, [1.6, 1.6]);
        cityFloorMat = new THREE.MeshStandardMaterial({
          name: 'city_floor_pbr',
          map: cfMap,
          normalMap: cfNorm,
          normalScale: new THREE.Vector2(0.36, 0.36),
          roughnessMap: cfRough,
          roughness: 1.0,
          metalness: 0.0,
          envMapIntensity: 0.25,
          color: new THREE.Color().setRGB(0.80, 0.76, 0.73),
          polygonOffset: true,
          polygonOffsetFactor: 2,
          polygonOffsetUnits: 2,
        });

        curbMat = new THREE.MeshStandardMaterial({
          name: 'curb_pbr',
          map: cbMap,
          normalMap: cbNorm,
          normalScale: new THREE.Vector2(0.24, 0.24),
          roughnessMap: cbRough,
          roughness: 0.88,
          metalness: 0.0,
          color: new THREE.Color(0xc8c4be),
        });
        curbPaintMat = new THREE.MeshStandardMaterial({
          name: 'curb_paint_pbr',
          map: cbMap,
          normalMap: cbNorm,
          normalScale: new THREE.Vector2(0.22, 0.22),
          roughnessMap: cbRough,
          roughness: 0.78,
          metalness: 0.0,
          color: new THREE.Color(0xd0d4d4),
        });
      }

      groundGroup.traverse(function (obj) {
        if (!obj.isMesh) return;
        var gName = obj.name || '';
        if (gName === 'City floor') {
          if (cityFloorMat) obj.material = cityFloorMat;
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.userData.__shadowLocked = true;
          obj.layers.set(3);
          stats.reflCulled++;
        } else if (gName === 'Curb (painted)') {
          if (curbPaintMat) obj.material = curbPaintMat;
          if (obj.castShadow) stats.shadowCulled++;
          obj.castShadow = false;
          obj.receiveShadow = true;
          obj.userData.__shadowLocked = true;
        } else if (/^Curb/.test(gName)) {
          if (curbMat) obj.material = curbMat;
          if (obj.castShadow) stats.shadowCulled++;
          obj.castShadow = false;
          obj.receiveShadow = true;
          obj.userData.__shadowLocked = true;
        } else if (gName === 'Sidewalk (plaza side)' && sidewalkMat) {
          obj.material = sidewalkMat;
          obj.receiveShadow = true;
        } else if ((gName === 'Sidewalk / lot (far side)' || gName === 'West block' || gName === 'North block') && concreteBlockMat) {
          obj.material = concreteBlockMat;
          obj.receiveShadow = true;
        } else if (gName === 'Plaza paving' && obj.material) {
          obj.material.aoMap = null;
          obj.material.aoMapIntensity = 0;
          if (obj.material.normalScale && obj.material.normalScale.set) obj.material.normalScale.set(0.36, 0.36);
          obj.material.envMapIntensity = 0.34;
          obj.receiveShadow = true;
          applyAnisotropyToMat(THREE, obj.material, groundAniso);
          obj.material.needsUpdate = true;
        } else if (/asphalt|Street [ABC]/i.test(gName)) {
          obj.receiveShadow = true;
        }
      });
      freezeStaticTransforms(groundGroup);
    }

    var furnGrp = api.scene.getObjectByName('Street Furniture');
    if (furnGrp) freezeStaticTransforms(furnGrp);

    var vehGrp = api.scene.getObjectByName('Vehicles');
    if (vehGrp) {
      for (var vi = 0; vi < vehGrp.children.length; vi++) {
        var vc = vehGrp.children[vi];
        if (!vc) continue;
        if (/^Traffic \(/.test(vc.name || '') || vc.name === '__vehicle_contact_shadows') {
          freezeStaticTransforms(vc);
        } else {
          // Keep top-level selectable car anchors movable in editor, freeze static child meshes
          for (var ci = 0; ci < vc.children.length; ci++) {
            freezeStaticTransforms(vc.children[ci]);
          }
        }
      }
      addVehicleLights(THREE, api.scene);
    }

    window.__SKY_CASTERS_DIRTY__ = true;
    updateOptStats(api.scene);

    if (api.graphics) {
      api.graphics._distKey = '';
      api.graphics.shadowKey = '';
      if (typeof api.graphics.applyDrawDistance === 'function') api.graphics.applyDrawDistance(true);
      if (typeof api.graphics.fitShadow === 'function') api.graphics.fitShadow();
      if (api.graphics.renderer && api.graphics.renderer.shadowMap) {
        api.graphics.renderer.shadowMap.needsUpdate = true;
      }
    }
    window.__SKY_RF_DIRTY__ = true;

    // Async swap distant Traffic (*) + Far parked + Driving sedan onto clean artist-made ~3.8k-tri car-*-lod.glb
    applyDistantVehicleLods(THREE, api, api.scene, api.registry).then(function () {
      var vg = api.scene.getObjectByName('Vehicles');
      if (vg) {
        for (var i = 0; i < vg.children.length; i++) {
          var ch = vg.children[i];
          if (ch && /^Traffic \(/.test(ch.name || '')) freezeStaticTransforms(ch);
        }
      }
    });
    function revealCityScene() {
      if (window.__SKY_CITY_COMMITTED__) return;
      window.__SKY_CITY_COMMITTED__ = true;
      if (typeof api.renderFrames === 'function') api.renderFrames(2);
      if (typeof window.__SKY_CITY_HIDE_LOADER__ === 'function') {
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            window.__SKY_CITY_HIDE_LOADER__();
          });
        });
      }
    }

    // Async replace all City trees + procedural Street Walls background buildings in parallel, then bake world reflections once and reveal all at once
    Promise.all([
      applyMeadowTrees(THREE, api, api.scene, api.registry).catch(function () { return false; }),
      applyBuildingPacks(THREE, api, api.scene).catch(function () { return false; }),
    ]).then(function () {
      bakeVehicleWorldReflections(THREE, api, vehSharedMats);
      revealCityScene();
    });

    if (window.console && console.info) {
      console.info(
        '[SkyCityOpt] Lossless optimization applied: ' +
          stats.meshesBefore + ' -> ' + stats.meshesAfter + ' draw meshes ' +
          '(veh ' + stats.vehMeshesBefore + '->' + stats.vehMeshesAfter +
          ', furn ' + stats.furnMeshesBefore + '->' + stats.furnMeshesAfter + '), ' +
          Math.round(stats.trisBefore / 1000) + 'k -> ' + Math.round(stats.trisAfter / 1000) + 'k tris.'
      );
    }
    return true;
  }

  var _carLightTexCache = null;

  function getCarLightTextures(THREE) {
    if (_carLightTexCache) return _carLightTexCache;

    function makeCanvasTex(w, h, drawFn) {
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      var ctx = c.getContext('2d');
      drawFn(ctx, w, h);
      var tex = new THREE.CanvasTexture(c);
      if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }

    var haloTex = makeCanvasTex(128, 128, function (ctx, w, h) {
      var g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0.0, 'rgba(255,252,240,1.0)');
      g.addColorStop(0.18, 'rgba(255,232,185,0.82)');
      g.addColorStop(0.45, 'rgba(255,195,120,0.26)');
      g.addColorStop(0.75, 'rgba(255,170,85,0.06)');
      g.addColorStop(1.0, 'rgba(255,160,70,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });

    var poolTex = makeCanvasTex(256, 128, function (ctx, w, h) {
      var g = ctx.createRadialGradient(w * 0.22, h * 0.5, 4, w * 0.42, h * 0.5, w * 0.58);
      g.addColorStop(0.0, 'rgba(255,236,196,0.92)');
      g.addColorStop(0.28, 'rgba(255,212,150,0.52)');
      g.addColorStop(0.65, 'rgba(255,186,112,0.14)');
      g.addColorStop(1.0, 'rgba(255,170,90,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Softly feather vertical edges so pool never clips into a hard rectangle
      ctx.globalCompositeOperation = 'destination-in';
      var vy = ctx.createLinearGradient(0, 0, 0, h);
      vy.addColorStop(0.0, 'rgba(0,0,0,0)');
      vy.addColorStop(0.22, 'rgba(0,0,0,1)');
      vy.addColorStop(0.78, 'rgba(0,0,0,1)');
      vy.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = vy;
      ctx.fillRect(0, 0, w, h);
    });

    var beamTex = makeCanvasTex(256, 128, function (ctx, w, h) {
      var gx = ctx.createLinearGradient(0, 0, w, 0);
      gx.addColorStop(0.0, 'rgba(255,242,208,0.88)');
      gx.addColorStop(0.18, 'rgba(255,222,168,0.48)');
      gx.addColorStop(0.55, 'rgba(255,198,132,0.16)');
      gx.addColorStop(1.0, 'rgba(255,180,105,0.0)');
      ctx.fillStyle = gx;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-in';
      var vy = ctx.createLinearGradient(0, 0, 0, h);
      vy.addColorStop(0.0, 'rgba(0,0,0,0)');
      vy.addColorStop(0.32, 'rgba(0,0,0,0.85)');
      vy.addColorStop(0.5, 'rgba(0,0,0,1)');
      vy.addColorStop(0.68, 'rgba(0,0,0,0.85)');
      vy.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = vy;
      ctx.fillRect(0, 0, w, h);
    });

    var interiorTex = makeCanvasTex(128, 128, function (ctx, w, h) {
      var g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0.0, 'rgba(255,232,182,0.95)');
      g.addColorStop(0.32, 'rgba(255,200,128,0.48)');
      g.addColorStop(0.68, 'rgba(255,172,92,0.12)');
      g.addColorStop(1.0, 'rgba(255,155,75,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });

    _carLightTexCache = { halo: haloTex, pool: poolTex, beam: beamTex, interior: interiorTex };
    return _carLightTexCache;
  }

  function addStreetLightGlows(THREE, scene, bulbPositions) {
    if (!THREE || !scene || !bulbPositions || !bulbPositions.length) return 0;
    var prev = scene.getObjectByName('__street_lamp_glows');
    if (prev && prev.parent) prev.parent.remove(prev);

    var tex = getCarLightTextures(THREE);
    var noopRaycast = function () {};
    var root = new THREE.Group();
    root.name = '__street_lamp_glows';
    root.userData.__shadowLocked = true;

    // Single Points draw call for all street-lamp cobra-head bulb halos across the entire city
    var posArr = new Float32Array(bulbPositions.length * 3);
    for (var i = 0; i < bulbPositions.length; i++) {
      posArr[i * 3] = bulbPositions[i].x;
      posArr[i * 3 + 1] = bulbPositions[i].y - 0.08;
      posArr[i * 3 + 2] = bulbPositions[i].z;
    }
    var ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    var ptMat = new THREE.PointsMaterial({
      map: tex.halo,
      color: 0xffd28e,
      size: 2.35,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
    });
    var pts = new THREE.Points(ptGeo, ptMat);
    pts.name = '__street_lamp_halos';
    pts.userData.__shadowLocked = true;
    pts.frustumCulled = false;
    pts.raycast = noopRaycast;
    root.add(pts);

    // Single InstancedMesh draw call for warm ground pools under nearby street lamps
    var poolPositions = [];
    for (var j = 0; j < bulbPositions.length; j++) {
      var bp = bulbPositions[j];
      if (distXZ(bp.x, bp.z, -2, 2) <= 95) {
        poolPositions.push(bp);
      }
    }
    if (poolPositions.length > 0) {
      var lampPoolGeo = new THREE.PlaneGeometry(11.5, 11.5);
      lampPoolGeo.rotateX(-Math.PI / 2);
      var lampPoolMat = new THREE.MeshBasicMaterial({
        map: tex.interior,
        color: 0xffca7a,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      var poolInst = new THREE.InstancedMesh(lampPoolGeo, lampPoolMat, poolPositions.length);
      poolInst.name = '__street_lamp_pools';
      poolInst.castShadow = false;
      poolInst.receiveShadow = false;
      poolInst.userData.__shadowLocked = true;
      poolInst.raycast = noopRaycast;
      var m4 = new THREE.Matrix4();
      for (var k = 0; k < poolPositions.length; k++) {
        var pp = poolPositions[k];
        m4.makeTranslation(pp.x, 0.024, pp.z);
        poolInst.setMatrixAt(k, m4);
      }
      poolInst.instanceMatrix.needsUpdate = true;
      poolInst.computeBoundingSphere();
      root.add(poolInst);
    }

    scene.add(root);
    if (window.console && console.info) {
      console.info('[SkyCityOpt] Turned on ' + bulbPositions.length + ' street lights (' + poolPositions.length + ' ground pools, 0 PointLights).');
    }
    return bulbPositions.length;
  }

  function findCarHeadlightClusterCenters(THREE, car, fx, matRegex, frontFrac, yOffsetFrac, zInsetFrac, box, size, center) {
    var leftSum = new THREE.Vector3();
    var rightSum = new THREE.Vector3();
    var leftCount = 0;
    var rightCount = 0;
    var leftFront = fx > 0 ? -Infinity : Infinity;
    var rightFront = fx > 0 ? -Infinity : Infinity;
    var v = new THREE.Vector3();

    car.traverse(function (obj) {
      if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes || !obj.geometry.attributes.position) return;
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      var matched = false;
      for (var mi = 0; mi < mats.length; mi++) {
        if (mats[mi] && matRegex.test(mats[mi].name || '')) {
          matched = true;
          break;
        }
      }
      if (!matched && !matRegex.test(obj.name || '')) return;

      var pos = obj.geometry.attributes.position;
      var step = Math.max(1, Math.floor(pos.count / 1200));
      for (var pi = 0; pi < pos.count; pi += step) {
        v.fromBufferAttribute(pos, pi).applyMatrix4(obj.matrixWorld);
        if ((v.x - center.x) * fx < size.x * frontFrac) continue;
        if (v.z < center.z) {
          leftSum.add(v);
          leftCount++;
          if (fx > 0 ? v.x > leftFront : v.x < leftFront) leftFront = v.x;
        } else {
          rightSum.add(v);
          rightCount++;
          if (fx > 0 ? v.x > rightFront : v.x < rightFront) rightFront = v.x;
        }
      }
    });

    if (leftCount === 0 || rightCount === 0) return null;
    leftSum.divideScalar(leftCount);
    rightSum.divideScalar(rightCount);

    var yShift = (yOffsetFrac || 0) * size.y;
    var zInset = zInsetFrac || 1.0;
    return [
      new THREE.Vector3(leftFront, leftSum.y + yShift, center.z + (leftSum.z - center.z) * zInset),
      new THREE.Vector3(rightFront, rightSum.y + yShift, center.z + (rightSum.z - center.z) * zInset),
    ];
  }

  function addVehicleLights(THREE, scene) {
    if (!THREE || !scene) return 0;
    var vehGrp = scene.getObjectByName('Vehicles');
    if (!vehGrp) return 0;

    var prev = scene.getObjectByName('__hero_vehicle_lights');
    if (prev && prev.parent) prev.parent.remove(prev);

    var lightRoot = new THREE.Group();
    lightRoot.name = '__hero_vehicle_lights';
    lightRoot.userData.__shadowLocked = true;

    var tex = getCarLightTextures(THREE);
    var noopRaycast = function () {};
    var raycaster = new THREE.Raycaster();
    var rayOrigin = new THREE.Vector3();
    var rayDir = new THREE.Vector3();
    var rayNrm = new THREE.Vector3();
    var normalMat = new THREE.Matrix3();

    // Verified world-space front direction + exact geometry/housing hints for all four hero parked vehicles
    var HERO_SPECS = [
      {
        name: 'WD van', frontX: 1,
        primaryMatRe: /cgphong8sg1|trafficlightglass.*phong8/i, primaryYOff: 0.0, primaryZInset: 0.96,
        fallbackMatRe: /orange_glass/i, fallbackYOff: 0.095, fallbackZInset: 0.94,
        rayYFrac: 0.50, rayZFrac: 0.34,
        coreS: 0.28, haloS: 0.72, domeXFrac: 0.18, domeYFrac: 0.71, domeS: 0.98, poolLen: 6.4, poolW: 3.3,
      },
      {
        name: 'Dark sedan', frontX: 1,
        primaryMatRe: /right_front_light|detal_right|pered far/i, primaryYOff: 0.0, primaryZInset: 0.98,
        rayYFrac: 0.45, rayZFrac: 0.35,
        coreS: 0.24, haloS: 0.62, domeXFrac: 0.04, domeYFrac: 0.66, domeS: 0.84, poolLen: 5.8, poolW: 3.0,
      },
      {
        name: 'Silver SUV', frontX: -1,
        primaryMatRe: null,
        rayYFrac: 0.495, rayZFrac: 0.345,
        coreS: 0.25, haloS: 0.66, domeXFrac: 0.05, domeYFrac: 0.71, domeS: 0.92, poolLen: 6.0, poolW: 3.2,
      },
      {
        name: 'Silver pickup', frontX: -1,
        primaryMatRe: /front_headlights/i, primaryYOff: 0.0, primaryZInset: 0.98,
        rayYFrac: 0.49, rayZFrac: 0.35,
        coreS: 0.26, haloS: 0.68, domeXFrac: 0.08, domeYFrac: 0.71, domeS: 0.86, poolLen: 6.2, poolW: 3.2,
      },
    ];

    var coreMatShared = null;
    var count = 0;
    var box = new THREE.Box3();
    var size = new THREE.Vector3();
    var center = new THREE.Vector3();
    var poolTransforms = [];

    for (var i = 0; i < HERO_SPECS.length; i++) {
      var spec = HERO_SPECS[i];
      var car = vehGrp.getObjectByName(spec.name);
      if (!car) continue;
      car.updateMatrixWorld(true);
      box.setFromObject(car);
      if (box.isEmpty()) continue;
      box.getSize(size);
      box.getCenter(center);

      var fx = spec.frontX;
      var frontEdge = fx > 0 ? box.max.x : box.min.x;

      // Collect car body meshes once for surface-snapping raycasts
      var carMeshes = [];
      car.traverse(function (m) {
        if (m.isMesh && m.visible && m.geometry) carMeshes.push(m);
      });

      // Locate exact left/right headlight centers from GLB headlight meshes when available
      var lampPts = null;
      if (spec.primaryMatRe) {
        lampPts = findCarHeadlightClusterCenters(THREE, car, fx, spec.primaryMatRe, 0.26, spec.primaryYOff, spec.primaryZInset, box, size, center);
      }
      if (!lampPts && spec.fallbackMatRe) {
        lampPts = findCarHeadlightClusterCenters(THREE, car, fx, spec.fallbackMatRe, 0.26, spec.fallbackYOff, spec.fallbackZInset, box, size, center);
      }
      if (!lampPts) {
        var fy = box.min.y + size.y * spec.rayYFrac;
        var fz = size.z * spec.rayZFrac;
        lampPts = [
          new THREE.Vector3(frontEdge, fy, center.z - fz),
          new THREE.Vector3(frontEdge, fy, center.z + fz),
        ];
      }

      // Snap every headlight flush onto the car's actual surface along (-fx, 0, 0) so nothing ever floats
      var carLightGrp = new THREE.Group();
      carLightGrp.name = '__lights_' + spec.name.replace(/\s+/g, '_');

      for (var li = 0; li < lampPts.length; li++) {
        var lp = lampPts[li];
        var hitPos = lp.clone();
        if (carMeshes.length > 0) {
          rayOrigin.set(frontEdge + fx * 0.45, lp.y, lp.z);
          rayDir.set(-fx, 0, 0);
          raycaster.set(rayOrigin, rayDir);
          raycaster.near = 0.0;
          raycaster.far = Math.max(1.2, size.x * 0.45);
          var hits = raycaster.intersectObjects(carMeshes, false);
          var bestHit = null;
          for (var hi = 0; hi < hits.length; hi++) {
            var h = hits[hi];
            if (!h.face) { bestHit = h; break; }
            normalMat.getNormalMatrix(h.object.matrixWorld);
            rayNrm.copy(h.face.normal).applyMatrix3(normalMat).normalize();
            if (rayNrm.x * fx > 0.2) { bestHit = h; break; }
          }
          if (!bestHit && hits.length > 0) bestHit = hits[0];
          if (bestHit) {
            hitPos.copy(bestHit.point);
          }
        }
        // Keep tightly seated flush on the lens surface (1.2cm proud for clean depthTest without floating)
        hitPos.x += fx * 0.014;

        if (!coreMatShared) {
          coreMatShared = new THREE.SpriteMaterial({
            map: tex.halo,
            color: 0xfff5de,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.96,
            depthWrite: false,
            depthTest: true,
            toneMapped: false,
          });
        }
        var core = new THREE.Sprite(coreMatShared);
        core.position.copy(hitPos);
        core.scale.set(spec.coreS, spec.coreS * 0.72, 1);
        core.userData.__shadowLocked = true;
        core.raycast = noopRaycast;
        carLightGrp.add(core);

        var haloMat = new THREE.SpriteMaterial({
          map: tex.halo,
          color: 0xffd99c,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
          depthTest: true,
          toneMapped: false,
        });
        var halo = new THREE.Sprite(haloMat);
        halo.position.set(hitPos.x + fx * 0.025, hitPos.y, hitPos.z);
        halo.scale.set(spec.haloS, spec.haloS * 0.68, 1);
        halo.userData.__shadowLocked = true;
        halo.raycast = noopRaycast;
        carLightGrp.add(halo);
      }

      // Queue road light pool matrix (all 4 rendered in ONE InstancedMesh draw call)
      poolTransforms.push({
        x: frontEdge + fx * (spec.poolLen * 0.46),
        y: 0.028,
        z: center.z,
        rotY: fx > 0 ? 0 : Math.PI,
        sx: spec.poolLen,
        sz: spec.poolW,
      });

      // Soft warm interior cabin glow sprite (zero PointLight cost; paired with emissive interior materials)
      var domeX = center.x + fx * size.x * spec.domeXFrac;
      var domeY = box.min.y + size.y * spec.domeYFrac;
      var intMat = new THREE.SpriteMaterial({
        map: tex.interior,
        color: 0xffcf85,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      var intSprite = new THREE.Sprite(intMat);
      intSprite.position.set(domeX, domeY - 0.04, center.z);
      intSprite.scale.set(spec.domeS * 1.25, spec.domeS * 0.70, 1);
      intSprite.userData.__shadowLocked = true;
      intSprite.raycast = noopRaycast;
      carLightGrp.add(intSprite);

      lightRoot.add(carLightGrp);
      count++;
    }

    // Single InstancedMesh for all 4 hero car asphalt headlight pools (zero PointLights, zero beam sheets)
    if (poolTransforms.length > 0) {
      var poolGeo = new THREE.PlaneGeometry(1, 1);
      poolGeo.rotateX(-Math.PI / 2);
      var poolMat = new THREE.MeshBasicMaterial({
        map: tex.pool,
        color: 0xffe0ad,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.40,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      var poolInst = new THREE.InstancedMesh(poolGeo, poolMat, poolTransforms.length);
      poolInst.name = '__hero_headlight_pools';
      poolInst.castShadow = false;
      poolInst.receiveShadow = false;
      poolInst.userData.__shadowLocked = true;
      poolInst.raycast = noopRaycast;
      var pm4 = new THREE.Matrix4();
      var pPos = new THREE.Vector3();
      var pQuat = new THREE.Quaternion();
      var pScale = new THREE.Vector3();
      var yAxis = new THREE.Vector3(0, 1, 0);
      for (var pi = 0; pi < poolTransforms.length; pi++) {
        var pt = poolTransforms[pi];
        pPos.set(pt.x, pt.y, pt.z);
        pQuat.setFromAxisAngle(yAxis, pt.rotY);
        pScale.set(pt.sx, 1, pt.sz);
        pm4.compose(pPos, pQuat, pScale);
        poolInst.setMatrixAt(pi, pm4);
      }
      poolInst.instanceMatrix.needsUpdate = true;
      poolInst.computeBoundingSphere();
      lightRoot.add(poolInst);
    }

    scene.add(lightRoot);
    if (window.console && console.info) {
      console.info('[SkyCityOpt] Attached flush headlights & cabin glow on ' + count + ' hero vehicles (0 PointLights).');
    }
    return count;
  }

  var poll = setInterval(function () {
    try {
      // Kick off Meadow tree & building-pack downloads immediately in parallel with showcase assets
      if (window.__SHOWCASE__ && typeof window.__SHOWCASE__.loadExternalGlb === 'function') {
        prefetchMeadowTrees(window.__SHOWCASE__);
        prefetchBuildingPacks(window.__SHOWCASE__);
      }
      if (optimizeCity()) clearInterval(poll);
    } catch (e) {
      clearInterval(poll);
      window.__SKY_CITY_COMMITTED__ = true;
      if (typeof window.__SKY_CITY_HIDE_LOADER__ === 'function') window.__SKY_CITY_HIDE_LOADER__();
      if (window.console && console.warn) {
        console.warn('[SkyCityOpt] Optimization error:', e);
      }
    }
  }, 30);

  window.__SKY_CITY_OPT__ = {
    stats: stats,
    run: optimizeCity,
  };
})();
