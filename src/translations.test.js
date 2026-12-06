import { describe, expect, it } from 'vitest';
import { translations } from './translations';

const locales = Object.keys(translations).filter((locale) => locale !== 'es');
const placeholders = (value) =>
  [...new Set([...value.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map((m) => m[1]))]
    .sort();

describe('translations', () => {
  it.each(locales)('%s contains the same keys as Spanish', (locale) => {
    expect(Object.keys(translations[locale]).sort()).toEqual(
      Object.keys(translations.es).sort()
    );
  });

  it.each(locales)('%s preserves Spanish interpolation placeholders', (locale) => {
    for (const [key, spanishValue] of Object.entries(translations.es)) {
      const localizedValue = translations[locale][key];
      if (typeof spanishValue !== 'string' || typeof localizedValue !== 'string') {
        continue;
      }

      expect(placeholders(localizedValue), `${locale}.${key}`).toEqual(
        placeholders(spanishValue)
      );
    }
  });
});
