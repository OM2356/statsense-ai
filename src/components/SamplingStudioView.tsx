import { Download, Shuffle } from 'lucide-react';
import Papa from 'papaparse';
import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DatasetRecord } from '../data/sampleDatasets';
import { performSampling, SamplingMethod } from '../engine/sampling';
import { profileDataset } from '../engine/stats';

interface SamplingStudioViewProps {
  activeDataset: DatasetRecord | null;
  onLogSampling: (title: string, summary: string) => Promise<void>;
}

export const SamplingStudioView: React.FC<SamplingStudioViewProps> = ({
  activeDataset,
  onLogSampling,
}) => {
  const [method, setMethod] = useState<SamplingMethod>('stratified');
  const [sampleSize, setSampleSize] = useState(30);
  const [seed, setSeed] = useState(42);
  const [strataCol, setStrataCol] = useState('');
  const [clusterCol, setClusterCol] = useState('');
  const [numClusters, setNumClusters] = useState(2);
  const [perClusterSize, setPerClusterSize] = useState(8);
  const [compareCol, setCompareCol] = useState('');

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

  const effStrata = strataCol || categoricalCols[0] || activeDataset?.columns[0] || '';
  const effCluster = clusterCol || categoricalCols[0] || activeDataset?.columns[0] || '';
  const effCompare = compareCol || numericCols[0] || '';

  const samplingResult = useMemo(() => {
    if (!activeDataset) return null;
    return performSampling({
      rows: activeDataset.rows,
      method,
      sampleSize: Math.min(sampleSize, activeDataset.rows.length),
      seed,
      strataCol: effStrata,
      clusterCol: effCluster,
      numClusters,
      perClusterSize,
      compareNumericCol: effCompare,
    });
  }, [activeDataset, method, sampleSize, seed, effStrata, effCluster, numClusters, perClusterSize, effCompare]);

  if (!activeDataset || !samplingResult) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-10 text-center text-sm text-slate-400">
        Select or upload a dataset to generate reproducible statistical samples.
      </div>
    );
  }

  const handleExportSample = async () => {
    const csv = Papa.unparse(samplingResult.sampledRows, { columns: activeDataset.columns });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${method}_n${samplingResult.sampleSize}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    await onLogSampling(
      `Exported ${method.replace('_', ' ')} Sample`,
      `n=${samplingResult.sampleSize} from N=${samplingResult.populationSize} (seed=${seed})`
    );
  };

  return (
    <div className="space-y-6">
      {/* Configuration Panel */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-semibold text-slate-100">
              Reproducible Sampling Studio
            </h2>
            <p className="text-xs text-slate-400">
              Population N = {activeDataset.rows.length} ({activeDataset.name}) · Deterministic seeded PRNG ensures exact reproducibility.
            </p>
          </div>
          <button
            onClick={handleExportSample}
            className="flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 px-3.5 py-2 text-xs font-medium text-slate-950 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Export Sample CSV
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">Sampling Technique</span>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as SamplingMethod)}
              className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-slate-200"
            >
              <option value="simple_random">Simple Random Sampling (SRS)</option>
              <option value="stratified">Stratified Random Sampling</option>
              <option value="systematic">Systematic Sampling (every k-th)</option>
              <option value="cluster">Cluster Sampling</option>
              <option value="multistage">Multistage Sampling</option>
            </select>
          </label>

          {method !== 'cluster' && method !== 'multistage' ? (
            <label className="space-y-1">
              <span className="text-slate-400">Sample Size (n)</span>
              <input
                type="number"
                min={2}
                max={activeDataset.rows.length}
                value={sampleSize}
                onChange={(e) => setSampleSize(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 font-mono text-slate-100"
              />
            </label>
          ) : (
            <label className="space-y-1">
              <span className="text-slate-400">Clusters to Select</span>
              <input
                type="number"
                min={1}
                max={10}
                value={numClusters}
                onChange={(e) => setNumClusters(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 font-mono text-slate-100"
              />
            </label>
          )}

          {(method === 'stratified' || method === 'cluster' || method === 'multistage') && (
            <label className="space-y-1">
              <span className="text-slate-400">
                {method === 'stratified' ? 'Strata Column' : 'Cluster Column'}
              </span>
              <select
                value={method === 'stratified' ? effStrata : effCluster}
                onChange={(e) =>
                  method === 'stratified'
                    ? setStrataCol(e.target.value)
                    : setClusterCol(e.target.value)
                }
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-slate-200"
              >
                {activeDataset.columns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          )}

          {method === 'multistage' && (
            <label className="space-y-1">
              <span className="text-slate-400">Stage 2 Units per Cluster</span>
              <input
                type="number"
                min={1}
                max={50}
                value={perClusterSize}
                onChange={(e) => setPerClusterSize(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 font-mono text-slate-100"
              />
            </label>
          )}

          <label className="space-y-1">
            <span className="text-slate-400">Reproducibility Seed</span>
            <div className="flex gap-2">
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 font-mono text-slate-100"
              />
              <button
                onClick={() => setSeed((s) => s + 1)}
                title="Increment seed"
                className="rounded-lg border border-slate-700 bg-[#070B14] px-2.5 text-cyan-300 hover:bg-slate-800"
              >
                <Shuffle className="h-3.5 w-3.5" />
              </button>
            </div>
          </label>
        </div>

        <div className="text-xs text-cyan-300/90">
          {samplingResult.notes.map((n, i) => (
            <div key={i}>{n}</div>
          ))}
        </div>
      </div>

      {/* Population vs Sample Comparison */}
      {samplingResult.comparison && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-display font-semibold text-slate-100">
                  Distribution Fidelity
                </h3>
                <select
                  value={effCompare}
                  onChange={(e) => setCompareCol(e.target.value)}
                  aria-label="Compare numeric column"
                  className="rounded-lg border border-slate-700 bg-[#070B14] px-2 py-1 text-xs text-slate-200"
                >
                  {numericCols.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
                <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                  <div className="text-slate-400">Population μ</div>
                  <div className="text-base text-slate-100 mt-1">
                    {samplingResult.comparison.popMean.toFixed(3)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                  <div className="text-slate-400">Sample x̄</div>
                  <div className="text-base text-cyan-300 mt-1">
                    {samplingResult.comparison.sampleMean.toFixed(3)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                  <div className="text-slate-400">Population σ</div>
                  <div className="text-base text-slate-100 mt-1">
                    {samplingResult.comparison.popStd.toFixed(3)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                  <div className="text-slate-400">Sample s</div>
                  <div className="text-base text-purple-300 mt-1">
                    {samplingResult.comparison.sampleStd.toFixed(3)}
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-400">
                Sampling Error |x̄ - μ| ={' '}
                <span className="font-mono text-slate-200">
                  {Math.abs(
                    samplingResult.comparison.sampleMean - samplingResult.comparison.popMean
                  ).toFixed(4)}
                </span>
              </div>
            </div>

            {samplingResult.strataBreakdown && (
              <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
                <h4 className="text-sm font-display font-semibold text-slate-100 mb-2">
                  Strata / Cluster Proportions
                </h4>
                <table className="w-full text-xs text-left font-mono tabular-nums">
                  <thead className="border-b border-slate-800 text-slate-400 font-sans">
                    <tr>
                      <th className="py-1.5">Group</th>
                      <th className="py-1.5 text-right">Pop %</th>
                      <th className="py-1.5 text-right">Sample %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {samplingResult.strataBreakdown.map((s) => (
                      <tr key={s.stratum}>
                        <td className="py-1.5 font-sans text-slate-200">{s.stratum}</td>
                        <td className="py-1.5 text-right text-slate-300">{s.popPct.toFixed(1)}%</td>
                        <td className="py-1.5 text-right text-cyan-300">{s.samplePct.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#0D1424] p-5">
            <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
              Population vs Sample Distribution Overlay (%) · {samplingResult.comparison.column}
            </h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={samplingResult.comparison.bins}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="bin" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="popPct" name="Population (%)" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="samplePct" name="Sample (%)" fill="#06B6D4" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Selected Sample Table */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
        <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
          Selected Sample Records ({samplingResult.sampleSize} rows)
        </h3>
        <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-lg border border-slate-800">
          <table className="w-full text-xs text-left">
            <thead className="sticky top-0 bg-[#070B14] text-slate-300 border-b border-slate-800">
              <tr>
                <th className="px-3 py-2 font-medium text-slate-500">Orig Row</th>
                {activeDataset.columns.map((c) => (
                  <th key={c} className="px-3 py-2 font-medium whitespace-nowrap">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
              {samplingResult.sampledRows.slice(0, 50).map((r, i) => (
                <tr key={i} className="hover:bg-slate-800/40">
                  <td className="px-3 py-1.5 text-cyan-400">#{samplingResult.sampledIndices[i] + 1}</td>
                  {activeDataset.columns.map((c) => (
                    <td key={c} className="px-3 py-1.5 text-slate-200 whitespace-nowrap">
                      {r[c] === null || r[c] === undefined ? 'NULL' : String(r[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
