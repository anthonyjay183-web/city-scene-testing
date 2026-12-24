(function () {
  'use strict';

  var NS = window.__SKY_HOUSE_EXT__ = {};
  var DOUBLE_SIDE = 2;

  NS.FLOOR_Y = 0.48;
  NS.CEIL_Y = 3.68;
  NS.WALL_H = 3.20;
  NS.HALF_W = 8.0;
  NS.HALF_D = 6.0;

  function resolveAssetUrl(path) {
    try {
      var el = document.querySelector('link[data-sky-asset="' + path + '"]');
      if (el && /^https?:\/\//i.test(el.href || '')) return el.href;
      var entries = performance.getEntriesByType('resource');
      for (var i = 0; i < entries.length; i++) {
        var n = entries[i].name || '';
        var hi = n.indexOf('/assets/house/house-exterior.js');
        if (hi > 0) return n.slice(0, hi + 1) + path;
        var idx = n.indexOf('/assets/app.js');
        if (idx > 0) return n.slice(0, idx + 1) + path;
      }
      var scripts = document.querySelectorAll('script[src]');
      for (var j = 0; j < scripts.length; j++) {
        var src = scripts[j].src || '';
        var hsi = src.indexOf('/assets/house/house-exterior.js');
        if (hsi > 0) return src.slice(0, hsi + 1) + path;
        var si = src.indexOf('/assets/app.js');
        if (si > 0) return src.slice(0, si + 1) + path;
      }
      if (document.baseURI) return new URL(path, document.baseURI).href;
    } catch (e) {}
    return path;
  }

  // Build triangular gable wall wedge
  function makeGableGeo(C, width, height, depth) {
    var hw = width * 0.5, hd = depth * 0.5;
    var verts = new Float32Array([
      // Front face (+Z)
      -hw, 0, hd,  hw, 0, hd,  0, height, hd,
      // Back face (-Z)
      hw, 0, -hd,  -hw, 0, -hd,  0, height, -hd,
      // Left slope
      -hw, 0, -hd,  -hw, 0, hd,  0, height, hd,
      -hw, 0, -hd,  0, height, hd,  0, height, -hd,
      // Right slope
      hw, 0, hd,  hw, 0, -hd,  0, height, -hd,
      hw, 0, hd,  0, height, -hd,  0, height, hd,
    ]);
    var uvs = new Float32Array([
      0, 0,  width / 2.2, 0,  width / 4.4, height / 2.2,
      0, 0,  width / 2.2, 0,  width / 4.4, height / 2.2,
      0, 0,  1, 0,  1, 1,  0, 0,  1, 1,  0, 1,
      0, 0,  1, 0,  1, 1,  0, 0,  1, 1,  0, 1,
    ]);
    var geo = new C.BufferGeometry();
    geo.setAttribute('position', new C.BufferAttribute(verts, 3));
    geo.setAttribute('uv', new C.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }

  // Instanced batch helper for repeated balusters / pickets
  function addInstanced(parent, C, THREE, geo, mat, matrices, castS) {
    if (!matrices.length) return null;
    if (THREE && THREE.InstancedMesh && THREE.Matrix4) {
      var im = new THREE.InstancedMesh(geo, mat, matrices.length);
      for (var i = 0; i < matrices.length; i++) im.setMatrixAt(i, matrices[i]);
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = !!castS;
      im.receiveShadow = true;
      parent.add(im);
      return im;
    }
    var g = new C.Group();
    for (var j = 0; j < matrices.length; j++) {
      var m = new C.Mesh(geo, mat);
      m.applyMatrix4 && m.applyMatrix4(matrices[j]);
      m.receiveShadow = true;
      g.add(m);
    }
    parent.add(g);
    return g;
  }

  // Sculpted flower cluster (multi-petal blooms + foliage leaves, never plain spheres!)
  function addFlowerBedCluster(parent, C, Core, M, x, z, petalMat, scale, seed) {
    var g = new C.Group();
    g.position.set(x, 0.08, z);
    var leafGeo = new C.Plane(0.24 * scale, 0.34 * scale, 1, 2);
    var lp = leafGeo.getAttribute('position');
    for (var li = 0; li < lp.count; li++) {
      var ly = lp.getY(li);
      lp.setZ(li, -Math.pow((ly / (0.17 * scale)) + 1, 1.4) * 0.08 * scale);
    }
    leafGeo.computeVertexNormals();
    var lCount = 7;
    for (var i = 0; i < lCount; i++) {
      var a = (i / lCount) * Math.PI * 2 + seed * 0.7;
      var lm = new C.Mesh(leafGeo, i % 2 ? M.leafDark : M.leafMid);
      lm.position.set(Math.cos(a) * 0.14 * scale, 0.12 * scale, Math.sin(a) * 0.14 * scale);
      lm.rotation.set(-0.68, -a + Math.PI * 0.5, 0);
      lm.receiveShadow = true;
      g.add(lm);
    }
    // Layered blooms
    var bGeo = Core.makePillow(C, 0.095 * scale, 0.075 * scale, 0.095 * scale, 3);
    for (var b = 0; b < 5; b++) {
      var ba = (b / 5) * Math.PI * 2 + seed * 1.9;
      var br = (b === 0 ? 0.02 : 0.13) * scale;
      var by = (b === 0 ? 0.34 : 0.27 + (b % 2) * 0.04) * scale;
      Core.addMesh(g, C, bGeo, petalMat, Math.cos(ba) * br, by, Math.sin(ba) * br, 0.2, ba, 0.15, false, true);
    }
    parent.add(g);
  }

  // Sculpted organic shrub mound (layered tilted foliage clusters)
  function addShrub(parent, C, Core, M, x, z, rad, h, matLeaf, seed) {
    var g = new C.Group();
    g.position.set(x, 0.04, z);
    var leafClusterGeo = Core.makePillow(C, rad * 0.72, h * 0.56, rad * 0.68, 4);
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * Math.PI * 2 + seed;
      var r = (i === 0) ? 0 : rad * 0.42;
      var cy = (i === 0) ? h * 0.68 : h * (0.42 + (i % 2) * 0.14);
      var sc = (i === 0) ? 0.92 : (0.72 + ((i + seed) % 3) * 0.1);
      var m = new C.Mesh(leafClusterGeo, i % 2 ? matLeaf : M.leafDark);
      m.position.set(Math.cos(a) * r, cy, Math.sin(a) * r);
      m.rotation.set((i % 2 - 0.5) * 0.35, a, (i % 3 - 1) * 0.25);
      m.scale.set(sc, sc * 0.85, sc);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    parent.add(g);
  }

  // Procedural fallback tree if GLB fails to load (multi-branch trunk + layered clusters)
  function makeFallbackTree(C, Core, M, scale) {
    var g = new C.Group();
    var trunkGeo = Core.makeTube(C, [[0, 0, 0], [0.06, 1.4, -0.04], [-0.08, 3.0, 0.06], [0.02, 4.4, 0.0]], function (u) {
      return (0.28 - u * 0.16) * scale;
    }, 10, 8);
    Core.addMesh(g, C, trunkGeo, M.mulch, 0, 0, 0, 0, 0, 0, true, true);
    var branchPts = [
      [[0.02, 2.4, 0], [1.1, 3.6, 0.5], [1.8, 4.3, 0.9]],
      [[-0.04, 2.8, 0.04], [-1.2, 3.9, -0.4], [-1.9, 4.6, -0.8]],
      [[0, 3.1, -0.02], [0.2, 4.5, -1.2], [0.4, 5.2, -1.8]],
      [[0, 3.2, 0.04], [-0.3, 4.4, 1.3], [-0.5, 5.1, 1.7]],
    ];
    branchPts.forEach(function (pts, idx) {
      var bg = Core.makeTube(C, pts, function (u) { return (0.12 - u * 0.07) * scale; }, 6, 6);
      Core.addMesh(g, C, bg, M.mulch, 0, 0, 0, 0, 0, 0, true, true);
      var tip = pts[2];
      addShrub(g, C, Core, M, tip[0], tip[2], 1.5 * scale, 1.8 * scale, idx % 2 ? M.leafMid : M.leafDark, idx * 1.7);
      g.children[g.children.length - 1].position.y = tip[1] - 0.8 * scale;
    });
    addShrub(g, C, Core, M, 0, 0, 2.0 * scale, 2.4 * scale, M.leafMid, 0.3);
    g.children[g.children.length - 1].position.y = 4.2 * scale;
    return g;
  }

  // ---- Build Full Exterior Shell, Interior Partitions & Landscaping ----
  NS.build = function (C, Core, THREE, M) {
    var root = new C.Group();
    root.name = 'HouseExterior';

    var landGroup = new C.Group();
    landGroup.name = 'HouseLandscaping';

    var FLOOR_Y = NS.FLOOR_Y;
    var WALL_H = NS.WALL_H;
    var CEIL_Y = NS.CEIL_Y;
    var HW = NS.HALF_W; // 8.0
    var HD = NS.HALF_D; // 6.0
    var EXT_T = 0.24;
    var INT_T = 0.14;

    Core.setDoorGlass(M.glass);

    // ---- 1. Ground Lot & Rolling Horizon Surround ----
    var farGeo = new C.Plane(480, 480, 32, 32);
    farGeo.rotateX(-Math.PI * 0.5);
    var fp = farGeo.getAttribute('position');
    for (var fi = 0; fi < fp.count; fi++) {
      var fx = fp.getX(fi), fz = fp.getZ(fi);
      var dist = Math.hypot(fx, fz);
      var roll = dist > 36 ? Math.min(1, (dist - 36) / 60) * (Math.sin(fx * 0.025) * 1.8 + Math.cos(fz * 0.03) * 1.6 + 0.6) : 0;
      fp.setY(fi, -0.04 + roll);
    }
    farGeo.computeVertexNormals();
    Core.addMesh(root, C, farGeo, M.lawnFar, 0, 0, 0, 0, 0, 0, false, true);

    var lawnGeo = new C.Plane(64, 64);
    lawnGeo.rotateX(-Math.PI * 0.5);
    Core.addMesh(root, C, lawnGeo, M.lawn, 0, 0.0, 0, 0, 0, 0, false, true);

    // Real scanned American Asphalt street, Sidewalk & Poly Haven Concrete driveway (upgraded async from assets/city/*.jpg!)
    Core.addMesh(root, C, new C.Box(160, 0.06, 7.6), M.asphaltReal, 0, 0.01, 26.8, 0, 0, 0, false, true);
    Core.addMesh(root, C, Core.makeBeveledBox(C, 160, 0.14, 0.24, 0.02, 2), M.concreteReal, 0, 0.05, 22.9, 0, 0, 0, false, true);
    Core.addMesh(root, C, new C.Box(160, 0.05, 1.5), M.sidewalkReal, 0, 0.03, 20.6, 0, 0, 0, false, true);

    // Driveway (east-front side, real scanned concrete048 PBR slabs with expansion joints + subtle weathered tire/oil stains)
    var drvW = 4.6;
    for (var ds = 0; ds < 5; ds++) {
      var dz = 21.8 - ds * 3.1;
      var slab = Core.addMesh(root, C, Core.makeBeveledBox(C, drvW, 0.06, 3.04, 0.012, 2), M.concreteReal, 9.8, 0.025, dz, 0, 0, 0, false, true);
      slab.receiveShadow = true;
      if (ds > 0 && ds < 4) {
        var stL = new C.Mesh(new C.Plane(0.62, 3.04), M.oilStain);
        stL.rotation.x = -Math.PI * 0.5; stL.position.set(8.98, 0.058, dz); root.add(stL);
        var stR = new C.Mesh(new C.Plane(0.62, 3.04), M.oilStain);
        stR.rotation.x = -Math.PI * 0.5; stR.position.set(10.62, 0.058, dz); root.add(stR);
      }
    }
    // Walkway from sidewalk to front porch steps (+X = -0.35)
    var walkPts = [
      [-0.35, 10.6], [-0.35, 11.9], [-0.35, 13.2], [-0.35, 14.5],
      [-0.35, 15.8], [-0.35, 17.1], [-0.35, 18.4], [-0.35, 19.6],
    ];
    walkPts.forEach(function (wp, i) {
      Core.addMesh(root, C, Core.makeBeveledBox(C, 1.65, 0.065, 1.18, 0.018, 2), i % 2 ? M.flagstone : M.concreteReal, wp[0], 0.03, wp[1], 0, (i % 2 - 0.5) * 0.012, 0, false, true);
    });
    // Side connector path from porch to driveway
    for (var sp = 0; sp < 5; sp++) {
      Core.addMesh(root, C, Core.makeBeveledBox(C, 1.15, 0.055, 0.85, 0.018, 2), M.flagstone, 4.2 + sp * 1.25, 0.025, 11.4, 0, 0, 0, false, true);
    }

    // Curbside Craftsman Mailbox + grounding shadow
    var mbGroup = new C.Group();
    mbGroup.position.set(2.4, 0, 21.8);
    Core.addContactShadow(root, C, M, 2.4, 0.012, 21.8, 0.72, 0.72);
    Core.addMesh(mbGroup, C, Core.makeBeveledBox(C, 0.14, 1.34, 0.14, 0.014, 2), M.trim, 0, 0.67, 0, 0, 0, 0, true, true);
    Core.addMesh(mbGroup, C, Core.makeBeveledBox(C, 0.19, 0.05, 0.19, 0.012, 2), M.trim, 0, 1.35, 0, 0, 0, 0, true, true);
    Core.addMesh(mbGroup, C, Core.makeBeveledBox(C, 0.12, 0.11, 0.56, 0.012, 2), M.trim, 0, 1.12, 0.22, 0, 0, 0, true, true);
    Core.addMesh(mbGroup, C, Core.makeBeveledBox(C, 0.23, 0.21, 0.50, 0.055, 3), M.gutter, 0, 1.27, 0.27, 0, 0, 0, true, true);
    Core.addMesh(mbGroup, C, new C.Box(0.018, 0.11, 0.036), new C.Std({ color: 0xb8382c, roughness: 0.45 }), 0.125, 1.31, 0.35, 0, 0, 0, false, true);
    root.add(mbGroup);

    // ---- 2. Stone Foundation Plinth (0 .. 0.48) ----
    Core.addMesh(root, C, Core.makeBeveledBox(C, HW * 2 + 0.18, FLOOR_Y, HD * 2 + 0.18, 0.018, 2), M.stoneFound, 0, FLOOR_Y * 0.5, 0, 0, 0, 0, true, true);
    // Water-table stone cap ledge wrapping perimeter (top sits cleanly below finished floor)
    Core.addMesh(root, C, Core.makeBeveledBox(C, HW * 2 + 0.34, 0.065, HD * 2 + 0.34, 0.012, 2), M.fascia, 0, FLOOR_Y - 0.035, 0, 0, 0, 0, true, true);

    // ---- 3. Interior Floors & Ceiling ----
    // Main oak floor (Living + Kitchen + Bedroom)
    var mainFl = new C.Plane(HW * 2 - EXT_T, HD * 2 - EXT_T);
    mainFl.rotateX(-Math.PI * 0.5);
    Core.addMesh(root, C, mainFl, M.oakFloor, 0, FLOOR_Y + 0.005, 0, 0, 0, 0, false, true);
    // Carrara marble floor in Bathroom (x in [0.4, 7.88], z in [-5.88, 0.1])
    var bathFl = new C.Plane(7.48, 5.98);
    bathFl.rotateX(-Math.PI * 0.5);
    Core.addMesh(root, C, bathFl, M.carrara, 4.14, FLOOR_Y + 0.012, -2.89, 0, 0, 0, false, true);
    // Flat smooth painted ceiling
    var ceilPl = new C.Plane(HW * 2 - EXT_T, HD * 2 - EXT_T);
    ceilPl.rotateX(Math.PI * 0.5);
    Core.addMesh(root, C, ceilPl, M.ceiling, 0, CEIL_Y - 0.005, 0, 0, 0, 0, false, true);

    // ---- 4. Pierced Exterior Walls (Real Windows & Doorways!) ----
    // Front wall (+Z = +6.0)
    var frontOps = [
      { x: -4.2, y: 0.68, w: 2.8, h: 1.78, exterior: true }, // Living triple window
      { x: -0.35, y: 0.0, w: 1.56, h: 2.22, isDoor: true, exterior: true }, // Entry door + sidelights
      { x: 4.2, y: 0.78, w: 2.1, h: 1.65, exterior: true }, // Bedroom double window
    ];
    var wFront = Core.makeWallWithOpenings(C, HW * 2, WALL_H, EXT_T, frontOps, M.siding, M.drywall, M.trim, M.fascia);
    wFront.position.set(0, FLOOR_Y, HD - EXT_T * 0.5);
    root.add(wFront);

    // Rear wall (-Z = -6.0) — flipped so exterior faces -Z
    var rearOps = [
      { x: 3.8, y: 1.06, w: 2.2, h: 1.38, exterior: true }, // Kitchen sink window (local +x = world -x)
      { x: 0.6, y: 0.0, w: 1.78, h: 2.20, isDoor: true, exterior: true }, // Patio French doors
      { x: -4.2, y: 1.42, w: 1.45, h: 1.05, exterior: true }, // Bathroom privacy window
    ];
    var wRear = Core.makeWallWithOpenings(C, HW * 2, WALL_H, EXT_T, rearOps, M.siding, M.drywall, M.trim, M.fascia);
    wRear.position.set(0, FLOOR_Y, -HD + EXT_T * 0.5);
    wRear.rotation.y = Math.PI;
    root.add(wRear);

    // West wall (-X = -8.0) — exterior faces -X (rotation.y = -PI/2 -> world z = +local x)
    var westOps = [
      { x: 4.6, y: 0.78, w: 1.05, h: 1.62, exterior: true }, // Living flank south (world z=+4.6)
      { x: 0.6, y: 0.78, w: 1.05, h: 1.62, exterior: true }, // Living flank north (world z=+0.6)
      { x: -3.2, y: 1.06, w: 1.35, h: 1.34, exterior: true }, // Kitchen side (world z=-3.2)
    ];
    var wWest = Core.makeWallWithOpenings(C, HD * 2, WALL_H, EXT_T, westOps, M.siding, M.drywall, M.trim, M.fascia);
    wWest.position.set(-HW + EXT_T * 0.5, FLOOR_Y, 0);
    wWest.rotation.y = -Math.PI * 0.5;
    root.add(wWest);

    // East wall (+X = +8.0) — exterior faces +X
    var eastOps = [
      { x: -2.8, y: 0.78, w: 1.85, h: 1.62, exterior: true }, // Bedroom side (world z=+2.8)
      { x: 2.8, y: 1.42, w: 1.12, h: 1.05, exterior: true }, // Bathroom side (world z=-2.8)
    ];
    var wEast = Core.makeWallWithOpenings(C, HD * 2, WALL_H, EXT_T, eastOps, M.siding, M.drywall, M.trim, M.fascia);
    wEast.position.set(HW - EXT_T * 0.5, FLOOR_Y, 0);
    wEast.rotation.y = Math.PI * 0.5;
    root.add(wEast);

    // Exterior corner trim boards (vertical Craftsman corner pilasters)
    [[-HW, -HD], [HW, -HD], [-HW, HD], [HW, HD]].forEach(function (c) {
      Core.addMesh(root, C, Core.makeBeveledBox(C, 0.22, WALL_H + 0.08, 0.22, 0.008, 2), M.trim, c[0], FLOOR_Y + WALL_H * 0.5, c[1], 0, 0, 0, true, true);
    });

    // ---- 5. Framed Windows & Doors Installed into Openings ----
    function placeWin(x, y, z, ry, w, h, cols, rows, frosted) {
      var win = Core.makeFramedWindow(C, w, h, cols, rows, M, frosted);
      win.position.set(x, FLOOR_Y + y + h * 0.5, z);
      win.rotation.y = ry;
      root.add(win);
    }
    // Front
    placeWin(-4.2, 0.68, HD - 0.10, 0, 2.8, 1.78, 3, 2, false);
    placeWin(4.2, 0.78, HD - 0.10, 0, 2.1, 1.65, 2, 2, false);
    // Rear
    placeWin(-3.8, 1.06, -HD + 0.10, Math.PI, 2.2, 1.38, 3, 2, false);
    placeWin(4.2, 1.42, -HD + 0.10, Math.PI, 1.45, 1.05, 2, 2, true);
    // West
    placeWin(-HW + 0.10, 0.78, 4.6, -Math.PI * 0.5, 1.05, 1.62, 1, 2, false);
    placeWin(-HW + 0.10, 0.78, 0.6, -Math.PI * 0.5, 1.05, 1.62, 1, 2, false);
    placeWin(-HW + 0.10, 1.06, -3.2, -Math.PI * 0.5, 1.35, 1.34, 2, 2, false);
    // East
    placeWin(HW - 0.10, 0.78, 2.8, Math.PI * 0.5, 1.85, 1.62, 2, 2, false);
    placeWin(HW - 0.10, 1.42, -2.8, Math.PI * 0.5, 1.12, 1.05, 2, 1, true);

    // Front Entry Door Assembly (Navy Craftsman door + twin glass sidelights)
    var entry = new C.Group();
    entry.position.set(-0.35, FLOOR_Y, HD - 0.10);
    var frontDoor = Core.makePanelDoor(C, 0.96, 2.18, M.frontDoor, M.brass, true);
    frontDoor.position.set(-0.48, 0, 0.01);
    entry.add(frontDoor);
    // Sidelights
    [-0.63, 0.63].forEach(function (sx) {
      var sl = Core.makeFramedWindow(C, 0.28, 2.18, 1, 3, M, false);
      sl.position.set(sx, 1.09, 0.0);
      entry.add(sl);
    });
    // Brass kickplate & house number "408" plaque
    Core.addMesh(entry, C, new C.Box(0.84, 0.18, 0.012), M.brass, 0, 0.14, 0.04, 0, 0, 0, false, true);
    var plaqueC = document.createElement('canvas'); plaqueC.width = 160; plaqueC.height = 72;
    var pCtx = plaqueC.getContext('2d');
    pCtx.fillStyle = '#1f262c'; pCtx.fillRect(0, 0, 160, 72);
    pCtx.strokeStyle = '#cfa45d'; pCtx.lineWidth = 6; pCtx.strokeRect(5, 5, 150, 62);
    pCtx.fillStyle = '#e8c47e'; pCtx.font = 'bold 42px Georgia, serif';
    pCtx.textAlign = 'center'; pCtx.textBaseline = 'middle'; pCtx.fillText('408', 80, 38);
    var pTex = new C.CanvasTexture(plaqueC);
    if (C.colorSpace) pTex.colorSpace = C.colorSpace;
    Core.addMesh(root, C, new C.Box(0.36, 0.17, 0.02), new C.Std({ map: pTex, roughness: 0.35 }), 0.72, FLOOR_Y + 1.56, HD + 0.04, 0, 0, 0, false, true);
    root.add(entry);

    // Rear French Patio Double Glass Doors opening to Cedar Deck
    var patio = new C.Group();
    patio.position.set(-0.6, FLOOR_Y, -HD + 0.10);
    [-0.44, 0.44].forEach(function (px, idx) {
      var pf = Core.makeFramedWindow(C, 0.87, 2.18, 2, 3, M, false);
      pf.position.set(px, 1.09, 0);
      patio.add(pf);
      Core.addMesh(patio, C, Core.makeBeveledBox(C, 0.024, 0.18, 0.045, 0.006, 2), M.brass, idx === 0 ? -0.06 : 0.06, 1.0, -0.045, 0, 0, 0, false, true);
    });
    root.add(patio);

    // ---- 6. Interior Partition Walls, Cased Archway, Interior Doors & Trim ----
    // Central spine wall (x = 0.4) separating Living/Kitchen from Bedroom/Bathroom
    var spineOps = [
      { x: -2.6, y: 0.0, w: 0.96, h: 2.16, isDoor: true }, // Living -> Bedroom (world z=+2.6)
      { x: 2.6, y: 0.0, w: 0.94, h: 2.16, isDoor: true },  // Kitchen -> Bath (world z=-2.6)
    ];
    var wSpine = Core.makeWallWithOpenings(C, HD * 2 - EXT_T * 2, WALL_H, INT_T, spineOps, M.drywallBed, M.drywall, M.trim, M.trim);
    wSpine.position.set(0.4, FLOOR_Y, 0);
    wSpine.rotation.y = Math.PI * 0.5;
    root.add(wSpine);

    // Open interior 6-panel doors swung gently inward
    var bedDoor = Core.makePanelDoor(C, 0.92, 2.14, M.doorWhite, M.brass, false);
    bedDoor.position.set(0.46, FLOOR_Y, 2.6 - 0.46);
    bedDoor.rotation.y = -Math.PI * 0.36;
    root.add(bedDoor);

    var bathDoor = Core.makePanelDoor(C, 0.90, 2.14, M.doorWhite, M.brass, false);
    bathDoor.position.set(0.46, FLOOR_Y, -2.6 - 0.45);
    bathDoor.rotation.y = -Math.PI * 0.38;
    root.add(bathDoor);

    // Living <-> Kitchen open-concept cased archway (z = -0.4, x in [-7.88, 0.4])
    var archWall = Core.makeWallWithOpenings(C, 8.28, WALL_H, INT_T, [
      { x: 0.3, y: 0.0, w: 5.8, h: 2.52, isDoor: true },
    ], M.drywall, M.drywall, M.trim, M.trim);
    archWall.position.set(-3.74, FLOOR_Y, -0.4);
    root.add(archWall);

    // Bedroom <-> Bathroom solid partition (z = 0.1, x in [0.4, 7.88])
    var bedBathLen = 7.48;
    Core.addMesh(root, C, new C.Box(bedBathLen, WALL_H, INT_T), M.drywallBed, 4.14, FLOOR_Y + WALL_H * 0.5, 0.1, 0, 0, 0, true, true);
    Core.addMesh(root, C, new C.Plane(bedBathLen, WALL_H), M.drywallBath, 4.14, FLOOR_Y + WALL_H * 0.5, 0.1 - INT_T * 0.5 - 0.002, 0, Math.PI, 0, false, true);

    // Interior Baseboards & Crown Molding wrapping rooms cleanly
    function addTrimRun(x0, z0, x1, z1, y, h, d) {
      var len = Math.hypot(x1 - x0, z1 - z0);
      var ang = Math.atan2(-(z1 - z0), x1 - x0);
      Core.addMesh(root, C, new C.Box(len, h, d), M.trim, (x0 + x1) * 0.5, FLOOR_Y + y, (z0 + z1) * 0.5, 0, ang, 0, false, true);
    }
    var baseY = 0.075, crownY = WALL_H - 0.06;
    // Outer perimeter baseboards & crown
    [baseY, crownY].forEach(function (yy, isCr) {
      var hh = isCr ? 0.11 : 0.15, dd = isCr ? 0.07 : 0.032;
      addTrimRun(-HW + 0.16, HD - 0.14, HW - 0.16, HD - 0.14, yy, hh, dd);
      addTrimRun(-HW + 0.16, -HD + 0.14, HW - 0.16, -HD + 0.14, yy, hh, dd);
      addTrimRun(-HW + 0.14, -HD + 0.16, -HW + 0.14, HD - 0.16, yy, hh, dd);
      addTrimRun(HW - 0.14, -HD + 0.16, HW - 0.14, HD - 0.16, yy, hh, dd);
      addTrimRun(0.4, 0.1, 7.82, 0.1, yy, hh, isCr ? 0.16 : 0.19);
    });

    // ---- 7. Multi-Wing Pitched Shingled Roof, Fascia, Soffits, Gutters & Chimney ----
    var ov = 0.65;
    var roofRise = 3.05;
    var roofBaseY = CEIL_Y - 0.04;
    var runZ = HD + ov; // 6.65
    var slopeLen = Math.hypot(runZ, roofRise);
    var pitchAng = Math.atan2(roofRise, runZ);
    var roofLenX = HW * 2 + ov * 2; // 17.3

    // Main front & back roof slopes (layered thick decks with fascia edges)
    [-1, 1].forEach(function (side) {
      var rPlane = Core.addMesh(root, C, new C.Box(roofLenX, 0.18, slopeLen), M.shingle, 0, roofBaseY + roofRise * 0.5, side * runZ * 0.5, side * pitchAng, 0, 0, true, true);
      rPlane.receiveShadow = true;
      // Soffit underside
      Core.addMesh(root, C, new C.Box(roofLenX - 0.1, 0.05, ov + 0.25), M.fascia, 0, roofBaseY - 0.03, side * (HD + ov * 0.5), 0, 0, 0, false, true);
      // Fascia board at eave edge
      Core.addMesh(root, C, new C.Box(roofLenX + 0.04, 0.22, 0.06), M.fascia, 0, roofBaseY - 0.06, side * (HD + ov), 0, 0, 0, true, true);
      // Half-round aluminum gutter along front/rear eave
      var gutGeo = new C.Box(roofLenX + 0.08, 0.11, 0.13);
      Core.addMesh(root, C, gutGeo, M.gutter, 0, roofBaseY - 0.14, side * (HD + ov + 0.07), 0, 0, 0, true, true);
    });

    // Main ridge cap
    Core.addMesh(root, C, Core.makeBeveledBox(C, roofLenX + 0.08, 0.18, 0.34, 0.04, 3), M.shingle, 0, roofBaseY + roofRise + 0.11, 0, 0, 0, 0, true, true);

    // Gable end triangular siding walls (West & East) + rake trim boards
    [-1, 1].forEach(function (sx) {
      var gw = makeGableGeo(C, HD * 2 + 0.14, roofRise + 0.05, 0.22);
      var gm = new C.Mesh(gw, M.siding);
      gm.position.set(sx * (HW - 0.06), roofBaseY, 0);
      gm.rotation.y = Math.PI * 0.5;
      gm.castShadow = true; gm.receiveShadow = true;
      root.add(gm);
      // Rake bargeboards
      [-1, 1].forEach(function (sz) {
        Core.addMesh(root, C, new C.Box(0.08, 0.24, slopeLen + 0.12), M.fascia, sx * (HW + ov), roofBaseY + roofRise * 0.5, sz * runZ * 0.5, sz * pitchAng, 0, 0, true, true);
      });
    });

    // Front Cross-Gable Pediment over Entry Porch (Board-and-Batten architectural hero!)
    var cgW = 4.6, cgRise = 1.72, cgZ0 = HD + 0.4, cgZ1 = HD + 2.85;
    var cgLen = cgZ1 - cgZ0 + 0.45;
    var cgBaseY = 3.24;
    var cgRun = cgW * 0.5 + 0.42;
    var cgSlope = Math.hypot(cgRun, cgRise);
    var cgAng = Math.atan2(cgRise, cgRun);
    var cgTotalLen = cgZ1 + 0.35 - (HD + 0.05);
    var cgCenterZ = cgZ1 + 0.35 - cgTotalLen * 0.5;
    [-1, 1].forEach(function (sx) {
      Core.addMesh(root, C, new C.Box(cgSlope, 0.14, cgTotalLen), M.shingle, -0.35 + sx * cgRun * 0.5, cgBaseY + cgRise * 0.5, cgCenterZ, 0, 0, -sx * cgAng, true, true);
      Core.addMesh(root, C, new C.Box(cgSlope + 0.08, 0.22, 0.08), M.fascia, -0.35 + sx * cgRun * 0.5, cgBaseY + cgRise * 0.5 - 0.02, cgZ1 + 0.34, 0, 0, -sx * cgAng, true, true);
    });
    Core.addMesh(root, C, Core.makeBeveledBox(C, 0.28, 0.16, cgTotalLen + 0.1, 0.04, 3), M.shingle, -0.35, cgBaseY + cgRise + 0.08, cgCenterZ, 0, 0, 0, true, true);
    // Triangular board-and-batten gable face + round louver vent
    var cgFace = new C.Mesh(makeGableGeo(C, cgW + 0.16, cgRise, 0.18), M.boardBatten);
    cgFace.position.set(-0.35, cgBaseY, cgZ1);
    cgFace.castShadow = true; cgFace.receiveShadow = true;
    root.add(cgFace);
    // Craftsman decorative knee brackets under cross-gable
    [-1.95, 1.95].forEach(function (bx) {
      Core.addMesh(root, C, new C.Box(0.11, 0.11, 0.42), M.walnut, -0.35 + bx, cgBaseY - 0.02, cgZ1 + 0.16, 0, 0, 0, true, true);
      Core.addMesh(root, C, new C.Box(0.10, 0.46, 0.10), M.walnut, -0.35 + bx, cgBaseY - 0.22, cgZ1 + 0.14, 0.72, 0, 0, true, true);
    });

    // Corner Downspouts + Splash Blocks
    [[-HW - 0.08, HD + 0.12], [HW + 0.08, HD + 0.12], [-HW - 0.08, -HD - 0.12], [HW + 0.08, -HD - 0.12]].forEach(function (dp) {
      var sz = dp[1] > 0 ? 1 : -1;
      var pipeGeo = Core.makeTube(C, [
        [dp[0], roofBaseY - 0.16, dp[1] + sz * 0.56],
        [dp[0], roofBaseY - 0.42, dp[1] + sz * 0.04],
        [dp[0], 0.22, dp[1] + sz * 0.04],
        [dp[0], 0.08, dp[1] + sz * 0.34],
      ], 0.042, 10, 8);
      Core.addMesh(root, C, pipeGeo, M.gutter, 0, 0, 0, 0, 0, 0, true, true);
      Core.addMesh(root, C, Core.makeBeveledBox(C, 0.28, 0.06, 0.52, 0.01, 2), M.concrete, dp[0], 0.03, dp[1] + sz * 0.45, 0, 0, 0, false, true);
    });

    // Stacked-Stone Exterior Chimney (West wall behind Living Room Fireplace)
    var chX = -HW - 0.46, chZ = 2.6;
    Core.addMesh(root, C, Core.makeBeveledBox(C, 0.96, 3.6, 1.86, 0.025, 2), M.stone, chX, 1.8, chZ, 0, 0, 0, true, true);
    Core.addMesh(root, C, Core.makeBeveledBox(C, 0.78, 4.15, 1.38, 0.025, 2), M.stone, chX, 5.5, chZ, 0, 0, 0, true, true);
    Core.addMesh(root, C, Core.makeBeveledBox(C, 0.96, 0.16, 1.56, 0.02, 2), M.concrete, chX, 7.62, chZ, 0, 0, 0, true, true);
    // Twin terracotta flue pots + spark arrestor caps
    [-0.32, 0.32].forEach(function (fz) {
      var flue = Core.makeLathe(C, [[0.14, 0], [0.14, 0.36], [0.16, 0.38], [0.12, 0.42]], 16);
      Core.addMesh(root, C, flue, M.terracotta, chX, 7.68, chZ + fz, 0, 0, 0, true, true);
      Core.addMesh(root, C, Core.makeBeveledBox(C, 0.36, 0.03, 0.36, 0.008, 2), M.blackMetal, chX, 8.20, chZ + fz, 0, 0, 0, true, true);
    });

    // ---- 8. Covered Front Porch (Steps, Stone Pedestals, Tapered Columns, Balusters) ----
    var pW = 13.6, pD = 2.85, pZ = HD + pD * 0.5;
    // Porch deck slab + stone skirt
    Core.addMesh(root, C, Core.makeBeveledBox(C, pW, FLOOR_Y - 0.06, pD, 0.015, 2), M.stoneFound, -0.35, (FLOOR_Y - 0.06) * 0.5, pZ, 0, 0, 0, true, true);
    Core.addMesh(root, C, Core.makeBeveledBox(C, pW + 0.12, 0.08, pD + 0.12, 0.015, 2), M.concreteReal, -0.35, FLOOR_Y - 0.04, pZ, 0, 0, 0, true, true);
    // Porch shed roof (back edge flush outside HD=6.0 so it never clips into Bedroom ceiling)
    Core.addMesh(root, C, new C.Box(pW + 0.5, 0.14, pD + 0.26), M.shinglePorch, -0.35, 3.16, pZ + 0.22, 0.16, 0, 0, true, true);
    Core.addMesh(root, C, new C.Box(pW + 0.4, 0.05, pD + 0.14), M.cedar, -0.35, 3.04, pZ + 0.18, 0.16, 0, 0, false, true);
    // Craftsman louvered exterior window shutters flanking front Living & Bedroom windows
    [[-4.2, 2.8], [4.2, 2.1]].forEach(function (sw) {
      var wx = sw[0], ww = sw[1], shW = 0.42, shH = 1.62;
      [-1, 1].forEach(function (side) {
        var sx = wx + side * (ww * 0.5 + shW * 0.5 + 0.08);
        var sg = new C.Group();
        sg.position.set(sx, FLOOR_Y + 1.56, HD + 0.045);
        Core.addMesh(sg, C, Core.makeBeveledBox(C, shW, shH, 0.036, 0.006, 2), M.shutter, 0, 0, 0, 0, 0, 0, true, true);
        for (var sl = -0.64; sl <= 0.65; sl += 0.16) {
          Core.addMesh(sg, C, new C.Box(shW - 0.08, 0.025, 0.046), M.gutter, 0, sl, 0.006, 0.28, 0, 0, false, true);
        }
        root.add(sg);
      });
    });
    // Coir doormat + brass entry threshold plaque
    Core.addMesh(root, C, Core.makeBeveledBox(C, 1.05, 0.024, 0.62, 0.008, 2), M.coirMat, -0.35, FLOOR_Y + 0.012, HD + 0.52, 0, 0, 0, false, true);
    Core.addMesh(root, C, Core.makeBeveledBox(C, 0.34, 0.12, 0.02, 0.006, 2), M.brass, 0.62, FLOOR_Y + 1.62, HD + 0.13, 0, 0, 0, false, true);
    Core.addMesh(root, C, new C.Box(pW + 0.54, 0.19, 0.08), M.fascia, -0.35, 2.94, HD + pD + 0.36, 0, 0, 0, true, true);
    // Front Porch header beam (flush over outer Craftsman columns)
    Core.addMesh(root, C, Core.makeBeveledBox(C, pW - 0.12, 0.24, 0.24, 0.01, 2), M.trim, -0.35, 2.92, HD + pD - 0.22, 0, 0, 0, true, true);

    // 3 Bullnose Concrete Steps aligned with front door (-0.35)
    for (var st = 0; st < 3; st++) {
      var sw = 2.18, sy = (3 - st) * (FLOOR_Y / 3) - 0.04;
      Core.addMesh(root, C, Core.makeBeveledBox(C, sw, FLOOR_Y / 3 + 0.02, 0.34, 0.016, 2), M.concrete, -0.35, sy, HD + pD + 0.22 + st * 0.32, 0, 0, 0, true, true);
    }

    // Tapered Craftsman Columns on Stacked-Stone Pedestals
    var colXs = [-6.95, -2.55, 1.85, 6.25];
    var colGeo = new C.Box(0.24, 1.72, 0.24, 2, 4, 2);
    var cPos = colGeo.getAttribute('position');
    for (var ci = 0; ci < cPos.count; ci++) {
      var cy = (cPos.getY(ci) + 0.86) / 1.72;
      var tap = 1.0 - cy * 0.22;
      cPos.setX(ci, cPos.getX(ci) * tap);
      cPos.setZ(ci, cPos.getZ(ci) * tap);
    }
    colGeo.computeVertexNormals();
    colXs.forEach(function (cx) {
      Core.addMesh(root, C, Core.makeBeveledBox(C, 0.56, 0.96, 0.56, 0.02, 2), M.stone, cx, FLOOR_Y + 0.48, HD + pD - 0.22, 0, 0, 0, true, true);
      Core.addMesh(root, C, Core.makeBeveledBox(C, 0.64, 0.08, 0.64, 0.014, 2), M.concrete, cx, FLOOR_Y + 0.99, HD + pD - 0.22, 0, 0, 0, true, true);
      Core.addMesh(root, C, colGeo, M.trim, cx, FLOOR_Y + 1.88, HD + pD - 0.22, 0, 0, 0, true, true);
      Core.addMesh(root, C, Core.makeBeveledBox(C, 0.30, 0.07, 0.30, 0.01, 2), M.trim, cx, FLOOR_Y + 2.74, HD + pD - 0.22, 0, 0, 0, true, true);
    });

    // Porch Railings + Instanced Balusters (between outer pedestals)
    var balGeo = Core.makeBeveledBox(C, 0.042, 0.78, 0.042, 0.008, 2);
    var balMats = [];
    var m4 = THREE && THREE.Matrix4 ? new THREE.Matrix4() : null;
    function pushBal(bx, by, bz) {
      if (m4) {
        var nm = new THREE.Matrix4();
        nm.makeTranslation(bx, by, bz);
        balMats.push(nm);
      }
    }
    [[-6.7, -2.8], [2.1, 6.0]].forEach(function (span) {
      var sx = (span[0] + span[1]) * 0.5, slen = span[1] - span[0];
      Core.addMesh(root, C, Core.makeBeveledBox(C, slen, 0.065, 0.11, 0.012, 2), M.trim, sx, FLOOR_Y + 0.90, HD + pD - 0.22, 0, 0, 0, true, true);
      Core.addMesh(root, C, Core.makeBeveledBox(C, slen, 0.055, 0.08, 0.008, 2), M.trim, sx, FLOOR_Y + 0.12, HD + pD - 0.22, 0, 0, 0, false, true);
      for (var bx = span[0] + 0.14; bx < span[1] - 0.08; bx += 0.16) {
        pushBal(bx, FLOOR_Y + 0.51, HD + pD - 0.22);
      }
    });
    // Side porch rails
    [-6.95, 6.25].forEach(function (sx) {
      Core.addMesh(root, C, Core.makeBeveledBox(C, 0.11, 0.065, pD - 0.5, 0.012, 2), M.trim, sx, FLOOR_Y + 0.90, HD + pD * 0.5 - 0.1, 0, 0, 0, true, true);
      for (var bz = HD + 0.18; bz < HD + pD - 0.5; bz += 0.16) pushBal(sx, FLOOR_Y + 0.51, bz);
    });
    addInstanced(root, C, THREE, balGeo, M.trim, balMats, false);

    // Front Porch Lanterns (hanging pendant + wall sconces flanking entry)
    var lanternG = new C.Group();
    lanternG.position.set(-0.35, 2.74, HD + 1.55);
    Core.addMesh(lanternG, C, new C.Box(0.016, 0.26, 0.016), M.blackMetal, 0, 0.13, 0, 0, 0, 0, false, false);
    Core.addMesh(lanternG, C, new C.Box(0.24, 0.04, 0.24), M.blackMetal, 0, 0.0, 0, 0, 0, 0, false, false);
    Core.addMesh(lanternG, C, new C.Box(0.18, 0.26, 0.18), M.lanternGlass, 0, -0.14, 0, 0, 0, 0, false, false);
    Core.addMesh(lanternG, C, new C.Box(0.22, 0.03, 0.22), M.blackMetal, 0, -0.28, 0, 0, 0, 0, false, false);
    root.add(lanternG);

    // Porch lounge armchair, outdoor side table + mug, & ceramic planters flanking front steps (with contact shadows!)
    Core.addContactShadow(root, C, M, -0.35, FLOOR_Y + 0.008, HD + 0.52, 1.12, 0.68);
    [-1.95, 1.25].forEach(function (px, idx) {
      Core.addContactShadow(root, C, M, px, FLOOR_Y + 0.008, HD + 2.25, 0.68, 0.68);
      var potGeo = Core.makeLathe(C, [[0.16, 0], [0.22, 0.34], [0.24, 0.42], [0.22, 0.44], [0.19, 0.44]], 20);
      Core.addMesh(root, C, potGeo, M.terracottaPot, px, FLOOR_Y, HD + 2.25, 0, 0, 0, true, true);
      addShrub(root, C, Core, M, px, HD + 2.25, 0.28, 0.44, M.leafSage, idx * 2.1);
      root.children[root.children.length - 1].position.y = FLOOR_Y + 0.36;
    });
    // Lived-in Porch Craftsman Adirondack Lounge Chair + Side Table + Coffee Mug
    var pch = new C.Group();
    pch.position.set(3.85, FLOOR_Y, HD + 1.45);
    pch.rotation.y = -0.32;
    Core.addContactShadow(root, C, M, 3.85, FLOOR_Y + 0.008, HD + 1.45, 0.98, 1.02);
    Core.addMesh(pch, C, Core.makeBeveledBox(C, 0.68, 0.07, 0.68, 0.02, 2), M.cedar, 0, 0.34, 0, -0.10, 0, 0, true, true);
    Core.addMesh(pch, C, Core.makeBeveledBox(C, 0.64, 0.09, 0.62, 0.025, 3), M.linenOat, 0, 0.40, 0.01, -0.10, 0, 0, false, true);
    Core.addMesh(pch, C, Core.makeBeveledBox(C, 0.66, 0.68, 0.06, 0.018, 2), M.cedar, 0, 0.68, -0.32, -0.26, 0, 0, true, true);
    Core.addMesh(pch, C, Core.makePillow(C, 0.42, 0.28, 0.13, 6, 2.9), M.linenSage, 0.02, 0.54, -0.18, -0.25, 0.08, 0, false, true);
    [[-0.36, 0], [0.36, 0]].forEach(function (arm) {
      Core.addMesh(pch, C, Core.makeBeveledBox(C, 0.10, 0.05, 0.72, 0.01, 2), M.cedar, arm[0], 0.56, 0.02, 0, 0, 0, true, true);
      Core.addMesh(pch, C, Core.makeBeveledBox(C, 0.07, 0.56, 0.07, 0.008, 2), M.cedar, arm[0], 0.28, 0.28, 0, 0, 0, true, true);
      Core.addMesh(pch, C, Core.makeBeveledBox(C, 0.07, 0.56, 0.07, 0.008, 2), M.cedar, arm[0], 0.28, -0.28, 0, 0, 0, true, true);
    });
    root.add(pch);
    // Porch side table + coffee mug
    Core.addContactShadow(root, C, M, 4.78, FLOOR_Y + 0.008, HD + 1.55, 0.52, 0.52);
    Core.addMesh(root, C, Core.makeLathe(C, [[0.14,0],[0.20,0.44],[0.22,0.46]], 16), M.cedarFence, 4.78, FLOOR_Y, HD + 1.55, 0, 0, 0, true, true);
    Core.addMesh(root, C, Core.makeLathe(C, [[0.036,0],[0.039,0.085]], 12), M.ceramicMug, 4.76, FLOOR_Y + 0.46, HD + 1.54, 0, 0, 0, false, true);
    // Porch eave soffit crevice occlusion & porch deck edge grounding shadow
    Core.addCornerAO(root, C, M, -0.35, 2.86, HD + 0.02, 13.4, 0.34, Math.PI, true);
    Core.addContactShadow(root, C, M, -0.35, 0.012, HD + 3.25, 3.2, 1.35);

    // ---- 9. Rear Cedar Deck, Stairs, Outdoor Dining Set & Privacy Fence ----
    var dkW = 10.6, dkD = 4.2, dkZ = -HD - dkD * 0.5;
    Core.addMesh(root, C, Core.makeBeveledBox(C, dkW, 0.16, dkD, 0.015, 2), M.cedar, -1.6, FLOOR_Y - 0.08, dkZ, 0, 0, 0, true, true);
    // Deck corner support posts
    [[-6.7, -HD - dkD + 0.18], [3.5, -HD - dkD + 0.18]].forEach(function (dp) {
      Core.addMesh(root, C, new C.Box(0.16, FLOOR_Y, 0.16), M.cedarFence, dp[0], FLOOR_Y * 0.5, dp[1], 0, 0, 0, true, true);
    });
    // Rear deck wide steps to backyard lawn
    for (var rst = 0; rst < 2; rst++) {
      Core.addMesh(root, C, Core.makeBeveledBox(C, 2.4, 0.18, 0.34, 0.014, 2), M.cedar, -0.6, 0.24 - rst * 0.18, -HD - dkD - 0.18 - rst * 0.34, 0, 0, 0, true, true);
    }
    // Outdoor Cedar Slatted Dining Table + Runner/Vase/Lantern + 4 Shaped Chairs (plus grounding shadows!)
    Core.addContactShadow(root, C, M, -3.4, FLOOR_Y + 0.008, dkZ - 0.15, 2.65, 2.25);
    var tbl = new C.Group();
    tbl.position.set(-3.4, FLOOR_Y, dkZ - 0.15);
    Core.addMesh(tbl, C, Core.makeBeveledBox(C, 2.08, 0.055, 1.04, 0.012, 2), M.walnut, 0, 0.74, 0, 0, 0, 0, true, true);
    Core.addMesh(tbl, C, Core.makeBeveledBox(C, 1.82, 0.012, 0.34, 0.004, 2), M.linenOat, 0, 0.772, 0, 0, 0, 0, false, true);
    Core.addMesh(tbl, C, Core.makeLathe(C, [[0.06,0],[0.09,0.09],[0.05,0.20],[0.055,0.22]], 16), M.linenWhite, 0, 0.775, 0, 0, 0, 0, false, true);
    Core.addMesh(tbl, C, Core.makePillow(C, 0.20, 0.14, 0.20, 5), M.leafSage, 0, 1.02, 0, 0, 0, 0, false, true);
    [[-0.86, -0.38], [0.86, -0.38], [-0.86, 0.38], [0.86, 0.38]].forEach(function (lg) {
      Core.addMesh(tbl, C, Core.makeBeveledBox(C, 0.065, 0.74, 0.065, 0.01, 2), M.blackMetal, lg[0], 0.37, lg[1], 0, 0, 0, true, true);
    });
    [[-0.55, -0.78, 0.06], [0.55, -0.78, -0.05], [-0.55, 0.78, Math.PI - 0.04], [0.55, 0.78, Math.PI + 0.08]].forEach(function (ch) {
      var cg = new C.Group();
      cg.position.set(ch[0], 0, ch[1]); cg.rotation.y = ch[2];
      Core.addMesh(cg, C, Core.makeBeveledBox(C, 0.46, 0.05, 0.44, 0.015, 2), M.linenOat, 0, 0.45, 0, 0, 0, 0, true, true);
      Core.addMesh(cg, C, Core.makeBeveledBox(C, 0.46, 0.36, 0.045, 0.014, 2), M.walnut, 0, 0.72, -0.20, -0.16, 0, 0, true, true);
      [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].forEach(function (cl) {
        Core.addMesh(cg, C, new C.Box(0.036, 0.44, 0.036), M.blackMetal, cl[0], 0.22, cl[1], 0, 0, 0, false, true);
      });
      tbl.add(cg);
    });
    root.add(tbl);
    // Flanking cedar/terracotta deck planters
    [[-6.15, -HD - 3.65], [2.95, -HD - 3.65]].forEach(function (dp, pi) {
      Core.addContactShadow(root, C, M, dp[0], FLOOR_Y + 0.008, dp[1], 0.76, 0.76);
      var pGeo = Core.makeLathe(C, [[0.18,0],[0.25,0.40],[0.27,0.46],[0.22,0.46]], 18);
      Core.addMesh(root, C, pGeo, M.terracottaPot, dp[0], FLOOR_Y, dp[1], 0, 0, 0, true, true);
      addShrub(root, C, Core, M, dp[0], dp[1], 0.36, 0.62, pi ? M.leafSage : M.leafMid, pi * 2.4 + 1.1);
      root.children[root.children.length - 1].position.y = FLOOR_Y + 0.40;
    });

    // Architectural Cedar Backyard Pergola over outdoor dining + warm Edison string lights!
    var pg = new C.Group();
    var pgX0 = -5.7, pgX1 = -1.1, pgZ0 = -HD - 0.55, pgZ1 = -HD - 3.85;
    var pgH = 2.68, pgCX = (pgX0 + pgX1) * 0.5, pgCZ = (pgZ0 + pgZ1) * 0.5;
    var pgW = pgX1 - pgX0, pgD = Math.abs(pgZ1 - pgZ0);
    [[pgX0, pgZ0], [pgX1, pgZ0], [pgX0, pgZ1], [pgX1, pgZ1]].forEach(function (pt) {
      Core.addMesh(pg, C, Core.makeBeveledBox(C, 0.16, pgH, 0.16, 0.012, 2), M.cedarFence, pt[0], FLOOR_Y + pgH * 0.5, pt[1], 0, 0, 0, true, true);
      Core.addMesh(pg, C, Core.makeBeveledBox(C, 0.24, 0.08, 0.24, 0.01, 2), M.blackMetal, pt[0], FLOOR_Y + 0.04, pt[1], 0, 0, 0, false, true);
    });
    // Double header beams
    [pgZ0 - 0.09, pgZ0 + 0.09, pgZ1 - 0.09, pgZ1 + 0.09].forEach(function (bz) {
      Core.addMesh(pg, C, Core.makeBeveledBox(C, pgW + 0.85, 0.18, 0.06, 0.008, 2), M.cedarFence, pgCX, FLOOR_Y + pgH + 0.08, bz, 0, 0, 0, true, true);
    });
    // 9 overhead cross-rafters casting crisp sunlit slatted shadows across the cedar deck
    for (var ri = 0; ri < 9; ri++) {
      var rx = (pgX0 - 0.30) + ((pgW + 0.60) / 8) * ri;
      Core.addMesh(pg, C, Core.makeBeveledBox(C, 0.055, 0.12, pgD + 0.65, 0.006, 2), M.cedarFence, rx, FLOOR_Y + pgH + 0.22, pgCZ, 0, 0, 0, true, true);
    }
    // Draped warm Edison string lights beneath the pergola rafters
    [-0.95, 0.0, 0.95].forEach(function (oz, li) {
      var lz = pgCZ + oz;
      var wirePts = [];
      for (var wi = 0; wi <= 6; wi++) {
        var t = wi / 6;
        wirePts.push([pgX0 + 0.1 + (pgW - 0.2) * t, FLOOR_Y + pgH - 0.05 - Math.sin(t * Math.PI) * 0.22, lz]);
      }
      Core.addMesh(pg, C, Core.makeTube(C, wirePts, 0.007, 14, 5), M.blackMetal, 0, 0, 0, 0, 0, 0, false, false);
      for (var bi = 1; bi < 6; bi++) {
        var bp = wirePts[bi];
        var bulbGeo = (THREE && THREE.Sphere) ? new THREE.Sphere(0.036, 10, 8) : Core.makeBeveledBox(C, 0.05, 0.07, 0.05, 0.02, 2);
        Core.addMesh(pg, C, bulbGeo, M.edisonBulb, bp[0], bp[1] - 0.045, bp[2], 0, 0, 0, false, false);
      }
    });
    root.add(pg);
    // Stone garden pavers leading off backyard deck stairs into lawn
    for (var bp = 0; bp < 4; bp++) {
      Core.addMesh(root, C, Core.makeBeveledBox(C, 1.35, 0.055, 0.72, 0.018, 2), M.flagstone, -0.6 + Math.sin(bp * 0.7) * 0.12, 0.022, -HD - dkD - 1.15 - bp * 0.98, 0, bp * 0.03, 0, false, true);
    }

    // Cedar Privacy Fence — real daylight gaps between pickets, per-board wood tone variation, top cap rail & pyramid post caps!
    var picketGeo = Core.makeBeveledBox(C, 0.128, 1.66, 0.026, 0.005, 2);
    var postGeo = Core.makeBeveledBox(C, 0.13, 1.88, 0.13, 0.01, 2);
    var capGeo = Core.makeBeveledBox(C, 0.175, 0.048, 0.175, 0.012, 2);
    var fPickets = [], fColorsArr = [], fPosts = [], fCaps = [];
    var picketPal = [0xc9a37d, 0xb8916b, 0xd4b28d, 0xa8825e, 0xbf9972, 0xc39f7b];
    function fenceRun(x0, z0, x1, z1) {
      var len = Math.hypot(x1 - x0, z1 - z0);
      var ang = Math.atan2(z1 - z0, x1 - x0);
      var nx = -(z1 - z0) / len, nz = (x1 - x0) / len;
      var nPick = Math.floor(len / 0.160);
      if (THREE && THREE.Matrix4) {
        for (var i = 0; i <= nPick; i++) {
          var t = i / nPick;
          var px = x0 + (x1 - x0) * t + nx * 0.055;
          var pz = z0 + (z1 - z0) * t + nz * 0.055;
          var mat = new THREE.Matrix4();
          mat.makeRotationY(-ang);
          var lean = new THREE.Matrix4();
          lean.makeRotationZ((((i * 13) % 7) - 3) * 0.005);
          mat.multiply(lean);
          mat.setPosition(px, 0.87 + (((i * 17) % 5) - 2) * 0.006, pz);
          fPickets.push(mat);
          fColorsArr.push(picketPal[(i * 7 + Math.round(x0 + z0)) & 5]);
        }
        var nPost = Math.max(1, Math.round(len / 2.4));
        for (var p = 0; p <= nPost; p++) {
          var tp = p / nPost;
          var ppx = x0 + (x1 - x0) * tp, ppz = z0 + (z1 - z0) * tp;
          var pmat = new THREE.Matrix4(); pmat.makeRotationY(-ang); pmat.setPosition(ppx, 0.94, ppz); fPosts.push(pmat);
          var cmat = new THREE.Matrix4(); cmat.makeRotationY(-ang); cmat.setPosition(ppx, 1.90, ppz); fCaps.push(cmat);
        }
      }
      // Back stringer rails + crisp bevel top cap rail
      Core.addMesh(root, C, new C.Box(len, 0.085, 0.05), M.cedarFence, (x0 + x1) * 0.5, 0.42, (z0 + z1) * 0.5, 0, -ang, 0, true, true);
      Core.addMesh(root, C, new C.Box(len, 0.085, 0.05), M.cedarFence, (x0 + x1) * 0.5, 1.38, (z0 + z1) * 0.5, 0, -ang, 0, true, true);
      Core.addMesh(root, C, new C.Box(len + 0.06, 0.045, 0.145), M.cedarFence, (x0 + x1) * 0.5, 1.72, (z0 + z1) * 0.5, 0, -ang, 0, true, true);
    }
    fenceRun(-17.5, -22.5, 17.5, -22.5);
    fenceRun(-17.5, -22.5, -17.5, 1.5);
    fenceRun(17.5, -22.5, 17.5, 1.5);
    fenceRun(-17.5, 1.5, -8.4, 1.5);
    fenceRun(8.4, 1.5, 17.5, 1.5);
    var pIM = addInstanced(root, C, THREE, picketGeo, M.cedarFence, fPickets, true);
    if (pIM && pIM.setColorAt) {
      var tmpCol = new C.Color(0xffffff);
      for (var fc = 0; fc < fColorsArr.length; fc++) {
        tmpCol.setHex(fColorsArr[fc]);
        pIM.setColorAt(fc, tmpCol);
      }
      if (pIM.instanceColor) pIM.instanceColor.needsUpdate = true;
    }
    addInstanced(root, C, THREE, postGeo, M.cedarFence, fPosts, true);
    addInstanced(root, C, THREE, capGeo, M.walnut, fCaps, true);

    // ---- 10. Landscaping: Curved Mulch Beds, Shrubs, Flowers, Fallen Leaves & Cloned GLB Trees/Ferns ----
    // Front & rear foundation flower beds + tree mulch rings + grounding shadows
    [[-4.4, 9.75, 5.4, 1.55], [3.6, 9.75, 5.2, 1.55], [-4.8, -10.8, 4.6, 1.4], [5.8, -7.2, 4.2, 1.8]].forEach(function (bed, bi) {
      var bg = new C.Group();
      bg.position.set(bed[0], 0.04, bed[1]);
      var mound = Core.makeBeveledBox(C, bed[2], 0.14, bed[3], 0.06, 3);
      Core.addMesh(bg, C, mound, M.mulch, 0, 0, 0, 0, 0, 0, false, true);
      // Stone edging border
      for (var sx = -bed[2] * 0.45; sx <= bed[2] * 0.45; sx += 0.52) {
        Core.addMesh(bg, C, Core.makeBeveledBox(C, 0.48, 0.16, 0.18, 0.04, 2), M.stone, sx, 0.02, bed[3] * 0.48 * (bi === 2 ? -1 : 1), 0, (sx * 0.1) % 0.06, 0, true, true);
      }
      landGroup.add(bg);
    });
    // Subtle worn lawn/earth patches & mulch rings beneath main trees
    [[-10.8, 12.2, 3.2], [13.6, 11.4, 2.8], [10.6, -12.4, 3.0], [-12.2, -12.8, 3.0]].forEach(function (tr) {
      var tRing = new C.Mesh(new C.Plane(tr[2], tr[2]), M.oilStain);
      tRing.rotation.x = -Math.PI * 0.5; tRing.position.set(tr[0], 0.014, tr[1]); landGroup.add(tRing);
    });

    // Front & rear shrubs + hydrangea/lavender blooms
    addShrub(landGroup, C, Core, M, -6.2, 9.8, 0.85, 0.92, M.leafDark, 0.4);
    addShrub(landGroup, C, Core, M, -3.9, 9.5, 0.72, 0.74, M.leafSage, 1.2);
    addShrub(landGroup, C, Core, M, -2.4, 9.9, 0.58, 0.62, M.leafMid, 2.3);
    addShrub(landGroup, C, Core, M, 2.2, 9.8, 0.68, 0.72, M.leafDark, 3.1);
    addShrub(landGroup, C, Core, M, 4.5, 9.5, 0.88, 0.94, M.leafMid, 4.2);
    addShrub(landGroup, C, Core, M, 6.4, 9.9, 0.65, 0.68, M.leafSage, 5.0);
    addShrub(landGroup, C, Core, M, 5.6, -7.2, 0.95, 1.05, M.leafDark, 1.9);
    addShrub(landGroup, C, Core, M, 7.1, -7.6, 0.72, 0.85, M.leafMid, 2.8);
    addShrub(landGroup, C, Core, M, -13.5, -18.5, 1.6, 1.5, M.leafDark, 0.8);
    addShrub(landGroup, C, Core, M, 13.5, -17.5, 1.5, 1.4, M.leafMid, 2.4);

    // Multi-petal flowering clusters
    var fColors = [M.flowerCream, M.flowerLav, M.flowerBlush];
    [
      [-5.2, 10.1, 0], [-4.4, 10.2, 1], [-3.1, 10.1, 2], [-1.7, 9.7, 0],
      [1.6, 10.0, 2], [2.9, 10.2, 0], [3.8, 10.1, 1], [5.4, 10.1, 0],
      [4.5, -7.0, 0], [5.2, -7.5, 1], [6.4, -7.4, 2],
      [-5.8, -10.8, 1], [-4.6, -10.9, 0], [-3.4, -10.7, 2],
    ].forEach(function (fc, idx) {
      addFlowerBedCluster(landGroup, C, Core, M, fc[0], fc[1], fColors[fc[2]], 1.05 + (idx % 3) * 0.14, idx * 1.1);
    });

    // Natural instanced 3D grass edge tufts bordering walkway, driveway, fence & flower beds + scattered dry autumn leaves
    if (THREE && THREE.Matrix4) {
      var tuftGeo = new C.Plane(0.14, 0.13, 1, 1);
      var tuftMats = [];
      function pushTuft(tx, tz, rot, sc) {
        var m = new THREE.Matrix4();
        m.makeRotationY(rot);
        var sm = new THREE.Matrix4(); sm.makeScale(sc, sc * 0.9, sc);
        m.multiply(sm);
        m.setPosition(tx, 0.055 * sc, tz);
        tuftMats.push(m);
      }
      for (var wz = 10.2; wz < 19.8; wz += 0.55) {
        pushTuft(-1.26 + Math.sin(wz * 3.1) * 0.08, wz, wz * 1.4, 0.9 + (wz % 0.4));
        pushTuft(0.56 + Math.cos(wz * 2.7) * 0.08, wz, wz * 2.1, 0.85 + (wz % 0.35));
      }
      for (var dz = 7.0; dz < 21.5; dz += 0.65) {
        pushTuft(7.40 + Math.sin(dz * 2.3) * 0.07, dz, dz * 1.8, 0.95);
        pushTuft(12.22 + Math.cos(dz * 3.0) * 0.07, dz, dz * 2.4, 0.9);
      }
      for (var fz = -22.0; fz < 0.8; fz += 1.4) {
        pushTuft(-17.15 + Math.sin(fz) * 0.12, fz, fz * 1.7, 1.1);
        pushTuft(17.15 + Math.cos(fz) * 0.12, fz, fz * 2.3, 1.1);
      }
      for (var bx = -6.8; bx < 6.4; bx += 0.72) {
        if (Math.abs(bx + 0.35) < 1.2) continue;
        pushTuft(bx, 10.6 + Math.sin(bx * 2.2) * 0.10, bx * 1.7, 1.0);
        pushTuft(bx, 10.6 + Math.sin(bx * 2.2) * 0.10, bx * 1.7 + 1.57, 0.95);
      }
      addInstanced(landGroup, C, THREE, tuftGeo, M.grassTuft, tuftMats, false);

      // Scattered fallen leaves near trees, walkway, porch steps & rear lawn
      var leafGeo = new C.Plane(0.11, 0.07, 1, 1);
      leafGeo.rotateX(-Math.PI * 0.5);
      var leafMats = [];
      for (var lf = 0; lf < 48; lf++) {
        var ang = lf * 2.39996;
        var lx = (lf < 24) ? (-10.0 + Math.cos(ang) * 4.5) : (lf < 36 ? (-0.35 + Math.sin(ang) * 2.2) : (10.5 + Math.cos(ang) * 3.2));
        var lz = (lf < 24) ? (12.0 + Math.sin(ang) * 4.5) : (lf < 36 ? (11.5 + lf * 0.25) : (-12.5 + Math.sin(ang) * 3.8));
        var lm = new THREE.Matrix4();
        lm.makeRotationY(ang);
        lm.setPosition(lx, 0.022 + (lf % 3) * 0.004, lz);
        leafMats.push(lm);
      }
      addInstanced(landGroup, C, THREE, leafGeo, M.leafDry, leafMats, false);
    }

    // Hero framing trees using lush Poly Haven CC0 models + Jungle Jim background perimeter
    var treePlacements = [
      { file: 'assets/trees/island_tree_01.glb', x: -10.8, z: 12.2, s: 1.15, ry: 0.4, cast: true, fallback: true },
      { file: 'assets/trees/tree_small_02.glb', x: 13.6, z: 11.4, s: 1.25, ry: 0.9, cast: true, fallback: true },
      { file: 'assets/trees/island_tree_02.glb', x: 10.6, z: -12.4, s: 1.18, ry: 1.7, cast: true, fallback: true },
      { file: 'assets/trees/island_tree_01.glb', x: -12.2, z: -12.8, s: 1.15, ry: 2.3, cast: true, fallback: true },
      { file: 'assets/trees/realistic/tree_eztree0_large.glb', x: -20.5, z: -19.5, s: 1.85, ry: 3.1, cast: false, fallback: true },
      { file: 'assets/trees/tree_small_02.glb', x: 2.8, z: -24.5, s: 1.38, ry: 1.2, cast: false, fallback: true },
      { file: 'assets/trees/island_tree_02.glb', x: -7.2, z: -24.0, s: 1.25, ry: 4.2, cast: false, fallback: true },
      { file: 'assets/trees/realistic/tree_eztree1_medium002.glb', x: 20.5, z: -19.0, s: 1.75, ry: 2.0, cast: false, fallback: true },
      { file: 'assets/trees/fir_sapling.glb', x: -9.8, z: 8.2, s: 1.45, ry: 0.5, cast: false, fallback: false },
      { file: 'assets/trees/fir_sapling.glb', x: 8.4, z: -8.6, s: 1.42, ry: 2.4, cast: false, fallback: false },
      { file: 'assets/bushes/fern_02.glb', x: -6.4, z: 10.2, s: 1.35, ry: 0.2, cast: false, fallback: false },
      { file: 'assets/bushes/fern_02.glb', x: 5.5, z: 10.1, s: 1.28, ry: 1.5, cast: false, fallback: false },
      { file: 'assets/bushes/fern_02.glb', x: 4.8, z: -7.2, s: 1.35, ry: 2.8, cast: false, fallback: false },
      { file: 'assets/bushes/fern_02.glb', x: -7.4, z: -10.8, s: 1.28, ry: 0.9, cast: false, fallback: false },
    ];
    try {
      var loader = window.__SKY_GLTF_LOADER__;
      var glbCache = {}; // file -> { status: 'loading'|'ready'|'failed', scene: Object3D|null, waiters: [] }
      var warnedFiles = {};
      function warnOnce(file, err) {
        if (warnedFiles[file]) return;
        warnedFiles[file] = true;
        if (window.console && console.warn) {
          console.warn('[SkyAtmos] house vegetation fallback for ' + file + ':', err && err.message ? err.message : err);
        }
      }
      function unwrapObject3D(gltfOrObj) {
        if (!gltfOrObj) return null;
        if (gltfOrObj.scene && typeof gltfOrObj.scene.clone === 'function' && gltfOrObj.scene.isObject3D !== false) {
          return gltfOrObj.scene;
        }
        if (gltfOrObj.scenes && gltfOrObj.scenes[0] && typeof gltfOrObj.scenes[0].clone === 'function') {
          return gltfOrObj.scenes[0];
        }
        if (typeof gltfOrObj.clone === 'function' && (gltfOrObj.isObject3D || gltfOrObj.traverse)) {
          return gltfOrObj;
        }
        return null;
      }
      function addFallback(tp) {
        if (!tp.fallback) return;
        try {
          var fb = makeFallbackTree(C, Core, M, tp.s * 0.9);
          fb.position.set(tp.x, 0, tp.z);
          landGroup.add(fb);
        } catch (fbErr) {
          warnOnce(tp.file + '#fallback', fbErr);
        }
      }
      function placeModel(src, tp) {
        try {
          var obj = unwrapObject3D(src);
          if (!obj) {
            warnOnce(tp.file, 'loaded asset is not a clonable Object3D');
            addFallback(tp);
            return;
          }
          var inst = obj.clone(true);
          inst.position.set(tp.x, 0, tp.z);
          inst.rotation.y = tp.ry;
          inst.scale.setScalar(tp.s);
          if (typeof inst.traverse === 'function') {
            inst.traverse(function (o) {
              if (o && o.isMesh) {
                o.castShadow = tp.cast;
                o.receiveShadow = true;
              }
            });
          }
          landGroup.add(inst);
        } catch (err) {
          warnOnce(tp.file, err);
          addFallback(tp);
        }
      }
      if (loader && typeof loader.load === 'function') {
        treePlacements.forEach(function (tp) {
          var entry = glbCache[tp.file];
          if (entry) {
            if (entry.status === 'ready') placeModel(entry.scene, tp);
            else if (entry.status === 'loading') entry.waiters.push(tp);
            else addFallback(tp);
            return;
          }
          entry = glbCache[tp.file] = { status: 'loading', scene: null, waiters: [tp] };
          try {
            loader.load(resolveAssetUrl(tp.file), function (gltf) {
              var obj = unwrapObject3D(gltf);
              if (obj) {
                entry.status = 'ready';
                entry.scene = obj;
                entry.waiters.forEach(function (w) { placeModel(obj, w); });
              } else {
                entry.status = 'failed';
                warnOnce(tp.file, 'GLTF scene missing or invalid');
                entry.waiters.forEach(addFallback);
              }
              entry.waiters.length = 0;
            }, undefined, function (err) {
              entry.status = 'failed';
              warnOnce(tp.file, err || 'load failed');
              entry.waiters.forEach(addFallback);
              entry.waiters.length = 0;
            });
          } catch (loadErr) {
            entry.status = 'failed';
            warnOnce(tp.file, loadErr);
            entry.waiters.forEach(addFallback);
            entry.waiters.length = 0;
          }
        });
      } else {
        treePlacements.forEach(addFallback);
      }
    } catch (vegErr) {
      if (window.console && console.warn) {
        console.warn('[SkyAtmos] house vegetation init skipped:', vegErr && vegErr.message ? vegErr.message : vegErr);
      }
    }

    root.add(landGroup);
    return { exteriorGroup: root, landscapingGroup: landGroup };
  };
})();
