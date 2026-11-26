import { getToken } from 'next-auth/jwt';
import { NextResponse, type NextRequest } from 'next/server';
import { keycloakIssuer, signOut } from '../../../../auth';
import { homePath, localeOrDefault } from '../../../../lib/auth-redirect';

/**
 * Ends both sessions: the portal cookie and the Keycloak SSO session (RP-initiated logout).
 * Without the second step the next "Sign in" would silently log the same user back in.
 * A route and not a server action, for the reason given in ./sign-in/route.ts. POST only; the
 * session cookie is SameSite=Lax, so a request from another site carries no session to end.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const form = await request.formData().catch(() => null);
  const locale = localeOrDefault(form?.get('locale'));
  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET ?? '',
    secureCookie: (process.env.AUTH_URL ?? '').startsWith('https://'),
  });
  await signOut({ redirect: false });

  const webUrl = process.env.DEN_WEB_URL ?? 'http://localhost:3000';
  const params = new URLSearchParams({
    post_logout_redirect_uri: `${webUrl}${homePath(locale)}`,
    client_id: process.env.DEN_PORTAL_WEB_CLIENT_ID ?? 'den-portal-web',
  });
  if (typeof token?.idToken === 'string') params.set('id_token_hint', token.idToken);
  // 303: the browser follows with a GET, never re-sends the POST to Keycloak.
  return NextResponse.redirect(
    `${keycloakIssuer()}/protocol/openid-connect/logout?${params.toString()}`,
    303,
  );
}
