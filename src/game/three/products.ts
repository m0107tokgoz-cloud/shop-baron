import * as THREE from 'three';
import type { SectorId, VenueDef } from '../types';

type ProductStyle =
  | 'coffee'
  | 'watch'
  | 'vinyl'
  | 'flower'
  | 'burger'
  | SectorId;

function hashVenue(id: number): number {
  let x = Math.imul(id ^ 0x9e3779b9, 2654435761) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 2246822507) >>> 0;
  x ^= x >>> 13;
  return x >>> 0;
}

function derivePalette(venue: VenueDef): {
  main: THREE.Color;
  accent: THREE.Color;
  alt: THREE.Color;
  variant: number;
} {
  const h = hashVenue(venue.id);
  const main = new THREE.Color(venue.wallMain || venue.roofColor || '#E7E5E4');
  const accent = new THREE.Color(venue.accent || '#0F766E');

  const hslM = { h: 0, s: 0, l: 0 };
  main.getHSL(hslM);
  const hueShiftM = (((h & 0xff) / 255) - 0.5) * 0.16;
  const satShiftM = ((((h >>> 8) & 0xff) / 255) - 0.5) * 0.22;
  const lightShiftM = ((((h >>> 16) & 0xff) / 255) - 0.5) * 0.14;
  main.setHSL(
    (hslM.h + hueShiftM + 1) % 1,
    THREE.MathUtils.clamp(hslM.s + satShiftM + 0.16, 0.26, 0.88),
    THREE.MathUtils.clamp(hslM.l + lightShiftM - 0.06, 0.34, 0.82),
  );

  const hslA = { h: 0, s: 0, l: 0 };
  accent.getHSL(hslA);
  const hueShiftA = ((((h >>> 4) & 0xff) / 255) - 0.5) * 0.14;
  const lightShiftA = ((((h >>> 12) & 0xff) / 255) - 0.5) * 0.12;
  accent.setHSL(
    (hslA.h + hueShiftA + 1) % 1,
    THREE.MathUtils.clamp(hslA.s + 0.1, 0.45, 0.96),
    THREE.MathUtils.clamp(hslA.l + lightShiftA, 0.3, 0.68),
  );

  const alt = accent.clone().offsetHSL(((h >>> 20) & 0x1f) / 160 + 0.09, -0.04, 0.1);
  return { main, accent, alt, variant: (h >>> 24) & 1 };
}

function normalizeVenueText(venue: VenueDef): string {
  return `${venue.nameTr} ${venue.nameEn} ${venue.tradeTr} ${venue.tradeEn}`.toLocaleLowerCase('tr-TR');
}

function hasPrefix(text: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|[^\\p{L}])${escaped}`, 'u');
  return re.test(text);
}

function hasExactWord(text: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|[^\\p{L}])${escaped}(?:$|[^\\p{L}])`, 'u');
  return re.test(text);
}

function resolveProductStyle(venue: VenueDef): ProductStyle {
  const text = normalizeVenueText(venue);

  // 1. Priority trade-specific matches
  if (
    hasPrefix(text, 'kahve') ||
    hasPrefix(text, 'kafe') ||
    hasPrefix(text, 'coffee') ||
    hasPrefix(text, 'cafe') ||
    hasPrefix(text, 'espresso') ||
    hasPrefix(text, 'latte') ||
    hasPrefix(text, 'cappuccino') ||
    hasPrefix(text, 'mocha') ||
    hasPrefix(text, 'barista') ||
    hasPrefix(text, 'roaster') ||
    hasPrefix(text, 'kavurma')
  ) {
    return 'coffee';
  }

  if (
    hasPrefix(text, 'saat') ||
    hasPrefix(text, 'watch') ||
    hasPrefix(text, 'clock') ||
    hasPrefix(text, 'horolog') ||
    hasPrefix(text, 'kronometre')
  ) {
    return 'watch';
  }

  if (
    (hasExactWord(text, 'plak') && !hasPrefix(text, 'plaka')) ||
    hasPrefix(text, 'vinil') ||
    hasPrefix(text, 'vinyl') ||
    hasPrefix(text, 'pikap') ||
    hasPrefix(text, 'turntable') ||
    (hasPrefix(text, 'record') && venue.sectorId === 'art') ||
    hasPrefix(text, 'müzik') ||
    hasPrefix(text, 'music')
  ) {
    return 'vinyl';
  }

  if (
    hasPrefix(text, 'çiçek') ||
    hasPrefix(text, 'flower') ||
    hasPrefix(text, 'floral') ||
    hasPrefix(text, 'florist') ||
    hasPrefix(text, 'buket') ||
    hasPrefix(text, 'bouquet') ||
    hasPrefix(text, 'greenhouse') ||
    hasPrefix(text, 'botanik') ||
    hasPrefix(text, 'botanic') ||
    hasPrefix(text, 'orkide') ||
    hasPrefix(text, 'orchid') ||
    hasPrefix(text, 'lavanta') ||
    (hasExactWord(text, 'sera') && !hasPrefix(text, 'seramik'))
  ) {
    return 'flower';
  }

  // Hamburger ONLY for direct burger venues
  if (hasPrefix(text, 'hamburger') || hasPrefix(text, 'burger')) {
    return 'burger';
  }

  // 2. Fallback to the exact 20-sector model
  return venue.sectorId;
}

