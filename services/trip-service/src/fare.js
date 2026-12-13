// Pure fare and distance logic, kept separate so it is easy to unit test.

/** Fare in rupees: first km flat, then per km for the rest. Rounded to the nearest rupee. */
export function fareRs(distanceM, rate) {
  const km = Math.max(0, distanceM) / 1000;
  const extraKm = Math.max(0, km - 1);
  return Math.round(rate.firstKmRs + extraKm * rate.perKmRs);
}

/** Great-circle distance in metres between two {lat,lng} points. */
export function haversineM(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const MAX_ACCURACY_M = 30; // ignore fuzzy GPS fixes
export const MAX_SPEED_MS = 22.2; // 80 km/h: faster than any tuk-tuk, so it is a GPS jump
export const MIN_STEP_M = 3; // ignore jitter while standing still

/**
 * Decide whether a new GPS point counts.
 * Returns { accept: boolean, addM: number, reason?: string }.
 */
export function evaluatePoint(last, p) {
  if (p.acc != null && p.acc > MAX_ACCURACY_M) return { accept: false, addM: 0, reason: 'low-accuracy' };
  if (!last) return { accept: true, addM: 0 };
  const d = haversineM(last, p);
  const dt = (p.ts - last.ts) / 1000;
  if (dt <= 0) return { accept: false, addM: 0, reason: 'out-of-order' };
  if (d / dt > MAX_SPEED_MS) return { accept: false, addM: 0, reason: 'too-fast' };
  if (d < MIN_STEP_M) return { accept: false, addM: 0, reason: 'jitter' };
  return { accept: true, addM: d };
}
