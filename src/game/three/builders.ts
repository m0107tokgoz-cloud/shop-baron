import * as THREE from 'three';
import type { MachineKind, SectorId } from '../types';

// --- 1. Articulated Stylized 3D Character (never a capsule/dot!) ---
export interface ArticulatedCharacter {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  carryAnchor: THREE.Group;
  headGroup: THREE.Group;
  shadowDisc: THREE.Mesh;
}

export interface CharacterOptions {
  shirtColor: string;
  pantsColor?: string;
  apronColor?: string;
  skinColor?: string;
  hairColor?: string;
  hatColor?: string;
  hatStyle?: 'none' | 'cap' | 'chef' | 'crown' | 'bowler' | 'executive';
  goldTrim?: boolean;
  scale?: number;
}

export function buildArticulatedCharacter(opts: CharacterOptions): ArticulatedCharacter {
  const root = new THREE.Group();
  const s = opts.scale ?? 1;

  // Soft contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.42, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({
    color: opts.skinColor ?? '#F3C6A5',
    roughness: 0.65,
    metalness: 0.02,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: opts.shirtColor,
    roughness: 0.72,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: opts.pantsColor ?? '#334155',
    roughness: 0.85,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: '#1C1917',
    roughness: 0.45,
    metalness: 0.12,
  });

  // Legs pivoted at hip height (y = 0.48)
  const makeLeg = (xOff: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xOff, 0.48, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.4, 0.19), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    legGroup.add(thigh);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.28), shoeMat);
    shoe.position.set(0, -0.43, 0.045);
    shoe.castShadow = true;
    legGroup.add(shoe);
    return legGroup;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);
  bodyPivot.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.3), shirtMat);
  torso.position.y = 0.78;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Optional apron / vest overlay
  if (opts.apronColor) {
    const apronMat = new THREE.MeshStandardMaterial({
      color: opts.apronColor,
      roughness: 0.62,
      metalness: opts.goldTrim ? 0.25 : 0.04,
    });
    const apronFront = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.05), apronMat);
    apronFront.position.set(0, 0.68, 0.155);
    apronFront.castShadow = true;
    bodyPivot.add(apronFront);

    // Apron pocket
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.04), shirtMat);
    pocket.position.set(0, 0.6, 0.18);
    bodyPivot.add(pocket);
  }

  // Gold lapel / rank trim for upgraded staff or boss
  if (opts.goldTrim) {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      roughness: 0.22,
      metalness: 0.9,
    });
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.04), goldMat);
    badge.position.set(0.14, 0.92, 0.17);
    bodyPivot.add(badge);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.07, 0.33), goldMat);
    belt.position.set(0, 0.52, 0);
    bodyPivot.add(belt);
  }

  // Arms pivoted at shoulder (y = 1.0)
  const makeArm = (xOff: number) => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 1.0, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.36, 0.16), shirtMat);
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    arm.add(sleeve);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinMat);
    hand.position.y = -0.4;
    hand.castShadow = true;
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-0.32);
  const rightArm = makeArm(0.32);
  bodyPivot.add(leftArm, rightArm);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.12, 0);
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.4), skinMat);
  head.position.y = 0.2;
  head.castShadow = true;
  headGroup.add(head);

  // Eyes (friendly expressive dark eyes)
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#1E1B18' });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.02), eyeMat);
  eyeL.position.set(-0.095, 0.22, 0.205);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.02), eyeMat);
  eyeR.position.set(0.095, 0.22, 0.205);
  headGroup.add(eyeL, eyeR);

  // Hair cap
  const hairMat = new THREE.MeshStandardMaterial({
    color: opts.hairColor ?? '#3B2F2F',
    roughness: 0.85,
    metalness: 0.02,
  });
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.43), hairMat);
  hairTop.position.set(0, 0.39, -0.01);
  hairTop.castShadow = true;
  headGroup.add(hairTop);

  // Hats
  if (opts.hatStyle && opts.hatStyle !== 'none') {
    const hatMat = new THREE.MeshStandardMaterial({
      color: opts.hatColor ?? '#F59E0B',
      roughness: opts.hatStyle === 'crown' ? 0.2 : 0.6,
      metalness: opts.hatStyle === 'crown' ? 0.92 : 0.08,
    });
    if (opts.hatStyle === 'cap' || opts.hatStyle === 'executive') {
      const dome = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.44), hatMat);
      dome.position.set(0, 0.46, 0);
      dome.castShadow = true;
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.045, 0.22), hatMat);
      brim.position.set(0, 0.4, 0.28);
      brim.castShadow = true;
      headGroup.add(dome, brim);
      if (opts.hatStyle === 'executive') {
        const emblem = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.08, 0.03),
          new THREE.MeshStandardMaterial({ color: '#FDE047', metalness: 0.95, roughness: 0.15 }),
        );
        emblem.position.set(0, 0.47, 0.225);
        headGroup.add(emblem);
      }
    } else if (opts.hatStyle === 'chef') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.16, 12), hatMat);
      band.position.y = 0.48;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), hatMat);
      puff.position.y = 0.64;
      puff.scale.set(1, 0.72, 1);
      puff.castShadow = true;
      headGroup.add(band, puff);
    } else if (opts.hatStyle === 'crown') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.12, 8), hatMat);
      base.position.y = 0.46;
      headGroup.add(base);
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), hatMat);
        spike.position.set(Math.cos(ang) * 0.15, 0.59, Math.sin(ang) * 0.15);
        headGroup.add(spike);
      }
    } else if (opts.hatStyle === 'bowler') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 16), hatMat);
      brim.position.y = 0.42;
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.24, 16), hatMat);
      dome.position.y = 0.54;
      headGroup.add(brim, dome);
    }
  }

  // Carry Stack Anchor (in front of chest!)
  const carryAnchor = new THREE.Group();
  carryAnchor.position.set(0, 0.68, 0.42);
  bodyPivot.add(carryAnchor);

  root.scale.setScalar(s);

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    carryAnchor,
    headGroup,
    shadowDisc,
  };
}

