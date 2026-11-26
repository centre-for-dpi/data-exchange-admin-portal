import { routing, type AppLocale } from '../i18n/routing';

/** Only a known locale: a redirect after the login never goes to a path the request chose. */
export function localeOrDefault(value: unknown): AppLocale {
  return typeof value === 'string' && (routing.locales as readonly string[]).includes(value)
    ? (value as AppLocale)
    : routing.defaultLocale;
}

/** Home page of a locale (the default one has no prefix). */
export function homePath(locale: AppLocale): string {
  return locale === routing.defaultLocale ? '/' : `/${locale}`;
}
