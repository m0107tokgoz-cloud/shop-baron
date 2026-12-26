/**
 * Unlimited-precision floating point BigNumber ({ m, e })
 * Represents value = m * 10^e where 1 <= |m| < 10 (or m=0, e=0).
 * Supports unbounded Tycoon wealth growth beyond Number.MAX_VALUE (1e308).
 */
export interface BigNum {
  m: number;
  e: number;
}

const SUFFIXES = [
  '',
  'K',
  'M',
  'B',
  'T',
  'Qa',
  'Qi',
  'Sx',
  'Sp',
  'Oc',
  'No',
  'Dc',
  'Ud',
  'Dd',
  'Td',
  'Qad',
  'Qid',
  'Sxd',
  'Spd',
  'Ocd',
  'Nod',
  'Vg',
  'Uvg',
  'Dvg',
  'Tvg',
  'Qavg',
  'Qivg',
  'Sxvg',
  'Spvg',
  'Ocvg',
  'Novg',
  'Tg',
];

export const BN_ZERO: BigNum = { m: 0, e: 0 };
export const BN_ONE: BigNum = { m: 1, e: 0 };

export function bnNormalize(m: number, e: number): BigNum {
  if (!Number.isFinite(m) || m === 0) return { m: 0, e: 0 };
  if (!Number.isFinite(e)) return { m: 0, e: 0 };
  const sign = m < 0 ? -1 : 1;
  let absM = Math.abs(m);
  let exp = Math.floor(e);
  if (absM !== 0) {
    const log = Math.floor(Math.log10(absM));
    if (log !== 0) {
      absM /= Math.pow(10, log);
      exp += log;
    }
    if (absM >= 10) {
      absM /= 10;
      exp += 1;
    } else if (absM < 1) {
      absM *= 10;
      exp -= 1;
    }
  }
  return { m: sign * absM, e: exp };
}

export function bn(val: number | BigNum): BigNum {
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val === 0) return { m: 0, e: 0 };
    return bnNormalize(val, 0);
  }
  return bnNormalize(val.m, val.e);
}

export function bnFromExp(mantissa: number, exponent: number): BigNum {
  return bnNormalize(mantissa, exponent);
}

export function bnToNumber(a: BigNum): number {
  if (a.m === 0) return 0;
  if (a.e > 300) return a.m > 0 ? Number.MAX_VALUE : -Number.MAX_VALUE;
  if (a.e < -300) return 0;
  return a.m * Math.pow(10, a.e);
}

export function bnCmp(a: BigNum, b: BigNum): number {
  const na = bnNormalize(a.m, a.e);
  const nb = bnNormalize(b.m, b.e);
  if (na.m === 0 && nb.m === 0) return 0;
  if (na.m > 0 && nb.m <= 0) return 1;
  if (na.m < 0 && nb.m >= 0) return -1;
  if (na.m === 0) return nb.m > 0 ? -1 : 1;
  const sign = na.m > 0 ? 1 : -1;
  if (na.e !== nb.e) return na.e > nb.e ? sign : -sign;
  if (Math.abs(na.m - nb.m) < 1e-12) return 0;
  return na.m > nb.m ? 1 : -1;
}

export function bnGte(a: BigNum, b: BigNum): boolean {
  return bnCmp(a, b) >= 0;
}

export function bnAdd(a: BigNum, b: BigNum): BigNum {
  if (a.m === 0) return { m: b.m, e: b.e };
  if (b.m === 0) return { m: a.m, e: a.e };
  const diff = a.e - b.e;
  if (diff > 15) return { m: a.m, e: a.e };
  if (diff < -15) return { m: b.m, e: b.e };
  if (diff >= 0) {
    return bnNormalize(a.m + b.m * Math.pow(10, -diff), a.e);
  }
  return bnNormalize(b.m + a.m * Math.pow(10, diff), b.e);
}

export function bnSub(a: BigNum, b: BigNum): BigNum {
  return bnAdd(a, { m: -b.m, e: b.e });
}

export function bnSubFloorZero(a: BigNum, b: BigNum): BigNum {
  if (bnCmp(a, b) <= 0) return { m: 0, e: 0 };
  return bnSub(a, b);
}

export function bnMul(a: BigNum, b: BigNum | number): BigNum {
  const bb = typeof b === 'number' ? bn(b) : b;
  if (a.m === 0 || bb.m === 0) return { m: 0, e: 0 };
  return bnNormalize(a.m * bb.m, a.e + bb.e);
}

export function bnDiv(a: BigNum, b: BigNum | number): BigNum {
  const bb = typeof b === 'number' ? bn(b) : b;
  if (a.m === 0 || bb.m === 0) return { m: 0, e: 0 };
  return bnNormalize(a.m / bb.m, a.e - bb.e);
}

export function bnPow(base: number, exp: number): BigNum {
  if (base <= 0) return { m: 0, e: 0 };
  if (exp === 0) return { m: 1, e: 0 };
  const log10Val = exp * Math.log10(base);
  const e = Math.floor(log10Val);
  const m = Math.pow(10, log10Val - e);
  return bnNormalize(m, e);
}

export function bnMax(a: BigNum, b: BigNum): BigNum {
  return bnCmp(a, b) >= 0 ? a : b;
}

export function bnFormat(raw: BigNum, decimals = 2): string {
  const n = bnNormalize(raw.m, raw.e);
  if (n.m === 0) return '0';
  const sign = n.m < 0 ? '-' : '';
  const abs = { m: Math.abs(n.m), e: n.e };

  if (abs.e < 0) {
    const v = bnToNumber(abs);
    if (v < 0.01) return `${sign}0`;
    return `${sign}${v.toFixed(v < 10 ? 1 : 0)}`;
  }

  if (abs.e < 3) {
    const v = abs.m * Math.pow(10, abs.e);
    if (v >= 100) return `${sign}${Math.floor(v).toString()}`;
    if (v >= 10) return `${sign}${v.toFixed(1).replace(/\.0$/, '')}`;
    return `${sign}${v.toFixed(v % 1 === 0 ? 0 : 1)}`;
  }

  const tier = Math.floor(abs.e / 3);
  if (tier < SUFFIXES.length) {
    const rem = abs.e - tier * 3;
    const scaled = abs.m * Math.pow(10, rem);
    const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : decimals;
    const numStr = scaled.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
    return `${sign}${numStr}${SUFFIXES[tier]}`;
  }

  return `${sign}${abs.m.toFixed(2)}e${abs.e}`;
}

export function bnParse(val: unknown): BigNum {
  if (!val) return { m: 0, e: 0 };
  if (typeof val === 'number') return bn(val);
  if (typeof val === 'object' && val !== null && 'm' in val && 'e' in val) {
    const obj = val as { m: unknown; e: unknown };
    return bnNormalize(Number(obj.m) || 0, Number(obj.e) || 0);
  }
  return { m: 0, e: 0 };
}
