import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Env } from '../env';

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export function isChatGPTClient(clientId: string, redirectUri: string): boolean {
  try {
    const c = new URL(clientId),
      r = new URL(redirectUri);
    return (
      c.origin === 'https://chatgpt.com' &&
      !c.username &&
      !c.password &&
      !c.search &&
      !c.hash &&
      c.pathname.startsWith('/oauth/') &&
      c.pathname.endsWith('/client.json') &&
      r.origin === 'https://chatgpt.com' &&
      !r.username &&
      !r.password &&
      !r.search &&
      !r.hash &&
      (r.pathname.startsWith('/connector/oauth/') ||
        r.pathname === '/connector_platform_oauth_redirect')
    );
  } catch {
    return false;
  }
}
function owner(
  payload: { email?: unknown; email_verified?: unknown; nonce?: unknown; sub?: unknown },
  env: Pick<Env, 'OWNER_EMAIL'>,
  nonce: string,
) {
  if (
    payload.email_verified !== true ||
    typeof payload.email !== 'string' ||
    payload.email.toLowerCase() !== env.OWNER_EMAIL.toLowerCase() ||
    payload.nonce !== nonce ||
    typeof payload.sub !== 'string' ||
    !payload.sub
  )
    throw new Error('Owner verification failed');
  return { email: payload.email.toLowerCase(), userId: payload.sub };
}
export { owner as verifyOwner };

export async function verifyGoogleOwner(
  idToken: string,
  { clientId, ownerEmail, nonce }: { clientId: string; ownerEmail: string; nonce: string },
) {
  const { payload } = await jwtVerify(idToken, googleKeys, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: clientId,
    algorithms: ['RS256'],
    requiredClaims: ['exp'],
  });
  const multipleAudiences = Array.isArray(payload.aud) && payload.aud.length > 1;
  if ((payload.azp !== undefined || multipleAudiences) && payload.azp !== clientId)
    throw new Error('Google identity token client mismatch');
  return owner(payload, { OWNER_EMAIL: ownerEmail }, nonce);
}
