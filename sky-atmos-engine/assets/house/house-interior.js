(function () {
  'use strict';

  var HOUSE_X = -900;
  var HOUSE_Z = 0;
  var HOUSE_SUN_X = 0.56;
  var HOUSE_SUN_Y = 0.46;
  var HOUSE_SUN_Z = 0.69;

  var state = {
    built: false,
    group: null,
    extGroup: null,
    intGroup: null,
    lightGroup: null,
    landGroup: null,
    flameUniforms: null,
    fireLight: null,
    error: null,
    gradeApplied: false,
    savedEnv: null,
    layers: { exterior: true, interior: true, lights: true, landscaping: true },
  };

  function captureCtors(env, scene) {
    var diag = env.__diag;
    if (!diag || !diag.terrain || !diag.grassGroup || !diag.sky || !diag.sun) return null;
    var Mesh = diag.terrain.constructor;
    var Group = diag.grassGroup.constructor;
    var Plane = diag.terrain.geometry.constructor;
    var BufferAttribute = diag.terrain.geometry.getAttribute('position').constructor;
    var ShaderMaterial = diag.sky.material.constructor;
    var Color = diag.terrain.material.color.constructor;
    var Vector3 = diag.sun.position.constructor;
    var BufferGeometry = Object.getPrototypeOf(Object.getPrototypeOf(diag.terrain.geometry)).constructor || Plane;
    var Std = null, Box = null, CanvasTexture = null, colorSpace = null;
    scene.traverse(function (o) {
      if (!Std && o.isMesh && o.material && o.material.isMeshStandardMaterial) Std = o.material.constructor;
      if (!Box && o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry') Box = o.geometry.constructor;
      if (!CanvasTexture && o.material && o.material.map && o.material.map.isTexture && !o.material.map.isDataTexture) {
        CanvasTexture = o.material.map.constructor;
        colorSpace = o.material.map.colorSpace;
      }
    });
    if ((!Std || !Box || !CanvasTexture) && typeof env.createBoxMesh === 'function') {
      var tmp = env.createBoxMesh();
      if (!Std && tmp.material) Std = tmp.material.constructor;
      if (!Box && tmp.geometry) Box = tmp.geometry.constructor;
      if (!CanvasTexture && tmp.material && tmp.material.map) {
        CanvasTexture = tmp.material.map.constructor;
        colorSpace = tmp.material.map.colorSpace;
      }
      if (tmp.geometry && tmp.geometry.dispose) tmp.geometry.dispose();
      if (tmp.material && tmp.material.dispose) tmp.material.dispose();
    }
    if (!Std || !Box || !CanvasTexture) return null;
    return {
      Mesh: Mesh, Group: Group, Plane: Plane, Box: Box,
      BufferGeometry: BufferGeometry, BufferAttribute: BufferAttribute,
      Std: Std, ShaderMaterial: ShaderMaterial, CanvasTexture: CanvasTexture,
      colorSpace: colorSpace, Color: Color, Vector3: Vector3,
    };
  }

  function addBookRow(parent, C, Core, M, x, y, z, count, ry, seed) {
    var mats = [M.bookA, M.bookB, M.bookC, M.bookD];
    var cur = 0;
    var g = new C.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry || 0;
    for (var i = 0; i < count; i++) {
      var t = 0.028 + ((i * 7 + seed) % 3) * 0.008;
      var h = 0.21 + ((i * 13 + seed) % 4) * 0.028;
      var d = 0.16 + ((i * 5 + seed) % 2) * 0.02;
      Core.addMesh(g, C, Core.makeBeveledBox(C, t, h, d, 0.003, 2), mats[(i + seed) % mats.length], cur + t * 0.5, h * 0.5, 0, 0, 0, 0, false, true);
      cur += t + 0.004;
    }
    parent.add(g);
  }

  function addTableLamp(parent, C, Core, M, x, y, z, scale) {
    var s = scale || 1.0;
    var g = new C.Group();
    g.position.set(x, y, z);
    var base = Core.makeLathe(C, [[0.11*s,0],[0.13*s,0.08*s],[0.11*s,0.22*s],[0.05*s,0.32*s],[0.03*s,0.36*s]], 18);
    Core.addMesh(g, C, base, M.linenOat, 0, 0, 0, 0, 0, 0, false, true);
    Core.addMesh(g, C, Core.makeLathe(C, [[0.012*s,0.35*s],[0.012*s,0.44*s]], 8), M.brass, 0, 0, 0, 0, 0, 0, false, false);
    var shade = Core.makeLathe(C, [[0.18*s,0.38*s],[0.15*s,0.58*s]], 22);
    Core.addMesh(g, C, shade, M.lampShade, 0, 0, 0, 0, 0, 0, false, false);
    parent.add(g);
  }

  function addFramedArt(parent, C, Core, M, artMat, w, h, x, y, z, ry) {
    var g = new C.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry || 0;
    Core.addMesh(g, C, Core.makeBeveledBox(C, w + 0.08, h + 0.08, 0.038, 0.006, 2), M.whiteOak, 0, 0, 0, 0, 0, 0, false, true);
    Core.addMesh(g, C, new C.Plane(w, h), artMat, 0, 0, 0.022, 0, 0, 0, false, false);
    parent.add(g);
  }

  function addWindowCurtains(parent, C, Core, M, x, ceilY, floorY, z, ry, winW) {
    var g = new C.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry || 0;
    var rodY = ceilY - 0.18;
    var rodW = winW + 0.96;
    Core.addMesh(g, C, Core.makeTube(C, [[-rodW * 0.5, rodY, 0], [rodW * 0.5, rodY, 0]], 0.014, 4, 8), M.brass, 0, 0, 0, 0, 0, 0, false, false);
    [-rodW * 0.5, rodW * 0.5].forEach(function (fx) {
      Core.addMesh(g, C, Core.makeLathe(C, [[0.008,0],[0.028,0.015],[0.028,0.04],[0.008,0.055]], 10), M.brass, fx, rodY, 0, 0, 0, Math.PI * 0.5, false, false);
    });
    var panH = rodY - floorY - 0.03;
    var panGeo = Core.makeCurtainPanel(C, 0.54, panH, 4.0, 0.045);
    [-1, 1].forEach(function (s) {
      Core.addMesh(g, C, panGeo, M.curtain, s * (winW * 0.5 + 0.18), floorY + panH * 0.5 + 0.02, 0.02, 0, 0, 0, false, true);
    });
    parent.add(g);
  }

  function addCeilingCan(parent, C, Core, M, x, ceilY, z) {
    Core.addMesh(parent, C, Core.makeLathe(C, [[0.085,0],[0.085,-0.01],[0.06,-0.01]], 14), M.trim, x, ceilY - 0.006, z, 0, 0, 0, false, false);
    Core.addMesh(parent, C, Core.makeLathe(C, [[0.055,-0.012],[0.001,-0.012]], 12), M.warmBulb, x, ceilY - 0.006, z, 0, 0, 0, false, false);
  }

  function buildInterior(C, Core, THREE, M) {
    var g = new C.Group();
    g.name = 'HouseInterior';
    var FY = 0.48;
    var CY = 3.68;

    // ==================== 1. LIVING ROOM ====================
    // Woven Vintage Area Rug
    Core.addMesh(g, C, Core.makeBeveledBox(C, 3.85, 0.016, 2.75, 0.006, 2), M.livingRug, -4.4, FY + 0.012, 2.6, 0, 0, 0, false, true);
    Core.addContactShadow(g, C, M, -2.4, FY + 0.023, 2.6, 1.55, 2.85);
    Core.addContactShadow(g, C, M, -4.35, FY + 0.023, 2.6, 1.25, 1.85);
    Core.addContactShadow(g, C, M, -4.3, FY + 0.023, 4.45, 1.05, 1.05);
    Core.addContactShadow(g, C, M, -6.95, FY + 0.011, 2.6, 1.15, 2.5);

    // Hero Bouclé Sofa facing West fireplace (at x = -2.4, z = 2.6)
    var sofa = new C.Group();
    sofa.position.set(-2.4, FY, 2.6);
    sofa.rotation.y = -Math.PI * 0.5;
    // Tapered walnut legs
    [[-1.12, -0.40], [1.12, -0.40], [-1.12, 0.40], [1.12, 0.40]].forEach(function (lg) {
      Core.addMesh(sofa, C, Core.makeLathe(C, [[0.022,0],[0.036,0.14]], 10), M.walnut, lg[0], 0, lg[1], 0, 0, 0, false, true);
    });
    // Upholstered base frame
    Core.addMesh(sofa, C, Core.makeBeveledBox(C, 2.48, 0.22, 0.96, 0.035, 3), M.boucle, 0, 0.23, 0, 0, 0, 0, true, true);
    // Rolled beveled arms
    [-1.14, 1.14].forEach(function (ax) {
      Core.addMesh(sofa, C, Core.makeBeveledBox(C, 0.20, 0.48, 0.94, 0.055, 3), M.boucle, ax, 0.48, 0.0, 0, 0, 0, true, true);
    });
    // Backrest shell
    Core.addMesh(sofa, C, Core.makeBeveledBox(C, 2.44, 0.56, 0.22, 0.05, 3), M.boucle, 0, 0.56, -0.37, -0.1, 0, 0, true, true);
    // 3 plump seat cushions + 3 angled back cushions
    [-0.72, 0, 0.72].forEach(function (cx) {
      Core.addMesh(sofa, C, Core.makeBeveledBox(C, 0.70, 0.16, 0.74, 0.052, 4), M.boucle, cx, 0.40, 0.08, 0, 0, 0, true, true);
      Core.addMesh(sofa, C, Core.makePillow(C, 0.69, 0.44, 0.20, 8), M.boucle, cx, 0.66, -0.22, -0.22, 0, 0, false, true);
    });
    // 4 Organic Accent Pillows
    Core.addMesh(sofa, C, Core.makePillow(C, 0.44, 0.42, 0.15, 8), M.linenSage, -0.84, 0.63, -0.06, -0.28, 0.42, 0.08, false, true);
    Core.addMesh(sofa, C, Core.makePillow(C, 0.38, 0.36, 0.14, 8), M.linenTerracotta, -0.62, 0.61, 0.04, -0.25, 0.28, -0.05, false, true);
    Core.addMesh(sofa, C, Core.makePillow(C, 0.44, 0.42, 0.15, 8), M.linenNavy, 0.84, 0.63, -0.06, -0.28, -0.42, -0.08, false, true);
    Core.addMesh(sofa, C, Core.makePillow(C, 0.36, 0.34, 0.13, 8), M.linenOat, 0.64, 0.60, 0.05, -0.22, -0.2, 0.04, false, true);
    // Draped Throw Blanket over sofa edge
    var throwGeo = Core.makeDrapedCloth(C, 0.68, 0.92, 0.34, 8.5);
    Core.addMesh(sofa, C, throwGeo, M.linenOat, 0.92, 0.50, 0.12, 0.05, 0.12, 0, false, true);
    g.add(sofa);

    // Curved Accent Armchair (near living room front window)
    var chair = new C.Group();
    chair.position.set(-4.3, FY, 4.45);
    chair.rotation.y = Math.PI - 0.55;
    [[-0.31, -0.29], [0.31, -0.29], [-0.31, 0.29], [0.31, 0.29]].forEach(function (cl) {
      Core.addMesh(chair, C, Core.makeLathe(C, [[0.018,0],[0.028,0.28]], 10), M.walnut, cl[0], 0, cl[1], 0, 0, 0, false, true);
    });
    Core.addMesh(chair, C, Core.makeBeveledBox(C, 0.72, 0.15, 0.68, 0.045, 3), M.linenOat, 0, 0.35, 0.02, 0, 0, 0, true, true);
    Core.addMesh(chair, C, Core.makePillow(C, 0.68, 0.44, 0.18, 8), M.linenOat, 0, 0.61, -0.25, -0.26, 0, 0, true, true);
    [-0.34, 0.34].forEach(function (ax) {
      Core.addMesh(chair, C, Core.makeBeveledBox(C, 0.065, 0.055, 0.64, 0.018, 2), M.walnut, ax, 0.54, 0, 0, 0, 0, false, true);
      Core.addMesh(chair, C, new C.Box(0.05, 0.26, 0.05), M.walnut, ax, 0.41, 0.26, 0, 0, 0, false, true);
    });
    Core.addMesh(chair, C, Core.makePillow(C, 0.36, 0.28, 0.12, 7), M.linenTerracotta, 0, 0.54, -0.06, -0.35, 0.1, 0, false, true);
    g.add(chair);

    // Oval Beveled Walnut Coffee Table + styling (vase, books, candle)
    var ct = new C.Group();
    ct.position.set(-4.35, FY, 2.6);
    var topGeo = Core.makeBeveledBox(C, 0.86, 0.048, 1.48, 0.022, 4);
    Core.addMesh(ct, C, topGeo, M.walnut, 0, 0.42, 0, 0, 0, 0, true, true);
    [[-0.31, -0.54], [0.31, -0.54], [-0.31, 0.54], [0.31, 0.54]].forEach(function (l) {
      Core.addMesh(ct, C, Core.makeLathe(C, [[0.018,0],[0.032,0.40]], 10), M.walnut, l[0], 0, l[1], 0, 0, 0, false, true);
    });
    // Ceramic vase + greenery stems
    Core.addMesh(ct, C, Core.makeLathe(C, [[0.06,0],[0.095,0.09],[0.085,0.18],[0.042,0.25],[0.048,0.27]], 18), M.linenWhite, 0.04, 0.44, -0.24, 0, 0, 0, false, true);
    for (var st = 0; st < 4; st++) {
      var sa = st * 1.5;
      Core.addMesh(ct, C, Core.makeTube(C, [[0.04,0.66,-0.24],[0.04+Math.cos(sa)*0.08,0.82,-0.24+Math.sin(sa)*0.08],[0.04+Math.cos(sa)*0.15,0.92,-0.24+Math.sin(sa)*0.15]], 0.005, 5, 5), M.leafSage, 0, 0, 0, 0, 0, 0, false, false);
    }
    // Coffee table stacked art books + brass candle
    Core.addMesh(ct, C, Core.makeBeveledBox(C, 0.28, 0.032, 0.36, 0.004, 2), M.bookD, -0.05, 0.46, 0.26, 0, 0.14, 0, false, true);
    Core.addMesh(ct, C, Core.makeBeveledBox(C, 0.24, 0.026, 0.30, 0.004, 2), M.bookC, -0.05, 0.49, 0.26, 0, -0.08, 0, false, true);
    Core.addMesh(ct, C, Core.makeLathe(C, [[0.045,0],[0.048,0.09]], 14), M.brass, 0.18, 0.44, 0.04, 0, 0, 0, false, false);
    g.add(ct);

    // Stacked-Stone Fireplace on West Wall + Mantel + TV + Animated GLSL Flame
    var fp = new C.Group();
    fp.position.set(-7.42, FY, 2.6);
    fp.rotation.y = Math.PI * 0.5;
    // Raised stone hearth
    Core.addMesh(fp, C, Core.makeBeveledBox(C, 2.24, 0.18, 0.66, 0.018, 2), M.stone, 0, 0.09, 0.34, 0, 0, 0, true, true);
    // Hearth slab cap
    Core.addMesh(fp, C, Core.makeBeveledBox(C, 2.30, 0.055, 0.72, 0.014, 2), M.concrete, 0, 0.20, 0.34, 0, 0, 0, false, true);
    // Surround cheeks & upper chimney breast
    Core.addMesh(fp, C, Core.makeBeveledBox(C, 0.52, 1.15, 0.58, 0.018, 2), M.stone, -0.78, 0.76, 0.12, 0, 0, 0, true, true);
    Core.addMesh(fp, C, Core.makeBeveledBox(C, 0.52, 1.15, 0.58, 0.018, 2), M.stone, 0.78, 0.76, 0.12, 0, 0, 0, true, true);
    Core.addMesh(fp, C, Core.makeBeveledBox(C, 2.08, 1.92, 0.58, 0.02, 2), M.stone, 0, 2.24, 0.12, 0, 0, 0, true, true);
    // Dark firebox recess
    Core.addMesh(fp, C, new C.Box(1.06, 1.02, 0.42), new C.Std({ color: 0x161413, roughness: 0.95 }), 0, 0.72, 0.02, 0, 0, 0, false, true);
    // Chunky walnut mantel beam
    Core.addMesh(fp, C, Core.makeBeveledBox(C, 2.36, 0.16, 0.34, 0.018, 3), M.walnut, 0, 1.32, 0.42, 0, 0, 0, true, true);
    // Split firewood logs + glowing ember bed
    Core.addMesh(fp, C, Core.makeTube(C, [[-0.28,0.28,0.18],[0.26,0.31,0.16]], 0.055, 6, 8), M.mulch, 0, 0, 0, 0, 0, 0, false, false);
    Core.addMesh(fp, C, Core.makeTube(C, [[-0.22,0.31,0.12],[0.18,0.42,0.22]], 0.048, 6, 8), M.mulch, 0, 0, 0, 0, 0, 0, false, false);
    Core.addMesh(fp, C, Core.makeBeveledBox(C, 0.68, 0.05, 0.28, 0.02, 2), new C.Std({ color: 0xff5511, emissive: 0xff4c0d, emissiveIntensity: 1.9, roughness: 0.9 }), 0, 0.24, 0.16, 0, 0, 0, false, false);

    // Animated GLSL Flickering Flame Plane
    state.flameUniforms = { uTime: { value: 0.0 } };
    var flameMat = new C.ShaderMaterial({
      uniforms: state.flameUniforms,
      transparent: true,
      depthWrite: false,
      side: 2,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader:
        'uniform float uTime; varying vec2 vUv;' +
        'float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }' +
        'float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);' +
        'return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }' +
        'void main(){ vec2 u=vUv; float cx=(u.x-0.5)*2.0;' +
        'float w=n2(vec2(u.x*4.5, u.y*5.0 - uTime*3.6));' +
        'float w2=n2(vec2(u.x*9.0 + 3.1, u.y*8.5 - uTime*5.4));' +
        'float f=(w*0.65+w2*0.35);' +
        'float shape=1.0 - abs(cx + (f-0.5)*0.45) - pow(u.y, 1.35);' +
        'float a=smoothstep(0.18, 0.62, shape + (f-0.45)*0.35) * smoothstep(0.0,0.12,u.y);' +
        'vec3 col=mix(vec3(1.0,0.28,0.03), vec3(1.0,0.88,0.42), clamp(shape*1.15 - u.y*0.3, 0.0, 1.0));' +
        'gl_FragColor=vec4(col*1.6, a*0.92); }',
    });
    Core.addMesh(fp, C, new C.Plane(0.68, 0.56), flameMat, 0, 0.54, 0.16, 0, 0, 0, false, false);

    // Framed Art-Mode TV above Mantel
    Core.addMesh(fp, C, Core.makeBeveledBox(C, 1.48, 0.86, 0.045, 0.006, 2), M.blackMetal, 0, 2.02, 0.44, 0, 0, 0, false, true);
    Core.addMesh(fp, C, new C.Plane(1.38, 0.76), M.tvScreen, 0, 2.02, 0.468, 0, 0, 0, false, false);
    g.add(fp);

    // Side Tables + Turned Ceramic Lamps flanking Sofa
    [-1.12, 1.12].forEach(function (dz, idx) {
      Core.addMesh(g, C, Core.makeLathe(C, [[0.19,0],[0.21,0.52],[0.24,0.55]], 18), M.whiteOak, -2.4, FY, 2.6 + dz * 1.48, 0, 0, 0, false, true);
      addTableLamp(g, C, Core, M, -2.4, FY + 0.55, 2.6 + dz * 1.48, 0.95);
    });

    // Arched Brass Floor Lamp (swept Catmull-Rom tube behind sofa corner — clear of camera lens!)
    var flGroup = new C.Group();
    flGroup.position.set(-1.62, FY, 0.72);
    flGroup.rotation.y = -2.55;
    Core.addMesh(flGroup, C, Core.makeLathe(C, [[0.18,0],[0.18,0.03],[0.16,0.04]], 20), M.carrara, 0, 0, 0, 0, 0, 0, false, true);
    Core.addMesh(flGroup, C, Core.makeTube(C, [[0,0.04,0],[0,1.15,0],[0.18,1.72,0],[0.56,1.90,0],[0.82,1.74,0]], 0.015, 22, 8), M.brass, 0, 0, 0, 0, 0, 0, false, false);
    Core.addMesh(flGroup, C, Core.makeLathe(C, [[0.22,1.52],[0.14,1.72]], 20), M.lampShade, 0.82, 0, 0, 0, 0, 0, false, false);
    g.add(flGroup);

    // Built-in low credenza + coastal wall art on living spine wall (x = 0.08, z = 2.6 -> no, beside bedroom doorway at z=4.5)
    Core.addMesh(g, C, Core.makeBeveledBox(C, 0.42, 0.82, 1.38, 0.012, 2), M.whiteOak, 0.08, FY + 0.41, 4.65, 0, 0, 0, true, true);
    addBookRow(g, C, Core, M, 0.08, FY + 0.82, 4.35, 6, Math.PI * 0.5, 3);
    addFramedArt(g, C, Core, M, M.artCoastal, 1.08, 0.80, 0.24, FY + 1.82, 4.65, -Math.PI * 0.5);

    // Pleated curtains on Living room windows
    addWindowCurtains(g, C, Core, M, -4.2, CY, FY, 5.72, Math.PI, 2.8);
    addWindowCurtains(g, C, Core, M, -7.72, CY, FY, 4.6, Math.PI * 0.5, 1.05);
    addWindowCurtains(g, C, Core, M, -7.72, CY, FY, 0.6, Math.PI * 0.5, 1.05);
    // Fireplace brass tool stand + woven basket with folded linen throw
    var bsGroup = new C.Group();
    bsGroup.position.set(-6.92, FY, 3.92);
    Core.addMesh(bsGroup, C, Core.makeLathe(C, [[0.18,0],[0.24,0.22],[0.25,0.34],[0.22,0.35],[0.20,0.24],[0.01,0.02]], 18), M.coirMat, 0, 0, 0, 0, 0, 0, true, true);
    Core.addMesh(bsGroup, C, Core.makePillow(C, 0.28, 0.22, 0.26, 6), M.linenOat, 0.02, 0.34, 0.02, 0.2, 0.4, 0.1, false, true);
    g.add(bsGroup);
    Core.addMesh(g, C, Core.makeLathe(C, [[0.10,0],[0.10,0.025],[0.014,0.03],[0.014,0.72],[0.035,0.76]], 14), M.brass, -6.98, FY, 1.25, 0, 0, 0, false, true);
    // Sunlit window floor patches + wall-floor crevice AO strips
    Core.addSunPatch(g, C, M, -4.3, FY + 0.018, 3.65, 2.9, 2.4, 0.15);
    Core.addSunPatch(g, C, M, -4.2, FY + 0.018, -3.9, 2.5, 1.9, -0.1);
    Core.addSunPatch(g, C, M, 4.3, FY + 0.018, 3.85, 2.6, 2.2, 0.12);
    Core.addCornerAO(g, C, M, -7.73, FY + 0.22, 0.0, 11.4, 0.44, Math.PI * 0.5, false);
    Core.addCornerAO(g, C, M, 0.0, FY + 0.22, -5.73, 15.2, 0.44, 0, false);
    Core.addCornerAO(g, C, M, 7.73, FY + 0.22, 0.0, 11.4, 0.44, -Math.PI * 0.5, false);
    Core.addCornerAO(g, C, M, 0.0, FY + 0.22, 5.73, 15.2, 0.44, Math.PI, false);

    // ==================== 2. KITCHEN ====================
    // Rear L-shaped Sage Shaker Cabinets (beveled doors + stacked drawers + dark reveal gaps + brass pulls)
    var kBackLen = 5.55, kBackX = -4.82;
    Core.addMesh(g, C, new C.Box(kBackLen, 0.11, 0.52), M.blackMetal, kBackX, FY + 0.055, -5.46, 0, 0, 0, false, true);
    Core.addMesh(g, C, new C.Box(kBackLen, 0.79, 0.60), M.sageCabinetGap, kBackX, FY + 0.505, -5.42, 0, 0, 0, true, true);
    for (var kd = 0; kd < 7; kd++) {
      var kx = -7.19 + kd * 0.79;
      if (kd === 2 || kd === 5) {
        // 3-stack wide drawer bank
        [0.78, 0.52, 0.25].forEach(function (dy, di) {
          var dr = Core.makeShakerDoor(C, 0.75, di === 0 ? 0.20 : 0.26, M.sageCabinet, M.brass, 'center', M.sageCabinetGap);
          dr.position.set(kx, FY + dy, -5.105);
          g.add(dr);
        });
      } else {
        // Top drawer + tall lower Shaker door
        var td = Core.makeShakerDoor(C, 0.75, 0.18, M.sageCabinet, M.brass, 'center', M.sageCabinetGap);
        td.position.set(kx, FY + 0.79, -5.105);
        g.add(td);
        var ld = Core.makeShakerDoor(C, 0.75, 0.54, M.sageCabinet, M.brass, kd % 2 ? 'left' : 'right', M.sageCabinetGap);
        ld.position.set(kx, FY + 0.41, -5.105);
        g.add(ld);
      }
    }
    Core.addMesh(g, C, Core.makeBeveledBox(C, kBackLen + 0.08, 0.052, 0.67, 0.008, 2), M.quartz, kBackX, FY + 0.925, -5.40, 0, 0, 0, false, true);
    // Undermount stainless sink basin + curved gooseneck brass faucet + soap dispenser
    Core.addMesh(g, C, new C.Box(0.80, 0.03, 0.48), M.stainless, -3.8, FY + 0.94, -5.40, 0, 0, 0, false, true);
    Core.addMesh(g, C, new C.Box(0.72, 0.02, 0.40), new C.Std({ color: 0x7c848c, roughness: 0.30, metalness: 0.55 }), -3.8, FY + 0.952, -5.40, 0, 0, 0, false, false);
    Core.addMesh(g, C, Core.makeTube(C, [[-3.8, FY+0.95, -5.62], [-3.8, FY+1.27, -5.62], [-3.8, FY+1.35, -5.48], [-3.8, FY+1.21, -5.39]], 0.014, 16, 8), M.brass, 0, 0, 0, 0, 0, 0, false, false);
    Core.addMesh(g, C, Core.makeLathe(C, [[0.018,0],[0.018,0.065],[0.008,0.08]], 10), M.brass, -3.52, FY + 0.95, -5.61, 0, 0, 0, false, false);
    // Glossy Subway Tile Backsplash split cleanly below rear sink & west kitchen windows
    Core.addMesh(g, C, new C.Plane(5.6, 0.18), M.subway, -4.82, FY + 1.00, -5.74, 0, 0, 0, false, true);
    Core.addMesh(g, C, new C.Plane(1.72, 0.64), M.subway, -6.76, FY + 1.24, -5.74, 0, 0, 0, false, true);
    Core.addMesh(g, C, new C.Plane(4.4, 0.18), M.subway, -7.74, FY + 1.00, -3.45, 0, Math.PI * 0.5, 0, false, true);
    Core.addMesh(g, C, new C.Plane(1.6, 0.64), M.subway, -7.74, FY + 1.24, -1.72, 0, Math.PI * 0.5, 0, false, true);

    // West return run (x = -7.42, z in [-5.1, -1.6]) with Shaker cabinet doors + 5-burner Gas Range + Chimney Hood!
    Core.addMesh(g, C, new C.Box(0.54, 0.11, 3.6), M.blackMetal, -7.45, FY + 0.055, -3.3, 0, 0, 0, false, true);
    Core.addMesh(g, C, new C.Box(0.60, 0.79, 3.6), M.sageCabinetGap, -7.42, FY + 0.505, -3.3, 0, 0, 0, true, true);
    [-4.66, -3.96, -2.14].forEach(function (wz, wi) {
      var wd = Core.makeShakerDoor(C, 0.66, 0.54, M.sageCabinet, M.brass, wi % 2 ? 'right' : 'left', M.sageCabinetGap);
      wd.position.set(-7.105, FY + 0.41, wz); wd.rotation.y = Math.PI * 0.5; g.add(wd);
      var wt = Core.makeShakerDoor(C, 0.66, 0.18, M.sageCabinet, M.brass, 'center', M.sageCabinetGap);
      wt.position.set(-7.105, FY + 0.79, wz); wt.rotation.y = Math.PI * 0.5; g.add(wt);
    });
    Core.addMesh(g, C, Core.makeBeveledBox(C, 0.67, 0.052, 3.66, 0.008, 2), M.quartz, -7.40, FY + 0.925, -3.3, 0, 0, 0, false, true);
    // Stainless 5-burner Gas Range (centered at z = -3.2)
    var rng = new C.Group();
    rng.position.set(-7.34, FY, -3.2);
    rng.rotation.y = Math.PI * 0.5;
    Core.addMesh(rng, C, Core.makeBeveledBox(C, 0.88, 0.92, 0.72, 0.012, 2), M.stainless, 0, 0.46, 0, 0, 0, 0, true, true);
    Core.addMesh(rng, C, new C.Box(0.68, 0.36, 0.025), new C.Std({ color: 0x111316, roughness: 0.10, metalness: 0.7 }), 0, 0.44, 0.365, 0, 0, 0, false, true);
    Core.addMesh(rng, C, new C.Box(0.56, 0.012, 0.01), M.stainless, 0, 0.44, 0.379, 0, 0, 0, false, false);
    Core.addMesh(rng, C, Core.makeTube(C, [[-0.34,0.68,0.41],[0.34,0.68,0.41]], 0.015, 4, 8), M.stainless, 0, 0, 0, 0, 0, 0, false, false);
    for (var kn = -2; kn <= 2; kn++) {
      Core.addMesh(rng, C, Core.makeLathe(C, [[0.026,0],[0.022,0.03]], 14), M.stainless, kn * 0.15, 0.82, 0.365, Math.PI * 0.5, 0, 0, false, false);
    }
    // Cast-iron burner grates (3 sections across cooktop)
    [-0.25, 0, 0.25].forEach(function (gx) {
      Core.addMesh(rng, C, new C.Box(0.22, 0.028, 0.50), M.blackMetal, gx, 0.94, 0, 0, 0, 0, false, true);
      Core.addMesh(rng, C, Core.makeLathe(C, [[0.055,0],[0.045,0.018]], 12), M.blackMetal, gx, 0.955, 0.12, 0, 0, 0, false, false);
      Core.addMesh(rng, C, Core.makeLathe(C, [[0.055,0],[0.045,0.018]], 12), M.blackMetal, gx, 0.955, -0.12, 0, 0, 0, false, false);
    });
    g.add(rng);
    // Sculpted Chimney Range Hood + Brass Trim Band
    Core.addMesh(g, C, Core.makeBeveledBox(C, 0.58, 0.28, 0.94, 0.022, 2), M.stainless, -7.42, FY + 1.88, -3.2, 0, 0, 0, false, true);
    Core.addMesh(g, C, Core.makeBeveledBox(C, 0.32, 1.12, 0.34, 0.012, 2), M.stainless, -7.54, FY + 2.58, -3.2, 0, 0, 0, false, true);
    Core.addMesh(g, C, new C.Box(0.57, 0.022, 0.88), M.brass, -7.42, FY + 1.75, -3.2, 0, 0, 0, false, false);

    // Upper Sage Shaker Cabinets (with real framed doors, crown molding, brass pulls & under-cabinet LED glow)
    [[-6.15, -5.54, 1.92, 3], [-1.95, -5.54, 1.04, 2]].forEach(function (uc) {
      Core.addMesh(g, C, new C.Box(uc[2], 1.02, 0.36), M.sageCabinetGap, uc[0], FY + 2.04, uc[1], 0, 0, 0, false, true);
      Core.addMesh(g, C, Core.makeBeveledBox(C, uc[2] + 0.06, 0.075, 0.40, 0.008, 2), M.sageCabinet, uc[0], FY + 2.58, uc[1] + 0.02, 0, 0, 0, false, true);
      var dw = (uc[2] - 0.04) / uc[3];
      for (var u = 0; u < uc[3]; u++) {
        var ud = Core.makeShakerDoor(C, dw - 0.02, 0.96, M.sageCabinet, M.brass, u % 2 ? 'left' : 'right', M.sageCabinetGap);
        ud.position.set(uc[0] - uc[2] * 0.5 + 0.02 + dw * (u + 0.5), FY + 2.04, uc[1] + 0.19);
        g.add(ud);
      }
      Core.addMesh(g, C, new C.Box(uc[2] - 0.12, 0.014, 0.04), M.ledStrip, uc[0], FY + 1.52, uc[1] + 0.08, 0, 0, 0, false, false);
    });

    // Detailed French-Door Stainless Refrigerator (recessed ice/water dispenser + split seams + handles!)
    var frg = new C.Group();
    frg.position.set(-7.30, FY, -1.25);
    frg.rotation.y = Math.PI * 0.5;
    Core.addMesh(frg, C, Core.makeBeveledBox(C, 0.92, 1.88, 0.78, 0.018, 3), M.stainless, 0, 0.94, 0, 0, 0, 0, true, true);
    Core.addMesh(frg, C, new C.Box(0.88, 0.07, 0.72), M.blackMetal, 0, 0.035, 0.02, 0, 0, 0, false, true);
    Core.addMesh(frg, C, new C.Box(0.016, 1.20, 0.025), M.blackMetal, 0, 1.25, 0.392, 0, 0, 0, false, false);
    Core.addMesh(frg, C, new C.Box(0.90, 0.018, 0.025), M.blackMetal, 0, 0.64, 0.392, 0, 0, 0, false, false);
    // Recessed water/ice dispenser on left door
    Core.addMesh(frg, C, Core.makeBeveledBox(C, 0.22, 0.32, 0.02, 0.008, 2), new C.Std({ color: 0x202428, roughness: 0.32, metalness: 0.65 }), -0.23, 1.24, 0.395, 0, 0, 0, false, false);
    Core.addMesh(frg, C, new C.Box(0.18, 0.04, 0.02), new C.Std({ color: 0x16181c, roughness: 0.2 }), -0.23, 1.37, 0.402, 0, 0, 0, false, false);
    // Rounded tubular handles with standoffs
    [-0.065, 0.065].forEach(function (hx) {
      Core.addMesh(frg, C, Core.makeTube(C, [[hx,0.88,0.445],[hx,1.58,0.445]], 0.014, 6, 8), M.stainless, 0, 0, 0, 0, 0, 0, false, false);
      Core.addMesh(frg, C, new C.Box(0.018, 0.018, 0.055), M.stainless, hx, 0.92, 0.415, 0, 0, 0, false, false);
      Core.addMesh(frg, C, new C.Box(0.018, 0.018, 0.055), M.stainless, hx, 1.54, 0.415, 0, 0, 0, false, false);
    });
    Core.addMesh(frg, C, Core.makeTube(C, [[-0.30,0.52,0.445],[0.30,0.52,0.445]], 0.014, 6, 8), M.stainless, 0, 0, 0, 0, 0, 0, false, false);
    g.add(frg);
    Core.addContactShadow(g, C, M, -7.25, FY + 0.011, -1.25, 1.2, 1.25);

    // Waterfall Calacatta Gold Quartz Island with Fluted Shaker Paneling & Contoured Barstools!
    var isl = new C.Group();
    isl.position.set(-4.2, FY, -2.85);
    Core.addContactShadow(g, C, M, -4.2, FY + 0.011, -2.85, 3.3, 1.85);
    Core.addMesh(isl, C, new C.Box(2.74, 0.90, 0.96), M.sageCabinetGap, 0, 0.45, 0, 0, 0, 0, true, true);
    // Front seating-side Shaker wainscot paneling (4 crisp recessed framed panels!)
    [-1.02, -0.34, 0.34, 1.02].forEach(function (px) {
      var ip = Core.makeShakerDoor(C, 0.64, 0.78, M.sageCabinet, M.brass, 'none', M.sageCabinetGap);
      ip.position.set(px, 0.46, 0.49);
      isl.add(ip);
      // Working side Shaker doors facing rear sink
      var bp = Core.makeShakerDoor(C, 0.64, 0.76, M.sageCabinet, M.brass, px < 0 ? 'right' : 'left', M.sageCabinetGap);
      bp.position.set(px, 0.46, -0.49); bp.rotation.y = Math.PI;
      isl.add(bp);
    });
    Core.addMesh(isl, C, Core.makeBeveledBox(C, 2.90, 0.064, 1.18, 0.012, 2), M.quartz, 0, 0.925, 0, 0, 0, 0, false, true);
    [-1.42, 1.42].forEach(function (wx) {
      Core.addMesh(isl, C, Core.makeBeveledBox(C, 0.064, 0.93, 1.18, 0.01, 2), M.quartz, wx, 0.465, 0, 0, 0, 0, false, true);
    });
    // Ceramic Fruit Bowl + Sculpted Fruit + Walnut Cutting Board
    Core.addMesh(isl, C, Core.makeLathe(C, [[0.08,0],[0.18,0.06],[0.21,0.11],[0.19,0.115]], 20), M.linenWhite, -0.58, 0.955, 0.02, 0, 0, 0, false, true);
    [[-0.62,1.00,0.04,0x8ea64c],[-0.53,1.00,-0.02,0xc84a36],[-0.58,1.03,0.02,0xdfae44]].forEach(function (f) {
      Core.addMesh(isl, C, (THREE && THREE.Sphere) ? new THREE.Sphere(0.042, 12, 10) : Core.makePillow(C, 0.08, 0.08, 0.08, 4), new C.Std({ color: f[3], roughness: 0.42 }), f[0], f[1], f[2], 0, 0, 0, false, false);
    });
    Core.addMesh(isl, C, Core.makeBeveledBox(C, 0.48, 0.028, 0.34, 0.008, 2), M.walnut, 0.62, 0.968, 0.04, 0, 0.14, 0, false, true);
    // 3 Contoured Walnut, Brass-Stretcher & Cognac Leather Barstools
    [-0.86, 0, 0.86].forEach(function (bx) {
      var bs = new C.Group();
      bs.position.set(bx, 0, 0.72);
      [[-0.17,-0.16,0.05,0.04],[0.17,-0.16,-0.05,0.04],[-0.17,0.16,0.05,-0.04],[0.17,0.16,-0.05,-0.04]].forEach(function (l) {
        Core.addMesh(bs, C, Core.makeLathe(C, [[0.014,0],[0.024,0.63]], 10), M.walnut, l[0], 0, l[1], l[3], 0, l[2], false, true);
      });
      // Brass footrest stretcher bars
      Core.addMesh(bs, C, new C.Box(0.32, 0.016, 0.016), M.brass, 0, 0.22, 0.155, 0, 0, 0, false, false);
      Core.addMesh(bs, C, new C.Box(0.32, 0.016, 0.016), M.brass, 0, 0.22, -0.155, 0, 0, 0, false, false);
      Core.addMesh(bs, C, Core.makeBeveledBox(C, 0.44, 0.062, 0.42, 0.026, 4), M.leather, 0, 0.645, 0, 0, 0, 0, false, true);
      Core.addMesh(bs, C, Core.makeBeveledBox(C, 0.42, 0.15, 0.05, 0.022, 3), M.leather, 0, 0.785, 0.19, -0.18, 0, 0, false, true);
      Core.addMesh(g, C, new C.Plane(0.56, 0.56), M.contactShadow, -4.2 + bx, FY + 0.011, -2.85 + 0.72, -Math.PI * 0.5, 0, 0, false, false);
      isl.add(bs);
    });
    g.add(isl);
    // Kitchen countertop realism props: brushed espresso machine, ceramic canisters, walnut knife block & potted herb
    var esp = new C.Group();
    esp.position.set(-7.32, FY + 0.955, -2.05); esp.rotation.y = Math.PI * 0.5;
    Core.addMesh(esp, C, Core.makeBeveledBox(C, 0.30, 0.34, 0.28, 0.018, 2), M.espressoBody, 0, 0.17, 0, 0, 0, 0, true, true);
    Core.addMesh(esp, C, Core.makeBeveledBox(C, 0.26, 0.035, 0.12, 0.008, 2), M.stainless, 0, 0.02, 0.16, 0, 0, 0, false, true);
    Core.addMesh(esp, C, Core.makeLathe(C, [[0.03,0],[0.036,0.065],[0.032,0.07]], 14), M.linenWhite, 0, 0.04, 0.16, 0, 0, 0, false, false);
    g.add(esp);
    // Trio of glazed stoneware canisters + wood knife block
    [[-6.78, -5.45, 0.15], [-6.58, -5.48, 0.12], [-6.40, -5.43, 0.10]].forEach(function (cn) {
      Core.addMesh(g, C, Core.makeLathe(C, [[0.052,0],[0.054,cn[2]],[0.048,cn[2]+0.015],[0.005,cn[2]+0.02]], 14), M.linenWhite, cn[0], FY + 0.955, cn[1], 0, 0, 0, false, true);
      Core.addMesh(g, C, Core.makeLathe(C, [[0.050,cn[2]+0.008],[0.052,cn[2]+0.022],[0.008,cn[2]+0.026]], 14), M.walnut, cn[0], FY + 0.955, cn[1], 0, 0, 0, false, true);
    });
    Core.addMesh(g, C, Core.makeBeveledBox(C, 0.14, 0.22, 0.18, 0.01, 2), M.walnut, -2.55, FY + 1.06, -5.44, -0.22, 0.18, 0, false, true);
    // Potted kitchen window herb
    Core.addMesh(g, C, Core.makeLathe(C, [[0.055,0],[0.072,0.11],[0.065,0.12]], 14), M.ceramicSage, -2.95, FY + 0.955, -5.48, 0, 0, 0, false, true);
    Core.addMesh(g, C, Core.makePillow(C, 0.16, 0.13, 0.16, 5), M.leafMid, -2.95, FY + 1.11, -5.48, 0, 0.4, 0, false, true);

    // 3 Glass & Brass Pendant Lights suspended over Island
    [-5.05, -4.2, -3.35].forEach(function (px) {
      Core.addMesh(g, C, new C.Box(0.012, 1.05, 0.012), M.brass, px, CY - 0.54, -2.85, 0, 0, 0, false, false);
      var globe = (THREE && THREE.Sphere) ? new THREE.Sphere(0.14, 18, 14) : Core.makePillow(C, 0.26, 0.26, 0.26, 6);
      Core.addMesh(g, C, globe, M.lampShade, px, CY - 1.12, -2.85, 0, 0, 0, false, false);
      Core.addMesh(g, C, Core.makeLathe(C, [[0.06,0],[0.06,0.03]], 12), M.brass, px, CY - 0.99, -2.85, 0, 0, 0, false, false);
    });

    // ==================== 3. MASTER BEDROOM ====================
    Core.addMesh(g, C, Core.makeBeveledBox(C, 3.6, 0.016, 2.85, 0.006, 2), M.bedRug, 4.3, FY + 0.012, 2.8, 0, 0, 0, false, true);

    // King Platform Bed (headboard against North interior partition z = 0.28)
    var bed = new C.Group();
    bed.position.set(4.3, FY, 1.56);
    // Low walnut platform frame + tapered legs
    [[-1.02,-1.04],[1.02,-1.04],[-1.02,1.04],[1.02,1.04]].forEach(function (bl) {
      Core.addMesh(bed, C, Core.makeLathe(C, [[0.024,0],[0.04,0.16]], 10), M.walnut, bl[0], 0, bl[1], 0, 0, 0, false, true);
    });
    Core.addMesh(bed, C, Core.makeBeveledBox(C, 2.16, 0.16, 2.24, 0.025, 3), M.walnut, 0, 0.22, 0, 0, 0, 0, true, true);
    // Channel-tufted oatmeal linen headboard (6 vertical plump channels!)
    Core.addMesh(bed, C, Core.makeBeveledBox(C, 2.22, 1.24, 0.12, 0.032, 3), M.linenOat, 0, 0.78, -1.10, 0, 0, 0, true, true);
    for (var ch = 0; ch < 6; ch++) {
      Core.addMesh(bed, C, Core.makeBeveledBox(C, 0.34, 1.12, 0.09, 0.036, 3), M.linenOat, -0.87 + ch * 0.348, 0.80, -1.03, 0, 0, 0, false, true);
    }
    // Rounded King Mattress
    Core.addMesh(bed, C, Core.makeBeveledBox(C, 1.98, 0.28, 2.08, 0.065, 4), M.linenWhite, 0, 0.42, 0.02, 0, 0, 0, true, true);
    // Draped Sage Linen Duvet Comforter with natural billow folds + textured knit throw at foot of bed!
    var duvet = Core.makeDrapedCloth(C, 2.24, 1.62, 0.25, 4.8);
    Core.addMesh(bed, C, duvet, M.linenSage, 0, 0.578, 0.32, 0, 0, 0, false, true);
    var footThrow = Core.makeDrapedCloth(C, 2.28, 0.58, 0.26, 7.6);
    Core.addMesh(bed, C, footThrow, M.boucle, 0, 0.592, 0.86, 0, 0, 0, false, true);
    // Folded cream duvet cuff
    Core.addMesh(bed, C, Core.makeBeveledBox(C, 2.08, 0.10, 0.42, 0.04, 3), M.linenWhite, 0, 0.57, -0.34, 0.06, 0, 0, false, true);
    Core.addContactShadow(g, C, M, 4.3, FY + 0.023, 1.56, 2.65, 2.65);
    Core.addContactShadow(g, C, M, 2.78, FY + 0.011, 0.66, 0.86, 0.72);
    Core.addContactShadow(g, C, M, 5.82, FY + 0.011, 0.66, 0.86, 0.72);
    Core.addContactShadow(g, C, M, 0.76, FY + 0.011, 4.42, 0.76, 1.75);
    // 6 Plump Layered Pillows
    [[-0.50,0.72,-0.80,M.linenWhite],[0.50,0.72,-0.80,M.linenWhite],[-0.48,0.68,-0.56,M.linenOat],[0.48,0.68,-0.56,M.linenOat]].forEach(function (pw) {
      Core.addMesh(bed, C, Core.makePillow(C, 0.72, 0.42, 0.20, 8), pw[3], pw[0], pw[1], pw[2], -0.28, 0, 0, false, true);
    });
    Core.addMesh(bed, C, Core.makePillow(C, 0.48, 0.32, 0.15, 7), M.linenTerracotta, 0, 0.66, -0.36, -0.22, 0, 0, false, true);
    g.add(bed);

    // Twin Fluted-Oak Nightstands + Bedside Lamps
    [2.78, 5.82].forEach(function (nx, ni) {
      var ns = new C.Group();
      ns.position.set(nx, FY, 0.66);
      Core.addMesh(ns, C, Core.makeBeveledBox(C, 0.64, 0.56, 0.46, 0.016, 2), M.whiteOak, 0, 0.32, 0, 0, 0, 0, true, true);
      var dr1 = Core.makeShakerDoor(C, 0.58, 0.22, M.whiteOak, M.brass, 'center');
      dr1.position.set(0, 0.44, 0.23); ns.add(dr1);
      var dr2 = Core.makeShakerDoor(C, 0.58, 0.22, M.whiteOak, M.brass, 'center');
      dr2.position.set(0, 0.19, 0.23); ns.add(dr2);
      g.add(ns);
      addTableLamp(g, C, Core, M, nx, FY + 0.60, 0.66, 0.88);
    });

    // 6-Drawer Oak Dresser + Arched Brass Mirror (along East bedroom wall? no window there, place along front-left corner x=2.6, z=5.32 or on Spine wall x=0.78, z=4.2!)
    var drs = new C.Group();
    drs.position.set(0.76, FY, 4.42);
    drs.rotation.y = Math.PI * 0.5;
    Core.addMesh(drs, C, Core.makeBeveledBox(C, 1.48, 0.84, 0.48, 0.018, 2), M.whiteOak, 0, 0.44, 0, 0, 0, 0, true, true);
    for (var col = -0.34; col <= 0.35; col += 0.68) {
      [0.68, 0.44, 0.20].forEach(function (ry) {
        var dd = Core.makeShakerDoor(C, 0.64, 0.21, M.whiteOak, M.brass, 'center');
        dd.position.set(col, ry, 0.245); drs.add(dd);
      });
    }
    g.add(drs);
    // Framed Mirror above dresser
    Core.addMesh(g, C, Core.makeBeveledBox(C, 0.04, 1.02, 0.72, 0.016, 3), M.brass, 0.50, FY + 1.54, 4.42, 0, 0, 0, false, true);
    Core.addMesh(g, C, new C.Plane(0.64, 0.94), M.mirror, 0.525, FY + 1.54, 4.42, 0, Math.PI * 0.5, 0, false, false);

    // Botanical Wall Art above bed + Linen Drum Ceiling Light + Curtains
    addFramedArt(g, C, Core, M, M.artBotanical, 0.92, 0.70, 3.80, FY + 2.02, 0.21, 0);
    addFramedArt(g, C, Core, M, M.artBotanical, 0.92, 0.70, 4.82, FY + 2.02, 0.21, 0);
    Core.addMesh(g, C, Core.makeLathe(C, [[0.32,CY-0.28],[0.34,CY-0.12],[0.01,CY-0.12]], 22), M.lampShade, 4.3, 0, 2.8, 0, 0, 0, false, false);
    addWindowCurtains(g, C, Core, M, 4.2, CY, FY, 5.72, Math.PI, 2.1);
    addWindowCurtains(g, C, Core, M, 7.72, CY, FY, 2.8, -Math.PI * 0.5, 1.85);
    // Upholstered end-of-bed bench with splayed walnut legs
    var bch = new C.Group();
    bch.position.set(4.3, FY, 3.68);
    Core.addContactShadow(g, C, M, 4.3, FY + 0.014, 3.68, 1.65, 0.65);
    Core.addMesh(bch, C, Core.makeBeveledBox(C, 1.48, 0.12, 0.46, 0.032, 3), M.boucle, 0, 0.42, 0, 0, 0, 0, true, true);
    [[-0.64,-0.16],[0.64,-0.16],[-0.64,0.16],[0.64,0.16]].forEach(function (bl) {
      Core.addMesh(bch, C, Core.makeLathe(C, [[0.016,0],[0.026,0.36]], 10), M.walnut, bl[0], 0, bl[1], 0, 0, 0, false, true);
    });
    g.add(bch);
    // Potted corner architectural indoor plant (real curved arching leaf fronds, zero blobs!)
    var plG = new C.Group();
    plG.position.set(6.95, FY, 0.85);
    Core.addMesh(plG, C, Core.makeLathe(C, [[0.14,0],[0.20,0.32],[0.19,0.36],[0.16,0.36]], 18), M.linenWhite, 0, 0, 0, 0, 0, 0, true, true);
    Core.addMesh(plG, C, Core.makeLathe(C, [[0.155,0.32],[0.155,0.34]], 14), M.mulch, 0, 0, 0, 0, 0, 0, false, true);
    for (var fi = 0; fi < 14; fi++) {
      var fa = (fi / 14) * Math.PI * 2 + (fi % 3) * 0.25;
      var tier = fi % 3;
      var fh = 0.72 + tier * 0.28 + (fi % 2) * 0.12;
      var fr = 0.28 + tier * 0.14;
      var stemPts = [[0, 0.30, 0], [Math.cos(fa) * fr * 0.42, 0.30 + fh * 0.72, Math.sin(fa) * fr * 0.42], [Math.cos(fa) * fr, 0.30 + fh * 0.96, Math.sin(fa) * fr]];
      Core.addMesh(plG, C, Core.makeTube(C, stemPts, 0.008, 7, 5), M.leafDark, 0, 0, 0, 0, 0, 0, false, false);
      var lfGeo = new C.Plane(0.18 + tier * 0.04, 0.34 + tier * 0.06, 2, 4);
      var lp = lfGeo.getAttribute('position');
      for (var li = 0; li < lp.count; li++) {
        var lx = lp.getX(li), ly = lp.getY(li);
        var nt = (ly / 0.20);
        lp.setZ(li, -nt * nt * 0.08);
        lp.setX(li, lx * Math.max(0.15, 1.0 - Math.abs(nt) * 0.62));
      }
      lfGeo.computeVertexNormals();
      var tip = stemPts[2];
      var lfMesh = new C.Mesh(lfGeo, tier === 0 ? M.leafDark : (tier === 1 ? M.leafMid : M.leafSage));
      lfMesh.position.set(tip[0], tip[1], tip[2]);
      lfMesh.rotation.order = 'YXZ';
      lfMesh.rotation.y = -fa + Math.PI * 0.5;
      lfMesh.rotation.x = 0.85 + tier * 0.15;
      lfMesh.castShadow = false; lfMesh.receiveShadow = true;
      plG.add(lfMesh);
    }
    g.add(plG);

    // ==================== 4. BATHROOM ====================
    // Wet-wall Subway Tile Surround (shower corner full height, wainscot below frosted windows elsewhere)
    Core.addMesh(g, C, new C.Plane(2.15, 2.5), M.subwayShower, 6.72, FY + 1.25, -5.73, 0, 0, 0, false, true);
    Core.addMesh(g, C, new C.Plane(1.90, 2.5), M.subwayShower, 7.73, FY + 1.25, -4.85, 0, -Math.PI * 0.5, 0, false, true);
    Core.addMesh(g, C, new C.Plane(5.2, 1.38), M.subwayShower, 3.05, FY + 0.69, -5.73, 0, 0, 0, false, true);
    Core.addMesh(g, C, new C.Plane(3.9, 1.38), M.subwayShower, 7.73, FY + 0.69, -1.95, 0, -Math.PI * 0.5, 0, false, true);

    // Sculpted Oval Freestanding Soaking Tub (under rear frosted privacy window x=4.2, z=-4.75)
    Core.addContactShadow(g, C, M, 3.9, FY + 0.015, -4.65, 1.95, 1.20);
    Core.addContactShadow(g, C, M, 7.24, FY + 0.015, -1.65, 0.72, 0.82);
    var tub = new C.Group();
    tub.position.set(3.9, FY, -4.65);
    var tubGeo = Core.makeLathe(C, [
      [0.36, 0.0], [0.46, 0.08], [0.54, 0.34], [0.56, 0.56],
      [0.54, 0.60], [0.48, 0.59], [0.46, 0.54], [0.42, 0.14], [0.02, 0.10],
    ], 32);
    tubGeo.scale(1.52, 1.0, 0.88);
    Core.addMesh(tub, C, tubGeo, M.porcelain, 0, 0, 0, 0, 0, 0, true, true);
    // Floor-mounted Arched Brass Tub Filler
    Core.addMesh(tub, C, Core.makeTube(C, [[0.92,0,0],[0.92,0.78,0],[0.80,0.88,0],[0.64,0.78,0]], 0.018, 16, 10), M.brass, 0, 0, 0, 0, 0, 0, false, false);
    g.add(tub);

    // Framed Walk-in Glass Shower (east-front corner x in [5.65, 7.72], z in [-5.72, -3.95])
    var shW = 1.98, shH = 2.18;
    Core.addMesh(g, C, Core.makeBeveledBox(C, shW, 0.09, 1.68, 0.016, 2), M.carrara, 6.72, FY + 0.045, -4.88, 0, 0, 0, false, true);
    // Glass partition panel + thin black metal frame
    Core.addMesh(g, C, new C.Plane(shW - 0.12, shH), M.showerGlass, 6.72, FY + 0.09 + shH * 0.5, -4.04, 0, 0, 0, false, false);
    Core.addMesh(g, C, new C.Box(shW, 0.035, 0.035), M.blackMetal, 6.72, FY + 0.09 + shH, -4.04, 0, 0, 0, false, false);
    Core.addMesh(g, C, new C.Box(0.035, shH, 0.035), M.blackMetal, 5.74, FY + 0.09 + shH * 0.5, -4.04, 0, 0, 0, false, false);
    // Brass rain showerhead + curved arm + valve
    Core.addMesh(g, C, Core.makeTube(C, [[7.72,FY+2.08,-4.88],[7.28,FY+2.08,-4.88],[7.24,FY+1.98,-4.88]], 0.014, 10, 8), M.brass, 0, 0, 0, 0, 0, 0, false, false);
    Core.addMesh(g, C, Core.makeLathe(C, [[0.14,0],[0.14,0.018],[0.02,0.03]], 18), M.brass, 7.24, FY + 1.96, -4.88, 0, 0, 0, false, false);

    // Floating Navy Shaker Double Vanity (along Bedroom/Bath interior wall z = -0.35, x = 4.2)
    var van = new C.Group();
    van.position.set(4.15, FY, -0.34);
    Core.addMesh(van, C, Core.makeBeveledBox(C, 1.96, 0.66, 0.54, 0.012, 2), M.navyVanity, 0, 0.56, 0, 0, 0, 0, true, true);
    [-0.64, 0, 0.64].forEach(function (vx, vi) {
      var vd = Core.makeShakerDoor(C, 0.61, 0.58, M.navyVanity, M.brass, vi === 1 ? 'top' : (vi === 0 ? 'left' : 'right'), M.blackMetal);
      vd.position.set(vx, 0.56, -0.275);
      vd.rotation.y = Math.PI;
      van.add(vd);
    });
    Core.addMesh(van, C, Core.makeBeveledBox(C, 2.04, 0.055, 0.58, 0.01, 2), M.quartz, 0, 0.91, 0, 0, 0, 0, false, true);
    // Dual Sculpted Vessel Sinks + Curved Brass Faucets
    [-0.56, 0.56].forEach(function (sx) {
      var sink = Core.makeLathe(C, [[0.14,0],[0.21,0.05],[0.24,0.12],[0.22,0.125],[0.19,0.06],[0.01,0.03]], 24);
      sink.scale(1.18, 1.0, 0.85);
      Core.addMesh(van, C, sink, M.porcelain, sx, 0.935, 0.03, 0, 0, 0, false, true);
      Core.addMesh(van, C, Core.makeTube(C, [[sx,0.93,-0.19],[sx,1.16,-0.19],[sx,1.21,-0.08],[sx,1.12,-0.01]], 0.012, 14, 8), M.brass, 0, 0, 0, 0, 0, 0, false, false);
    });
    g.add(van);

    // Large Backlit Beveled Mirror + Twin Brass Globe Sconces
    Core.addMesh(g, C, Core.makeBeveledBox(C, 1.92, 0.96, 0.035, 0.01, 2), M.ledStrip, 4.15, FY + 1.66, -0.02, 0, 0, 0, false, false);
    Core.addMesh(g, C, new C.Plane(1.82, 0.88), M.mirror, 4.15, FY + 1.66, -0.042, 0, Math.PI, 0, false, false);
    [2.98, 5.32].forEach(function (scx) {
      Core.addMesh(g, C, Core.makeLathe(C, [[0.06,0],[0.06,0.03]], 12), M.brass, scx, FY + 1.72, -0.02, Math.PI * 0.5, 0, 0, false, false);
      var sg = (THREE && THREE.Sphere) ? new THREE.Sphere(0.085, 14, 12) : Core.makePillow(C, 0.16, 0.16, 0.16, 5);
      Core.addMesh(g, C, sg, M.lampShade, scx, FY + 1.72, -0.10, 0, 0, 0, false, false);
    });

    // Sculpted Porcelain Toilet (x = 7.22, z = -1.65)
    var tl = new C.Group();
    tl.position.set(7.24, FY, -1.65);
    tl.rotation.y = -Math.PI * 0.5;
    Core.addMesh(tl, C, Core.makeLathe(C, [[0.14,0],[0.11,0.18],[0.19,0.34],[0.21,0.40]], 20), M.porcelain, 0, 0, 0.06, 0, 0, 0, true, true);
    var seat = Core.makeBeveledBox(C, 0.36, 0.055, 0.44, 0.028, 3);
    Core.addMesh(tl, C, seat, M.porcelain, 0, 0.425, 0.08, 0, 0, 0, false, true);
    Core.addMesh(tl, C, Core.makeBeveledBox(C, 0.42, 0.42, 0.22, 0.032, 3), M.porcelain, 0, 0.62, -0.22, 0, 0, 0, true, true);
    Core.addMesh(tl, C, Core.makeBeveledBox(C, 0.44, 0.04, 0.24, 0.015, 2), M.porcelain, 0, 0.84, -0.22, 0, 0, 0, false, true);
    Core.addMesh(tl, C, new C.Box(0.06, 0.018, 0.03), M.brass, -0.18, 0.72, -0.09, 0, 0, 0, false, false);
    g.add(tl);

    // Towel Bar + Draped Sage Linen Towel + Bath Mat + Shower Pull Handle + Spa Vanity Props
    Core.addMesh(g, C, Core.makeTube(C, [[2.45,FY+1.16,-0.06],[2.45,FY+1.16,-0.13],[1.85,FY+1.16,-0.13],[1.85,FY+1.16,-0.06]], 0.01, 10, 6), M.brass, 0, 0, 0, 0, 0, 0, false, false);
    Core.addMesh(g, C, Core.makeBeveledBox(C, 0.44, 0.62, 0.032, 0.014, 3), M.linenSage, 2.15, FY + 0.86, -0.13, 0, 0, 0, false, true);
    Core.addMesh(g, C, Core.makeBeveledBox(C, 0.92, 0.02, 0.58, 0.01, 2), M.linenOat, 4.15, FY + 0.02, -1.18, 0, 0, 0, false, true);
    // Shower glass vertical brass door pull + rolled white spa towels & amber soap dispenser on vanity
    Core.addMesh(g, C, Core.makeTube(C, [[5.95,FY+0.92,-4.02],[5.95,FY+1.42,-4.02]], 0.012, 8, 8), M.brass, 0, 0, 0, 0, 0, 0, false, false);
    Core.addMesh(g, C, Core.makeLathe(C, [[0.038,0],[0.038,0.12],[0.012,0.15]], 12), M.ceramicSage, 4.15, FY + 0.935, -0.34, 0, 0, 0, false, false);
    Core.addMesh(g, C, Core.makeLathe(C, [[0.055,0],[0.055,0.22]], 12), M.linenWhite, 3.28, FY + 0.985, -0.36, 0, 0, Math.PI * 0.5, false, true);
    Core.addMesh(g, C, Core.makeLathe(C, [[0.055,0],[0.055,0.22]], 12), M.linenWhite, 3.28, FY + 0.985, -0.24, 0, 0, Math.PI * 0.5, false, true);
    Core.addMesh(g, C, Core.makeLathe(C, [[0.055,0],[0.055,0.22]], 12), M.linenWhite, 3.28, FY + 1.075, -0.30, 0, 0, Math.PI * 0.5, false, true);
    // Tub edge spa greenery
    Core.addMesh(g, C, Core.makeBeveledBox(C, 0.24, 0.025, 0.86, 0.008, 2), M.walnut, 3.9, FY + 0.60, -4.65, 0, 0, 0, false, true);
    Core.addMesh(g, C, Core.makeLathe(C, [[0.042,0],[0.046,0.08]], 12), M.linenWhite, 3.9, FY + 0.615, -4.65, 0, 0, 0, false, false);

    // Recessed Ceiling Can Lights across all rooms
    [[-5.2,3.8],[-2.2,3.8],[-5.2,1.2],[-2.2,1.2],[-5.8,-4.2],[-2.2,-4.2],[2.6,-3.2],[5.8,-2.8]].forEach(function (c) {
      addCeilingCan(g, C, Core, M, c[0], CY, c[1]);
    });

    return g;
  }

  function buildLights(C, THREE) {
    var lg = new C.Group();
    lg.name = 'HouseLights';
    var PL = THREE && THREE.PointLight;
    if (!PL) return lg;
    function addPT(color, intensity, dist, decay, x, y, z) {
      var l = new PL(color, intensity, dist, decay);
      l.position.set(x, y, z);
      l.castShadow = false; // Zero extra shadow passes -> 60 FPS!
      lg.add(l);
      return l;
    }
    // Warm 2700K interior fixtures balanced against cool sky daylight window fills (zero extra shadow passes!)
    addPT(0xffc278, 7.6, 12.0, 1.9, -3.4, 2.65, 2.8); // Living room warm fixture fill
    state.fireLight = addPT(0xff7e2e, 7.4, 7.5, 2.0, -6.5, 1.35, 2.6); // Fireplace flickering glow
    addPT(0xffd8a4, 8.8, 12.0, 1.9, -4.2, 2.45, -3.0); // Kitchen island pendants
    addPT(0xffe0b2, 4.4, 7.5, 2.0, -4.6, 1.75, -5.0); // Under-cabinet warm task glow
    addPT(0xffbc72, 6.6, 10.5, 1.95, 4.3, 2.55, 2.2); // Master bedroom cozy amber
    addPT(0xffe6cc, 5.8, 9.0, 1.95, 4.15, 2.38, -2.0); // Bathroom spa vanity
    addPT(0xffdfb6, 3.8, 6.0, 2.0, 4.15, 2.12, -0.25); // Backlit mirror halo bounce
    addPT(0xffc476, 8.5, 9.5, 1.9, -0.35, 2.45, 7.6); // Front porch welcoming lantern
    addPT(0xffbe6b, 9.5, 12.0, 1.85, -3.4, 2.85, -8.2); // Backyard pergola warm Edison glow
    // Cool sky daylight window bounce fills for authentic warm/cool architectural contrast
    addPT(0x9bc4f0, 3.4, 8.5, 1.95, -4.2, 2.15, 5.1); // Living front window daylight
    addPT(0x9bc4f0, 3.2, 8.0, 1.95, -3.8, 2.05, -5.1); // Kitchen rear sink daylight
    addPT(0x9bc4f0, 3.0, 7.5, 1.95, 4.2, 2.1, 5.1); // Bedroom front window daylight
    addPT(0x9ec4ee, 2.8, 7.0, 1.95, 4.15, 2.1, -5.0); // Bathroom rear window daylight
    return lg;
  }

  function applyHouseGrade(inHouse) {
    var scene = window.__SKY_SCENE__;
    var env = window.__SKY_ENV__;
    var renderer = window.__SKY_RENDERER__;
    if (!scene || !env || !env.__diag) return;
    var diag = env.__diag;
    var sun = diag.sun;
    var skyU = (diag.skyComposite && diag.skyComposite.material && diag.skyComposite.material.uniforms) ||
      (diag.sky && diag.sky.material && diag.sky.material.uniforms);

    if (inHouse && !state.gradeApplied) {
      state.gradeApplied = true;
      state.savedEnv = {
        fogColor: scene.fog && scene.fog.color && scene.fog.color.getHex ? scene.fog.color.getHex() : null,
        fogDensity: scene.fog && typeof scene.fog.density === 'number' ? scene.fog.density : null,
        shadowRadius: sun && sun.shadow ? sun.shadow.radius : null,
        sunDir: skyU && skyU.uSunDir && skyU.uSunDir.value ? { x: skyU.uSunDir.value.x, y: skyU.uSunDir.value.y, z: skyU.uSunDir.value.z } : null,
        sunPos: sun && sun.position ? { x: sun.position.x, y: sun.position.y, z: sun.position.z } : null,
        sunTarget: sun && sun.target && sun.target.position ? { x: sun.target.position.x, y: sun.target.position.y, z: sun.target.position.z } : null,
      };
      if (scene.fog) {
        if (scene.fog.color && scene.fog.color.setHex) scene.fog.color.setHex(0x9ab8d4); // Preserve Anthony's fog change
        if (typeof scene.fog.density === 'number') scene.fog.density = 0.0072; // Preserve Anthony's fog change
      }
      if (skyU && skyU.uSunDir && skyU.uSunDir.value) {
        skyU.uSunDir.value.set(HOUSE_SUN_X, HOUSE_SUN_Y, HOUSE_SUN_Z).normalize();
      }
      if (sun) {
        if (sun.target && sun.target.position) {
          sun.target.position.set(HOUSE_X, 0, HOUSE_Z);
          sun.target.updateMatrixWorld && sun.target.updateMatrixWorld();
        }
        if (sun.position) {
          sun.position.set(HOUSE_X + HOUSE_SUN_X * 48, HOUSE_SUN_Y * 48, HOUSE_Z + HOUSE_SUN_Z * 48);
        }
        if (sun.shadow) sun.shadow.radius = 2.4;
        if (renderer && renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
      }
    } else if (inHouse && state.gradeApplied) {
      if (scene.fog) {
        if (scene.fog.color && scene.fog.color.setHex) scene.fog.color.setHex(0x9ab8d4); // Preserve Anthony's fog change
        if (typeof scene.fog.density === 'number') scene.fog.density = 0.0072; // Preserve Anthony's fog change
      }
    } else if (!inHouse && state.gradeApplied && state.savedEnv) {
      state.gradeApplied = false;
      if (scene.fog) {
        if (state.savedEnv.fogColor !== null && scene.fog.color && scene.fog.color.setHex) scene.fog.color.setHex(state.savedEnv.fogColor);
        if (state.savedEnv.fogDensity !== null && typeof scene.fog.density === 'number') scene.fog.density = state.savedEnv.fogDensity;
      }
      if (state.savedEnv.sunDir && skyU && skyU.uSunDir && skyU.uSunDir.value) {
        skyU.uSunDir.value.set(state.savedEnv.sunDir.x, state.savedEnv.sunDir.y, state.savedEnv.sunDir.z);
      }
      if (sun) {
        if (state.savedEnv.sunTarget && sun.target && sun.target.position) {
          sun.target.position.set(state.savedEnv.sunTarget.x, state.savedEnv.sunTarget.y, state.savedEnv.sunTarget.z);
          sun.target.updateMatrixWorld && sun.target.updateMatrixWorld();
        }
        if (state.savedEnv.sunPos && sun.position) {
          sun.position.set(state.savedEnv.sunPos.x, state.savedEnv.sunPos.y, state.savedEnv.sunPos.z);
        }
        if (sun.shadow && state.savedEnv.shadowRadius !== null) sun.shadow.radius = state.savedEnv.shadowRadius;
        if (renderer && renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
      }
      state.savedEnv = null;
    }
  }

  function countMeshes(root) {
    var count = 0;
    if (root && root.traverse) {
      root.traverse(function (o) { if (o && o.isMesh) count++; });
    }
    return count;
  }

  function logHouseStateOnce(reason) {
    if (state._diagLogged) return;
    state._diagLogged = true;
    var count = countMeshes(state.group);
    state.meshCount = count;
    if (window.console && console.info) {
      console.info(
        '[SkyAtmos] house diag (' + reason + '): built=' + !!state.built +
        ' failed=' + !!state.failed +
        ' error=' + (state.error || 'none') +
        ' visible=' + !!(state.group && state.group.visible) +
        ' meshes=' + count +
        ' envTex=' + !!state.envTex
      );
    }
  }

  function syncHouseVisibility() {
    var inHouse = (window.__SKY_ACTIVE_SCENE__ || 'beach') === 'house';
    if (inHouse && !state.built && !state.failed) {
      try {
        buildHouse();
      } catch (e) {
        state.failed = true;
        state.error = String((e && e.message) || e);
        window.__SKY_HOUSE__ = state;
        logHouseStateOnce('sync-error');
        if (window.console && console.warn) {
          console.warn('[SkyAtmos] house build failed on switch (stopped retrying):', e);
        }
      }
    }
    if (state.built && state.group && window.__SKY_SCENE__ && window.__SKY_SCENE__.children &&
        window.__SKY_SCENE__.children.indexOf(state.group) === -1) {
      window.__SKY_SCENE__.add(state.group);
    }
    if (inHouse && state.built && window.__SKY_CAMERA_CONTROL__ && window.__SKY_CAMERA__) {
      var cp = window.__SKY_CAMERA__.position;
      if (cp && Math.hypot(cp.x - HOUSE_X, cp.z - HOUSE_Z) > 350) {
        window.__SKY_CAMERA_CONTROL__.setView({ x: -891, y: 4.1, z: 25.5, yaw: 0.4161, pitch: -0.0764 });
      }
    }
    if (state.group) state.group.visible = inHouse;
    if (state.extGroup) state.extGroup.visible = !!state.layers.exterior;
    if (state.intGroup) state.intGroup.visible = !!state.layers.interior;
    if (state.lightGroup) state.lightGroup.visible = inHouse && !!state.layers.lights;
    if (state.landGroup) state.landGroup.visible = !!state.layers.landscaping;
    applyHouseGrade(inHouse);
    if (inHouse && state.built) logHouseStateOnce('active');
  }
  window.__SKY_HOUSE_SYNC__ = syncHouseVisibility;

  window.__SKY_HOUSE_PERF__ = {
    reset: function () {
      state.layers.exterior = true;
      state.layers.interior = true;
      state.layers.lights = true;
      state.layers.landscaping = true;
      syncHouseVisibility();
    },
    applyOverrides: function (o) {
      if (!o) return;
      if (typeof o.exterior === 'boolean') state.layers.exterior = o.exterior;
      if (typeof o.interior === 'boolean') state.layers.interior = o.interior;
      if (typeof o.lights === 'boolean') state.layers.lights = o.lights;
      if (typeof o.landscaping === 'boolean') state.layers.landscaping = o.landscaping;
      syncHouseVisibility();
    },
    getState: function () { return state.layers; },
  };

  function hookSceneApply() {
    if (window.__SKY_SCENE_APPLY__ && !window.__SKY_SCENE_APPLY__.__skyHouse) {
      var origApply = window.__SKY_SCENE_APPLY__;
      var wrapped = function (d, flags) {
        var inHouse = (window.__SKY_ACTIVE_SCENE__ || 'beach') === 'house';
        if (!inHouse) applyHouseGrade(false); // restore before next scene applies its grade
        origApply(d, flags);
        syncHouseVisibility();
      };
      wrapped.__skyHouse = true;
      wrapped.__skyBeach = origApply.__skyBeach;
      wrapped.__skyProps = origApply.__skyProps;
      wrapped.__skyBlades = origApply.__skyBlades;
      window.__SKY_SCENE_APPLY__ = wrapped;
    }
  }

  function buildHouse() {
    if (state.built) return true;
    var env = window.__SKY_ENV__;
    var scene = window.__SKY_SCENE__;
    var renderer = window.__SKY_RENDERER__;
    var Core = window.__SKY_HOUSE_CORE__;
    var Ext = window.__SKY_HOUSE_EXT__;
    if (!env || !env.__diag || !scene || !Core || !Ext) return false;
    var C = captureCtors(env, scene);
    if (!C) return false;
    var THREE = window.__SKY_THREE__ || {};
    var maxAniso = 8;
    try {
      if (renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy) {
        maxAniso = renderer.capabilities.getMaxAnisotropy();
      }
    } catch (e) {}

    var M = Core.createMaterials(C, maxAniso);
    if (Core.applyHouseEnv) state.envTex = Core.applyHouseEnv(renderer, THREE, M);
    var root = new C.Group();
    root.name = 'HouseScene';
    root.position.set(HOUSE_X, 0, HOUSE_Z);
    root.visible = false;

    var ext = Ext.build(C, Core, THREE, M);
    var intr = buildInterior(C, Core, THREE, M);
    var lts = buildLights(C, THREE);
    root.add(ext.exteriorGroup);
    root.add(intr);
    root.add(lts);
    scene.add(root);

    state.group = root;
    state.extGroup = ext.exteriorGroup;
    state.landGroup = ext.landscapingGroup;
    state.intGroup = intr;
    state.lightGroup = lts;
    state.meshCount = countMeshes(root);
    state.built = true;
    window.__SKY_HOUSE__ = state;
    return true;
  }

  function animateHouse(now) {
    requestAnimationFrame(animateHouse);
    if (!state.built || !state.group || !state.group.visible) return;
    var t = (now || 0) * 0.001;
    if (state.flameUniforms) state.flameUniforms.uTime.value = t;
    if (state.fireLight) {
      state.fireLight.intensity = 7.2 + Math.sin(t * 9.3) * 0.65 + Math.sin(t * 15.7) * 0.35;
    }
  }

  hookSceneApply();
  var bootTries = 0;
  var bootPoll = setInterval(function () {
    bootTries++;
    hookSceneApply();
    if (state.built || state.failed) {
      clearInterval(bootPoll);
      return;
    }
    try {
      if (buildHouse()) {
        syncHouseVisibility();
        logHouseStateOnce('boot');
        clearInterval(bootPoll);
        requestAnimationFrame(animateHouse);
        return;
      }
    } catch (e) {
      state.failed = true;
      state.error = String((e && e.message) || e);
      window.__SKY_HOUSE__ = state;
      clearInterval(bootPoll);
      logHouseStateOnce('boot-error');
      if (window.console && console.warn) {
        console.warn('[SkyAtmos] house build failed (stopped retrying):', e);
      }
      return;
    }
    if (bootTries > 240) {
      clearInterval(bootPoll);
      state.error = state.error || ('timeout waiting for deps: env=' + !!(window.__SKY_ENV__ && window.__SKY_ENV__.__diag) +
        ' scene=' + !!window.__SKY_SCENE__ +
        ' core=' + !!window.__SKY_HOUSE_CORE__ +
        ' ext=' + !!window.__SKY_HOUSE_EXT__);
      window.__SKY_HOUSE__ = state;
      logHouseStateOnce('timeout');
      if (window.console && console.warn) {
        console.warn('[SkyAtmos] house boot poll timed out:', state.error);
      }
    }
  }, 250);
})();
