import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DatasetRecord } from '../data/sampleDatasets';
import {
  buildHistogram,
  mean,
  pearsonCorrelation,
  profileDataset,
  quantile,
  toFiniteNumber,
} from '../engine/stats';

interface VisualizationStudioViewProps {
  activeDataset: DatasetRecord | null;
}

type ChartKind = 'histogram' | 'bar' | 'line' | 'boxplot' | 'scatter' | 'pie' | 'heatmap';

const CHART_COLORS = ['#3B82F6', '#06B6D4', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899'];

export const VisualizationStudioView: React.FC<VisualizationStudioViewProps> = ({
  activeDataset,
}) => {
  const [chartKind, setChartKind] = useState<ChartKind>('histogram');
  const [colX, setColX] = useState('');
  const [colY, setColY] = useState('');
  const [groupCol, setGroupCol] = useState('');

  const overview = useMemo(
    () => (activeDataset ? profileDataset(activeDataset.rows, activeDataset.columns) : null),
    [activeDataset]
  );

  const numericCols = useMemo(
    () => overview?.columns.filter((c) => c.type === 'numeric').map((c) => c.name) ?? [],
    [overview]
  );
  const categoricalCols = useMemo(
    () => overview?.columns.filter((c) => c.type !== 'numeric').map((c) => c.name) ?? [],
    [overview]
  );

  const effX = colX || numericCols[0] || activeDataset?.columns[0] || '';
  const effY = colY || numericCols[1] || numericCols[0] || '';
  const effCat = groupCol || categoricalCols[0] || activeDataset?.columns[0] || '';

  const histData = useMemo(() => {
    if (!activeDataset || !effX) return [];
    const vals = activeDataset.rows
      .map((r) => toFiniteNumber(r[effX]))
      .filter((v): v is number => v !== null);
    return buildHistogram(vals, 14);
  }, [activeDataset, effX]);

  const catCounts = useMemo(() => {
    if (!activeDataset || !effCat) return [];
    const counts = new Map<string, { sum: number; count: number }>();
    for (const r of activeDataset.rows) {
      const k = String(r[effCat] ?? 'Missing');
      const v = effX ? toFiniteNumber(r[effX]) : null;
      const cur = counts.get(k) ?? { sum: 0, count: 0 };
      cur.count += 1;
      if (v !== null) cur.sum += v;
      counts.set(k, cur);
    }
    return [...counts.entries()].slice(0, 12).map(([name, info]) => ({
      name,
      count: info.count,
      meanVal: info.count > 0 ? Number((info.sum / info.count).toFixed(2)) : 0,
    }));
  }, [activeDataset, effCat, effX]);

  const scatterResult = useMemo(() => {
    if (!activeDataset || !effX || !effY) return { points: [], r: 0 };
    const xs: number[] = [];
    const ys: number[] = [];
    const points: { x: number; y: number }[] = [];
    for (const r of activeDataset.rows) {
      const x = toFiniteNumber(r[effX]);
      const y = toFiniteNumber(r[effY]);
      if (x !== null && y !== null) {
        xs.push(x);
        ys.push(y);
        points.push({ x, y });
      }
    }
    return { points, r: xs.length >= 2 ? pearsonCorrelation(xs, ys) : 0 };
  }, [activeDataset, effX, effY]);

  const lineData = useMemo(() => {
    if (!activeDataset || !effX) return [];
    return activeDataset.rows.slice(0, 80).map((r, i) => ({
      index: i + 1,
      xVal: toFiniteNumber(r[effX]) ?? 0,
      yVal: effY ? toFiniteNumber(r[effY]) ?? 0 : 0,
    }));
  }, [activeDataset, effX, effY]);

  // Box-plot stats across groups (or overall)
  const boxStats = useMemo(() => {
    if (!activeDataset || !effX) return [];
    const groups = new Map<string, number[]>();
    for (const r of activeDataset.rows) {
      const grp = effCat && effCat !== effX ? String(r[effCat] ?? 'All') : effX;
      const val = toFiniteNumber(r[effX]);
      if (val !== null) {
        if (!groups.has(grp)) groups.set(grp, []);
        groups.get(grp)!.push(val);
      }
    }
    return [...groups.entries()].slice(0, 6).map(([name, vals]) => {
      const s = [...vals].sort((a, b) => a - b);
      const q1 = quantile(s, 0.25);
      const med = quantile(s, 0.5);
      const q3 = quantile(s, 0.75);
      const iqr = q3 - q1;
      const lowFence = q1 - 1.5 * iqr;
      const highFence = q3 + 1.5 * iqr;
      const inliers = s.filter((v) => v >= lowFence && v <= highFence);
      const outliers = s.filter((v) => v < lowFence || v > highFence);
      return {
        name,
        min: inliers[0] ?? s[0],
        q1,
        median: med,
        q3,
        max: inliers[inliers.length - 1] ?? s[s.length - 1],
        mean: mean(s),
        outliers,
      };
    });
  }, [activeDataset, effX, effCat]);

  if (!activeDataset || !overview) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-10 text-center text-sm text-slate-400">
        Select or upload a CSV dataset to build interactive visualizations.
      </div>
    );
  }

  const globalMin = boxStats.length > 0 ? Math.min(...boxStats.flatMap((b) => [b.min, ...b.outliers])) : 0;
  const globalMax = boxStats.length > 0 ? Math.max(...boxStats.flatMap((b) => [b.max, ...b.outliers])) : 100;
  const boxSpan = globalMax - globalMin || 1;

  return (
    <div className="space-y-6">
      {/* Chart Type Selector & Variable Controls */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-[#070B14] border border-slate-800 w-fit">
          {[
            { id: 'histogram', label: 'Histogram' },
            { id: 'bar', label: 'Bar Chart' },
            { id: 'line', label: 'Line Chart' },
            { id: 'boxplot', label: 'Box Plot' },
            { id: 'scatter', label: 'Scatter Plot' },
            { id: 'pie', label: 'Pie Chart' },
            { id: 'heatmap', label: 'Correlation Heatmap' },
          ].map((c) => (
            <button
              key={c.id}
              onClick={() => setChartKind(c.id as ChartKind)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                chartKind === c.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {chartKind !== 'heatmap' && chartKind !== 'pie' && chartKind !== 'bar' && (
            <label className="space-y-1">
              <span className="text-slate-400">Primary Numeric Field (X)</span>
              <select
                value={effX}
                onChange={(e) => setColX(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-slate-200"
              >
                {numericCols.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
          )}

          {(chartKind === 'scatter' || chartKind === 'line') && (
            <label className="space-y-1">
              <span className="text-slate-400">Secondary Numeric Field (Y)</span>
              <select
                value={effY}
                onChange={(e) => setColY(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-slate-200"
              >
                {numericCols.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
          )}

          {(chartKind === 'bar' || chartKind === 'pie' || chartKind === 'boxplot') && (
            <label className="space-y-1">
              <span className="text-slate-400">Category / Group Field</span>
              <select
                value={effCat}
                onChange={(e) => setGroupCol(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-slate-200"
              >
                {activeDataset.columns.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {/* Main Chart Viewport */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6">
        {chartKind === 'histogram' && (
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={histData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="bin" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }} />
                <Bar dataKey="count" name={`Frequency (${effX})`} fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {chartKind === 'bar' && (
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={catCounts}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }} />
                <Legend />
                <Bar dataKey="count" name="Record Count" fill="#06B6D4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {chartKind === 'line' && (
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={lineData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="index" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }} />
                <Legend />
                <Line type="monotone" dataKey="xVal" name={effX} stroke="#3B82F6" strokeWidth={2} dot={false} />
                {effY !== effX && (
                  <Line type="monotone" dataKey="yVal" name={effY} stroke="#06B6D4" strokeWidth={2} dot={false} />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {chartKind === 'scatter' && (
          <div>
            <div className="text-xs text-slate-300 mb-3 font-mono">
              Pearson r({effX}, {effY}) = <span className="text-cyan-300 font-semibold">{scatterResult.r.toFixed(4)}</span>
            </div>
            <div className="h-96">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis type="number" dataKey="x" name={effX} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis type="number" dataKey="y" name={effY} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }} />
                  <Scatter name="Observations" data={scatterResult.points} fill="#8B5CF6" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {chartKind === 'pie' && (
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={catCounts} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={130} label>
                  {catCounts.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}

        {chartKind === 'boxplot' && (
          <div className="space-y-4">
            <div className="text-xs text-slate-400">
              Five-number summary (Min whisker, Q1, Median, Q3, Max whisker) + IQR outliers for <span className="text-slate-200 font-medium">{effX}</span>
            </div>
            <div className="space-y-4 pt-2">
              {boxStats.map((b) => {
                const pct = (v: number) => ((v - globalMin) / boxSpan) * 100;
                return (
                  <div key={b.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-200">{b.name}</span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        Min {b.min.toFixed(1)} · Q1 {b.q1.toFixed(1)} · Med {b.median.toFixed(1)} · Q3 {b.q3.toFixed(1)} · Max {b.max.toFixed(1)}
                      </span>
                    </div>
                    <div className="relative h-8 rounded-lg bg-[#070B14] border border-slate-800 px-3">
                      <div className="relative h-full w-full">
                        {/* Whisker line */}
                        <div
                          style={{ left: `${pct(b.min)}%`, width: `${Math.max(1, pct(b.max) - pct(b.min))}%` }}
                          className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-slate-500"
                        />
                        {/* IQR Box */}
                        <div
                          style={{ left: `${pct(b.q1)}%`, width: `${Math.max(1, pct(b.q3) - pct(b.q1))}%` }}
                          className="absolute top-1.5 bottom-1.5 rounded bg-blue-500/40 border border-cyan-400"
                        />
                        {/* Median Marker */}
                        <div
                          style={{ left: `${pct(b.median)}%` }}
                          className="absolute top-1 bottom-1 w-0.5 bg-amber-300"
                        />
                        {/* Outlier Dots */}
                        {b.outliers.slice(0, 10).map((o, idx) => (
                          <div
                            key={idx}
                            style={{ left: `${pct(o)}%` }}
                            title={`Outlier: ${o}`}
                            className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-400"
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {chartKind === 'heatmap' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono border-collapse">
              <thead>
                <tr>
                  <th className="p-2 text-left text-slate-400">Variable</th>
                  {overview.correlationMatrix.columns.map((c) => (
                    <th key={c} className="p-2 text-center text-slate-300">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {overview.correlationMatrix.columns.map((rowC, i) => (
                  <tr key={rowC}>
                    <td className="p-2 text-slate-200 font-sans font-medium">{rowC}</td>
                    {overview.correlationMatrix.columns.map((_, j) => {
                      const r = overview.correlationMatrix.values[i][j];
                      const alpha = Math.min(0.85, Math.abs(r) * 0.78);
                      const bg = r >= 0 ? `rgba(6, 182, 212, ${alpha})` : `rgba(139, 92, 246, ${alpha})`;
                      return (
                        <td
                          key={j}
                          style={{ backgroundColor: bg }}
                          className="p-2.5 text-center text-slate-100 border border-[#070B14] tabular-nums"
                        >
                          {r.toFixed(3)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