// --- 2. Sector-Unique 3D Carried Product Model ---
export function buildProductMesh(sectorId: SectorId, accentHex: string): THREE.Group {
  const g = new THREE.Group();
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45, metalness: 0.1 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#FFFBF5', roughness: 0.6, metalness: 0.02 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#B45309', roughness: 0.72, metalness: 0.02 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.25, metalness: 0.85 });

  if (sectorId === 'food') {
    // Takeaway cup + lid
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.26, 12), creamMat);
    cup.position.y = 0.13;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.135, 0.1, 12), accentMat);
    band.position.y = 0.13;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.04, 12), woodMat);
    lid.position.y = 0.27;
    cup.castShadow = true;
    g.add(cup, band, lid);
  } else if (sectorId === 'craft' || sectorId === 'decor' || sectorId === 'toys') {
    // Ribbons-wrapped wooden parcel box
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.3), woodMat);
    box.position.y = 0.11;
    box.castShadow = true;
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.23, 0.07), accentMat);
    tape.position.y = 0.11;
    g.add(box, tape);
  } else if (sectorId === 'art' || sectorId === 'cinema') {
    // Vinyl record / film reel case
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.3, metalness: 0.4 }));
    disc.position.y = 0.08;
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 12), accentMat);
    label.position.y = 0.08;
    g.add(disc, label);
  } else if (sectorId === 'nature' || sectorId === 'farm') {
    // Mini potted plant
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.16, 10), new THREE.MeshStandardMaterial({ color: '#C27451', roughness: 0.85 }));
    pot.position.y = 0.08;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.78 }));
    leaf.position.y = 0.22;
    g.add(pot, leaf);
  } else if (sectorId === 'tech' || sectorId === 'space' || sectorId === 'energy') {
    // Gleaming tech module / battery cell
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.26), metalMat);
    body.position.y = 0.09;
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.28), new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.4, roughness: 0.2 }));
    core.position.y = 0.12;
    g.add(body, core);
  } else if (sectorId === 'books' || sectorId === 'museum') {
    // Stacked hardcover folio
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.28), accentMat);
    cover.position.y = 0.07;
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.26), creamMat);
    pages.position.set(0.02, 0.07, 0);
    g.add(cover, pages);
  } else {
    // Premium wrapped gift/boutique box tinted to venue accent
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.28), creamMat);
    box.position.y = 0.1;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.06, 0.31), accentMat);
    lid.position.y = 0.19;
    box.castShadow = true;
    g.add(box, lid);
  }

  return g;
}

