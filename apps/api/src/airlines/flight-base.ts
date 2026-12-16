export type AirlineBaseCode = 'LHE' | 'ISB' | 'KHI';
export type AirlineBaseSource = 'flight-catalog' | 'route-rule' | 'needs-review';

const BASES = new Set<AirlineBaseCode>(['LHE', 'ISB', 'KHI']);

export function resolveAirlineFlightBase(
  originValue: unknown,
  destinationValue: unknown,
  catalogBaseValue?: unknown,
): { base: AirlineBaseCode | null; source: AirlineBaseSource } {
  const origin = String(originValue ?? '').trim().toUpperCase();
  const destination = String(destinationValue ?? '').trim().toUpperCase();
  const endpoints = new Set([origin, destination]);

  // Airline rule: every sector touching LHE belongs to the LHE operating base,
  // including both legs of an LHE–ISB return pair.
  if (endpoints.has('LHE')) return { base: 'LHE', source: 'route-rule' };

  const catalogBase = String(catalogBaseValue ?? '').trim().toUpperCase();
  if (BASES.has(catalogBase as AirlineBaseCode)) {
    return { base: catalogBase as AirlineBaseCode, source: 'flight-catalog' };
  }

  const known = [...endpoints].filter(code => BASES.has(code as AirlineBaseCode));
  if (known.length === 1) return { base: known[0] as AirlineBaseCode, source: 'route-rule' };
  return { base: null, source: 'needs-review' };
}
