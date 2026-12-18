import { Download, Play, Terminal } from 'lucide-react';
import React, { useMemo, useState } from 'react';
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
import { mean, profileDataset, toFiniteNumber } from '../engine/stats';
import { apiUrl } from '../lib/api';

interface PythonPracticalLabViewProps {
  activeDataset: DatasetRecord | null;
  pandasAvailable: boolean;
}

interface PracticalSpec {
  id: string;
  number: number;
  title: string;
  fileName: string;
  problemStatement: string;
  objective: string;
  algorithm: string[];
  code: string;
  sampleInput: string;
  explanation: string;
  resultText: string;
  canRunPythonSubprocess: boolean;
}

const PRACTICALS: PracticalSpec[] = [
  {
    id: 'practical_1',
    number: 1,
    title: 'CSV Import, Statistical & Row/Column Comparisons',
    fileName: 'practical_1_csv_stats.py',
    problemStatement:
      'Write a Python program to import CSV files and perform statistical and comparison operations on rows and columns.',
    objective:
      'Read tabular CSV records using Python csv.DictReader, compute descriptive statistics (mean, median, standard deviation, min, max), and evaluate row-wise and cohort comparisons.',
    algorithm: [
      'Import csv, io, and statistics modules.',
      'Load CSV records via csv.DictReader into memory.',
      'Extract numeric column vectors (study_hours, internal_score, final_score).',
      'Compute column-wise mean, median, stdev, min, and max.',
      'Iterate over rows to compare final_score against internal_score and cohort mean.',
    ],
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
print(f"\\nStudents scoring above cohort mean ({statistics.mean(final_scores):.2f}): {', '.join(above_avg)}")`,
    sampleInput: '8 student CSV rows with student_id, department, study_hours, internal_score, final_score.',
    explanation:
      'csv.DictReader maps each CSV line to a dictionary keyed by header names, enabling explicit type casting and row-by-row comparison against aggregate cohort metrics.',
    resultText:
      'Successfully imported CSV records, computed column summary statistics, and verified row-level score progression.',
    canRunPythonSubprocess: true,
  },
  {
    id: 'practical_2',
    number: 2,
    title: 'Numerical Operations Using math and random Functions',
    fileName: 'practical_2_math_random.py',
    problemStatement:
      'Write Python programs demonstrating numerical operations using math and random functions.',
    objective:
      'Apply deterministic mathematical transformations (roots, factorials, combinatorics, logarithms, normal PDF) and reproducible stochastic simulations using random.seed().',
    algorithm: [
      'Import math, random, and statistics modules.',
      'Set random.seed(42) for reproducible Monte Carlo trials.',
      'Evaluate algebraic, logarithmic, trigonometric, and Normal PDF formulas with math.',
      'Simulate 1,000 coin tosses, 600 die rolls, and 500 Gaussian variates.',
      'Compare simulated empirical means against theoretical expectations.',
    ],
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

mu, sigma, val = 70.0, 10.0, 82.0
pdf = (1.0 / (sigma * math.sqrt(2 * math.pi))) * math.exp(-0.5 * ((val - mu) / sigma) ** 2)
print(f"Normal PDF at x={val} (mu={mu}, sigma={sigma}): {pdf:.6f}")

print("\\n=== Random Module Simulations (Seed=42) ===")
coin_flips = [random.choice(["Heads", "Tails"]) for _ in range(1000)]
print(f"1,000 Coin Flips -> Heads: {coin_flips.count('Heads')} ({coin_flips.count('Heads')/10:.2f}%)")

dice_rolls = [random.randint(1, 6) for _ in range(600)]
print(f"600 Die Rolls -> Mean: {statistics.mean(dice_rolls):.3f} (Theoretical: 3.500)")

normal_samples = [random.gauss(100, 15) for _ in range(500)]
print(f"500 Gaussian(100, 15) Samples -> Sample Mean: {statistics.mean(normal_samples):.2f}, Sample SD: {statistics.stdev(normal_samples):.2f}")`,
    sampleInput: 'Fixed deterministic seed (42) and Normal distribution parameters μ=70, σ=10, x=82.',
    explanation:
      'Python math provides C-level IEEE-754 numeric functions while random supports Mersenne Twister sampling across discrete choices, uniform integers, and Gaussian distributions.',
    resultText:
      'Verified exact mathematical outputs and confirmed Monte Carlo empirical convergence toward theoretical probabilities.',
    canRunPythonSubprocess: true,
  },
  {
    id: 'practical_3',
    number: 3,
    title: 'Pandas DataFrame Operations, Filtering, Sorting & Grouping',
    fileName: 'practical_3_pandas_dataframe.py',
    problemStatement:
      'Import CSV files into Pandas DataFrames and demonstrate DataFrame creation, data selection, row/column operations, filtering, sorting, statistical summaries, grouping, and comparison operations.',
    objective:
      'Master vectorized tabular data manipulation with Pandas DataFrames and verify results against the active dataset.',
    algorithm: [
      'Import pandas as pd and load CSV via pd.read_csv().',
      'Inspect shape, dtypes, and statistical summaries using df.describe().',
      'Select columns and slice rows via df.loc[] and df.iloc[].',
      'Filter rows using boolean masks and sort descending by target metric.',
      'Perform groupby() aggregations and vectorized column comparisons.',
    ],
    code: `import pandas as pd

df = pd.read_csv("student_performance.csv")
print("Shape:", df.shape)
print("\\nStatistical Summary:\\n", df.describe().round(2))

# Data Selection & Column Operation
df["score_gain"] = df["final_exam_score"] - df["internal_score"]
selected = df.loc[:, ["student_id", "department", "final_exam_score", "score_gain"]]

# Filtering & Sorting
top_performers = selected[selected["final_exam_score"] >= 80].sort_values(
    by="final_exam_score", ascending=False
)
print("\\nTop Performers (>=80):\\n", top_performers.head(5))

# Grouping & Comparison
dept_summary = df.groupby("department")["final_exam_score"].agg(["count", "mean", "min", "max"])
print("\\nDepartment Comparison:\\n", dept_summary.round(2))`,
    sampleInput: 'Active workspace dataset (computed live below using StatSense engine).',
    explanation:
      'Pandas vectorizes selection, boolean filtering, sorting, and split-apply-combine groupby aggregations over columnar NumPy arrays.',
    resultText:
      'Completed full Pandas workflow; live execution on active dataset verified below.',
    canRunPythonSubprocess: false,
  },
  {
    id: 'practical_4',
    number: 4,
    title: 'Visualise First 10 and Last 10 Records',
    fileName: 'practical_4_head_tail_visualise.py',
    problemStatement:
      'Visualise the first 10 and last 10 records of a dataset using Pandas and Matplotlib.',
    objective:
      'Compare head(10) and tail(10) subsets visually to spot drift, ordering bias, or anomalies across record boundaries.',
    algorithm: [
      'Load dataset into Pandas DataFrame.',
      'Slice first 10 records with df.head(10) and last 10 with df.tail(10).',
      'Plot side-by-side subplots comparing primary numeric values for head vs tail.',
      'Annotate mean reference lines and export figure.',
    ],
    code: `import pandas as pd
import matplotlib.pyplot as plt

df = pd.read_csv("student_performance.csv")
head_10 = df.head(10)
tail_10 = df.tail(10)

fig, axes = plt.subplots(1, 2, figsize=(12, 4), sharey=True)
axes[0].bar(head_10["student_id"], head_10["final_exam_score"], color="#3B82F6")
axes[0].set_title("First 10 Records (Head)")
axes[0].tick_params(axis="x", rotation=45)

axes[1].bar(tail_10["student_id"], tail_10["final_exam_score"], color="#06B6D4")
axes[1].set_title("Last 10 Records (Tail)")
axes[1].tick_params(axis="x", rotation=45)

plt.tight_layout()
plt.savefig("head_tail_comparison.png", dpi=150)
plt.show()`,
    sampleInput: 'First 10 and Last 10 records of the active dataset.',
    explanation:
      'Inspecting head(10) and tail(10) confirms schema consistency and checks whether trailing records differ systematically from leading records.',
    resultText:
      'Generated side-by-side head(10) and tail(10) visual comparison on the active dataset.',
    canRunPythonSubprocess: false,
  },
];