// --- 3. Composite Animated 3D Production Machine (20+ variants) ---
export interface AnimatedMachine {
  group: THREE.Group;
  update: (dt: number, elapsed: number, speedMult: number) => void;
  particleOrigin: THREE.Vector3;
}

export function buildMachineGroup(
  kind: MachineKind,
  accentHex: string,
  metalTex: THREE.CanvasTexture,
): AnimatedMachine {
  const group = new THREE.Group();
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.38, metalness: 0.22 });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#E2E8F0',
    map: metalTex,
    roughness: 0.24,
    metalness: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#D97706',
    roughness: 0.22,
    metalness: 0.92,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.45, metalness: 0.45 });

  // Heavy base plinth so every machine sits solidly flush on floor
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 1.55), darkMat);
  plinth.position.y = 0.425;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const plinthTrim = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.1, 1.62), accentMat);
  plinthTrim.position.y = 0.86;
  plinthTrim.castShadow = true;
  group.add(plinthTrim);

  const spinners: Array<{ obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }> = [];
  const pistons: Array<{ obj: THREE.Object3D; baseY: number; amp: number; speed: number; phase: number }> = [];
  let glowMat: THREE.MeshStandardMaterial | null = null;
  let particleOrigin = new THREE.Vector3(0, 1.9, 0);

  if (kind === 'espresso') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 1.05), steelMat);
    body.position.set(0, 1.38, -0.05);
    body.castShadow = true;
    group.add(body);
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.2, 18), brassMat);
    dome.rotation.z = Math.PI / 2;
    dome.position.set(0, 1.85, -0.05);
    dome.castShadow = true;
    group.add(dome);
    const spoutL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.3, 10), brassMat);
    spoutL.position.set(-0.35, 1.25, 0.56);
    const spoutR = spoutL.clone();
    spoutR.position.x = 0.35;
    group.add(spoutL, spoutR);
    // Spinning top grinder hopper
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.42, 12), accentMat);
    hopper.position.set(0.55, 2.05, 0.15);
    group.add(hopper);
    spinners.push({ obj: hopper, axis: 'y', speed: 2.2 });
    particleOrigin = new THREE.Vector3(0, 2.25, 0.1);
  } else if (kind === 'oven') {
    const arch = new THREE.Mesh(new THREE.SphereGeometry(0.86, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#B45309', roughness: 0.85 }));
    arch.position.set(0, 0.9, -0.05);
    arch.scale.set(1.1, 1.05, 0.88);
    arch.castShadow = true;
    group.add(arch);
    glowMat = new THREE.MeshStandardMaterial({ color: '#FB923C', emissive: '#EA580C', emissiveIntensity: 1.5, roughness: 0.3 });
    const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.14, 14), glowMat);
    mouth.rotation.x = Math.PI / 2;
    mouth.position.set(0, 1.15, 0.62);
    group.add(mouth);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.9, 12), darkMat);
    chimney.position.set(0, 1.95, -0.2);
    chimney.castShadow = true;
    group.add(chimney);
    particleOrigin = new THREE.Vector3(0, 2.5, -0.2);
  } else if (kind === 'gears') {
    const makeGear = (radius: number, thick: number, teeth: number, mat: THREE.Material) => {
      const gg = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thick, 18), mat);
      rim.rotation.x = Math.PI / 2;
      rim.castShadow = true;
      gg.add(rim);
      for (let i = 0; i < teeth; i++) {
        const ang = (i * Math.PI * 2) / teeth;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, thick + 0.02), mat);
        tooth.position.set(Math.cos(ang) * (radius + 0.06), Math.sin(ang) * (radius + 0.06), 0);
        tooth.rotation.z = ang;
        gg.add(tooth);
      }
      return gg;
    };
    const g1 = makeGear(0.5, 0.18, 10, brassMat);
    g1.position.set(-0.42, 1.55, 0.15);
    const g2 = makeGear(0.38, 0.18, 8, steelMat);
    g2.position.set(0.45, 1.32, 0.15);
    group.add(g1, g2);
    spinners.push({ obj: g1, axis: 'z', speed: 1.5 }, { obj: g2, axis: 'z', speed: -1.9 });
    particleOrigin = new THREE.Vector3(0, 2.1, 0.15);
  } else if (kind === 'vinyl') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 1.25), darkMat);
    deck.position.y = 1.05;
    group.add(deck);
    const platter = new THREE.Group();
    platter.position.set(-0.18, 1.24, 0);
    const vinyl = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.05, 24), new THREE.MeshStandardMaterial({ color: '#09090B', roughness: 0.2, metalness: 0.5 }));
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 16), accentMat);
    platter.add(vinyl, label);
    group.add(platter);
    spinners.push({ obj: platter, axis: 'y', speed: 2.8 });
    const speaker = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.85, 0.46), accentMat);
    speaker.position.set(0.62, 1.6, -0.15);
    speaker.castShadow = true;
    group.add(speaker);
    particleOrigin = new THREE.Vector3(0.62, 2.2, -0.15);
  } else if (kind === 'turbine' || kind === 'mill') {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.9, 12), steelMat);
    mast.position.set(0, 1.8, -0.1);
    mast.castShadow = true;
    group.add(mast);
    const hub = new THREE.Group();
    hub.position.set(0, 2.65, 0.12);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), accentMat);
    hub.add(cap);
    for (let i = 0; i < 3; i++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (i * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.04), steelMat);
      blade.position.y = 0.48;
      blade.castShadow = true;
      bladeWrap.add(blade);
      hub.add(bladeWrap);
    }
    group.add(hub);
    spinners.push({ obj: hub, axis: 'z', speed: 2.8 });
    particleOrigin = new THREE.Vector3(0, 2.8, 0.12);
  } else if (kind === 'ferris' || kind === 'carousel') {
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), steelMat);
    frameL.position.set(-0.62, 1.6, 0);
    const frameR = frameL.clone();
    frameR.position.x = 0.62;
    group.add(frameL, frameR);
    const wheel = new THREE.Group();
    wheel.position.set(0, 2.05, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.06, 10, 24), accentMat);
    wheel.add(rim);
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI * 2) / 6;
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.22), i % 2 === 0 ? brassMat : steelMat);
      pod.position.set(Math.cos(ang) * 0.68, Math.sin(ang) * 0.68, 0);
      wheel.add(pod);
    }
    group.add(wheel);
    spinners.push({ obj: wheel, axis: 'z', speed: 1.1 });
    particleOrigin = new THREE.Vector3(0, 2.75, 0);
  } else if (kind === 'server') {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.45, 0.9), darkMat);
    rack.position.set(0, 1.62, -0.05);
    rack.castShadow = true;
    group.add(rack);
    glowMat = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 1.2, roughness: 0.2 });
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.04), glowMat);
      strip.position.set(0, 1.2 + i * 0.28, 0.42);
      group.add(strip);
    }
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.55, 0.16), steelMat);
    arm.position.set(0.75, 1.5, 0.35);
    group.add(arm);
    pistons.push({ obj: arm, baseY: 1.55, amp: 0.22, speed: 3.4, phase: 0 });
    particleOrigin = new THREE.Vector3(0, 2.45, 0);
  } else {
    // Sleek composite press / artisan showcase machine with animated bobbing press & spinning top ring
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.95, 1.0), steelMat);
    housing.position.set(0, 1.38, -0.05);
    housing.castShadow = true;
    group.add(housing);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.42, 14), accentMat);
    piston.position.set(0, 1.98, 0);
    piston.castShadow = true;
    group.add(piston);
    pistons.push({ obj: piston, baseY: 1.98, amp: 0.16, speed: 3.0, phase: 0.4 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 10, 20), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 1.92, 0);
    group.add(ring);
    spinners.push({ obj: ring, axis: 'z', speed: 1.8 });
    particleOrigin = new THREE.Vector3(0, 2.35, 0);
  }

  return {
    group,
    particleOrigin,
    update: (dt: number, elapsed: number, speedMult: number) => {
      for (const sp of spinners) {
        sp.obj.rotation[sp.axis] += sp.speed * dt * speedMult;
      }
      for (const ps of pistons) {
        ps.obj.position.y = ps.baseY + Math.sin(elapsed * ps.speed * speedMult + ps.phase) * ps.amp;
      }
      if (glowMat) {
        glowMat.emissiveIntensity = 1.0 + Math.sin(elapsed * 5) * 0.35;
      }
    },
  };
}

