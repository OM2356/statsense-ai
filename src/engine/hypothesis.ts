import {
  chiSquareCDF,
  chiSquarePDF,
  chiSquarePPF,
  fCDF,
  fPDF,
  fPPF,
  normalCDF,
  normalPDF,
  normalPPF,
  studentTCDF,
  studentTPDF,
  studentTPPF,
} from './distributions';
import { mean, sampleStdDev, sampleVariance } from './stats';

export type TailType = 'two-sided' | 'greater' | 'less';

export interface AssumptionCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface DistributionCurvePoint {
  x: number;
  pdf: number;
  rejectPdf?: number | null;
}

export interface HypothesisTestResult {
  testId: string;
  testName: string;
  category: string;
  h0: string;
  h1: string;
  formula: string;
  assumptions: AssumptionCheck[];
  suitabilityWarning: string | null;
  calculationSteps: string[];
  statisticName: string;
  statisticValue: number;
  df: string | number | null;
  pValue: number;
  criticalValue: string;
  alpha: number;
  tail: TailType;
  rejectNull: boolean;
  decision: string;
  interpretation: string;
  confidenceInterval?: {
    level: number;
    lower: number;
    upper: number;
  };
  chartData: DistributionCurvePoint[];
  anovaTable?: {
    source: string;
    ss: number;
    df: number;
    ms: number;
    f: number | null;
    p: number | null;
  }[];
  postHoc?: {
    groupA: string;
    groupB: string;
    meanDiff: number;
    se: number;
    tStat: number;
    bonferroniP: number;
    significant: boolean;
  }[];
  chiSquareCells?: {
    row: string;
    col: string;
    observed: number;
    expected: number;
    contribution: number;
  }[];
}

function buildNormalCurve(
  stat: number,
  alpha: number,
  tail: TailType
): { points: DistributionCurvePoint[]; critText: string } {
  const zCritTwo = normalPPF(1 - alpha / 2);
  const zCritOne = normalPPF(1 - alpha);
  const bound = Math.max(4, Math.min(8, Math.abs(stat) + 1.2));
  const steps = 120;
  const points: DistributionCurvePoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const x = -bound + (2 * bound * i) / steps;
    const pdf = normalPDF(x, 0, 1);
    let inReject = false;
    if (tail === 'two-sided') inReject = Math.abs(x) >= zCritTwo;
    else if (tail === 'greater') inReject = x >= zCritOne;
    else inReject = x <= -zCritOne;

    points.push({
      x: Number(x.toFixed(3)),
      pdf: Number(pdf.toFixed(5)),
      rejectPdf: inReject ? Number(pdf.toFixed(5)) : null,
    });
  }

  const critText =
    tail === 'two-sided'
      ? `±${zCritTwo.toFixed(4)}`
      : tail === 'greater'
      ? `${zCritOne.toFixed(4)}`
      : `-${zCritOne.toFixed(4)}`;

  return { points, critText };
}

function buildTCurve(
  stat: number,
  df: number,
  alpha: number,
  tail: TailType
): { points: DistributionCurvePoint[]; critText: string } {
  const tCritTwo = studentTPPF(1 - alpha / 2, df);
  const tCritOne = studentTPPF(1 - alpha, df);
  const bound = Math.max(4.5, Math.min(10, Math.abs(stat) + 1.2));
  const steps = 120;
  const points: DistributionCurvePoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const x = -bound + (2 * bound * i) / steps;
    const pdf = studentTPDF(x, df);
    let inReject = false;
    if (tail === 'two-sided') inReject = Math.abs(x) >= tCritTwo;
    else if (tail === 'greater') inReject = x >= tCritOne;
    else inReject = x <= -tCritOne;

    points.push({
      x: Number(x.toFixed(3)),
      pdf: Number(pdf.toFixed(5)),
      rejectPdf: inReject ? Number(pdf.toFixed(5)) : null,
    });
  }

  const critText =
    tail === 'two-sided'
      ? `±${tCritTwo.toFixed(4)}`
      : tail === 'greater'
      ? `${tCritOne.toFixed(4)}`
      : `-${tCritOne.toFixed(4)}`;

  return { points, critText };
}

function buildChiSquareCurve(
  stat: number,
  df: number,
  alpha: number,
  tail: TailType = 'greater'
): { points: DistributionCurvePoint[]; critText: string } {
  const critUpper = chiSquarePPF(1 - alpha, df);
  const critLower = chiSquarePPF(alpha, df);
  const critTwoLow = chiSquarePPF(alpha / 2, df);
  const critTwoHigh = chiSquarePPF(1 - alpha / 2, df);

  const maxX = Math.max(df + 5 * Math.sqrt(2 * df), stat * 1.25, critTwoHigh * 1.2, 12);
  const steps = 120;
  const points: DistributionCurvePoint[] = [];

  for (let i = 1; i <= steps; i++) {
    const x = (maxX * i) / steps;
    const pdf = chiSquarePDF(x, df);
    let inReject = false;
    if (tail === 'greater') inReject = x >= critUpper;
    else if (tail === 'less') inReject = x <= critLower;
    else inReject = x <= critTwoLow || x >= critTwoHigh;

    points.push({
      x: Number(x.toFixed(3)),
      pdf: Number(pdf.toFixed(5)),
      rejectPdf: inReject ? Number(pdf.toFixed(5)) : null,
    });
  }

  const critText =
    tail === 'greater'
      ? `${critUpper.toFixed(4)}`
      : tail === 'less'
      ? `${critLower.toFixed(4)}`
      : `[${critTwoLow.toFixed(4)}, ${critTwoHigh.toFixed(4)}]`;

  return { points, critText };
}

function buildFCurve(
  stat: number,
  df1: number,
  df2: number,
  alpha: number,
  tail: TailType = 'greater'
): { points: DistributionCurvePoint[]; critText: string } {
  const critUpper = fPPF(1 - alpha, df1, df2);
  const critLower = fPPF(alpha, df1, df2);
  const critTwoLow = fPPF(alpha / 2, df1, df2);
  const critTwoHigh = fPPF(1 - alpha / 2, df1, df2);

  const maxX = Math.max(4, stat * 1.35, critTwoHigh * 1.2);
  const steps = 120;
  const points: DistributionCurvePoint[] = [];

  for (let i = 1; i <= steps; i++) {
    const x = (maxX * i) / steps;
    const pdf = fPDF(x, df1, df2);
    let inReject = false;
    if (tail === 'greater') inReject = x >= critUpper;
    else if (tail === 'less') inReject = x <= critLower;
    else inReject = x <= critTwoLow || x >= critTwoHigh;

    points.push({
      x: Number(x.toFixed(3)),
      pdf: Number(pdf.toFixed(5)),
      rejectPdf: inReject ? Number(pdf.toFixed(5)) : null,
    });
  }

  const critText =
    tail === 'greater'
      ? `${critUpper.toFixed(4)}`
      : tail === 'less'
      ? `${critLower.toFixed(4)}`
      : `[${critTwoLow.toFixed(4)}, ${critTwoHigh.toFixed(4)}]`;

  return { points, critText };
}

