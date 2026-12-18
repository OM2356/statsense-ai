// Core Statistical & EDA Computation Engine
export type ColumnType = 'numeric' | 'categorical' | 'boolean' | 'date';

export interface ColumnProfile {
  name: string;
  type: ColumnType;
  count: number;
  missing: number;
  missingPct: number;
  unique: number;
  mean?: number;
  median?: number;
  mode?: string | number | null;
  variance?: number;
  stdDev?: number;
  min?: number;
  q1?: number;
  q3?: number;
  iqr?: number;
  max?: number;
  skewness?: number;
  outlierCount?: number;
  outlierValues?: number[];
  topCategories?: { value: string; count: number }[];
}

export interface DatasetOverview {
  rowCount: number;
  columnCount: number;
  missingCells: number;
  totalCells: number;
  dataQualityPct: number;
  duplicateRowCount: number;
  columns: ColumnProfile[];
  correlationMatrix: {
    columns: string[];
    values: number[][];
  };
}

export type DataRow = Record<string, string | number | boolean | null>;

export function isMissingValue(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'number') return Number.isNaN(v);
  if (typeof v === 'string') {
    const t = v.trim().toLowerCase();
    return t === '' || t === 'na' || t === 'nan' || t === 'null' || t === 'none';
  }
  return false;
}

export function toFiniteNumber(v: unknown): number | null {
  if (isMissingValue(v)) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return null;
  const n = Number(String(v).trim());
  return Number.isFinite(n) ? n : null;
}

export function mean(vals: number[]): number {
  if (vals.length === 0) return NaN;
  return vals.reduce((acc, v) => acc + v, 0) / vals.length;
}

export function sampleVariance(vals: number[]): number {
  if (vals.length < 2) return NaN;
  const m = mean(vals);
  let sumSq = 0;
  for (const v of vals) {
    const d = v - m;
    sumSq += d * d;
  }
  return sumSq / (vals.length - 1);
}

export function populationVariance(vals: number[]): number {
  if (vals.length === 0) return NaN;
  const m = mean(vals);
  let sumSq = 0;
  for (const v of vals) {
    const d = v - m;
    sumSq += d * d;
  }
  return sumSq / vals.length;
}

export function sampleStdDev(vals: number[]): number {
  return Math.sqrt(sampleVariance(vals));
}

export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function median(vals: number[]): number {
  if (vals.length === 0) return NaN;
  const s = [...vals].sort((a, b) => a - b);
  return quantile(s, 0.5);
}

export function pearsonCorrelation(xs: number[], ys: number[]): number {
  if (xs.length !== ys.length || xs.length < 2) return NaN;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  if (den === 0) return 0;
  return num / den;
}

export function inferColumnType(values: unknown[]): ColumnType {
  const nonMissing = values.filter((v) => !isMissingValue(v));
  if (nonMissing.length === 0) return 'categorical';

  let numericCount = 0;
  let boolCount = 0;
  let dateCount = 0;

  for (const v of nonMissing) {
    if (typeof v === 'boolean') {
      boolCount++;
      continue;
    }
    const s = String(v).trim().toLowerCase();
    if (s === 'true' || s === 'false') {
      boolCount++;
      continue;
    }
    if (toFiniteNumber(v) !== null) {
      numericCount++;
      continue;
    }
    if (/^\d{4}-\d{2}-\d{2}/.test(s) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(s)) {
      if (!Number.isNaN(Date.parse(s))) {
        dateCount++;
      }
    }
  }

  const ratio = nonMissing.length;
  if (numericCount / ratio >= 0.85) return 'numeric';
  if (boolCount / ratio >= 0.9) return 'boolean';
  if (dateCount / ratio >= 0.85) return 'date';
  return 'categorical';
}

