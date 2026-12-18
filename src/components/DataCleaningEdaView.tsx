import { Download, Filter, Save, Search, Sparkles, Trash2 } from 'lucide-react';
import Papa from 'papaparse';
import React, { useMemo, useState } from 'react';
import { DatasetRecord } from '../data/sampleDatasets';
import {
  cleanDatasetRows,
  ColumnType,
  DataRow,
  mean,
  profileDataset,
  toFiniteNumber,
} from '../engine/stats';

interface DataCleaningEdaViewProps {
  activeDataset: DatasetRecord | null;
  onSaveCleanedDataset: (updated: DatasetRecord) => Promise<void>;
}

export const DataCleaningEdaView: React.FC<DataCleaningEdaViewProps> = ({
  activeDataset,
  onSaveCleanedDataset,
}) => {
  const [viewMode, setViewMode] = useState<'head10' | 'tail10' | 'all'>('head10');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortCol, setSortCol] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [missingStrategy, setMissingStrategy] = useState<
    'none' | 'drop_rows' | 'fill_mean' | 'fill_median' | 'fill_mode'
  >('fill_median');
  const [targetCol, setTargetCol] = useState<string>('__ALL__');
  const [castCol, setCastCol] = useState<string>('');
  const [castType, setCastType] = useState<ColumnType>('numeric');
  const [groupCol, setGroupCol] = useState<string>('');
  const [aggCol, setAggCol] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const overview = useMemo(() => {
    if (!activeDataset) return null;
    return profileDataset(activeDataset.rows, activeDataset.columns);
  }, [activeDataset]);

  const numericCols = useMemo(
    () => overview?.columns.filter((c) => c.type === 'numeric').map((c) => c.name) ?? [],
    [overview]
  );

  const categoricalCols = useMemo(
    () => overview?.columns.filter((c) => c.type !== 'numeric').map((c) => c.name) ?? [],
    [overview]
  );

  const activeGroupCol = groupCol || categoricalCols[0] || activeDataset?.columns[0] || '';
  const activeAggCol = aggCol || numericCols[0] || '';

  const filteredAndSortedRows = useMemo(() => {
    if (!activeDataset) return [];
    let rows: (DataRow & { __rowIdx: number })[] = activeDataset.rows.map((r, i) => ({
      ...r,
      __rowIdx: i + 1,
    }));
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      rows = rows.filter((r) =>
        activeDataset.columns.some((c) => String(r[c] ?? '').toLowerCase().includes(q))
      );
    }
    if (sortCol) {
      rows.sort((a, b) => {
        const av = a[sortCol];
        const bv = b[sortCol];
        const an = toFiniteNumber(av);
        const bn = toFiniteNumber(bv);
        let cmp = 0;
        if (an !== null && bn !== null) cmp = an - bn;
        else cmp = String(av ?? '').localeCompare(String(bv ?? ''));
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    if (viewMode === 'head10') return rows.slice(0, 10);
    if (viewMode === 'tail10') return rows.slice(-10);
    return rows.slice(0, 200);
  }, [activeDataset, searchTerm, sortCol, sortDir, viewMode]);

  const groupByResults = useMemo(() => {
    if (!activeDataset || !activeGroupCol || !activeAggCol) return [];
    const groups = new Map<string, number[]>();
    for (const row of activeDataset.rows) {
      const key = String(row[activeGroupCol] ?? 'NULL');
      const num = toFiniteNumber(row[activeAggCol]);
      if (!groups.has(key)) groups.set(key, []);
      if (num !== null) groups.get(key)!.push(num);
    }
    return [...groups.entries()].map(([group, vals]) => ({
      group,
      count: vals.length,
      mean: vals.length > 0 ? mean(vals) : 0,
      sum: vals.reduce((a, b) => a + b, 0),
      min: vals.length > 0 ? Math.min(...vals) : 0,
      max: vals.length > 0 ? Math.max(...vals) : 0,
    }));
  }, [activeDataset, activeGroupCol, activeAggCol]);

  if (!activeDataset || !overview) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-10 text-center text-sm text-slate-400">
        Select or upload a CSV dataset first to run Data Sanitisation and EDA.
      </div>
    );
  }

  const handleCleanAction = async (opts: {
    removeDuplicates?: boolean;
    applyMissing?: boolean;
    applyCast?: boolean;
  }) => {
    const res = cleanDatasetRows(activeDataset.rows, activeDataset.columns, {
      removeDuplicates: opts.removeDuplicates,
      missingStrategy: opts.applyMissing ? missingStrategy : 'none',
      targetColumn: targetCol,
      castColumn:
        opts.applyCast && (castCol || activeDataset.columns[0])
          ? { name: castCol || activeDataset.columns[0], targetType: castType }
          : undefined,
    });

    await onSaveCleanedDataset({
      ...activeDataset,
      rows: res.rows,
    });
    setStatusMessage(
      `Sanitisation complete: ${res.removedDuplicates} duplicates removed, ${res.treatedCells} missing cells/rows treated.`
    );
  };

  const handleDownloadCsv = () => {
    const csv = Papa.unparse(activeDataset.rows, { columns: activeDataset.columns });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_cleaned.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & Shape Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1424] p-5">
        <div>
          <h2 className="text-lg font-display font-semibold text-slate-100">
            Data Sanitisation & Exploratory Data Analysis
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
            <span>Shape: {overview.rowCount} × {overview.columnCount}</span>
            <span aria-hidden="true">·</span>
            <span>Missing cells: {overview.missingCells}</span>
            <span aria-hidden="true">·</span>
            <span>Duplicates: {overview.duplicateRowCount}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-400">Quality: {overview.dataQualityPct.toFixed(1)}%</span>
          </div>
        </div>
        <button
          onClick={handleDownloadCsv}
          className="flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 px-3.5 py-2 text-xs font-medium text-slate-950 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Download Cleaned CSV
        </button>
      </div>

      {/* Sanitisation Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-200">Missing Value Treatment</div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={targetCol}
              onChange={(e) => setTargetCol(e.target.value)}
              aria-label="Target column for missing treatment"
              className="rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="__ALL__">All Columns</option>
              {activeDataset.columns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={missingStrategy}
              onChange={(e) =>
                setMissingStrategy(
                  e.target.value as 'none' | 'drop_rows' | 'fill_mean' | 'fill_median' | 'fill_mode'
                )
              }
              aria-label="Missing value strategy"
              className="rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="fill_mean">Fill with Mean</option>
              <option value="fill_median">Fill with Median</option>
              <option value="fill_mode">Fill with Mode</option>
              <option value="drop_rows">Drop Missing Rows</option>
            </select>
          </div>
          <button
            onClick={() => handleCleanAction({ applyMissing: true })}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 py-2 text-xs font-medium text-white transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Apply Missing Treatment
          </button>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-200">Duplicate & Outlier Handling</div>
          <div className="text-xs text-slate-400">
            Detected <span className="font-mono text-amber-300">{overview.duplicateRowCount}</span> exact duplicate rows and{' '}
            <span className="font-mono text-purple-300">
              {overview.columns.reduce((acc, c) => acc + (c.outlierCount ?? 0), 0)}
            </span>{' '}
            IQR outlier values across numeric fields.
          </div>
          <button
            onClick={() => handleCleanAction({ removeDuplicates: true })}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 py-2 text-xs font-medium text-slate-100 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove Duplicate Rows
          </button>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-200">Data Type Conversion</div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={castCol || activeDataset.columns[0]}
              onChange={(e) => setCastCol(e.target.value)}
              aria-label="Column to cast"
              className="rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-2 text-xs text-slate-200"
            >
              {activeDataset.columns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={castType}
              onChange={(e) => setCastType(e.target.value as ColumnType)}
              aria-label="Target data type"
              className="rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="numeric">Numeric</option>
              <option value="categorical">Categorical (Text)</option>
              <option value="boolean">Boolean</option>
            </select>
          </div>
          <button
            onClick={() => handleCleanAction({ applyCast: true })}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 py-2 text-xs font-medium text-slate-100 transition-colors"
          >
            <Save className="h-3.5 w-3.5" />
            Convert Column Type
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-cyan-500/40 bg-cyan-950/20 px-4 py-2.5 text-xs text-cyan-200">
          {statusMessage}
        </div>
      )}

      {/* Descriptive Statistics Table */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
        <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
          Descriptive Statistics & Outlier Diagnostics
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2 px-2.5 font-medium">Column</th>
                <th className="py-2 px-2.5 font-medium">Type</th>
                <th className="py-2 px-2.5 font-medium text-right">Count</th>
                <th className="py-2 px-2.5 font-medium text-right">Missing</th>
                <th className="py-2 px-2.5 font-medium text-right">Mean</th>
                <th className="py-2 px-2.5 font-medium text-right">Median</th>
                <th className="py-2 px-2.5 font-medium text-right">Mode</th>
                <th className="py-2 px-2.5 font-medium text-right">Variance</th>
                <th className="py-2 px-2.5 font-medium text-right">Std Dev</th>
                <th className="py-2 px-2.5 font-medium text-right">Min / Q1 / Q3 / Max</th>
                <th className="py-2 px-2.5 font-medium text-right">Outliers (IQR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
              {overview.columns.map((c) => (
                <tr key={c.name} className="hover:bg-slate-800/40">
                  <td className="py-2 px-2.5 font-sans font-medium text-slate-100">{c.name}</td>
                  <td className="py-2 px-2.5 font-sans text-cyan-300">{c.type}</td>
                  <td className="py-2 px-2.5 text-right text-slate-200">{c.count}</td>
                  <td className="py-2 px-2.5 text-right text-amber-300">{c.missing}</td>
                  <td className="py-2 px-2.5 text-right text-slate-200">
                    {c.mean !== undefined ? c.mean.toFixed(2) : '—'}
                  </td>
                  <td className="py-2 px-2.5 text-right text-slate-200">
                    {c.median !== undefined ? c.median.toFixed(2) : '—'}
                  </td>
                  <td className="py-2 px-2.5 text-right text-slate-300 max-w-[90px] truncate">
                    {c.mode !== null && c.mode !== undefined ? String(c.mode) : '—'}
                  </td>
                  <td className="py-2 px-2.5 text-right text-slate-300">
                    {c.variance !== undefined ? c.variance.toFixed(2) : '—'}
                  </td>
                  <td className="py-2 px-2.5 text-right text-slate-300">
                    {c.stdDev !== undefined ? c.stdDev.toFixed(2) : '—'}
                  </td>
                  <td className="py-2 px-2.5 text-right text-slate-300 whitespace-nowrap">
                    {c.min !== undefined
                      ? `${c.min.toFixed(1)} / ${c.q1?.toFixed(1)} / ${c.q3?.toFixed(1)} / ${c.max?.toFixed(1)}`
                      : `${c.unique} unique`}
                  </td>
                  <td className="py-2 px-2.5 text-right text-purple-300">
                    {c.outlierCount !== undefined ? c.outlierCount : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Group-By Aggregation Studio */}
      {activeGroupCol && activeAggCol && (
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-display font-semibold text-slate-100">
                Group-By Aggregation Analysis
              </h3>
              <p className="text-xs text-slate-400">
                Compute group-level summary statistics across categorical segments.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={activeGroupCol}
                onChange={(e) => setGroupCol(e.target.value)}
                aria-label="Group by column"
                className="rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-xs text-slate-200"
              >
                {activeDataset.columns.map((c) => (
                  <option key={c} value={c}>
                    Group: {c}
                  </option>
                ))}
              </select>
              <select
                value={activeAggCol}
                onChange={(e) => setAggCol(e.target.value)}
                aria-label="Aggregate numeric column"
                className="rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-xs text-slate-200"
              >
                {numericCols.map((c) => (
                  <option key={c} value={c}>
                    Metric: {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 px-3 font-medium">{activeGroupCol}</th>
                  <th className="py-2 px-3 font-medium text-right">Count</th>
                  <th className="py-2 px-3 font-medium text-right">Mean ({activeAggCol})</th>
                  <th className="py-2 px-3 font-medium text-right">Sum</th>
                  <th className="py-2 px-3 font-medium text-right">Min</th>
                  <th className="py-2 px-3 font-medium text-right">Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {groupByResults.slice(0, 20).map((g) => (
                  <tr key={g.group} className="hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-sans font-medium text-slate-100">{g.group}</td>
                    <td className="py-2 px-3 text-right text-slate-300">{g.count}</td>
                    <td className="py-2 px-3 text-right text-cyan-300">{g.mean.toFixed(3)}</td>
                    <td className="py-2 px-3 text-right text-slate-300">{g.sum.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right text-slate-300">{g.min.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right text-slate-300">{g.max.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Interactive Record Explorer (Head 10, Tail 10, All + Search/Sort) */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070B14] border border-slate-800 w-fit">
            {[
              { id: 'head10', label: 'First 10 Records' },
              { id: 'tail10', label: 'Last 10 Records' },
              { id: 'all', label: 'All Records (up to 200)' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setViewMode(tab.id as 'head10' | 'tail10' | 'all')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter rows..."
                className="rounded-lg border border-slate-700 bg-[#070B14] pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={sortCol}
                onChange={(e) => setSortCol(e.target.value)}
                aria-label="Sort by column"
                className="rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="">Original Order</option>
                {activeDataset.columns.map((c) => (
                  <option key={c} value={c}>
                    Sort: {c}
                  </option>
                ))}
              </select>
              {sortCol && (
                <button
                  onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  className="rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-xs text-cyan-300"
                >
                  {sortDir === 'asc' ? 'ASC' : 'DESC'}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-800 max-h-96 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="sticky top-0 bg-[#070B14] text-slate-300 border-b border-slate-800">
              <tr>
                <th className="px-3 py-2 font-medium text-slate-500">Row</th>
                {activeDataset.columns.map((col) => (
                  <th key={col} className="px-3 py-2 font-medium whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
              {filteredAndSortedRows.map((row) => (
                <tr key={String(row.__rowIdx)} className="hover:bg-slate-800/40">
                  <td className="px-3 py-2 text-slate-500">{String(row.__rowIdx)}</td>
                  {activeDataset.columns.map((col) => (
                    <td key={col} className="px-3 py-2 text-slate-200 whitespace-nowrap">
                      {row[col] === null || row[col] === undefined ? (
                        <span className="text-amber-400/80 italic">NULL</span>
                      ) : (
                        String(row[col])
                      )}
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
