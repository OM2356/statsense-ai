import crypto from 'node:crypto';
import { SYNTHETIC_DATASETS } from '../src/data/sampleDatasets';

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
    res.status(200).json({ datasets: SYNTHETIC_DATASETS, serverless: true });
    return;
  }

  if (req.method === 'POST') {
    const body = parseBody(req.body);
    const { id, name, description, columns, rows } = body;
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Dataset name is required.' });
      return;
    }
    if (!Array.isArray(columns) || columns.length === 0 || columns.length > 100) {
      res.status(400).json({ error: 'Dataset must contain 1 to 100 valid columns.' });
      return;
    }
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > 25000) {
      res.status(400).json({ error: 'Dataset must contain between 1 and 25,000 rows.' });
      return;
    }

    const cleanId =
      typeof id === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(id)
        ? id
        : `ds-${crypto.randomUUID().slice(0, 12)}`;

    const dataset = {
      id: cleanId,
      name: name.trim().slice(0, 120),
      description:
        typeof description === 'string' && description.trim()
          ? description.trim().slice(0, 300)
          : `User-uploaded CSV dataset (${rows.length} rows × ${columns.length} columns)`,
      isSynthetic: false,
      columns: columns.map((c) => String(c).trim()),
      rows,
      uploadedAt: new Date().toISOString(),
    };

    res.status(201).json({ dataset, serverless: true });
    return;
  }

  if (req.method === 'DELETE') {
    res.status(200).json({ deletedCount: 0, serverless: true });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
