import { AlertCircle, Bot, Send, ShieldCheck } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { DatasetRecord } from '../data/sampleDatasets';
import { profileDataset } from '../engine/stats';
import { apiUrl } from '../lib/api';
import { HistoryEntry } from '../types';

interface AiAssistantViewProps {
  activeDataset: DatasetRecord | null;
  history: HistoryEntry[];
  consentGiven: boolean;
  onToggleConsent: (val: boolean) => void;
  geminiConfigured: boolean;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTED_PROMPTS = [
  'Suggest the most suitable hypothesis tests for my active dataset columns and explain why.',
  'Interpret my latest hypothesis test or logistic regression result from session history.',
  'Explain the difference between Type I error (α), Type II error (β), and p-value with a formula.',
  'Explain how Logistic Regression transforms linear log-odds into probabilities via the Sigmoid function.',
  'Write clean Python Pandas & SciPy code to run an independent t-test and ANOVA on my dataset schema.',
];

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  activeDataset,
  history,
  consentGiven,
  onToggleConsent,
  geminiConfigured,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hello! I am your StatSense AI Statistics Tutor powered by Gemini. I can explain statistical formulas, interpret your computed p-values and logistic regression metrics, recommend tests for your dataset schema, and write Python analysis code. I never fabricate numbers—enable dataset context consent below if you want me to reference your active dataset summary.',
    },
  ]);
  const [input, setInput] = useState('');
  const [includeContext, setIncludeContext] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const computedContext = useMemo(() => {
    const parts: string[] = [];
    if (activeDataset) {
      const ov = profileDataset(activeDataset.rows, activeDataset.columns);
      parts.push(
        `Dataset: ${activeDataset.name} (${activeDataset.isSynthetic ? 'Synthetic Demo' : 'User Uploaded CSV'})`,
        `Shape: ${ov.rowCount} rows x ${ov.columnCount} columns, Missing cells: ${ov.missingCells}, Data quality: ${ov.dataQualityPct.toFixed(1)}%`
      );
      parts.push(
        'Columns: ' +
          ov.columns
            .map((c) =>
              c.type === 'numeric'
                ? `${c.name}(numeric, mean=${c.mean?.toFixed(2)}, sd=${c.stdDev?.toFixed(2)}, missing=${c.missing})`
                : `${c.name}(${c.type}, unique=${c.unique}, missing=${c.missing})`
            )
            .join('; ')
      );
    }
    if (history.length > 0) {
      parts.push(
        'Recent Computed Results:\n' +
          history
            .slice(0, 5)
            .map((h) => `- [${h.module}] ${h.title}: ${h.summary}`)
            .join('\n')
      );
    }
    return parts.join('\n');
  }, [activeDataset, history]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;
    setError(null);

    if (includeContext && !consentGiven) {
      setError(
        'Please check the external AI consent toggle before sending your dataset summary to Gemini, or uncheck "Include Computed Context".'
      );
      return;
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInput('');
    setLoading(true);

    try {
      const resp = await fetch(apiUrl('/api/ai/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          contextSummary: includeContext ? computedContext : '',
          includeDatasetContext: includeContext,
          consentGiven,
          history: nextMessages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to reach AI service');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Context & Consent Panel */}
      <div className="lg:col-span-4 space-y-4">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Bot className="h-5 w-5 text-purple-400" />
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-100">
                AI Statistics Tutor
              </h2>
              <div className="text-xs text-slate-400">
                Server-side Gemini API ({geminiConfigured ? 'Configured' : 'Awaiting Key'})
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5 space-y-2.5 text-xs">
            <label className="flex items-start gap-2 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => onToggleConsent(e.target.checked)}
                className="mt-0.5 accent-cyan-400"
              />
              <span>
                I consent to sending aggregated dataset statistics & test summaries (never raw private CSV rows) to the server-side Gemini API.
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-slate-300 pt-1 border-t border-slate-800">
              <input
                type="checkbox"
                checked={includeContext}
                onChange={(e) => setIncludeContext(e.target.checked)}
                className="accent-purple-400"
              />
              <span>Attach Computed Context to Prompts</span>
            </label>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Safeguard: Gemini only receives summary statistics and computed results, and is instructed never to fabricate numbers.
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-2.5">
          <div className="text-xs font-semibold text-slate-200">Suggested Questions</div>
          <div className="space-y-2">
            {SUGGESTED_PROMPTS.map((q) => (
              <button
                key={q}
                onClick={() => sendMessage(q)}
                disabled={loading}
                className="w-full text-left rounded-lg border border-slate-800 bg-[#070B14] hover:border-cyan-500/40 px-3 py-2 text-xs text-slate-300 hover:text-white transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Chat Stream */}
      <div className="lg:col-span-8 flex flex-col rounded-xl border border-slate-800 bg-[#0D1424] h-[640px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#070B14] border border-slate-800 text-slate-200'
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs text-cyan-400 animate-pulse">
              Analyzing statistical context with Gemini...
            </div>
          )}
        </div>

        {error && (
          <div className="mx-5 mb-2 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="border-t border-slate-800 p-4 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about p-values, ANOVA, Logistic Regression, or your dataset..."
            className="flex-1 rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-2.5 text-xs font-medium text-white transition-colors"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
