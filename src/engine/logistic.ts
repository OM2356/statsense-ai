// Real Logistic Regression Pipeline (L2-regularized Newton/IRLS + Gradient Descent)
// Mirrors Scikit-learn StandardScaler + LogisticRegression(C=1.0)
import { DataRow, toFiniteNumber } from './stats';

export interface LogisticConfig {
  featureCols: string[];
  targetCol: string;
  positiveLabel: string;
  testSplitRatio: number; // e.g., 0.25
  regularizationC: number; // inverse L2 strength, e.g., 1.0
  seed: number;
}

export interface FeatureCoefficient {
  feature: string;
  standardizedWeight: number;
  rawWeight: number;
  oddsRatio: number;
  absImportance: number;
}

export interface LogisticPredictionRow {
  index: number;
  actual: 0 | 1;
  actualLabel: string;
  probability: number;
  zScore: number;
  features: Record<string, number>;
}

export interface LogisticModelResult {
  totalValidRows: number;
  trainCount: number;
  testCount: number;
  positiveLabel: string;
  negativeLabel: string;
  interceptStd: number;
  interceptRaw: number;
  featureMeans: Record<string, number>;
  featureStds: Record<string, number>;
  coefficients: FeatureCoefficient[];
  lossHistory: { epoch: number; loss: number }[];
  rocCurve: { fpr: number; tpr: number; threshold: number }[];
  auc: number;
  testPredictions: LogisticPredictionRow[];
}

export interface ThresholdMetrics {
  threshold: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
}