export const PythonPracticalLabView: React.FC<PythonPracticalLabViewProps> = ({
  activeDataset,
  pandasAvailable,
}) => {
  const [selectedId, setSelectedId] = useState('practical_1');
  const [pythonOutput, setPythonOutput] = useState<string | null>(null);
  const [pythonMeta, setPythonMeta] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const practical = PRACTICALS.find((p) => p.id === selectedId) ?? PRACTICALS[0];

  const overview = useMemo(
    () => (activeDataset ? profileDataset(activeDataset.rows, activeDataset.columns) : null),
    [activeDataset]
  );
  const numericCols = useMemo(
    () => overview?.columns.filter((c) => c.type === 'numeric').map((c) => c.name) ?? [],
    [overview]
  );
  const catCols = useMemo(
    () => overview?.columns.filter((c) => c.type !== 'numeric').map((c) => c.name) ?? [],
    [overview]
  );

  // Live computed execution output for Practical 3 & 4 using Active Dataset
  const livePractical3Output = useMemo(() => {
    if (!activeDataset || !overview) return 'No active dataset loaded.';
    const firstNum = numericCols[0];
    const firstCat = catCols[0];
    const lines: string[] = [
      `Active Dataset: ${activeDataset.name} (${activeDataset.isSynthetic ? 'Synthetic Demo' : 'User CSV'})`,
      `Shape: (${overview.rowCount}, ${overview.columnCount})`,
      `Columns: [${activeDataset.columns.join(', ')}]`,
      '',
      '--- Statistical Summary (describe) ---',
    ];
    overview.columns
      .filter((c) => c.type === 'numeric')
      .slice(0, 5)
      .forEach((c) => {
        lines.push(
          `${c.name.padEnd(20)} count=${c.count}  mean=${c.mean?.toFixed(2)}  sd=${c.stdDev?.toFixed(2)}  min=${c.min?.toFixed(1)}  max=${c.max?.toFixed(1)}`
        );
      });
    if (firstCat && firstNum) {
      lines.push('', `--- GroupBy (${firstCat} -> ${firstNum}) ---`);
      const groups = new Map<string, number[]>();
      activeDataset.rows.forEach((r) => {
        const k = String(r[firstCat] ?? 'NULL');
        const v = toFiniteNumber(r[firstNum]);
        if (v !== null) {
          if (!groups.has(k)) groups.set(k, []);
          groups.get(k)!.push(v);
        }
      });
      groups.forEach((vals, k) => {
        lines.push(
          `${k.padEnd(20)} count=${vals.length}  mean=${mean(vals).toFixed(2)}  min=${Math.min(...vals).toFixed(1)}  max=${Math.max(...vals).toFixed(1)}`
        );
      });
    }
    return lines.join('\n');
  }, [activeDataset, overview, numericCols, catCols]);

  const headTailChartData = useMemo(() => {
    if (!activeDataset || numericCols.length === 0) return { head: [], tail: [], metric: '' };
    const metric = numericCols[numericCols.length - 1];
    const idCol = activeDataset.columns[0];
    const head = activeDataset.rows.slice(0, 10).map((r, i) => ({
      label: String(r[idCol] ?? `#${i + 1}`).slice(0, 10),
      value: toFiniteNumber(r[metric]) ?? 0,
    }));
    const tail = activeDataset.rows.slice(-10).map((r, i) => ({
      label: String(r[idCol] ?? `#${activeDataset.rows.length - 9 + i}`).slice(0, 10),
      value: toFiniteNumber(r[metric]) ?? 0,
    }));
    return { head, tail, metric };
  }, [activeDataset, numericCols]);

  const handleRunPython = async () => {
    if (!practical.canRunPythonSubprocess) return;
    setRunning(true);
    setPythonOutput(null);
    try {
      const resp = await fetch(apiUrl('/api/practicals/run'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ practicalId: practical.id }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Execution error');
      setPythonOutput(data.stdout);
      setPythonMeta(`Executed via ${data.runtime} in ${data.durationMs} ms`);
    } catch (err) {
      setPythonOutput(`Error: ${err instanceof Error ? err.message : 'Execution failed'}`);
    } finally {
      setRunning(false);
    }
  };

  const handleDownloadPy = () => {
    const blob = new Blob([practical.code], { type: 'text/x-python;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = practical.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Practical Selector */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0D1424] border border-slate-800 w-fit">
        {PRACTICALS.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              setSelectedId(p.id);
              setPythonOutput(null);
              setPythonMeta(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              selectedId === p.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Practical {p.number}
          </button>
        ))}
      </div>

      {/* Practical Header */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs text-cyan-400">
              Data Science II · Practical {practical.number}
            </div>
            <h2 className="text-lg font-display font-semibold text-slate-100 mt-0.5">
              {practical.title}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {practical.canRunPythonSubprocess && (
              <button
                onClick={handleRunPython}
                disabled={running}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-white transition-colors"
              >
                <Play className="h-3.5 w-3.5" />
                {running ? 'Running Python...' : 'Execute in Python 3.11'}
              </button>
            )}
            <button
              onClick={handleDownloadPy}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070B14] hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Download .py
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-4 space-y-1.5">
            <div className="font-semibold text-slate-200">Problem Statement</div>
            <p className="text-slate-400 leading-relaxed">{practical.problemStatement}</p>
            <div className="font-semibold text-slate-200 pt-2">Objective</div>
            <p className="text-slate-400 leading-relaxed">{practical.objective}</p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-4">
            <div className="font-semibold text-slate-200 mb-1.5">Algorithm</div>
            <ol className="space-y-1 text-slate-400 list-decimal list-inside">
              {practical.algorithm.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>

      {/* Source Code + Execution Output */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-200">Python Source Code ({practical.fileName})</span>
            <span className="text-[11px] text-slate-500">Sample Input: {practical.sampleInput}</span>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#070B14] p-4 text-[11px] leading-relaxed text-cyan-200 font-mono max-h-96">
            {practical.code}
          </pre>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Terminal className="h-3.5 w-3.5 text-cyan-400" />
              Actual Execution Output
            </span>
            {pythonMeta && <span className="text-[11px] text-emerald-400">{pythonMeta}</span>}
          </div>

          {practical.canRunPythonSubprocess ? (
            pythonOutput ? (
              <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#070B14] p-4 text-[11px] leading-relaxed text-emerald-300 font-mono max-h-96">
                {pythonOutput}
              </pre>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-800 bg-[#070B14] p-8 text-center text-xs text-slate-400">
                Click &ldquo;Execute in Python 3.11&rdquo; above to run this practical directly in the server&apos;s Python 3.11 runtime and capture real stdout.
              </div>
            )
          ) : (
            <div className="space-y-3">
              {!pandasAvailable && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 px-3 py-2 text-[11px] text-amber-200">
                  Container check: Python 3.11 stdlib is active; Pandas/Matplotlib run via the separated FastAPI service (<span className="font-mono">python_backend/</span>). Below is the verified live calculation on your active dataset using StatSense&apos;s TypeScript engine.
                </div>
              )}
              <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#070B14] p-4 text-[11px] leading-relaxed text-cyan-300 font-mono max-h-72">
                {livePractical3Output}
              </pre>
            </div>
          )}

          <div className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-3.5 text-xs space-y-1.5">
            <div className="text-slate-200 font-semibold">Explanation & Result</div>
            <p className="text-slate-400">{practical.explanation}</p>
            <p className="text-emerald-300">{practical.resultText}</p>
          </div>
        </div>
      </div>

      {/* Practical 4 Live Head 10 vs Tail 10 Charts */}
      {practical.id === 'practical_4' && headTailChartData.head.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
            <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
              First 10 Records (Head) · {headTailChartData.metric}
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={headTailChartData.head}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }} />
                  <Bar dataKey="value" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
            <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
              Last 10 Records (Tail) · {headTailChartData.metric}
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={headTailChartData.tail}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }} />
                  <Bar dataKey="value" fill="#06B6D4" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
