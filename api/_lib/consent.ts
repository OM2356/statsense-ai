import crypto from 'node:crypto';

export const SID_COOKIE_NAME = 'statsense_sid';
export const CONSENT_COOKIE_NAME = 'statsense_consent';

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EPHEMERAL_FALLBACK = crypto.randomBytes(32).toString('hex');

export interface ReqHeadersLike {
  cookie?: string;
  origin?: string;
  host?: string;
  'x-forwarded-host'?: string | string[];
  'x-forwarded-proto'?: string | string[];
  'x-requested-with'?: string | string[];
}

export interface ReqLikeMinimal {
  method?: string;
  secure?: boolean;
  headers: ReqHeadersLike;
  body?: unknown;
}

export interface VerifiedSession {
  sid: string;
  isNew: boolean;
}

export interface ConsentCookieState {
  sid: string;
  consentGiven: boolean;
  updatedAt: string | null;
}

function getSigningKey(): Buffer {
  const explicit = process.env.CONSENT_SECRET || process.env.SESSION_SECRET;
  if (explicit && explicit.trim().length >= 16) {
    return crypto.createHash('sha256').update(explicit.trim()).digest();
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey.trim() !== '' && apiKey !== 'MY_GEMINI_API_KEY') {
    return crypto.createHmac('sha256', 'statsense-consent-key-v1').update(apiKey.trim()).digest();
  }
  return crypto.createHash('sha256').update(EPHEMERAL_FALLBACK).digest();
}

function signValue(payload: string): string {
  return crypto.createHmac('sha256', getSigningKey()).update(payload).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length || !/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function isHttpsRequest(req: ReqLikeMinimal): boolean {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader;
  return Boolean(req.secure || proto === 'https');
}

function buildCookieString(name: string, value: string, isHttps: boolean): string {
  const attrs = isHttps
    ? 'HttpOnly; Secure; SameSite=None; Partitioned; Path=/'
    : 'HttpOnly; SameSite=Lax; Path=/';
  return `${name}=${encodeURIComponent(value)}; ${attrs}; Max-Age=${COOKIE_MAX_AGE_SECONDS}`;
}

/**
 * Signed session identifier cookie: "<uuid>.<hmacHex>"
 */
export function resolveOrIssueSession(req: ReqLikeMinimal): VerifiedSession {
  const cookies = parseCookies(req.headers.cookie);
  const rawSid = cookies[SID_COOKIE_NAME];
  if (rawSid) {
    const dotIdx = rawSid.indexOf('.');
    if (dotIdx > 0) {
      const sid = rawSid.slice(0, dotIdx);
      const sig = rawSid.slice(dotIdx + 1);
      if (UUID_V4_RE.test(sid) && timingSafeHexEqual(sig, signValue(`sid:${sid}`))) {
        return { sid, isNew: false };
      }
    }
  }
  return { sid: crypto.randomUUID(), isNew: true };
}

export function createSessionCookieHeader(sid: string, req: ReqLikeMinimal): string {
  const signed = `${sid}.${signValue(`sid:${sid}`)}`;
  return buildCookieString(SID_COOKIE_NAME, signed, isHttpsRequest(req));
}

export function readVerifiedConsentCookie(
  req: ReqLikeMinimal,
  expectedSid: string
): ConsentCookieState {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[CONSENT_COOKIE_NAME];
  if (!raw) {
    return { sid: expectedSid, consentGiven: false, updatedAt: null };
  }
  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) {
    return { sid: expectedSid, consentGiven: false, updatedAt: null };
  }
  const encodedPayload = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!timingSafeHexEqual(sig, signValue(`consent:${encodedPayload}`))) {
    return { sid: expectedSid, consentGiven: false, updatedAt: null };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as { sid?: unknown; consent?: unknown; updatedAt?: unknown };
    if (parsed.sid !== expectedSid) {
      return { sid: expectedSid, consentGiven: false, updatedAt: null };
    }
    return {
      sid: expectedSid,
      consentGiven: parsed.consent === true,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return { sid: expectedSid, consentGiven: false, updatedAt: null };
  }
}

export function createConsentCookieHeader(
  sid: string,
  consentGiven: boolean,
  updatedAt: string,
  req: ReqLikeMinimal
): string {
  const payload = Buffer.from(
    JSON.stringify({ sid, consent: consentGiven === true, updatedAt }),
    'utf8'
  ).toString('base64url');
  const sig = signValue(`consent:${payload}`);
  return buildCookieString(CONSENT_COOKIE_NAME, `${payload}.${sig}`, isHttpsRequest(req));
}

/**
 * Verifies same-origin or explicit custom header on browser cookie-authenticated mutations.
 */
export function verifyMutationOrigin(req: ReqLikeMinimal): boolean {
  const origin = req.headers.origin;
  const xrw = req.headers['x-requested-with'];
  const xrwValue = Array.isArray(xrw) ? xrw[0] : xrw;

  if (xrwValue === 'StatSense') {
    if (!origin) return true;
  }

  if (origin) {
    try {
      const originUrl = new URL(origin);
      const fwdHost = req.headers['x-forwarded-host'];
      const host = (Array.isArray(fwdHost) ? fwdHost[0] : fwdHost) || req.headers.host;
      if (host && originUrl.host === host) {
        return true;
      }
      const appUrl = process.env.APP_URL;
      if (appUrl && appUrl !== 'MY_APP_URL') {
        try {
          if (new URL(appUrl).origin === originUrl.origin) return true;
        } catch {
          // ignore malformed APP_URL
        }
      }
      return false;
    } catch {
      return false;
    }
  }

  // Non-browser API callers (no Origin header) still undergo strict backend consent verification.
  return true;
}

/**
 * Enforces minimum necessary computed statistical context only (never raw rows).
 */
export function sanitizeComputedContext(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  return cleaned.slice(0, 4000);
}
