import * as THREE from 'three';
import type { FloorPattern } from '../types';

function makeCanvas(w = 256, h = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function hexShift(hex: string, delta: number): string {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, delta);
  return `#${c.getHexString()}`;
}

export interface ProceduralFloorTextures {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughness: number;
  metalness: number;
}

export function createFloorPBR(
  pattern: FloorPattern,
  baseHex: string,
  altHex: string,
  maxAniso: number,
): ProceduralFloorTextures {
  const size = 256;
  const [cCol, ctx] = makeCanvas(size, size);
  const [cRough, rCtx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);

  let roughness = 0.72;
  let metalness = 0.04;

  // Fill defaults
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#B8B8B8';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#D0D0D0';
  bCtx.fillRect(0, 0, size, size);

  if (pattern === 'wood' || pattern === 'deck') {
    roughness = 0.62;
    const planks = 6;
    const pw = size / planks;
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = i % 2 === 0 ? baseHex : altHex;
      ctx.fillRect(0, i * pw, size, pw);

      // Subtle wood grain fibers
      ctx.strokeStyle = hexShift(i % 2 === 0 ? baseHex : altHex, -0.07);
      ctx.globalAlpha = 0.35;
      for (let g = 0; g < 16; g++) {
        const y = i * pw + (g / 16) * pw;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(size * 0.33, y + Math.sin(g + i) * 3, size * 0.66, y - Math.cos(g) * 3, size, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Plank seams
      ctx.fillStyle = 'rgba(40,28,18,0.28)';
      ctx.fillRect(0, i * pw, size, 2);
      bCtx.fillStyle = '#404040';
      bCtx.fillRect(0, i * pw, size, 3);
      rCtx.fillStyle = '#E8E8E8';
      rCtx.fillRect(0, i * pw, size, 3);
      rCtx.fillStyle = i % 2 === 0 ? '#969696' : '#A8A8A8';
      rCtx.fillRect(0, i * pw + 3, size, pw - 3);
    }
  } else if (pattern === 'checker' || pattern === 'tile' || pattern === 'marble') {
    roughness = pattern === 'marble' ? 0.32 : 0.48;
    metalness = pattern === 'marble' ? 0.08 : 0.02;
    const cells = pattern === 'checker' ? 4 : 2;
    const cs = size / cells;
    for (let x = 0; x < cells; x++) {
      for (let y = 0; y < cells; y++) {
        const isAlt = pattern === 'checker' ? (x + y) % 2 === 1 : false;
        ctx.fillStyle = isAlt ? altHex : baseHex;
        ctx.fillRect(x * cs, y * cs, cs, cs);

        if (pattern === 'marble') {
          ctx.strokeStyle = altHex;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x * cs, y * cs + cs * 0.2);
          ctx.quadraticCurveTo(x * cs + cs * 0.5, y * cs + cs * 0.8, x * cs + cs, y * cs + cs * 0.35);
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else {
          // Ceramic speckle
          for (let n = 0; n < 24; n++) {
            ctx.fillStyle = 'rgba(0,0,0,0.03)';
            ctx.fillRect(x * cs + ((n * 37) % cs), y * cs + ((n * 53) % cs), 2, 2);
          }
        }

        // Grout line
        ctx.strokeStyle = 'rgba(60, 55, 50, 0.24)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x * cs, y * cs, cs, cs);

        rCtx.fillStyle = pattern === 'marble' ? '#505050' : '#787878';
        rCtx.fillRect(x * cs + 2, y * cs + 2, cs - 4, cs - 4);
        rCtx.strokeStyle = '#EFEFEF';
        rCtx.lineWidth = 4;
        rCtx.strokeRect(x * cs, y * cs, cs, cs);

        bCtx.strokeStyle = '#383838';
        bCtx.lineWidth = 4;
        bCtx.strokeRect(x * cs, y * cs, cs, cs);
      }
    }
  } else if (pattern === 'steel') {
    roughness = 0.38;
    metalness = 0.65;
    // Brushed metal horizontal streaks
    for (let y = 0; y < size; y += 2) {
      const shade = ((y * 19) % 18) - 9;
      ctx.fillStyle = hexShift(baseHex, shade * 0.004);
      ctx.fillRect(0, y, size, 2);
    }
    ctx.strokeStyle = 'rgba(30,41,59,0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    bCtx.strokeStyle = '#555555';
    bCtx.lineWidth = 3;
    bCtx.strokeRect(2, 2, size - 4, size - 4);
    rCtx.fillStyle = '#626262';
    rCtx.fillRect(0, 0, size, size);
    // Corner rivets
    for (const [rx, ry] of [[14, 14], [size - 14, 14], [14, size - 14], [size - 14, size - 14]]) {
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = '#FFFFFF';
      bCtx.beginPath();
      bCtx.arc(rx, ry, 5, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (pattern === 'turf' || pattern === 'sand') {
    roughness = 0.92;
    metalness = 0.0;
    for (let i = 0; i < 650; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      ctx.fillStyle = i % 2 === 0 ? altHex : hexShift(baseHex, i % 3 === 0 ? 0.04 : -0.04);
      ctx.fillRect(x, y, pattern === 'turf' ? 3 : 2, pattern === 'turf' ? 7 : 2);
      bCtx.fillStyle = i % 2 === 0 ? '#E8E8E8' : '#A0A0A0';
      bCtx.fillRect(x, y, 2, 4);
    }
    rCtx.fillStyle = '#EAEAEA';
    rCtx.fillRect(0, 0, size, size);
  } else {
    // stone / terracotta
    roughness = 0.78;
    const rows = 4;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : size / 4;
      for (let c = -1; c < 3; c++) {
        const bx = c * (size / 2) + offset;
        ctx.fillStyle = (r + c) % 2 === 0 ? baseHex : altHex;
        ctx.fillRect(bx, r * rh, size / 2, rh);
        ctx.strokeStyle = 'rgba(50,40,35,0.22)';
        ctx.lineWidth = 3;
        ctx.strokeRect(bx, r * rh, size / 2, rh);
        bCtx.strokeStyle = '#484848';
        bCtx.lineWidth = 3;
        bCtx.strokeRect(bx, r * rh, size / 2, rh);
      }
    }
    rCtx.fillStyle = '#C8C8C8';
    rCtx.fillRect(0, 0, size, size);
  }

  return {
    map: finalizeColorTex(cCol, 4, 4, maxAniso),
    roughnessMap: finalizeDataTex(cRough, 4, 4, maxAniso),
    bumpMap: finalizeDataTex(cBump, 4, 4, maxAniso),
    roughness,
    metalness,
  };
}

export function createAsphaltTexture(maxAniso: number, dark: boolean): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const [cCol, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);

  ctx.fillStyle = dark ? '#24272B' : '#3C4148';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);

  // Fine mineral grain aggregate
  for (let i = 0; i < 1800; i++) {
    const x = (i * 97) % size;
    const y = (i * 53 + Math.floor(i / 4)) % size;
    const bright = (i * 13) % 28;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${0.03 + bright * 0.002})` : `rgba(0,0,0,${0.08 + bright * 0.002})`;
    ctx.fillRect(x, y, 2, 2);
    bCtx.fillStyle = i % 2 === 0 ? '#AAAAAA' : '#666666';
    bCtx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalizeColorTex(cCol, 6, 2, maxAniso),
    bumpMap: finalizeDataTex(cBump, 6, 2, maxAniso),
  };
}

export function createSidewalkTexture(maxAniso: number, dark: boolean): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const [cCol, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);

  const a = dark ? '#4D4742' : '#D5D0C7';
  const b = dark ? '#443E3A' : '#CAC4B9';
  const cells = 4;
  const cs = size / cells;

  for (let x = 0; x < cells; x++) {
    for (let y = 0; y < cells; y++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? a : b;
      ctx.fillRect(x * cs, y * cs, cs, cs);
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.35)' : 'rgba(90,82,72,0.28)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x * cs, y * cs, cs, cs);

      bCtx.fillStyle = '#CFCFCF';
      bCtx.fillRect(x * cs, y * cs, cs, cs);
      bCtx.strokeStyle = '#404040';
      bCtx.lineWidth = 4;
      bCtx.strokeRect(x * cs, y * cs, cs, cs);
    }
  }

  return {
    map: finalizeColorTex(cCol, 6, 6, maxAniso),
    bumpMap: finalizeDataTex(cBump, 6, 6, maxAniso),
  };
}

export function createBrushedMetalTexture(maxAniso: number, hex = '#CBD5E1'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) {
    ctx.fillStyle = y % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, 128, 1);
  }
  return finalizeColorTex(c, 2, 2, maxAniso);
}

export function createAwningTexture(accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? accentHex : '#FFFBF5';
    ctx.fillRect(i * sw, 0, sw, 128);
  }
  // Subtle fabric weave
  ctx.fillStyle = 'rgba(0,0,0,0.04)';
  for (let y = 0; y < 128; y += 4) ctx.fillRect(0, y, 256, 1);
  return finalizeColorTex(c, 2, 1, maxAniso);
}

export function createCashBundleTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 64);
  ctx.fillStyle = '#15803D';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#86EFAC';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 116, 52);
  ctx.fillStyle = '#166534';
  ctx.beginPath();
  ctx.arc(64, 32, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#DCFCE7';
  ctx.font = '700 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', 64, 33);
  // Crisp paper band across middle
  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(50, 0, 28, 64);
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 2;
  ctx.strokeRect(50, 0, 28, 64);
  return finalizeColorTex(c, 1, 1, maxAniso);
}

export function createSignboardTexture(
  title: string,
  code: string,
  accentHex: string,
  golden: boolean,
  dark: boolean,
  maxAniso: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  // Background
  ctx.fillStyle = golden ? '#FEF3C7' : dark ? '#241F1C' : '#FFFFFF';
  ctx.fillRect(0, 0, 512, 128);

  // Border frame
  ctx.strokeStyle = golden ? '#D97706' : accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 112);

  // Code kicker
  ctx.fillStyle = golden ? '#B45309' : accentHex;
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 256, 36);

  // Business Title (fit cleanly)
  ctx.fillStyle = golden ? '#78350F' : dark ? '#FAF6F0' : '#1C1917';
  let fontSize = 36;
  ctx.font = `700 ${fontSize}px "Bricolage Grotesque", sans-serif`;
  while (ctx.measureText(title).width > 452 && fontSize > 20) {
    fontSize -= 2;
    ctx.font = `700 ${fontSize}px "Bricolage Grotesque", sans-serif`;
  }
  ctx.fillText(title, 256, 80);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createBadgeSpriteTexture(
  label: string,
  bgHex: string,
  fgHex: string,
  borderHex = '#FFFFFF',
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.clearRect(0, 0, 256, 128);

  // Rounded bubble with pointer tail
  const x = 20;
  const y = 14;
  const w = 216;
  const h = 84;
  const r = 28;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.lineTo(144, y + h);
  ctx.lineTo(128, y + h + 22);
  ctx.lineTo(112, y + h);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();

  ctx.fillStyle = bgHex;
  ctx.fill();
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = fgHex;
  ctx.font = '700 40px "JetBrains Mono", "Plus Jakarta Sans", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 56);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
