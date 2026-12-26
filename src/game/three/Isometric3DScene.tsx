import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { BigNum } from '../bignum';
import { playCashPickup } from '../services';
import type { EraThemeId, Language, ThemeMode, VenueDef, VenueProgress } from '../types';
import {
  buildArticulatedCharacter,
  buildCashBundle,
  buildMachineGroup,
  buildMiniCar,
  buildStreetLamp,
  buildStreetTree,
  type AnimatedMachine,
  type ArticulatedCharacter,
} from './builders';
import { createProductMesh, getProductIcon } from './products';
import {
  createAsphaltTexture,
  createAwningTexture,
  createBadgeSpriteTexture,
  createBrushedMetalTexture,
  createCashBundleTexture,
  createFloorPBR,
  createSidewalkTexture,
  createSignboardTexture,
} from './textures';

export interface FloatingTextEvent {
  id: number;
  text: string;
  xNorm: number;
  yNorm: number;
  color?: string;
}

export interface JuiceTrigger {
  id: number;
  kind: 'upgrade' | 'confetti' | 'venue';
}

interface Isometric3DSceneProps {
  venue: VenueDef;
  progress: VenueProgress;
  language: Language;
  theme: ThemeMode;
  eraTheme: EraThemeId;
  unlockedDecors: string[];
  goldenSignOwned: boolean;
  turboActive: boolean;
  vipActive: boolean;
  goldenHourActive: boolean;
  autoTipCollector: boolean;
  soundEnabled: boolean;
  npcDensityMult: number;
  juiceTrigger: JuiceTrigger | null;
  onTapScene: (xNorm: number, yNorm: number, collectedCash: boolean) => void;
  currentTapValue: BigNum;
  tapHintText: string;
}

// Pre-allocated GC-free math helpers
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _colorTarget = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface CustomerActor {
  char: ArticulatedCharacter;
  kind: 'worker' | 'youth' | 'family' | 'vip' | 'critic';
  pos: THREE.Vector3;
  target: THREE.Vector3;
  yaw: number;
  phase: 'entering' | 'queue' | 'leaving';
  orderRemaining: number;
  orderSprite: THREE.Sprite | null;
  bobSeed: number;
  speed: number;
}

interface FlyingBundle {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  t: number;
  duration: number;
  arcHeight: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  kind: 'steam' | 'spark';
}

interface HoppingProduct {
  mesh: THREE.Object3D;
  start: THREE.Vector3;
  end: THREE.Vector3;
  t: number;
}

const CAR_COLORS = ['#E11D48', '#0284C7', '#F59E0B', '#059669', '#64748B'];
const QUEUE_SLOTS = [
  new THREE.Vector3(1.8, 0, 2.3),
  new THREE.Vector3(1.8, 0, 3.35),
  new THREE.Vector3(1.8, 0, 4.4),
  new THREE.Vector3(1.8, 0, 5.45),
];

const CONVEYOR_POS = new THREE.Vector3(-0.15, 0, -1.9);
const COUNTER_POS = new THREE.Vector3(1.8, 0, 0.75);
const CASH_ZONE_POS = new THREE.Vector3(3.1, 0, 1.9);
const DOOR_POS = new THREE.Vector3(1.8, 0, 6.2);

function disposeObjectTree(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.roughnessMap?.dispose();
        std.bumpMap?.dispose();
        m.dispose();
      }
    }
  });
}

