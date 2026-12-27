export type LocationStatus =
  | "verified"
  | "nearby_ambiguity"
  | "too_far"
  | "no_coords"
  | "gps_unavailable";

export const NEARBY_AMBIGUITY_RADIUS_METERS = 100;
export const MAX_VERIFIED_DISTANCE_METERS = 200;

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

export function evaluateLocationStatus(params: {
  outletLat: number | null;
  outletLng: number | null;
  checkInLat: number | null;
  checkInLng: number | null;
  nearbyOutletCount: number;
}): {
  distanceMeters: number | null;
  locationStatus: LocationStatus;
  nearbyOutletCount: number;
} {
  const { outletLat, outletLng, checkInLat, checkInLng, nearbyOutletCount } =
    params;

  if (outletLat === null || outletLng === null) {
    return {
      distanceMeters: null,
      locationStatus: "no_coords",
      nearbyOutletCount,
    };
  }

  if (checkInLat === null || checkInLng === null) {
    return {
      distanceMeters: null,
      locationStatus: "gps_unavailable",
      nearbyOutletCount,
    };
  }

  const distanceMeters = haversineMeters(
    outletLat,
    outletLng,
    checkInLat,
    checkInLng
  );

  if (distanceMeters > MAX_VERIFIED_DISTANCE_METERS) {
    return {
      distanceMeters,
      locationStatus: "too_far",
      nearbyOutletCount,
    };
  }

  if (nearbyOutletCount > 0) {
    return {
      distanceMeters,
      locationStatus: "nearby_ambiguity",
      nearbyOutletCount,
    };
  }

  return {
    distanceMeters,
    locationStatus: "verified",
    nearbyOutletCount: 0,
  };
}
