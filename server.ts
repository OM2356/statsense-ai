import 'dotenv/config';
import express from 'express';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';
import {
  createConsentCookieHeader,
  createSessionCookieHeader,
  resolveOrIssueSession,
  sanitizeComputedContext,
  verifyMutationOrigin,
} from './api/_lib/consent';
import {
  addHistory,
  clearHistory,
  deleteAllUserDatasets,
  deleteUserDataset,
  getAllDatasets,
  getHistory,
  getSessionConsent,
  saveDataset,
  setSessionConsent,
  withdrawSessionConsent,
} from './server/db';

const execFileAsync = promisify(execFile);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

// Fixed, allowlisted Python Practical scripts (never executes user-uploaded code)
const PRACTICAL_SCRIPTS: Record<string, { title: string; code: string; requiresPandas: boolean }> = {
  practical_1: {
    title: 'Practical 1: CSV Import, Statistical & Row/Column Comparisons (Python Stdlib)',
    requiresPandas: false,
    code: `import csv
import io
import statistics

sample_csv = """student_id,department,study_hours,internal_score,final_score
STU-01,CS,14.5,72,78
STU-02,DS,22.0,85,89
STU-03,CS,10.0,61,65
STU-04,STAT,19.5,79,84
STU-05,DS,26.0,91,94
STU-06,MATH,16.0,74,77
STU-07,CS,21.0,82,86
STU-08,STAT,12.5,66,70"""

reader = list(csv.DictReader(io.StringIO(sample_csv)))
study_hours = [float(r["study_hours"]) for r in reader]
internal_scores = [float(r["internal_score"]) for r in reader]
final_scores = [float(r["final_score"]) for r in reader]

print(f"Total Rows Imported: {len(reader)} | Columns: {list(reader[0].keys())}")
print(f"Study Hours  -> Mean: {statistics.mean(study_hours):.2f}, Median: {statistics.median(study_hours):.2f}, StdDev: {statistics.stdev(study_hours):.2f}")
print(f"Final Scores -> Mean: {statistics.mean(final_scores):.2f}, Min: {min(final_scores):.1f}, Max: {max(final_scores):.1f}")

print("\\nRow-wise Comparison (Final Score vs Internal Score):")
for r in reader:
    diff = float(r["final_score"]) - float(r["internal_score"])
    status = "Improved" if diff > 0 else "Maintained/Dropped"
    print(f"  {r['student_id']} ({r['department']}): Internal={r['internal_score']}, Final={r['final_score']}, Delta={diff:+.1f} [{status}]")

above_avg = [r["student_id"] for r in reader if float(r["final_score"]) > statistics.mean(final_scores)]
print(f"\\nStudents scoring above cohort mean ({statistics.mean(final_scores):.2f}): {', '.join(above_avg)}")
`,
  },
  practical_2: {
    title: 'Practical 2: Numerical Operations Using math and random Modules',
    requiresPandas: false,
    code: `import math
import random
import statistics

random.seed(42)

print("=== Math Module Demonstrations ===")
x = 16.75
print(f"sqrt(256) = {math.sqrt(256):.2f}, pow(2, 10) = {math.pow(2, 10):.0f}")
print(f"ceil({x}) = {math.ceil(x)}, floor({x}) = {math.floor(x)}")
print(f"factorial(6) = {math.factorial(6)}, comb(10, 3) = {math.comb(10, 3)}")
print(f"log(e^3) = {math.log(math.e ** 3):.4f}, log10(1000) = {math.log10(1000):.1f}")
print(f"sin(pi/2) = {math.sin(math.pi / 2):.4f}, cos(0) = {math.cos(0):.4f}")

# Normal PDF calculation using math
mu, sigma, val = 70.0, 10.0, 82.0
pdf = (1.0 / (sigma * math.sqrt(2 * math.pi))) * math.exp(-0.5 * ((val - mu) / sigma) ** 2)
print(f"Normal PDF at x={val} (mu={mu}, sigma={sigma}): {pdf:.6f}")

print("\\n=== Random Module Simulations (Seed=42) ===")
coin_flips = [random.choice(["Heads", "Tails"]) for _ in range(1000)]
heads_pct = (coin_flips.count("Heads") / len(coin_flips)) * 100
print(f"1,000 Coin Flips -> Heads: {coin_flips.count('Heads')} ({heads_pct:.2f}%)")

dice_rolls = [random.randint(1, 6) for _ in range(600)]
print(f"600 Die Rolls -> Mean: {statistics.mean(dice_rolls):.3f} (Theoretical: 3.500)")

normal_samples = [random.gauss(100, 15) for _ in range(500)]
print(f"500 Gaussian(100, 15) Samples -> Sample Mean: {statistics.mean(normal_samples):.2f}, Sample SD: {statistics.stdev(normal_samples):.2f}")
`,
  },
};

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Health & environment inspection
app.get('/api/health', async (_req, res) => {
  let pythonVersion: string | null = null;
  let pandasAvailable = false;
  try {
    const { stdout } = await execFileAsync('python3', ['--version'], { timeout: 2500 });
    pythonVersion = stdout.trim();
  } catch {
    pythonVersion = null;
  }

  if (pythonVersion) {
    try {
      await execFileAsync('python3', ['-c', 'import pandas, scipy, sklearn'], { timeout: 2500 });
      pandasAvailable = true;
    } catch {
      pandasAvailable = false;
    }
  }

  res.json({
    status: 'ok',
    runtime: `Node ${process.version}`,
    database: 'SQLite (node:sqlite)',
    pythonVersion,
    pandasAvailable,
    geminiConfigured: Boolean(getGeminiClient()),
  });
});

