import { describe, expect, it } from 'vitest';
import { routing } from '../i18n/routing';
import { homePath, localeOrDefault } from './auth-redirect';

describe('auth redirects', () => {
  it('accepts a known locale and falls back to the default for anything else', () => {
    for (const locale of routing.locales) expect(localeOrDefault(locale)).toBe(locale);
    expect(localeOrDefault('xx')).toBe(routing.defaultLocale);
    expect(localeOrDefault('//evil.example')).toBe(routing.defaultLocale);
    expect(localeOrDefault(null)).toBe(routing.defaultLocale);
  });

  it('gives the default locale an unprefixed home and the others a prefixed one', () => {
    expect(homePath(routing.defaultLocale)).toBe('/');
    for (const locale of routing.locales.filter((l) => l !== routing.defaultLocale)) {
      expect(homePath(locale)).toBe(`/${locale}`);
    }
  });
});
