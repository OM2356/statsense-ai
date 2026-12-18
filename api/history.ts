import crypto from 'node:crypto';

interface ReqLike {
  method?: string;
  body?: unknown;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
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
  if (req.method === 'GET') {
    res.status(200).json({ history: [], serverless: true });
    return;
  }

  if (req.method === 'POST') {
    const body = parseBody(req.body);
    const { module, title, datasetName, summary, result } = body;
    if (!module || !title || !summary) {
      res.status(400).json({ error: 'module, title, and summary are required.' });
      return;
    }

    res.status(201).json({
      entry: {
        id: `hist-${crypto.randomUUID().slice(0, 10)}`,
        module: String(module).slice(0, 80),
        title: String(title).slice(0, 160),
        datasetName: String(datasetName || 'Manual Input').slice(0, 120),
        summary: String(summary).slice(0, 500),
        result: result ?? null,
        createdAt: new Date().toISOString(),
      },
      serverless: true,
    });
    return;
  }

  if (req.method === 'DELETE') {
    res.status(200).json({ cleared: true, serverless: true });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
