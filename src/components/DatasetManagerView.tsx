import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import Papa from 'papaparse';
import React, { useRef, useState } from 'react';
import { DatasetRecord } from '../data/sampleDatasets';
import { DataRow, profileDataset } from '../engine/stats';
import { apiUrl } from '../lib/api';

interface DatasetManagerViewProps {
  datasets: DatasetRecord[];
  activeDatasetId: string;
  onSelectDataset: (id: string) => void;
  onDatasetUploaded: (ds: DatasetRecord) => void;
  onDeleteDataset: (id: string) => Promise<void>;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export const DatasetManagerView: React.FC<DatasetManagerViewProps> = ({
  datasets,
  activeDatasetId,
  onSelectDataset,
  onDatasetUploaded,
  onDeleteDataset,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [customName, setCustomName] = useState('');

  const activeDs = datasets.find((d) => d.id === activeDatasetId) ?? datasets[0] ?? null;

  const handleFile = (file: File) => {
    setError(null);
    setSuccessMsg(null);

    const extOk = file.name.toLowerCase().endsWith('.csv');
    if (!extOk) {
      setError('Invalid file format. Only .csv files are accepted.');
      return;
    }
    if (file.size === 0) {
      setError('The selected CSV file is empty.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(`File exceeds the 5 MB limit (${(file.size / 1024 / 1024).toFixed(2)} MB).`);
      return;
    }

    setUploading(true);
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: true,
      complete: async (results) => {
        try {
          if (results.errors && results.errors.length > 0 && results.data.length === 0) {
            setError(`Malformed CSV: ${results.errors[0].message}`);
            setUploading(false);
            return;
          }
          const fields = results.meta.fields?.filter((f) => f && f.trim() !== '') ?? [];
          if (fields.length === 0 || results.data.length === 0) {
            setError('CSV must contain a header row and at least one data row.');
            setUploading(false);
            return;
          }

          const cleanRows: DataRow[] = results.data.slice(0, 20000).map((raw) => {
            const row: DataRow = {};
            for (const f of fields) {
              const v = raw[f];
              row[f] =
                v === undefined || v === ''
                  ? null
                  : typeof v === 'number' || typeof v === 'boolean'
                  ? v
                  : String(v);
            }
            return row;
          });

          const datasetName = customName.trim() || file.name.replace(/\.csv$/i, '');
          const resp = await fetch(apiUrl('/api/datasets'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: datasetName,
              description: `Uploaded CSV (${cleanRows.length} rows × ${fields.length} columns)`,
              columns: fields,
              rows: cleanRows,
            }),
          });
          const payload = await resp.json();
          if (!resp.ok) {
            throw new Error(payload.error || 'Failed to save dataset on server');
          }

          onDatasetUploaded(payload.dataset);
          setCustomName('');
          setSuccessMsg(
            `Uploaded "${payload.dataset.name}" (${cleanRows.length} rows, ${fields.length} columns) to SQLite.`
          );
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to process CSV');
        } finally {
          setUploading(false);
        }
      },
      error: (err) => {
        setError(`CSV parse error: ${err.message}`);
        setUploading(false);
      },
    });
  };

  const downloadDatasetCsv = (ds: DatasetRecord) => {
    const csv = Papa.unparse(ds.rows, { columns: ds.columns });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ds.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const userDatasets = datasets.filter((d) => !d.isSynthetic);
  const sampleDatasets = datasets.filter((d) => d.isSynthetic);

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-display font-semibold text-slate-100">
              Upload CSV Dataset
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Validated client-side and stored in the local server SQLite database (max 5 MB, up to 20,000 rows). Uploaded data is never executed as code.
            </p>
          </div>
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Optional dataset label..."
            className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none w-full md:w-64"
          />
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#070B14]/70 px-6 py-8 text-center"
        >
          <Upload className="h-7 w-7 text-cyan-400 mb-2.5" />
          <div className="text-sm font-medium text-slate-200">
            Drag and drop a CSV file here, or browse from disk
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Supports standard UTF-8 CSV with header row · Malformed files are safely rejected
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white transition-colors"
          >
            {uploading ? 'Parsing & Saving...' : 'Select CSV File'}
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {/* User-Uploaded Datasets vs Synthetic Datasets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Your Uploaded CSV Datasets
            </h3>
            <span className="text-xs text-cyan-400 tabular-nums">{userDatasets.length} files</span>
          </div>
          {userDatasets.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No real CSV uploaded yet. Upload a CSV above to begin analysing your own data.
            </div>
          ) : (
            <div className="space-y-2.5">
              {userDatasets.map((ds) => {
                const isActive = ds.id === activeDatasetId;
                return (
                  <div
                    key={ds.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3.5 ${
                      isActive
                        ? 'border-cyan-500/50 bg-cyan-950/20'
                        : 'border-slate-800 bg-[#070B14]/60'
                    }`}
                  >
                    <button
                      onClick={() => onSelectDataset(ds.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2 text-sm font-medium text-slate-100 truncate">
                        <FileSpreadsheet className="h-4 w-4 text-cyan-400 shrink-0" />
                        <span className="truncate">{ds.name}</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                        {ds.rows.length} rows · {ds.columns.length} columns · Real CSV
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => downloadDatasetCsv(ds)}
                        title="Download CSV"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onDeleteDataset(ds.id)}
                        title="Delete uploaded dataset"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-950/60 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Synthetic Demonstration Datasets
            </h3>
            <span className="text-xs text-amber-300">Labelled Synthetic</span>
          </div>
          <div className="space-y-2.5">
            {sampleDatasets.map((ds) => {
              const isActive = ds.id === activeDatasetId;
              return (
                <div
                  key={ds.id}
                  className={`flex items-center justify-between gap-3 rounded-lg border p-3.5 ${
                    isActive
                      ? 'border-amber-500/50 bg-amber-950/15'
                      : 'border-slate-800 bg-[#070B14]/60'
                  }`}
                >
                  <button
                    onClick={() => onSelectDataset(ds.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="text-sm font-medium text-slate-100 truncate">{ds.name}</div>
                    <div className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                      {ds.description}
                    </div>
                    <div className="text-[11px] text-amber-300/90 mt-1 tabular-nums">
                      Synthetic Demo · {ds.rows.length} rows · {ds.columns.length} columns
                    </div>
                  </button>
                  <button
                    onClick={() => downloadDatasetCsv(ds)}
                    title="Export sample CSV"
                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 shrink-0"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Dataset Quick Preview */}
      {activeDs && (
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-sm font-display font-semibold text-slate-100">
                Active Dataset Preview · {activeDs.name}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Showing first 10 of {activeDs.rows.length} records · Quality{' '}
                {profileDataset(activeDs.rows, activeDs.columns).dataQualityPct.toFixed(1)}%
              </p>
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-800">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#070B14] text-slate-300 border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2 font-medium text-slate-500">#</th>
                  {activeDs.columns.map((col) => (
                    <th key={col} className="px-3 py-2 font-medium whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {activeDs.rows.slice(0, 10).map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/40">
                    <td className="px-3 py-2 font-mono text-slate-500 tabular-nums">{idx + 1}</td>
                    {activeDs.columns.map((col) => (
                      <td
                        key={col}
                        className="px-3 py-2 font-mono text-slate-200 whitespace-nowrap tabular-nums"
                      >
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
      )}
    </div>
  );
};
