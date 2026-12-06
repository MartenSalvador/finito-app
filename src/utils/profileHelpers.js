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

export function toPublicProfile(user = {}) {
  return Object.fromEntries(
    PUBLIC_PROFILE_FIELDS
      .filter((field) => user[field] !== undefined)
      .map((field) => [field, user[field]])
  );
}