const SECTOR_ICONS: Record<SectorId, [string, string]> = {
  food: ['🧁', '🥐'],
  craft: ['🧰', '🛠️'],
  fashion: ['👕', '🧣'],
  tech: ['💻', '📱'],
  art: ['🎨', '🎸'],
  nature: ['🪴', '🌱'],
  sports: ['⚽', '🎒'],
  maritime: ['🧭', '⚓'],
  space: ['🚀', '🛸'],
  spa: ['🧴', '🧼'],
  books: ['📚', '📖'],
  pets: ['🐾', '🦴'],
  toys: ['🧸', '🎁'],
  decor: ['📐', '🏠'],
  cinema: ['🎬', '🎞️'],
  energy: ['🔋', '⚡'],
  museum: ['🏛️', '🏺'],
  auto: ['🛞', '🔧'],
  farm: ['🧺', '🍯'],
  festival: ['🎭', '🎉'],
};

export function getProductIcon(venue: VenueDef): string {
  const style = resolveProductStyle(venue);
  if (style === 'coffee') return '☕';
  if (style === 'watch') return '⌚';
  if (style === 'vinyl') return '🎵';
  if (style === 'flower') return '💐';
  if (style === 'burger') return '🍔';
  const pair = SECTOR_ICONS[style];
  return pair[hashVenue(venue.id) & 1];
}

function matStd(
  color: THREE.ColorRepresentation,
  roughness = 0.55,
  metalness = 0.08,
  emissive?: THREE.ColorRepresentation,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissive ?? 0x000000,
    emissiveIntensity,
  });
}

