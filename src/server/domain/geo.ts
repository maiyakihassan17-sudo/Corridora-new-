import type { LocationFreshness, PickupZoneStatus } from '../../types/mvp.ts';

const EARTH_RADIUS_KM = 6371;
export const FRESH_LOCATION_MAX_AGE_MS = 120_000;
export const PICKUP_ZONE_RADIUS_M = 150;

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function getLocationFreshness(
  recordedAt: Date | string | null | undefined,
  nowMs: number = Date.now()
): LocationFreshness {
  if (!recordedAt) return 'unavailable';
  const ts = recordedAt instanceof Date ? recordedAt.getTime() : Date.parse(recordedAt);
  if (!Number.isFinite(ts)) return 'unavailable';
  return nowMs - ts <= FRESH_LOCATION_MAX_AGE_MS ? 'fresh' : 'stale';
}

export function evaluatePickupZone(
  riderLat: number | null | undefined,
  riderLng: number | null | undefined,
  stopLat: number | null | undefined,
  stopLng: number | null | undefined
): PickupZoneStatus {
  if (riderLat == null || riderLng == null) {
    return 'not_shared';
  }
  if (stopLat == null || stopLng == null) {
    return 'stop_coords_missing';
  }
  const distanceMeters = haversineDistanceKm(riderLat, riderLng, stopLat, stopLng) * 1000;
  return distanceMeters <= PICKUP_ZONE_RADIUS_M ? 'inside_zone' : 'outside_zone';
}

export function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
