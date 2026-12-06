import { describe, expect, it } from 'vitest';
import {
  fromPublicLocationBuckets,
  roundPublicCoordinate,
  toPublicLocationBuckets,
  toPublicProfile,
} from './profileHelpers';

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

  it('stores public coordinates as integer hundredths and decodes them', () => {
    const stored = toPublicLocationBuckets(53.0526, 8.6293);

    expect(stored).toEqual({ latBucket: 5305, lonBucket: 863 });
    expect(fromPublicLocationBuckets(stored)).toEqual({ lat: 53.05, lon: 8.63 });
  });

  it('does not publish an incomplete or invalid coordinate pair', () => {
    expect(toPublicLocationBuckets(53, null)).toEqual({});
    expect(fromPublicLocationBuckets({ latBucket: 5300 })).toEqual({});
    expect(toPublicLocationBuckets(91, 8)).toEqual({});
    expect(toPublicLocationBuckets(53, 181)).toEqual({});
    expect(fromPublicLocationBuckets({ latBucket: 9001, lonBucket: 863 })).toEqual({});
  });

  it('rounds legacy public coordinates before exposing them to the UI', () => {
    expect(fromPublicLocationBuckets({ lat: 53.0526, lon: 8.6293 })).toEqual({
      lat: 53.05,
      lon: 8.63,
    });
  });
});
