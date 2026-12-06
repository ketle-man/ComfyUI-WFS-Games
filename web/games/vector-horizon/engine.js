var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import * as THREE from "../../vendor/three/three.module.js";
import { RoomEnvironment } from "../../vendor/three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "../../vendor/three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "../../vendor/three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "../../vendor/three/addons/postprocessing/UnrealBloomPass.js";
import { RetroAudioEngine } from "./audio.js?v=0.3.0";
import {
  createBoostRing,
  createBossMesh,
  createEnemyMesh,
  createHeart,
  createNeonPart,
  createPlayerFighter
} from "./models.js?v=0.3.0";
import { createNeonGridMaterial, createRetroSunMaterial } from "./shaders.js?v=0.3.0";
import { STAGES } from "./stages.js?v=0.3.0";
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _dummy = new THREE.Object3D();
/** Free the GPU buffers of a mesh made per spawn (enemies, bosses, rings). Bolts share geometry and are not passed here. */
function disposeTree(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose();
    const m = o.material;
    if (Array.isArray(m)) m.forEach((x) => x.dispose());
    else m?.dispose();
  });
}
const HIGH_SCORE_KEY = "vector_horizon_high_score_v1";
const GROUND_LEVEL = -10.5;
const GAME_KEY_CODES = /* @__PURE__ */ new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyE",
  "KeyF",
  "KeyQ",
  "KeyP",
  "Space",
  "Enter",
  "Escape",
  "ShiftLeft",
  "ShiftRight",
  "KeyZ",
  "KeyX",
  "Backspace"
]);
/** Keys that drive the on-screen menus (title, story, pause, results). */
const MENU_KEYS = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  Enter: "ok", Space: "ok", KeyZ: "ok", Escape: "back", KeyX: "back", Backspace: "back", KeyQ: "q"
};
const HEARTS_PER_STAGE = 5;
const HEART_AT = [0.12, 0.28, 0.44, 0.6, 0.76];
class NeonShooterEngine {
  constructor(container, onHudUpdate, options = {}) {
    __publicField(this, "container");
    __publicField(this, "onHudUpdate");
    __publicField(this, "onEvent");
    __publicField(this, "difficulty");
    __publicField(this, "musicEnabled", true);
    __publicField(this, "audio");
    __publicField(this, "isSoftwareGl");
    __publicField(this, "renderer");
    __publicField(this, "scene");
    __publicField(this, "camera");
    __publicField(this, "composer", null);
    __publicField(this, "bloomPass", null);
    __publicField(this, "envRT", null);
    __publicField(this, "frameId", 0);
    __publicField(this, "disposed", false);
    __publicField(this, "contextLost", false);
    __publicField(this, "externalPaused", false);
    __publicField(this, "frozenDrawn", false);
    __publicField(this, "resizeObserver", null);
    __publicField(this, "clock", new THREE.Clock());
    __publicField(this, "hudEmitTimer", 0);
    // Environment groups
    __publicField(this, "gridMesh");
    __publicField(this, "gridMat");
    __publicField(this, "sunMesh");
    __publicField(this, "sunMat");
    __publicField(this, "stars");
    __publicField(this, "sceneryGroup", new THREE.Group());
    __publicField(this, "sceneryProps", []);
    __publicField(this, "boostRings", []);
    __publicField(this, "hearts", []);
    __publicField(this, "heartsSpawned", 0);
    __publicField(this, "heartsCollected", 0);
    __publicField(this, "stageStart", { score: 0, kills: 0, shots: 0, hits: 0 });
    __publicField(this, "padPrev", []);
    __publicField(this, "padMove", null);
    __publicField(this, "padFire", false);
    __publicField(this, "padRepeat", 0);
    // Player rig
    __publicField(this, "playerGroup");
    __publicField(this, "playerThrusters", []);
    __publicField(this, "playerShieldBubble");
    __publicField(this, "playerPos", new THREE.Vector3(0, 0, 0));
    __publicField(this, "playerTargetPos", new THREE.Vector3(0, 0, 0));
    __publicField(this, "playerVel", new THREE.Vector2(0, 0));
    __publicField(this, "barrelRollTimer", 0);
    __publicField(this, "barrelRollCooldown", 0);
    __publicField(this, "invulnTimer", 0);
    // Aim & Controls
    __publicField(this, "keys", {});
    __publicField(this, "reticleNorm", new THREE.Vector2(0.5, 0.44));
    __publicField(this, "firingPrimary", false);
    __publicField(this, "lockingActive", false);
    __publicField(this, "primaryCooldown", 0);
    __publicField(this, "lockedEnemyIds", []);
    __publicField(this, "bossLockedCount", 0);
    // Entities
    __publicField(this, "nextEntityId", 1);
    __publicField(this, "playerBolts", []);
    __publicField(this, "enemyBolts", []);
    __publicField(this, "enemies", []);
    __publicField(this, "boss", null);
    __publicField(this, "shockwaves", []);
    // Instanced explosion shards
    __publicField(this, "shardCapacity", 560);
    __publicField(this, "shardMesh");
    __publicField(this, "shards", []);
    // Shared geometries & materials for projectiles
    __publicField(this, "boltGeo", new THREE.BoxGeometry(0.18, 0.18, 2.4));
    __publicField(this, "homingBoltGeo", new THREE.OctahedronGeometry(0.32, 0));
    __publicField(this, "enemyBoltGeo", new THREE.OctahedronGeometry(0.42, 0));
    __publicField(this, "enemyBoltHaloGeo", new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.76, 0)));
    __publicField(this, "shockGeo", new THREE.RingGeometry(0.82, 1, 28));
    __publicField(this, "boltMatPrimary", new THREE.MeshBasicMaterial({ color: 61695 }));
    __publicField(this, "boltMatHoming", new THREE.MeshBasicMaterial({ color: 16765286 }));
    __publicField(this, "enemyBoltMat", new THREE.MeshBasicMaterial({ color: 16774064 }));
    __publicField(this, "enemyBoltHaloMat", new THREE.LineBasicMaterial({ color: 16722490 }));
    __publicField(this, "enemyMissileGeo", (() => {
      const geo = new THREE.ConeGeometry(0.36, 1.9, 5);
      geo.rotateX(-Math.PI / 2);
      return geo;
    })());
    __publicField(this, "enemyMissileMat", new THREE.MeshBasicMaterial({ color: 16749109 }));
    __publicField(this, "mortarGeo", new THREE.IcosahedronGeometry(0.95, 0));
    __publicField(this, "mortarMat", new THREE.MeshBasicMaterial({
      color: 16755200,
      wireframe: true
    }));
    // Game state
    __publicField(this, "phase", "title");
    __publicField(this, "stageIndex", 0);
    __publicField(this, "stageConfig", STAGES[0]);
    __publicField(this, "stageTime", 0);
    __publicField(this, "scrollZ", 0);
    __publicField(this, "waveSpawnTimer", 0);
    __publicField(this, "ringSpawnTimer", 6);
    __publicField(this, "fovSurge", 0);
    __publicField(this, "shakeIntensity", 0);
    __publicField(this, "damageFlash", 0);
    __publicField(this, "stageWarning", null);
    __publicField(this, "warningTimer", 0);
    __publicField(this, "bossDyingTimer", 0);
    __publicField(this, "bossChainTimer", 0);
    __publicField(this, "bossFinalBurstDone", false);
    __publicField(this, "bossDeathPos", new THREE.Vector3());
    __publicField(this, "score", 0);
    __publicField(this, "highScore", 0);
    __publicField(this, "combo", 1);
    __publicField(this, "comboTimer", 0);
    __publicField(this, "shield", 100);
    __publicField(this, "maxShield", 100);
    __publicField(this, "energy", 100);
    __publicField(this, "enemiesDestroyed", 0);
    __publicField(this, "accuracyShots", 0);
    __publicField(this, "accuracyHits", 0);
    __publicField(this, "handleCanvasFocus", () => {
      this.container.focus({ preventScroll: true });
    });
    __publicField(this, "handleResize", () => {
      if (this.disposed) return;
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      if (width <= 0 || height <= 0) return;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
      if (this.composer) this.composer.setSize(width, height);
      if (this.bloomPass) this.bloomPass.resolution.set(width, height);
      this.frozenDrawn = false;
    });
    __publicField(this, "handleKeyDown", (e) => {
      if (this.externalPaused) return;
      if (GAME_KEY_CODES.has(e.code)) {
        e.stopPropagation();
        if (e.code !== "Escape" && e.code !== "KeyP") e.preventDefault();
      }
      if (this.phase !== "playing") {
        // Menus: in game pause, Esc / P still resume; everything else goes to the HUD menu.
        if (this.phase === "paused" && (e.code === "Escape" || e.code === "KeyP")) {
          this.togglePause();
          return;
        }
        const act = MENU_KEYS[e.code];
        if (act && !(e.repeat && (act === "ok" || act === "back" || act === "q"))) this.menu(act);
        return;
      }
      this.keys[e.code] = true;
      if (e.code === "Escape" || e.code === "KeyP") {
        if (this.phase === "playing" || this.phase === "paused") {
          this.togglePause();
        }
      } else if (e.code === "KeyE" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
        this.triggerBarrelRoll();
      } else if (e.code === "Space") {
        if (this.phase === "playing") {
          this.firingPrimary = true;
        }
      } else if (e.code === "KeyF" || e.code === "KeyQ") {
        if (this.phase === "playing") {
          this.lockingActive = true;
        }
      }
    });
    __publicField(this, "handleKeyUp", (e) => {
      this.keys[e.code] = false;
      if (e.code === "Space") {
        this.firingPrimary = false;
      } else if (e.code === "KeyF" || e.code === "KeyQ") {
        if (this.lockingActive) {
          this.lockingActive = false;
          this.releaseHomingVolley();
        }
      }
    });
    __publicField(this, "handlePointerMove", (e) => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.reticleNorm.x = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0.05, 0.95);
      this.reticleNorm.y = THREE.MathUtils.clamp((e.clientY - rect.top) / rect.height, 0.06, 0.92);
    });
    __publicField(this, "handlePointerDown", (e) => {
      this.container.focus({ preventScroll: true });
      if (this.externalPaused || this.phase !== "playing") return;
      this.audio.init();
      this.handlePointerMove(e);
      if (e.button === 0) {
        this.firingPrimary = true;
      } else if (e.button === 2) {
        this.lockingActive = true;
      }
    });
    __publicField(this, "handlePointerUp", (e) => {
      if (e.button === 0) {
        this.firingPrimary = false;
      } else if (e.button === 2) {
        if (this.lockingActive) {
          this.lockingActive = false;
          this.releaseHomingVolley();
        }
      }
    });
    __publicField(this, "handleBlur", () => {
      this.releaseInputs();
    });
    __publicField(this, "handleContextMenu", (e) => {
      e.preventDefault();
    });
    __publicField(this, "handleContextLost", (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    __publicField(this, "handleContextRestored", () => {
      this.contextLost = false;
    });
    __publicField(this, "tick", () => {
      if (this.disposed) return;
      const rawDelta = this.clock.getDelta();
      const dt = Math.min(rawDelta, 0.05);
      const elapsed = this.clock.getElapsedTime();
      if (!this.contextLost) {
        if (!this.externalPaused) {
          this.pollPad(dt);
          if (this.phase === "title" || this.phase === "story") {
            this.updateAttractMode(dt, elapsed);
          } else if (this.phase === "playing") {
            this.updatePlaying(dt, elapsed);
          } else if (this.phase === "stage_clear" || this.phase === "victory" || this.phase === "game_over") {
            this.updatePostMatch(dt, elapsed);
          }
        }
        // While paused (by the host or in game) nothing moves: draw one frame, then stop drawing so the GPU stays free for ComfyUI.
        const frozen = this.externalPaused || this.phase === "paused";
        if (!frozen || !this.frozenDrawn) {
          if (this.isSoftwareGl || !this.composer) {
            this.renderer.render(this.scene, this.camera);
          } else {
            this.composer.render();
          }
        }
        this.frozenDrawn = frozen;
      }
      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.04) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
      if (this.isSoftwareGl) {
        this.afterDraw(this.tick);
      } else {
        this.frameId = requestAnimationFrame(this.tick);
      }
    });
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onEvent = options.onEvent ?? (() => {
    });
    this.difficulty = options.difficulty ?? "normal";
    this.onMenu = options.onMenu ?? (() => {
    });
    this.say = options.say ?? ((kind, stageIndex) => kind === "boss" ? `WARNING: ${STAGES[stageIndex].bossName}` : kind === "destroyed" ? "TARGET DESTROYED" : `STAGE ${STAGES[stageIndex].number}: ${STAGES[stageIndex].name}`);
    this.musicEnabled = options.bgm !== false;
    this.audio = new RetroAudioEngine();
    this.audio.setMusicEnabled(this.musicEnabled);
    if (options.sound === false) this.audio.setMuted(true);
    this.maxShield = this.difficulty === "easy" ? 140 : this.difficulty === "hard" ? 80 : 100;
    this.shield = this.maxShield;
    try {
      const saved = localStorage.getItem(HIGH_SCORE_KEY);
      if (saved) this.highScore = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
    }
    this.isSoftwareGl = this.detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: "high-performance"
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(74, width / height, 0.2, 440);
    this.camera.position.set(0, 3.8, 13);
    this.camera.lookAt(0, 1.2, -30);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.55,
        // strength
        0.4,
        // radius
        0.58
        // threshold
      );
      this.composer.addPass(this.bloomPass);
    }
    this.setupLighting();
    this.setupEnvironment();
    this.setupPlayer();
    this.setupShardPool();
    this.applyStageTheme(0);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.bindEvents();
    this.emitHud();
    this.clock.start();
    this.tick();
  }
  detectSoftwareWebGL() {
    try {
      const probe = document.createElement("canvas");
      const gl = probe.getContext("webgl2") || probe.getContext("webgl");
      if (!gl) return true;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }
  setupLighting() {
    const hemi = new THREE.HemisphereLight(8255999, 1771059, 1.15);
    this.scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(16777215, 1.6);
    keyLight.position.set(16, 28, 18);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(16722565, 1.25);
    rimLight.position.set(-18, 10, -24);
    this.scene.add(rimLight);
  }
  setupEnvironment() {
    const gridGeo = new THREE.PlaneGeometry(480, 480, 1, 1);
    gridGeo.rotateX(-Math.PI / 2);
    this.gridMat = createNeonGridMaterial(16722565, 61695, 721954);
    this.gridMesh = new THREE.Mesh(gridGeo, this.gridMat);
    this.gridMesh.position.set(0, -10.5, -140);
    this.scene.add(this.gridMesh);
    const sunGeo = new THREE.PlaneGeometry(145, 145);
    this.sunMat = createRetroSunMaterial(16773222, 16731528, 9044180);
    this.sunMesh = new THREE.Mesh(sunGeo, this.sunMat);
    this.sunMesh.position.set(0, 28, -245);
    this.scene.add(this.sunMesh);
    const starCount = 650;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 280;
      starPositions[i * 3 + 1] = -8 + Math.random() * 115;
      starPositions[i * 3 + 2] = -Math.random() * 260;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 12515583,
      size: 0.75,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85
    });
    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);
    this.scene.add(this.sceneryGroup);
  }
  setupPlayer() {
    const { group, thrusters, shieldBubble } = createPlayerFighter();
    this.playerGroup = group;
    this.playerThrusters = thrusters;
    this.playerShieldBubble = shieldBubble;
    this.scene.add(this.playerGroup);
  }
  setupShardPool() {
    const shardGeo = new THREE.TetrahedronGeometry(0.56, 0);
    const shardMat = new THREE.MeshBasicMaterial({
      color: 16777215,
      wireframe: true
    });
    this.shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, this.shardCapacity);
    this.shardMesh.frustumCulled = false;
    this.shardMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(this.shardCapacity * 3),
      3
    );
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < this.shardCapacity; i++) {
      this.shards.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 1,
        color: new THREE.Color(61695)
      });
      this.shardMesh.setMatrixAt(i, _dummy.matrix);
      this.shardMesh.setColorAt(i, new THREE.Color(61695));
    }
    this.shardMesh.instanceMatrix.needsUpdate = true;
    if (this.shardMesh.instanceColor) {
      this.shardMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.shardMesh);
  }
  rebuildStageScenery() {
    for (const prop of this.sceneryProps) {
      this.sceneryGroup.remove(prop);
      prop.traverse((child) => {
        if (child.geometry) {
          child.geometry.dispose();
        }
        const mat = child.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    }
    this.sceneryProps = [];
    const cfg = this.stageConfig;
    const count = 26;
    const spacing = 11;
    for (let i = 0; i < count; i++) {
      const zPos = -i * spacing;
      if (cfg.environmentType === "canyon") {
        for (const side of [-1, 1]) {
          const height = 12 + (i * 7 + (side > 0 ? 3 : 0)) % 16;
          const width = 14 + i % 5 * 2.5;
          const peakGeo = new THREE.ConeGeometry(width, height, 4);
          const peak = createNeonPart(peakGeo, cfg.colors.terrainWire, {
            coreColor: 393746,
            edgeThreshold: 1,
            roughness: 0.7,
            metalness: 0.3
          });
          peak.position.set(side * (46 + i % 3 * 14), -10.5 + height * 0.45, zPos);
          peak.rotation.y = Math.PI / 4 + i * 0.25;
          this.sceneryGroup.add(peak);
          this.sceneryProps.push(peak);
        }
        if (i % 4 === 0) {
          const monoGeo = new THREE.OctahedronGeometry(3.2, 0);
          const mono = createNeonPart(monoGeo, cfg.colors.propWire, {
            coreColor: 329750
          });
          const side = i % 8 === 0 ? -1 : 1;
          mono.position.set(side * 34, 4.5 + i % 3 * 2.5, zPos);
          mono.userData.spinY = 0.8 * side;
          this.sceneryGroup.add(mono);
          this.sceneryProps.push(mono);
        }
      } else if (cfg.environmentType === "city") {
        for (const side of [-1, 1]) {
          const h = 22 + (i * 11 + (side > 0 ? 5 : 2)) % 30;
          const w = 8 + i % 3 * 2.5;
          const bldgGeo = new THREE.BoxGeometry(w, h, w);
          const bldg = createNeonPart(bldgGeo, cfg.colors.terrainWire, {
            coreColor: 263956,
            roughness: 0.35,
            metalness: 0.8
          });
          bldg.position.set(side * (42 + i % 2 * 14), -10.5 + h * 0.5, zPos);
          this.sceneryGroup.add(bldg);
          this.sceneryProps.push(bldg);
        }
        if (i % 3 === 0) {
          const archGroup = new THREE.Group();
          const pillarGeo = new THREE.BoxGeometry(1.4, 28, 1.4);
          const beamGeo = new THREE.BoxGeometry(60, 1.2, 1.6);
          const leftPillar = createNeonPart(pillarGeo, cfg.colors.propWire, {
            coreColor: 527388
          });
          leftPillar.position.set(-30, 3.5, 0);
          archGroup.add(leftPillar);
          const rightPillar = createNeonPart(pillarGeo, cfg.colors.propWire, {
            coreColor: 527388
          });
          rightPillar.position.set(30, 3.5, 0);
          archGroup.add(rightPillar);
          const topBeam = createNeonPart(beamGeo, cfg.colors.gridPrimary, {
            coreColor: 527388
          });
          topBeam.position.set(0, 17.2, 0);
          archGroup.add(topBeam);
          archGroup.position.set(0, 0, zPos);
          this.sceneryGroup.add(archGroup);
          this.sceneryProps.push(archGroup);
        }
      } else if (cfg.environmentType === "wasteland") {
        const side = i % 2 === 0 ? -1 : 1;
        if (i % 2 === 0) {
          const h = 8 + i * 13 % 22;
          const w = 7 + i % 4 * 3;
          const ruin = createNeonPart(new THREE.BoxGeometry(w, h, w * 1.4), cfg.colors.terrainWire, {
            coreColor: 0x2a1712,
            roughness: 0.8,
            metalness: 0.25
          });
          ruin.position.set(side * (34 + i % 4 * 12), GROUND_LEVEL + h / 2, zPos);
          ruin.rotation.y = i * 0.4;
          this.sceneryGroup.add(ruin);
          this.sceneryProps.push(ruin);
        }
        if (i % 3 === 0) {
          const derrick = createNeonPart(new THREE.ConeGeometry(3.6, 16, 4), cfg.colors.propWire, {
            coreColor: 0x24120f,
            edgeThreshold: 1
          });
          derrick.position.set(side * (26 + i % 3 * 9), GROUND_LEVEL + 8, zPos);
          derrick.rotation.y = Math.PI / 4;
          derrick.userData.spinY = 0.35 * side;
          this.sceneryGroup.add(derrick);
          this.sceneryProps.push(derrick);
        }
      } else if (cfg.environmentType === "jungle") {
        for (const side of [-1, 1]) {
          const h = 14 + (i * 9 + (side > 0 ? 4 : 0)) % 20;
          const x = side * (32 + i % 4 * 11);
          const trunk = createNeonPart(
            new THREE.CylinderGeometry(0.7, 1.15, h, 5),
            cfg.colors.terrainWire,
            { coreColor: 0x10241c, roughness: 0.8, metalness: 0.2 }
          );
          trunk.position.set(x, GROUND_LEVEL + h / 2, zPos);
          this.sceneryGroup.add(trunk);
          this.sceneryProps.push(trunk);
          const canopy = createNeonPart(
            new THREE.ConeGeometry(6 + i % 3 * 2, 10, 5),
            cfg.colors.propWire,
            { coreColor: 0x0d2a20, roughness: 0.9, metalness: 0.15 }
          );
          canopy.position.set(x, GROUND_LEVEL + h + 3.4, zPos);
          this.sceneryGroup.add(canopy);
          this.sceneryProps.push(canopy);
        }
        if (i % 4 === 0) {
          const step = createNeonPart(
            new THREE.BoxGeometry(18, 3.2, 18),
            cfg.colors.propWire,
            { coreColor: 0x142e25 }
          );
          step.position.set(i % 8 === 0 ? -22 : 22, GROUND_LEVEL + 1.6, zPos);
          this.sceneryGroup.add(step);
          this.sceneryProps.push(step);
          const shrine = createNeonPart(
            new THREE.BoxGeometry(9, 3.4, 9),
            cfg.colors.terrainWire,
            { coreColor: 0x1a362a }
          );
          shrine.position.set(i % 8 === 0 ? -22 : 22, GROUND_LEVEL + 4.9, zPos);
          this.sceneryGroup.add(shrine);
          this.sceneryProps.push(shrine);
        }
      } else if (cfg.environmentType === "range") {
        for (const side of [-1, 1]) {
          const x = side * (38 + i % 3 * 10);
          const silo = createNeonPart(
            new THREE.CylinderGeometry(2.4, 3, 14, 8),
            cfg.colors.terrainWire,
            { coreColor: 0x1a1c34, roughness: 0.55, metalness: 0.65 }
          );
          silo.position.set(x, GROUND_LEVEL + 7, zPos);
          this.sceneryGroup.add(silo);
          this.sceneryProps.push(silo);
          if (i % 2 === 0) {
            const dish = createNeonPart(
              new THREE.ConeGeometry(4.2, 1.4, 10),
              cfg.colors.propWire,
              { coreColor: 0x23264a, edgeThreshold: 1 }
            );
            dish.position.set(x, GROUND_LEVEL + 15.2, zPos);
            dish.rotation.x = -0.7;
            this.sceneryGroup.add(dish);
            this.sceneryProps.push(dish);
            const mast = createNeonPart(
              new THREE.BoxGeometry(0.7, 3.4, 0.7),
              cfg.colors.propWire,
              { coreColor: 0x23264a }
            );
            mast.position.set(x, GROUND_LEVEL + 13, zPos);
            this.sceneryGroup.add(mast);
            this.sceneryProps.push(mast);
          }
        }
      } else {
        const ribGeo = new THREE.TorusGeometry(38, 0.42, 4, 8);
        const rib = createNeonPart(
          ribGeo,
          i % 2 === 0 ? cfg.colors.terrainWire : cfg.colors.propWire,
          { coreColor: 133130 }
        );
        rib.position.set(0, 1.5, zPos);
        rib.rotation.z = Math.PI / 8 + i * 0.08;
        rib.userData.spinZ = i % 2 === 0 ? 0.18 : -0.18;
        this.sceneryGroup.add(rib);
        this.sceneryProps.push(rib);
      }
    }
  }
  applyStageTheme(stageId) {
    this.stageIndex = stageId;
    this.stageConfig = STAGES[stageId];
    const c = this.stageConfig.colors;
    this.scene.background = new THREE.Color(c.sky);
    this.scene.fog = new THREE.FogExp2(c.fog, 46e-4);
    this.gridMat.uniforms.uPrimaryColor.value.setHex(c.gridPrimary);
    this.gridMat.uniforms.uSecondaryColor.value.setHex(c.gridSecondary);
    this.gridMat.uniforms.uFogColor.value.setHex(c.fog);
    this.sunMat.uniforms.uTopColor.value.setHex(c.sunTop);
    this.sunMat.uniforms.uMidColor.value.setHex(c.sunMid);
    this.sunMat.uniforms.uBottomColor.value.setHex(c.sunBottom);
    this.boltMatPrimary.color.setHex(c.gridSecondary);
    this.rebuildStageScenery();
  }
  /** keepScore: continue after a game over (score and counters go back to the start of the stage). */
  startGame(stageId, keepScore = false) {
    this.audio.init();
    this.releaseInputs();
    this.clearCombatEntities();
    this.applyStageTheme(stageId);
    if (keepScore) {
      this.score = this.stageStart.score;
      this.enemiesDestroyed = this.stageStart.kills;
      this.accuracyShots = this.stageStart.shots;
      this.accuracyHits = this.stageStart.hits;
    } else if (stageId === 0 || this.phase === "game_over" || this.phase === "victory") {
      this.score = 0;
      this.enemiesDestroyed = 0;
      this.accuracyShots = 0;
      this.accuracyHits = 0;
    }
    this.stageStart = { score: this.score, kills: this.enemiesDestroyed, shots: this.accuracyShots, hits: this.accuracyHits };
    this.heartsSpawned = 0;
    this.heartsCollected = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.shield = this.maxShield;
    this.energy = 100;
    this.stageTime = 0;
    this.waveSpawnTimer = 1.1;
    this.ringSpawnTimer = 7.5;
    this.barrelRollTimer = 0;
    this.barrelRollCooldown = 0;
    this.invulnTimer = 0;
    this.damageFlash = 0;
    this.playerTargetPos.set(0, 0, 0);
    this.playerPos.set(0, 0, 0);
    this.lockedEnemyIds = [];
    this.bossLockedCount = 0;
    this.stageWarning = this.say("stage", stageId);
    this.warningTimer = 2.6;
    this.bossDyingTimer = 0;
    this.bossChainTimer = 0;
    this.bossFinalBurstDone = false;
    this.phase = "playing";
    if (this.musicEnabled) this.audio.startMusic(stageId);
    else this.audio.stopMusic();
    this.emitHud();
  }
  /** Pause menu: restart the sector with the score it started with. */
  restartStage() {
    if (this.phase !== "paused" && this.phase !== "playing") return;
    this.audio.resumeContext();
    this.startGame(this.stageIndex, true);
  }
  /** Give up (from the pause menu): end the run as a game over without the explosion. */
  giveUp() {
    if (this.phase !== "paused" && this.phase !== "playing") return;
    this.audio.resumeContext();
    this.releaseInputs();
    this.audio.stopMusic();
    this.phase = "game_over";
    this.emitHud();
  }
  /** Continue from the start of the stage after a game over. */
  continueStage() {
    if (this.phase !== "game_over") return;
    this.startGame(this.stageIndex, true);
  }
  /** Story / dialogue before a stage: the sector scrolls by in attract mode while the HUD shows the dialogue. */
  enterStory(stageId) {
    this.audio.init();
    this.releaseInputs();
    this.clearCombatEntities();
    this.applyStageTheme(stageId);
    this.stageWarning = null;
    this.phase = "story";
    if (this.musicEnabled) this.audio.startMusic(stageId);
    else this.audio.stopMusic();
    this.emitHud();
  }
  menu(action) {
    try {
      this.onMenu(action, this.phase);
    } catch (e) {
      console.error("[vector-horizon] onMenu failed", e);
    }
  }
  releaseInputs() {
    this.keys = {};
    this.firingPrimary = false;
    this.padFire = false;
    this.padMove = null;
    this.lockingActive = false;
  }
  /** Gamepad: stick / d-pad move, A fire, B hold lock-on, X / RB barrel roll, Start pause. Menus: d-pad + A / B. */
  pollPad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const p of pads) if (p && p.connected) { pad = p; break; }
    if (!pad) {
      this.padMove = null;
      this.padFire = false;
      this.padPrev = [];
      return;
    }
    const held = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
    const tapped = (i) => held(i) && !this.padPrev[i];
    const released = (i) => !held(i) && this.padPrev[i];
    const dead = (v) => (Math.abs(v) < 0.25 ? 0 : v);
    let x = dead(pad.axes[0] || 0) + (held(15) ? 1 : 0) - (held(14) ? 1 : 0);
    let y = dead(pad.axes[1] || 0) + (held(13) ? 1 : 0) - (held(12) ? 1 : 0);
    x = Math.max(-1, Math.min(1, x));
    y = Math.max(-1, Math.min(1, y));
    if (this.phase === "playing") {
      this.padMove = x || y ? { x, y: -y } : null;
      this.padFire = held(0) || held(7);
      if (tapped(1) || tapped(6)) this.lockingActive = true;
      if ((released(1) || released(6)) && this.lockingActive) {
        this.lockingActive = false;
        this.releaseHomingVolley();
      }
      if (tapped(2) || tapped(5) || tapped(4)) this.triggerBarrelRoll();
      if (tapped(9)) this.togglePause();
      const rx = dead(pad.axes[2] || 0);
      const ry = dead(pad.axes[3] || 0);
      if (rx || ry) {
        this.reticleNorm.x = THREE.MathUtils.clamp(this.reticleNorm.x + rx * dt * 0.7, 0.05, 0.95);
        this.reticleNorm.y = THREE.MathUtils.clamp(this.reticleNorm.y + ry * dt * 0.7, 0.06, 0.92);
      }
    } else {
      this.padMove = null;
      this.padFire = false;
      this.padRepeat = Math.max(0, this.padRepeat - dt);
      const dir = Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : x < 0 ? "left" : null) : (y > 0 ? "down" : y < 0 ? "up" : null);
      if (dir && this.padRepeat <= 0) {
        this.padRepeat = 0.22;
        this.menu(dir);
      } else if (!dir) {
        this.padRepeat = 0;
      }
      if (tapped(0)) this.menu("ok");
      if (tapped(1)) this.menu("back");
      if (tapped(9)) {
        if (this.phase === "paused") this.togglePause();
        else this.menu("ok");
      }
    }
    this.padPrev = pad.buttons.map((b) => b.pressed);
  }
  spawnHeart() {
    const mesh = createHeart();
    mesh.position.set(
      THREE.MathUtils.randFloat(-13, 13),
      THREE.MathUtils.randFloat(-2, 5),
      -175
    );
    mesh.scale.setScalar(1.25);
    this.scene.add(mesh);
    this.hearts.push({ mesh });
    this.heartsSpawned++;
  }
  updateHearts(dt, speed, elapsed) {
    if (!this.boss && this.bossDyingTimer <= 0 && this.heartsSpawned < HEARTS_PER_STAGE &&
      this.stageTime >= this.stageConfig.durationSeconds * HEART_AT[this.heartsSpawned]) {
      this.spawnHeart();
    }
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.mesh.position.z += speed * 0.9 * dt;
      h.mesh.rotation.y = elapsed * 2.4;
      if (Math.abs(h.mesh.position.z - this.playerPos.z) < 3.2) {
        const dx = h.mesh.position.x - this.playerPos.x;
        const dy = h.mesh.position.y - this.playerPos.y;
        if (Math.hypot(dx, dy) < 4.4) {
          this.heartsCollected++;
          this.addScore(500);
          this.audio.playHeart();
          this.spawnShockwave(h.mesh.position, 16729530, 9);
          this.removeOwned(h.mesh);
          this.hearts.splice(i, 1);
          continue;
        }
      }
      if (h.mesh.position.z > 18) {
        this.removeOwned(h.mesh);
        this.hearts.splice(i, 1);
      }
    }
  }
  nextStage() {
    const next = this.stageIndex + 1;
    if (next < STAGES.length) {
      this.startGame(next);
    }
  }
  togglePause() {
    if (this.externalPaused) return;
    if (this.phase === "playing") {
      this.phase = "paused";
      this.firingPrimary = false;
      this.lockingActive = false;
      this.audio.suspend();
      this.emitHud();
    } else if (this.phase === "paused") {
      this.phase = "playing";
      this.clock.getDelta();
      this.audio.resumeContext();
      this.emitHud();
    }
  }
  /** Freeze the game while the host (Workflow Studio) has the tab hidden. */
  pause() {
    if (this.externalPaused) return;
    this.externalPaused = true;
    this.firingPrimary = false;
    this.lockingActive = false;
    this.audio.suspend();
    this.emitHud();
  }
  /** Undo pause() without changing an in-game pause. */
  resume() {
    if (!this.externalPaused) return;
    this.externalPaused = false;
    this.clock.getDelta();
    if (this.phase !== "paused") this.audio.resumeContext();
    this.emitHud();
  }
  returnToTitle() {
    this.releaseInputs();
    this.clearCombatEntities();
    this.phase = "title";
    this.audio.stopMusic();
    this.firingPrimary = false;
    this.lockingActive = false;
    this.stageWarning = null;
    this.emitHud();
  }
  restart() {
    this.clearCombatEntities();
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.shield = this.maxShield;
    this.energy = 100;
    this.enemiesDestroyed = 0;
    this.accuracyShots = 0;
    this.accuracyHits = 0;
    this.stageTime = 0;
    this.stageWarning = null;
    this.phase = "title";
    this.audio.stopMusic();
    this.firingPrimary = false;
    this.lockingActive = false;
    this.lockedEnemyIds = [];
    this.bossLockedCount = 0;
    this.applyStageTheme(0);
    this.emitHud();
  }
  previewStageOnTitle(stageId) {
    if (this.phase !== "title") return;
    this.applyStageTheme(stageId);
    this.emitHud();
  }
  setMuted(muted) {
    this.audio.setMuted(muted);
  }
  triggerBarrelRoll() {
    if (this.phase !== "playing") return;
    if (this.barrelRollCooldown > 0 || this.barrelRollTimer > 0) return;
    this.barrelRollTimer = 0.55;
    this.barrelRollCooldown = 1.65;
    this.invulnTimer = Math.max(this.invulnTimer, 0.65);
    this.fovSurge = 0.85;
    this.audio.playBarrelRoll();
  }
  clearCombatEntities() {
    for (const b of this.playerBolts) this.scene.remove(b.mesh);
    this.playerBolts = [];
    for (const eb of this.enemyBolts) this.scene.remove(eb.mesh);
    this.enemyBolts = [];
    for (const e of this.enemies) this.removeOwned(e.mesh);
    this.enemies = [];
    for (const r of this.boostRings) this.removeOwned(r.mesh);
    this.boostRings = [];
    for (const h of this.hearts) this.removeOwned(h.mesh);
    this.hearts = [];
    if (this.boss) {
      this.removeOwned(this.boss.mesh);
      this.boss = null;
    }
    this.bossDyingTimer = 0;
    this.bossFinalBurstDone = false;
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      sw.mesh.material.dispose();
    }
    this.shockwaves = [];
  }
  removeOwned(mesh) {
    this.scene.remove(mesh);
    disposeTree(mesh);
  }
  bindEvents() {
    this.container.addEventListener("keydown", this.handleKeyDown);
    this.container.addEventListener("keyup", this.handleKeyUp);
    this.container.addEventListener("blur", this.handleBlur);
    window.addEventListener("blur", this.handleBlur);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    } else {
      window.addEventListener("resize", this.handleResize);
    }
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointermove", this.handlePointerMove);
    canvas.addEventListener("pointerdown", this.handlePointerDown);
    canvas.addEventListener("pointerdown", this.handleCanvasFocus);
    window.addEventListener("pointerup", this.handlePointerUp);
    canvas.addEventListener("contextmenu", this.handleContextMenu);
    canvas.addEventListener("webglcontextlost", this.handleContextLost);
    canvas.addEventListener("webglcontextrestored", this.handleContextRestored);
  }
  afterDraw(cb) {
    const gl = this.renderer.getContext();
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }
  updateAttractMode(dt, elapsed) {
    const speed = this.stageConfig.baseSpeed * 0.65;
    this.scrollEnvironment(dt, elapsed, speed);
    this.playerTargetPos.x = Math.sin(elapsed * 0.85) * 6.5;
    this.playerTargetPos.y = 0.5 + Math.cos(elapsed * 1.15) * 2.2;
    this.playerPos.x = THREE.MathUtils.damp(this.playerPos.x, this.playerTargetPos.x, 4, dt);
    this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, this.playerTargetPos.y, 4, dt);
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.z = THREE.MathUtils.damp(
      this.playerGroup.rotation.z,
      (this.playerPos.x - this.playerTargetPos.x) * 0.14,
      6,
      dt
    );
    this.playerGroup.rotation.x = THREE.MathUtils.damp(
      this.playerGroup.rotation.x,
      (this.playerTargetPos.y - this.playerPos.y) * 0.08,
      6,
      dt
    );
    this.animateThrusters(elapsed, 1);
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.playerPos.x * 0.45, 4, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 3.8 + this.playerPos.y * 0.35, 4, dt);
    this.camera.lookAt(this.playerPos.x * 0.5, 1, -45);
    this.updateShards(dt);
  }
  updatePostMatch(dt, elapsed) {
    this.scrollEnvironment(dt, elapsed, this.stageConfig.baseSpeed * 0.4);
    this.updateShards(dt);
    this.updateShockwaves(dt);
    this.animateThrusters(elapsed, 0.8);
  }
  updatePlaying(dt, elapsed) {
    const cfg = this.stageConfig;
    const speed = cfg.baseSpeed * (1 + this.fovSurge * 0.35);
    this.scrollEnvironment(dt, elapsed, speed);
    if (this.warningTimer > 0) {
      this.warningTimer -= dt;
      if (this.warningTimer <= 0) this.stageWarning = null;
    }
    if (this.combo > 1) {
      this.comboTimer -= dt * 0.22;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);
    this.fovSurge = Math.max(0, this.fovSurge - dt * 1.4);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.5);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.barrelRollCooldown = Math.max(0, this.barrelRollCooldown - dt);
    this.energy = Math.min(100, this.energy + dt * 12);
    let moveX = 0;
    let moveY = 0;
    if (this.keys["KeyA"] || this.keys["ArrowLeft"]) moveX -= 1;
    if (this.keys["KeyD"] || this.keys["ArrowRight"]) moveX += 1;
    if (this.keys["KeyW"] || this.keys["ArrowUp"]) moveY += 1;
    if (this.keys["KeyS"] || this.keys["ArrowDown"]) moveY -= 1;
    if (this.padMove) {
      moveX = THREE.MathUtils.clamp(moveX + this.padMove.x, -1, 1);
      moveY = THREE.MathUtils.clamp(moveY + this.padMove.y, -1, 1);
    }
    const moveSpeed = 31;
    this.playerTargetPos.x = THREE.MathUtils.clamp(
      this.playerTargetPos.x + moveX * moveSpeed * dt,
      -22,
      22
    );
    this.playerTargetPos.y = THREE.MathUtils.clamp(
      this.playerTargetPos.y + moveY * moveSpeed * 0.78 * dt,
      -6.6,
      9.4
    );
    const prevX = this.playerPos.x;
    const prevY = this.playerPos.y;
    this.playerPos.x = THREE.MathUtils.damp(this.playerPos.x, this.playerTargetPos.x, 11, dt);
    this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, this.playerTargetPos.y, 11, dt);
    this.playerVel.set((this.playerPos.x - prevX) / Math.max(dt, 1e-3), (this.playerPos.y - prevY) / Math.max(dt, 1e-3));
    this.playerGroup.position.copy(this.playerPos);
    if (this.barrelRollTimer > 0) {
      this.barrelRollTimer = Math.max(0, this.barrelRollTimer - dt);
      const rollProgress = 1 - this.barrelRollTimer / 0.55;
      this.playerGroup.rotation.z = rollProgress * Math.PI * 2;
      this.playerShieldBubble.material.opacity = 0.65;
      this.playerShieldBubble.rotation.y += dt * 5;
    } else {
      const targetBank = THREE.MathUtils.clamp(-this.playerVel.x * 0.025, -0.58, 0.58);
      const targetPitch = THREE.MathUtils.clamp(this.playerVel.y * 0.022, -0.32, 0.32);
      this.playerGroup.rotation.z = THREE.MathUtils.damp(this.playerGroup.rotation.z, targetBank, 9, dt);
      this.playerGroup.rotation.x = THREE.MathUtils.damp(this.playerGroup.rotation.x, targetPitch, 9, dt);
      const shieldOpacity = this.invulnTimer > 0 ? 0.45 * Math.abs(Math.sin(elapsed * 22)) : 0;
      this.playerShieldBubble.material.opacity = shieldOpacity;
    }
    const aimYaw = (0.5 - this.reticleNorm.x) * 0.24;
    this.playerGroup.rotation.y = THREE.MathUtils.damp(this.playerGroup.rotation.y, aimYaw, 8, dt);
    this.animateThrusters(elapsed, 1 + this.fovSurge * 0.7);
    const targetCamX = this.playerPos.x * 0.68;
    const targetCamY = 3.5 + this.playerPos.y * 0.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 7, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 7, dt);
    if (this.shakeIntensity > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * 0.9;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.9;
    }
    const targetFov = 74 + this.fovSurge * 10;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.playerPos.x * 0.55, this.playerPos.y * 0.42 + 0.6, -42);
    this.primaryCooldown = Math.max(0, this.primaryCooldown - dt);
    if ((this.firingPrimary || this.padFire) && this.primaryCooldown <= 0) {
      this.firePrimaryTwinBolts();
      this.primaryCooldown = 0.115;
    }
    if (this.lockingActive) {
      this.scanLockTargets();
    }
    if (this.bossDyingTimer > 0) {
      this.updateBossDyingSequence(dt);
    } else if (!this.boss) {
      this.stageTime += dt;
      if (this.stageTime >= cfg.durationSeconds) {
        this.spawnBoss();
      } else {
        this.waveSpawnTimer -= dt;
        if (this.waveSpawnTimer <= 0) {
          this.spawnEnemyWave();
          this.waveSpawnTimer = THREE.MathUtils.lerp(2.4, 1.45, this.stageTime / cfg.durationSeconds);
        }
      }
    }
    this.ringSpawnTimer -= dt;
    if (this.ringSpawnTimer <= 0 && !this.boss && this.bossDyingTimer <= 0) {
      this.spawnBoostRing();
      this.ringSpawnTimer = 9.5;
    }
    this.updateBoostRings(dt, speed);
    this.updateHearts(dt, speed, elapsed);
    this.updatePlayerBolts(dt);
    this.updateEnemies(dt, elapsed);
    if (this.bossDyingTimer <= 0) {
      this.updateBoss(dt, elapsed);
    }
    this.updateEnemyBolts(dt);
    this.updateShards(dt);
    this.updateShockwaves(dt);
  }
  scrollEnvironment(dt, elapsed, speed) {
    this.scrollZ += speed * dt;
    this.gridMat.uniforms.uTime.value = elapsed;
    this.gridMat.uniforms.uScrollZ.value = this.scrollZ;
    this.sunMat.uniforms.uTime.value = elapsed;
    this.sunMesh.position.y = 28 + Math.sin(elapsed * 0.6) * 1.4;
    const totalLength = 26 * 11;
    for (const prop of this.sceneryProps) {
      prop.position.z += speed * dt;
      if (prop.userData.spinY) prop.rotation.y += prop.userData.spinY * dt;
      if (prop.userData.spinZ) prop.rotation.z += prop.userData.spinZ * dt;
      if (prop.position.z > 24) {
        prop.position.z -= totalLength;
      }
    }
    const starPos = this.stars.geometry.attributes.position;
    for (let i = 0; i < starPos.count; i++) {
      let z = starPos.getZ(i) + speed * 0.65 * dt;
      if (z > 15) z -= 265;
      starPos.setZ(i, z);
    }
    starPos.needsUpdate = true;
  }
  animateThrusters(elapsed, thrustBoost) {
    const pulse = (0.85 + Math.sin(elapsed * 38) * 0.2) * thrustBoost;
    for (const t of this.playerThrusters) {
      t.scale.set(1, 1, pulse);
    }
  }
  getAimWorldPoint(targetZ = -95) {
    const ndcX = this.reticleNorm.x * 2 - 1;
    const ndcY = -(this.reticleNorm.y * 2 - 1);
    _vec3A.set(ndcX, ndcY, 0.5).unproject(this.camera);
    _vec3B.copy(_vec3A).sub(this.camera.position).normalize();
    const dist = (targetZ - this.camera.position.z) / (_vec3B.z || -1e-3);
    return _vec3C.copy(this.camera.position).addScaledVector(_vec3B, dist);
  }
  firePrimaryTwinBolts() {
    const aimPoint = this.getAimWorldPoint(-95);
    const boltSpeed = 195;
    for (const side of [-1, 1]) {
      const origin = new THREE.Vector3(
        this.playerPos.x + side * 2.45,
        this.playerPos.y - 0.15,
        this.playerPos.z - 1.2
      );
      const dir = aimPoint.clone().sub(origin).normalize();
      const mesh = new THREE.Mesh(this.boltGeo, this.boltMatPrimary);
      mesh.position.copy(origin);
      mesh.lookAt(origin.clone().add(dir));
      this.scene.add(mesh);
      this.playerBolts.push({
        mesh,
        velocity: dir.multiplyScalar(boltSpeed),
        homingTarget: null,
        homingBoss: false,
        isHoming: false,
        life: 1.5,
        damage: 1
      });
      this.accuracyShots++;
    }
    this.audio.playLaser();
  }
  scanLockTargets() {
    const totalLocks = this.lockedEnemyIds.length + this.bossLockedCount;
    if (totalLocks >= 6) return;
    for (const enemy of this.enemies) {
      if (this.lockedEnemyIds.includes(enemy.id)) continue;
      if (enemy.mesh.position.z > -4 || enemy.mesh.position.z < -150) continue;
      _projVec.copy(enemy.mesh.position).project(this.camera);
      const sx = (_projVec.x + 1) * 0.5;
      const sy = (-_projVec.y + 1) * 0.5;
      const dist = Math.hypot(sx - this.reticleNorm.x, sy - this.reticleNorm.y);
      if (dist < 0.115) {
        this.lockedEnemyIds.push(enemy.id);
        this.audio.playLockPing(this.lockedEnemyIds.length + this.bossLockedCount);
        if (this.lockedEnemyIds.length + this.bossLockedCount >= 6) return;
      }
    }
    if (this.boss && !this.boss.entering && this.bossLockedCount < 4) {
      _projVec.copy(this.boss.mesh.position).project(this.camera);
      const sx = (_projVec.x + 1) * 0.5;
      const sy = (-_projVec.y + 1) * 0.5;
      const dist = Math.hypot(sx - this.reticleNorm.x, sy - this.reticleNorm.y);
      if (dist < 0.16 && this.energy >= 10) {
        if (Math.random() < 0.18) {
          this.bossLockedCount++;
          this.audio.playLockPing(this.lockedEnemyIds.length + this.bossLockedCount);
        }
      }
    }
  }
  releaseHomingVolley() {
    const total = this.lockedEnemyIds.length + this.bossLockedCount;
    if (total === 0) return;
    const cost = Math.min(this.energy, total * 8);
    this.energy = Math.max(0, this.energy - cost);
    let index = 0;
    for (const eid of this.lockedEnemyIds) {
      const target = this.enemies.find((e) => e.id === eid) ?? null;
      if (!target) continue;
      this.spawnHomingBolt(target, false, index++);
    }
    for (let i = 0; i < this.bossLockedCount; i++) {
      this.spawnHomingBolt(null, true, index++);
    }
    this.lockedEnemyIds = [];
    this.bossLockedCount = 0;
    this.audio.playHomingVolley();
  }
  spawnHomingBolt(target, homingBoss, spreadIndex) {
    const side = spreadIndex % 2 === 0 ? -1 : 1;
    const origin = new THREE.Vector3(
      this.playerPos.x + side * 1.4,
      this.playerPos.y + 0.5,
      this.playerPos.z - 0.5
    );
    const mesh = new THREE.Mesh(this.homingBoltGeo, this.boltMatHoming);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    const initialVel = new THREE.Vector3(
      side * (18 + spreadIndex * 4),
      14 + spreadIndex % 3 * 5,
      -55
    );
    this.playerBolts.push({
      mesh,
      velocity: initialVel,
      homingTarget: target,
      homingBoss,
      isHoming: true,
      life: 2.5,
      damage: 3
    });
    this.accuracyShots++;
  }
  spawnEnemyWave() {
    const c = this.stageConfig.colors;
    const cfg = this.stageConfig;
    const progress = this.stageTime / cfg.durationSeconds;
    if (cfg.groundFocus && Math.random() < cfg.groundFocus) {
      this.spawnGroundWave();
      return;
    }
    const roll = Math.random();
    if (roll < 0.42) {
      const cx = THREE.MathUtils.randFloat(-13, 13);
      const cy = THREE.MathUtils.randFloat(-2, 6);
      for (let i = -1; i <= 1; i++) {
        const mesh = createEnemyMesh("dart", c.enemyPrimary, c.enemyAccent);
        mesh.position.set(cx + i * 5.2, cy + Math.abs(i) * 1.4, -175 - Math.abs(i) * 8);
        this.scene.add(mesh);
        this.enemies.push({
          id: this.nextEntityId++,
          type: "dart",
          mesh,
          hp: 2 + this.stageIndex,
          maxHp: 2 + this.stageIndex,
          radius: 2.1,
          scoreValue: 150,
          velocity: new THREE.Vector3(0, 0, 38 + this.stageIndex * 5),
          baseX: mesh.position.x,
          baseY: mesh.position.y,
          phaseOffset: i * 1.1 + Math.random(),
          fireCooldown: 1.4 + Math.random() * 1.2,
          hitFlash: 0
        });
      }
    } else if (roll < 0.72) {
      for (const side of [-1, 1]) {
        const mesh = createEnemyMesh("prism", c.enemyAccent, c.enemyPrimary);
        const px = side * THREE.MathUtils.randFloat(6.5, 16.5);
        const py = THREE.MathUtils.randFloat(-2.5, 6);
        mesh.position.set(px, py, -180);
        this.scene.add(mesh);
        this.enemies.push({
          id: this.nextEntityId++,
          type: "prism",
          mesh,
          hp: 4 + this.stageIndex * 2,
          maxHp: 4 + this.stageIndex * 2,
          radius: 2.5,
          scoreValue: 260,
          velocity: new THREE.Vector3(0, 0, 29 + this.stageIndex * 4),
          baseX: px,
          baseY: py,
          phaseOffset: side * 1.5,
          fireCooldown: 1.2 + Math.random(),
          hitFlash: 0
        });
      }
    } else if (roll < 0.9 && progress > 0.2) {
      const mesh = createEnemyMesh("carrier", c.enemyPrimary, c.enemyAccent);
      const px = THREE.MathUtils.randFloat(-14, 14);
      const py = THREE.MathUtils.randFloat(0, 5.5);
      mesh.position.set(px, py, -185);
      this.scene.add(mesh);
      this.enemies.push({
        id: this.nextEntityId++,
        type: "carrier",
        mesh,
        hp: 9 + this.stageIndex * 3,
        maxHp: 9 + this.stageIndex * 3,
        radius: 3.6,
        scoreValue: 500,
        velocity: new THREE.Vector3(0, 0, 22 + this.stageIndex * 3),
        baseX: px,
        baseY: py,
        phaseOffset: Math.random() * Math.PI,
        fireCooldown: 1.1,
        hitFlash: 0
      });
    } else {
      for (let i = 0; i < 3; i++) {
        const mesh = createEnemyMesh("mine", 16711765, 16765286);
        const px = THREE.MathUtils.randFloat(-16, 16);
        const py = THREE.MathUtils.randFloat(-4, 6.5);
        mesh.position.set(px, py, -170 - i * 12);
        this.scene.add(mesh);
        this.enemies.push({
          id: this.nextEntityId++,
          type: "mine",
          mesh,
          hp: 2,
          maxHp: 2,
          radius: 2,
          scoreValue: 180,
          velocity: new THREE.Vector3(0, 0, 44),
          baseX: px,
          baseY: py,
          phaseOffset: i,
          fireCooldown: 99,
          hitFlash: 0
        });
      }
    }
  }
  spawnGroundWave() {
    const progress = this.stageTime / this.stageConfig.durationSeconds;
    const zBase = -178 - Math.random() * 16;
    const roll = Math.random();
    if (roll < 0.4) {
      const count = 2 + (progress > 0.45 ? 1 : 0);
      const center = THREE.MathUtils.randFloat(-9, 9);
      for (let i = 0; i < count; i++) {
        this.spawnGroundEnemy(
          "tank",
          THREE.MathUtils.clamp(center + (i - (count - 1) / 2) * 8, -19, 19),
          zBase - i * 13
        );
      }
    } else if (roll < 0.74) {
      for (const side of [-1, 1]) {
        this.spawnGroundEnemy(
          "walker",
          side * THREE.MathUtils.randFloat(8, 16),
          zBase - (side > 0 ? 14 : 0)
        );
      }
    } else {
      for (const side of [-1, 1]) {
        this.spawnGroundEnemy(
          "missilepod",
          side * THREE.MathUtils.randFloat(6, 13),
          zBase - (side > 0 ? 16 : 0)
        );
      }
      if (progress > 0.5) {
        this.spawnGroundEnemy("tank", THREE.MathUtils.randFloat(-12, 12), zBase - 28);
      }
    }
  }
  spawnGroundEnemy(type, x, z) {
    const c = this.stageConfig.colors;
    const mesh = createEnemyMesh(type, c.enemyPrimary, c.enemyAccent);
    const rootY = type === "tank" ? GROUND_LEVEL - 0.15 : type === "walker" ? GROUND_LEVEL + 1.46 : GROUND_LEVEL;
    mesh.position.set(x, rootY, z);
    this.scene.add(mesh);
    const stats = type === "tank" ? { hp: 8, radius: 3.4, score: 420, speed: 20 } : type === "walker" ? { hp: 6, radius: 3.2, score: 560, speed: 24 } : { hp: 7, radius: 2.9, score: 380, speed: 17 };
    const hp = stats.hp + this.stageIndex * 2;
    this.enemies.push({
      id: this.nextEntityId++,
      type,
      mesh,
      hp,
      maxHp: hp,
      radius: stats.radius,
      scoreValue: stats.score,
      velocity: new THREE.Vector3(0, 0, stats.speed + this.stageIndex * 2),
      baseX: x,
      baseY: rootY,
      phaseOffset: Math.random() * Math.PI * 2,
      fireCooldown: 1 + Math.random() * 1.4,
      hitFlash: 0,
      baseScale: type === "tank" ? 1.12 : type === "walker" ? 1.08 : 1.1,
      ground: true
    });
  }
  spawnBoostRing() {
    const ring = createBoostRing(this.stageConfig.colors.gridSecondary);
    ring.position.set(
      THREE.MathUtils.randFloat(-14.5, 14.5),
      THREE.MathUtils.randFloat(-2.5, 5.5),
      -175
    );
    this.scene.add(ring);
    this.boostRings.push({ mesh: ring, collected: false });
  }
  spawnBoss() {
    const c = this.stageConfig.colors;
    const type = this.stageConfig.bossType;
    const mesh = createBossMesh(type, c.enemyPrimary, c.enemyAccent);
    const baseY = type === "goliath" ? GROUND_LEVEL - 0.16 : type === "arachne" ? GROUND_LEVEL + 4.15 : 2.5;
    const baseZ = type === "goliath" ? -46 : type === "arachne" ? -50 : type === "skyfall" ? -52 : -58;
    const baseScale = type === "goliath" ? 1.25 : type === "arachne" ? 1.12 : 1;
    mesh.position.set(0, baseY, -185);
    mesh.scale.setScalar(baseScale);
    this.scene.add(mesh);
    const maxHp = 85 + this.stageIndex * 42;
    const radius = type === "goliath" ? 12 : type === "arachne" ? 10.5 : type === "skyfall" ? 10 : 8.5;
    this.boss = {
      mesh,
      type,
      baseY,
      baseZ,
      baseScale,
      hp: maxHp,
      maxHp,
      radius,
      fireTimer: 1.7,
      burstStep: 0,
      hitFlash: 0,
      entering: true
    };
    this.stageWarning = this.say("boss", this.stageIndex);
    this.warningTimer = 3.2;
    this.audio.playLockPing(5);
  }
  updateBoostRings(dt, speed) {
    for (let i = this.boostRings.length - 1; i >= 0; i--) {
      const r = this.boostRings[i];
      r.mesh.position.z += speed * 0.9 * dt;
      r.mesh.rotation.z += dt * 1.8;
      if (!r.collected && Math.abs(r.mesh.position.z - this.playerPos.z) < 3.2) {
        const dx = r.mesh.position.x - this.playerPos.x;
        const dy = r.mesh.position.y - this.playerPos.y;
        if (Math.hypot(dx, dy) < 5.6) {
          r.collected = true;
          this.fovSurge = 1;
          this.shield = Math.min(this.maxShield, this.shield + 14);
          this.energy = Math.min(100, this.energy + 25);
          this.addScore(350);
          this.audio.playRingBoost();
          this.spawnShockwave(r.mesh.position, this.stageConfig.colors.gridSecondary, 11);
        }
      }
      if (r.mesh.position.z > 18) {
        this.removeOwned(r.mesh);
        this.boostRings.splice(i, 1);
      }
    }
  }
  updatePlayerBolts(dt) {
    for (let i = this.playerBolts.length - 1; i >= 0; i--) {
      const b = this.playerBolts[i];
      b.life -= dt;
      if (b.isHoming) {
        let targetPos = null;
        if (b.homingBoss && this.boss) {
          targetPos = this.boss.mesh.position;
        } else if (b.homingTarget && this.enemies.includes(b.homingTarget)) {
          targetPos = b.homingTarget.mesh.position;
        }
        if (targetPos) {
          _vec3A.copy(targetPos).sub(b.mesh.position).normalize().multiplyScalar(155);
          b.velocity.lerp(_vec3A, Math.min(1, dt * 8.5));
        }
        b.mesh.rotation.x += dt * 10;
        b.mesh.rotation.y += dt * 10;
      }
      b.mesh.position.addScaledVector(b.velocity, dt);
      let hit = false;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (b.mesh.position.distanceTo(e.mesh.position) <= e.radius + 0.9) {
          hit = true;
          this.accuracyHits++;
          e.hp -= b.damage;
          e.hitFlash = 0.14;
          if (e.hp <= 0) {
            this.destroyEnemy(j);
          } else {
            this.audio.playHitTick();
            this.spawnExplosion(b.mesh.position, 16777215, 5, 14);
          }
          break;
        }
      }
      if (!hit && this.boss && !this.boss.entering && this.bossDyingTimer <= 0) {
        if (b.mesh.position.distanceTo(this.boss.mesh.position) <= this.boss.radius + 1) {
          hit = true;
          this.accuracyHits++;
          this.boss.hp -= b.damage;
          this.boss.hitFlash = 0.12;
          this.spawnExplosion(b.mesh.position, 16765286, 8, 22, 0.9);
          if (this.boss.hp <= 0) {
            this.defeatBoss();
          } else {
            this.audio.playHitTick();
          }
        }
      }
      if (hit || b.life <= 0 || b.mesh.position.z < -210) {
        this.scene.remove(b.mesh);
        this.playerBolts.splice(i, 1);
      }
    }
  }
  updateEnemies(dt, elapsed) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.mesh.position.addScaledVector(e.velocity, dt);
      if (e.type === "dart") {
        e.mesh.position.x = e.baseX + Math.sin(elapsed * 2.4 + e.phaseOffset) * 2.6;
        e.mesh.rotation.z = Math.cos(elapsed * 2.4 + e.phaseOffset) * 0.45;
      } else if (e.type === "prism") {
        e.mesh.position.y = e.baseY + Math.sin(elapsed * 2 + e.phaseOffset) * 2;
        const inner = e.mesh.getObjectByName("spinInner");
        const gA = e.mesh.getObjectByName("gyroA");
        const gB = e.mesh.getObjectByName("gyroB");
        if (inner) inner.rotation.y += dt * 2.4;
        if (gA) gA.rotation.x += dt * 3.1;
        if (gB) gB.rotation.y += dt * 2.7;
      } else if (e.type === "mine") {
        e.mesh.position.x = THREE.MathUtils.damp(e.mesh.position.x, this.playerPos.x, 0.85, dt);
        e.mesh.position.y = THREE.MathUtils.damp(e.mesh.position.y, this.playerPos.y, 0.85, dt);
        e.mesh.rotation.x += dt * 2.5;
        e.mesh.rotation.y += dt * 3.2;
      } else if (e.ground) {
        e.mesh.position.y = e.baseY + Math.sin(elapsed * 1.7 + e.phaseOffset) * 0.08;
        if (e.type === "tank") {
          const turret = e.mesh.getObjectByName("turret");
          if (turret) {
            turret.rotation.y = THREE.MathUtils.damp(
              turret.rotation.y,
              Math.atan2(
                this.playerPos.x - e.mesh.position.x,
                this.playerPos.z - e.mesh.position.z
              ),
              4.5,
              dt
            );
          }
        } else if (e.type === "walker") {
          const legPhase = elapsed * 4.2 + e.phaseOffset;
          for (let l = 0; l < 4; l++) {
            const leg = e.mesh.getObjectByName(`leg${l}`);
            if (leg) leg.rotation.x = Math.sin(legPhase + l * Math.PI / 2) * 0.26;
          }
        } else {
          const head = e.mesh.getObjectByName("podHead");
          if (head) {
            head.rotation.y = THREE.MathUtils.damp(
              head.rotation.y,
              Math.atan2(
                this.playerPos.x - e.mesh.position.x,
                this.playerPos.z - e.mesh.position.z
              ),
              3.6,
              dt
            );
          }
        }
      }
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        const scalePulse = 1 + e.hitFlash * 1.1;
        e.mesh.scale.setScalar((e.baseScale ?? 1) * scalePulse);
      } else {
        e.mesh.scale.setScalar(e.baseScale ?? 1);
      }
      e.fireCooldown -= dt;
      if (e.fireCooldown <= 0 && e.mesh.position.z < -22 && e.mesh.position.z > -145) {
        if (e.ground) {
          e.fireCooldown = this.fireGroundEnemy(e);
        } else {
          this.spawnEnemyBolt(e.mesh.position, 62 + this.stageIndex * 8);
          e.fireCooldown = e.type === "carrier" ? 1.15 : 2.1;
        }
      }
      if (Math.abs(e.mesh.position.z - this.playerPos.z) < 2.6) {
        if (e.mesh.position.distanceTo(this.playerPos) < e.radius + 1.45) {
          this.damagePlayer(18);
          this.destroyEnemy(i);
          continue;
        }
      }
      if (e.mesh.position.z > 18) {
        this.removeOwned(e.mesh);
        this.enemies.splice(i, 1);
      }
    }
  }
  updateBoss(dt, elapsed) {
    const boss = this.boss;
    if (!boss) return;
    if (boss.entering) {
      boss.mesh.position.z = THREE.MathUtils.damp(boss.mesh.position.z, boss.baseZ, 2.2, dt);
      if (boss.mesh.position.z >= boss.baseZ - 2) {
        boss.entering = false;
      }
    } else {
      const hpRatio = boss.hp / boss.maxHp;
      const agility = hpRatio < 0.5 ? 1.45 : 0.95;
      if (boss.type === "goliath") {
        boss.mesh.position.x = THREE.MathUtils.damp(boss.mesh.position.x, Math.sin(elapsed * 0.34) * 11, 2.4, dt);
        boss.mesh.position.y = THREE.MathUtils.damp(boss.mesh.position.y, boss.baseY + Math.sin(elapsed * 1.5) * 0.22, 3, dt);
      } else if (boss.type === "arachne") {
        boss.mesh.position.x = THREE.MathUtils.damp(
          boss.mesh.position.x,
          Math.sin(elapsed * 0.85 * agility) * 17,
          3.4,
          dt
        );
        boss.mesh.position.y = THREE.MathUtils.damp(
          boss.mesh.position.y,
          boss.baseY + Math.abs(Math.sin(elapsed * 3.1)) * 1.3,
          6,
          dt
        );
      } else if (boss.type === "skyfall") {
        boss.mesh.position.x = THREE.MathUtils.damp(
          boss.mesh.position.x,
          Math.sin(elapsed * 0.62 * agility) * 13,
          2.6,
          dt
        );
        boss.mesh.position.y = THREE.MathUtils.damp(boss.mesh.position.y, 8 + Math.sin(elapsed * 0.85) * 2.2, 2.6, dt);
      } else if (boss.type === "sentinel") {
        boss.mesh.position.x = THREE.MathUtils.damp(
          boss.mesh.position.x,
          Math.sin(elapsed * 0.55 * agility) * 22,
          2.6,
          dt
        );
        boss.mesh.position.y = THREE.MathUtils.damp(
          boss.mesh.position.y,
          2.2 + Math.sin(elapsed * 1.25) * 2.4,
          2.8,
          dt
        );
      } else if (boss.type === "tesseract") {
        boss.mesh.position.x = THREE.MathUtils.damp(
          boss.mesh.position.x,
          Math.cos(elapsed * 0.7 * agility) * 13,
          2.8,
          dt
        );
        boss.mesh.position.y = THREE.MathUtils.damp(
          boss.mesh.position.y,
          3 + Math.sin(elapsed * 0.9 * agility) * 5,
          2.8,
          dt
        );
      } else {
        boss.mesh.position.x = THREE.MathUtils.damp(
          boss.mesh.position.x,
          Math.sin(elapsed * 1.1 * agility) * 16.5,
          3.2,
          dt
        );
        boss.mesh.position.y = THREE.MathUtils.damp(
          boss.mesh.position.y,
          1.8 + Math.cos(elapsed * 1.6 * agility) * 3.8,
          3.2,
          dt
        );
      }
      this.updateBossAttack(boss, dt, elapsed, hpRatio);
    }
    const type = boss.type;
    const ringA = boss.mesh.getObjectByName("bossRingA");
    const ringB = boss.mesh.getObjectByName("bossRingB");
    const eye = boss.mesh.getObjectByName("bossEye");
    const core = boss.mesh.getObjectByName("bossCore");
    if (type === "goliath") {
      if (ringA) {
        const yaw = Math.atan2(
          this.playerPos.x - boss.mesh.position.x,
          this.playerPos.z - boss.mesh.position.z
        );
        ringA.rotation.y = THREE.MathUtils.damp(ringA.rotation.y, yaw, 2.2, dt);
      }
      if (ringB) ringB.rotation.y += dt * 1.5;
    } else if (type === "arachne") {
      const legPhase = elapsed * (boss.hp / boss.maxHp < 0.5 ? 7 : 5);
      for (let i = 0; i < 4; i++) {
        const leg = boss.mesh.getObjectByName(`leg${i}`);
        if (leg) leg.rotation.x = Math.sin(legPhase + i * Math.PI / 2) * 0.3;
      }
      if (ringA) {
        ringA.rotation.z += dt * 0.9;
        ringA.rotation.y += dt * 0.5;
      }
      if (ringB) ringB.rotation.z -= dt * 0.7;
    } else {
      if (ringA) {
        ringA.rotation.z += dt * 1.2;
        ringA.rotation.x += dt * 0.4;
      }
      if (ringB) {
        ringB.rotation.y -= dt * 1.4;
        ringB.rotation.z -= dt * 0.6;
      }
    }
    if (eye) {
      eye.rotation.y += dt * 2.5;
      eye.rotation.x += dt * 1.5;
    }
    if (core && type !== "sentinel") {
      core.rotation.y += dt * 0.8;
    }
    if (boss.hitFlash > 0) {
      boss.hitFlash -= dt;
      boss.mesh.scale.setScalar(boss.baseScale * (1 + boss.hitFlash * 0.45));
    } else {
      boss.mesh.scale.setScalar(boss.baseScale);
    }
  }
  updateBossAttack(boss, dt, elapsed, hpRatio) {
    boss.fireTimer -= dt;
    if (boss.fireTimer > 0) return;
    boss.burstStep++;
    const enraged = hpRatio < 0.5;
    const c = this.stageConfig.colors;
    const origin = boss.mesh.position.clone();
    if (boss.type === "sentinel") {
      origin.y += 1;
      const side = boss.burstStep % 2 === 0 ? -1 : 1;
      const wing = origin.clone();
      wing.x += side * 7.5;
      if (boss.burstStep % 4 === 0) {
        for (let i = -3; i <= 3; i++) {
          this.spawnEnemyBolt(wing, 72, i * 0.055, { damage: 12 });
        }
        boss.fireTimer = enraged ? 1 : 1.45;
      } else {
        for (let i = 0; i < 3; i++) {
          this.spawnEnemyBolt(wing, 82, (Math.random() - 0.5) * 0.09, { damage: 12 });
        }
        boss.fireTimer = enraged ? 0.55 : 0.82;
      }
    } else if (boss.type === "tesseract") {
      origin.z += 4;
      if (boss.burstStep % 3 === 0) {
        this.bossFireRadial(origin, enraged ? 14 : 10, 52, elapsed * 0.7, { damage: 12, scale: 1.05 });
        boss.fireTimer = enraged ? 1 : 1.45;
      } else {
        this.spawnEnemyBolt(origin, 88, 0, { damage: 16, scale: 1.35 });
        boss.fireTimer = enraged ? 0.5 : 0.78;
      }
    } else if (boss.type === "goliath") {
      origin.y += 4.1;
      const step = boss.burstStep % 3;
      if (step === 0) {
        for (const side of [-1, 1]) {
          const muzzle = origin.clone();
          muzzle.x += side * 1.85;
          muzzle.z += 4;
          this.spawnEnemyBolt(muzzle, 48, side * 0.015, { scale: 2, damage: 24, life: 6 });
        }
        boss.fireTimer = enraged ? 1.05 : 1.5;
      } else if (step === 1) {
        const shells = enraged ? 6 : 4;
        for (let i = 0; i < shells; i++) {
          const sx = this.playerPos.x + (i - (shells - 1) / 2) * 4.2 + (Math.random() - 0.5) * 2;
          this.spawnMortar(origin, sx, this.playerPos.z + (Math.random() - 0.5) * 4);
        }
        boss.fireTimer = enraged ? 2.4 : 3.2;
      } else {
        for (let i = 0; i < 6; i++) {
          this.spawnEnemyBolt(origin, 88, (i - 2.5) * 0.04, { damage: 8, scale: 0.8 });
        }
        boss.fireTimer = enraged ? 0.85 : 1.25;
      }
    } else if (boss.type === "arachne") {
      origin.y += 3.5;
      const step = boss.burstStep % 3;
      if (step === 0) {
        for (let i = 0; i < 4; i++) {
          const angle = Math.PI / 4 + i * Math.PI / 2;
          _vec3A.set(Math.cos(angle) * 1.1, Math.sin(angle) * 0.75, 0.95).normalize();
          this.spawnEnemyBoltDir(origin, _vec3A, 72, { damage: 12, scale: 1.1 });
        }
        boss.fireTimer = enraged ? 0.8 : 1.2;
      } else if (step === 1) {
        for (let i = 0; i < 3; i++) {
          this.spawnEnemyBolt(origin, 94, (Math.random() - 0.5) * 0.07, { damage: 10 });
        }
        boss.fireTimer = enraged ? 0.45 : 0.7;
      } else {
        const ground = new THREE.Vector3(boss.mesh.position.x, -8.6, boss.mesh.position.z + 2);
        for (let i = -4; i <= 4; i++) {
          this.spawnEnemyBolt(ground, 60, i * 0.09, { damage: 12, scale: 1.15 });
        }
        this.spawnShockwave(ground, c.enemyAccent, 26, 0.9, true);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.5);
        this.audio.playExplosion(false, 3);
        boss.fireTimer = enraged ? 1.5 : 2;
      }
    } else if (boss.type === "skyfall") {
      const step = boss.burstStep % 3;
      if (step === 0) {
        const count = enraged ? 5 : 3;
        for (let i = 0; i < count; i++) {
          const missileOrigin = origin.clone();
          const angle = i / count * Math.PI * 2;
          missileOrigin.x += Math.cos(angle) * 6.5;
          missileOrigin.y += Math.sin(angle) * 3.2;
          missileOrigin.z += 2;
          this.spawnEnemyMissile(missileOrigin, 30 + i * 1.6, { damage: 16 });
        }
        boss.fireTimer = enraged ? 1.6 : 2.2;
      } else if (step === 1) {
        const count = enraged ? 7 : 5;
        for (let i = 0; i < count; i++) {
          const rainOrigin = new THREE.Vector3(
            this.playerPos.x + (i - (count - 1) / 2) * 4.4,
            16,
            -24 - i * 2
          );
          this.spawnEnemyBolt(rainOrigin, 48, 0, { damage: 12, scale: 1.1, life: 4 });
        }
        boss.fireTimer = enraged ? 1.1 : 1.6;
      } else {
        for (let i = -1; i <= 1; i++) {
          this.spawnEnemyBolt(origin, 80, i * 0.03, { damage: 18, scale: 1.55 });
        }
        boss.fireTimer = enraged ? 0.8 : 1.2;
      }
    } else {
      if (boss.burstStep % 3 === 0) {
        for (let k = -2; k <= 2; k++) {
          this.spawnEnemyBolt(origin, 70, k * 0.12, { damage: 14 });
        }
        boss.fireTimer = enraged ? 1 : 1.45;
      } else {
        const left = origin.clone();
        left.x -= 4;
        left.z += 2;
        const right = origin.clone();
        right.x += 4;
        right.z += 2;
        this.spawnEnemyBolt(left, 78, 0, { damage: 14 });
        this.spawnEnemyBolt(right, 78, 0, { damage: 14 });
        boss.fireTimer = enraged ? 0.55 : 0.86;
      }
    }
  }
  bossFireRadial(origin, count, speed, rotation = 0, options = {}) {
    for (let i = 0; i < count; i++) {
      const angle = rotation + i / count * Math.PI * 2;
      _vec3A.set(Math.cos(angle), Math.sin(angle), 0.42).normalize();
      this.spawnEnemyBoltDir(origin, _vec3A, speed, options);
    }
  }
  fireGroundEnemy(e) {
    _vec3B.copy(e.mesh.position);
    const muzzle = e.mesh.getObjectByName("muzzle");
    if (muzzle) muzzle.getWorldPosition(_vec3B);
    if (e.type === "tank") {
      this.spawnEnemyBolt(_vec3B, 54 + this.stageIndex * 4, (Math.random() - 0.5) * 0.05, {
        scale: 1.9,
        damage: 22,
        life: 5.5
      });
      this.spawnExplosion(_vec3B, this.stageConfig.colors.enemyAccent, 4, 12, 0.6, 0.05);
      return 2.9;
    }
    if (e.type === "walker") {
      for (let i = -1; i <= 1; i++) {
        this.spawnEnemyBolt(_vec3B, 80, i * 0.05, { damage: 9, scale: 0.85 });
      }
      return 2.5;
    }
    for (const side of [-1, 1]) {
      _vec3B.copy(e.mesh.position);
      if (muzzle) muzzle.getWorldPosition(_vec3B);
      _vec3B.x += side * 1.3;
      this.spawnEnemyMissile(_vec3B, 30 + this.stageIndex * 2, { damage: 16 });
    }
    return 4;
  }
  spawnEnemyBolt(origin, speed, spreadX = 0, options = {}) {
    const dir = _vec3A.copy(this.playerPos).sub(origin).normalize();
    dir.x += spreadX;
    dir.normalize();
    this.spawnEnemyBoltDir(origin, dir, speed, options);
  }
  spawnEnemyBoltDir(origin, dir, speed, options = {}) {
    this.spawnEnemyBoltVelocity(origin, dir.clone().normalize().multiplyScalar(speed), options);
  }
  spawnEnemyBoltVelocity(origin, velocity, options = {}) {
    const missile = Boolean(options.missile);
    const mortar = Boolean(options.mortar);
    const geo = missile ? this.enemyMissileGeo : mortar ? this.mortarGeo : this.enemyBoltGeo;
    const mat = missile ? this.enemyMissileMat : mortar ? this.mortarMat : this.enemyBoltMat;
    const mesh = new THREE.Mesh(geo, mat);
    const halo = new THREE.LineSegments(this.enemyBoltHaloGeo, this.enemyBoltHaloMat);
    halo.scale.setScalar(missile ? 0.7 : 1);
    mesh.add(halo);
    if (options.scale) mesh.scale.setScalar(options.scale);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.enemyBolts.push({
      mesh,
      velocity,
      speed: velocity.length(),
      life: options.life ?? 3.4,
      damage: options.damage ?? 14,
      homing: Boolean(options.homing),
      turnRate: options.turnRate ?? 0,
      missile,
      mortar,
      gravity: options.gravity ?? 0
    });
  }
  spawnEnemyMissile(origin, speed = 30, options = {}) {
    const dir = _vec3A.copy(this.playerPos).sub(origin).normalize();
    this.spawnEnemyBoltDir(origin, dir, speed, {
      missile: true,
      homing: true,
      turnRate: 1.3,
      life: 6.5,
      damage: 16,
      ...options
    });
  }
  spawnMortar(origin, targetX, targetZ) {
    const flight = 1.9 + Math.random() * 0.4;
    const gravity = 34;
    const vy = (-9.4 - origin.y) / flight + 0.5 * gravity * flight;
    const velocity = new THREE.Vector3(
      (targetX - origin.x) / flight,
      vy,
      (targetZ - origin.z) / flight
    );
    this.spawnEnemyBoltVelocity(origin, velocity, {
      mortar: true,
      gravity,
      life: flight + 0.6,
      damage: 20
    });
  }
  updateEnemyBolts(dt) {
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const eb = this.enemyBolts[i];
      eb.life -= dt;
      if (eb.homing) {
        _vec3A.copy(this.playerPos).sub(eb.mesh.position);
        const dist = _vec3A.length();
        if (dist > 1e-3) {
          _vec3A.multiplyScalar(eb.speed / dist);
          eb.velocity.lerp(_vec3A, Math.min(1, dt * eb.turnRate));
        }
      }
      if (eb.gravity) eb.velocity.y -= eb.gravity * dt;
      eb.mesh.position.addScaledVector(eb.velocity, dt);
      if (eb.missile) {
        _vec3A.copy(eb.mesh.position).add(eb.velocity);
        eb.mesh.lookAt(_vec3A);
      } else if (eb.mortar) {
        eb.mesh.rotation.x += dt * 3;
        eb.mesh.rotation.y += dt * 4;
      } else {
        eb.mesh.rotation.x += dt * 8;
        eb.mesh.rotation.y += dt * 8;
      }
      if (eb.mortar && eb.mesh.position.y <= -9.2) {
        const hit = Math.hypot(
          eb.mesh.position.x - this.playerPos.x,
          eb.mesh.position.z - this.playerPos.z
        ) < 7;
        this.spawnExplosion(eb.mesh.position, 16755200, 26, 34, 0.8, 0.2);
        this.spawnShockwave(eb.mesh.position, 16755200, 15, 0.7, true);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
        this.audio.playExplosion(false, 2);
        if (hit) this.damagePlayer(eb.damage);
        this.scene.remove(eb.mesh);
        this.enemyBolts.splice(i, 1);
        continue;
      }
      const hitRadius = eb.mortar ? 3.2 : 1.85;
      if (eb.mesh.position.distanceTo(this.playerPos) < hitRadius) {
        if (this.barrelRollTimer > 0) {
          eb.velocity.multiplyScalar(-1.6);
          eb.life = 1.2;
          this.addScore(75);
          this.spawnExplosion(eb.mesh.position, 61695, 5, 14);
          continue;
        } else {
          this.damagePlayer(eb.damage ?? 14);
          this.scene.remove(eb.mesh);
          this.enemyBolts.splice(i, 1);
          continue;
        }
      }
      if (eb.life <= 0 || eb.mesh.position.z > 18 || eb.mesh.position.y < -11) {
        this.scene.remove(eb.mesh);
        this.enemyBolts.splice(i, 1);
      }
    }
  }
  destroyEnemy(index) {
    const enemy = this.enemies[index];
    const isLarge = enemy.type === "carrier" || enemy.type === "tank" || enemy.type === "walker" || enemy.type === "missilepod";
    const c = this.stageConfig.colors;
    this.spawnExplosion(
      enemy.mesh.position,
      c.enemyPrimary,
      isLarge ? 44 : 28,
      isLarge ? 56 : 45,
      isLarge ? 1.55 : 1.2,
      isLarge ? 0.35 : 0.2
    );
    this.spawnExplosion(
      enemy.mesh.position,
      c.enemyAccent,
      isLarge ? 24 : 14,
      isLarge ? 44 : 34,
      1.05,
      0.15
    );
    this.spawnShockwave(enemy.mesh.position, c.enemyAccent, isLarge ? 15 : 10, 0.65, false);
    this.spawnShockwave(enemy.mesh.position, c.enemyPrimary, isLarge ? 19 : 13, 0.78, true);
    this.shakeIntensity = Math.max(this.shakeIntensity, isLarge ? 0.48 : 0.22);
    this.fovSurge = Math.max(this.fovSurge, isLarge ? 0.35 : 0.18);
    this.enemiesDestroyed++;
    this.combo = Math.min(8, this.combo + 1);
    this.comboTimer = 1;
    this.audio.playExplosion(isLarge, this.combo);
    this.addScore(enemy.scoreValue * this.combo);
    this.removeOwned(enemy.mesh);
    this.enemies.splice(index, 1);
  }
  defeatBoss() {
    if (!this.boss || this.bossDyingTimer > 0) return;
    this.bossDeathPos.copy(this.boss.mesh.position);
    this.bossDyingTimer = 3.4;
    this.bossChainTimer = 0;
    this.bossFinalBurstDone = false;
    this.addScore(5e3 + this.shield * 25);
    this.lockedEnemyIds = [];
    this.bossLockedCount = 0;
    for (const eb of this.enemyBolts) this.scene.remove(eb.mesh);
    this.enemyBolts = [];
    for (const e of this.enemies) {
      this.spawnExplosion(e.mesh.position, this.stageConfig.colors.enemyAccent, 18, 36, 1, 0.2);
      this.removeOwned(e.mesh);
    }
    this.enemies = [];
    this.audio.stopMusic();
    this.stageWarning = this.say("destroyed", this.stageIndex);
    this.warningTimer = 2.8;
    this.invulnTimer = 4;
  }
  updateBossDyingSequence(dt) {
    this.bossDyingTimer -= dt;
    const c = this.stageConfig.colors;
    if (this.bossDyingTimer > 1.85) {
      if (this.boss) {
        this.boss.mesh.position.x = this.bossDeathPos.x + (Math.random() - 0.5) * 1.4;
        this.boss.mesh.position.y = this.bossDeathPos.y + (Math.random() - 0.5) * 1.4;
        this.boss.mesh.rotation.y += dt * 4.5;
        this.boss.mesh.rotation.z += dt * 2.8;
        const pulse = 1 + Math.sin(this.bossDyingTimer * 28) * 0.14;
        this.boss.mesh.scale.setScalar(pulse);
      }
      this.bossChainTimer -= dt;
      if (this.bossChainTimer <= 0) {
        this.bossChainTimer = 0.22;
        const offset = new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 8
        );
        const burstPos = this.bossDeathPos.clone().add(offset);
        this.spawnExplosion(burstPos, c.enemyPrimary, 26, 48, 1.35, 0.4);
        this.spawnExplosion(burstPos, 16777215, 10, 38, 1.1, 0.25);
        this.spawnShockwave(burstPos, c.enemyAccent, 16, 0.75, true);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.72);
        this.audio.playExplosion(false, 4);
      }
    } else if (!this.bossFinalBurstDone) {
      this.bossFinalBurstDone = true;
      if (this.boss) {
        this.removeOwned(this.boss.mesh);
        this.boss = null;
      }
      this.spawnExplosion(this.bossDeathPos, c.enemyPrimary, 85, 86, 1.9, 1.1);
      this.spawnExplosion(this.bossDeathPos, c.enemyAccent, 65, 72, 1.65, 1);
      this.spawnExplosion(this.bossDeathPos, 16777215, 45, 58, 1.45, 0.8);
      this.spawnShockwave(this.bossDeathPos, 16777215, 48, 1.55, false);
      this.spawnShockwave(this.bossDeathPos, c.enemyAccent, 38, 1.35, true);
      this.spawnShockwave(this.bossDeathPos, c.enemyPrimary, 56, 1.75, true);
      this.fovSurge = 1.25;
      this.shakeIntensity = 1.65;
      this.audio.playBossFinale();
    }
    if (this.bossDyingTimer <= 0) {
      this.bossDyingTimer = 0;
      this.audio.playStageClear();
      this.phase = this.stageIndex === STAGES.length - 1 ? "victory" : "stage_clear";
      this.emitHud();
      this.emitEvent(this.phase === "victory" ? "victory" : "stage_clear");
    }
  }
  damagePlayer(amount) {
    if (this.invulnTimer > 0 || this.phase !== "playing") return;
    const difficultyScale = this.difficulty === "easy" ? 0.7 : this.difficulty === "hard" ? 1.3 : 1;
    this.shield = Math.max(0, this.shield - amount * difficultyScale);
    this.invulnTimer = 0.75;
    this.damageFlash = 1;
    this.shakeIntensity = 0.95;
    this.combo = 1;
    this.comboTimer = 0;
    this.audio.playDamage();
    if (this.shield <= 0) {
      this.spawnExplosion(this.playerPos, 61695, 50, 48, 1.4, 0.4);
      this.audio.playExplosion(true, 1);
      this.audio.stopMusic();
      this.phase = "game_over";
      this.emitHud();
      this.emitEvent("game_over");
    }
  }
  addScore(points) {
    this.score += Math.round(points);
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
      } catch {
      }
    }
  }
  spawnExplosion(origin, colorHex, count, speed, scaleMult = 1, maxLifeBoost = 0) {
    let spawned = 0;
    for (let i = 0; i < this.shardCapacity && spawned < count; i++) {
      const s = this.shards[i];
      if (!s.active) {
        s.active = true;
        s.pos.copy(origin);
        const theta = Math.random() * Math.PI * 2;
        const cosPhi = 2 * Math.random() - 1;
        const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
        const mag = speed * (0.45 + Math.random() * 0.85);
        s.vel.set(
          sinPhi * Math.cos(theta) * mag,
          sinPhi * Math.sin(theta) * mag,
          cosPhi * mag
        );
        s.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        s.rotVel.set(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        );
        s.maxLife = 0.65 + Math.random() * 0.55 + maxLifeBoost;
        s.life = s.maxLife;
        s.scale = (0.9 + Math.random() * 1.6) * scaleMult;
        s.color.setHex(colorHex);
        spawned++;
      }
    }
  }
  spawnShockwave(origin, colorHex, maxScale, duration = 0.58, tilted = false) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92
    });
    const mesh = new THREE.Mesh(this.shockGeo, mat);
    mesh.position.copy(origin);
    if (tilted) {
      mesh.rotation.set(
        (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.4,
        Math.random() * Math.PI
      );
    }
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: duration, maxLife: duration, maxScale });
  }
  updateShards(dt) {
    let anyChanged = false;
    const drag = Math.pow(0.28, dt);
    for (let i = 0; i < this.shardCapacity; i++) {
      const s = this.shards[i];
      if (!s.active) continue;
      anyChanged = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.shardMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.pos.addScaledVector(s.vel, dt);
      s.vel.multiplyScalar(drag);
      s.rot.x += s.rotVel.x * dt;
      s.rot.y += s.rotVel.y * dt;
      const ratio = s.life / s.maxLife;
      _dummy.position.copy(s.pos);
      _dummy.rotation.copy(s.rot);
      _dummy.scale.setScalar(s.scale * ratio);
      _dummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, _dummy.matrix);
      this.shardMesh.setColorAt(i, s.color);
    }
    if (anyChanged) {
      this.shardMesh.instanceMatrix.needsUpdate = true;
      if (this.shardMesh.instanceColor) this.shardMesh.instanceColor.needsUpdate = true;
    }
  }
  updateShockwaves(dt) {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(1 + t * sw.maxScale);
      const mat = sw.mesh.material;
      mat.opacity = Math.max(0, 1 - t);
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        mat.dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }
  emitEvent(type) {
    try {
      this.onEvent({
        type,
        stageIndex: this.stageIndex,
        score: this.score,
        shield: Math.round(this.shield),
        hearts: this.heartsCollected,
        heartsTotal: HEARTS_PER_STAGE
      });
    } catch (e) {
      console.error(`[vector-horizon] onEvent(${type}) failed`, e);
    }
  }
  debugState() {
    return {
      phase: this.phase,
      stage: this.stageIndex + 1,
      score: this.score,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      enemyCount: this.enemies.length,
      groundCount: this.enemies.filter((e) => e.ground).length,
      enemyBolts: this.enemyBolts.length,
      accuracyShots: this.accuracyShots,
      accuracyHits: this.accuracyHits,
      boss: this.boss ? { hp: Math.round(this.boss.hp), maxHp: this.boss.maxHp, type: this.boss.type, entering: this.boss.entering } : null,
      bossDying: this.bossDyingTimer > 0,
      paused: this.phase === "paused",
      hearts: this.heartsCollected,
      heartsSpawned: this.heartsSpawned,
      externalPaused: this.externalPaused,
      softwareGl: this.isSoftwareGl
    };
  }
  /** Test helper: list live enemies with their world positions. */
  debugEnemies() {
    return this.enemies.map((e) => ({
      type: e.type,
      x: Math.round(e.mesh.position.x * 10) / 10,
      y: Math.round(e.mesh.position.y * 10) / 10,
      z: Math.round(e.mesh.position.z * 10) / 10
    }));
  }
  /** Test helper: spawn one ground unit at a fixed spot. */
  debugSpawnGround(type = "tank", x = 0, z = -45) {
    if (this.phase !== "playing") return false;
    this.spawnGroundEnemy(type, x, z);
    return true;
  }
  /** Test helper: destroy the boss (or spawn it first) and run the clear sequence. */
  debugStageClear() {
    if (this.phase !== "playing") return false;
    if (!this.boss) {
      this.stageTime = this.stageConfig.durationSeconds;
      this.spawnBoss();
    }
    if (!this.boss) return false;
    this.boss.hp = 0;
    this.defeatBoss();
    return true;
  }
  /** Test helper: skip the remaining waves and bring in the boss. */
  debugSkipToBoss() {
    if (this.phase !== "playing" || this.boss || this.bossDyingTimer > 0) return false;
    this.stageTime = this.stageConfig.durationSeconds;
    this.spawnBoss();
    return true;
  }
  /** Test helper: send one heart straight at the ship (checks that hearts can be collected). */
  debugHeart() {
    if (this.phase !== "playing") return false;
    this.spawnHeart();
    const h = this.hearts[this.hearts.length - 1].mesh;
    h.position.set(this.playerPos.x, this.playerPos.y, -40);
    return true;
  }
  /** Test helper: force a game over. */
  debugGameOver() {
    if (this.phase !== "playing") return false;
    this.invulnTimer = 0;
    this.shield = 1;
    this.damagePlayer(999);
    return true;
  }
  emitHud() {
    const lockedTargets = [];
    let order = 1;
    for (const eid of this.lockedEnemyIds) {
      const enemy = this.enemies.find((e) => e.id === eid);
      if (!enemy) continue;
      _projVec.copy(enemy.mesh.position).project(this.camera);
      lockedTargets.push({
        id: eid,
        x: THREE.MathUtils.clamp((_projVec.x + 1) * 0.5, 0.04, 0.96),
        y: THREE.MathUtils.clamp((-_projVec.y + 1) * 0.5, 0.04, 0.96),
        order: order++
      });
    }
    if (this.boss && this.bossLockedCount > 0) {
      _projVec.copy(this.boss.mesh.position).project(this.camera);
      for (let i = 0; i < this.bossLockedCount; i++) {
        lockedTargets.push({
          id: 99e3 + i,
          x: THREE.MathUtils.clamp((_projVec.x + 1) * 0.5 + (i - 1) * 0.02, 0.04, 0.96),
          y: THREE.MathUtils.clamp((-_projVec.y + 1) * 0.5, 0.04, 0.96),
          order: order++
        });
      }
    }
    this.onHudUpdate({
      phase: this.phase,
      stageIndex: this.stageIndex,
      stageName: this.stageConfig.name,
      stageNameJa: this.stageConfig.nameJa,
      score: this.score,
      highScore: this.highScore,
      combo: this.combo,
      comboTimer: this.comboTimer,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      energy: Math.round(this.energy),
      progress: Math.min(1, this.stageTime / this.stageConfig.durationSeconds),
      bossActive: Boolean(this.boss),
      bossName: this.stageConfig.bossName,
      bossHpRatio: this.boss ? Math.max(0, this.boss.hp / this.boss.maxHp) : 0,
      reticleX: this.reticleNorm.x,
      reticleY: this.reticleNorm.y,
      lockMode: this.lockingActive,
      lockedTargets,
      barrelRollCooldown: Math.min(1, this.barrelRollCooldown / 1.65),
      damageFlash: this.damageFlash,
      stageWarning: this.stageWarning,
      enemiesDestroyed: this.enemiesDestroyed,
      accuracyShots: this.accuracyShots,
      accuracyHits: this.accuracyHits,
      hearts: this.heartsCollected,
      heartsTotal: HEARTS_PER_STAGE
    });
  }
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.audio.dispose();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener("resize", this.handleResize);
    this.container.removeEventListener("keydown", this.handleKeyDown);
    this.container.removeEventListener("keyup", this.handleKeyUp);
    this.container.removeEventListener("blur", this.handleBlur);
    window.removeEventListener("blur", this.handleBlur);
    window.removeEventListener("pointerup", this.handlePointerUp);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointermove", this.handlePointerMove);
    canvas.removeEventListener("pointerdown", this.handlePointerDown);
    canvas.removeEventListener("pointerdown", this.handleCanvasFocus);
    canvas.removeEventListener("contextmenu", this.handleContextMenu);
    canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    canvas.removeEventListener("webglcontextrestored", this.handleContextRestored);
    this.clearCombatEntities();
    this.envRT?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
export {
  NeonShooterEngine
};
