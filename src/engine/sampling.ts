import { DataRow, mean, sampleStdDev, toFiniteNumber } from './stats';

export type SamplingMethod =
  | 'simple_random'
  | 'stratified'
  | 'systematic'
  | 'cluster'
  | 'multistage';

export interface SamplingResult {
  method: SamplingMethod;
  populationSize: number;
  sampleSize: number;
  seed: number;
  sampledRows: DataRow[];
  sampledIndices: number[];
  notes: string[];
  comparison?: {
    column: string;
    popMean: number;
    sampleMean: number;
    popStd: number;
    sampleStd: number;
    bins: { bin: string; popPct: number; samplePct: number }[];
  };
  strataBreakdown?: {
    stratum: string;
    popCount: number;
    popPct: number;
    sampleCount: number;
    samplePct: number;
  }[];
}

function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleIndices(indices: number[], rand: () => number): number[] {
  const arr = [...indices];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function performSampling(params: {
  rows: DataRow[];
  method: SamplingMethod;
  sampleSize: number;
  seed: number;
  strataCol?: string;
  clusterCol?: string;
  numClusters?: number;
  perClusterSize?: number;
  compareNumericCol?: string;
}): SamplingResult {
  const {
    rows,
    method,
    sampleSize,
    seed,
    strataCol,
    clusterCol,
    numClusters = 2,
    perClusterSize = 5,
    compareNumericCol,
  } = params;

  const N = rows.length;
  const rand = createSeededRng(seed);
  let selectedIndices: number[] = [];
  const notes: string[] = [];

  if (N === 0) {
    return {
      method,
      populationSize: 0,
      sampleSize: 0,
      seed,
      sampledRows: [],
      sampledIndices: [],
      notes: ['Dataset is empty.'],
    };
  }

  const targetN = Math.max(1, Math.min(N, sampleSize));

  if (method === 'simple_random') {
    const allIdx = Array.from({ length: N }, (_, i) => i);
    selectedIndices = shuffleIndices(allIdx, rand).slice(0, targetN).sort((a, b) => a - b);
    notes.push(`Fisher-Yates seeded shuffle (seed=${seed}) selected ${selectedIndices.length} of ${N} records without replacement.`);
  } else if (method === 'systematic') {
    const k = Math.max(1, Math.floor(N / targetN));
    const start = Math.floor(rand() * k);
    for (let idx = start; idx < N && selectedIndices.length < targetN; idx += k) {
      selectedIndices.push(idx);
    }
    notes.push(`Sampling interval k = ⌊${N}/${targetN}⌋ = ${k}, random start index = ${start + 1}.`);
  } else if (method === 'stratified') {
    const col = strataCol || Object.keys(rows[0])[0];
    const groups = new Map<string, number[]>();
    rows.forEach((r, idx) => {
      const key = String(r[col] ?? 'Missing');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(idx);
    });

    const entries = [...groups.entries()];
    let remaining = targetN;
    const allocations = entries.map(([key, idxs], i) => {
      const exact = (idxs.length / N) * targetN;
      const alloc =
        i === entries.length - 1
          ? Math.min(idxs.length, remaining)
          : Math.min(idxs.length, Math.max(1, Math.round(exact)));
      remaining -= alloc;
      return { key, idxs, alloc };
    });

    for (const item of allocations) {
      const chosen = shuffleIndices(item.idxs, rand).slice(0, item.alloc);
      selectedIndices.push(...chosen);
    }
    selectedIndices.sort((a, b) => a - b);
    notes.push(`Proportional stratified sampling across "${col}" (${entries.length} strata).`);
  } else if (method === 'cluster' || method === 'multistage') {
    const col = clusterCol || Object.keys(rows[0])[0];
    const groups = new Map<string, number[]>();
    rows.forEach((r, idx) => {
      const key = String(r[col] ?? 'Missing');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(idx);
    });

    const clusterKeys = shuffleIndices(
      Array.from({ length: groups.size }, (_, i) => i),
      rand
    );
    const allKeys = [...groups.keys()];
    const chosenClusters = clusterKeys
      .slice(0, Math.max(1, Math.min(allKeys.length, numClusters)))
      .map((i) => allKeys[i]);

    if (method === 'cluster') {
      for (const ck of chosenClusters) {
        selectedIndices.push(...(groups.get(ck) ?? []));
      }
      notes.push(`Stage 1 selected ${chosenClusters.length} clusters (${chosenClusters.join(', ')}) out of ${allKeys.length} and included all members.`);
    } else {
      for (const ck of chosenClusters) {
        const members = groups.get(ck) ?? [];
        const sub = shuffleIndices(members, rand).slice(
          0,
          Math.max(1, Math.min(members.length, perClusterSize))
        );
        selectedIndices.push(...sub);
      }
      notes.push(`Stage 1 selected ${chosenClusters.length} clusters (${chosenClusters.join(', ')}); Stage 2 randomly drew up to ${perClusterSize} units per cluster.`);
    }
    selectedIndices.sort((a, b) => a - b);
  }

  const sampledRows = selectedIndices.map((idx) => rows[idx]);

  // Strata / Group breakdown if applicable
  const groupCol = method === 'stratified' ? strataCol : method === 'cluster' || method === 'multistage' ? clusterCol : undefined;
  let strataBreakdown: SamplingResult['strataBreakdown'];
  if (groupCol) {
    const popCounts = new Map<string, number>();
    const sampCounts = new Map<string, number>();
    rows.forEach((r) => {
      const k = String(r[groupCol] ?? 'Missing');
      popCounts.set(k, (popCounts.get(k) ?? 0) + 1);
    });
    sampledRows.forEach((r) => {
      const k = String(r[groupCol] ?? 'Missing');
      sampCounts.set(k, (sampCounts.get(k) ?? 0) + 1);
    });
    strataBreakdown = [...popCounts.entries()].map(([stratum, popCount]) => {
      const sCount = sampCounts.get(stratum) ?? 0;
      return {
        stratum,
        popCount,
        popPct: (popCount / N) * 100,
        sampleCount: sCount,
        samplePct: sampledRows.length > 0 ? (sCount / sampledRows.length) * 100 : 0,
      };
    });
  }

  // Population vs Sample numeric comparison
  let comparison: SamplingResult['comparison'];
  if (compareNumericCol) {
    const popNums = rows.map((r) => toFiniteNumber(r[compareNumericCol])).filter((v): v is number => v !== null);
    const sampNums = sampledRows.map((r) => toFiniteNumber(r[compareNumericCol])).filter((v): v is number => v !== null);
    if (popNums.length > 1 && sampNums.length > 0) {
      const minV = Math.min(...popNums);
      const maxV = Math.max(...popNums);
      const kBins = 8;
      const width = (maxV - minV || 1) / kBins;
      const popCounts = new Array(kBins).fill(0);
      const sampCounts = new Array(kBins).fill(0);

      for (const v of popNums) {
        let b = Math.floor((v - minV) / width);
        if (b >= kBins) b = kBins - 1;
        popCounts[b]++;
      }
      for (const v of sampNums) {
        let b = Math.floor((v - minV) / width);
        if (b >= kBins) b = kBins - 1;
        if (b < 0) b = 0;
        sampCounts[b]++;
      }

      const bins = popCounts.map((pc, i) => ({
        bin: `${(minV + i * width).toFixed(1)}–${(minV + (i + 1) * width).toFixed(1)}`,
        popPct: Number(((pc / popNums.length) * 100).toFixed(2)),
        samplePct: Number(((sampCounts[i] / sampNums.length) * 100).toFixed(2)),
      }));

      comparison = {
        column: compareNumericCol,
        popMean: mean(popNums),
        sampleMean: mean(sampNums),
        popStd: sampleStdDev(popNums),
        sampleStd: sampNums.length > 1 ? sampleStdDev(sampNums) : 0,
        bins,
      };
    }
  }

  return {
    method,
    populationSize: N,
    sampleSize: sampledRows.length,
    seed,
    sampledRows,
    sampledIndices: selectedIndices,
    notes,
    comparison,
    strataBreakdown,
  };
}
