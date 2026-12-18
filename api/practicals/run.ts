interface ReqLike {
  method?: string;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
}

export default function handler(req: ReqLike, res: ResLike) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  res.status(501).json({
    executed: false,
    error:
      'Live Python subprocess execution is unavailable inside Vercel Node.js serverless functions. Download the .py file to run locally or deploy python_backend/ (FastAPI) and set VITE_API_BASE_URL.',
  });
}
