export type AirlineBaseCode = 'LHE' | 'ISB' | 'KHI';
export type AirlineBaseSource = 'flight-catalog' | 'needs-review';

const BASES = new Set<AirlineBaseCode>(['LHE', 'ISB', 'KHI']);

export function resolveAirlineFlightBase(catalogBaseValue?: unknown): { base: AirlineBaseCode | null; source: AirlineBaseSource } {
  const catalogBase = String(catalogBaseValue ?? '').trim().toUpperCase();
  if (BASES.has(catalogBase as AirlineBaseCode)) {
    return { base: catalogBase as AirlineBaseCode, source: 'flight-catalog' };
  }
  return { base: null, source: 'needs-review' };
}

export function getAirlineBaseCity(baseValue: unknown): string | null {
  const base = String(baseValue ?? '').trim().toUpperCase();
  if (base === 'LHE') return 'Lahore';
  if (base === 'ISB') return 'Islamabad';
  if (base === 'KHI') return 'Karachi';
  return null;
}
