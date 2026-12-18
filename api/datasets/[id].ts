import crypto from 'node:crypto';
import { SYNTHETIC_DATASETS } from '../../src/data/sampleDatasets';

interface ReqLike {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[]>;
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
  const idRaw = req.query?.id;
  const id = Array.isArray(idRaw) ? idRaw[0] : idRaw ?? '';

  if (req.method === 'PUT') {
    const body = parseBody(req.body);
    const { name, description, columns, rows } = body;
    if (!Array.isArray(columns) || !Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'Valid columns and non-empty rows are required.' });
      return;
    }

    const isSynthetic = SYNTHETIC_DATASETS.some((d) => d.id === id);
    const targetId = isSynthetic ? `cleaned-${crypto.randomUUID().slice(0, 8)}` : id;

    res.status(200).json({
      dataset: {
        id: targetId,
        name: typeof name === 'string' && name.trim() ? name.trim() : 'Cleaned Dataset',
        description:
          typeof description === 'string' ? description : 'Cleaned workspace dataset',
        isSynthetic: false,
        columns: columns.map(String),
        rows,
        uploadedAt: new Date().toISOString(),
      },
      serverless: true,
    });
    return;
  }

  if (req.method === 'DELETE') {
    res.status(200).json({ deleted: true, serverless: true });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