function shadow(mesh: THREE.Mesh): THREE.Mesh {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createProductMesh(venue: VenueDef): THREE.Group {
  const g = new THREE.Group();
  const style = resolveProductStyle(venue);
  const { main, accent, alt, variant } = derivePalette(venue);

  const creamMat = matStd('#FAF6EE', 0.62, 0.02);
  const darkMat = matStd('#1E1B18', 0.42, 0.25);
  const metalMat = matStd('#CBD5E1', 0.24, 0.85);
  const goldMat = matStd('#D97706', 0.26, 0.88);
  const woodMat = matStd('#A16207', 0.72, 0.04);
  const kraftMat = matStd('#B07D4F', 0.82, 0.02);
  const mainMat = matStd(main, 0.5, 0.08);
  const accentMat = matStd(accent, 0.42, 0.14);
  const altMat = matStd(alt, 0.48, 0.1);

  switch (style) {
    // --- Priority 1: Coffee / Cafe ---
    case 'coffee': {
      const cup = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.105, 0.24, 14), creamMat));
      cup.position.y = 0.12;
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.136, 0.121, 0.1, 14), kraftMat);
      sleeve.position.y = 0.115;
      const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.136, 0.022, 14), accentMat);
      emblem.position.y = 0.115;
      const lidBase = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.154, 0.032, 14), darkMat));
      lidBase.position.y = 0.245;
      const lidTop = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.148, 0.026, 14), darkMat);
      lidTop.position.y = 0.272;
      g.add(cup, sleeve, emblem, lidBase, lidTop);
      break;
    }

    // --- Priority 2: Watch / Clock / Horology ---
    case 'watch': {
      const velvetMat = matStd('#14532D', 0.82, 0.06);
      const box = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.28), velvetMat));
      box.position.y = 0.07;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.02, 0.29), goldMat);
      trim.position.y = 0.105;
      const bezel = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 18), goldMat));
      bezel.position.set(0, 0.155, 0);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.043, 18), creamMat);
      dial.position.set(0, 0.157, 0);
      const hand1 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.055), darkMat);
      hand1.position.set(0, 0.184, -0.015);
      const hand2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.01, 0.012), accentMat);
      hand2.position.set(0.016, 0.184, 0);
      g.add(box, trim, bezel, dial, hand1, hand2);
      break;
    }

    // --- Priority 3: Vinyl / Record / Music ---
    case 'vinyl': {
      const sleeve = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.28), mainMat));
      sleeve.position.set(-0.04, 0.08, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.044, 0.282), accentMat);
      stripe.position.set(-0.14, 0.08, 0);
      const vinyl = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.024, 20), matStd('#141418', 0.24, 0.45)));
      vinyl.position.set(0.08, 0.095, 0);
      const label = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.028, 16), accentMat);
      label.position.set(0.08, 0.096, 0);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.032, 10), creamMat);
      hole.position.set(0.08, 0.097, 0);
      g.add(sleeve, stripe, vinyl, label, hole);
      break;
    }

    // --- Priority 4: Flower / Greenhouse / Botany ---
    case 'flower': {
      const potMat = matStd('#C26A4A', 0.85, 0.02);
      const stemMat = matStd('#15803D', 0.72, 0.02);
      const pot = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.09, 0.15, 12), potMat));
      pot.position.y = 0.075;
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.13, 0.03, 12), potMat);
      lip.position.y = 0.148;
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.015, 10), matStd('#452C1E', 0.95));
      soil.position.y = 0.16;
      g.add(pot, lip, soil);

      const blooms: Array<[number, number, number, THREE.Material]> = [
        [0, 0.27, 0, accentMat],
        [-0.075, 0.24, 0.04, altMat],
        [0.075, 0.235, -0.045, mainMat],
      ];
      for (const [bx, by, bz, bMat] of blooms) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), stemMat);
        stem.position.set(bx * 0.7, by - 0.07, bz * 0.7);
        const flower = shadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.056, 0), bMat));
        flower.position.set(bx, by, bz);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), matStd('#FACC15', 0.55));
        core.position.set(bx, by + 0.04, bz);
        g.add(stem, flower, core);
      }
      break;
    }

    // --- Direct Burger Shops ONLY ---
    case 'burger': {
      const bunBottom = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.06, 14), matStd('#E09F3E', 0.78)));
      bunBottom.position.y = 0.03;
      const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.055, 14), matStd('#5C3422', 0.85));
      patty.position.y = 0.088;
      const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.24), matStd('#FACC15', 0.6));
      cheese.position.y = 0.125;
      cheese.rotation.y = Math.PI / 4;
      const lettuce = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 10), matStd('#22C55E', 0.8));
      lettuce.position.y = 0.142;
      const bunTop = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), matStd('#E09F3E', 0.72)));
      bunTop.position.y = 0.15;
      bunTop.scale.set(1, 0.68, 1);
      g.add(bunBottom, patty, cheese, lettuce, bunTop);
      break;
    }

    // --- Sector 1: Food & Beverage (ceramic cup OR ribboned pastry box) ---
    case 'food': {
      if (variant === 0) {
        const mug = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.12, 0.22, 14), mainMat));
        mug.position.y = 0.11;
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.025, 14), creamMat);
        rim.position.y = 0.21;
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 12, Math.PI), accentMat);
        handle.position.set(0.13, 0.11, 0);
        handle.rotation.z = -Math.PI / 2;
        g.add(mug, rim, handle);
      } else {
        const box = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.26), creamMat));
        box.position.y = 0.08;
        const ribX = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.168, 0.045), accentMat);
        ribX.position.y = 0.082;
        const ribZ = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.168, 0.27), accentMat);
        ribZ.position.y = 0.082;
        const bow = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), altMat);
        bow.position.y = 0.185;
        g.add(box, ribX, ribZ, bow);
      }
      break;
    }

    // --- Sector 2: Craft & Repair (metal toolbox / brass parts box) ---
    case 'craft': {
      const body = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.22), variant === 0 ? accentMat : mainMat));
      body.position.y = 0.09;
      const lid = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 0.23), variant === 0 ? metalMat : goldMat));
      lid.position.y = 0.2;
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.05, 0.03), goldMat);
      latch.position.set(0, 0.165, 0.115);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.03), darkMat);
      handle.position.y = 0.26;
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.045, 0.025), darkMat);
      postL.position.set(-0.068, 0.235, 0);
      const postR = postL.clone();
      postR.position.x = 0.068;
      g.add(body, lid, latch, handle, postL, postR);
      break;
    }

    // --- Sector 3: Fashion & Textile (folded garment/fabric stack + tag) ---
    case 'fashion': {
      const layer1 = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.26), mainMat));
      layer1.position.y = 0.04;
      const layer2 = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.075, 0.24), accentMat));
      layer2.position.y = 0.12;
      const layer3 = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.22), creamMat));
      layer3.position.y = 0.19;
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.235, 0.265), altMat);
      tie.position.y = 0.115;
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.09), goldMat);
      tag.position.set(0.09, 0.23, 0.06);
      tag.rotation.y = 0.4;
      g.add(layer1, layer2, layer3, tie, tag);
      break;
    }

    // --- Sector 4: Tech & Robotics (glossy electronic device box) ---
    case 'tech': {
      const chassis = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.17, 0.24), darkMat));
      chassis.position.y = 0.085;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.03, 0.25), metalMat);
      frame.position.y = 0.16;
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.02, 0.14),
        matStd(accent, 0.15, 0.2, accent, 0.55),
      );
      screen.position.y = 0.18;
      const led = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.02, 8),
        matStd('#38BDF8', 0.2, 0.1, '#38BDF8', 0.75),
      );
      led.position.set(0.11, 0.10, 0.12);
      led.rotation.x = Math.PI / 2;
      g.add(chassis, frame, screen, led);
      break;
    }

    // --- Sector 5: Art & Music (paint palette OR instrument case) ---
    case 'art': {
      if (variant === 0) {
        const board = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.04, 16), woodMat));
        board.scale.set(1.12, 1, 0.88);
        board.position.y = 0.06;
        const dots: Array<[number, number, THREE.ColorRepresentation]> = [
          [-0.08, -0.05, accent],
          [0.01, -0.075, alt],
          [0.09, -0.03, '#EF4444'],
          [0.07, 0.055, '#FACC15'],
        ];
        for (const [dx, dz, col] of dots) {
          const dab = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.025, 10), matStd(col, 0.32, 0.05));
          dab.position.set(dx, 0.086, dz);
          g.add(dab);
        }
        const brush = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.28, 6), mainMat);
        brush.rotation.z = Math.PI / 2.2;
        brush.position.set(0.03, 0.12, 0.05);
        g.add(board, brush);
      } else {
        const kase = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.2), mainMat));
        kase.position.y = 0.07;
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.148, 0.21), accentMat);
        band.position.set(-0.08, 0.072, 0);
        const band2 = band.clone();
        band2.position.x = 0.08;
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.03), darkMat);
        handle.position.set(0, 0.16, 0);
        g.add(kase, band, band2, handle);
      }
      break;
    }

    // --- Sector 6: Nature & Botany (potted plant OR kraft seed packet) ---
    case 'nature': {
      if (variant === 0) {
        const pot = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.095, 0.15, 12), matStd('#C27451', 0.85)));
        pot.position.y = 0.075;
        const bush1 = shadow(new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), matStd('#16A34A', 0.78)));
        bush1.position.y = 0.21;
        const bush2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), accentMat);
        bush2.position.set(0.06, 0.25, 0.04);
        g.add(pot, bush1, bush2);
      } else {
        const bag = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.1), kraftMat));
        bag.position.y = 0.13;
        const seal = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.045, 0.11), accentMat);
        seal.position.y = 0.24;
        const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), matStd('#22C55E', 0.7));
        emblem.position.set(0, 0.13, 0.052);
        emblem.scale.set(1, 1.2, 0.3);
        g.add(bag, seal, emblem);
      }
      break;
    }

    // --- Sector 7: Sports & Adventure (duffle bag OR sport ball) ---
    case 'sports': {
      if (variant === 0) {
        const bag = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 14), mainMat));
        bag.rotation.z = Math.PI / 2;
        bag.position.y = 0.11;
        const strap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.116, 0.04, 14), accentMat);
        strap1.rotation.z = Math.PI / 2;
        strap1.position.set(-0.085, 0.11, 0);
        const strap2 = strap1.clone();
        strap2.position.x = 0.085;
        const topHandle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 6, 12, Math.PI), darkMat);
        topHandle.position.y = 0.21;
        g.add(bag, strap1, strap2, topHandle);
      } else {
        const ball = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), mainMat));
        ball.position.y = 0.135;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.014, 6, 18), accentMat);
        ring.position.y = 0.135;
        const ring2 = ring.clone();
        ring2.rotation.y = Math.PI / 2;
        g.add(ball, ring, ring2);
      }
      break;
    }

    // --- Sector 8: Maritime (rope-bound sailor chest / compass box) ---
    case 'maritime': {
      const chest = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.19, 0.24), woodMat));
      chest.position.y = 0.095;
      const rope1 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.205, 0.255), creamMat);
      rope1.position.set(-0.1, 0.098, 0);
      const rope2 = rope1.clone();
      rope2.position.x = 0.1;
      const compass = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.032, 14), goldMat);
      compass.position.y = 0.205;
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.036, 14), accentMat);
      face.position.y = 0.207;
      g.add(chest, rope1, rope2, compass, face);
      break;
    }

    // --- Sector 9: Space & Aviation (silver orbital capsule box) ---
    case 'space': {
      const base = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.26), darkMat));
      base.position.y = 0.04;
      const pod = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, 0.2, 14), metalMat));
      pod.position.y = 0.18;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.118, 0.038, 14), accentMat);
      stripe.position.y = 0.145;
      const windowMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.038, 10, 10),
        matStd('#38BDF8', 0.15, 0.4, '#38BDF8', 0.45),
      );
      windowMesh.position.set(0, 0.2, 0.09);
      g.add(base, pod, stripe, windowMesh);
      break;
    }

    // --- Sector 10: Health & Spa (glass serum bottle + rolled towel) ---
    case 'spa': {
      const towel = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 12), creamMat));
      towel.rotation.z = Math.PI / 2;
      towel.position.set(0.02, 0.075, 0.07);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.079, 0.079, 0.045, 12), accentMat);
      band.rotation.z = Math.PI / 2;
      band.position.set(0.02, 0.075, 0.07);
      const bottle = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.19, 12), matStd(main, 0.2, 0.15)));
      bottle.position.set(-0.04, 0.095, -0.06);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.06, 10), goldMat);
      cap.position.set(-0.04, 0.215, -0.06);
      g.add(towel, band, bottle, cap);
      break;
    }

    // --- Sector 11: Books & Stationery (colorful bound book stack) ---
    case 'books': {
      const specs: Array<[number, number, number, THREE.Material]> = [
        [0.04, 0.34, 0.26, mainMat],
        [0.115, 0.31, 0.24, accentMat],
        [0.185, 0.28, 0.22, altMat],
      ];
      for (let i = 0; i < specs.length; i++) {
        const [y, w, d, m] = specs[i];
        const cover = shadow(new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), m));
        cover.position.y = y;
        cover.rotation.y = (i - 1) * 0.1;
        const pages = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 0.052, d - 0.02), creamMat);
        pages.position.set(0.015, y, 0);
        pages.rotation.y = (i - 1) * 0.1;
        g.add(cover, pages);
      }
      break;
    }

    // --- Sector 12: Pet Care (paw-stamped pet supply box) ---
    case 'pets': {
      const bag = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.23, 0.2), mainMat));
      bag.position.y = 0.115;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.045, 0.21), accentMat);
      top.position.y = 0.22;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 10), creamMat);
      pad.rotation.x = Math.PI / 2;
      pad.position.set(0, 0.11, 0.1);
      for (const tx of [-0.038, 0, 0.038]) {
        const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 8), creamMat);
        toe.rotation.x = Math.PI / 2;
        toe.position.set(tx, 0.16, 0.1);
        g.add(toe);
      }
      g.add(bag, top, pad);
      break;
    }

    // --- Sector 13: Toys & Hobby (colorful ribbon gift box with bow) ---
    case 'toys': {
      const box = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.28), mainMat));
      box.position.y = 0.1;
      const lid = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.305, 0.05, 0.305), accentMat));
      lid.position.y = 0.205;
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.312, 0.23, 0.045), altMat);
      r1.position.y = 0.115;
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.23, 0.312), altMat);
      r2.position.y = 0.115;
      const bowL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), goldMat);
      bowL.position.set(-0.04, 0.25, 0);
      const bowR = bowL.clone();
      bowR.position.x = 0.04;
      g.add(box, lid, r1, r2, bowL, bowR);
      break;
    }

    // --- Sector 14: Architecture & Decor (blueprint tube + swatch box) ---
    case 'decor': {
      const swatchBox = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.24), mainMat));
      swatchBox.position.set(0, 0.06, -0.02);
      const swatchTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.16), accentMat);
      swatchTop.position.set(-0.05, 0.13, -0.02);
      const tube = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.36, 12), matStd('#2563EB', 0.45)));
      tube.rotation.z = Math.PI / 2;
      tube.position.set(0, 0.165, 0.08);
      const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.035, 12), creamMat);
      cap1.rotation.z = Math.PI / 2;
      cap1.position.set(-0.175, 0.165, 0.08);
      const cap2 = cap1.clone();
      cap2.position.x = 0.175;
      g.add(swatchBox, swatchTop, tube, cap1, cap2);
      break;
    }

    // --- Sector 15: Cinema & Stage (film reel canister + mini clapperboard) ---
    case 'cinema': {
      const reel = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.07, 18), metalMat));
      reel.position.y = 0.035;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.082, 12), accentMat);
      hub.position.y = 0.038;
      const slate = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.035), darkMat));
      slate.position.set(0, 0.145, 0.04);
      slate.rotation.x = -0.25;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.038, 0.04), creamMat);
      bar.position.set(0, 0.215, 0.022);
      bar.rotation.z = 0.12;
      g.add(reel, hub, slate, bar);
      break;
    }

    // --- Sector 16: Energy & Recycling (green-yellow battery/panel module) ---
    case 'energy': {
      const cell = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.17, 0.22), matStd('#15803D', 0.42, 0.22)));
      cell.position.y = 0.085;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.05, 0.23),
        matStd('#FACC15', 0.25, 0.15, '#EAB308', 0.35),
      );
      stripe.position.y = 0.09;
      const termL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 10), metalMat);
      termL.position.set(-0.09, 0.19, 0);
      const termR = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 10), goldMat);
      termR.position.set(0.09, 0.19, 0);
      g.add(cell, stripe, termL, termR);
      break;
    }

    // --- Sector 17: Museum & Collection (glass cloche display box) ---
    case 'museum': {
      const plinth = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), darkMat));
      plinth.position.y = 0.05;
      const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.02, 0.31), goldMat);
      goldTrim.position.y = 0.1;
      const relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), accentMat);
      relic.position.y = 0.175;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.115, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: '#E0F2FE',
          roughness: 0.08,
          metalness: 0.1,
          transparent: true,
          opacity: 0.42,
        }),
      );
      dome.position.y = 0.11;
      dome.scale.set(1, 1.25, 1);
      g.add(plinth, goldTrim, relic, dome);
      break;
    }

    // --- Sector 18: Automotive & Transport (parts crate / wheel hubcap) ---
    case 'auto': {
      const crate = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.28), mainMat));
      crate.position.y = 0.07;
      const tire = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.08, 16), darkMat));
      tire.position.y = 0.18;
      const hubcap = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.088, 14), metalMat);
      hubcap.position.y = 0.18;
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.095, 8), accentMat);
      nut.position.y = 0.182;
      g.add(crate, tire, hubcap, nut);
      break;
    }

    // --- Sector 19: Farm & Food Workshop (wooden harvest crate / preserve jar) ---
    case 'farm': {
      if (variant === 0) {
        const crate = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.24), woodMat));
        crate.position.y = 0.07;
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.025, 0.25), kraftMat);
        rim.position.y = 0.135;
        for (const [fx, fz, fm] of [
          [-0.08, -0.02, accentMat],
          [0.02, 0.03, altMat],
          [0.09, -0.03, mainMat],
        ] as Array<[number, number, THREE.Material]>) {
          const fruit = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), fm));
          fruit.position.set(fx, 0.17, fz);
          g.add(fruit);
        }
        g.add(crate, rim);
      } else {
        const jar = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.22, 14), mainMat));
        jar.position.y = 0.11;
        const label = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.085, 14), creamMat);
        label.position.y = 0.1;
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 14), accentMat);
        lid.position.y = 0.23;
        g.add(jar, label, lid);
      }
      break;
    }

    // --- Sector 20: Festival & Entertainment (confetti/mask gift box) ---
    case 'festival': {
      const box = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.26), mainMat));
      box.position.y = 0.09;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.055, 0.27), accentMat);
      stripe.position.y = 0.09;
      const lid = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.28), altMat));
      lid.position.y = 0.195;
      const starTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 0), goldMat);
      starTop.position.y = 0.265;
      starTop.rotation.y = Math.PI / 4;
      g.add(box, stripe, lid, starTop);
      break;
    }
  }

  return g;
}
