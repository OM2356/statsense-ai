import { GoogleGenAI } from '@google/genai';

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

export default async function handler(req: ReqLike, res: ResLike) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error:
        'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Vercel Project Settings > Environment Variables.',
    });
    return;
  }

  try {
    const body = parseBody(req.body);
    const prompt = body.prompt;
    const contextSummary = body.contextSummary;
    const includeDatasetContext = Boolean(body.includeDatasetContext);
    const consentGiven = Boolean(body.consentGiven);
    const history = body.history;

    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt text is required.' });
      return;
    }

    if (includeDatasetContext && !consentGiven) {
      res.status(403).json({
        error:
          'Explicit user consent is required before sharing uploaded dataset summaries with the AI service.',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const systemInstruction = `You are StatSense AI's Statistical & Data Science Tutor for a B.Sc. Computer Science (Data Science II) project.
Strict rules:
1. NEVER fabricate, guess, or invent calculation numbers, p-values, t-statistics, means, or model metrics.
2. Only cite numerical results explicitly provided in the Computed Context below. If a value is not in the context, state clearly what inputs or tests the student should run in StatSense AI.
3. Clearly distinguish mathematical/statistical evidence from interpretation or assumptions.
4. Cover formulas clearly using clean text notation, explain assumptions (normality, variance equality, sample size), and recommend appropriate tests (Z-test, t-test, paired t, F-test, Chi-Square, ANOVA, Logistic Regression).`;

    const contextBlock =
      includeDatasetContext && contextSummary
        ? `\n\n[COMPUTED STATISTICAL CONTEXT FROM APP]\n${String(contextSummary).slice(0, 6000)}\n[END CONTEXT]`
        : '';

    const priorHistoryText = Array.isArray(history)
      ? history
          .slice(-6)
          .map(
            (m: { role?: string; content?: string }) =>
              `${m.role === 'user' ? 'Student' : 'StatSense AI'}: ${String(m.content || '').slice(0, 1000)}`
          )
          .join('\n')
      : '';

    const fullInput = [
      priorHistoryText ? `Previous conversation:\n${priorHistoryText}` : '',
      contextBlock,
      `Student question: ${prompt.trim()}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction: systemInstruction,
      input: fullInput,
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'Gemini returned an empty response.' });
      return;
    }

    res.status(200).json({ reply: answer });
  } catch (err: unknown) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Gemini request failed',
    });
  }
}
