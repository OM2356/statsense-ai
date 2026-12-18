import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  Calculator,
  Database,
  FileCode2,
  FlaskConical,
  Shuffle,
  TrendingUp,
} from 'lucide-react';
import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DatasetRecord } from '../data/sampleDatasets';
import { buildHistogram, profileDataset, toFiniteNumber } from '../engine/stats';
import { HistoryEntry, ModuleId } from '../types';

interface DashboardViewProps {
  activeDataset: DatasetRecord | null;
  datasets: DatasetRecord[];
  history: HistoryEntry[];
  onSelectDataset: (id: string) => void;
  onSelectModule: (id: ModuleId) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  activeDataset,
  datasets,
  history,
  onSelectDataset,
  onSelectModule,
}) => {
  const overview = useMemo(() => {
    if (!activeDataset) return null;
    return profileDataset(activeDataset.rows, activeDataset.columns);
  }, [activeDataset]);

  const primaryNumericCol = useMemo(() => {
    if (!overview) return null;
    return overview.columns.find((c) => c.type === 'numeric') ?? null;
  }, [overview]);

  const histogramData = useMemo(() => {
    if (!activeDataset || !primaryNumericCol) return [];
    const vals = activeDataset.rows
      .map((r) => toFiniteNumber(r[primaryNumericCol.name]))
      .filter((v): v is number => v !== null);
    return buildHistogram(vals, 10);
  }, [activeDataset, primaryNumericCol]);

  const testsPerformed = useMemo(
    () => history.filter((h) => h.module === 'Hypothesis Testing').length,
    [history]
  );

  const modelsTrained = useMemo(
    () => history.filter((h) => h.module === 'Logistic Regression').length,
    [history]
  );

  const quickModules: {
    id: ModuleId;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'probability',
      title: 'Probability Lab',
      desc: "Bayes' theorem, laws, conditional probability & Monte Carlo.",
      icon: Calculator,
    },
    {
      id: 'logistic',
      title: 'Logistic Regression',
      desc: 'Train binary classifier, inspect ROC/AUC & decision threshold.',
      icon: TrendingUp,
    },
    {
      id: 'hypothesis',
      title: 'Hypothesis Testing',
      desc: 'CLT, CIs, Z-tests, t-tests, F-test, Chi-Square & One-Way ANOVA.',
      icon: FlaskConical,
    },
    {
      id: 'sampling',
      title: 'Sampling Studio',
      desc: 'SRS, Stratified, Systematic, Cluster & Multistage comparison.',
      icon: Shuffle,
    },
    {
      id: 'eda',
      title: 'Data Cleaning & EDA',
      desc: 'Missing values, duplicates, IQR outliers, Group-By & CSV export.',
      icon: BarChart3,
    },
    {
      id: 'practicals',
      title: 'Python Practical Lab',
      desc: 'Execute Practicals 1–4 with algorithms, outputs & .py downloads.',
      icon: FileCode2,
    },
  ];

  const corr = overview?.correlationMatrix;

  return (
    <div className="space-y-6">
      {/* Context Banner: Synthetic vs Real Uploaded Data */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1424] px-5 py-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>StatSense AI</span>
            <span aria-hidden="true">·</span>
            <span>From Statistical Theory to Intelligent Predictions</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-display font-semibold text-slate-100">
            {activeDataset ? activeDataset.name : 'Analytics Workspace'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
            {activeDataset?.isSynthetic ? (
              <span className="inline-flex items-center gap-1.5 text-amber-300/90">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Currently displaying clearly labelled synthetic demonstration data. Upload your own CSV in Dataset Manager for real analysis.
              </span>
            ) : activeDataset ? (
              <span className="text-cyan-300">
                Analysing user-uploaded CSV dataset stored locally in SQLite.
              </span>
            ) : (
              'No dataset selected. Upload a CSV file or select a synthetic demonstration dataset.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Select active dataset"
            value={activeDataset?.id ?? ''}
            onChange={(e) => onSelectDataset(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none max-w-[260px]"
          >
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.isSynthetic ? `[Synthetic] ${d.name}` : `[CSV] ${d.name}`}
              </option>
            ))}
          </select>
          <button
            onClick={() => onSelectModule('datasets')}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            <Database className="h-3.5 w-3.5" />
            Manage Datasets
          </button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">Total Records</div>
          <div className="mt-2 text-2xl font-mono font-semibold text-slate-100 tabular-nums">
            {overview ? overview.rowCount.toLocaleString() : '0'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {activeDataset?.isSynthetic ? 'Synthetic cohort' : 'Uploaded CSV'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">Total Columns</div>
          <div className="mt-2 text-2xl font-mono font-semibold text-slate-100 tabular-nums">
            {overview ? overview.columnCount : '0'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {overview
              ? `${overview.columns.filter((c) => c.type === 'numeric').length} numeric`
              : 'No schema'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">Missing Values</div>
          <div className="mt-2 text-2xl font-mono font-semibold text-amber-300 tabular-nums">
            {overview ? overview.missingCells.toLocaleString() : '0'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {overview ? `${overview.duplicateRowCount} duplicate rows` : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">Data Quality</div>
          <div className="mt-2 text-2xl font-mono font-semibold text-emerald-400 tabular-nums">
            {overview ? `${overview.dataQualityPct.toFixed(1)}%` : '0.0%'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Non-null cell ratio</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">Hypothesis Tests</div>
          <div className="mt-2 text-2xl font-mono font-semibold text-cyan-300 tabular-nums">
            {testsPerformed}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Executed this workspace</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">ML Models Trained</div>
          <div className="mt-2 text-2xl font-mono font-semibold text-purple-300 tabular-nums">
            {modelsTrained}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Logistic pipelines</div>
        </div>
      </div>

      {/* Distribution Chart + Correlation Heatmap */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-xl border border-slate-800 bg-[#0D1424] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-100">
                Primary Distribution {primaryNumericCol ? `· ${primaryNumericCol.name}` : ''}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {primaryNumericCol
                  ? `Mean ${primaryNumericCol.mean?.toFixed(2)} · SD ${primaryNumericCol.stdDev?.toFixed(2)} · Median ${primaryNumericCol.median?.toFixed(2)}`
                  : 'Upload a dataset with numeric columns to inspect distributions'}
              </p>
            </div>
            <button
              onClick={() => onSelectModule('visualizations')}
              className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 whitespace-nowrap"
            >
              Full Studio <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="h-64 w-full">
            {histogramData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histogramData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="bin" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#070B14',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F1F5F9',
                    }}
                  />
                  <Bar dataKey="count" name="Frequency" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No numeric distribution available.
              </div>
            )}
          </div>
        </div>

        {/* Correlation Heatmap */}
        <div className="xl:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-100">
                Pearson Correlation Matrix
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Pairwise linear correlation (r ∈ [-1, +1])
              </p>
            </div>
            <button
              onClick={() => onSelectModule('eda')}
              className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 whitespace-nowrap"
            >
              EDA Studio <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {corr && corr.columns.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] font-mono border-collapse">
                <thead>
                  <tr>
                    <th className="p-1.5 text-left text-slate-400 font-normal">Feature</th>
                    {corr.columns.slice(0, 6).map((col) => (
                      <th
                        key={col}
                        className="p-1.5 text-center text-slate-400 font-normal max-w-[70px] truncate"
                        title={col}
                      >
                        {col.slice(0, 8)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {corr.columns.slice(0, 6).map((rowCol, i) => (
                    <tr key={rowCol}>
                      <td className="p-1.5 text-slate-300 truncate max-w-[90px]" title={rowCol}>
                        {rowCol.slice(0, 11)}
                      </td>
                      {corr.columns.slice(0, 6).map((_, j) => {
                        const r = corr.values[i][j];
                        const intensity = Math.min(0.85, Math.abs(r) * 0.75);
                        const bg =
                          r >= 0
                            ? `rgba(6, 182, 212, ${intensity.toFixed(2)})`
                            : `rgba(139, 92, 246, ${intensity.toFixed(2)})`;
                        return (
                          <td
                            key={j}
                            style={{ backgroundColor: bg }}
                            className="p-1.5 text-center text-slate-100 border border-[#070B14] tabular-nums"
                          >
                            {r.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex h-48 items-center justify-center text-xs text-slate-500">
              Need at least 2 numeric columns to compute correlations.
            </div>
          )}
        </div>
      </div>

      {/* Quick-Access Modules + Recent Analysis History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-slate-100">
              Quick-Access Laboratories
            </h2>
            <button
              onClick={() => onSelectModule('assistant')}
              className="flex items-center gap-1.5 text-xs text-purple-300 hover:text-purple-200"
            >
              <Bot className="h-3.5 w-3.5" />
              Ask AI Tutor
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {quickModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  onClick={() => onSelectModule(mod.id)}
                  className="group flex items-start gap-3 rounded-xl border border-slate-800 bg-[#0D1424] p-4 text-left hover:border-cyan-500/40 hover:bg-[#111A2E] transition-colors"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800/90 text-cyan-400 group-hover:bg-blue-500/20">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-100">{mod.title}</div>
                    <div className="text-xs text-slate-400 mt-1 line-clamp-2">{mod.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recent Analysis History */}
        <div className="xl:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-display font-semibold text-slate-100">
              Recent Analysis History
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">{history.length} logged</span>
          </div>
          {history.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No statistical tests or ML runs logged yet. Run a test in Hypothesis Testing or train Logistic Regression to populate real history.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-72 overflow-y-auto">
              {history.slice(0, 8).map((item) => (
                <div key={item.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200 truncate">{item.title}</span>
                    <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                      {new Date(item.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-slate-400 mt-0.5 truncate">
                    {item.module} · {item.datasetName}
                  </div>
                  <div className="text-slate-300 mt-1">{item.summary}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