// Datasets CRUD
app.get('/api/datasets', (_req, res) => {
  try {
    const datasets = getAllDatasets();
    res.json({ datasets });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load datasets' });
  }
});

app.post('/api/datasets', (req, res) => {
  try {
    const { id, name, description, columns, rows } = req.body ?? {};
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
    const now = new Date().toISOString();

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
      uploadedAt: now,
    };

    saveDataset(dataset);
    addHistory({
      id: `hist-${crypto.randomUUID().slice(0, 10)}`,
      module: 'Dataset Manager',
      title: 'Uploaded CSV Dataset',
      datasetName: dataset.name,
      summary: `${rows.length} records, ${columns.length} columns stored in local SQLite.`,
      createdAt: now,
    });

    res.status(201).json({ dataset });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save dataset' });
  }
});

app.put('/api/datasets/:id', (req, res) => {
  try {
    const id = req.params.id;
    const { name, description, columns, rows } = req.body ?? {};
    if (!Array.isArray(columns) || !Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'Valid columns and non-empty rows are required.' });
      return;
    }

    const existing = getAllDatasets().find((d) => d.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }

    const targetId = existing.isSynthetic ? `cleaned-${crypto.randomUUID().slice(0, 8)}` : id;
    const updated = {
      id: targetId,
      name:
        typeof name === 'string' && name.trim()
          ? name.trim()
          : existing.isSynthetic
          ? `${existing.name.replace(' (Demo)', '')} (Cleaned)`
          : existing.name,
      description:
        typeof description === 'string' && description.trim() ? description.trim() : existing.description,
      isSynthetic: existing.isSynthetic && targetId === id,
      columns: columns.map(String),
      rows,
      uploadedAt: new Date().toISOString(),
    };

    saveDataset(updated);
    res.json({ dataset: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update dataset' });
  }
});

app.delete('/api/datasets/:id', (req, res) => {
  try {
    const deleted = deleteUserDataset(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Uploaded dataset not found (synthetic demo datasets are preserved).' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Delete failed' });
  }
});

app.delete('/api/datasets', (_req, res) => {
  try {
    const count = deleteAllUserDatasets();
    res.json({ deletedCount: count });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Clear failed' });
  }
});