export function Isometric3DScene({
  venue,
  progress,
  language,
  theme,
  eraTheme,
  goldenSignOwned,
  turboActive,
  vipActive,
  goldenHourActive,
  autoTipCollector,
  soundEnabled,
  npcDensityMult,
  juiceTrigger,
  onTapScene,
}: Isometric3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const joystickHintRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    venue,
    progress,
    language,
    theme,
    eraTheme,
    goldenSignOwned,
    turboActive,
    vipActive,
    goldenHourActive,
    autoTipCollector,
    soundEnabled,
    npcDensityMult,
    onTapScene,
  });
  propsRef.current = {
    venue,
    progress,
    language,
    theme,
    eraTheme,
    goldenSignOwned,
    turboActive,
    vipActive,
    goldenHourActive,
    autoTipCollector,
    soundEnabled,
    npcDensityMult,
    onTapScene,
  };

  // External rebuild trigger ref
  const venueKey = `${venue.id}_${language}_${goldenSignOwned ? 'g' : 'n'}_${theme}`;
  const lastVenueKeyRef = useRef('');
  const rebuildFlagRef = useRef(true);
  const lastJuiceIdRef = useRef(0);
  const triggerJuiceRef = useRef<(kind: 'upgrade' | 'confetti' | 'venue') => void>(() => {});

  useEffect(() => {
    if (lastVenueKeyRef.current !== venueKey) {
      lastVenueKeyRef.current = venueKey;
      rebuildFlagRef.current = true;
    }
  }, [venueKey]);

  useEffect(() => {
    if (juiceTrigger && juiceTrigger.id !== lastJuiceIdRef.current) {
      lastJuiceIdRef.current = juiceTrigger.id;
      triggerJuiceRef.current(juiceTrigger.kind);
    }
  }, [juiceTrigger]);

  // Mount Three.js scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#DCE7E3');
    scene.fog = new THREE.Fog('#DCE7E3', 28, 56);

    // Studio RoomEnvironment reflection map
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Orthographic 3D Isometric Camera
    const baseFrustum = 11.8;
    const camera = new THREE.OrthographicCamera(-baseFrustum, baseFrustum, baseFrustum, -baseFrustum, 0.1, 120);
    const camBasePos = new THREE.Vector3(14.5, 13.8, 15.0);
    const camLookTarget = new THREE.Vector3(0.2, 0.85, 0.6);
    camera.position.copy(camBasePos);
    camera.lookAt(camLookTarget);

    // 3-Point Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#E0F2FE', '#9B8570', 0.9);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#FFF5E0', 1.9);
    sunLight.position.set(11, 16, 10);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.left = -12;
    sunLight.shadow.camera.right = 12;
    sunLight.shadow.camera.top = 12;
    sunLight.shadow.camera.bottom = -12;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 42;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#BAE6FD', 0.55);
    rimLight.position.set(-10, 9, -8);
    scene.add(rimLight);

    const interiorLight = new THREE.PointLight('#FDE68A', 1.4, 14, 1.5);
    interiorLight.position.set(0.5, 3.6, 0.2);
    scene.add(interiorLight);

    // Shared persistent textures
    const metalTex = createBrushedMetalTexture(maxAniso, '#E2E8F0');
    const cashTex = createCashBundleTexture(maxAniso);
    const maxBadgeTex = createBadgeSpriteTexture('MAX', '#DC2626', '#FFFFFF', '#FEF08A');

    // --- STATIC LIVING STREET CORNER GROUP ---
    const streetGroup = new THREE.Group();
    scene.add(streetGroup);

    const horizonMat = new THREE.MeshStandardMaterial({ color: '#CAD5CF', roughness: 0.95 });
    const horizonGround = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), horizonMat);
    horizonGround.rotation.x = -Math.PI / 2;
    horizonGround.position.y = -0.26;
    horizonGround.receiveShadow = true;
    streetGroup.add(horizonGround);

    const sidewalkTex = createSidewalkTexture(maxAniso, propsRef.current.theme === 'dark');
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: sidewalkTex.map,
      bumpMap: sidewalkTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.85,
      metalness: 0.02,
    });
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.22, 11.4), sidewalkMat);
    sidewalk.position.set(0.0, -0.14, 0.6);
    sidewalk.receiveShadow = true;
    streetGroup.add(sidewalk);

    // Curb edge bevel around sidewalk
    const curbMat = new THREE.MeshStandardMaterial({ color: '#9CA3AF', roughness: 0.82 });
    const curbFront = new THREE.Mesh(new THREE.BoxGeometry(11.7, 0.24, 0.2), curbMat);
    curbFront.position.set(0, -0.13, 6.32);
    curbFront.receiveShadow = true;
    streetGroup.add(curbFront);

    // Front Asphalt Road
    const asphaltTex = createAsphaltTexture(maxAniso, propsRef.current.theme === 'dark');
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: asphaltTex.map,
      bumpMap: asphaltTex.bumpMap,
      bumpScale: 0.02,
      roughness: 0.92,
      metalness: 0.04,
    });
    const frontRoad = new THREE.Mesh(new THREE.BoxGeometry(46, 0.08, 4.6), asphaltMat);
    frontRoad.position.set(0, -0.22, 8.65);
    frontRoad.receiveShadow = true;
    streetGroup.add(frontRoad);

    // Dashed lane stripes & Zebra crosswalk
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#F5F5F4', roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -1 });
    for (let i = -8; i <= 8; i++) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.14), stripeMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(i * 2.5, -0.175, 8.65);
      streetGroup.add(dash);
    }
    for (let i = 0; i < 5; i++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 2.2), stripeMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(0.75 + i * 0.62, -0.174, 7.6);
      streetGroup.add(bar);
    }

    // Soft neighboring backdrop buildings fading into fog
    const neighborMatA = new THREE.MeshStandardMaterial({ color: '#CBD5D0', roughness: 0.88 });
    const neighborMatB = new THREE.MeshStandardMaterial({ color: '#BFCBC5', roughness: 0.88 });
    const nb1 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 6.2, 5.2), neighborMatA);
    nb1.position.set(-7.8, 2.8, -1.8);
    nb1.receiveShadow = true;
    const nb2 = new THREE.Mesh(new THREE.BoxGeometry(6.0, 5.0, 4.5), neighborMatB);
    nb2.position.set(0.6, 2.2, -7.2);
    nb2.receiveShadow = true;
    const nb3 = new THREE.Mesh(new THREE.BoxGeometry(4.8, 7.0, 5.0), neighborMatA);
    nb3.position.set(7.6, 3.2, -2.5);
    nb3.receiveShadow = true;
    streetGroup.add(nb1, nb2, nb3);

    // Street Trees & Street Lamps
    const tree1 = buildStreetTree(propsRef.current.theme === 'dark', 0.95);
    tree1.position.set(-4.6, -0.03, 4.8);
    const tree2 = buildStreetTree(propsRef.current.theme === 'dark', 0.82);
    tree2.position.set(4.8, -0.03, 4.9);
    const tree3 = buildStreetTree(propsRef.current.theme === 'dark', 1.05);
    tree3.position.set(-5.2, -0.03, -4.6);
    streetGroup.add(tree1, tree2, tree3);

    const lamp1 = buildStreetLamp();
    lamp1.group.position.set(-3.2, -0.03, 5.85);
    const lamp2 = buildStreetLamp();
    lamp2.group.position.set(4.5, -0.03, 5.85);
    lamp2.group.rotation.y = Math.PI;
    streetGroup.add(lamp1.group, lamp2.group);

    // Mini animated cars on the street
    const cars: Array<{ group: THREE.Group; speed: number; dir: 1 | -1; z: number }> = [];
    for (let i = 0; i < 3; i++) {
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const car = buildMiniCar(CAR_COLORS[i % CAR_COLORS.length]);
      car.rotation.y = dir === 1 ? 0 : Math.PI;
      const z = dir === 1 ? 9.65 : 7.65;
      car.position.set(-14 + i * 13, -0.18, z);
      streetGroup.add(car);
      cars.push({ group: car, speed: 3.1 + i * 0.7, dir, z });
    }

    // --- DYNAMIC VENUE GROUP (rebuilt cleanly on venue switch) ---
    const venueGroup = new THREE.Group();
    scene.add(venueGroup);

    let activeMachine: AnimatedMachine | null = null;
    let machineScaleVel = 0;
    let machineScaleCurr = 1;
    let signboardMat: THREE.MeshStandardMaterial | null = null;
    let floorMesh: THREE.Mesh | null = null;

    // Output Conveyor Stack
    const conveyorGroup = new THREE.Group();
    conveyorGroup.position.copy(CONVEYOR_POS);
    scene.add(conveyorGroup);

    const convBelt = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.72, 1.3),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.5 }),
    );
    convBelt.position.y = 0.36;
    convBelt.castShadow = true;
    convBelt.receiveShadow = true;
    conveyorGroup.add(convBelt);

    const convTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.08, 1.18),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.72, metalness: 0.1 }),
    );
    convTop.position.y = 0.74;
    convTop.receiveShadow = true;
    conveyorGroup.add(convTop);

    const maxBadge = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: maxBadgeTex, transparent: true, depthTest: false }),
    );
    maxBadge.scale.set(1.55, 0.78, 1);
    maxBadge.position.set(0, 2.75, 0);
    maxBadge.visible = false;
    conveyorGroup.add(maxBadge);

    // Checkout Counter & Cash Register
    const counterGroup = new THREE.Group();
    counterGroup.position.copy(COUNTER_POS);
    scene.add(counterGroup);

    const counterBase = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.9, 1.15),
      new THREE.MeshStandardMaterial({ color: '#F5EFE6', roughness: 0.48, metalness: 0.05 }),
    );
    counterBase.position.y = 0.45;
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    counterGroup.add(counterBase);

    const regBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.42, 0.46),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.38, metalness: 0.55 }),
    );
    regBody.position.set(0.65, 1.11, 0);
    regBody.castShadow = true;
    const regScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.18, 0.05),
      new THREE.MeshStandardMaterial({ color: '#10B981', emissive: '#059669', emissiveIntensity: 0.9 }),
    );
    regScreen.position.set(0.65, 1.2, 0.24);
    counterGroup.add(regBody, regScreen);

    // Cash Stack Pad (physical growing 3D banknote pile!)
    const cashPad = new THREE.Group();
    cashPad.position.copy(CASH_ZONE_POS);
    scene.add(cashPad);

    const padOutline = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.04, 1.25),
      new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.65, transparent: true, opacity: 0.45 }),
    );
    padOutline.position.y = 0.02;
    cashPad.add(padOutline);

    const cashStackMeshes: THREE.Mesh[] = [];
    let storedCashBundles = 3; // start with a tempting small stack!

    const syncCashPileVisuals = () => {
      const target = Math.min(28, storedCashBundles);
      while (cashStackMeshes.length < target) {
        const idx = cashStackMeshes.length;
        const col = idx % 2;
        const row = Math.floor(idx / 2) % 2;
        const layer = Math.floor(idx / 4);
        const b = buildCashBundle(cashTex);
        b.position.set((col - 0.5) * 0.64, 0.11 + layer * 0.185, (row - 0.5) * 0.38);
        b.rotation.y = (idx % 3 - 1) * 0.04;
        cashPad.add(b);
        cashStackMeshes.push(b);
      }
      while (cashStackMeshes.length > target) {
        const rm = cashStackMeshes.pop()!;
        cashPad.remove(rm);
        rm.geometry.dispose();
        (rm.material as THREE.Material).dispose();
      }
    };
    syncCashPileVisuals();

    // Production / Carry stacks
    const conveyorItems: THREE.Object3D[] = [];
    const bossCarriedItems: THREE.Object3D[] = [];
    const counterItems: THREE.Object3D[] = [];
    const staffCarriedItems: THREE.Object3D[] = [];

    // Boss Player Character + Ground Ring
    const boss = buildArticulatedCharacter({
      shirtColor: '#0F766E',
      pantsColor: '#1E293B',
      apronColor: '#F59E0B',
      hatStyle: 'executive',
      hatColor: '#0F766E',
      goldTrim: true,
      scale: 1.08,
    });
    const bossPos = new THREE.Vector3(-0.15, 0, 1.35);
    let bossYaw = 0;
    const bossVel = new THREE.Vector3();
    let bossSwayX = 0;
    let bossSwayZ = 0;
    let bossSwayVelX = 0;
    let bossSwayVelZ = 0;
    boss.root.position.copy(bossPos);
    scene.add(boss.root);

    const bossRing = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.68, 28),
      new THREE.MeshBasicMaterial({ color: '#F59E0B', transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
    );
    bossRing.rotation.x = -Math.PI / 2;
    bossRing.position.set(0, 0.025, 0);
    boss.root.add(bossRing);

    // Automated Staff Carrier (always runs the loop even when player is idle!)
    const staffActor = buildArticulatedCharacter({
      shirtColor: propsRef.current.venue.uniformColor,
      apronColor: '#FFFFFF',
      hatStyle: 'cap',
      hatColor: propsRef.current.venue.accent,
      scale: 0.98,
    });
    const staffPos = new THREE.Vector3(-0.7, 0, -0.4);
    let staffYaw = 0;
    let staffState: 'to_conveyor' | 'to_counter' = 'to_conveyor';
    let staffSwayX = 0;
    staffActor.root.position.copy(staffPos);
    scene.add(staffActor.root);

    // Cashier behind checkout counter
    const cashierActor = buildArticulatedCharacter({
      shirtColor: propsRef.current.venue.uniformColor,
      apronColor: '#FEF3C7',
      hatStyle: 'cap',
      hatColor: propsRef.current.venue.accent,
      scale: 0.96,
    });
    cashierActor.root.position.set(1.8, 0, -0.2);
    cashierActor.root.rotation.y = 0;
    scene.add(cashierActor.root);

    // Customers, Flying Banknotes, Hopping Products & Particles
    const customers: CustomerActor[] = [];
    const flyingBundles: FlyingBundle[] = [];
    const particles: Particle[] = [];
    const hoppingProducts: HoppingProduct[] = [];

    const particleGeoSteam = new THREE.SphereGeometry(0.14, 8, 6);
    const particleGeoSpark = new THREE.OctahedronGeometry(0.1, 0);

    const spawnParticles = (origin: THREE.Vector3, kind: 'steam' | 'spark', count: number, colorHex = '#FBBF24') => {
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: kind === 'steam' ? '#F8FAFC' : colorHex,
          transparent: true,
          opacity: kind === 'steam' ? 0.55 : 0.95,
        });
        const mesh = new THREE.Mesh(kind === 'steam' ? particleGeoSteam : particleGeoSpark, mat);
        mesh.position.copy(origin);
        scene.add(mesh);
        const ang = Math.random() * Math.PI * 2;
        const spd = kind === 'steam' ? 0.25 + Math.random() * 0.25 : 2.2 + Math.random() * 2.8;
        particles.push({
          mesh,
          vel: new THREE.Vector3(
            Math.cos(ang) * spd,
            kind === 'steam' ? 1.15 + Math.random() * 0.65 : 2.6 + Math.random() * 2.2,
            Math.sin(ang) * spd,
          ),
          life: 0,
          maxLife: kind === 'steam' ? 1.2 + Math.random() * 0.5 : 0.65 + Math.random() * 0.3,
          kind,
        });
      }
    };

    let shakeIntensity = 0;
    let cashPickupCombo = 0;
    let cashComboTimer = 0;

    const launchCashBundle = (toBoss = true) => {
      if (storedCashBundles <= 0) return;
      storedCashBundles -= 1;
      const start = cashPad.position.clone();
      start.y += 0.25 + Math.min(8, storedCashBundles) * 0.14;
      const end = toBoss ? bossPos.clone().add(_v2.set(0, 1.0, 0)) : new THREE.Vector3(0.2, 2.5, 0.2);
      const mesh = buildCashBundle(cashTex);
      mesh.position.copy(start);
      scene.add(mesh);
      flyingBundles.push({
        mesh,
        start,
        end,
        t: 0,
        duration: 0.42,
        arcHeight: 1.85 + Math.random() * 0.55,
      });
      syncCashPileVisuals();
      playCashPickup(cashPickupCombo, propsRef.current.soundEnabled);
      cashPickupCombo += 1;
      cashComboTimer = 1.2;
    };

    triggerJuiceRef.current = (kind) => {
      if (kind === 'upgrade') {
        machineScaleVel = 5.4;
        shakeIntensity = 0.22;
        if (activeMachine) {
          spawnParticles(
            activeMachine.group.position.clone().add(activeMachine.particleOrigin),
            'spark',
            18,
            '#FBBF24',
          );
        }
      } else if (kind === 'confetti' || kind === 'venue') {
        shakeIntensity = kind === 'venue' ? 0.28 : 0.16;
        spawnParticles(new THREE.Vector3(0, 2.4, 0), 'spark', 26, '#F59E0B');
        spawnParticles(new THREE.Vector3(0, 2.4, 0), 'spark', 14, '#10B981');
      }
    };

    const rebuildVenueGeometry = () => {
      const p = propsRef.current;
      const isDark = p.theme === 'dark';

      // Clear previous dynamic venue meshes
      while (venueGroup.children.length > 0) {
        const ch = venueGroup.children[0];
        venueGroup.remove(ch);
        disposeObjectTree(ch);
      }

      // Clear stacked products so new sector products appear cleanly
      for (const arr of [conveyorItems, bossCarriedItems, counterItems, staffCarriedItems]) {
        for (const it of arr) {
          it.parent?.remove(it);
          disposeObjectTree(it);
        }
        arr.length = 0;
      }

      // Shop PBR Floor
      const floorPbr = createFloorPBR(p.venue.floorPattern, p.venue.floorBase, p.venue.floorAlt, maxAniso);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorPbr.map,
        roughnessMap: floorPbr.roughnessMap,
        bumpMap: floorPbr.bumpMap,
        bumpScale: 0.035,
        roughness: floorPbr.roughness,
        metalness: floorPbr.metalness,
      });
      floorMesh = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.14, 7.6), floorMat);
      floorMesh.position.set(0, -0.05, 0.2);
      floorMesh.receiveShadow = true;
      venueGroup.add(floorMesh);

      // Back & Left Walls
      const wallBackMat = new THREE.MeshStandardMaterial({
        color: isDark ? '#322B27' : p.venue.wallMain,
        roughness: 0.85,
        metalness: 0.02,
      });
      const wallSideMat = new THREE.MeshStandardMaterial({
        color: isDark ? '#2A2421' : p.venue.wallSide,
        roughness: 0.85,
        metalness: 0.02,
      });
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.3, 0.3), wallBackMat);
      backWall.position.set(0, 1.65, -3.55);
      backWall.castShadow = true;
      backWall.receiveShadow = true;
      venueGroup.add(backWall);

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.3, 7.6), wallSideMat);
      leftWall.position.set(-4.0, 1.65, 0.2);
      leftWall.castShadow = true;
      leftWall.receiveShadow = true;
      venueGroup.add(leftWall);

      // Baseboard trim
      const trimMat = new THREE.MeshStandardMaterial({
        color: p.goldenSignOwned ? '#F59E0B' : p.venue.roofColor,
        roughness: p.goldenSignOwned ? 0.2 : 0.48,
        metalness: p.goldenSignOwned ? 0.92 : 0.15,
      });
      const topTrimBack = new THREE.Mesh(new THREE.BoxGeometry(8.45, 0.22, 0.44), trimMat);
      topTrimBack.position.set(0, 3.32, -3.55);
      const topTrimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 7.85), trimMat);
      topTrimLeft.position.set(-4.0, 3.32, 0.2);
      venueGroup.add(topTrimBack, topTrimLeft);

      // Glass display window on left wall
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: isDark ? '#FDE68A' : '#E0F2FE',
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: isDark ? 0.55 : 0.42,
        emissive: isDark ? '#F59E0B' : '#000000',
        emissiveIntensity: isDark ? 0.45 : 0,
      });
      const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.7, 3.2), glassMat);
      winGlass.position.set(-3.98, 1.65, 0.6);
      venueGroup.add(winGlass);

      // Striped fabric awning
      const awningTex = createAwningTexture(p.goldenSignOwned ? '#F59E0B' : p.venue.roofColor, maxAniso);
      const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78 });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.12, 1.05), awningMat);
      awning.position.set(0.0, 2.86, -3.0);
      awning.rotation.x = 0.42;
      awning.castShadow = true;
      venueGroup.add(awning);

      // Crisp 3D Rooftop Signboard
      const signTitle = p.language === 'en' ? p.venue.nameEn : p.venue.nameTr;
      const signTex = createSignboardTexture(signTitle, p.venue.code, p.venue.accent, p.goldenSignOwned, isDark, maxAniso);
      signboardMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: isDark || p.goldenSignOwned ? signTex : null,
        emissive: isDark || p.goldenSignOwned ? new THREE.Color('#FFF3C4') : new THREE.Color('#000000'),
        emissiveIntensity: isDark ? 0.65 : p.goldenSignOwned ? 0.25 : 0,
        roughness: 0.35,
        metalness: p.goldenSignOwned ? 0.45 : 0.08,
      });
      const signBackMat = new THREE.MeshStandardMaterial({
        color: p.goldenSignOwned ? '#D97706' : '#334155',
        roughness: 0.3,
        metalness: p.goldenSignOwned ? 0.92 : 0.6,
      });
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.28, 0.22), [
        signBackMat,
        signBackMat,
        signBackMat,
        signBackMat,
        signboardMat,
        signBackMat,
      ]);
      signBoard.position.set(0.0, 4.18, -3.55);
      signBoard.castShadow = true;
      venueGroup.add(signBoard);

      // Signboard support posts
      for (const sx of [-1.7, 1.7]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.72, 10), signBackMat);
        post.position.set(sx, 3.55, -3.55);
        venueGroup.add(post);
      }

      // Unique Sector Animated Production Machine
      activeMachine = buildMachineGroup(p.venue.machineKind, p.venue.accent, metalTex);
      activeMachine.group.position.set(-2.25, 0, -2.0);
      venueGroup.add(activeMachine.group);

      // Pre-populate 3 product items on conveyor & 1 display item on sales counter so scene looks immediately alive
      for (let i = 0; i < 3; i++) {
        const item = createProductMesh(p.venue);
        item.position.set(0, 0.8 + i * 0.26, 0);
        conveyorGroup.add(item);
        conveyorItems.push(item);
      }
      const counterPreview = createProductMesh(p.venue);
      counterPreview.position.copy(COUNTER_POS).add(_v1.set(-0.45, 0.94, 0));
      scene.add(counterPreview);
      counterItems.push(counterPreview);

      // Re-tint street corner & lighting feel on theme change
      lamp1.bulbMat.emissiveIntensity = isDark ? 2.2 : 0.25;
      lamp2.bulbMat.emissiveIntensity = isDark ? 2.2 : 0.25;

      // Update sidewalk & asphalt dark/light subtly
      const stTex = createSidewalkTexture(maxAniso, isDark);
      sidewalkMat.map?.dispose();
      sidewalkMat.bumpMap?.dispose();
      sidewalkMat.map = stTex.map;
      sidewalkMat.bumpMap = stTex.bumpMap;
      sidewalkMat.needsUpdate = true;

      const aspTex = createAsphaltTexture(maxAniso, isDark);
      asphaltMat.map?.dispose();
      asphaltMat.bumpMap?.dispose();
      asphaltMat.map = aspTex.map;
      asphaltMat.bumpMap = aspTex.bumpMap;
      asphaltMat.needsUpdate = true;

      // Update staff uniform colors
      cashierActor.bodyPivot.children.forEach((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh && m.position.y > 0.7 && m.position.y < 0.9) {
          (m.material as THREE.MeshStandardMaterial).color?.set(p.venue.uniformColor);
        }
      });

      // Clear customer order sprites to match fresh venue
      for (const c of customers) {
        if (c.orderSprite) {
          c.char.root.remove(c.orderSprite);
          (c.orderSprite.material as THREE.SpriteMaterial).map?.dispose();
          c.orderSprite.material.dispose();
          c.orderSprite = null;
        }
      }
      rebuildFlagRef.current = false;
    };

    rebuildVenueGeometry();

    // Pre-compile shaders on real GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- INPUT: INVISIBLE TOUCH/DRAG JOYSTICK + TAP + WASD ---
    const joyVec = { x: 0, z: 0 };
    let dragging = false;
    let pointerDownPos = { x: 0, y: 0 };
    let dragDist = 0;
    const keysPressed = new Set<string>();

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      dragDist = 0;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      joyVec.x = 0;
      joyVec.z = 0;
      if (joystickHintRef.current) {
        joystickHintRef.current.style.opacity = '1';
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      dragDist = Math.max(dragDist, Math.hypot(dx, dy));
      if (dragDist > 8) {
        const maxR = 46;
        const clampedLen = Math.min(maxR, Math.hypot(dx, dy));
        const nx = (dx / Math.max(1, Math.hypot(dx, dy))) * (clampedLen / maxR);
        const ny = (dy / Math.max(1, Math.hypot(dx, dy))) * (clampedLen / maxR);
        // Convert screen drag axes into isometric world axes (camera sits at +X,+Z)
        joyVec.x = (nx + ny) * 0.7071;
        joyVec.z = (-nx + ny) * 0.7071;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      joyVec.x = 0;
      joyVec.z = 0;
      if (joystickHintRef.current) {
        joystickHintRef.current.style.opacity = '0';
      }
      if (dragDist < 12) {
        // Quick tap on canvas = sell/serve + collect cash bundles!
        const rect = renderer.domElement.getBoundingClientRect();
        const xNorm = (e.clientX - rect.left) / Math.max(1, rect.width);
        const yNorm = (e.clientY - rect.top) / Math.max(1, rect.height);
        const collectCount = Math.min(3, storedCashBundles);
        for (let i = 0; i < collectCount; i++) launchCashBundle(true);
        spawnParticles(bossPos.clone().add(_v2.set(0, 1.3, 0)), 'spark', 6, '#FBBF24');
        propsRef.current.onTapScene(xNorm, yNorm, collectCount > 0);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      keysPressed.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.delete(e.key.toLowerCase());
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // --- RESIZE OBSERVER ---
    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(160, Math.floor(rect.width));
      const h = Math.max(160, Math.floor(rect.height));
      renderer.setSize(w, h);
      const aspect = w / h;
      const viewSize = aspect < 0.9 ? 11.4 : aspect < 1.2 ? 9.8 : 8.6;
      camera.left = -viewSize * aspect;
      camera.right = viewSize * aspect;
      camera.top = viewSize;
      camera.bottom = -viewSize;
      camera.updateProjectionMatrix();
    };
    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    // --- ANIMATION LOOP (with Software WebGL pacing guard!) ---
    let frameId = 0;
    let disposed = false;
    let lastTs = performance.now();
    let elapsed = 0;
    let prodTimer = 0;
    let steamTimer = 0;
    let custSpawnTimer = 0.5;
    let serveCooldown = 0;
    let autoCashTimer = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync?.(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync?.(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const updateOrderBubble = (c: CustomerActor) => {
      if (c.orderRemaining <= 0) {
        if (c.orderSprite) {
          c.char.root.remove(c.orderSprite);
          (c.orderSprite.material as THREE.SpriteMaterial).map?.dispose();
          c.orderSprite.material.dispose();
          c.orderSprite = null;
        }
        return;
      }
      const icon = getProductIcon(propsRef.current.venue);
      const tex = createBadgeSpriteTexture(
        `${icon} ×${c.orderRemaining}`,
        c.kind === 'vip' ? '#FEF3C7' : '#FFFFFF',
        c.kind === 'vip' ? '#B45309' : '#0F172A',
        c.kind === 'vip' ? '#F59E0B' : propsRef.current.venue.accent,
      );
      if (!c.orderSprite) {
        c.orderSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
        );
        c.orderSprite.scale.set(1.5, 0.72, 1);
        c.orderSprite.position.set(0, 2.38, 0);
        c.char.root.add(c.orderSprite);
      } else {
        const sm = c.orderSprite.material as THREE.SpriteMaterial;
        sm.map?.dispose();
        sm.map = tex;
        sm.needsUpdate = true;
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const p = propsRef.current;
      const isDark = p.theme === 'dark';
      const speedMult = (p.turboActive ? 1.75 : 1) * (p.goldenHourActive ? 1.25 : 1);
      elapsed += dt;

      if (rebuildFlagRef.current) {
        rebuildVenueGeometry();
      }

      // Smooth Lighting Transition (Daylight <-> Night Mall)
      const bgTarget = isDark ? '#19181B' : p.goldenHourActive ? '#EFE3C2' : '#DCE7E3';
      _colorTarget.set(bgTarget);
      (scene.background as THREE.Color).lerp(_colorTarget, 1 - Math.exp(-3.5 * dt));
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }
      horizonMat.color.lerp(new THREE.Color(isDark ? '#232024' : '#C6D2CC'), 1 - Math.exp(-3 * dt));
      sunLight.intensity = THREE.MathUtils.damp(sunLight.intensity, isDark ? 0.52 : 1.9, 3, dt);
      hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, isDark ? 0.48 : 0.9, 3, dt);
      interiorLight.intensity = THREE.MathUtils.damp(interiorLight.intensity, isDark ? 3.2 : 1.35, 3, dt);

      // Animate moving street cars
      for (const car of cars) {
        car.group.position.x += car.speed * car.dir * dt;
        if (car.dir === 1 && car.group.position.x > 22) car.group.position.x = -22;
        if (car.dir === -1 && car.group.position.x < -22) car.group.position.x = 22;
      }

      // Animate Production Machine + squash & stretch upgrade spring
      if (activeMachine) {
        activeMachine.update(dt, elapsed, speedMult);
        const k = 120;
        const d = 14;
        const force = (1 - machineScaleCurr) * k - machineScaleVel * d;
        machineScaleVel += force * dt;
        machineScaleCurr += machineScaleVel * dt;
        const sy = Math.max(0.75, Math.min(1.4, machineScaleCurr));
        const sxz = 1 / Math.sqrt(sy);
        activeMachine.group.scale.set(sxz, sy, sxz);

        steamTimer -= dt * speedMult;
        if (steamTimer <= 0) {
          spawnParticles(activeMachine.group.position.clone().add(activeMachine.particleOrigin), 'steam', 1);
          steamTimer = 0.55;
        }
      }

      // Output Conveyor Product Tower (up to 6 visible)
      const prodRate = Math.max(0.35, 1.45 - Math.min(1.0, p.progress.counterLevel * 0.08)) / speedMult;
      prodTimer -= dt;
      if (prodTimer <= 0 && conveyorItems.length < 6) {
        prodTimer = prodRate;
        const item = createProductMesh(p.venue);
        const hIdx = conveyorItems.length;
        item.position.set(0, 0.8 + hIdx * 0.25, 0);
        conveyorGroup.add(item);
        conveyorItems.push(item);
      }
      maxBadge.visible = conveyorItems.length >= 6;
      if (maxBadge.visible) {
        maxBadge.position.y = 2.65 + Math.sin(elapsed * 5) * 0.1;
      }

      // --- BOSS MOVEMENT (Joystick + WASD) ---
      let mx = joyVec.x;
      let mz = joyVec.z;
      if (keysPressed.has('w') || keysPressed.has('arrowup')) { mx -= 0.7; mz -= 0.7; }
      if (keysPressed.has('s') || keysPressed.has('arrowdown')) { mx += 0.7; mz += 0.7; }
      if (keysPressed.has('a') || keysPressed.has('arrowleft')) { mx -= 0.7; mz += 0.7; }
      if (keysPressed.has('d') || keysPressed.has('arrowright')) { mx += 0.7; mz -= 0.7; }
      const mLen = Math.hypot(mx, mz);
      if (mLen > 1) { mx /= mLen; mz /= mLen; }

      const bossSpeed = 4.6 * (p.turboActive ? 1.25 : 1);
      const targetVx = mx * bossSpeed;
      const targetVz = mz * bossSpeed;
      bossVel.x = THREE.MathUtils.damp(bossVel.x, targetVx, 12, dt);
      bossVel.z = THREE.MathUtils.damp(bossVel.z, targetVz, 12, dt);

      bossPos.x = THREE.MathUtils.clamp(bossPos.x + bossVel.x * dt, -3.15, 3.65);
      bossPos.z = THREE.MathUtils.clamp(bossPos.z + bossVel.z * dt, -1.65, 5.15);
      boss.root.position.copy(bossPos);

      const bossMovingSpd = Math.hypot(bossVel.x, bossVel.z);
      if (bossMovingSpd > 0.2) {
        const desiredYaw = Math.atan2(bossVel.x, bossVel.z);
        let diff = desiredYaw - bossYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        bossYaw += diff * (1 - Math.exp(-12 * dt));
        boss.root.rotation.y = bossYaw;

        const walkPhase = elapsed * 11;
        const swing = Math.min(0.7, bossMovingSpd * 0.16);
        boss.leftLeg.rotation.x = Math.sin(walkPhase) * swing;
        boss.rightLeg.rotation.x = -Math.sin(walkPhase) * swing;
        boss.bodyPivot.position.y = Math.abs(Math.sin(walkPhase * 2)) * 0.06;
        if (bossCarriedItems.length > 0) {
          boss.leftArm.rotation.x = -1.15;
          boss.rightArm.rotation.x = -1.15;
        } else {
          boss.leftArm.rotation.x = -Math.sin(walkPhase) * swing * 0.8;
          boss.rightArm.rotation.x = Math.sin(walkPhase) * swing * 0.8;
        }
      } else {
        boss.leftLeg.rotation.x = THREE.MathUtils.damp(boss.leftLeg.rotation.x, 0, 10, dt);
        boss.rightLeg.rotation.x = THREE.MathUtils.damp(boss.rightLeg.rotation.x, 0, 10, dt);
        boss.bodyPivot.position.y = THREE.MathUtils.damp(boss.bodyPivot.position.y, 0, 10, dt);
        const armRest = bossCarriedItems.length > 0 ? -1.1 : 0;
        boss.leftArm.rotation.x = THREE.MathUtils.damp(boss.leftArm.rotation.x, armRest, 10, dt);
        boss.rightArm.rotation.x = THREE.MathUtils.damp(boss.rightArm.rotation.x, armRest, 10, dt);
      }

      // Spring Follow-Through Sway Physics on Boss Carried Stack!
      const sK = 95;
      const sD = 10;
      const targetSwayX = -bossVel.x * 0.035;
      const targetSwayZ = -bossVel.z * 0.035;
      bossSwayVelX += ((targetSwayX - bossSwayX) * sK - bossSwayVelX * sD) * dt;
      bossSwayVelZ += ((targetSwayZ - bossSwayZ) * sK - bossSwayVelZ * sD) * dt;
      bossSwayX += bossSwayVelX * dt;
      bossSwayZ += bossSwayVelZ * dt;
      for (let i = 0; i < bossCarriedItems.length; i++) {
        const it = bossCarriedItems[i];
        it.position.x = bossSwayX * (i * 0.45);
        it.position.z = bossSwayZ * (i * 0.45);
        it.position.y = i * 0.25;
        it.rotation.z = bossSwayX * (0.28 + i * 0.06);
      }

      // Boss Proximity Interactions: Pickup from Conveyor, Deliver to Counter, Collect Cash!
      if (bossPos.distanceTo(CONVEYOR_POS) < 2.05 && conveyorItems.length > 0 && bossCarriedItems.length < 6) {
        const picked = conveyorItems.pop()!;
        conveyorGroup.remove(picked);
        boss.carryAnchor.add(picked);
        picked.position.set(0, bossCarriedItems.length * 0.25, 0);
        bossCarriedItems.push(picked);
      }
      if (bossPos.distanceTo(COUNTER_POS) < 2.25 && bossCarriedItems.length > 0 && counterItems.length < 8) {
        const unit = bossCarriedItems.pop()!;
        const startWorld = new THREE.Vector3();
        unit.getWorldPosition(startWorld);
        boss.carryAnchor.remove(unit);
        scene.add(unit);
        unit.position.copy(startWorld);
        const endWorld = COUNTER_POS.clone().add(_v1.set(-0.45, 0.94 + counterItems.length * 0.25, 0));
        hoppingProducts.push({ mesh: unit, start: startWorld, end: endWorld, t: 0 });
        counterItems.push(unit);
      }
      if (bossPos.distanceTo(CASH_ZONE_POS) < 2.15 && storedCashBundles > 0) {
        autoCashTimer -= dt;
        if (autoCashTimer <= 0) {
          launchCashBundle(true);
          autoCashTimer = 0.08;
        }
      }

      // --- AUTO STAFF CARRIER LOOP (keeps shop alive when player isn't dragging) ---
      const staffTarget = staffState === 'to_conveyor' ? _v1.set(-0.15, 0, -0.8) : _v2.set(0.65, 0, 0.65);
      const sdX = staffTarget.x - staffPos.x;
      const sdZ = staffTarget.z - staffPos.z;
      const sDist = Math.hypot(sdX, sdZ);
      const staffSpd = (2.1 + Math.min(2.6, p.progress.staffProducer * 0.16)) * speedMult;
      if (sDist > 0.16) {
        staffPos.x += (sdX / sDist) * Math.min(sDist, staffSpd * dt);
        staffPos.z += (sdZ / sDist) * Math.min(sDist, staffSpd * dt);
        staffYaw = Math.atan2(sdX, sdZ);
        staffActor.root.rotation.y = staffYaw;
        const wp = elapsed * 10;
        staffActor.leftLeg.rotation.x = Math.sin(wp) * 0.52;
        staffActor.rightLeg.rotation.x = -Math.sin(wp) * 0.52;
        staffSwayX = Math.sin(wp) * 0.04;
      } else {
        staffActor.leftLeg.rotation.x = 0;
        staffActor.rightLeg.rotation.x = 0;
        if (staffState === 'to_conveyor' && conveyorItems.length > 0 && staffCarriedItems.length < 3) {
          const picked = conveyorItems.pop()!;
          conveyorGroup.remove(picked);
          staffActor.carryAnchor.add(picked);
          picked.position.set(0, staffCarriedItems.length * 0.25, 0);
          staffCarriedItems.push(picked);
          if (staffCarriedItems.length >= 2 || conveyorItems.length === 0) staffState = 'to_counter';
        } else if (staffState === 'to_counter' && staffCarriedItems.length > 0 && counterItems.length < 8) {
          const unit = staffCarriedItems.pop()!;
          const startWorld = new THREE.Vector3();
          unit.getWorldPosition(startWorld);
          staffActor.carryAnchor.remove(unit);
          scene.add(unit);
          unit.position.copy(startWorld);
          const endWorld = COUNTER_POS.clone().add(_v1.set(-0.45, 0.94 + counterItems.length * 0.25, 0));
          hoppingProducts.push({ mesh: unit, start: startWorld, end: endWorld, t: 0 });
          counterItems.push(unit);
          if (staffCarriedItems.length === 0) staffState = 'to_conveyor';
        } else if (staffState === 'to_counter' && staffCarriedItems.length === 0) {
          staffState = 'to_conveyor';
        }
      }
      staffActor.root.position.copy(staffPos);
      staffActor.leftArm.rotation.x = staffCarriedItems.length > 0 ? -1.1 : 0;
      staffActor.rightArm.rotation.x = staffCarriedItems.length > 0 ? -1.1 : 0;
      for (let i = 0; i < staffCarriedItems.length; i++) {
        staffCarriedItems[i].position.x = staffSwayX * i * 0.5;
        staffCarriedItems[i].position.y = i * 0.25;
      }

      // Animate hopping delivery products
      for (let i = hoppingProducts.length - 1; i >= 0; i--) {
        const hp = hoppingProducts[i];
        hp.t += dt * 4.2;
        if (hp.t >= 1) {
          hp.mesh.position.copy(hp.end);
          hoppingProducts.splice(i, 1);
        } else {
          hp.mesh.position.lerpVectors(hp.start, hp.end, hp.t);
          hp.mesh.position.y += Math.sin(hp.t * Math.PI) * 0.85;
        }
      }

      // --- CUSTOMERS & QUEUE ORDER BUBBLES ---
      const maxCust = Math.min(4, Math.max(2, Math.round(3 * p.npcDensityMult)));
      const inLine = customers.filter((c) => c.phase !== 'leaving');
      custSpawnTimer -= dt * (p.vipActive ? 2.4 : 1);
      if (custSpawnTimer <= 0 && inLine.length < maxCust) {
        custSpawnTimer = p.vipActive ? 1.0 : 2.3;
        const r = Math.random();
        const kind: CustomerActor['kind'] = p.vipActive
          ? (r < 0.7 ? 'vip' : 'critic')
          : r < 0.3 ? 'worker' : r < 0.55 ? 'youth' : r < 0.78 ? 'critic' : 'vip';
        const shirt = kind === 'vip' ? '#B45309' : kind === 'youth' ? '#E11D48' : kind === 'critic' ? '#475569' : '#0284C7';
        const char = buildArticulatedCharacter({
          shirtColor: shirt,
          hatStyle: kind === 'vip' ? 'crown' : kind === 'critic' ? 'bowler' : 'none',
          hatColor: '#F59E0B',
          goldTrim: kind === 'vip',
          scale: kind === 'vip' ? 1.04 : 0.96,
        });
        const pos = new THREE.Vector3(1.8 + (Math.random() - 0.5) * 1.4, 0, 7.6);
        char.root.position.copy(pos);
        scene.add(char.root);
        const slotIdx = Math.min(QUEUE_SLOTS.length - 1, inLine.length);
        customers.push({
          char,
          kind,
          pos,
          target: QUEUE_SLOTS[slotIdx].clone(),
          yaw: Math.PI,
          phase: 'entering',
          orderRemaining: kind === 'vip' ? 3 : 1 + Math.floor(Math.random() * 2),
          orderSprite: null,
          bobSeed: Math.random() * 6,
          speed: kind === 'worker' ? 2.6 : 2.0,
        });
      }

      // Re-index queue positions smoothly
      const queued = customers.filter((c) => c.phase !== 'leaving');
      queued.forEach((c, idx) => {
        c.target.copy(QUEUE_SLOTS[Math.min(idx, QUEUE_SLOTS.length - 1)]);
      });

      serveCooldown -= dt * speedMult;
      for (let i = customers.length - 1; i >= 0; i--) {
        const c = customers[i];
        const dx = c.target.x - c.pos.x;
        const dz = c.target.z - c.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.1) {
          c.pos.x += (dx / d) * Math.min(d, c.speed * dt);
          c.pos.z += (dz / d) * Math.min(d, c.speed * dt);
          c.yaw = Math.atan2(dx, dz);
          c.char.root.rotation.y = c.yaw;
          const wp = elapsed * 9 + c.bobSeed;
          c.char.leftLeg.rotation.x = Math.sin(wp) * 0.5;
          c.char.rightLeg.rotation.x = -Math.sin(wp) * 0.5;
          c.char.leftArm.rotation.x = -Math.sin(wp) * 0.35;
          c.char.rightArm.rotation.x = Math.sin(wp) * 0.35;
        } else {
          c.char.leftLeg.rotation.x = 0;
          c.char.rightLeg.rotation.x = 0;
          c.char.root.rotation.y = c.phase === 'leaving' ? 0 : Math.PI;
          if (c.phase === 'entering') {
            c.phase = 'queue';
          } else if (c.phase === 'leaving') {
            scene.remove(c.char.root);
            if (c.orderSprite) {
              (c.orderSprite.material as THREE.SpriteMaterial).map?.dispose();
              c.orderSprite.material.dispose();
            }
            disposeObjectTree(c.char.root);
            customers.splice(i, 1);
            continue;
          }
        }
        c.char.root.position.copy(c.pos);

        // Front-of-queue customer shows order bubble & gets served!
        const isFront = c === queued[0] && c.phase === 'queue' && d <= 0.15;
        if (isFront) {
          if (!c.orderSprite) updateOrderBubble(c);
          if (serveCooldown <= 0 && (counterItems.length > 0 || p.progress.staffCashier > 0)) {
            serveCooldown = 0.85;
            if (counterItems.length > 0) {
              const sold = counterItems.pop()!;
              scene.remove(sold);
              disposeObjectTree(sold);
            }
            c.orderRemaining -= 1;
            storedCashBundles = Math.min(28, storedCashBundles + (c.kind === 'vip' ? 3 : 1));
            syncCashPileVisuals();
            updateOrderBubble(c);
            if (c.orderRemaining <= 0) {
              c.phase = 'leaving';
              c.target.set(DOOR_POS.x + 1.8, 0, 7.6);
              spawnParticles(c.pos.clone().add(_v1.set(0, 1.5, 0)), 'spark', 7, '#10B981');
            }
          }
        } else if (c.orderSprite) {
          c.char.root.remove(c.orderSprite);
          (c.orderSprite.material as THREE.SpriteMaterial).map?.dispose();
          c.orderSprite.material.dispose();
          c.orderSprite = null;
        }
      }

      // Auto-tip collector flies bundles gently to Boss
      if (p.autoTipCollector && storedCashBundles > 4 && Math.random() < 0.08) {
        launchCashBundle(true);
      }

      // Cash combo timer reset
      if (cashComboTimer > 0) {
        cashComboTimer -= dt;
        if (cashComboTimer <= 0) cashPickupCombo = 0;
      }

      // Animate Parabolic Flying Banknotes
      for (let i = flyingBundles.length - 1; i >= 0; i--) {
        const fb = flyingBundles[i];
        fb.t += dt / fb.duration;
        if (fb.t >= 1) {
          scene.remove(fb.mesh);
          fb.mesh.geometry.dispose();
          (fb.mesh.material as THREE.Material).dispose();
          flyingBundles.splice(i, 1);
        } else {
          fb.mesh.position.lerpVectors(fb.start, fb.end, fb.t);
          fb.mesh.position.y += Math.sin(fb.t * Math.PI) * fb.arcHeight;
          fb.mesh.rotation.y += dt * 10;
          fb.mesh.rotation.z += dt * 6;
        }
      }

      // Animate Steam & Spark Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          scene.remove(pt.mesh);
          (pt.mesh.material as THREE.Material).dispose();
          particles.splice(i, 1);
          continue;
        }
        pt.mesh.position.addScaledVector(pt.vel, dt);
        if (pt.kind === 'spark') pt.vel.y -= 7.5 * dt;
        const alpha = 1 - pt.life / pt.maxLife;
        (pt.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
        const sc = pt.kind === 'steam' ? 0.8 + (pt.life / pt.maxLife) * 1.4 : alpha;
        pt.mesh.scale.setScalar(sc);
      }

      // Subtle Micro Screen Shake on Upgrade / Venue Open
      if (shakeIntensity > 0.004) {
        camera.position.set(
          camBasePos.x + (Math.random() - 0.5) * shakeIntensity,
          camBasePos.y + (Math.random() - 0.5) * shakeIntensity,
          camBasePos.z + (Math.random() - 0.5) * shakeIntensity,
        );
        shakeIntensity *= Math.exp(-12 * dt);
      } else {
        camera.position.copy(camBasePos);
        shakeIntensity = 0;
      }
      camera.lookAt(camLookTarget);

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      disposeObjectTree(scene);
      metalTex.dispose();
      cashTex.dispose();
      maxBadgeTex.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden select-none touch-none">
      {/* Isolated empty WebGL container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Subtle invisible joystick ring indicator only visible while dragging */}
      <div
        ref={joystickHintRef}
        className="pointer-events-none absolute bottom-10 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-stone-900/70 text-white text-[11px] font-semibold transition-opacity duration-150 opacity-0"
      >
        {language === 'en' ? 'Move Boss' : 'Patronu Yürüt'}
      </div>
    </div>
  );
}
