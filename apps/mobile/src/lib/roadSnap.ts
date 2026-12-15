type Coordinate = { latitude: number; longitude: number };
type CachedSnap = { coordinate: Coordinate; cachedAt: number };

const cache = new Map<string, CachedSnap>();
const pending = new Map<string, Promise<Coordinate>>();
const CACHE_TTL_MS = 10 * 60_000;
const MAX_SNAP_DISTANCE_M = 75;
const ROAD_SNAP_BASE_URL = process.env.EXPO_PUBLIC_ROAD_SNAP_BASE_URL?.trim().replace(/\/+$/, '');

/** Snap display-only map coordinates to a nearby drivable road. Raw tracker points stay unchanged. */
export async function snapCoordinateToRoad(latitude: number, longitude: number): Promise<Coordinate> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return { latitude, longitude };
  }
  // Do not send precise vehicle positions to an unapproved public routing service.
  // Configure an approved HTTPS road-snap endpoint to enable display-only snapping.
  if (!ROAD_SNAP_BASE_URL || !ROAD_SNAP_BASE_URL.startsWith('https://')) return { latitude, longitude };
  const key = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) return cached.coordinate;
  const existing = pending.get(key);
  if (existing) return existing;

  const request = (async (): Promise<Coordinate> => {
    const raw = { latitude, longitude };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2_000);
    try {
      const response = await fetch(
        `${ROAD_SNAP_BASE_URL}/nearest/v1/driving/${longitude},${latitude}?number=1`,
        { signal: controller.signal },
      );
      if (!response.ok) return raw;
      const result = await response.json() as {
        code?: string;
        waypoints?: Array<{ location?: [number, number]; distance?: number }>;
      };
      const waypoint = result.waypoints?.[0];
      if (result.code !== 'Ok' || !waypoint?.location || !Number.isFinite(waypoint.distance)
        || waypoint.distance! > MAX_SNAP_DISTANCE_M) return raw;
      const snapped = { latitude: waypoint.location[1], longitude: waypoint.location[0] };
      if (!Number.isFinite(snapped.latitude) || !Number.isFinite(snapped.longitude)) return raw;
      return snapped;
    } catch {
      return raw;
    } finally {
      clearTimeout(timeout);
    }
  })();
  pending.set(key, request);
  try {
    const coordinate = await request;
    cache.set(key, { coordinate, cachedAt: Date.now() });
    if (cache.size > 1500) cache.delete(cache.keys().next().value!);
    return coordinate;
  } finally {
    pending.delete(key);
  }
}
