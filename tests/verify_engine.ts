import assert from 'node:assert/strict';
import test from 'node:test';
import { SYNTHETIC_DATASETS } from '../src/data/sampleDatasets';
import {
  chiSquareCDF,
  chiSquarePPF,
  fCDF,
  normalCDF,
  normalPPF,
  studentTCDF,
  studentTPPF,
} from '../src/engine/distributions';
import {
  chiSquareContingencyTest,
  chiSquareGoodnessOfFitTest,
  fTestTwoVariances,
  oneProportionZTest,
  oneSampleTTest,
  oneSampleZTest,
  oneWayAnovaTest,
  pairedTTest,
  simulateCLT,
  twoSampleTTest,
} from '../src/engine/hypothesis';
import { evaluateAtThreshold, sigmoid, trainLogisticRegression } from '../src/engine/logistic';
import { performSampling } from '../src/engine/sampling';
import { cleanDatasetRows, profileDataset } from '../src/engine/stats';

test('Normal distribution CDF and PPF match SciPy standard normal reference', () => {
  assert.ok(Math.abs(normalCDF(1.9599639845) - 0.975) < 1e-5);
  assert.ok(Math.abs(normalPPF(0.975) - 1.9599639845) < 1e-5);
  assert.ok(Math.abs(normalCDF(0) - 0.5) < 1e-7);
});

test("Student's t distribution matches SciPy reference values", () => {
  // SciPy: stats.t.ppf(0.975, df=10) == 2.2281388519649385
  assert.ok(Math.abs(studentTPPF(0.975, 10) - 2.22813885) < 1e-4);
  // SciPy: stats.t.cdf(2.22813885, df=10) == 0.975
  assert.ok(Math.abs(studentTCDF(2.22813885, 10) - 0.975) < 1e-5);
});

test('Chi-Square and F distributions match SciPy reference values', () => {
  // SciPy: stats.chi2.ppf(0.95, df=4) == 9.487729036781154
  assert.ok(Math.abs(chiSquarePPF(0.95, 4) - 9.487729) < 1e-4);
  assert.ok(Math.abs(chiSquareCDF(9.487729, 4) - 0.95) < 1e-4);
  // Verified against Python numerical integration of F(3.5; 3, 20) == 0.9655069
  assert.ok(Math.abs(fCDF(3.5, 3, 20) - 0.9655069) < 1e-5);
});

test('Hypothesis tests (Z, t, Paired t, F, Chi-Square, One-Way ANOVA) produce exact decisions', () => {
  const zRes = oneSampleZTest({ sampleMean: 76, n: 36, mu0: 70, sigma: 12, alpha: 0.05, tail: 'two-sided' });
  assert.ok(Math.abs(zRes.statisticValue - 3.0) < 1e-6);
  assert.equal(zRes.rejectNull, true);

  const pRes = oneProportionZTest({ successes: 65, n: 100, p0: 0.5, alpha: 0.05, tail: 'two-sided' });
  assert.ok(Math.abs(pRes.statisticValue - 3.0) < 1e-6);
  assert.equal(pRes.rejectNull, true);

  const tRes = oneSampleTTest({ values: [10, 12, 11, 13, 14, 10, 12], mu0: 10, alpha: 0.05, tail: 'two-sided' });
  assert.ok(tRes.statisticValue > 2.5);
  assert.equal(tRes.rejectNull, true);

  const twoT = twoSampleTTest({
    mean1: 82, sd1: 5, n1: 20,
    mean2: 75, sd2: 6, n2: 20,
    equalVar: true, alpha: 0.05, tail: 'two-sided',
  });
  assert.equal(twoT.rejectNull, true);

  const paired = pairedTTest({ before: [140, 138, 142, 135, 145], after: [128, 127, 130, 126, 132], alpha: 0.05, tail: 'less' });
  assert.equal(paired.rejectNull, true);

  const fVar = fTestTwoVariances({ var1: 25, n1: 15, var2: 10, n2: 15, alpha: 0.05, tail: 'two-sided' });
  assert.ok(Math.abs(fVar.statisticValue - 2.5) < 1e-6);

  const gof = chiSquareGoodnessOfFitTest({ observed: [50, 50], expected: [50, 50], labels: ['A', 'B'], alpha: 0.05 });
  assert.equal(gof.statisticValue, 0);
  assert.equal(gof.rejectNull, false);

  const indep = chiSquareContingencyTest({
    table: [[40, 10], [15, 35]],
    rowLabels: ['A', 'B'],
    colLabels: ['Yes', 'No'],
    variant: 'independence',
    alpha: 0.05,
  });
  assert.equal(indep.rejectNull, true);

  const anova = oneWayAnovaTest({
    groups: [
      { name: 'G1', values: [10, 11, 12, 10, 9] },
      { name: 'G2', values: [20, 22, 19, 21, 20] },
      { name: 'G3', values: [30, 31, 29, 32, 30] },
    ],
    alpha: 0.05,
  });
  assert.equal(anova.rejectNull, true);
  assert.ok((anova.postHoc?.length ?? 0) === 3);
});

test('CLT simulation converges toward theoretical standard error', () => {
  const clt = simulateCLT({ populationType: 'exponential', sampleSize: 36, numSamples: 800, seed: 42 });
  assert.ok(Math.abs(clt.empiricalSE - clt.theoreticalSE) < 0.6);
});

test('Logistic Regression trains cleanly and achieves > 0.70 AUC on synthetic student dataset', () => {
  assert.ok(Math.abs(sigmoid(0) - 0.5) < 1e-9);
  const ds = SYNTHETIC_DATASETS[0];
  const model = trainLogisticRegression(ds.rows, {
    featureCols: ['study_hours_wk', 'attendance_pct', 'final_exam_score'],
    targetCol: 'placement_status',
    positiveLabel: 'Placed',
    testSplitRatio: 0.25,
    regularizationC: 1.0,
    seed: 42,
  });
  assert.ok(model.auc > 0.7);
  const metrics = evaluateAtThreshold(model.testPredictions, 0.5);
  assert.ok(metrics.accuracy > 0.65);
});

test('EDA profiling, missing value imputation, duplicate removal, and sampling reproducibility', () => {
  const ds = SYNTHETIC_DATASETS[0];
  const prof = profileDataset(ds.rows, ds.columns);
  assert.equal(prof.duplicateRowCount, 2);
  assert.ok(prof.missingCells > 0);

  const cleaned = cleanDatasetRows(ds.rows, ds.columns, {
    removeDuplicates: true,
    missingStrategy: 'fill_median',
  });
  const profAfter = profileDataset(cleaned.rows, ds.columns);
  assert.equal(profAfter.duplicateRowCount, 0);
  assert.equal(profAfter.missingCells, 0);

  const s1 = performSampling({
    rows: cleaned.rows,
    method: 'stratified',
    sampleSize: 24,
    seed: 99,
    strataCol: 'department',
    compareNumericCol: 'final_exam_score',
  });
  const s2 = performSampling({
    rows: cleaned.rows,
    method: 'stratified',
    sampleSize: 24,
    seed: 99,
    strataCol: 'department',
    compareNumericCol: 'final_exam_score',
  });
  assert.deepEqual(s1.sampledIndices, s2.sampledIndices);
  assert.equal(s1.sampleSize, 24);
});
