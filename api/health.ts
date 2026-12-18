interface ReqLike {
  method?: string;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
}

export default function handler(req: ReqLike, res: ResLike) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const key = process.env.GEMINI_API_KEY;
  res.status(200).json({
    status: 'ok',
    runtime: `Vercel Serverless (${process.version})`,
    database: 'Stateless Serverless + Browser Local Storage',
    pythonVersion: null,
    pandasAvailable: false,
    geminiConfigured: Boolean(key && key.trim() !== '' && key !== 'MY_GEMINI_API_KEY'),
    serverless: true,
  });
}
