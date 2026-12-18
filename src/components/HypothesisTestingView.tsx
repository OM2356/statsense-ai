import { AlertTriangle, CheckCircle2, Play, XCircle } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DatasetRecord } from '../data/sampleDatasets';
import { normalCDF, normalPDF, normalPPF, studentTPPF } from '../engine/distributions';
import {
  chiSquareContingencyTest,
  chiSquareGoodnessOfFitTest,
  chiSquareSingleVarianceTest,
  fTestTwoVariances,
  HypothesisTestResult,
  oneProportionZTest,
  oneSampleTTest,
  oneSampleZTest,
  oneWayAnovaTest,
  pairedTTest,
  simulateCLT,
  TailType,
  twoProportionZTest,
  twoSampleTTest,
  twoSampleZTest,
} from '../engine/hypothesis';
import { mean, profileDataset, sampleStdDev, toFiniteNumber } from '../engine/stats';

interface HypothesisTestingViewProps {
  activeDataset: DatasetRecord | null;
  onLogTest: (title: string, summary: string, result: unknown) => Promise<void>;
}

type TestFamily =
  | 'clt'
  | 'confidence-interval'
  | 'fundamentals'
  | 'z-tests'
  | 't-f-tests'
  | 'chi-square'
  | 'anova';

function parseNumList(text: string): number[] {
  return text
    .split(/[\s,;]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
}

export const HypothesisTestingView: React.FC<HypothesisTestingViewProps> = ({
  activeDataset,
  onLogTest,
}) => {
  const [family, setFamily] = useState<TestFamily>('z-tests');
  const [alpha, setAlpha] = useState(0.05);
  const [tail, setTail] = useState<TailType>('two-sided');
  const [result, setResult] = useState<HypothesisTestResult | null>(null);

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

  // CLT state
  const [cltPop, setCltPop] = useState<'uniform' | 'exponential' | 'bimodal' | 'skewed' | 'custom'>('exponential');
  const [cltN, setCltN] = useState(30);
  const [cltSamples, setCltSamples] = useState(600);
  const [cltCol, setCltCol] = useState('');

  // Fundamentals Type I / II Power Explorer
  const [fundEffect, setFundEffect] = useState(0.6);
  const [fundN, setFundN] = useState(25);

  // Z-Test state
  const [zMode, setZMode] = useState<'one-mean' | 'two-mean' | 'one-prop' | 'two-prop'>('one-mean');
  const [zMean, setZMean] = useState(74.5);
  const [zN, setZN] = useState(45);
  const [zMu0, setZMu0] = useState(70);
  const [zSigma, setZSigma] = useState(12);
  const [zMean2, setZMean2] = useState(69.2);
  const [zN2, setZN2] = useState(40);
  const [zSigma2, setZSigma2] = useState(11);
  const [zSucc1, setZSucc1] = useState(64);
  const [zP0, setZP0] = useState(0.5);
  const [zSucc2, setZSucc2] = useState(48);

  // t & F tests state
  const [tMode, setTMode] = useState<'one-t' | 'two-t' | 'paired-t' | 'f-var'>('one-t');
  const [tCol, setTCol] = useState('');
  const [tMu0, setTMu0] = useState(72);
  const [tGroupCol, setTGroupCol] = useState('');
  const [equalVar, setEqualVar] = useState(true);
  const [pairedBeforeCol, setPairedBeforeCol] = useState('');
  const [pairedAfterCol, setPairedAfterCol] = useState('');
  const [manualVec1, setManualVec1] = useState('72, 75, 68, 80, 77, 74, 79, 82, 71, 76');
  const [manualVec2, setManualVec2] = useState('68, 70, 65, 74, 71, 69, 72, 75, 66, 70');
  const [useDatasetForT, setUseDatasetForT] = useState(true);

  // Chi-Square state
  const [chiMode, setChiMode] = useState<'single-var' | 'gof' | 'independence' | 'homogeneity' | 'equality-proportions'>('independence');
  const [chiSampleVar, setChiSampleVar] = useState(148);
  const [chiN, setChiN] = useState(25);
  const [chiSigma0Sq, setChiSigma0Sq] = useState(100);
  const [gofObs, setGofObs] = useState('42, 31, 27, 20');
  const [gofExp, setGofExp] = useState('30, 30, 30, 30');
  const [chiRowCol, setChiRowCol] = useState('');
  const [chiColCol, setChiColCol] = useState('');
  const [useDatasetForChi, setUseDatasetForChi] = useState(true);
  const [manualTableText, setManualTableText] = useState('34, 16\n22, 28');

  // ANOVA state
  const [anovaNumCol, setAnovaNumCol] = useState('');
  const [anovaCatCol, setAnovaCatCol] = useState('');

  // Confidence Interval state
  const [ciMode, setCiMode] = useState<'one' | 'two'>('one');
  const [ciLevel, setCiLevel] = useState(0.95);
  const [ciCol, setCiCol] = useState('');

  const cltSim = useMemo(() => {
    const customPop =
      cltPop === 'custom' && activeDataset && (cltCol || numericCols[0])
        ? activeDataset.rows
            .map((r) => toFiniteNumber(r[cltCol || numericCols[0]]))
            .filter((v): v is number => v !== null)
        : undefined;
    return simulateCLT({
      populationType: cltPop,
      sampleSize: cltN,
      numSamples: cltSamples,
      seed: 2026,
      customPopulation: customPop,
    });
  }, [cltPop, cltN, cltSamples, activeDataset, cltCol, numericCols]);

  // Type I / Type II Error Curve
  const powerAnalysis = useMemo(() => {
    const se = 1 / Math.sqrt(fundN);
    const zCrit = normalPPF(1 - alpha / 2);
    const critX = zCrit * se;
    const altShift = fundEffect;
    const beta = normalCDF(critX, altShift, se) - normalCDF(-critX, altShift, se);
    const power = 1 - beta;
    const pts = [];
    for (let x = -1.2; x <= 2.0; x += 0.04) {
      pts.push({
        x: Number(x.toFixed(2)),
        h0: Number(normalPDF(x, 0, se).toFixed(4)),
        h1: Number(normalPDF(x, altShift, se).toFixed(4)),
      });
    }
    return { pts, critX, beta, power };
  }, [alpha, fundEffect, fundN]);

  // Confidence interval calculation
  const ciResult = useMemo(() => {
    if (!activeDataset) return null;
    const col = ciCol || numericCols[0];
    if (!col) return null;
    const vals = activeDataset.rows
      .map((r) => toFiniteNumber(r[col]))
      .filter((v): v is number => v !== null);
    if (vals.length < 2) return null;
    const m = mean(vals);
    const s = sampleStdDev(vals);
    const n = vals.length;
    const se = s / Math.sqrt(n);
    const tCrit = studentTPPF(1 - (1 - ciLevel) / 2, n - 1);
    const margin = tCrit * se;

    // Two-group CI if categorical column exists
    let twoGroup: { g1: string; g2: string; diff: number; lower: number; upper: number } | null = null;
    if (categoricalCols.length > 0) {
      const cat = categoricalCols[0];
      const map = new Map<string, number[]>();
      activeDataset.rows.forEach((r) => {
        const k = String(r[cat] ?? '');
        const v = toFiniteNumber(r[col]);
        if (k && v !== null) {
          if (!map.has(k)) map.set(k, []);
          map.get(k)!.push(v);
        }
      });
      const keys = [...map.keys()];
      if (keys.length >= 2) {
        const v1 = map.get(keys[0])!;
        const v2 = map.get(keys[1])!;
        if (v1.length >= 2 && v2.length >= 2) {
          const m1 = mean(v1);
          const m2 = mean(v2);
          const s1 = sampleStdDev(v1);
          const s2 = sampleStdDev(v2);
          const seDiff = Math.sqrt((s1 * s1) / v1.length + (s2 * s2) / v2.length);
          const df = Math.min(v1.length - 1, v2.length - 1);
          const tc = studentTPPF(1 - (1 - ciLevel) / 2, df);
          twoGroup = {
            g1: keys[0],
            g2: keys[1],
            diff: m1 - m2,
            lower: m1 - m2 - tc * seDiff,
            upper: m1 - m2 + tc * seDiff,
          };
        }
      }
    }

    return { col, n, m, s, se, tCrit, lower: m - margin, upper: m + margin, twoGroup };
  }, [activeDataset, ciCol, numericCols, categoricalCols, ciLevel]);

  const runSelectedTest = async () => {
    let res: HypothesisTestResult | null = null;

    if (family === 'z-tests') {
      if (zMode === 'one-mean') {
        res = oneSampleZTest({ sampleMean: zMean, n: zN, mu0: zMu0, sigma: zSigma, alpha, tail });
      } else if (zMode === 'two-mean') {
        res = twoSampleZTest({
          mean1: zMean,
          n1: zN,
          sigma1: zSigma,
          mean2: zMean2,
          n2: zN2,
          sigma2: zSigma2,
          alpha,
          tail,
        });
      } else if (zMode === 'one-prop') {
        res = oneProportionZTest({ successes: zSucc1, n: zN, p0: zP0, alpha, tail });
      } else {
        res = twoProportionZTest({ x1: zSucc1, n1: zN, x2: zSucc2, n2: zN2, alpha, tail });
      }
    } else if (family === 't-f-tests') {
      if (tMode === 'one-t') {
        const col = tCol || numericCols[0];
        const vals =
          useDatasetForT && activeDataset && col
            ? activeDataset.rows.map((r) => toFiniteNumber(r[col])).filter((v): v is number => v !== null)
            : parseNumList(manualVec1);
        if (vals.length < 2) return;
        res = oneSampleTTest({ values: vals, mu0: tMu0, alpha, tail });
      } else if (tMode === 'two-t' || tMode === 'f-var') {
        let v1 = parseNumList(manualVec1);
        let v2 = parseNumList(manualVec2);
        if (useDatasetForT && activeDataset && (tCol || numericCols[0]) && (tGroupCol || categoricalCols[0])) {
          const numC = tCol || numericCols[0];
          const grpC = tGroupCol || categoricalCols[0];
          const map = new Map<string, number[]>();
          activeDataset.rows.forEach((r) => {
            const k = String(r[grpC] ?? '');
            const v = toFiniteNumber(r[numC]);
            if (k && v !== null) {
              if (!map.has(k)) map.set(k, []);
              map.get(k)!.push(v);
            }
          });
          const keys = [...map.keys()];
          if (keys.length >= 2) {
            v1 = map.get(keys[0])!;
            v2 = map.get(keys[1])!;
          }
        }
        if (v1.length < 2 || v2.length < 2) return;
        const m1 = mean(v1);
        const s1 = sampleStdDev(v1);
        const m2 = mean(v2);
        const s2 = sampleStdDev(v2);
        if (tMode === 'two-t') {
          res = twoSampleTTest({
            mean1: m1,
            sd1: s1,
            n1: v1.length,
            mean2: m2,
            sd2: s2,
            n2: v2.length,
            equalVar,
            alpha,
            tail,
          });
        } else {
          res = fTestTwoVariances({
            var1: s1 * s1,
            n1: v1.length,
            var2: s2 * s2,
            n2: v2.length,
            alpha,
            tail,
          });
        }
      } else {
        // Paired t
        let bVals = parseNumList(manualVec1);
        let aVals = parseNumList(manualVec2);
        if (useDatasetForT && activeDataset && numericCols.length >= 2) {
          const c1 = pairedBeforeCol || numericCols[0];
          const c2 = pairedAfterCol || numericCols[1];
          const pairs: [number, number][] = [];
          activeDataset.rows.forEach((r) => {
            const x = toFiniteNumber(r[c1]);
            const y = toFiniteNumber(r[c2]);
            if (x !== null && y !== null) pairs.push([x, y]);
          });
          if (pairs.length >= 2) {
            bVals = pairs.map((p) => p[0]);
            aVals = pairs.map((p) => p[1]);
          }
        }
        if (bVals.length < 2 || aVals.length < 2) return;
        res = pairedTTest({ before: bVals, after: aVals, alpha, tail });
      }
    } else if (family === 'chi-square') {
      if (chiMode === 'single-var') {
        res = chiSquareSingleVarianceTest({
          sampleVar: chiSampleVar,
          n: chiN,
          sigma0Sq: chiSigma0Sq,
          alpha,
          tail,
        });
      } else if (chiMode === 'gof') {
        const obs = parseNumList(gofObs);
        const exp = parseNumList(gofExp);
        if (obs.length < 2 || obs.length !== exp.length) return;
        res = chiSquareGoodnessOfFitTest({
          observed: obs,
          expected: exp,
          labels: obs.map((_, i) => `Category ${i + 1}`),
          alpha,
        });
      } else {
        let table: number[][] = [];
        let rowLabels: string[] = [];
        let colLabels: string[] = [];
        if (useDatasetForChi && activeDataset && categoricalCols.length >= 2) {
          const rc = chiRowCol || categoricalCols[0];
          const cc = chiColCol || categoricalCols[1];
          const rSet = new Set<string>();
          const cSet = new Set<string>();
          const counts = new Map<string, number>();
          activeDataset.rows.forEach((r) => {
            const rv = String(r[rc] ?? '').trim();
            const cv = String(r[cc] ?? '').trim();
            if (rv && cv) {
              rSet.add(rv);
              cSet.add(cv);
              const k = `${rv}\u0001${cv}`;
              counts.set(k, (counts.get(k) ?? 0) + 1);
            }
          });
          rowLabels = [...rSet];
          colLabels = [...cSet];
          table = rowLabels.map((rv) => colLabels.map((cv) => counts.get(`${rv}\u0001${cv}`) ?? 0));
        } else {
          table = manualTableText
            .trim()
            .split('\n')
            .map((line) => parseNumList(line))
            .filter((row) => row.length > 0);
          rowLabels = table.map((_, i) => `Group ${i + 1}`);
          colLabels = (table[0] ?? []).map((_, j) => `Outcome ${j + 1}`);
        }
        if (table.length < 2 || (table[0]?.length ?? 0) < 2) return;
        res = chiSquareContingencyTest({
          table,
          rowLabels,
          colLabels,
          variant: chiMode,
          alpha,
        });
      }
    } else if (family === 'anova') {
      const nCol = anovaNumCol || numericCols[0];
      const cCol = anovaCatCol || categoricalCols[0];
      if (!activeDataset || !nCol || !cCol) return;
      const map = new Map<string, number[]>();
      activeDataset.rows.forEach((r) => {
        const grp = String(r[cCol] ?? '').trim();
        const val = toFiniteNumber(r[nCol]);
        if (grp && val !== null) {
          if (!map.has(grp)) map.set(grp, []);
          map.get(grp)!.push(val);
        }
      });
      const groups = [...map.entries()]
        .filter(([, vals]) => vals.length >= 2)
        .map(([name, values]) => ({ name, values }));
      if (groups.length < 2) return;
      res = oneWayAnovaTest({ groups, alpha });
    }

    if (res) {
      setResult(res);
      await onLogTest(
        res.testName,
        `${res.statisticName} = ${res.statisticValue.toFixed(3)}, p = ${res.pValue.toFixed(5)} → ${res.rejectNull ? 'Reject H₀' : 'Retain H₀'}`,
        { statistic: res.statisticValue, pValue: res.pValue, rejectNull: res.rejectNull }
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0D1424] border border-slate-800 w-fit">
        {[
          { id: 'clt', label: 'A. Central Limit Theorem' },
          { id: 'confidence-interval', label: 'B. Confidence Intervals' },
          { id: 'fundamentals', label: 'C. Errors & Power' },
          { id: 'z-tests', label: 'D. Large Sample Z-Tests' },
          { id: 't-f-tests', label: 'E. Small Sample t & F' },
          { id: 'chi-square', label: 'F. Chi-Square Tests' },
          { id: 'anova', label: 'G. One-Way ANOVA' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setFamily(item.id as TestFamily);
              setResult(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              family === item.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* A. CENTRAL LIMIT THEOREM */}
      {family === 'clt' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Population Shape</label>
              <select
                value={cltPop}
                onChange={(e) => setCltPop(e.target.value as typeof cltPop)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-200"
              >
                <option value="exponential">Exponential (Right-Skewed)</option>
                <option value="uniform">Uniform (Flat)</option>
                <option value="bimodal">Bimodal (Two Peaks)</option>
                <option value="skewed">Log-Normal Skewed</option>
                <option value="custom">Active Dataset Column</option>
              </select>
            </div>
            {cltPop === 'custom' && (
              <div>
                <label className="block text-xs text-slate-400 mb-1">Dataset Column</label>
                <select
                  value={cltCol || numericCols[0] || ''}
                  onChange={(e) => setCltCol(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-200"
                >
                  {numericCols.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Sample Size (n)</span>
                <span className="font-mono text-cyan-300">{cltN}</span>
              </label>
              <input
                type="range"
                min={2}
                max={100}
                value={cltN}
                onChange={(e) => setCltN(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
            <div>
              <label className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Resamples Drawn</span>
                <span className="font-mono text-purple-300">{cltSamples}</span>
              </label>
              <input
                type="range"
                min={100}
                max={2000}
                step={100}
                value={cltSamples}
                onChange={(e) => setCltSamples(Number(e.target.value))}
                className="w-full accent-purple-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-mono tabular-nums">
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
              <div className="font-sans text-xs text-slate-400">Population Mean μ</div>
              <div className="text-xl font-semibold text-slate-100 mt-1">{cltSim.popMean.toFixed(3)}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
              <div className="font-sans text-xs text-slate-400">Mean of Sample Means</div>
              <div className="text-xl font-semibold text-cyan-300 mt-1">{cltSim.empiricalMean.toFixed(3)}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
              <div className="font-sans text-xs text-slate-400">Theoretical SE (σ/√n)</div>
              <div className="text-xl font-semibold text-purple-300 mt-1">{cltSim.theoreticalSE.toFixed(3)}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
              <div className="font-sans text-xs text-slate-400">Empirical SE of x̄</div>
              <div className="text-xl font-semibold text-emerald-300 mt-1">{cltSim.empiricalSE.toFixed(3)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
                1. Population Distribution (Non-Normal)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cltSim.populationHistogram}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="bin" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
                2. Sampling Distribution of x̄ (Approaches Normal as n ≥ 30)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={cltSim.samplingHistogram}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="bin" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" name="Sample Means" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                    <Line type="monotone" dataKey="normalPdf" name="CLT Normal Curve" stroke="#06B6D4" strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* B. CONFIDENCE INTERVALS */}
      {family === 'confidence-interval' && (
        <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">
                Confidence Intervals & Hypothesis Testing Equivalence
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Formula: x̄ ± t_(α/2, df) · (s / √n). If μ₀ lies outside the (1 - α) CI, a two-tailed test rejects H₀ at significance α.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={ciMode}
                onChange={(e) => setCiMode(e.target.value as 'one' | 'two')}
                className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-1.5 text-xs text-slate-200"
              >
                <option value="one">One-Mean Confidence Interval</option>
                <option value="two">Two-Means Difference CI</option>
              </select>
              <select
                value={ciCol || numericCols[0] || ''}
                onChange={(e) => setCiCol(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-1.5 text-xs text-slate-200"
              >
                {numericCols.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={ciLevel}
                onChange={(e) => setCiLevel(Number(e.target.value))}
                className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-1.5 text-xs text-slate-200"
              >
                <option value={0.9}>90% Confidence</option>
                <option value={0.95}>95% Confidence</option>
                <option value={0.99}>99% Confidence</option>
              </select>
            </div>
          </div>

          {ciResult ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-2 text-xs">
                <div className="font-semibold text-cyan-300">
                  {ciMode === 'one'
                    ? `${(ciLevel * 100).toFixed(0)}% CI for Mean of "${ciResult.col}"`
                    : `${(ciLevel * 100).toFixed(0)}% CI for Difference (Group 1 - Group 2)`}
                </div>
                {ciMode === 'one' ? (
                  <>
                    <div className="font-mono text-lg text-slate-100 tabular-nums">
                      [{ciResult.lower.toFixed(4)}, {ciResult.upper.toFixed(4)}]
                    </div>
                    <div className="text-slate-400 font-mono">
                      n = {ciResult.n}, x̄ = {ciResult.m.toFixed(4)}, s = {ciResult.s.toFixed(4)}, t* = {ciResult.tCrit.toFixed(4)}
                    </div>
                    <p className="text-slate-300 pt-1">
                      Interpretation: Under repeated sampling, {(ciLevel * 100).toFixed(0)}% of intervals constructed this way contain the true population mean μ.
                    </p>
                  </>
                ) : ciResult.twoGroup ? (
                  <>
                    <div className="font-mono text-lg text-slate-100 tabular-nums">
                      [{ciResult.twoGroup.lower.toFixed(4)}, {ciResult.twoGroup.upper.toFixed(4)}]
                    </div>
                    <div className="text-slate-400 font-mono">
                      {ciResult.twoGroup.g1} vs {ciResult.twoGroup.g2} · Point Diff = {ciResult.twoGroup.diff.toFixed(4)}
                    </div>
                    <p className="text-slate-300 pt-1">
                      {ciResult.twoGroup.lower <= 0 && ciResult.twoGroup.upper >= 0
                        ? 'Because 0 falls inside the interval, there is no significant difference at α = ' + (1 - ciLevel).toFixed(2)
                        : 'Because 0 lies outside the interval, the difference between groups is statistically significant.'}
                    </p>
                  </>
                ) : (
                  <div className="text-amber-300">Need a categorical grouping column with ≥2 groups for 2-mean CI.</div>
                )}
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 text-xs space-y-2 text-slate-300">
                <div className="font-semibold text-slate-100">Relationship to Hypothesis Testing</div>
                <p>
                  A two-sided hypothesis test H₀: μ = μ₀ at significance level α rejects H₀ if and only if μ₀ falls strictly outside the (1 - α)100% confidence interval.
                </p>
                <p className="text-slate-400">
                  Higher confidence (99% vs 90%) widens the interval because t* increases, trading precision for greater certainty.
                </p>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400">Select a dataset with numeric columns.</div>
          )}
        </div>
      )}

      {/* C. HYPOTHESIS FUNDAMENTALS & TYPE I/II ERRORS */}
      {family === 'fundamentals' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <h2 className="text-base font-display font-semibold text-slate-100">
              Type I (α), Type II (β) Errors & Statistical Power
            </h2>
            <div>
              <label className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Significance Level α (Type I Error)</span>
                <span className="font-mono text-rose-300">{alpha.toFixed(3)}</span>
              </label>
              <select
                value={alpha}
                onChange={(e) => setAlpha(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-200"
              >
                <option value={0.01}>0.01 (1%)</option>
                <option value={0.05}>0.05 (5%)</option>
                <option value={0.1}>0.10 (10%)</option>
              </select>
            </div>
            <div>
              <label className="flex justify-between text-xs text-slate-300 mb-1">
                <span>True Effect Size (δ under H₁)</span>
                <span className="font-mono text-cyan-300">{fundEffect.toFixed(2)}</span>
              </label>
              <input
                type="range"
                min={0.1}
                max={1.5}
                step={0.05}
                value={fundEffect}
                onChange={(e) => setFundEffect(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
            <div>
              <label className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Sample Size (n)</span>
                <span className="font-mono text-purple-300">{fundN}</span>
              </label>
              <input
                type="range"
                min={5}
                max={100}
                step={1}
                value={fundN}
                onChange={(e) => setFundN(Number(e.target.value))}
                className="w-full accent-purple-400"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                <div className="text-slate-400">Type II Error (β)</div>
                <div className="text-lg text-amber-300 mt-1">{(powerAnalysis.beta * 100).toFixed(1)}%</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                <div className="text-slate-400">Power (1 - β)</div>
                <div className="text-lg text-emerald-300 mt-1">{(powerAnalysis.power * 100).toFixed(1)}%</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0D1424] p-6">
            <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
              H₀ vs H₁ Sampling Distributions
            </h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={powerAnalysis.pts}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="x" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }} />
                  <ReferenceLine x={Number(powerAnalysis.critX.toFixed(2))} stroke="#EF4444" strokeDasharray="4 4" />
                  <Area type="monotone" dataKey="h0" name="Null Distribution H₀" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.22} />
                  <Area type="monotone" dataKey="h1" name="Alternative Distribution H₁" stroke="#06B6D4" fill="#06B6D4" fillOpacity={0.22} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* D, E, F, G: PARAMETRIC & NON-PARAMETRIC TEST CONFIGURATOR */}
      {(family === 'z-tests' || family === 't-f-tests' || family === 'chi-square' || family === 'anova') && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {family === 'z-tests' && (
                  <select
                    value={zMode}
                    onChange={(e) => setZMode(e.target.value as typeof zMode)}
                    className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-100"
                  >
                    <option value="one-mean">Single Mean Z-Test</option>
                    <option value="two-mean">Difference Between Two Means Z-Test</option>
                    <option value="one-prop">Single Proportion Z-Test</option>
                    <option value="two-prop">Difference Between Two Proportions Z-Test</option>
                  </select>
                )}

                {family === 't-f-tests' && (
                  <select
                    value={tMode}
                    onChange={(e) => setTMode(e.target.value as typeof tMode)}
                    className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-100"
                  >
                    <option value="one-t">One-Sample t-Test</option>
                    <option value="two-t">Independent Two-Sample t-Test</option>
                    <option value="paired-t">Paired Samples t-Test</option>
                    <option value="f-var">F-Test for Equality of Two Variances</option>
                  </select>
                )}

                {family === 'chi-square' && (
                  <select
                    value={chiMode}
                    onChange={(e) => setChiMode(e.target.value as typeof chiMode)}
                    className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-100"
                  >
                    <option value="independence">Independence of Attributes</option>
                    <option value="homogeneity">Homogeneity of Proportions</option>
                    <option value="equality-proportions">Equality of Proportions</option>
                    <option value="gof">Goodness-of-Fit Test</option>
                    <option value="single-var">Single Population Variance</option>
                  </select>
                )}

                {family === 'anova' && (
                  <div className="text-sm font-semibold text-slate-100">
                    One-Way ANOVA with Post-Hoc Comparisons
                  </div>
                )}

                <select
                  value={alpha}
                  onChange={(e) => setAlpha(Number(e.target.value))}
                  aria-label="Significance level alpha"
                  className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-200"
                >
                  <option value={0.01}>α = 0.01</option>
                  <option value={0.05}>α = 0.05</option>
                  <option value={0.1}>α = 0.10</option>
                </select>

                {family !== 'anova' && !(family === 'chi-square' && chiMode !== 'single-var') && (
                  <select
                    value={tail}
                    onChange={(e) => setTail(e.target.value as TailType)}
                    aria-label="Tail type"
                    className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="two-sided">Two-Tailed (≠)</option>
                    <option value="greater">Right-Tailed (&gt;)</option>
                    <option value="less">Left-Tailed (&lt;)</option>
                  </select>
                )}
              </div>

              <button
                onClick={runSelectedTest}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-medium text-white transition-colors"
              >
                <Play className="h-3.5 w-3.5" />
                Run Hypothesis Test
              </button>
            </div>

            {/* Family-Specific Input Fields */}
            {family === 'z-tests' && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                {(zMode === 'one-mean' || zMode === 'two-mean') && (
                  <>
                    <label className="space-y-1">
                      <span className="text-slate-400">Sample Mean x̄₁</span>
                      <input type="number" step="any" value={zMean} onChange={(e) => setZMean(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Sample Size n₁</span>
                      <input type="number" value={zN} onChange={(e) => setZN(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Known σ₁</span>
                      <input type="number" step="any" value={zSigma} onChange={(e) => setZSigma(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                    {zMode === 'one-mean' ? (
                      <label className="space-y-1">
                        <span className="text-slate-400">Hypothesized μ₀</span>
                        <input type="number" step="any" value={zMu0} onChange={(e) => setZMu0(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                      </label>
                    ) : (
                      <>
                        <label className="space-y-1">
                          <span className="text-slate-400">Sample Mean x̄₂</span>
                          <input type="number" step="any" value={zMean2} onChange={(e) => setZMean2(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Sample Size n₂</span>
                          <input type="number" value={zN2} onChange={(e) => setZN2(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Known σ₂</span>
                          <input type="number" step="any" value={zSigma2} onChange={(e) => setZSigma2(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                        </label>
                      </>
                    )}
                  </>
                )}

                {(zMode === 'one-prop' || zMode === 'two-prop') && (
                  <>
                    <label className="space-y-1">
                      <span className="text-slate-400">Successes x₁</span>
                      <input type="number" value={zSucc1} onChange={(e) => setZSucc1(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Trials n₁</span>
                      <input type="number" value={zN} onChange={(e) => setZN(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                    {zMode === 'one-prop' ? (
                      <label className="space-y-1">
                        <span className="text-slate-400">Null Proportion p₀</span>
                        <input type="number" step="0.01" min={0.01} max={0.99} value={zP0} onChange={(e) => setZP0(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                      </label>
                    ) : (
                      <>
                        <label className="space-y-1">
                          <span className="text-slate-400">Successes x₂</span>
                          <input type="number" value={zSucc2} onChange={(e) => setZSucc2(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Trials n₂</span>
                          <input type="number" value={zN2} onChange={(e) => setZN2(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                        </label>
                      </>
                    )}
                  </>
                )}
              </div>
            )}

            {family === 't-f-tests' && (
              <div className="space-y-3 text-xs">
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useDatasetForT}
                    onChange={(e) => setUseDatasetForT(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Bind columns directly from Active Dataset ({activeDataset?.name ?? 'None'})
                </label>

                {useDatasetForT ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {tMode !== 'paired-t' ? (
                      <>
                        <label className="space-y-1">
                          <span className="text-slate-400">Numeric Column</span>
                          <select value={tCol || numericCols[0] || ''} onChange={(e) => setTCol(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-slate-200">
                            {numericCols.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </label>
                        {tMode === 'one-t' ? (
                          <label className="space-y-1">
                            <span className="text-slate-400">Hypothesized μ₀</span>
                            <input type="number" step="any" value={tMu0} onChange={(e) => setTMu0(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                          </label>
                        ) : (
                          <>
                            <label className="space-y-1">
                              <span className="text-slate-400">Grouping Column (first 2 groups)</span>
                              <select value={tGroupCol || categoricalCols[0] || ''} onChange={(e) => setTGroupCol(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-slate-200">
                                {categoricalCols.map((c) => <option key={c} value={c}>{c}</option>)}
                              </select>
                            </label>
                            {tMode === 'two-t' && (
                              <label className="flex items-center gap-2 pt-5 text-slate-300">
                                <input type="checkbox" checked={equalVar} onChange={(e) => setEqualVar(e.target.checked)} className="accent-cyan-400" />
                                Assume Equal Variances (Student&apos;s vs Welch)
                              </label>
                            )}
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <label className="space-y-1">
                          <span className="text-slate-400">Before Column</span>
                          <select value={pairedBeforeCol || numericCols[0] || ''} onChange={(e) => setPairedBeforeCol(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-slate-200">
                            {numericCols.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">After Column</span>
                          <select value={pairedAfterCol || numericCols[1] || numericCols[0] || ''} onChange={(e) => setPairedAfterCol(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-slate-200">
                            {numericCols.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </label>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-slate-400">Sample 1 / Before Values (comma-separated)</span>
                      <input type="text" value={manualVec1} onChange={(e) => setManualVec1(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                    {tMode !== 'one-t' ? (
                      <label className="space-y-1">
                        <span className="text-slate-400">Sample 2 / After Values (comma-separated)</span>
                        <input type="text" value={manualVec2} onChange={(e) => setManualVec2(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                      </label>
                    ) : (
                      <label className="space-y-1">
                        <span className="text-slate-400">Hypothesized μ₀</span>
                        <input type="number" step="any" value={tMu0} onChange={(e) => setTMu0(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}

            {family === 'chi-square' && (
              <div className="text-xs space-y-3">
                {chiMode === 'single-var' && (
                  <div className="grid grid-cols-3 gap-3">
                    <label className="space-y-1">
                      <span className="text-slate-400">Sample Variance s²</span>
                      <input type="number" step="any" value={chiSampleVar} onChange={(e) => setChiSampleVar(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Sample Size n</span>
                      <input type="number" value={chiN} onChange={(e) => setChiN(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Null Variance σ₀²</span>
                      <input type="number" step="any" value={chiSigma0Sq} onChange={(e) => setChiSigma0Sq(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                  </div>
                )}

                {chiMode === 'gof' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-slate-400">Observed Counts (comma-separated)</span>
                      <input type="text" value={gofObs} onChange={(e) => setGofObs(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Expected Counts (comma-separated)</span>
                      <input type="text" value={gofExp} onChange={(e) => setGofExp(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 font-mono text-slate-100" />
                    </label>
                  </div>
                )}

                {(chiMode === 'independence' || chiMode === 'homogeneity' || chiMode === 'equality-proportions') && (
                  <div className="space-y-3">
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={useDatasetForChi} onChange={(e) => setUseDatasetForChi(e.target.checked)} className="accent-cyan-400" />
                      Build Contingency Table from Active Dataset
                    </label>
                    {useDatasetForChi && categoricalCols.length >= 2 ? (
                      <div className="grid grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="text-slate-400">Row Category</span>
                          <select value={chiRowCol || categoricalCols[0]} onChange={(e) => setChiRowCol(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-slate-200">
                            {categoricalCols.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-400">Column Category</span>
                          <select value={chiColCol || categoricalCols[1]} onChange={(e) => setChiColCol(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-slate-200">
                            {categoricalCols.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </label>
                      </div>
                    ) : (
                      <label className="block space-y-1">
                        <span className="text-slate-400">Contingency Matrix (one row per line, comma-separated counts)</span>
                        <textarea rows={3} value={manualTableText} onChange={(e) => setManualTableText(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] p-2.5 font-mono text-slate-100" />
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}

            {family === 'anova' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400">Dependent Numeric Variable</span>
                  <select value={anovaNumCol || numericCols[0] || ''} onChange={(e) => setAnovaNumCol(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-2 text-slate-200">
                    {numericCols.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Factor / Grouping Column</span>
                  <select value={anovaCatCol || categoricalCols[0] || ''} onChange={(e) => setAnovaCatCol(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-2 text-slate-200">
                    {categoricalCols.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              </div>
            )}
          </div>

          {/* 12-Part Hypothesis Test Output */}
          {result && (
            <div className="space-y-5">
              {/* Decision Header */}
              <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-cyan-400">{result.category}</div>
                  <h3 className="text-lg font-display font-semibold text-slate-100 mt-0.5">
                    {result.testName}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1.5 max-w-3xl">{result.interpretation}</p>
                </div>
                <div className="shrink-0 rounded-xl border border-slate-700 bg-[#070B14] px-4 py-3 font-mono text-xs tabular-nums space-y-1">
                  <div className={result.rejectNull ? 'text-rose-300 font-semibold' : 'text-emerald-300 font-semibold'}>
                    {result.decision}
                  </div>
                  <div className="text-slate-300">
                    {result.statisticName} = {result.statisticValue.toFixed(4)} · p = {result.pValue.toFixed(6)}
                  </div>
                  <div className="text-slate-400">
                    df = {result.df ?? '—'} · Critical = {result.criticalValue}
                  </div>
                </div>
              </div>

              {result.suitabilityWarning && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-950/20 px-4 py-3 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                  <span>{result.suitabilityWarning}</span>
                </div>
              )}

              {/* Hypotheses, Formula, Assumptions, Step-by-Step + Chart */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4 text-xs">
                  <div>
                    <div className="text-slate-400">Hypotheses</div>
                    <div className="mt-1 font-mono text-slate-100">H₀: {result.h0}</div>
                    <div className="font-mono text-cyan-300">H₁: {result.h1}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Mathematical Formula</div>
                    <div className="mt-1 rounded-lg bg-[#070B14] border border-slate-800 p-2.5 font-mono text-purple-300">
                      {result.formula}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 mb-1.5">Assumptions Check</div>
                    <div className="space-y-1.5">
                      {result.assumptions.map((a) => (
                        <div key={a.label} className="flex items-start gap-2">
                          {a.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="text-slate-200 font-medium">{a.label}</div>
                            <div className="text-slate-400">{a.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 mb-1.5">Step-by-Step Calculation</div>
                    <ol className="space-y-1 font-mono text-[11px] text-slate-300 bg-[#070B14] border border-slate-800 rounded-lg p-3 tabular-nums">
                      {result.calculationSteps.map((step, i) => (
                        <li key={i}>{i + 1}. {step}</li>
                      ))}
                    </ol>
                  </div>
                </div>

                <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0D1424] p-5 flex flex-col justify-between">
                  <div>
                    <h4 className="text-sm font-display font-semibold text-slate-100 mb-1">
                      Test Statistic Distribution & Rejection Region (α = {result.alpha})
                    </h4>
                    <p className="text-xs text-slate-400 mb-3">
                      Red shaded tail indicates critical region · Cyan vertical line marks observed {result.statisticName} = {result.statisticValue.toFixed(3)}
                    </p>
                  </div>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={result.chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis dataKey="x" type="number" domain={['auto', 'auto']} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                        <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                        <Tooltip contentStyle={{ backgroundColor: '#070B14', borderColor: '#1E293B', fontSize: '12px' }} />
                        <Area type="monotone" dataKey="pdf" name="Density" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.22} />
                        <Area type="monotone" dataKey="rejectPdf" name="Rejection Region" stroke="#EF4444" fill="#EF4444" fillOpacity={0.45} connectNulls={false} />
                        <ReferenceLine x={Number(result.statisticValue.toFixed(2))} stroke="#06B6D4" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* ANOVA Table & Post-Hoc */}
              {result.anovaTable && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
                    <h4 className="text-sm font-display font-semibold text-slate-100 mb-3">ANOVA Summary Table</h4>
                    <table className="w-full text-xs text-left font-mono tabular-nums">
                      <thead className="border-b border-slate-800 text-slate-400 font-sans">
                        <tr>
                          <th className="py-2">Source</th>
                          <th className="py-2 text-right">SS</th>
                          <th className="py-2 text-right">df</th>
                          <th className="py-2 text-right">MS</th>
                          <th className="py-2 text-right">F</th>
                          <th className="py-2 text-right">p-value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {result.anovaTable.map((row) => (
                          <tr key={row.source}>
                            <td className="py-2 font-sans text-slate-200">{row.source}</td>
                            <td className="py-2 text-right text-slate-300">{row.ss.toFixed(3)}</td>
                            <td className="py-2 text-right text-slate-300">{row.df}</td>
                            <td className="py-2 text-right text-slate-300">{row.ms.toFixed(3)}</td>
                            <td className="py-2 text-right text-cyan-300">{row.f !== null ? row.f.toFixed(3) : '—'}</td>
                            <td className="py-2 text-right text-purple-300">{row.p !== null ? row.p.toFixed(5) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {result.postHoc && (
                    <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
                      <h4 className="text-sm font-display font-semibold text-slate-100 mb-3">
                        Post-Hoc Pairwise Comparisons (Bonferroni Adjusted)
                      </h4>
                      <table className="w-full text-xs text-left font-mono tabular-nums">
                        <thead className="border-b border-slate-800 text-slate-400 font-sans">
                          <tr>
                            <th className="py-2">Pair</th>
                            <th className="py-2 text-right">Mean Diff</th>
                            <th className="py-2 text-right">t</th>
                            <th className="py-2 text-right">Adj. p</th>
                            <th className="py-2 text-right">Significant</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {result.postHoc.map((ph, idx) => (
                            <tr key={idx}>
                              <td className="py-2 font-sans text-slate-200">{ph.groupA} vs {ph.groupB}</td>
                              <td className="py-2 text-right text-slate-300">{ph.meanDiff.toFixed(3)}</td>
                              <td className="py-2 text-right text-slate-300">{ph.tStat.toFixed(3)}</td>
                              <td className="py-2 text-right text-cyan-300">{ph.bonferroniP.toFixed(5)}</td>
                              <td className={`py-2 text-right font-sans ${ph.significant ? 'text-rose-300' : 'text-slate-400'}`}>
                                {ph.significant ? 'Yes' : 'No'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Chi-Square Cell Breakdown */}
              {result.chiSquareCells && (
                <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
                  <h4 className="text-sm font-display font-semibold text-slate-100 mb-3">
                    Observed vs Expected Cell Contributions
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left font-mono tabular-nums">
                      <thead className="border-b border-slate-800 text-slate-400 font-sans">
                        <tr>
                          <th className="py-2">Row</th>
                          <th className="py-2">Column</th>
                          <th className="py-2 text-right">Observed (O)</th>
                          <th className="py-2 text-right">Expected (E)</th>
                          <th className="py-2 text-right">(O - E)² / E</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {result.chiSquareCells.map((c, idx) => (
                          <tr key={idx}>
                            <td className="py-1.5 font-sans text-slate-200">{c.row}</td>
                            <td className="py-1.5 font-sans text-slate-300">{c.col}</td>
                            <td className="py-1.5 text-right text-slate-100">{c.observed}</td>
                            <td className="py-1.5 text-right text-slate-300">{c.expected.toFixed(2)}</td>
                            <td className="py-1.5 text-right text-cyan-300">{c.contribution.toFixed(4)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
