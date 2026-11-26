import type { NextRequest } from 'next/server';
import { signIn } from '../../../../auth';
import { homePath, localeOrDefault } from '../../../../lib/auth-redirect';

/**
 * Starts the login with Keycloak. It is a route and not a server action on purpose: when Keycloak
 * shares the portal's origin (/auth behind the reverse proxy) a redirect from a server action is
 * followed by Next's client router, which treats /auth/... as a page of the portal and ends in
 * its "not found". A route answers with a plain HTTP redirect and the browser leaves the app.
 */
export async function GET(request: NextRequest): Promise<never> {
  const locale = localeOrDefault(request.nextUrl.searchParams.get('locale'));
  return signIn('keycloak', { redirectTo: homePath(locale) });
}