// --- 4. Living Street Corner Props ---
export function buildStreetTree(dark: boolean, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: dark ? '#4A3728' : '#7C5335', roughness: 0.92 });
  const leafDark = new THREE.MeshStandardMaterial({ color: dark ? '#1E4631' : '#2D7A4D', roughness: 0.85 });
  const leafLight = new THREE.MeshStandardMaterial({ color: dark ? '#27593E' : '#409E63', roughness: 0.82 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.5, 8), trunkMat);
  trunk.position.y = 0.75;
  trunk.castShadow = true;
  g.add(trunk);

  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 1), leafDark);
  c1.position.set(0, 1.95, 0);
  c1.scale.set(1.05, 0.88, 1.05);
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.66, 1), leafLight);
  c2.position.set(0.35, 2.38, 0.2);
  c2.castShadow = true;
  const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), leafLight);
  c3.position.set(-0.35, 2.2, -0.15);
  c3.castShadow = true;
  g.add(c1, c2, c3);

  g.scale.setScalar(scale);
  return g;
}

export function buildStreetLamp(): { group: THREE.Group; bulbMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.78 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#FEF3C7',
    emissive: '#F59E0B',
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.35, 10), poleMat);
  base.position.y = 0.175;
  base.castShadow = true;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.1, 10), poleMat);
  pole.position.y = 1.9;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), poleMat);
  arm.position.set(0.28, 3.42, 0);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 12), poleMat);
  shade.position.set(0.56, 3.38, 0);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), bulbMat);
  bulb.position.set(0.56, 3.22, 0);
  group.add(base, pole, arm, shade, bulb);

  return { group, bulbMat };
}