export function profileDataset(rows: DataRow[], columnsOrder?: string[]): DatasetOverview {
  const colNames =
    columnsOrder && columnsOrder.length > 0
      ? columnsOrder
      : rows.length > 0
      ? Object.keys(rows[0])
      : [];

  const rowCount = rows.length;
  const columnCount = colNames.length;
  const totalCells = rowCount * columnCount;
  let missingCells = 0;

  // Duplicate detection via serialized normalized row
  const seen = new Set<string>();
  let duplicateRowCount = 0;
  for (const row of rows) {
    const sig = colNames.map((c) => String(row[c] ?? '')).join('\u0001');
    if (seen.has(sig)) duplicateRowCount++;
    else seen.add(sig);
  }

  const profiles: ColumnProfile[] = [];
  const numericCols: { name: string; values: (number | null)[] }[] = [];

  for (const col of colNames) {
    const rawVals = rows.map((r) => r[col]);
    const missing = rawVals.filter(isMissingValue).length;
    missingCells += missing;

    const type = inferColumnType(rawVals);
    const validRaw = rawVals.filter((v) => !isMissingValue(v));

    // Mode calculation
    const freqMap = new Map<string, number>();
    for (const v of validRaw) {
      const k = String(v);
      freqMap.set(k, (freqMap.get(k) ?? 0) + 1);
    }
    const sortedFreq = [...freqMap.entries()].sort((a, b) => b[1] - a[1]);
    const modeVal = sortedFreq.length > 0 ? sortedFreq[0][0] : null;

    if (type === 'numeric') {
      const numsNullable = rawVals.map(toFiniteNumber);
      const nums = numsNullable.filter((n): n is number => n !== null);
      numericCols.push({ name: col, values: numsNullable });

      if (nums.length > 0) {
        const sorted = [...nums].sort((a, b) => a - b);
        const m = mean(nums);
        const v = nums.length > 1 ? sampleVariance(nums) : 0;
        const sd = Math.sqrt(v);
        const q1 = quantile(sorted, 0.25);
        const med = quantile(sorted, 0.5);
        const q3 = quantile(sorted, 0.75);
        const iqr = q3 - q1;
        const lowerFence = q1 - 1.5 * iqr;
        const upperFence = q3 + 1.5 * iqr;
        const outliers = sorted.filter((x) => x < lowerFence || x > upperFence);

        let skew = 0;
        if (nums.length > 2 && sd > 0) {
          const sum3 = nums.reduce((acc, x) => acc + Math.pow((x - m) / sd, 3), 0);
          skew = (nums.length / ((nums.length - 1) * (nums.length - 2))) * sum3;
        }

        profiles.push({
          name: col,
          type,
          count: nums.length,
          missing,
          missingPct: rowCount > 0 ? (missing / rowCount) * 100 : 0,
          unique: freqMap.size,
          mean: m,
          median: med,
          mode: modeVal !== null && toFiniteNumber(modeVal) !== null ? Number(modeVal) : modeVal,
          variance: v,
          stdDev: sd,
          min: sorted[0],
          q1,
          q3,
          iqr,
          max: sorted[sorted.length - 1],
          skewness: skew,
          outlierCount: outliers.length,
          outlierValues: outliers.slice(0, 20),
        });
      } else {
        profiles.push({
          name: col,
          type,
          count: 0,
          missing,
          missingPct: rowCount > 0 ? (missing / rowCount) * 100 : 0,
          unique: 0,
          mode: null,
        });
      }
    } else {
      profiles.push({
        name: col,
        type,
        count: validRaw.length,
        missing,
        missingPct: rowCount > 0 ? (missing / rowCount) * 100 : 0,
        unique: freqMap.size,
        mode: modeVal,
        topCategories: sortedFreq.slice(0, 8).map(([value, count]) => ({ value, count })),
      });
    }
  }

  // Pairwise Pearson correlation matrix on complete pairs
  const corrCols = numericCols.map((c) => c.name);
  const corrValues: number[][] = corrCols.map(() => new Array(corrCols.length).fill(0));
  for (let i = 0; i < corrCols.length; i++) {
    corrValues[i][i] = 1;
    for (let j = i + 1; j < corrCols.length; j++) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (let r = 0; r < rowCount; r++) {
        const a = numericCols[i].values[r];
        const b = numericCols[j].values[r];
        if (a !== null && b !== null) {
          xs.push(a);
          ys.push(b);
        }
      }
      const rVal = xs.length >= 2 ? pearsonCorrelation(xs, ys) : 0;
      const cleanR = Number.isFinite(rVal) ? rVal : 0;
      corrValues[i][j] = cleanR;
      corrValues[j][i] = cleanR;
    }
  }

  const dataQualityPct =
    totalCells > 0 ? Math.max(0, ((totalCells - missingCells) / totalCells) * 100) : 100;

  return {
    rowCount,
    columnCount,
    missingCells,
    totalCells,
    dataQualityPct,
    duplicateRowCount,
    columns: profiles,
    correlationMatrix: {
      columns: corrCols,
      values: corrValues,
    },
  };
}

