import { AlertCircle, Play } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DatasetRecord } from '../data/sampleDatasets';
import {
  evaluateAtThreshold,
  LogisticModelResult,
  sigmoid,
  trainLogisticRegression,
} from '../engine/logistic';
import { profileDataset } from '../engine/stats';

interface LogisticRegressionViewProps {
  activeDataset: DatasetRecord | null;
  onLogRun: (title: string, summary: string, result: unknown) => Promise<void>;
}

export const LogisticRegressionView: React.FC<LogisticRegressionViewProps> = ({
  activeDataset,
  onLogRun,
}) => {
  const [subTab, setSubTab] = useState<'pipeline' | 'theory'>('pipeline');
  const [targetCol, setTargetCol] = useState('');
  const [positiveLabel, setPositiveLabel] = useState('');
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [testSplit, setTestSplit] = useState(0.25);
  const [regC, setRegC] = useState(1.0);
  const [threshold, setThreshold] = useState(0.5);
  const [modelResult, setModelResult] = useState<LogisticModelResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [singleInputs, setSingleInputs] = useState<Record<string, number>>({});

  // Sigmoid Explorer state
  const [zExplorer, setZExplorer] = useState(1.2);

  const overview = useMemo(() => {
    if (!activeDataset) return null;
    return profileDataset(activeDataset.rows, activeDataset.columns);
  }, [activeDataset]);

  const numericCols = useMemo(
    () => overview?.columns.filter((c) => c.type === 'numeric').map((c) => c.name) ?? [],
    [overview]
  );

  const candidateTargets = useMemo(
    () =>
      overview?.columns
        .filter((c) => c.unique >= 2 && c.unique <= 6)
        .map((c) => c.name) ?? [],
    [overview]
  );

  const effectiveTarget = targetCol || candidateTargets[0] || activeDataset?.columns.slice(-1)[0] || '';

  const targetClasses = useMemo(() => {
    if (!activeDataset || !effectiveTarget) return [];
    const set = new Set<string>();
    for (const r of activeDataset.rows) {
      const v = r[effectiveTarget];
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        set.add(String(v).trim());
      }
    }
    return [...set];
  }, [activeDataset, effectiveTarget]);

  const effectivePositive = positiveLabel || targetClasses[0] || '';
  const effectiveFeatures =
    selectedFeatures.length > 0
      ? selectedFeatures.filter((f) => f !== effectiveTarget)
      : numericCols.filter((c) => c !== effectiveTarget).slice(0, 4);

  const metrics = useMemo(() => {
    if (!modelResult) return null;
    return evaluateAtThreshold(modelResult.testPredictions, threshold);
  }, [modelResult, threshold]);

  const sigmoidCurveData = useMemo(() => {
    const pts = [];
    for (let z = -6; z <= 6; z += 0.25) {
      pts.push({
        z: Number(z.toFixed(2)),
        sigmoid: Number(sigmoid(z).toFixed(4)),
        linear: Number(Math.min(1.2, Math.max(-0.2, 0.5 + 0.12 * z)).toFixed(4)),
      });
    }
    return pts;
  }, []);

  const handleTrain = async () => {
    if (!activeDataset) return;
    setError(null);
    try {
      const result = trainLogisticRegression(activeDataset.rows, {
        featureCols: effectiveFeatures,
        targetCol: effectiveTarget,
        positiveLabel: effectivePositive,
        testSplitRatio: testSplit,
        regularizationC: regC,
        seed: 42,
      });
      setModelResult(result);
      const initMeans: Record<string, number> = {};
      for (const f of effectiveFeatures) {
        initMeans[f] = Number((result.featureMeans[f] ?? 0).toFixed(2));
      }
      setSingleInputs(initMeans);

      const m = evaluateAtThreshold(result.testPredictions, threshold);
      await onLogRun(
        `Logistic Regression (${effectiveTarget} = "${effectivePositive}")`,
        `Accuracy ${(m.accuracy * 100).toFixed(1)}%, F1 ${(m.f1Score * 100).toFixed(1)}%, AUC ${result.auc.toFixed(3)} (n=${result.totalValidRows})`,
        { accuracy: m.accuracy, auc: result.auc, f1: m.f1Score }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Training failed');
    }
  };

  const singlePrediction = useMemo(() => {
    if (!modelResult) return null;
    let z = modelResult.interceptRaw;
    for (const c of modelResult.coefficients) {
      const x = singleInputs[c.feature] ?? modelResult.featureMeans[c.feature] ?? 0;
      z += c.rawWeight * x;
    }
    const prob = sigmoid(z);
    const odds = prob / Math.max(1e-9, 1 - prob);
    return {
      z,
      prob,
      odds,
      predictedClass: prob >= threshold ? modelResult.positiveLabel : modelResult.negativeLabel,
    };
  }, [modelResult, singleInputs, threshold]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0D1424] border border-slate-800 w-fit">
        <button
          onClick={() => setSubTab('pipeline')}
          className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
            subTab === 'pipeline' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Model Training & Evaluation Pipeline
        </button>
        <button
          onClick={() => setSubTab('theory')}
          className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
            subTab === 'theory' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Theory, Sigmoid, Odds & Log-Odds
        </button>
      </div>

      {subTab === 'theory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <h2 className="text-base font-display font-semibold text-slate-100">
              Logistic Function, Odds & Log-Odds
            </h2>
            <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5 font-mono text-xs text-cyan-300">
              P(Y = 1 | X) = σ(z) = 1 / (1 + e^(-z))
              <div className="text-slate-400 mt-1">
                where z = β₀ + β₁x₁ + ... + βₖxₖ = ln(p / (1 - p))
              </div>
            </div>
            <div>
              <label className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Linear Predictor z (Log-Odds)</span>
                <span className="font-mono text-cyan-300">{zExplorer.toFixed(2)}</span>
              </label>
              <input
                type="range"
                min={-6}
                max={6}
                step={0.1}
                value={zExplorer}
                onChange={(e) => setZExplorer(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                <div className="text-slate-400">Predicted P(Y=1|X)</div>
                <div className="text-lg font-semibold text-cyan-300 mt-1">
                  {sigmoid(zExplorer).toFixed(4)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                <div className="text-slate-400">Odds = e^z = p/(1-p)</div>
                <div className="text-lg font-semibold text-purple-300 mt-1">
                  {Math.exp(zExplorer).toFixed(3)}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-4 text-xs space-y-2">
              <div className="font-semibold text-slate-100">Linear vs Logistic Regression</div>
              <p className="text-slate-400">
                Linear regression predicts unbounded continuous targets via Ordinary Least Squares (MSE loss). Logistic regression bounds outputs strictly to (0, 1) via the Sigmoid transformation and fits parameters via Maximum Likelihood / Binary Cross-Entropy loss for classification.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0D1424] p-6">
            <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
              Sigmoid S-Curve vs Linear Regression Line
            </h3>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sigmoidCurveData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="z" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis domain={[-0.2, 1.2]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#070B14',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine y={0.5} stroke="#8B5CF6" strokeDasharray="4 4" />
                  <ReferenceLine x={Number(zExplorer.toFixed(1))} stroke="#06B6D4" />
                  <Line
                    type="monotone"
                    dataKey="sigmoid"
                    name="Sigmoid P(Y=1|X)"
                    stroke="#06B6D4"
                    strokeWidth={2.5}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="linear"
                    name="Linear Regression (Unbounded)"
                    stroke="#64748B"
                    strokeDasharray="5 5"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {subTab === 'pipeline' && (
        <div className="space-y-6">
          {/* Training Configuration */}
          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-semibold text-slate-100">
                  Binary Logistic Regression Pipeline
                </h2>
                <p className="text-xs text-slate-400">
                  Dataset: {activeDataset?.name ?? 'None'} · StandardScaler + L2-Regularized Logistic Classifier (equivalent to Scikit-learn LogisticRegression)
                </p>
              </div>
              <button
                onClick={handleTrain}
                disabled={!activeDataset}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white transition-colors"
              >
                <Play className="h-3.5 w-3.5" />
                Train & Evaluate Model
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Target Column (Binary)</label>
                <select
                  value={effectiveTarget}
                  onChange={(e) => {
                    setTargetCol(e.target.value);
                    setPositiveLabel('');
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-200"
                >
                  {(activeDataset?.columns ?? []).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Positive Class (Y = 1)</label>
                <select
                  value={effectivePositive}
                  onChange={(e) => setPositiveLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-xs text-slate-200"
                >
                  {targetClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Test Split Ratio ({Math.round(testSplit * 100)}% Test)
                </label>
                <input
                  type="range"
                  min={0.15}
                  max={0.4}
                  step={0.05}
                  value={testSplit}
                  onChange={(e) => setTestSplit(Number(e.target.value))}
                  className="w-full accent-cyan-400 mt-2"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Regularization C ({regC.toFixed(1)})
                </label>
                <input
                  type="range"
                  min={0.1}
                  max={5}
                  step={0.1}
                  value={regC}
                  onChange={(e) => setRegC(Number(e.target.value))}
                  className="w-full accent-purple-400 mt-2"
                />
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-2">Predictor Features (Numeric)</div>
              <div className="flex flex-wrap gap-2">
                {numericCols
                  .filter((c) => c !== effectiveTarget)
                  .map((col) => {
                    const checked = effectiveFeatures.includes(col);
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => {
                          setSelectedFeatures((prev) => {
                            const base = prev.length > 0 ? prev : effectiveFeatures;
                            return base.includes(col)
                              ? base.filter((x) => x !== col)
                              : [...base, col];
                          });
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                          checked
                            ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                            : 'border-slate-800 bg-[#070B14] text-slate-400'
                        }`}
                      >
                        {col}
                      </button>
                    );
                  })}
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {modelResult && metrics && (
            <>
              {/* Threshold & Evaluation KPIs */}
              <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-display font-semibold text-slate-100">
                      Test Set Evaluation · Train {modelResult.trainCount} / Test {modelResult.testCount}
                    </div>
                    <div className="text-xs text-slate-400">
                      Adjust Decision Threshold τ to inspect Precision-Recall trade-off live.
                    </div>
                  </div>
                  <div className="w-full sm:w-64">
                    <label className="flex justify-between text-xs text-slate-300 mb-1">
                      <span>Decision Threshold τ</span>
                      <span className="font-mono text-cyan-300">{threshold.toFixed(2)}</span>
                    </label>
                    <input
                      type="range"
                      min={0.05}
                      max={0.95}
                      step={0.05}
                      value={threshold}
                      onChange={(e) => setThreshold(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {[
                    { label: 'Accuracy', val: `${(metrics.accuracy * 100).toFixed(1)}%`, color: 'text-slate-100' },
                    { label: 'Precision', val: `${(metrics.precision * 100).toFixed(1)}%`, color: 'text-blue-300' },
                    { label: 'Recall', val: `${(metrics.recall * 100).toFixed(1)}%`, color: 'text-purple-300' },
                    { label: 'F1-Score', val: `${(metrics.f1Score * 100).toFixed(1)}%`, color: 'text-cyan-300' },
                    { label: 'ROC-AUC', val: modelResult.auc.toFixed(4), color: 'text-emerald-300' },
                  ].map((k) => (
                    <div key={k.label} className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5">
                      <div className="text-xs text-slate-400">{k.label}</div>
                      <div className={`mt-1 text-xl font-mono font-semibold tabular-nums ${k.color}`}>
                        {k.val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Confusion Matrix + ROC Curve */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-4">
                  <h3 className="text-sm font-display font-semibold text-slate-100">
                    Confusion Matrix (τ = {threshold.toFixed(2)})
                  </h3>
                  <div className="grid grid-cols-3 gap-2 text-xs text-center">
                    <div />
                    <div className="text-slate-400 py-1">Pred: {modelResult.negativeLabel}</div>
                    <div className="text-slate-400 py-1">Pred: {modelResult.positiveLabel}</div>

                    <div className="text-slate-400 flex items-center justify-end pr-2">
                      Actual: {modelResult.negativeLabel}
                    </div>
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-4">
                      <div className="text-[11px] text-emerald-300">True Negative (TN)</div>
                      <div className="text-xl font-mono font-semibold text-slate-100 mt-1 tabular-nums">
                        {metrics.tn}
                      </div>
                    </div>
                    <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 p-4">
                      <div className="text-[11px] text-rose-300">False Positive (FP)</div>
                      <div className="text-xl font-mono font-semibold text-slate-100 mt-1 tabular-nums">
                        {metrics.fp}
                      </div>
                    </div>

                    <div className="text-slate-400 flex items-center justify-end pr-2">
                      Actual: {modelResult.positiveLabel}
                    </div>
                    <div className="rounded-lg border border-amber-500/30 bg-amber-950/30 p-4">
                      <div className="text-[11px] text-amber-300">False Negative (FN)</div>
                      <div className="text-xl font-mono font-semibold text-slate-100 mt-1 tabular-nums">
                        {metrics.fn}
                      </div>
                    </div>
                    <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/30 p-4">
                      <div className="text-[11px] text-cyan-300">True Positive (TP)</div>
                      <div className="text-xl font-mono font-semibold text-slate-100 mt-1 tabular-nums">
                        {metrics.tp}
                      </div>
                    </div>
                  </div>

                  {/* Feature Coefficients */}
                  <div className="pt-2">
                    <div className="text-xs font-semibold text-slate-200 mb-2">
                      Feature Coefficients & Odds Ratios
                    </div>
                    <table className="w-full text-xs text-left">
                      <thead className="border-b border-slate-800 text-slate-400">
                        <tr>
                          <th className="py-1.5 font-medium">Feature</th>
                          <th className="py-1.5 font-medium text-right">Std β</th>
                          <th className="py-1.5 font-medium text-right">Raw β</th>
                          <th className="py-1.5 font-medium text-right">Odds Ratio e^β</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                        {modelResult.coefficients.map((c) => (
                          <tr key={c.feature}>
                            <td className="py-1.5 font-sans text-slate-200">{c.feature}</td>
                            <td className="py-1.5 text-right text-cyan-300">
                              {c.standardizedWeight.toFixed(4)}
                            </td>
                            <td className="py-1.5 text-right text-slate-300">
                              {c.rawWeight.toFixed(4)}
                            </td>
                            <td className="py-1.5 text-right text-purple-300">
                              {c.oddsRatio.toFixed(3)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0D1424] p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-display font-semibold text-slate-100">
                      ROC Curve (AUC = {modelResult.auc.toFixed(4)})
                    </h3>
                    <span className="text-xs text-slate-400">TPR vs FPR</span>
                  </div>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={modelResult.rocCurve}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis
                          dataKey="fpr"
                          type="number"
                          domain={[0, 1]}
                          tick={{ fill: '#94a3b8', fontSize: 11 }}
                          label={{ value: 'False Positive Rate', position: 'insideBottom', offset: -4, fill: '#94a3b8', fontSize: 11 }}
                        />
                        <YAxis
                          domain={[0, 1]}
                          tick={{ fill: '#94a3b8', fontSize: 11 }}
                          label={{ value: 'True Positive Rate', angle: -90, position: 'insideLeft', fill: '#94a3b8', fontSize: 11 }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#070B14',
                            borderColor: '#1E293B',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                        />
                        <Line
                          type="stepAfter"
                          dataKey="tpr"
                          name="ROC Curve"
                          stroke="#06B6D4"
                          strokeWidth={2.5}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Interactive Single-Record Predictor & Test Predictions Table */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-5 space-y-3">
                  <h3 className="text-sm font-display font-semibold text-slate-100">
                    Live Single-Record Probability Predictor
                  </h3>
                  <div className="space-y-2.5">
                    {modelResult.coefficients.map((c) => (
                      <div key={c.feature} className="flex items-center justify-between gap-3">
                        <label className="text-xs text-slate-300 truncate">{c.feature}</label>
                        <input
                          type="number"
                          step="any"
                          value={singleInputs[c.feature] ?? 0}
                          onChange={(e) =>
                            setSingleInputs((prev) => ({
                              ...prev,
                              [c.feature]: Number(e.target.value),
                            }))
                          }
                          className="w-28 rounded-lg border border-slate-700 bg-[#070B14] px-2.5 py-1.5 text-xs font-mono text-slate-100 text-right"
                        />
                      </div>
                    ))}
                  </div>
                  {singlePrediction && (
                    <div className="mt-3 rounded-lg border border-cyan-500/30 bg-[#070B14] p-3.5 text-xs space-y-1 font-mono tabular-nums">
                      <div>Log-Odds z = {singlePrediction.z.toFixed(4)}</div>
                      <div>Odds = {singlePrediction.odds.toFixed(4)}</div>
                      <div className="text-cyan-300 font-semibold">
                        P({modelResult.positiveLabel}) = {(singlePrediction.prob * 100).toFixed(2)}%
                      </div>
                      <div className="text-slate-200 pt-1">
                        Predicted Class: <span className="text-emerald-300">{singlePrediction.predictedClass}</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0D1424] p-5">
                  <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
                    Test Set Predicted Probabilities (First 20 Records)
                  </h3>
                  <div className="overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="sticky top-0 bg-[#070B14] text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-2 px-2.5 font-medium">Row</th>
                          <th className="py-2 px-2.5 font-medium">Actual</th>
                          <th className="py-2 px-2.5 font-medium text-right">Log-Odds (z)</th>
                          <th className="py-2 px-2.5 font-medium text-right">P(Y=1)</th>
                          <th className="py-2 px-2.5 font-medium">Predicted</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                        {modelResult.testPredictions.slice(0, 20).map((row) => {
                          const predLabel =
                            row.probability >= threshold
                              ? modelResult.positiveLabel
                              : modelResult.negativeLabel;
                          const correct =
                            (row.probability >= threshold ? 1 : 0) === row.actual;
                          return (
                            <tr key={row.index}>
                              <td className="py-1.5 px-2.5 text-slate-400">#{row.index}</td>
                              <td className="py-1.5 px-2.5 font-sans text-slate-200">
                                {row.actualLabel}
                              </td>
                              <td className="py-1.5 px-2.5 text-right text-slate-300">
                                {row.zScore.toFixed(3)}
                              </td>
                              <td className="py-1.5 px-2.5 text-right text-cyan-300">
                                {(row.probability * 100).toFixed(2)}%
                              </td>
                              <td
                                className={`py-1.5 px-2.5 font-sans ${
                                  correct ? 'text-emerald-300' : 'text-rose-300'
                                }`}
                              >
                                {predLabel}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
