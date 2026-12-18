import { AlertCircle, Bot, Eye, Lock, Send, ShieldCheck, ShieldOff } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { DatasetRecord } from '../data/sampleDatasets';
import { profileDataset } from '../engine/stats';
import { apiUrl } from '../lib/api';
import { HistoryEntry } from '../types';

interface AiAssistantViewProps {
  activeDataset: DatasetRecord | null;
  history: HistoryEntry[];
  consentGiven: boolean;
  consentUpdatedAt: string | null;
  consentSaving: boolean;
  onToggleConsent: (val: boolean) => Promise<void>;
  onWithdrawConsent: () => Promise<void>;
  geminiConfigured: boolean;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  contextTag?: 'prompt-only' | 'with-context';
}

const SUGGESTED_PROMPTS = [
  'Explain the difference between Type I error (α), Type II error (β), and p-value with a formula.',
  'Explain how Logistic Regression transforms linear log-odds into probabilities via the Sigmoid function.',
  'Suggest the most suitable hypothesis tests for my active dataset columns and explain why.',
  'Interpret my latest hypothesis test or logistic regression result from session history.',
  'Write clean Python Pandas & SciPy code to run an independent t-test and ANOVA.',
];

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  activeDataset,
  history,
  consentGiven,
  consentUpdatedAt,
  consentSaving,
  onToggleConsent,
  onWithdrawConsent,
  geminiConfigured,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hello! I am your StatSense AI Statistics Tutor powered by Gemini. Ask general statistical theory, formula, or Python questions right away in Prompt-Only mode without sharing any dataset information. To ask about your active dataset summary or computed test results, enable External AI Consent and check "Include Computed Context".',
    },
  ]);
  const [input, setInput] = useState('');
  const [includeContext, setIncludeContext] = useState(false);
  const [showContextPreview, setShowContextPreview] = useState(false);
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

  const contextWithoutConsent = includeContext && !consentGiven;
  const willShareContext = consentGiven && includeContext;

  // Immediately clear consent validation errors once settings become valid
  useEffect(() => {
    if (!contextWithoutConsent && error) {
      setError((prev) =>
        prev && prev.toLowerCase().includes('consent') ? null : prev
      );
    }
  }, [contextWithoutConsent, error]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    if (includeContext && !consentGiven) {
      setError(
        'External AI Consent is OFF. Enable External AI Consent to send computed context, or uncheck "Include Computed Context" to send a prompt-only question.'
      );
      return;
    }

    setError(null);
    const canAttach = consentGiven && includeContext;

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
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'StatSense',
        },
        body: JSON.stringify({
          prompt: text,
          contextSummary: canAttach ? computedContext : '',
          includeComputedContext: canAttach,
          history: nextMessages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        if (resp.status === 403 && data.code === 'CONSENT_REQUIRED') {
          await onWithdrawConsent().catch(() => undefined);
        }
        throw new Error(data.error || 'Failed to reach AI service');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          contextTag: data.usedComputedContext ? 'with-context' : 'prompt-only',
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
          <div className="flex items-center justify-between gap-2">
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
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-mono ${
                consentGiven
                  ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-900 text-slate-400 border border-slate-700'
              }`}
            >
              Consent: {consentGiven ? 'ON' : 'OFF'}
            </span>
          </div>

          {/* Pre-Consent Explanation & Scope */}
          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5 space-y-2 text-[11px] text-slate-300 leading-relaxed">
            <div className="flex items-center gap-1.5 font-semibold text-slate-100">
              <Lock className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span>Privacy & Google Gemini Disclosure</span>
            </div>
            <p className="text-slate-400">
              External AI consent is <strong className="text-slate-200">OFF by default</strong> and enforced on the server. Enabling consent allows selected summary information to be sent to Google&rsquo;s Gemini API:
            </p>
            <ul className="space-y-1 text-slate-400 list-disc pl-4">
              <li>
                <span className="text-slate-200">Prompt-only questions:</span> Only your typed question and recent chat messages are sent (no dataset context).
              </li>
              <li>
                <span className="text-slate-200">When Consent ON + Include Computed Context ON:</span> Minimum computed schema/column averages &amp; up to 5 recent test summaries.
              </li>
              <li>
                <span className="text-emerald-300">Never sent:</span> Raw CSV records, individual rows, or API credentials.
              </li>
            </ul>
          </div>

          {/* Independent Controls */}
          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5 space-y-3 text-xs">
            <div className="space-y-2">
              <label className="flex items-start gap-2.5 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  disabled={consentSaving}
                  onChange={(e) => {
                    void onToggleConsent(e.target.checked);
                  }}
                  className="mt-0.5 accent-cyan-400"
                />
                <span>
                  <span className="font-medium text-slate-100 block">
                    External AI Consent
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Persistently allow Google&rsquo;s Gemini API to receive computed summaries when attached. You can withdraw at any time.
                  </span>
                </span>
              </label>

              {consentGiven && (
                <div className="flex items-center justify-between gap-2 pl-6 pt-1">
                  <span className="text-[10px] text-slate-500">
                    {consentUpdatedAt
                      ? `Saved ${new Date(consentUpdatedAt).toLocaleTimeString()}`
                      : 'Saved on server'}
                  </span>
                  <button
                    type="button"
                    disabled={consentSaving}
                    onClick={() => void onWithdrawConsent()}
                    className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-950/30 hover:bg-rose-950/60 px-2 py-1 text-[11px] text-rose-200 transition-colors"
                  >
                    <ShieldOff className="h-3 w-3" />
                    Withdraw Consent
                  </button>
                </div>
              )}
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer text-slate-200 pt-2.5 border-t border-slate-800">
              <input
                type="checkbox"
                checked={includeContext}
                onChange={(e) => {
                  setIncludeContext(e.target.checked);
                }}
                className="mt-0.5 accent-purple-400"
              />
              <span>
                <span className="font-medium text-slate-100 flex items-center gap-2">
                  <span>Include Computed Context</span>
                  <span className="text-[10px] font-mono text-slate-400">
                    ({includeContext ? 'ON' : 'OFF'})
                  </span>
                </span>
                <span className="text-[11px] text-slate-400 block mt-0.5">
                  Attach active dataset column statistics and recent computed results. Leave OFF to ask ordinary AI questions without dataset context.
                </span>
              </span>
            </label>
          </div>

          {/* What Will Be Shared Status Panel */}
          <div
            className={`rounded-lg border p-3 text-[11px] space-y-2 ${
              willShareContext
                ? 'border-cyan-500/40 bg-cyan-950/20 text-cyan-100'
                : contextWithoutConsent
                ? 'border-amber-500/40 bg-amber-950/25 text-amber-100'
                : 'border-slate-800 bg-[#070B14]/70 text-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">
                {willShareContext
                  ? 'Sharing: Prompt + Minimum Computed Context'
                  : contextWithoutConsent
                  ? 'Blocked: Consent Required for Context'
                  : 'Sharing: Prompt Only (No Dataset Context)'}
              </span>
              {computedContext && (
                <button
                  type="button"
                  onClick={() => setShowContextPreview((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300"
                >
                  <Eye className="h-3 w-3" />
                  {showContextPreview ? 'Hide preview' : 'Preview summary'}
                </button>
              )}
            </div>
            <p className="text-slate-400">
              {willShareContext
                ? `Only schema & aggregate stats for "${activeDataset?.name ?? 'Active Workspace'}" and ${Math.min(history.length, 5)} computed summaries will be sent.`
                : contextWithoutConsent
                ? 'Computed context cannot be sent while External AI Consent is OFF.'
                : 'Dataset summaries, calculated statistics, and raw records will NOT be sent to Gemini.'}
            </p>
            {showContextPreview && computedContext && (
              <pre className="max-h-36 overflow-y-auto rounded border border-slate-800 bg-[#050811] p-2 font-mono text-[10px] text-slate-300 whitespace-pre-wrap">
                {computedContext}
              </pre>
            )}
          </div>

          <div className="flex items-start gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Backend enforcement: The server verifies your stored consent record before forwarding any computed context to Gemini.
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
        <div className="border-b border-slate-800 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-200">
            Request Mode:{' '}
            <span
              className={
                willShareContext
                  ? 'text-cyan-300'
                  : contextWithoutConsent
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }
            >
              {willShareContext
                ? 'Approved Computed Context Enabled'
                : contextWithoutConsent
                ? 'Waiting for External AI Consent (or uncheck Computed Context)'
                : 'Prompt-Only Mode (No Dataset Context Shared)'}
            </span>
          </span>
          <span className="text-[11px] text-slate-400">
            Raw CSV rows remain strictly local
          </span>
        </div>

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
                {m.role === 'assistant' && m.contextTag && (
                  <div className="mt-2 pt-1.5 border-t border-slate-800/80 text-[10px] text-slate-500">
                    {m.contextTag === 'with-context'
                      ? 'Answered with approved computed statistical context'
                      : 'Answered in prompt-only mode (no dataset context sent)'}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs text-cyan-400 animate-pulse">
              {willShareContext
                ? 'Analyzing prompt and approved statistical summary with Gemini...'
                : 'Sending prompt-only statistical query to Gemini...'}
            </div>
          )}
        </div>

        {/* Single clear validation / error notice (never duplicated, clears automatically when valid) */}
        {(contextWithoutConsent || error) && (
          <div
            role="alert"
            className={`mx-5 mb-2 flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
              error
                ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
            }`}
          >
            <AlertCircle
              className={`h-4 w-4 shrink-0 mt-0.5 ${
                error ? 'text-rose-400' : 'text-amber-400'
              }`}
            />
            <span>
              {error ??
                '"Include Computed Context" is ON while External AI Consent is OFF. Enable External AI Consent to share aggregated summaries, or uncheck "Include Computed Context" to send a prompt-only question.'}
            </span>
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
            placeholder={
              willShareContext
                ? 'Ask about your dataset summary stats, p-values, or Logistic Regression...'
                : 'Ask about statistical formulas, hypothesis tests, or Python code (prompt-only)...'
            }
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
