import { describe, expect, it } from 'vitest';
import { roundPublicCoordinate, toPublicProfile } from './profileHelpers';

describe('public profile projection', () => {
  it('excludes private account and moderation fields', () => {
    expect(
      toPublicProfile({
        name: 'Ana',
        email: 'ana@example.com',
        birthDate: '1990-01-01',
        blockedUserIds: ['user-b'],
        favorites: ['puzzle-1'],
        city: 'Delmenhorst',
        cp: '27755',
        lat: 53.0526,
        lon: 8.6293,
      })
    ).toEqual({ name: 'Ana', city: 'Delmenhorst' });
  });

  it('rounds public coordinates to a coarse city-level location', () => {
    expect(roundPublicCoordinate(53.0526)).toBe(53.05);
    expect(roundPublicCoordinate('8.6293')).toBe(8.63);
    expect(roundPublicCoordinate('invalid')).toBeNull();
    expect(roundPublicCoordinate(null)).toBeNull();
  });
});
