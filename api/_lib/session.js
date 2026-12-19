// Session cookies: a compact HMAC-signed token, verified in constant time.
//
// Deliberately not a dependency. The whole requirement is "carry a user id and
// an expiry, and prove this server issued it", which is ~40 lines of node:crypto
// and avoids pulling a JWT library into an app that needs nothing else from one.
//
// The token is `base64url(payload).base64url(hmac)`. The payload is readable by
// anyone holding the cookie — it carries only a user id and timestamps, never
// anything secret — but it cannot be forged or altered without AUTH_SECRET.

import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';

// `__Host-` requires Secure + Path=/ + no Domain, which is exactly how the
// session cookie is written. In tests NODE_ENV is not "production", so the
// plain name keeps local HTTP sign-in workable.
//
// Production is detected more broadly than NODE_ENV alone. Vercel sets
// VERCEL/VERCEL_ENV on every deployment, and a production deploy that forgot
// NODE_ENV would otherwise ship a session cookie without `Secure` and without
// the `__Host-` prefix — losing cookie-shadowing protection on a real account.
// This is the one production predicate the whole account stack shares; config.js
// imports isProduction() so its origin decisions cannot disagree with it.
function currentProduction() {
  return process.env.NODE_ENV === 'production'
    || process.env.VERCEL_ENV === 'production'
    || process.env.VERCEL === '1';
}

// Cookie attributes are fixed for the life of a deployment, so the cookie name
// is decided once at module load — exactly as it is on a real Vercel deploy.
const PRODUCTION = currentProduction();

export const SESSION_COOKIE = PRODUCTION ? '__Host-roadready_session' : 'roadready_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
// Bump when the payload contract changes; readSession refuses older versions.
export const SESSION_TOKEN_VERSION = 2;

/** True when this deployment is serving production traffic. Read at call time
 * so configuration decisions made after module load see the same answer as the
 * cookie attributes decided at start-up. */
export function isProduction() {
  return currentProduction();
}

/** HTTPS-only cookies outside local development. */
export function useSecureCookies() {
  return PRODUCTION;
}

export class MissingAuthSecret extends Error {
  constructor(message) {
    super(message || 'AUTH_SECRET is not set. Generate one with: openssl rand -base64 32');
    this.name = 'MissingAuthSecret';
  }
}

function secret() {
  const value = process.env.AUTH_SECRET && process.env.AUTH_SECRET.trim();
  // Refusing to run without a secret is the point: a default would mean every
  // deployment sharing a forgeable signing key.
  if (!value) throw new MissingAuthSecret();
  // A signing key an attacker can guess is the same risk as no check at all.
  // 32 bytes of base64 is the documented generation command; anything shorter
  // than 32 characters is refused in production (still warned about locally).
  if (value.length < 32) {
    if (PRODUCTION) {
      throw new MissingAuthSecret('AUTH_SECRET is too weak. Generate one with: openssl rand -base64 32');
    }
    console.warn('[auth] AUTH_SECRET is shorter than recommended (openssl rand -base64 32)');
  }
  return value;
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');

function sign(payloadText) {
  return createHmac('sha256', secret()).update(payloadText).digest();
}

export function issueSession(userId) {
  const now = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({ v: SESSION_TOKEN_VERSION, uid: userId, iat: now, exp: now + SESSION_TTL_SECONDS });
  const encoded = b64url(payload);
  return `${encoded}.${b64url(sign(encoded))}`;
}

/**
 * The full payload of a valid, unexpired token, or null.
 *
 * The routes need `iat` as well as the user id: a session revoked on the
 * server (signed out, or signed out everywhere) is marked with a timestamp,
 * and a token issued before that timestamp must be refused. Without `iat` a
 * revoked session would keep working for its full 30-day life.
 */
export function readSessionPayload(token) {
  if (typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot < 1) return null;

  const encoded = token.slice(0, dot);
  const provided = Buffer.from(token.slice(dot + 1), 'base64url');
  const expected = sign(encoded);
  // Length check first: timingSafeEqual throws on a length mismatch.
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || typeof payload.uid !== 'string') return null;
  // Versioned payload: tokens without the current version are refused so a
  // format change invalidates every cookie already in the wild.
  if (payload.v !== SESSION_TOKEN_VERSION) return null;
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
  // An expiry that outlives the maximum TTL, or an issued-at in the future,
  // means a forged or malformed timestamp range — refuse rather than honour.
  if (payload.exp - (payload.iat || 0) > SESSION_TTL_SECONDS) return null;
  if (typeof payload.iat !== 'number' || payload.iat > now + 60) return null;
  return payload;
}

/** The user id inside a valid, unexpired token, or null. */
export function readSession(token) {
  const payload = readSessionPayload(token);
  return payload ? payload.uid : null;
}

function serializeCookie(name, value, maxAge) {
  const parts = [
    `${name}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (useSecureCookies()) parts.push('Secure');
  return parts.join('; ');
}

export function setSessionCookie(res, token) {
  appendCookie(res, serializeCookie(SESSION_COOKIE, token, SESSION_TTL_SECONDS));
}

export function clearSessionCookie(res) {
  appendCookie(res, serializeCookie(SESSION_COOKIE, '', 0));
}

/** Short-lived cookie holding the OAuth state and PKCE verifier. */
export function setFlowCookie(res, name, value) {
  appendCookie(res, serializeCookie(name, value, 600));
}

export function clearFlowCookie(res, name) {
  appendCookie(res, serializeCookie(name, '', 0));
}

function appendCookie(res, cookie) {
  const existing = res.getHeader('Set-Cookie');
  const all = existing ? (Array.isArray(existing) ? existing : [existing]) : [];
  all.push(cookie);
  res.setHeader('Set-Cookie', all);
}

export function readCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  const out = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 1) continue;
    const raw = part.slice(eq + 1).trim();
    // Any cookie on this host shares the header; one with malformed
    // percent-encoding must not take sign-in and sync down with it.
    let value;
    try {
      value = decodeURIComponent(raw);
    } catch {
      value = raw;
    }
    out[part.slice(0, eq).trim()] = value;
  }
  return out;
}

/**
 * The OAuth flow cookie carries JSON (state, PKCE verifier, nonce). Cookie
 * values must be RFC 6265 cookie-octets, so the payload is base64url-encoded
 * before being written and decoded explicitly when read back. It is also
 * HMAC-signed with the same key as session tokens: the cookie is the only place
 * the OAuth state/verifier/nonce live, so a client-injected value must not be
 * able to supply them. The format mirrors a session token — `payload.sig`.
 */
export function encodeFlowValue(value) {
  const encoded = b64url(JSON.stringify(value));
  return `${encoded}.${b64url(sign(encoded))}`;
}

/** Inverse of encodeFlowValue. Verifies the signature before decoding; throws
 * on anything it cannot verify or decode. */
export function decodeFlowValue(raw) {
  if (typeof raw !== 'string') throw new Error('Malformed OAuth flow cookie');
  const dot = raw.lastIndexOf('.');
  if (dot < 1) throw new Error('Malformed OAuth flow cookie');
  const encoded = raw.slice(0, dot);
  const provided = Buffer.from(raw.slice(dot + 1), 'base64url');
  const expected = sign(encoded);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    throw new Error('OAuth flow cookie signature mismatch');
  }
  const json = Buffer.from(encoded, 'base64url').toString('utf8');
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Malformed OAuth flow cookie');
  }
  return parsed;
}

export function randomToken() {
  return randomBytes(32).toString('base64url');
}
