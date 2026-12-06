const PUBLIC_PROFILE_FIELDS = [
  'name',
  'bio',
  'city',
  'rating',
  'tradesCount',
  'avatar',
  'badges',
];

export function roundPublicCoordinate(value) {
  if (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '') ||
    !['number', 'string'].includes(typeof value)
  ) {
    return null;
  }
  const coordinate = Number(value);
  return Number.isFinite(coordinate)
    ? Number(coordinate.toFixed(2))
    : null;
}

export function toPublicLocationBuckets(lat, lon) {
  const roundedLat = roundPublicCoordinate(lat);
  const roundedLon = roundPublicCoordinate(lon);
  if (
    roundedLat === null ||
    roundedLat < -90 ||
    roundedLat > 90 ||
    roundedLon === null ||
    roundedLon < -180 ||
    roundedLon > 180
  ) {
    return {};
  }

  return {
    latBucket: Math.round(roundedLat * 100),
    lonBucket: Math.round(roundedLon * 100),
  };
}

export function fromPublicLocationBuckets(data = {}) {
  if (
    Number.isInteger(data.latBucket) &&
    data.latBucket >= -9000 &&
    data.latBucket <= 9000 &&
    Number.isInteger(data.lonBucket) &&
    data.lonBucket >= -18000 &&
    data.lonBucket <= 18000
  ) {
    return {
      lat: data.latBucket / 100,
      lon: data.lonBucket / 100,
    };
  }

  const legacyLat = roundPublicCoordinate(data.lat);
  const legacyLon = roundPublicCoordinate(data.lon);
  return legacyLat === null ||
    legacyLat < -90 ||
    legacyLat > 90 ||
    legacyLon === null ||
    legacyLon < -180 ||
    legacyLon > 180
    ? {}
    : { lat: legacyLat, lon: legacyLon };
}

export function toPublicProfile(user = {}) {
  return Object.fromEntries(
    PUBLIC_PROFILE_FIELDS
      .filter((field) => user[field] !== undefined)
      .map((field) => [field, user[field]])
  );
}
