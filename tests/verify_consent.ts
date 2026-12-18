import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  createConsentCookieHeader,
  createSessionCookieHeader,
  readVerifiedConsentCookie,
  resolveOrIssueSession,
  sanitizeComputedContext,
} from '../api/_lib/consent';
import consentHandler from '../api/ai/consent';
import chatHandler from '../api/ai/chat';
import {
  getSessionConsent,
  setSessionConsent,
  withdrawSessionConsent,
} from '../server/db';

function extractCookiePairs(setCookieHeaders: string[]): string {
  return setCookieHeaders.map((h) => h.split(';')[0]).join('; ');
}

test('Consent defaults to OFF, persists per session in SQLite, and withdraws cleanly', () => {
  const sid = crypto.randomUUID();
  const initial = getSessionConsent(sid);
  assert.equal(initial.exists, false);
  assert.equal(initial.consentGiven, false);

  const savedOn = setSessionConsent(sid, true);
  assert.equal(savedOn.consentGiven, true);
  assert.equal(getSessionConsent(sid).consentGiven, true);

  const withdrawn = withdrawSessionConsent(sid);
  assert.equal(withdrawn.consentGiven, false);
  assert.equal(getSessionConsent(sid).consentGiven, false);
});

test('Signed session and consent cookies reject tampering and cross-session replay', () => {
  const fakeReq = { headers: {} };
  const s1 = resolveOrIssueSession(fakeReq);
  const s2 = resolveOrIssueSession(fakeReq);
  assert.notEqual(s1.sid, s2.sid);

  const sidHeader1 = createSessionCookieHeader(s1.sid, fakeReq);
  const consentHeader1 = createConsentCookieHeader(s1.sid, true, new Date().toISOString(), fakeReq);
  const cookie1 = extractCookiePairs([sidHeader1, consentHeader1]);

  const resolved1 = resolveOrIssueSession({ headers: { cookie: cookie1 } });
  assert.equal(resolved1.isNew, false);
  assert.equal(resolved1.sid, s1.sid);
  assert.equal(
    readVerifiedConsentCookie({ headers: { cookie: cookie1 } }, s1.sid).consentGiven,
    true
  );

  // Tamper signature -> rejected
  const tamperedCookie = cookie1.replace(/statsense_consent=([^;]+)/, 'statsense_consent=fake.payload');
  assert.equal(
    readVerifiedConsentCookie({ headers: { cookie: tamperedCookie } }, s1.sid).consentGiven,
    false
  );

  // Replay s1 consent cookie against s2 session -> rejected
  const sidHeader2 = createSessionCookieHeader(s2.sid, fakeReq);
  const mixedCookie = extractCookiePairs([sidHeader2, consentHeader1]);
  assert.equal(
    readVerifiedConsentCookie({ headers: { cookie: mixedCookie } }, s2.sid).consentGiven,
    false
  );
});

test('Serverless /api/ai/consent and /api/ai/chat enforce Cases B, E, F without trusting body consentGiven', async () => {
  const invokeConsent = (method: string, cookie: string, body?: unknown) => {
    let statusCode = 200;
    let jsonBody: Record<string, unknown> = {};
    const headers: Record<string, string | string[]> = {};
    consentHandler(
      { method, headers: { cookie, 'x-requested-with': 'StatSense' }, body },
      {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(b: unknown) {
          jsonBody = b as Record<string, unknown>;
        },
        setHeader(name: string, val: string | string[]) {
          headers[name] = val;
        },
      }
    );
    return { statusCode, jsonBody, setCookies: (headers['Set-Cookie'] as string[]) ?? [] };
  };

  const invokeChat = async (cookie: string, body: Record<string, unknown>) => {
    let statusCode = 200;
    let jsonBody: Record<string, unknown> = {};
    await chatHandler(
      { method: 'POST', headers: { cookie, 'x-requested-with': 'StatSense' }, body },
      {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(b: unknown) {
          jsonBody = b as Record<string, unknown>;
        },
      }
    );
    return { statusCode, jsonBody };
  };

  // Fresh GET initializes consent=false
  const init = invokeConsent('GET', '');
  assert.equal(init.statusCode, 200);
  assert.equal(init.jsonBody.consentGiven, false);
  let cookieJar = extractCookiePairs(init.setCookies);

  // Case B & F: Consent OFF + Computed Context ON (even with forged consentGiven: true in body) -> 403 blocked
  const caseB = await invokeChat(cookieJar, {
    prompt: 'Analyze my data',
    includeComputedContext: true,
    consentGiven: true,
    contextSummary: 'Dataset: secret.csv',
  });
  assert.equal(caseB.statusCode, 403);
  assert.equal(caseB.jsonBody.code, 'CONSENT_REQUIRED');

  // Case A: Consent OFF + Computed Context OFF -> allowed past consent gate (200 if key set, 503 if unset; never 403)
  const caseA = await invokeChat(cookieJar, {
    prompt: 'Explain Bayes theorem',
    includeComputedContext: false,
  });
  assert.notEqual(caseA.statusCode, 403);

  // Enable consent explicitly
  const enabled = invokeConsent('POST', cookieJar, { consentGiven: true });
  assert.equal(enabled.statusCode, 200);
  assert.equal(enabled.jsonBody.consentGiven, true);
  cookieJar = extractCookiePairs(enabled.setCookies);

  // Case D: Consent ON + Computed Context ON -> allowed past consent gate (not 403)
  const caseD = await invokeChat(cookieJar, {
    prompt: 'Interpret my t-test',
    includeComputedContext: true,
    contextSummary: 'Dataset mean=72.1, p=0.012',
  });
  assert.notEqual(caseD.statusCode, 403);

  // Withdraw consent (Case E) -> future computed context request immediately blocked (403)
  const withdrawn = invokeConsent('DELETE', cookieJar);
  assert.equal(withdrawn.statusCode, 200);
  assert.equal(withdrawn.jsonBody.consentGiven, false);
  assert.equal(withdrawn.jsonBody.withdrawn, true);
  cookieJar = extractCookiePairs(withdrawn.setCookies);

  const caseE = await invokeChat(cookieJar, {
    prompt: 'Interpret my t-test',
    includeComputedContext: true,
    consentGiven: true, // Bypass attempt ignored
    contextSummary: 'Dataset mean=72.1, p=0.012',
  });
  assert.equal(caseE.statusCode, 403);
  assert.equal(caseE.jsonBody.code, 'CONSENT_REQUIRED');
});

test('sanitizeComputedContext caps context size and removes control characters', () => {
  const long = 'A'.repeat(6000) + '\u0007';
  const sanitized = sanitizeComputedContext(long);
  assert.equal(sanitized.length, 4000);
  assert.equal(sanitizeComputedContext(null), '');
});
