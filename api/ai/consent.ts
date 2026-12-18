import {
  createConsentCookieHeader,
  createSessionCookieHeader,
  readVerifiedConsentCookie,
  ReqHeadersLike,
  resolveOrIssueSession,
  verifyMutationOrigin,
} from '../_lib/consent';

interface ReqLike {
  method?: string;
  secure?: boolean;
  headers: ReqHeadersLike;
  body?: unknown;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
}

function parseBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

export default function handler(req: ReqLike, res: ResLike) {
  const session = resolveOrIssueSession(req);

  if (req.method === 'GET') {
    const state = readVerifiedConsentCookie(req, session.sid);
    const cookies: string[] = [];
    if (session.isNew) {
      cookies.push(createSessionCookieHeader(session.sid, req));
      cookies.push(
        createConsentCookieHeader(session.sid, false, new Date().toISOString(), req)
      );
    }
    if (cookies.length > 0) {
      res.setHeader('Set-Cookie', cookies);
    }
    res.status(200).json({
      consentGiven: state.consentGiven,
      updatedAt: state.updatedAt,
      backendEnforced: true,
      persistence: 'signed-cookie',
    });
    return;
  }

  if (req.method === 'POST' || req.method === 'PUT') {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin for consent update.' });
      return;
    }
    const body = parseBody(req.body);
    if (typeof body.consentGiven !== 'boolean') {
      res.status(400).json({ error: 'Boolean field consentGiven is required.' });
      return;
    }
    const updatedAt = new Date().toISOString();
    const consent = body.consentGiven === true;
    res.setHeader('Set-Cookie', [
      createSessionCookieHeader(session.sid, req),
      createConsentCookieHeader(session.sid, consent, updatedAt, req),
    ]);
    res.status(200).json({
      consentGiven: consent,
      updatedAt,
      backendEnforced: true,
      persistence: 'signed-cookie',
    });
    return;
  }

  if (req.method === 'DELETE') {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin for consent withdrawal.' });
      return;
    }
    const updatedAt = new Date().toISOString();
    res.setHeader('Set-Cookie', [
      createSessionCookieHeader(session.sid, req),
      createConsentCookieHeader(session.sid, false, updatedAt, req),
    ]);
    res.status(200).json({
      consentGiven: false,
      updatedAt,
      withdrawn: true,
      backendEnforced: true,
      persistence: 'signed-cookie',
    });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
