import * as THREE from "../../vendor/three/three.module.js";
function createNeonPart(geometry, edgeColor, options) {
  const group = new THREE.Group();
  const {
    coreColor = 460818,
    emissive = 0,
    emissiveIntensity = 0,
    edgeThreshold = 14,
    roughness = 0.28,
    metalness = 0.85,
    transparentCore = false,
    coreOpacity = 1
  } = options ?? {};
  const coreMat = new THREE.MeshStandardMaterial({
    color: coreColor,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    transparent: transparentCore,
    opacity: coreOpacity
  });
  const coreMesh = new THREE.Mesh(geometry, coreMat);
  group.add(coreMesh);
  const edges = new THREE.EdgesGeometry(geometry, edgeThreshold);
  const lineMat = new THREE.LineBasicMaterial({
    color: edgeColor,
    transparent: true,
    opacity: 0.96
  });
  const wire = new THREE.LineSegments(edges, lineMat);
  group.add(wire);
  return group;
}
function createPlayerFighter() {
  const root = new THREE.Group();
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 2.3);
  hullShape.lineTo(0.55, 0.4);
  hullShape.lineTo(0.42, -1.7);
  hullShape.lineTo(-0.42, -1.7);
  hullShape.lineTo(-0.55, 0.4);
  hullShape.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2
  });
  hullGeo.center();
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.rotateY(Math.PI);
  const fuselage = createNeonPart(hullGeo, 61695, {
    coreColor: 592666,
    roughness: 0.25,
    metalness: 0.9
  });
  root.add(fuselage);
  const canopyGeo = new THREE.OctahedronGeometry(0.42, 0);
  canopyGeo.scale(0.68, 0.55, 2.1);
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 61695,
    emissive: 21879,
    emissiveIntensity: 0.65,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1,
    transparent: true,
    opacity: 0.85
  });
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.set(0, 0.34, -0.25);
  const canopyWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(canopyGeo, 10),
    new THREE.LineBasicMaterial({ color: 8255999 })
  );
  canopyMesh.add(canopyWire);
  root.add(canopyMesh);
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.9);
  wingShape.lineTo(2.45, -1.05);
  wingShape.lineTo(2.25, -1.55);
  wingShape.lineTo(0, -1.1);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1
  });
  wingGeo.rotateX(Math.PI / 2);
  const rightWing = createNeonPart(wingGeo, 61695, {
    coreColor: 658722,
    roughness: 0.4,
    metalness: 0.75
  });
  rightWing.position.set(0.38, -0.02, 0.3);
  rightWing.rotation.z = -0.09;
  root.add(rightWing);
  const leftWingGeo = wingGeo.clone();
  leftWingGeo.scale(-1, 1, 1);
  const leftWing = createNeonPart(leftWingGeo, 61695, {
    coreColor: 658722,
    roughness: 0.4,
    metalness: 0.75
  });
  leftWing.position.set(-0.38, -0.02, 0.3);
  leftWing.rotation.z = 0.09;
  root.add(leftWing);
  const finGeo = new THREE.BoxGeometry(0.08, 0.75, 1.05);
  const leftFin = createNeonPart(finGeo, 16722565, {
    coreColor: 1443612,
    roughness: 0.5,
    metalness: 0.6
  });
  leftFin.position.set(-0.58, 0.38, 1.15);
  leftFin.rotation.z = 0.32;
  root.add(leftFin);
  const rightFin = createNeonPart(finGeo, 16722565, {
    coreColor: 1443612,
    roughness: 0.5,
    metalness: 0.6
  });
  rightFin.position.set(0.58, 0.38, 1.15);
  rightFin.rotation.z = -0.32;
  root.add(rightFin);
  const cannonGeo = new THREE.CylinderGeometry(0.06, 0.09, 1.35, 6);
  cannonGeo.rotateX(Math.PI / 2);
  const leftCannon = createNeonPart(cannonGeo, 16722565, {
    emissive: 16722565,
    emissiveIntensity: 0.35
  });
  leftCannon.position.set(-2.55, -0.18, 1.1);
  root.add(leftCannon);
  const rightCannon = createNeonPart(cannonGeo, 16722565, {
    emissive: 16722565,
    emissiveIntensity: 0.35
  });
  rightCannon.position.set(2.55, -0.18, 1.1);
  root.add(rightCannon);
  const thrusters = [];
  const podGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.85, 8);
  podGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.18, 1.15, 8);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 61695,
    transparent: true,
    opacity: 0.9,
    wireframe: true
  });
  for (const side of [-1, 1]) {
    const pod = createNeonPart(podGeo, 61695, { coreColor: 724767 });
    pod.position.set(side * 0.36, -0.04, 1.65);
    root.add(pod);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(side * 0.36, -0.04, 2.45);
    root.add(flame);
    thrusters.push(flame);
  }
  const shieldGeo = new THREE.IcosahedronGeometry(3, 1);
  const shieldBubble = new THREE.LineSegments(
    new THREE.WireframeGeometry(shieldGeo),
    new THREE.LineBasicMaterial({
      color: 61695,
      transparent: true,
      opacity: 0
    })
  );
  root.add(shieldBubble);
  return { group: root, thrusters, shieldBubble };
}
function createEnemyMesh(type, primaryColor, accentColor) {
  const root = new THREE.Group();
  if (type === "dart") {
    const bodyGeo = new THREE.ConeGeometry(0.8, 3.2, 4);
    bodyGeo.rotateX(Math.PI / 2);
    const body = createNeonPart(bodyGeo, primaryColor, {
      coreColor: 1246486,
      emissive: primaryColor,
      emissiveIntensity: 0.15
    });
    root.add(body);
    const wingGeo = new THREE.BoxGeometry(3.4, 0.08, 1.1);
    const wings = createNeonPart(wingGeo, accentColor, { coreColor: 461336 });
    wings.position.set(0, 0, -0.45);
    root.add(wings);
    const coreGeo = new THREE.OctahedronGeometry(0.42, 0);
    const core = new THREE.Mesh(
      coreGeo,
      new THREE.MeshBasicMaterial({ color: accentColor })
    );
    core.position.set(0, 0.25, -0.2);
    root.add(core);
  } else if (type === "prism") {
    const innerGeo = new THREE.OctahedronGeometry(1.15, 0);
    const inner = createNeonPart(innerGeo, primaryColor, {
      coreColor: 1442843,
      emissive: primaryColor,
      emissiveIntensity: 0.35
    });
    inner.name = "spinInner";
    root.add(inner);
    const ringGeo1 = new THREE.TorusGeometry(1.75, 0.07, 6, 16);
    const ring1 = createNeonPart(ringGeo1, accentColor);
    ring1.name = "gyroA";
    root.add(ring1);
    const ringGeo2 = new THREE.TorusGeometry(2.15, 0.06, 6, 16);
    const ring2 = createNeonPart(ringGeo2, primaryColor);
    ring2.rotation.x = Math.PI / 2;
    ring2.name = "gyroB";
    root.add(ring2);
  } else if (type === "carrier") {
    const bridgeGeo = new THREE.BoxGeometry(2.8, 1.2, 3.4);
    const bridge = createNeonPart(bridgeGeo, primaryColor, {
      coreColor: 1181208
    });
    root.add(bridge);
    const hullGeo = new THREE.BoxGeometry(0.85, 1.35, 4.8);
    for (const side of [-1, 1]) {
      const hull = createNeonPart(hullGeo, accentColor, { coreColor: 461338 });
      hull.position.set(side * 2.1, -0.1, 0.2);
      root.add(hull);
    }
    const wingGeo = new THREE.BoxGeometry(5.8, 0.14, 1.6);
    const wing = createNeonPart(wingGeo, primaryColor, { coreColor: 788246 });
    wing.position.set(0, 0.35, -0.5);
    root.add(wing);
    const coreGeo = new THREE.IcosahedronGeometry(0.75, 0);
    const core = new THREE.Mesh(
      coreGeo,
      new THREE.MeshBasicMaterial({ color: 16777215 })
    );
    core.position.set(0, 0, 1.85);
    core.name = "weakPoint";
    root.add(core);
  } else if (type === "tank") {
    const hullGeo = new THREE.BoxGeometry(4.6, 1.15, 5.6);
    const hull = createNeonPart(hullGeo, primaryColor, {
      coreColor: 0x2a2f24,
      roughness: 0.5,
      metalness: 0.7
    });
    hull.position.y = 1.2;
    root.add(hull);
    const trackGeo = new THREE.BoxGeometry(0.9, 1.1, 6.2);
    for (const side of [-1, 1]) {
      const track = createNeonPart(trackGeo, accentColor, {
        coreColor: 0x141410,
        roughness: 0.8,
        metalness: 0.4
      });
      track.position.set(side * 2.55, 0.68, 0);
      root.add(track);
    }
    const turret = new THREE.Group();
    turret.name = "turret";
    turret.position.set(0, 2.0, -0.2);
    const turretGeo = new THREE.CylinderGeometry(1.35, 1.65, 0.95, 8);
    const turretBody = createNeonPart(turretGeo, accentColor, {
      coreColor: 0x30352a,
      roughness: 0.45,
      metalness: 0.8
    });
    turret.add(turretBody);
    const barrelGeo = new THREE.CylinderGeometry(0.16, 0.22, 3.8, 6);
    barrelGeo.rotateX(Math.PI / 2);
    const barrel = createNeonPart(barrelGeo, primaryColor, {
      coreColor: 0x1a1c16,
      roughness: 0.4,
      metalness: 0.9
    });
    barrel.position.set(0, 0.2, 2.3);
    turret.add(barrel);
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.set(0, 0.2, 4.3);
    turret.add(muzzle);
    const lamp = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshBasicMaterial({ color: primaryColor })
    );
    lamp.position.set(0, 1.45, 0.2);
    turret.add(lamp);
    root.add(turret);
  } else if (type === "walker") {
    const bodyGeo = new THREE.OctahedronGeometry(2.4, 0);
    bodyGeo.scale(1.15, 0.72, 1);
    const body = createNeonPart(bodyGeo, primaryColor, {
      coreColor: 0x27301f,
      emissive: primaryColor,
      emissiveIntensity: 0.15,
      roughness: 0.45,
      metalness: 0.75
    });
    body.position.y = 3.5;
    body.name = "spinInner";
    root.add(body);
    const eye = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.55, 0),
      new THREE.MeshBasicMaterial({ color: 16777215 })
    );
    eye.position.set(0, 3.4, 1.75);
    eye.name = "weakPoint";
    root.add(eye);
    const thighGeo = new THREE.BoxGeometry(0.46, 2.5, 0.46);
    const shinGeo = new THREE.BoxGeometry(0.34, 2.4, 0.34);
    for (let i = 0; i < 4; i++) {
      const sx = i % 2 === 0 ? -1 : 1;
      const sz = i < 2 ? -1 : 1;
      const leg = new THREE.Group();
      leg.name = `leg${i}`;
      leg.position.set(sx * 1.75, 3.1, sz * 1.25);
      const thigh = createNeonPart(thighGeo, accentColor, {
        coreColor: 0x1c2118
      });
      thigh.position.set(sx * 0.45, -1.25, 0);
      thigh.rotation.z = -sx * 0.42;
      leg.add(thigh);
      const shin = createNeonPart(shinGeo, primaryColor, {
        coreColor: 0x1c2118
      });
      shin.position.set(sx * 1.35, -3.25, sz * 0.25);
      shin.rotation.z = sx * 0.26;
      leg.add(shin);
      root.add(leg);
    }
    const cannonGeo = new THREE.ConeGeometry(0.34, 1.9, 4);
    cannonGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const cannon = createNeonPart(cannonGeo, accentColor, {
        coreColor: 0x1c2118,
        emissive: accentColor,
        emissiveIntensity: 0.25
      });
      cannon.position.set(side * 2.35, 3.6, 0.4);
      root.add(cannon);
    }
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.set(0, 3.45, 2.1);
    root.add(muzzle);
  } else if (type === "missilepod") {
    const baseGeo = new THREE.CylinderGeometry(1.9, 2.35, 1.1, 8);
    const base = createNeonPart(baseGeo, accentColor, {
      coreColor: 0x20242e,
      roughness: 0.6,
      metalness: 0.6
    });
    base.position.y = 0.55;
    root.add(base);
    const head = new THREE.Group();
    head.name = "podHead";
    head.position.set(0, 1.25, 0);
    const boxGeo = new THREE.BoxGeometry(3.3, 1.5, 2.4);
    const box = createNeonPart(boxGeo, primaryColor, {
      coreColor: 0x242a36,
      roughness: 0.5,
      metalness: 0.75
    });
    box.position.y = 0.5;
    head.add(box);
    const tubeGeo = new THREE.CylinderGeometry(0.34, 0.4, 1.9, 6);
    tubeGeo.rotateX(Math.PI / 2);
    for (const tx of [-1.05, 0, 1.05]) {
      for (const ty of [0.15, 0.95]) {
        const tube = createNeonPart(tubeGeo, accentColor, {
          coreColor: 0x11141a,
          emissive: accentColor,
          emissiveIntensity: 0.12
        });
        tube.position.set(tx, ty, 1.25);
        tube.rotation.x = -0.16;
        head.add(tube);
      }
    }
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.set(0, 0.55, 2.35);
    head.add(muzzle);
    root.add(head);
  } else {
    const sphereGeo = new THREE.IcosahedronGeometry(1.1, 0);
    const core = createNeonPart(sphereGeo, primaryColor, {
      coreColor: 1704720,
      emissive: primaryColor,
      emissiveIntensity: 0.4
    });
    core.name = "spinInner";
    root.add(core);
    const spikeGeo = new THREE.OctahedronGeometry(1.75, 0);
    const cage = new THREE.LineSegments(
      new THREE.WireframeGeometry(spikeGeo),
      new THREE.LineBasicMaterial({ color: accentColor })
    );
    cage.name = "gyroA";
    root.add(cage);
  }
  return root;
}
function createBossMesh(bossType, primaryColor, accentColor) {
  const root = new THREE.Group();
  if (bossType === "monolith") {
    const coreGeo = new THREE.OctahedronGeometry(5.2, 0);
    const core = createNeonPart(coreGeo, primaryColor, {
      coreColor: 1049630,
      emissive: primaryColor,
      emissiveIntensity: 0.25
    });
    core.name = "bossCore";
    root.add(core);
    const eyeGeo = new THREE.IcosahedronGeometry(2, 1);
    const eye = new THREE.Mesh(
      eyeGeo,
      new THREE.MeshBasicMaterial({ color: 16777215, wireframe: true })
    );
    eye.position.set(0, 0, 3.8);
    eye.name = "bossEye";
    root.add(eye);
    const ringGeo = new THREE.TorusGeometry(8.2, 0.35, 6, 24);
    const ringA = createNeonPart(ringGeo, accentColor, { coreColor: 331034 });
    ringA.name = "bossRingA";
    root.add(ringA);
    const ringB = createNeonPart(
      new THREE.TorusGeometry(10.5, 0.25, 6, 28),
      primaryColor,
      { coreColor: 1312026 }
    );
    ringB.rotation.x = Math.PI / 3;
    ringB.name = "bossRingB";
    root.add(ringB);
    const pylonGeo = new THREE.ConeGeometry(1.1, 3.4, 4);
    for (let i = 0; i < 4; i++) {
      const pylon = createNeonPart(pylonGeo, accentColor, {
        emissive: accentColor,
        emissiveIntensity: 0.3
      });
      const angle = i / 4 * Math.PI * 2;
      pylon.position.set(Math.cos(angle) * 8.2, Math.sin(angle) * 8.2, 0);
      pylon.rotation.z = angle - Math.PI / 2;
      ringA.add(pylon);
    }
  } else if (bossType === "sentinel") {
    const hullGeo = new THREE.BoxGeometry(5.2, 2.8, 12);
    const hull = createNeonPart(hullGeo, accentColor, { coreColor: 330524 });
    hull.name = "bossCore";
    root.add(hull);
    const prowGeo = new THREE.ConeGeometry(3.4, 6, 4);
    prowGeo.rotateX(Math.PI / 2);
    const prow = createNeonPart(prowGeo, primaryColor, { coreColor: 1313284 });
    prow.position.set(0, 0, 8.2);
    root.add(prow);
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 3.5);
    wingShape.lineTo(12.5, -2);
    wingShape.lineTo(11, -5.2);
    wingShape.lineTo(0, -3.5);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.5,
      bevelEnabled: true,
      bevelThickness: 0.15,
      bevelSize: 0.15,
      bevelSegments: 1
    });
    wingGeo.rotateX(Math.PI / 2);
    const rWing = createNeonPart(wingGeo, primaryColor, { coreColor: 724767 });
    rWing.position.set(2.4, 0.2, 0);
    rWing.name = "bossRingA";
    root.add(rWing);
    const lWingGeo = wingGeo.clone();
    lWingGeo.scale(-1, 1, 1);
    const lWing = createNeonPart(lWingGeo, primaryColor, { coreColor: 724767 });
    lWing.position.set(-2.4, 0.2, 0);
    lWing.name = "bossRingB";
    root.add(lWing);
    const reactor = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.1, 0),
      new THREE.MeshBasicMaterial({ color: 16777215, wireframe: true })
    );
    reactor.position.set(0, 2.3, 1.5);
    reactor.name = "bossEye";
    root.add(reactor);
  } else if (bossType === "goliath") {
    const hullGeo = new THREE.BoxGeometry(12, 2.6, 16);
    const hull = createNeonPart(hullGeo, primaryColor, {
      coreColor: 0x2d2a20,
      roughness: 0.55,
      metalness: 0.7
    });
    hull.position.y = 1.6;
    root.add(hull);
    const trackGeo = new THREE.BoxGeometry(2.1, 2.5, 17.5);
    for (const side of [-1, 1]) {
      const track = createNeonPart(trackGeo, accentColor, {
        coreColor: 0x14130f,
        roughness: 0.85,
        metalness: 0.35
      });
      track.position.set(side * 6.9, 1.3, 0);
      root.add(track);
    }
    const rearDeck = createNeonPart(new THREE.BoxGeometry(9, 1.4, 5), accentColor, {
      coreColor: 0x24221a
    });
    rearDeck.position.set(0, 3.4, -4.6);
    root.add(rearDeck);
    const core = createNeonPart(new THREE.IcosahedronGeometry(1.5, 0), 16777215, {
      coreColor: 0x4a1f1f,
      emissive: accentColor,
      emissiveIntensity: 0.5
    });
    core.position.set(0, 4.3, -4.6);
    core.name = "bossCore";
    root.add(core);
    const turret = new THREE.Group();
    turret.name = "bossRingA";
    turret.position.set(0, 3.5, 0.6);
    const turretBase = createNeonPart(
      new THREE.CylinderGeometry(4.2, 4.8, 1.7, 8),
      accentColor,
      { coreColor: 0x343020, roughness: 0.45, metalness: 0.8 }
    );
    turret.add(turretBase);
    const barrelGeo = new THREE.CylinderGeometry(0.4, 0.52, 8.4, 6);
    barrelGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const barrel = createNeonPart(barrelGeo, primaryColor, {
        coreColor: 0x1c1a14,
        roughness: 0.4,
        metalness: 0.9
      });
      barrel.position.set(side * 1.85, 0.35, 4.6);
      turret.add(barrel);
    }
    const eye = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.15, 0),
      new THREE.MeshBasicMaterial({ color: 16777215, wireframe: true })
    );
    eye.position.set(0, 0.55, 3.2);
    eye.name = "bossEye";
    turret.add(eye);
    root.add(turret);
    const radar = new THREE.Group();
    radar.name = "bossRingB";
    radar.position.set(0, 5.4, -4.6);
    const dish = createNeonPart(new THREE.ConeGeometry(2.4, 0.8, 8), primaryColor, {
      coreColor: 0x24221a
    });
    dish.rotation.x = -0.9;
    dish.position.y = 1.1;
    radar.add(dish);
    const mast = createNeonPart(new THREE.CylinderGeometry(0.22, 0.28, 2.2, 6), accentColor, {
      coreColor: 0x24221a
    });
    mast.position.y = 0.2;
    radar.add(mast);
    root.add(radar);
  } else if (bossType === "arachne") {
    const bodyGeo = new THREE.OctahedronGeometry(4, 0);
    bodyGeo.scale(1.35, 0.78, 1.05);
    const body = createNeonPart(bodyGeo, primaryColor, {
      coreColor: 0x20301f,
      emissive: primaryColor,
      emissiveIntensity: 0.18,
      roughness: 0.45,
      metalness: 0.75
    });
    body.position.y = 3.4;
    body.name = "bossCore";
    root.add(body);
    const eye = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.35, 1),
      new THREE.MeshBasicMaterial({ color: 16777215, wireframe: true })
    );
    eye.position.set(0, 3.6, 3.4);
    eye.name = "bossEye";
    root.add(eye);
    const thighGeo = new THREE.BoxGeometry(0.9, 4.8, 0.9);
    const shinGeo = new THREE.BoxGeometry(0.6, 5.2, 0.6);
    for (let i = 0; i < 4; i++) {
      const sx = i % 2 === 0 ? -1 : 1;
      const sz = i < 2 ? -1 : 1;
      const leg = new THREE.Group();
      leg.name = `leg${i}`;
      leg.position.set(sx * 3.2, 4.2, sz * 2.1);
      const thigh = createNeonPart(thighGeo, accentColor, { coreColor: 0x1b241a });
      thigh.position.set(sx * 2.1, 0.3, 0);
      thigh.rotation.z = -sx * 0.95;
      leg.add(thigh);
      const shin = createNeonPart(shinGeo, primaryColor, { coreColor: 0x1b241a });
      shin.position.set(sx * 5.6, -3.4, 0);
      shin.rotation.z = sx * 0.36;
      leg.add(shin);
      const foot = createNeonPart(new THREE.ConeGeometry(1.05, 1.6, 4), accentColor, {
        coreColor: 0x1b241a
      });
      foot.position.set(sx * 6.9, -7.1, 0);
      leg.add(foot);
      root.add(leg);
    }
    const cannonGeo = new THREE.ConeGeometry(0.55, 3, 4);
    cannonGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const cannon = createNeonPart(cannonGeo, accentColor, {
        coreColor: 0x1b241a,
        emissive: accentColor,
        emissiveIntensity: 0.3
      });
      cannon.position.set(side * 2.9, 3.9, 2.6);
      root.add(cannon);
    }
    const ringA = createNeonPart(new THREE.TorusGeometry(6.2, 0.16, 6, 20), primaryColor);
    ringA.name = "bossRingA";
    ringA.position.y = 3.4;
    ringA.rotation.x = Math.PI / 2;
    root.add(ringA);
    const ringB = createNeonPart(new THREE.TorusGeometry(7.6, 0.12, 6, 22), accentColor);
    ringB.name = "bossRingB";
    ringB.position.y = 3.4;
    ringB.rotation.x = Math.PI / 2;
    root.add(ringB);
  } else if (bossType === "skyfall") {
    const core = createNeonPart(new THREE.CylinderGeometry(3.2, 3.8, 5.6, 8), primaryColor, {
      coreColor: 0x262445,
      emissive: primaryColor,
      emissiveIntensity: 0.15,
      roughness: 0.4,
      metalness: 0.8
    });
    core.name = "bossCore";
    root.add(core);
    const eye = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.7, 1),
      new THREE.MeshBasicMaterial({ color: 16777215, wireframe: true })
    );
    eye.position.set(0, 0, 4.4);
    eye.name = "bossEye";
    root.add(eye);
    const podGeo = new THREE.BoxGeometry(2.5, 2.5, 4.6);
    const tubeGeo = new THREE.CylinderGeometry(0.32, 0.38, 1.6, 6);
    tubeGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const angle = i / 4 * Math.PI * 2 + Math.PI / 4;
      const podGroup = new THREE.Group();
      podGroup.position.set(Math.cos(angle) * 7.2, Math.sin(angle) * 3.4, -0.4);
      podGroup.rotation.z = angle;
      const pod = createNeonPart(podGeo, accentColor, {
        coreColor: 0x1d1b30,
        roughness: 0.5,
        metalness: 0.8
      });
      podGroup.add(pod);
      for (const tx of [-0.7, 0.7]) {
        const tube = createNeonPart(tubeGeo, primaryColor, {
          coreColor: 0x0f0e1c,
          emissive: primaryColor,
          emissiveIntensity: 0.2
        });
        tube.position.set(tx, 0, 2.6);
        podGroup.add(tube);
      }
      root.add(podGroup);
    }
    const ringA = createNeonPart(new THREE.TorusGeometry(10.4, 0.22, 6, 26), accentColor);
    ringA.name = "bossRingA";
    root.add(ringA);
    const ringB = createNeonPart(new THREE.TorusGeometry(13.2, 0.16, 6, 30), primaryColor);
    ringB.name = "bossRingB";
    ringB.rotation.x = Math.PI / 3;
    root.add(ringB);
  } else {
    const outerCubeGeo = new THREE.BoxGeometry(11, 11, 11);
    const outerCube = new THREE.LineSegments(
      new THREE.EdgesGeometry(outerCubeGeo),
      new THREE.LineBasicMaterial({ color: accentColor })
    );
    outerCube.name = "bossRingA";
    root.add(outerCube);
    const midCubeGeo = new THREE.BoxGeometry(7.2, 7.2, 7.2);
    const midCube = createNeonPart(midCubeGeo, primaryColor, {
      coreColor: 266765,
      transparentCore: true,
      coreOpacity: 0.72
    });
    midCube.name = "bossRingB";
    root.add(midCube);
    const coreGeo = new THREE.IcosahedronGeometry(3.4, 1);
    const core = createNeonPart(coreGeo, 16777215, {
      coreColor: 530962,
      emissive: primaryColor,
      emissiveIntensity: 0.55
    });
    core.name = "bossCore";
    root.add(core);
    const orbitRing = createNeonPart(
      new THREE.TorusGeometry(13.5, 0.28, 6, 32),
      primaryColor
    );
    orbitRing.name = "bossEye";
    root.add(orbitRing);
  }
  return root;
}
function createBoostRing(color) {
  const group = new THREE.Group();
  const outer = new THREE.TorusGeometry(5.6, 0.22, 6, 16);
  const outerPart = createNeonPart(outer, color, {
    emissive: color,
    emissiveIntensity: 0.45
  });
  group.add(outerPart);
  const inner = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.TorusGeometry(4.6, 0.08, 4, 8)),
    new THREE.LineBasicMaterial({ color: 16777215 })
  );
  group.add(inner);
  return group;
}
/** Heart pickup (5 per sector; collecting all of them gives the private photo). */
function createHeart(color = 16729530) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -1.5);
  shape.bezierCurveTo(-0.4, -1.1, -2.2, -0.2, -2.2, 0.75);
  shape.bezierCurveTo(-2.2, 1.7, -1.05, 2.05, 0, 1.05);
  shape.bezierCurveTo(1.05, 2.05, 2.2, 1.7, 2.2, 0.75);
  shape.bezierCurveTo(2.2, -0.2, 0.4, -1.1, 0, -1.5);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.7, bevelEnabled: false, curveSegments: 6 });
  geo.center();
  const group = createNeonPart(geo, color, { coreColor: 4851238, emissive: color, emissiveIntensity: 0.7, edgeThreshold: 30 });
  return group;
}
export {
  createHeart,
  createBoostRing,
  createBossMesh,
  createEnemyMesh,
  createNeonPart,
  createPlayerFighter
};
