import type { AreaUnit, Units } from '../types';

export const SQFT_PER_M2 = 10.7639104167;
export const CM_PER_INCH = 2.54;
export const CM_PER_FOOT = 30.48;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round(value: number, digits = 0): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Convert a length in cm to feet and inches. */
export function cmToFtIn(cm: number): { ft: number; inches: number } {
  const totalInches = Math.max(0, Math.round(cm / CM_PER_INCH));
  return { ft: Math.floor(totalInches / 12), inches: totalInches % 12 };
}

export function ftInToCm(ft: number, inches: number): number {
  return (Math.max(0, ft) * 12 + Math.max(0, inches)) * CM_PER_INCH;
}

export function formatFeetInches(cm: number): string {
  const { ft, inches } = cmToFtIn(cm);
  return `${ft}' ${inches}"`;
}

export function formatMetric(cm: number): string {
  if (cm >= 100) {
    const m = cm / 100;
    return `${m.toFixed(m >= 10 ? 1 : 2)} m`;
  }
  return `${Math.round(cm)} cm`;
}

export function formatLength(cm: number, units: Units): string {
  return units === 'imperial' ? formatFeetInches(cm) : formatMetric(cm);
}

/** Compact length for the plan, with typographic prime marks. */
export function formatLengthCompact(cm: number, units: Units): string {
  if (units === 'imperial') {
    const { ft, inches } = cmToFtIn(cm);
    return `${ft}′ ${inches}″`;
  }
  if (cm >= 100) return `${(cm / 100).toFixed(2)} m`;
  return `${Math.round(cm)} cm`;
}

export function formatArea(areaM2: number, areaUnit: AreaUnit): string {
  if (areaUnit === 'm2') {
    return `${new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(areaM2)} m²`;
  }
  const sqft = areaM2 * SQFT_PER_M2;
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(sqft)} sq ft`;
}

export function formatSqft(sqft: number, maximumFractionDigits = 0): string {
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(sqft)} sq ft`;
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value >= 100 ? 0 : 2,
  }).format(value);
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

export function formatDateStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function compassLabel(degrees: number): string {
  const names = ['North', 'North-East', 'East', 'South-East', 'South', 'South-West', 'West', 'North-West'];
  const index = Math.round(((degrees % 360) + 360) % 360 / 45) % 8;
  return names[index];
}