// Analysis History
app.get('/api/history', (_req, res) => {
  try {
    res.json({ history: getHistory(60) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch history' });
  }
});

app.post('/api/history', (req, res) => {
  try {
    const { module, title, datasetName, summary, result } = req.body ?? {};
    if (!module || !title || !summary) {
      res.status(400).json({ error: 'module, title, and summary are required.' });
      return;
    }
    const entry = {
      id: `hist-${crypto.randomUUID().slice(0, 10)}`,
      module: String(module).slice(0, 80),
      title: String(title).slice(0, 160),
      datasetName: String(datasetName || 'Manual Input').slice(0, 120),
      summary: String(summary).slice(0, 500),
      result: result ?? null,
      createdAt: new Date().toISOString(),
    };
    addHistory(entry);
    res.status(201).json({ entry });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to record history' });
  }
});

app.delete('/api/history', (_req, res) => {
  try {
    clearHistory();
    res.json({ cleared: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to clear history' });
  }
});

// Execute fixed, safe Python Practical scripts via python3
app.post('/api/practicals/run', async (req, res) => {
  const { practicalId } = req.body ?? {};
  const script = PRACTICAL_SCRIPTS[String(practicalId)];
  if (!script) {
    res.status(400).json({ error: 'Unknown or non-executable practical identifier.' });
    return;
  }

  const start = Date.now();
  try {
    const { stdout, stderr } = await execFileAsync('python3', ['-c', script.code], {
      timeout: 5000,
      maxBuffer: 1024 * 512,
    });
    res.json({
      executed: true,
      runtime: 'Python 3.11 (Server Subprocess)',
      durationMs: Date.now() - start,
      stdout,
      stderr: stderr || '',
    });
  } catch (err) {
    res.status(500).json({
      executed: false,
      error: err instanceof Error ? err.message : 'Python execution failed',
    });
  }
});

// Persistent Server-Side External AI Consent Management (SQLite + signed HttpOnly cookie)
app.get('/api/ai/consent', (req, res) => {
  try {
    const session = resolveOrIssueSession(req);
    const stored = getSessionConsent(session.sid);
    const updatedAt = stored.updatedAt;
    if (session.isNew || !stored.exists) {
      res.setHeader('Set-Cookie', [
        createSessionCookieHeader(session.sid, req),
        createConsentCookieHeader(session.sid, false, updatedAt ?? new Date().toISOString(), req),
      ]);
    }
    res.json({
      consentGiven: stored.consentGiven,
      updatedAt,
      backendEnforced: true,
      persistence: 'sqlite',
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load consent' });
  }
});

const handleUpdateConsent = (req: express.Request, res: express.Response) => {
  try {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin for consent update.' });
      return;
    }
    const { consentGiven } = req.body ?? {};
    if (typeof consentGiven !== 'boolean') {
      res.status(400).json({ error: 'Boolean field consentGiven is required.' });
      return;
    }
    const session = resolveOrIssueSession(req);
    const saved = setSessionConsent(session.sid, consentGiven);
    res.setHeader('Set-Cookie', [
      createSessionCookieHeader(session.sid, req),
      createConsentCookieHeader(session.sid, saved.consentGiven, saved.updatedAt, req),
    ]);
    res.json({
      consentGiven: saved.consentGiven,
      updatedAt: saved.updatedAt,
      backendEnforced: true,
      persistence: 'sqlite',
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save consent' });
  }
};

app.post('/api/ai/consent', handleUpdateConsent);
app.put('/api/ai/consent', handleUpdateConsent);

app.delete('/api/ai/consent', (req, res) => {
  try {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin for consent withdrawal.' });
      return;
    }
    const session = resolveOrIssueSession(req);
    const saved = withdrawSessionConsent(session.sid);
    res.setHeader('Set-Cookie', [
      createSessionCookieHeader(session.sid, req),
      createConsentCookieHeader(session.sid, false, saved.updatedAt, req),
    ]);
    res.json({
      consentGiven: false,
      updatedAt: saved.updatedAt,
      withdrawn: true,
      backendEnforced: true,
      persistence: 'sqlite',
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to withdraw consent' });
  }
});

// Secure Server-Side Gemini AI Statistics Assistant
app.post('/api/ai/chat', async (req, res) => {
  if (!verifyMutationOrigin(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }

  try {
    const { prompt, contextSummary, includeComputedContext, includeDatasetContext, history } =
      req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt text is required.' });
      return;
    }

    // Never trust client-supplied consentGiven. Always look up stored session consent in SQLite.
    const session = resolveOrIssueSession(req);
    const storedConsent = session.isNew ? false : getSessionConsent(session.sid).consentGiven;
    const wantsComputedContext = Boolean(includeComputedContext ?? includeDatasetContext);

    if (wantsComputedContext && !storedConsent) {
      res.status(403).json({
        error:
          'External AI consent is OFF or withdrawn on the server. Enable External AI Consent in AI settings before sending computed context, or uncheck "Include Computed Context".',
        code: 'CONSENT_REQUIRED',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const systemInstruction = `You are StatSense AI's Statistical & Data Science Tutor for a B.Sc. Computer Science (Data Science II) project.
Strict rules:
1. NEVER fabricate, guess, or invent calculation numbers, p-values, t-statistics, means, or model metrics.
2. Only cite numerical results explicitly provided in the Computed Context below. If a value is not in the context, state clearly what inputs or tests the student should run in StatSense AI.
3. Clearly distinguish mathematical/statistical evidence from interpretation or assumptions.
4. Cover formulas clearly using clean text notation, explain assumptions (normality, variance equality, sample size), and recommend appropriate tests (Z-test, t-test, paired t, F-test, Chi-Square, ANOVA, Logistic Regression).`;

    const safeContext =
      storedConsent && wantsComputedContext ? sanitizeComputedContext(contextSummary) : '';
    const contextBlock = safeContext
      ? `\n\n[COMPUTED STATISTICAL CONTEXT FROM APP]\n${safeContext}\n[END CONTEXT]`
      : '';

    const priorHistoryText = Array.isArray(history)
      ? history
          .slice(-6)
          .map((m: { role?: string; content?: string }) => `${m.role === 'user' ? 'Student' : 'StatSense AI'}: ${String(m.content || '').slice(0, 1000)}`)
          .join('\n')
      : '';

    const fullInput = [
      priorHistoryText ? `Previous conversation:\n${priorHistoryText}` : '',
      contextBlock,
      `Student question: ${prompt.trim().slice(0, 4000)}`,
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

    res.json({
      reply: answer,
      usedComputedContext: Boolean(contextBlock),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const PORT = 3000;
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StatSense AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