export function buildMiniCar(bodyHex: string): THREE.Group {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color: bodyHex,
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 0.8,
  });
  const glass = new THREE.MeshStandardMaterial({ color: '#BAE6FD', roughness: 0.12, metalness: 0.25 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.85 });
  const lightMat = new THREE.MeshStandardMaterial({ color: '#FEF08A', emissive: '#FDE047', emissiveIntensity: 0.7 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.52, 1.05), paint);
  chassis.position.y = 0.44;
  chassis.castShadow = true;
  g.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.46, 0.94), paint);
  cabin.position.set(-0.1, 0.88, 0);
  cabin.castShadow = true;
  g.add(cabin);

  const win = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.32, 0.82), glass);
  win.position.set(-0.1, 0.88, 0);
  g.add(win);

  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12);
  wheelGeo.rotateX(Math.PI / 2);
  for (const [wx, wz] of [[-0.68, -0.52], [0.68, -0.52], [-0.68, 0.52], [0.68, 0.52]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.24, wz);
    w.castShadow = true;
    g.add(w);
  }

  for (const lz of [-0.32, 0.32]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.18), lightMat);
    hl.position.set(1.08, 0.48, lz);
    g.add(hl);
  }
  return g;
}

export function buildCashBundle(cashTex: THREE.CanvasTexture): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    map: cashTex,
    roughness: 0.55,
    metalness: 0.06,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.3), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