export function cleanDatasetRows(
  rows: DataRow[],
  columns: string[],
  options: {
    removeDuplicates?: boolean;
    missingStrategy?: 'none' | 'drop_rows' | 'fill_mean' | 'fill_median' | 'fill_mode';
    targetColumn?: string;
    castColumn?: { name: string; targetType: ColumnType };
  }
): { rows: DataRow[]; removedDuplicates: number; treatedCells: number } {
  let working = rows.map((r) => ({ ...r }));
  let removedDuplicates = 0;
  let treatedCells = 0;

  if (options.castColumn) {
    const { name, targetType } = options.castColumn;
    working = working.map((row) => {
      const val = row[name];
      if (isMissingValue(val)) return row;
      if (targetType === 'numeric') {
        const num = toFiniteNumber(val);
        row[name] = num !== null ? num : null;
      } else if (targetType === 'boolean') {
        const s = String(val).trim().toLowerCase();
        row[name] = s === 'true' || s === '1' || s === 'yes';
      } else {
        row[name] = String(val);
      }
      return row;
    });
  }

  if (options.removeDuplicates) {
    const seen = new Set<string>();
    const deduped: DataRow[] = [];
    for (const row of working) {
      const sig = columns.map((c) => String(row[c] ?? '')).join('\u0001');
      if (seen.has(sig)) {
        removedDuplicates++;
      } else {
        seen.add(sig);
        deduped.push(row);
      }
    }
    working = deduped;
  }

  const strategy = options.missingStrategy ?? 'none';
  const colsToTreat =
    options.targetColumn && options.targetColumn !== '__ALL__'
      ? [options.targetColumn]
      : columns;

  if (strategy === 'drop_rows') {
    const before = working.length;
    working = working.filter((row) => !colsToTreat.some((c) => isMissingValue(row[c])));
    treatedCells = before - working.length;
  } else if (strategy === 'fill_mean' || strategy === 'fill_median' || strategy === 'fill_mode') {
    const fillMap = new Map<string, string | number>();
    for (const col of colsToTreat) {
      const rawVals = working.map((r) => r[col]);
      const colType = inferColumnType(rawVals);
      if (colType === 'numeric' && (strategy === 'fill_mean' || strategy === 'fill_median')) {
        const nums = rawVals.map(toFiniteNumber).filter((n): n is number => n !== null);
        if (nums.length > 0) {
          fillMap.set(
            col,
            strategy === 'fill_mean'
              ? Number(mean(nums).toFixed(4))
              : Number(median(nums).toFixed(4))
          );
        }
      } else {
        const freq = new Map<string, number>();
        for (const v of rawVals) {
          if (!isMissingValue(v)) {
            const k = String(v);
            freq.set(k, (freq.get(k) ?? 0) + 1);
          }
        }
        const top = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
        if (top) {
          const num = toFiniteNumber(top[0]);
          fillMap.set(col, colType === 'numeric' && num !== null ? num : top[0]);
        }
      }
    }

    for (const row of working) {
      for (const col of colsToTreat) {
        if (isMissingValue(row[col]) && fillMap.has(col)) {
          row[col] = fillMap.get(col)!;
          treatedCells++;
        }
      }
    }
  }

  return { rows: working, removedDuplicates, treatedCells };
}

export function buildHistogram(values: number[], binsCount = 12): { bin: string; start: number; end: number; count: number; density: number }[] {
  if (values.length === 0) return [];
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  if (minVal === maxVal) {
    return [
      {
        bin: `${minVal.toFixed(2)}`,
        start: minVal,
        end: maxVal,
        count: values.length,
        density: 1,
      },
    ];
  }
  const k = Math.max(4, Math.min(binsCount, Math.ceil(Math.sqrt(values.length))));
  const width = (maxVal - minVal) / k;
  const counts = new Array(k).fill(0);
  for (const v of values) {
    let idx = Math.floor((v - minVal) / width);
    if (idx >= k) idx = k - 1;
    if (idx < 0) idx = 0;
    counts[idx]++;
  }
  return counts.map((count, i) => {
    const start = minVal + i * width;
    const end = start + width;
    return {
      bin: `${start.toFixed(1)}–${end.toFixed(1)}`,
      start,
      end,
      count,
      density: count / (values.length * width),
    };
  });
}