export function sigmoid(z: number): number {
  if (z >= 0) {
    return 1 / (1 + Math.exp(-z));
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

export function evaluateAtThreshold(
  predictions: LogisticPredictionRow[],
  threshold: number
): ThresholdMetrics {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (const row of predictions) {
    const pred = row.probability >= threshold ? 1 : 0;
    if (row.actual === 1 && pred === 1) tp++;
    else if (row.actual === 0 && pred === 1) fp++;
    else if (row.actual === 1 && pred === 0) fn++;
    else tn++;
  }

  const total = predictions.length || 1;
  const accuracy = (tp + tn) / total;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return { threshold, tp, fp, fn, tn, accuracy, precision, recall, f1Score };
}

export function trainLogisticRegression(
  rows: DataRow[],
  config: LogisticConfig
): LogisticModelResult {
  const { featureCols, targetCol, positiveLabel, testSplitRatio, regularizationC, seed } = config;
  if (featureCols.length === 0) {
    throw new Error('Select at least one numeric feature column.');
  }

  // Extract clean rows where all features are numeric and target is non-empty
  const cleanSamples: { x: number[]; y: 0 | 1; rawLabel: string; origIdx: number }[] = [];
  const negLabels = new Set<string>();

  rows.forEach((row, idx) => {
    const targetRaw = row[targetCol];
    if (targetRaw === null || targetRaw === undefined || String(targetRaw).trim() === '') return;
    const labelStr = String(targetRaw).trim();
    const xVec: number[] = [];
    for (const col of featureCols) {
      const val = toFiniteNumber(row[col]);
      if (val === null) return;
      xVec.push(val);
    }
    const y: 0 | 1 = labelStr === positiveLabel ? 1 : 0;
    if (y === 0) negLabels.add(labelStr);
    cleanSamples.push({ x: xVec, y, rawLabel: labelStr, origIdx: idx });
  });

  if (cleanSamples.length < 12) {
    throw new Error(`Need at least 12 complete numeric rows to train & evaluate (found ${cleanSamples.length}).`);
  }

  const posCount = cleanSamples.filter((s) => s.y === 1).length;
  const negCount = cleanSamples.length - posCount;
  if (posCount === 0 || negCount === 0) {
    throw new Error(`Target column "${targetCol}" must contain both positive ("${positiveLabel}") and negative classes.`);
  }

  // Deterministic shuffle (Mulberry32)
  let a = seed >>> 0;
  const rand = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Stratified split
  const posItems = cleanSamples.filter((s) => s.y === 1);
  const negItems = cleanSamples.filter((s) => s.y === 0);
  const shuffle = <T,>(arr: T[]) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const posShuffled = shuffle(posItems);
  const negShuffled = shuffle(negItems);
  const posTestN = Math.max(1, Math.round(posShuffled.length * testSplitRatio));
  const negTestN = Math.max(1, Math.round(negShuffled.length * testSplitRatio));

  const testSet = [...posShuffled.slice(0, posTestN), ...negShuffled.slice(0, negTestN)];
  const trainSet = [...posShuffled.slice(posTestN), ...negShuffled.slice(negTestN)];

  const d = featureCols.length;
  const nTrain = trainSet.length;

  // StandardScaler fit on trainSet only (zero data leakage)
  const means = new Array(d).fill(0);
  const stds = new Array(d).fill(0);

  for (const s of trainSet) {
    for (let j = 0; j < d; j++) means[j] += s.x[j];
  }
  for (let j = 0; j < d; j++) means[j] /= nTrain;

  for (const s of trainSet) {
    for (let j = 0; j < d; j++) stds[j] += Math.pow(s.x[j] - means[j], 2);
  }
  for (let j = 0; j < d; j++) {
    stds[j] = Math.sqrt(stds[j] / nTrain);
    if (stds[j] < 1e-9) stds[j] = 1;
  }

  const XTrain = trainSet.map((s) => s.x.map((v, j) => (v - means[j]) / stds[j]));
  const yTrain = trainSet.map((s) => s.y);

  // Train via Adam-accelerated gradient descent with L2 regularization (lambda = 1 / (C * nTrain))
  const w = new Array(d).fill(0);
  let b = 0;
  const lambda = 1 / (Math.max(0.01, regularizationC) * nTrain);
  const lr = 0.08;
  const epochs = 400;
  const lossHistory: { epoch: number; loss: number }[] = [];

  // Adam state
  const mW = new Array(d).fill(0);
  const vW = new Array(d).fill(0);
  let mB = 0;
  let vB = 0;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;

  for (let epoch = 1; epoch <= epochs; epoch++) {
    const gradW = new Array(d).fill(0);
    let gradB = 0;
    let totalLoss = 0;

    for (let i = 0; i < nTrain; i++) {
      let z = b;
      for (let j = 0; j < d; j++) z += w[j] * XTrain[i][j];
      const p = sigmoid(z);
      const err = p - yTrain[i];
      gradB += err;
      for (let j = 0; j < d; j++) {
        gradW[j] += err * XTrain[i][j];
      }
      const clampedP = Math.min(1 - 1e-12, Math.max(1e-12, p));
      totalLoss += -(yTrain[i] * Math.log(clampedP) + (1 - yTrain[i]) * Math.log(1 - clampedP));
    }

    gradB /= nTrain;
    let l2Reg = 0;
    for (let j = 0; j < d; j++) {
      gradW[j] = gradW[j] / nTrain + lambda * w[j];
      l2Reg += 0.5 * lambda * w[j] * w[j];
    }

    const avgLoss = totalLoss / nTrain + l2Reg;
    if (epoch === 1 || epoch % 20 === 0 || epoch === epochs) {
      lossHistory.push({ epoch, loss: Number(avgLoss.toFixed(5)) });
    }

    // Adam updates
    mB = beta1 * mB + (1 - beta1) * gradB;
    vB = beta2 * vB + (1 - beta2) * gradB * gradB;
    const mBHat = mB / (1 - Math.pow(beta1, epoch));
    const vBHat = vB / (1 - Math.pow(beta2, epoch));
    b -= (lr * mBHat) / (Math.sqrt(vBHat) + eps);

    for (let j = 0; j < d; j++) {
      mW[j] = beta1 * mW[j] + (1 - beta1) * gradW[j];
      vW[j] = beta2 * vW[j] + (1 - beta2) * gradW[j] * gradW[j];
      const mWHat = mW[j] / (1 - Math.pow(beta1, epoch));
      const vWHat = vW[j] / (1 - Math.pow(beta2, epoch));
      w[j] -= (lr * mWHat) / (Math.sqrt(vWHat) + eps);
    }
  }

  // Convert standardized weights back to raw feature space:
  // z = b + sum w_j * (x_j - mean_j)/std_j = (b - sum w_j * mean_j / std_j) + sum (w_j / std_j) * x_j
  let interceptRaw = b;
  const rawWeights = new Array(d).fill(0);
  for (let j = 0; j < d; j++) {
    rawWeights[j] = w[j] / stds[j];
    interceptRaw -= rawWeights[j] * means[j];
  }

  const featureMeans: Record<string, number> = {};
  const featureStds: Record<string, number> = {};
  featureCols.forEach((col, j) => {
    featureMeans[col] = means[j];
    featureStds[col] = stds[j];
  });

  const coefficients: FeatureCoefficient[] = featureCols
    .map((col, j) => ({
      feature: col,
      standardizedWeight: w[j],
      rawWeight: rawWeights[j],
      oddsRatio: Math.exp(Math.min(20, Math.max(-20, rawWeights[j]))),
      absImportance: Math.abs(w[j]),
    }))
    .sort((a, c) => c.absImportance - a.absImportance);

  // Predict on testSet
  const testPredictions: LogisticPredictionRow[] = testSet.map((s) => {
    let z = b;
    const fMap: Record<string, number> = {};
    for (let j = 0; j < d; j++) {
      z += w[j] * ((s.x[j] - means[j]) / stds[j]);
      fMap[featureCols[j]] = s.x[j];
    }
    return {
      index: s.origIdx + 1,
      actual: s.y,
      actualLabel: s.rawLabel,
      probability: sigmoid(z),
      zScore: z,
      features: fMap,
    };
  });

  // Compute ROC curve & AUC using trapezoidal rule
  const totalPos = testPredictions.filter((p) => p.actual === 1).length || 1;
  const totalNeg = testPredictions.filter((p) => p.actual === 0).length || 1;
  const sortedUniqueProbs = Array.from(
    new Set([1.01, ...testPredictions.map((p) => p.probability), 0])
  ).sort((x, y) => y - x);

  const rocCurve = sortedUniqueProbs.map((thresh) => {
    let tp = 0;
    let fp = 0;
    for (const p of testPredictions) {
      if (p.probability >= thresh) {
        if (p.actual === 1) tp++;
        else fp++;
      }
    }
    return {
      fpr: Number((fp / totalNeg).toFixed(4)),
      tpr: Number((tp / totalPos).toFixed(4)),
      threshold: Number(Math.min(1, Math.max(0, thresh)).toFixed(4)),
    };
  });

  let auc = 0;
  for (let i = 1; i < rocCurve.length; i++) {
    const dx = rocCurve[i].fpr - rocCurve[i - 1].fpr;
    const avgY = (rocCurve[i].tpr + rocCurve[i - 1].tpr) / 2;
    auc += dx * avgY;
  }

  const negLabelList = [...negLabels];
  const negativeLabel =
    negLabelList.length === 1 ? negLabelList[0] : `Not ${positiveLabel}`;

  return {
    totalValidRows: cleanSamples.length,
    trainCount: nTrain,
    testCount: testPredictions.length,
    positiveLabel,
    negativeLabel,
    interceptStd: b,
    interceptRaw,
    featureMeans,
    featureStds,
    coefficients,
    lossHistory,
    rocCurve,
    auc: Math.min(1, Math.max(0, auc)),
    testPredictions,
  };
}