function pFromZ(z: number, tail: TailType): number {
  if (tail === 'two-sided') return 2 * (1 - normalCDF(Math.abs(z)));
  if (tail === 'greater') return 1 - normalCDF(z);
  return normalCDF(z);
}

function pFromT(t: number, df: number, tail: TailType): number {
  if (tail === 'two-sided') return 2 * (1 - studentTCDF(Math.abs(t), df));
  if (tail === 'greater') return 1 - studentTCDF(t, df);
  return studentTCDF(t, df);
}

function altSymbol(tail: TailType): string {
  return tail === 'two-sided' ? '≠' : tail === 'greater' ? '>' : '<';
}

// 1. Single Mean Z-Test
export function oneSampleZTest(params: {
  sampleMean: number;
  n: number;
  mu0: number;
  sigma: number;
  alpha: number;
  tail: TailType;
}): HypothesisTestResult {
  const { sampleMean, n, mu0, sigma, alpha, tail } = params;
  const se = sigma / Math.sqrt(n);
  const z = (sampleMean - mu0) / se;
  const pValue = pFromZ(z, tail);
  const rejectNull = pValue < alpha;
  const { points, critText } = buildNormalCurve(z, alpha, tail);
  const zMargin = normalPPF(1 - alpha / 2) * se;

  const assumptions: AssumptionCheck[] = [
    {
      label: 'Large Sample Size (n ≥ 30) or Normal Population',
      passed: n >= 30,
      detail: n >= 30 ? `n = ${n} ≥ 30 satisfies CLT.` : `n = ${n} < 30; consider a One-Sample t-test if σ is estimated or population normality is unverified.`,
    },
    {
      label: 'Known Population Standard Deviation (σ > 0)',
      passed: sigma > 0,
      detail: sigma > 0 ? `Known σ = ${sigma}` : 'σ must be positive.',
    },
  ];

  const suitabilityWarning =
    n < 30
      ? `Sample size n = ${n} is below 30. Unless the underlying population is strictly normal with known σ = ${sigma}, a One-Sample t-test is recommended.`
      : null;

  return {
    testId: 'one-sample-z',
    testName: 'Single Mean Z-Test',
    category: 'Large Sample Tests',
    h0: `μ = ${mu0}`,
    h1: `μ ${altSymbol(tail)} ${mu0}`,
    formula: 'Z = (x̄ - μ₀) / (σ / √n)',
    assumptions,
    suitabilityWarning,
    calculationSteps: [
      `Standard Error: SE = σ / √n = ${sigma} / √${n} = ${se.toFixed(6)}`,
      `Test Statistic: Z = (${sampleMean.toFixed(4)} - ${mu0}) / ${se.toFixed(6)} = ${z.toFixed(6)}`,
      `P-value (${tail}): p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 'Z',
    statisticValue: z,
    df: '∞ (Normal)',
    pValue,
    criticalValue: critText,
    alpha,
    tail,
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `At the ${(alpha * 100).toFixed(1)}% significance level, there is statistically significant evidence that the population mean differs from ${mu0} (x̄ = ${sampleMean.toFixed(4)}, Z = ${z.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `At the ${(alpha * 100).toFixed(1)}% significance level, there is insufficient evidence to conclude that the population mean ${altSymbol(tail)} ${mu0} (x̄ = ${sampleMean.toFixed(4)}, Z = ${z.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    confidenceInterval: {
      level: 1 - alpha,
      lower: sampleMean - zMargin,
      upper: sampleMean + zMargin,
    },
    chartData: points,
  };
}

// 2. Two-Sample Means Z-Test
export function twoSampleZTest(params: {
  mean1: number;
  n1: number;
  sigma1: number;
  mean2: number;
  n2: number;
  sigma2: number;
  alpha: number;
  tail: TailType;
}): HypothesisTestResult {
  const { mean1, n1, sigma1, mean2, n2, sigma2, alpha, tail } = params;
  const se = Math.sqrt((sigma1 * sigma1) / n1 + (sigma2 * sigma2) / n2);
  const z = (mean1 - mean2) / se;
  const pValue = pFromZ(z, tail);
  const rejectNull = pValue < alpha;
  const { points, critText } = buildNormalCurve(z, alpha, tail);
  const zMargin = normalPPF(1 - alpha / 2) * se;

  const assumptions: AssumptionCheck[] = [
    {
      label: 'Large Independent Samples (n₁ ≥ 30, n₂ ≥ 30)',
      passed: n1 >= 30 && n2 >= 30,
      detail: `n₁ = ${n1}, n₂ = ${n2}`,
    },
    {
      label: 'Known Population Variances (σ₁, σ₂ > 0)',
      passed: sigma1 > 0 && sigma2 > 0,
      detail: `σ₁ = ${sigma1}, σ₂ = ${sigma2}`,
    },
  ];

  const suitabilityWarning =
    n1 < 30 || n2 < 30
      ? `One or both sample sizes (n₁=${n1}, n₂=${n2}) are below 30. Prefer an Independent Two-Sample t-test when population variances are unknown or n < 30.`
      : null;

  return {
    testId: 'two-sample-z',
    testName: 'Difference Between Two Means Z-Test',
    category: 'Large Sample Tests',
    h0: 'μ₁ - μ₂ = 0',
    h1: `μ₁ - μ₂ ${altSymbol(tail)} 0`,
    formula: 'Z = (x̄₁ - x̄₂) / √(σ₁²/n₁ + σ₂²/n₂)',
    assumptions,
    suitabilityWarning,
    calculationSteps: [
      `Difference in Means: x̄₁ - x̄₂ = ${mean1.toFixed(4)} - ${mean2.toFixed(4)} = ${(mean1 - mean2).toFixed(4)}`,
      `Standard Error: SE = √(${sigma1}²/${n1} + ${sigma2}²/${n2}) = ${se.toFixed(6)}`,
      `Test Statistic: Z = ${(mean1 - mean2).toFixed(4)} / ${se.toFixed(6)} = ${z.toFixed(6)}`,
      `P-value (${tail}): p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 'Z',
    statisticValue: z,
    df: '∞ (Normal)',
    pValue,
    criticalValue: critText,
    alpha,
    tail,
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `There is a statistically significant difference between the two population means (Z = ${z.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `There is no statistically significant evidence of a difference between the two population means (Z = ${z.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    confidenceInterval: {
      level: 1 - alpha,
      lower: mean1 - mean2 - zMargin,
      upper: mean1 - mean2 + zMargin,
    },
    chartData: points,
  };
}

// 3. Single Proportion Z-Test
export function oneProportionZTest(params: {
  successes: number;
  n: number;
  p0: number;
  alpha: number;
  tail: TailType;
}): HypothesisTestResult {
  const { successes, n, p0, alpha, tail } = params;
  const pHat = successes / n;
  const se0 = Math.sqrt((p0 * (1 - p0)) / n);
  const z = (pHat - p0) / se0;
  const pValue = pFromZ(z, tail);
  const rejectNull = pValue < alpha;
  const { points, critText } = buildNormalCurve(z, alpha, tail);

  const np0 = n * p0;
  const nq0 = n * (1 - p0);
  const condPassed = np0 >= 5 && nq0 >= 5;
  const waldSe = Math.sqrt((pHat * (1 - pHat)) / n);
  const zMargin = normalPPF(1 - alpha / 2) * waldSe;

  return {
    testId: 'one-prop-z',
    testName: 'Single Proportion Z-Test',
    category: 'Large Sample Tests',
    h0: `p = ${p0}`,
    h1: `p ${altSymbol(tail)} ${p0}`,
    formula: 'Z = (p̂ - p₀) / √(p₀(1 - p₀) / n)',
    assumptions: [
      {
        label: 'Normal Approximation Condition (np₀ ≥ 5 and n(1-p₀) ≥ 5)',
        passed: condPassed,
        detail: `np₀ = ${np0.toFixed(1)}, n(1-p₀) = ${nq0.toFixed(1)}`,
      },
      {
        label: 'Independent Bernoulli Trials',
        passed: true,
        detail: `Observed ${successes} successes out of ${n} trials (p̂ = ${pHat.toFixed(4)}).`,
      },
    ],
    suitabilityWarning: condPassed
      ? null
      : `Normal approximation may be inaccurate because np₀ = ${np0.toFixed(1)} or n(1-p₀) = ${nq0.toFixed(1)} is < 5. Consider an exact binomial test.`,
    calculationSteps: [
      `Sample Proportion: p̂ = ${successes} / ${n} = ${pHat.toFixed(6)}`,
      `Null Standard Error: SE₀ = √(${p0} × ${(1 - p0).toFixed(4)} / ${n}) = ${se0.toFixed(6)}`,
      `Test Statistic: Z = (${pHat.toFixed(6)} - ${p0}) / ${se0.toFixed(6)} = ${z.toFixed(6)}`,
      `P-value (${tail}): p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 'Z',
    statisticValue: z,
    df: '∞ (Normal)',
    pValue,
    criticalValue: critText,
    alpha,
    tail,
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `The observed proportion (${(pHat * 100).toFixed(2)}%) differs significantly from the hypothesized proportion ${(p0 * 100).toFixed(2)}% (Z = ${z.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `The observed proportion (${(pHat * 100).toFixed(2)}%) does not differ significantly from ${(p0 * 100).toFixed(2)}% (Z = ${z.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    confidenceInterval: {
      level: 1 - alpha,
      lower: Math.max(0, pHat - zMargin),
      upper: Math.min(1, pHat + zMargin),
    },
    chartData: points,
  };
}

// 4. Two Proportions Z-Test
export function twoProportionZTest(params: {
  x1: number;
  n1: number;
  x2: number;
  n2: number;
  alpha: number;
  tail: TailType;
}): HypothesisTestResult {
  const { x1, n1, x2, n2, alpha, tail } = params;
  const p1 = x1 / n1;
  const p2 = x2 / n2;
  const pPool = (x1 + x2) / (n1 + n2);
  const sePool = Math.sqrt(pPool * (1 - pPool) * (1 / n1 + 1 / n2));
  const z = sePool > 0 ? (p1 - p2) / sePool : 0;
  const pValue = pFromZ(z, tail);
  const rejectNull = pValue < alpha;
  const { points, critText } = buildNormalCurve(z, alpha, tail);

  const seUnpooled = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2);
  const zMargin = normalPPF(1 - alpha / 2) * seUnpooled;
  const condPassed = x1 >= 5 && n1 - x1 >= 5 && x2 >= 5 && n2 - x2 >= 5;

  return {
    testId: 'two-prop-z',
    testName: 'Difference Between Two Proportions Z-Test',
    category: 'Large Sample Tests',
    h0: 'p₁ - p₂ = 0',
    h1: `p₁ - p₂ ${altSymbol(tail)} 0`,
    formula: 'Z = (p̂₁ - p̂₂) / √(p̂(1 - p̂)(1/n₁ + 1/n₂))',
    assumptions: [
      {
        label: 'At least 5 successes & 5 failures in each sample',
        passed: condPassed,
        detail: `Sample 1: ${x1}/${n1 - x1}, Sample 2: ${x2}/${n2 - x2}`,
      },
      {
        label: 'Pooled Proportion Valid (0 < p̂ < 1)',
        passed: pPool > 0 && pPool < 1,
        detail: `Pooled p̂ = ${pPool.toFixed(4)}`,
      },
    ],
    suitabilityWarning: condPassed
      ? null
      : 'Expected or observed counts below 5 in at least one cell; Fisher’s exact test is preferable for sparse counts.',
    calculationSteps: [
      `Sample Proportions: p̂₁ = ${p1.toFixed(5)}, p̂₂ = ${p2.toFixed(5)}`,
      `Pooled Proportion: p̂ = (${x1} + ${x2}) / (${n1} + ${n2}) = ${pPool.toFixed(5)}`,
      `Pooled SE: SE = √(${pPool.toFixed(4)} × ${(1 - pPool).toFixed(4)} × (1/${n1} + 1/${n2})) = ${sePool.toFixed(6)}`,
      `Test Statistic: Z = (${p1.toFixed(5)} - ${p2.toFixed(5)}) / ${sePool.toFixed(6)} = ${z.toFixed(6)}`,
      `P-value (${tail}): p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 'Z',
    statisticValue: z,
    df: '∞ (Normal)',
    pValue,
    criticalValue: critText,
    alpha,
    tail,
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `There is a statistically significant difference between the two proportions (${(p1 * 100).toFixed(2)}% vs ${(p2 * 100).toFixed(2)}%, Z = ${z.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `There is insufficient evidence of a difference between the two proportions (${(p1 * 100).toFixed(2)}% vs ${(p2 * 100).toFixed(2)}%, Z = ${z.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    confidenceInterval: {
      level: 1 - alpha,
      lower: p1 - p2 - zMargin,
      upper: p1 - p2 + zMargin,
    },
    chartData: points,
  };
}

// 5. One-Sample t-Test
export function oneSampleTTest(params: {
  values?: number[];
  summary?: { mean: number; stdDev: number; n: number };
  mu0: number;
  alpha: number;
  tail: TailType;
}): HypothesisTestResult {
  const { values, summary, mu0, alpha, tail } = params;
  const n = values ? values.length : summary!.n;
  const xBar = values ? mean(values) : summary!.mean;
  const s = values ? sampleStdDev(values) : summary!.stdDev;
  const df = n - 1;
  const se = s / Math.sqrt(n);
  const t = se > 0 ? (xBar - mu0) / se : 0;
  const pValue = pFromT(t, df, tail);
  const rejectNull = pValue < alpha;
  const { points, critText } = buildTCurve(t, df, alpha, tail);
  const tMargin = studentTPPF(1 - alpha / 2, df) * se;

  return {
    testId: 'one-sample-t',
    testName: 'One-Sample t-Test',
    category: 'Small Sample Tests',
    h0: `μ = ${mu0}`,
    h1: `μ ${altSymbol(tail)} ${mu0}`,
    formula: 't = (x̄ - μ₀) / (s / √n),  df = n - 1',
    assumptions: [
      {
        label: 'Sample size n ≥ 2 & Unknown σ',
        passed: n >= 2 && s > 0,
        detail: `n = ${n}, df = ${df}, sample std dev s = ${s.toFixed(4)}`,
      },
      {
        label: 'Approximate Normality (or n ≥ 30)',
        passed: n >= 15,
        detail: n >= 30 ? 'Large sample protects against non-normality.' : 'For small n < 15, verify data has no extreme outliers or heavy skew.',
      },
    ],
    suitabilityWarning:
      s === 0
        ? 'Sample standard deviation is 0 (all observations are identical); t-statistic is undefined.'
        : n < 5
        ? 'Very small sample size (n < 5) reduces statistical power and sensitivity to non-normality.'
        : null,
    calculationSteps: [
      `Sample Mean: x̄ = ${xBar.toFixed(5)}, Sample SD: s = ${s.toFixed(5)}, n = ${n}`,
      `Degrees of Freedom: df = n - 1 = ${df}`,
      `Standard Error: SE = s / √n = ${s.toFixed(5)} / √${n} = ${se.toFixed(6)}`,
      `Test Statistic: t = (${xBar.toFixed(5)} - ${mu0}) / ${se.toFixed(6)} = ${t.toFixed(6)}`,
      `P-value (${tail}): p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 't',
    statisticValue: t,
    df,
    pValue,
    criticalValue: critText,
    alpha,
    tail,
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `The sample mean (x̄ = ${xBar.toFixed(4)}) provides statistically significant evidence that the true population mean ${altSymbol(tail)} ${mu0} (t(${df}) = ${t.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `The sample mean (x̄ = ${xBar.toFixed(4)}) does not provide sufficient evidence to reject H₀: μ = ${mu0} (t(${df}) = ${t.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    confidenceInterval: {
      level: 1 - alpha,
      lower: xBar - tMargin,
      upper: xBar + tMargin,
    },
    chartData: points,
  };
}

// 6. Independent Two-Sample t-Test (Student's Pooled or Welch's)
export function twoSampleTTest(params: {
  mean1: number;
  sd1: number;
  n1: number;
  mean2: number;
  sd2: number;
  n2: number;
  equalVar: boolean;
  alpha: number;
  tail: TailType;
}): HypothesisTestResult {
  const { mean1, sd1, n1, mean2, sd2, n2, equalVar, alpha, tail } = params;
  const v1 = sd1 * sd1;
  const v2 = sd2 * sd2;

  // Variance ratio diagnostic
  const fRatio = v1 >= v2 ? v1 / Math.max(v2, 1e-12) : v2 / Math.max(v1, 1e-12);
  const fDf1 = v1 >= v2 ? n1 - 1 : n2 - 1;
  const fDf2 = v1 >= v2 ? n2 - 1 : n1 - 1;
  const fPVal = 2 * Math.min(fCDF(fRatio, fDf1, fDf2), 1 - fCDF(fRatio, fDf1, fDf2));

  let se: number;
  let df: number;
  let formula: string;
  let extraStep: string;

  if (equalVar) {
    const sp2 = ((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2);
    se = Math.sqrt(sp2 * (1 / n1 + 1 / n2));
    df = n1 + n2 - 2;
    formula = "t = (x̄₁ - x̄₂) / (sₚ√(1/n₁ + 1/n₂)),  df = n₁ + n₂ - 2";
    extraStep = `Pooled Variance: sₚ² = ((${n1}-1)${v1.toFixed(4)} + (${n2}-1)${v2.toFixed(4)}) / ${df} = ${sp2.toFixed(5)}`;
  } else {
    const a = v1 / n1;
    const b = v2 / n2;
    se = Math.sqrt(a + b);
    df = Math.pow(a + b, 2) / (Math.pow(a, 2) / (n1 - 1) + Math.pow(b, 2) / (n2 - 1));
    formula = "Welch's t = (x̄₁ - x̄₂) / √(s₁²/n₁ + s₂²/n₂)";
    extraStep = `Welch-Satterthwaite df = ${df.toFixed(2)}`;
  }

  const t = se > 0 ? (mean1 - mean2) / se : 0;
  const pValue = pFromT(t, df, tail);
  const rejectNull = pValue < alpha;
  const { points, critText } = buildTCurve(t, df, alpha, tail);
  const tMargin = studentTPPF(1 - alpha / 2, df) * se;

  const varEqualPassed = !equalVar || fPVal >= 0.05;

  return {
    testId: 'two-sample-t',
    testName: equalVar ? "Independent Two-Sample t-Test (Student's Pooled)" : "Independent Two-Sample t-Test (Welch's)",
    category: 'Small Sample Tests',
    h0: 'μ₁ - μ₂ = 0',
    h1: `μ₁ - μ₂ ${altSymbol(tail)} 0`,
    formula,
    assumptions: [
      {
        label: 'Independent Groups & Continuous Scale',
        passed: n1 >= 2 && n2 >= 2,
        detail: `n₁ = ${n1}, n₂ = ${n2}`,
      },
      {
        label: equalVar ? 'Homogeneity of Variances (F-test p ≥ 0.05)' : "Welch's Correction Active",
        passed: varEqualPassed,
        detail: `Variance F-ratio = ${fRatio.toFixed(3)} (p = ${fPVal.toFixed(4)})`,
      },
    ],
    suitabilityWarning:
      equalVar && fPVal < 0.05
        ? `Levene/F-test indicates unequal variances (F = ${fRatio.toFixed(2)}, p = ${fPVal.toFixed(4)} < 0.05). Switch to Welch's t-test for more reliable p-values.`
        : null,
    calculationSteps: [
      `Group 1: x̄₁ = ${mean1.toFixed(4)}, s₁ = ${sd1.toFixed(4)}, n₁ = ${n1}`,
      `Group 2: x̄₂ = ${mean2.toFixed(4)}, s₂ = ${sd2.toFixed(4)}, n₂ = ${n2}`,
      extraStep,
      `Standard Error: SE = ${se.toFixed(6)}, df = ${Number.isInteger(df) ? df : df.toFixed(2)}`,
      `Test Statistic: t = ${(mean1 - mean2).toFixed(4)} / ${se.toFixed(6)} = ${t.toFixed(6)}`,
      `P-value (${tail}): p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 't',
    statisticValue: t,
    df: Number.isInteger(df) ? df : Number(df.toFixed(2)),
    pValue,
    criticalValue: critText,
    alpha,
    tail,
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `Group 1 (x̄₁ = ${mean1.toFixed(3)}) and Group 2 (x̄₂ = ${mean2.toFixed(3)}) differ significantly (t(${Number(df.toFixed(1))}) = ${t.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `There is no statistically significant difference between Group 1 and Group 2 means (t(${Number(df.toFixed(1))}) = ${t.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    confidenceInterval: {
      level: 1 - alpha,
      lower: mean1 - mean2 - tMargin,
      upper: mean1 - mean2 + tMargin,
    },
    chartData: points,
  };
}

// 7. Paired t-Test
export function pairedTTest(params: {
  before: number[];
  after: number[];
  alpha: number;
  tail: TailType;
}): HypothesisTestResult {
  const { before, after, alpha, tail } = params;
  const n = Math.min(before.length, after.length);
  const diffs = Array.from({ length: n }, (_, i) => after[i] - before[i]);
  const dBar = mean(diffs);
  const sd = sampleStdDev(diffs);
  const df = n - 1;
  const se = sd / Math.sqrt(n);
  const t = se > 0 ? dBar / se : 0;
  const pValue = pFromT(t, df, tail);
  const rejectNull = pValue < alpha;
  const { points, critText } = buildTCurve(t, df, alpha, tail);
  const tMargin = studentTPPF(1 - alpha / 2, df) * se;

  return {
    testId: 'paired-t',
    testName: 'Paired Samples t-Test',
    category: 'Small Sample Tests',
    h0: 'μ_d = 0 (No mean change between paired observations)',
    h1: `μ_d ${altSymbol(tail)} 0`,
    formula: 't = d̄ / (s_d / √n),  d_i = After_i - Before_i,  df = n - 1',
    assumptions: [
      {
        label: 'Matched Pairs of Equal Length (n ≥ 2)',
        passed: before.length === after.length && n >= 2,
        detail: `n = ${n} paired observations`,
      },
      {
        label: 'Non-zero Difference Variance',
        passed: sd > 0,
        detail: `s_d = ${sd.toFixed(4)}`,
      },
    ],
    suitabilityWarning:
      before.length !== after.length
        ? `Input arrays had unequal lengths (${before.length} vs ${after.length}); truncated to ${n} matched pairs.`
        : sd === 0
        ? 'All paired differences are identical (s_d = 0); t-statistic cannot be computed.'
        : null,
    calculationSteps: [
      `Paired Differences (After - Before): n = ${n}`,
      `Mean Difference: d̄ = ${dBar.toFixed(5)}, SD of Differences: s_d = ${sd.toFixed(5)}`,
      `Standard Error: SE = ${sd.toFixed(5)} / √${n} = ${se.toFixed(6)}`,
      `Test Statistic: t = ${dBar.toFixed(5)} / ${se.toFixed(6)} = ${t.toFixed(6)} (df = ${df})`,
      `P-value (${tail}): p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 't',
    statisticValue: t,
    df,
    pValue,
    criticalValue: critText,
    alpha,
    tail,
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `There is a statistically significant paired mean shift of d̄ = ${dBar.toFixed(4)} (t(${df}) = ${t.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `There is no statistically significant paired difference (d̄ = ${dBar.toFixed(4)}, t(${df}) = ${t.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    confidenceInterval: {
      level: 1 - alpha,
      lower: dBar - tMargin,
      upper: dBar + tMargin,
    },
    chartData: points,
  };
}

// 8. F-Test for Equality of Two Population Variances
export function fTestTwoVariances(params: {
  var1: number;
  n1: number;
  var2: number;
  n2: number;
  alpha: number;
  tail: TailType;
}): HypothesisTestResult {
  const { var1, n1, var2, n2, alpha, tail } = params;
  const df1 = n1 - 1;
  const df2 = n2 - 1;
  const f = var1 / var2;
  const cdfVal = fCDF(f, df1, df2);
  let pValue: number;
  if (tail === 'greater') pValue = 1 - cdfVal;
  else if (tail === 'less') pValue = cdfVal;
  else pValue = 2 * Math.min(cdfVal, 1 - cdfVal);

  const rejectNull = pValue < alpha;
  const { points, critText } = buildFCurve(f, df1, df2, alpha, tail);

  return {
    testId: 'f-test-variances',
    testName: 'F-Test for Equality of Two Population Variances',
    category: 'Small Sample Tests',
    h0: 'σ₁² = σ₂² (Variance ratio = 1)',
    h1: tail === 'two-sided' ? 'σ₁² ≠ σ₂²' : tail === 'greater' ? 'σ₁² > σ₂²' : 'σ₁² < σ₂²',
    formula: 'F = s₁² / s₂²,  df₁ = n₁ - 1,  df₂ = n₂ - 1',
    assumptions: [
      {
        label: 'Independent Normally Distributed Populations',
        passed: n1 >= 2 && n2 >= 2 && var1 > 0 && var2 > 0,
        detail: 'F-test is sensitive to departures from normality.',
      },
    ],
    suitabilityWarning:
      'Note: The classical F-test assumes both populations are normally distributed; extreme skewness can inflate false positives.',
    calculationSteps: [
      `Sample Variances: s₁² = ${var1.toFixed(5)} (df₁ = ${df1}), s₂² = ${var2.toFixed(5)} (df₂ = ${df2})`,
      `Test Statistic: F = ${var1.toFixed(5)} / ${var2.toFixed(5)} = ${f.toFixed(6)}`,
      `P-value (${tail}): p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 'F',
    statisticValue: f,
    df: `(${df1}, ${df2})`,
    pValue,
    criticalValue: critText,
    alpha,
    tail,
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `The two population variances differ significantly (F(${df1}, ${df2}) = ${f.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `There is insufficient evidence to reject equality of variances (F(${df1}, ${df2}) = ${f.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    chartData: points,
  };
}

// 9. Chi-Square Test for Single Variance
export function chiSquareSingleVarianceTest(params: {
  sampleVar: number;
  n: number;
  sigma0Sq: number;
  alpha: number;
  tail: TailType;
}): HypothesisTestResult {
  const { sampleVar, n, sigma0Sq, alpha, tail } = params;
  const df = n - 1;
  const chi2 = (df * sampleVar) / sigma0Sq;
  const cdfVal = chiSquareCDF(chi2, df);
  let pValue: number;
  if (tail === 'greater') pValue = 1 - cdfVal;
  else if (tail === 'less') pValue = cdfVal;
  else pValue = 2 * Math.min(cdfVal, 1 - cdfVal);

  const rejectNull = pValue < alpha;
  const { points, critText } = buildChiSquareCurve(chi2, df, alpha, tail);

  return {
    testId: 'chi2-single-var',
    testName: 'Chi-Square Test for Single Population Variance',
    category: 'Chi-Square Tests',
    h0: `σ² = ${sigma0Sq}`,
    h1: `σ² ${altSymbol(tail)} ${sigma0Sq}`,
    formula: 'χ² = (n - 1)s² / σ₀²,  df = n - 1',
    assumptions: [
      {
        label: 'Normal Population & Positive Hypothesized Variance',
        passed: n >= 2 && sigma0Sq > 0,
        detail: `n = ${n}, df = ${df}, σ₀² = ${sigma0Sq}`,
      },
    ],
    suitabilityWarning:
      n < 10 ? 'Small sample size makes the chi-square variance test sensitive to non-normality.' : null,
    calculationSteps: [
      `Degrees of Freedom: df = ${n} - 1 = ${df}`,
      `Test Statistic: χ² = (${df} × ${sampleVar.toFixed(5)}) / ${sigma0Sq} = ${chi2.toFixed(6)}`,
      `P-value (${tail}): p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 'χ²',
    statisticValue: chi2,
    df,
    pValue,
    criticalValue: critText,
    alpha,
    tail,
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `The sample variance (s² = ${sampleVar.toFixed(4)}) differs significantly from σ₀² = ${sigma0Sq} (χ²(${df}) = ${chi2.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `There is insufficient evidence that the population variance differs from ${sigma0Sq} (χ²(${df}) = ${chi2.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    chartData: points,
  };
}

// 10. Chi-Square Goodness-of-Fit
export function chiSquareGoodnessOfFitTest(params: {
  observed: number[];
  expected: number[];
  labels: string[];
  alpha: number;
}): HypothesisTestResult {
  const { observed, expected, labels, alpha } = params;
  const k = observed.length;
  const df = k - 1;
  let chi2 = 0;
  const cells: NonNullable<HypothesisTestResult['chiSquareCells']> = [];
  let lowExpectedCount = 0;

  for (let i = 0; i < k; i++) {
    const o = observed[i];
    const e = expected[i];
    if (e < 5) lowExpectedCount++;
    const contrib = ((o - e) * (o - e)) / e;
    chi2 += contrib;
    cells.push({
      row: labels[i] ?? `Category ${i + 1}`,
      col: 'Count',
      observed: o,
      expected: Number(e.toFixed(2)),
      contribution: Number(contrib.toFixed(4)),
    });
  }

  const pValue = 1 - chiSquareCDF(chi2, df);
  const rejectNull = pValue < alpha;
  const { points, critText } = buildChiSquareCurve(chi2, df, alpha, 'greater');

  return {
    testId: 'chi2-gof',
    testName: 'Chi-Square Goodness-of-Fit Test',
    category: 'Chi-Square Tests',
    h0: 'Observed frequencies follow the expected theoretical distribution',
    h1: 'Observed frequencies deviate significantly from the expected distribution',
    formula: 'χ² = Σ (O_i - E_i)² / E_i,  df = k - 1',
    assumptions: [
      {
        label: 'Expected Frequency ≥ 5 in at least 80% of categories',
        passed: lowExpectedCount === 0,
        detail:
          lowExpectedCount === 0
            ? 'All expected counts are ≥ 5.'
            : `${lowExpectedCount} of ${k} categories have expected count < 5.`,
      },
    ],
    suitabilityWarning:
      lowExpectedCount > 0
        ? `${lowExpectedCount} expected frequencies are < 5. Consider merging sparse categories so the chi-square approximation remains valid.`
        : null,
    calculationSteps: [
      `Number of categories k = ${k}, df = k - 1 = ${df}`,
      `Sum of contributions Σ (O - E)² / E = ${chi2.toFixed(6)}`,
      `Upper-tail P-value: p = P(χ²_${df} ≥ ${chi2.toFixed(4)}) = ${pValue.toFixed(6)}`,
    ],
    statisticName: 'χ²',
    statisticValue: chi2,
    df,
    pValue,
    criticalValue: critText,
    alpha,
    tail: 'greater',
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `The observed category counts differ significantly from the expected distribution (χ²(${df}) = ${chi2.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `The observed category counts are consistent with the hypothesized distribution (χ²(${df}) = ${chi2.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    chartData: points,
    chiSquareCells: cells,
  };
}

// 11. Chi-Square Test of Independence / Homogeneity / Equality of Proportions
export function chiSquareContingencyTest(params: {
  table: number[][];
  rowLabels: string[];
  colLabels: string[];
  variant: 'independence' | 'homogeneity' | 'equality-proportions';
  alpha: number;
}): HypothesisTestResult {
  const { table, rowLabels, colLabels, variant, alpha } = params;
  const r = table.length;
  const c = table[0]?.length ?? 0;
  const rowTotals = table.map((row) => row.reduce((a, b) => a + b, 0));
  const colTotals = Array.from({ length: c }, (_, j) => table.reduce((a, row) => a + row[j], 0));
  const grandTotal = rowTotals.reduce((a, b) => a + b, 0);

  let chi2 = 0;
  let lowExpected = 0;
  const cells: NonNullable<HypothesisTestResult['chiSquareCells']> = [];

  for (let i = 0; i < r; i++) {
    for (let j = 0; j < c; j++) {
      const o = table[i][j];
      const e = (rowTotals[i] * colTotals[j]) / grandTotal;
      if (e < 5) lowExpected++;
      const contrib = e > 0 ? ((o - e) * (o - e)) / e : 0;
      chi2 += contrib;
      cells.push({
        row: rowLabels[i] ?? `R${i + 1}`,
        col: colLabels[j] ?? `C${j + 1}`,
        observed: o,
        expected: Number(e.toFixed(2)),
        contribution: Number(contrib.toFixed(4)),
      });
    }
  }

  const df = (r - 1) * (c - 1);
  const pValue = 1 - chiSquareCDF(chi2, df);
  const rejectNull = pValue < alpha;
  const { points, critText } = buildChiSquareCurve(chi2, df, alpha, 'greater');

  const titleMap = {
    independence: 'Chi-Square Test of Independence',
    homogeneity: 'Chi-Square Test of Homogeneity of Proportions',
    'equality-proportions': 'Chi-Square Test for Equality of Proportions',
  };
  const h0Map = {
    independence: 'Row and column attributes are statistically independent',
    homogeneity: 'All populations share identical category proportions',
    'equality-proportions': 'Population proportions are equal across all groups (p₁ = p₂ = ... = p_k)',
  };
  const h1Map = {
    independence: 'Row and column attributes are associated (not independent)',
    homogeneity: 'At least one population has a different distribution of proportions',
    'equality-proportions': 'At least one group proportion differs from the others',
  };

  return {
    testId: `chi2-${variant}`,
    testName: titleMap[variant],
    category: 'Chi-Square Tests',
    h0: h0Map[variant],
    h1: h1Map[variant],
    formula: 'χ² = Σ Σ (O_ij - E_ij)² / E_ij,  E_ij = (R_i × C_j) / N,  df = (r - 1)(c - 1)',
    assumptions: [
      {
        label: 'Expected Cell Counts ≥ 5',
        passed: lowExpected === 0,
        detail:
          lowExpected === 0
            ? 'All contingency cells have E_ij ≥ 5.'
            : `${lowExpected} of ${r * c} cells have E_ij < 5.`,
      },
    ],
    suitabilityWarning:
      lowExpected > 0
        ? `${lowExpected} cells have expected count < 5. Chi-square p-values may be distorted for sparse tables.`
        : null,
    calculationSteps: [
      `Contingency Table Dimensions: ${r} rows × ${c} columns, Grand Total N = ${grandTotal}`,
      `Degrees of Freedom: df = (${r} - 1)(${c} - 1) = ${df}`,
      `Chi-Square Statistic: χ² = ${chi2.toFixed(6)}`,
      `Upper-tail P-value: p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 'χ²',
    statisticValue: chi2,
    df,
    pValue,
    criticalValue: critText,
    alpha,
    tail: 'greater',
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `Significant association/difference detected across groups (χ²(${df}) = ${chi2.toFixed(3)}, p = ${pValue.toFixed(5)}).`
      : `No statistically significant difference or association found (χ²(${df}) = ${chi2.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    chartData: points,
    chiSquareCells: cells,
  };
}

// 12. One-Way ANOVA with Post-Hoc Comparisons (Bonferroni)
export function oneWayAnovaTest(params: {
  groups: { name: string; values: number[] }[];
  alpha: number;
}): HypothesisTestResult {
  const { groups, alpha } = params;
  const k = groups.length;
  const allVals = groups.flatMap((g) => g.values);
  const N = allVals.length;
  const grandMean = mean(allVals);

  let ssBetween = 0;
  let ssWithin = 0;

  const groupStats = groups.map((g) => {
    const m = mean(g.values);
    const v = g.values.length > 1 ? sampleVariance(g.values) : 0;
    ssBetween += g.values.length * Math.pow(m - grandMean, 2);
    for (const x of g.values) {
      ssWithin += Math.pow(x - m, 2);
    }
    return { name: g.name, n: g.values.length, mean: m, var: v };
  });

  const ssTotal = ssBetween + ssWithin;
  const dfBetween = k - 1;
  const dfWithin = N - k;
  const dfTotal = N - 1;
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const fStat = msWithin > 0 ? msBetween / msWithin : 0;
  const pValue = 1 - fCDF(fStat, dfBetween, dfWithin);
  const rejectNull = pValue < alpha;
  const { points, critText } = buildFCurve(fStat, dfBetween, dfWithin, alpha, 'greater');

  const vars = groupStats.map((g) => g.var).filter((v) => v > 0);
  const maxVarRatio = vars.length >= 2 ? Math.max(...vars) / Math.min(...vars) : 1;

  // Post-hoc pairwise Bonferroni tests
  const numPairs = (k * (k - 1)) / 2;
  const postHoc: NonNullable<HypothesisTestResult['postHoc']> = [];
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      const gA = groupStats[i];
      const gB = groupStats[j];
      const diff = gA.mean - gB.mean;
      const se = Math.sqrt(msWithin * (1 / gA.n + 1 / gB.n));
      const tStat = se > 0 ? diff / se : 0;
      const rawP = 2 * (1 - studentTCDF(Math.abs(tStat), dfWithin));
      const bonfP = Math.min(1, rawP * numPairs);
      postHoc.push({
        groupA: gA.name,
        groupB: gB.name,
        meanDiff: diff,
        se,
        tStat,
        bonferroniP: bonfP,
        significant: bonfP < alpha,
      });
    }
  }

  const etaSquared = ssTotal > 0 ? ssBetween / ssTotal : 0;

  return {
    testId: 'one-way-anova',
    testName: 'One-Way Analysis of Variance (ANOVA)',
    category: 'Analysis of Variance',
    h0: `μ₁ = μ₂ = ... = μ_${k} (All ${k} group means are equal)`,
    h1: 'At least one group mean differs significantly from the others',
    formula: 'F = MS_between / MS_within = (SS_between / (k - 1)) / (SS_within / (N - k))',
    assumptions: [
      {
        label: 'At least 2 groups & total N > k',
        passed: k >= 2 && N > k,
        detail: `k = ${k} groups, Total N = ${N}`,
      },
      {
        label: 'Homogeneity of Variance (Max/Min Variance Ratio ≤ 4)',
        passed: maxVarRatio <= 4,
        detail: `Max/Min group variance ratio = ${maxVarRatio.toFixed(2)}`,
      },
    ],
    suitabilityWarning:
      maxVarRatio > 4
        ? `Group variance ratio is ${maxVarRatio.toFixed(2)} (> 4), indicating potential heteroscedasticity. Interpret F-test cautiously.`
        : null,
    calculationSteps: [
      `Grand Mean = ${grandMean.toFixed(4)} across N = ${N} observations in k = ${k} groups`,
      `SS_between = ${ssBetween.toFixed(4)} (df = ${dfBetween}, MS_between = ${msBetween.toFixed(4)})`,
      `SS_within = ${ssWithin.toFixed(4)} (df = ${dfWithin}, MS_within = ${msWithin.toFixed(4)})`,
      `F-Statistic = ${msBetween.toFixed(4)} / ${msWithin.toFixed(4)} = ${fStat.toFixed(5)}`,
      `Effect Size η² = SS_between / SS_total = ${etaSquared.toFixed(4)}`,
      `P-value: p = ${pValue.toFixed(6)}`,
    ],
    statisticName: 'F',
    statisticValue: fStat,
    df: `(${dfBetween}, ${dfWithin})`,
    pValue,
    criticalValue: critText,
    alpha,
    tail: 'greater',
    rejectNull,
    decision: rejectNull
      ? `Reject H₀ (p = ${pValue.toFixed(5)} < α = ${alpha})`
      : `Fail to reject H₀ (p = ${pValue.toFixed(5)} ≥ α = ${alpha})`,
    interpretation: rejectNull
      ? `Significant differences exist among the ${k} group means (F(${dfBetween}, ${dfWithin}) = ${fStat.toFixed(3)}, p = ${pValue.toFixed(5)}, η² = ${etaSquared.toFixed(3)}). Review the Bonferroni post-hoc table to identify which specific pairs differ.`
      : `No statistically significant difference was found among the ${k} group means (F(${dfBetween}, ${dfWithin}) = ${fStat.toFixed(3)}, p = ${pValue.toFixed(5)}).`,
    chartData: points,
    anovaTable: [
      { source: 'Between Groups', ss: ssBetween, df: dfBetween, ms: msBetween, f: fStat, p: pValue },
      { source: 'Within Groups (Error)', ss: ssWithin, df: dfWithin, ms: msWithin, f: null, p: null },
      { source: 'Total', ss: ssTotal, df: dfTotal, ms: ssTotal / dfTotal, f: null, p: null },
    ],
    postHoc,
  };
}

// 13. Central Limit Theorem Simulator
export function simulateCLT(params: {
  populationType: 'uniform' | 'exponential' | 'bimodal' | 'skewed' | 'custom';
  sampleSize: number;
  numSamples: number;
  seed: number;
  customPopulation?: number[];
}): {
  populationHistogram: { bin: string; count: number }[];
  samplingHistogram: { bin: string; count: number; normalPdf: number }[];
  popMean: number;
  popStd: number;
  theoreticalSE: number;
  empiricalMean: number;
  empiricalSE: number;
} {
  const { populationType, sampleSize, numSamples, seed, customPopulation } = params;

  // Mulberry32 deterministic PRNG
  let a = seed >>> 0;
  const rand = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  let pop: number[] = [];
  if (populationType === 'custom' && customPopulation && customPopulation.length >= 10) {
    pop = customPopulation;
  } else {
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const u = Math.max(1e-9, rand());
      if (populationType === 'uniform') {
        pop.push(u * 100);
      } else if (populationType === 'exponential') {
        pop.push(-Math.log(1 - u) * 20);
      } else if (populationType === 'bimodal') {
        const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
        pop.push(rand() < 0.5 ? 30 + z * 6 : 70 + z * 6);
      } else {
        // Right-skewed log-normal-like
        const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
        pop.push(Math.exp(2.8 + 0.65 * z));
      }
    }
  }

  const popMean = mean(pop);
  const popStd = sampleStdDev(pop);
  const theoreticalSE = popStd / Math.sqrt(sampleSize);

  const sampleMeans: number[] = [];
  for (let s = 0; s < numSamples; s++) {
    let sum = 0;
    for (let k = 0; k < sampleSize; k++) {
      const idx = Math.floor(rand() * pop.length);
      sum += pop[idx];
    }
    sampleMeans.push(sum / sampleSize);
  }

  const empiricalMean = mean(sampleMeans);
  const empiricalSE = sampleStdDev(sampleMeans);

  const makeBins = (arr: number[], kBins: number) => {
    const minV = Math.min(...arr);
    const maxV = Math.max(...arr);
    const span = maxV - minV || 1;
    const width = span / kBins;
    const counts = new Array(kBins).fill(0);
    for (const v of arr) {
      let b = Math.floor((v - minV) / width);
      if (b >= kBins) b = kBins - 1;
      if (b < 0) b = 0;
      counts[b]++;
    }
    return { counts, minV, width };
  };

  const popBins = makeBins(pop, 18);
  const populationHistogram = popBins.counts.map((count, i) => ({
    bin: (popBins.minV + (i + 0.5) * popBins.width).toFixed(1),
    count,
  }));

  const sampBins = makeBins(sampleMeans, 20);
  const samplingHistogram = sampBins.counts.map((count, i) => {
    const mid = sampBins.minV + (i + 0.5) * sampBins.width;
    const expectedCount =
      normalPDF(mid, popMean, theoreticalSE) * numSamples * sampBins.width;
    return {
      bin: mid.toFixed(2),
      count,
      normalPdf: Number(expectedCount.toFixed(2)),
    };
  });

  return {
    populationHistogram,
    samplingHistogram,
    popMean,
    popStd,
    theoreticalSE,
    empiricalMean,
    empiricalSE,
  };
}
