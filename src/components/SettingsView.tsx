import { Database, Server, ShieldAlert, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { HealthInfo } from '../types';

interface SettingsViewProps {
  health: HealthInfo | null;
  consentGiven: boolean;
  onToggleConsent: (val: boolean) => void;
  onClearUploadedDatasets: () => Promise<void>;
  onClearHistory: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  health,
  consentGiven,
  onToggleConsent,
  onClearUploadedDatasets,
  onClearHistory,
}) => {
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Data Storage & Privacy Disclosure */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-display font-semibold text-slate-100">
              Data Storage & Security Disclosure
            </h2>
          </div>
          <div className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
            <p>
              <strong className="text-slate-100">Local SQLite Persistence:</strong> Uploaded CSV datasets and analysis logs are stored locally on the application server in SQLite (<span className="font-mono text-cyan-300">data/statsense.db</span>). If the container workspace is reset, local files may not persist across ephemeral cloud deployments unless backed by PostgreSQL.
            </p>
            <p>
              <strong className="text-slate-100">Code Execution Safeguard:</strong> Uploaded CSV data is strictly parsed as inert text/numeric values and is never executed. Server-side Python execution only runs fixed, allowlisted practical scripts.
            </p>
            <p>
              <strong className="text-slate-100">API Key Protection:</strong> Gemini API credentials remain exclusively on the server (<span className="font-mono">process.env.GEMINI_API_KEY</span>) and are never sent to the browser.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5">
            <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => onToggleConsent(e.target.checked)}
                className="mt-0.5 accent-cyan-400"
              />
              <span>
                Allow AI Statistics Tutor to include aggregated dataset column statistics and recent test summaries in Gemini prompts.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={async () => {
                await onClearUploadedDatasets();
                setNotice('All user-uploaded datasets have been removed from SQLite.');
              }}
              className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 hover:bg-rose-950/60 px-3.5 py-2 text-xs font-medium text-rose-200 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete All Uploaded CSVs
            </button>
            <button
              onClick={async () => {
                await onClearHistory();
                setNotice('Analysis history cleared.');
              }}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070B14] hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Clear Analysis History
            </button>
          </div>
          {notice && <div className="text-xs text-emerald-300">{notice}</div>}
        </div>

        {/* Runtime & Python FastAPI Architecture */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Server className="h-5 w-5 text-purple-400" />
            <h2 className="text-base font-display font-semibold text-slate-100">
              Runtime & Python FastAPI Backend Architecture
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs font-mono">
            <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
              <div className="font-sans text-slate-400">Active API Server</div>
              <div className="text-slate-100 mt-1">{health?.runtime ?? 'Express + TSX'}</div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
              <div className="font-sans text-slate-400">Active Database</div>
              <div className="text-cyan-300 mt-1">{health?.database ?? 'SQLite'}</div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
              <div className="font-sans text-slate-400">Container Python</div>
              <div className="text-emerald-300 mt-1">
                {health?.pythonVersion ?? 'Unavailable'} (stdlib)
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
              <div className="font-sans text-slate-400">Pandas / SciPy Service</div>
              <div className="text-amber-300 mt-1">
                {health?.pandasAvailable ? 'Installed' : 'Blueprint in python_backend/'}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 text-xs text-slate-300 space-y-2">
            <div className="font-semibold text-slate-100">
              Standalone Python FastAPI + PostgreSQL Deployment
            </div>
            <p className="text-slate-400">
              This repository includes a complete FastAPI, Pandas, NumPy, SciPy, and Scikit-learn backend inside <span className="font-mono text-cyan-300">python_backend/</span> with SQLite/PostgreSQL SQLAlchemy models:
            </p>
            <pre className="rounded bg-[#0A101E] p-3 font-mono text-[11px] text-cyan-200 overflow-x-auto">
{`cd python_backend
pip install -r requirements.txt
export DATABASE_URL="sqlite:///./statsense.db" # or postgresql+psycopg://...
uvicorn main:app --host 0.0.0.0 --port 8000`}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
