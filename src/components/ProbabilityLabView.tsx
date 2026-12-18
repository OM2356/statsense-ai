import { Dices, RefreshCw } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type ProbTab = 'foundations' | 'theorems' | 'bayes' | 'simulator';

export const ProbabilityLabView: React.FC = () => {
  const [tab, setTab] = useState<ProbTab>('foundations');

  // Interactive Addition / Multiplication / Conditional inputs
  const [pA, setPA] = useState(0.45);
  const [pB, setPB] = useState(0.35);
  const [pAandB, setPAandB] = useState(0.18);
  const [mutuallyExclusive, setMutuallyExclusive] = useState(false);

  // Bayes inputs
  const [priorH, setPriorH] = useState(0.02); // P(H)
  const [sensEH, setSensEH] = useState(0.95); // P(E|H)
  const [fprENotH, setFprENotH] = useState(0.06); // P(E|~H)
  const [bayesScenario, setBayesScenario] = useState('medical');

  // Simulator state
  const [simType, setSimType] = useState<'coin' | 'dice'>('coin');
  const [simTrials, setSimTrials] = useState(500);
  const [simSeed, setSimSeed] = useState(1);

  const effectiveIntersection = mutuallyExclusive ? 0 : Math.min(pA, pB, pAandB);
  const pUnion = Math.min(1, Math.max(0, pA + pB - effectiveIntersection));
  const pAgivenB = pB > 0 ? effectiveIntersection / pB : 0;
  const pBgivenA = pA > 0 ? effectiveIntersection / pA : 0;
  const isIndependent = Math.abs(effectiveIntersection - pA * pB) < 0.005;

  // Bayes calculations
  const bayesStats = useMemo(() => {
    const pNotH = 1 - priorH;
    const pEandH = priorH * sensEH;
    const pEandNotH = pNotH * fprENotH;
    const pE = pEandH + pEandNotH;
    const posterior = pE > 0 ? pEandH / pE : 0;
    const priorOdds = priorH / Math.max(1e-9, pNotH);
    const likelihoodRatio = sensEH / Math.max(1e-9, fprENotH);
    const posteriorOdds = priorOdds * likelihoodRatio;
    return {
      pNotH,
      pEandH,
      pEandNotH,
      pE,
      posterior,
      priorOdds,
      likelihoodRatio,
      posteriorOdds,
      chart: [
        { stage: 'Prior P(H)', probability: Number((priorH * 100).toFixed(2)) },
        { stage: 'Evidence P(E)', probability: Number((pE * 100).toFixed(2)) },
        { stage: 'Posterior P(H|E)', probability: Number((posterior * 100).toFixed(2)) },
      ],
    };
  }, [priorH, sensEH, fprENotH]);

  const applyBayesPreset = (preset: string) => {
    setBayesScenario(preset);
    if (preset === 'medical') {
      setPriorH(0.02);
      setSensEH(0.95);
      setFprENotH(0.06);
    } else if (preset === 'spam') {
      setPriorH(0.25);
      setSensEH(0.88);
      setFprENotH(0.04);
    } else {
      setPriorH(0.015);
      setSensEH(0.92);
      setFprENotH(0.03);
    }
  };

  // Deterministic Monte Carlo simulator
  const simData = useMemo(() => {
    let a = (simSeed * 9973 + simTrials) >>> 0;
    const rand = () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const convergence: { trial: number; empirical: number; theoretical: number }[] = [];
    if (simType === 'coin') {
      let heads = 0;
      const step = Math.max(1, Math.floor(simTrials / 40));
      for (let i = 1; i <= simTrials; i++) {
        if (rand() < 0.5) heads++;
        if (i % step === 0 || i === simTrials) {
          convergence.push({
            trial: i,
            empirical: Number((heads / i).toFixed(4)),
            theoretical: 0.5,
          });
        }
      }
      return {
        freqBars: [
          { outcome: 'Heads', count: heads, pct: ((heads / simTrials) * 100).toFixed(1) },
          {
            outcome: 'Tails',
            count: simTrials - heads,
            pct: (((simTrials - heads) / simTrials) * 100).toFixed(1),
          },
        ],
        convergence,
        summary: `Observed P(Heads) = ${(heads / simTrials).toFixed(4)} vs Theoretical 0.5000`,
      };
    } else {
      const counts = [0, 0, 0, 0, 0, 0];
      const step = Math.max(1, Math.floor(simTrials / 40));
      for (let i = 1; i <= simTrials; i++) {
        const face = Math.floor(rand() * 6);
        counts[face]++;
        if (i % step === 0 || i === simTrials) {
          convergence.push({
            trial: i,
            empirical: Number((counts[5] / i).toFixed(4)),
            theoretical: Number((1 / 6).toFixed(4)),
          });
        }
      }
      return {
        freqBars: counts.map((c, idx) => ({
          outcome: `Face ${idx + 1}`,
          count: c,
          pct: ((c / simTrials) * 100).toFixed(1),
        })),
        convergence,
        summary: `Observed P(Face 6) = ${(counts[5] / simTrials).toFixed(4)} vs Theoretical 0.1667`,
      };
    }
  }, [simType, simTrials, simSeed]);

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0D1424] border border-slate-800 w-fit">
        {[
          { id: 'foundations', label: '1. Approaches, Laws & Applications' },
          { id: 'theorems', label: '2. Addition, Multiplication & Conditional' },
          { id: 'bayes', label: "3. Bayes' Theorem Visualizer" },
          { id: 'simulator', label: '4. Dice & Coin Simulator' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id as ProbTab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              tab === item.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'foundations' && (
        <div className="space-y-6">
          {/* 4 Approaches to Probability */}
          <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6">
            <h2 className="text-base font-display font-semibold text-slate-100 mb-4">
              Four Approaches to Probability Theory
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  title: '1. Classical (A Priori) Probability',
                  formula: 'P(A) = n(A) / n(S)',
                  desc: 'Applies when all elementary outcomes in sample space S are equally likely.',
                  example: 'Example: Rolling an even number on a fair 6-sided die → P(E) = 3/6 = 0.50.',
                },
                {
                  title: '2. Empirical (Relative Frequency) Probability',
                  formula: 'P(A) = lim(n → ∞) f_A / n',
                  desc: 'Derived from observed historical data or repeated physical experiments.',
                  example: 'Example: 42 defects out of 1,200 inspected chips → P(Defect) = 42/1200 = 0.035.',
                },
                {
                  title: '3. Subjective Probability',
                  formula: 'P(A) ∈ [0, 1] via expert belief',
                  desc: 'Quantifies personal degree of belief for unique, non-repeatable events.',
                  example: 'Example: A cardiologist estimating 70% likelihood of recovery for a novel case.',
                },
                {
                  title: '4. Axiomatic (Kolmogorov) Probability',
                  formula: 'Measure P: F → [0, 1] on (S, F, P)',
                  desc: 'Rigorous mathematical foundation satisfying Non-negativity, Normalisation, and Countable Additivity.',
                  example: 'Example: Foundation for continuous PDFs, Bayes inference, and stochastic ML.',
                },
              ].map((card) => (
                <div key={card.title} className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-4">
                  <div className="text-sm font-semibold text-slate-100">{card.title}</div>
                  <div className="mt-1.5 font-mono text-xs text-cyan-300">{card.formula}</div>
                  <p className="mt-2 text-xs text-slate-300 leading-relaxed">{card.desc}</p>
                  <p className="mt-2 text-xs text-slate-400">{card.example}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 4 Laws + Applications */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6">
              <h3 className="text-base font-display font-semibold text-slate-100 mb-3">
                Axioms & Laws of Probability
              </h3>
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-3.5">
                  <div className="font-semibold text-slate-100">Law 1 · Non-Negativity</div>
                  <div className="font-mono text-cyan-300 mt-1">P(A) ≥ 0 for every event A ⊆ S</div>
                  <div className="text-slate-400 mt-1">Probabilities can never be negative.</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-3.5">
                  <div className="font-semibold text-slate-100">Law 2 · Normalisation</div>
                  <div className="font-mono text-cyan-300 mt-1">P(S) = 1 and 0 ≤ P(A) ≤ 1</div>
                  <div className="text-slate-400 mt-1">The certainty of the entire sample space equals 1.</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-3.5">
                  <div className="font-semibold text-slate-100">Law 3 · Additivity (Mutually Exclusive)</div>
                  <div className="font-mono text-cyan-300 mt-1">If A ∩ B = ∅, then P(A ∪ B) = P(A) + P(B)</div>
                  <div className="text-slate-400 mt-1">Example: P(Heart or Spade) = 13/52 + 13/52 = 0.50.</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-3.5">
                  <div className="font-semibold text-slate-100">Law 4 · Complement Rule</div>
                  <div className="font-mono text-cyan-300 mt-1">P(Aᶜ) = 1 - P(A)</div>
                  <div className="text-slate-400 mt-1">Example: If P(Server Failure) = 0.02, P(Uptime) = 0.98.</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6">
              <h3 className="text-base font-display font-semibold text-slate-100 mb-3">
                Applications of Probability in Data Science
              </h3>
              <ul className="space-y-3 text-xs text-slate-300">
                <li className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-3.5">
                  <strong className="text-slate-100">Naive Bayes & Spam Filtering:</strong> Computes posterior class probabilities from word likelihoods via Bayes&apos; theorem.
                </li>
                <li className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-3.5">
                  <strong className="text-slate-100">Logistic Regression & Binary Risk Scoring:</strong> Models log-odds and calibrated probability P(Y=1|X) for credit default or disease diagnosis.
                </li>
                <li className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-3.5">
                  <strong className="text-slate-100">A/B Testing & Hypothesis Inference:</strong> Evaluates p-values under the null probability distribution before shipping product changes.
                </li>
                <li className="rounded-lg border border-slate-800 bg-[#070B14]/70 p-3.5">
                  <strong className="text-slate-100">Quality Control & Anomaly Detection:</strong> Flags rare events lying in extreme tail probabilities (e.g., &gt; 3σ).
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {tab === 'theorems' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <h2 className="text-base font-display font-semibold text-slate-100">
              Interactive Probability & Conditional Calculator
            </h2>
            <div>
              <label className="flex justify-between text-xs text-slate-300 mb-1">
                <span>P(A)</span>
                <span className="font-mono text-cyan-300">{pA.toFixed(2)}</span>
              </label>
              <input
                type="range"
                min={0.01}
                max={0.99}
                step={0.01}
                value={pA}
                onChange={(e) => setPA(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs text-slate-300 mb-1">
                <span>P(B)</span>
                <span className="font-mono text-cyan-300">{pB.toFixed(2)}</span>
              </label>
              <input
                type="range"
                min={0.01}
                max={0.99}
                step={0.01}
                value={pB}
                onChange={(e) => setPB(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={mutuallyExclusive}
                onChange={(e) => setMutuallyExclusive(e.target.checked)}
                className="rounded border-slate-700 accent-purple-500"
              />
              Events A and B are Mutually Exclusive (P(A ∩ B) = 0)
            </label>

            {!mutuallyExclusive && (
              <div>
                <label className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Joint P(A ∩ B) (capped at min(P(A), P(B)))</span>
                  <span className="font-mono text-purple-300">{effectiveIntersection.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={Number(Math.min(pA, pB).toFixed(2))}
                  step={0.01}
                  value={effectiveIntersection}
                  onChange={(e) => setPAandB(Number(e.target.value))}
                  className="w-full accent-purple-400"
                />
              </div>
            )}

            <div className="pt-2 border-t border-slate-800 text-xs text-slate-400">
              Independence Check: P(A) × P(B) ={' '}
              <span className="font-mono text-slate-200">{(pA * pB).toFixed(4)}</span> vs P(A ∩ B) ={' '}
              <span className="font-mono text-slate-200">{effectiveIntersection.toFixed(4)}</span> →{' '}
              <span className={isIndependent ? 'text-emerald-400' : 'text-amber-300'}>
                {isIndependent ? 'Approximately Independent' : 'Dependent Events'}
              </span>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <div className="text-xs text-slate-400">Addition Theorem</div>
              <div className="mt-1 font-mono text-sm text-cyan-300">
                P(A ∪ B) = P(A) + P(B) - P(A ∩ B)
              </div>
              <div className="mt-2 font-mono text-xs text-slate-300 tabular-nums">
                = {pA.toFixed(2)} + {pB.toFixed(2)} - {effectiveIntersection.toFixed(2)} ={' '}
                <span className="text-white font-semibold text-sm">{pUnion.toFixed(4)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <div className="text-xs text-slate-400">Conditional Probability</div>
              <div className="mt-1 font-mono text-sm text-purple-300">
                P(A | B) = P(A ∩ B) / P(B) &nbsp;|&nbsp; P(B | A) = P(A ∩ B) / P(A)
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs tabular-nums">
                <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                  <div className="text-slate-400">P(A | B)</div>
                  <div className="text-base text-slate-100 mt-1">
                    {effectiveIntersection.toFixed(2)} / {pB.toFixed(2)} = {pAgivenB.toFixed(4)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
                  <div className="text-slate-400">P(B | A)</div>
                  <div className="text-base text-slate-100 mt-1">
                    {effectiveIntersection.toFixed(2)} / {pA.toFixed(2)} = {pBgivenA.toFixed(4)}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <div className="text-xs text-slate-400">Multiplication Theorem</div>
              <div className="mt-1 font-mono text-sm text-blue-300">
                P(A ∩ B) = P(A) × P(B | A) = P(B) × P(A | B)
              </div>
              <div className="mt-2 font-mono text-xs text-slate-300 tabular-nums">
                Verification: {pA.toFixed(2)} × {pBgivenA.toFixed(4)} ={' '}
                <span className="text-white font-semibold">
                  {(pA * pBgivenA).toFixed(4)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'bayes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-100">
                Bayes&apos; Theorem Calculator
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 font-mono">
                P(H|E) = [P(E|H) · P(H)] / P(E)
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'medical', label: 'Medical Screening' },
                { id: 'spam', label: 'Email Spam Filter' },
                { id: 'fraud', label: 'Fraud Detection' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => applyBayesPreset(p.id)}
                  className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                    bayesScenario === p.id
                      ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300'
                      : 'border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div>
              <label className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Prior Probability P(H)</span>
                <span className="font-mono text-cyan-300">{(priorH * 100).toFixed(1)}%</span>
              </label>
              <input
                type="range"
                min={0.005}
                max={0.8}
                step={0.005}
                value={priorH}
                onChange={(e) => setPriorH(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Sensitivity / True Positive Rate P(E | H)</span>
                <span className="font-mono text-emerald-300">{(sensEH * 100).toFixed(1)}%</span>
              </label>
              <input
                type="range"
                min={0.05}
                max={0.995}
                step={0.005}
                value={sensEH}
                onChange={(e) => setSensEH(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs text-slate-300 mb-1">
                <span>False Positive Rate P(E | ¬H)</span>
                <span className="font-mono text-amber-300">{(fprENotH * 100).toFixed(1)}%</span>
              </label>
              <input
                type="range"
                min={0.005}
                max={0.5}
                step={0.005}
                value={fprENotH}
                onChange={(e) => setFprENotH(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5 text-xs space-y-1.5 font-mono tabular-nums">
              <div className="text-slate-400">Step-by-Step Derivation:</div>
              <div>1. P(¬H) = 1 - {priorH.toFixed(4)} = {bayesStats.pNotH.toFixed(4)}</div>
              <div>2. P(E∩H) = {sensEH.toFixed(3)} × {priorH.toFixed(4)} = {bayesStats.pEandH.toFixed(5)}</div>
              <div>3. P(E∩¬H) = {fprENotH.toFixed(3)} × {bayesStats.pNotH.toFixed(4)} = {bayesStats.pEandNotH.toFixed(5)}</div>
              <div>4. Total Evidence P(E) = {bayesStats.pE.toFixed(5)}</div>
              <div className="text-cyan-300 font-semibold pt-1">
                5. Posterior P(H|E) = {(bayesStats.posterior * 100).toFixed(2)}%
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
                <div className="text-xs text-slate-400">Prior P(H)</div>
                <div className="mt-1 text-xl font-mono font-semibold text-slate-100 tabular-nums">
                  {(priorH * 100).toFixed(2)}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
                <div className="text-xs text-slate-400">Bayes Factor (LR+)</div>
                <div className="mt-1 text-xl font-mono font-semibold text-purple-300 tabular-nums">
                  {bayesStats.likelihoodRatio.toFixed(2)}×
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-4">
                <div className="text-xs text-slate-400">Posterior P(H|E)</div>
                <div className="mt-1 text-xl font-mono font-semibold text-cyan-300 tabular-nums">
                  {(bayesStats.posterior * 100).toFixed(2)}%
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
                Belief Update Visualization (%)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bayesStats.chart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="stage" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#070B14',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="probability" name="Probability (%)" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'simulator' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1424] p-5">
            <div className="flex items-center gap-3">
              <Dices className="h-5 w-5 text-cyan-400" />
              <div>
                <h2 className="text-sm font-display font-semibold text-slate-100">
                  Law of Large Numbers · Coin & Die Simulator
                </h2>
                <p className="text-xs text-slate-400">{simData.summary}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={simType}
                onChange={(e) => setSimType(e.target.value as 'coin' | 'dice')}
                aria-label="Experiment type"
                className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-1.5 text-xs text-slate-200"
              >
                <option value="coin">Fair Coin Toss (p = 0.50)</option>
                <option value="dice">Fair 6-Sided Die (p = 1/6)</option>
              </select>
              <select
                value={simTrials}
                onChange={(e) => setSimTrials(Number(e.target.value))}
                aria-label="Number of trials"
                className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-1.5 text-xs text-slate-200"
              >
                <option value={50}>50 Trials</option>
                <option value={250}>250 Trials</option>
                <option value={1000}>1,000 Trials</option>
                <option value={5000}>5,000 Trials</option>
              </select>
              <button
                onClick={() => setSimSeed((s) => s + 1)}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-1.5 text-xs font-medium text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Run Simulation
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
                Outcome Frequency Distribution
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={simData.freqBars}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="outcome" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#070B14',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Observed Count" fill="#8B5CF6" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
              <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
                Empirical Convergence to Classical Probability
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={simData.convergence}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="trial" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis domain={[0, 1]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#070B14',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <ReferenceLine
                      y={simType === 'coin' ? 0.5 : 1 / 6}
                      stroke="#06B6D4"
                      strokeDasharray="4 4"
                    />
                    <Line
                      type="monotone"
                      dataKey="empirical"
                      name="Empirical P"
                      stroke="#3B82F6"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
