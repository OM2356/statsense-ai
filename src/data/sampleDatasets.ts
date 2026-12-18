import { DataRow } from '../engine/stats';

export interface DatasetRecord {
  id: string;
  name: string;
  description: string;
  isSynthetic: boolean;
  uploadedAt: string;
  columns: string[];
  rows: DataRow[];
}

// Deterministic generator for clearly labelled SYNTHETIC academic datasets
function generateSyntheticStudentDataset(): DatasetRecord {
  const departments = ['Computer Science', 'Data Science', 'Statistics', 'Mathematics'];
  const rows: DataRow[] = [];
  let a = 202601;
  const rand = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const randn = () => {
    const u = Math.max(1e-8, rand());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };

  for (let i = 1; i <= 120; i++) {
    const dept = departments[i % departments.length];
    const studyHours = Math.max(4, Math.min(42, Number((18 + randn() * 6.5).toFixed(1))));
    const attendance = Math.max(52, Math.min(100, Number((78 + 0.45 * studyHours + randn() * 6).toFixed(1))));
    const internalScore = Math.max(35, Math.min(100, Number((44 + 0.9 * studyHours + 0.25 * attendance + randn() * 5).toFixed(1))));
    const projectScore = Math.max(40, Math.min(100, Number((50 + 0.65 * studyHours + 0.22 * internalScore + randn() * 6).toFixed(1))));
    const finalExam = Math.max(32, Math.min(100, Number((0.42 * internalScore + 0.32 * projectScore + 0.2 * attendance + randn() * 4.5).toFixed(1))));
    const logit = -9.2 + 0.14 * studyHours + 0.065 * finalExam + 0.03 * attendance;
    const probPass = 1 / (1 + Math.exp(-logit));
    const placed = rand() < probPass ? 'Placed' : 'Unplaced';

    rows.push({
      student_id: `STU-${String(i).padStart(3, '0')}`,
      department: dept,
      study_hours_wk: i === 15 || i === 88 ? null : studyHours,
      attendance_pct: i === 42 ? null : attendance,
      internal_score: internalScore,
      project_score: projectScore,
      final_exam_score: finalExam,
      placement_status: placed,
    });
  }

  // Add 2 intentional duplicate rows so Duplicate Detection finds them in EDA
  rows.push({ ...rows[4] });
  rows.push({ ...rows[11] });

  return {
    id: 'synthetic-student-performance',
    name: 'Synthetic Student Academic & Placement (Demo)',
    description:
      'Synthetic B.Sc. student cohort (n=122, including 3 missing values and 2 duplicate records) for demonstrating EDA, t-tests, ANOVA, Chi-Square, and Logistic Regression.',
    isSynthetic: true,
    uploadedAt: '2026-12-01T09:00:00.000Z',
    columns: [
      'student_id',
      'department',
      'study_hours_wk',
      'attendance_pct',
      'internal_score',
      'project_score',
      'final_exam_score',
      'placement_status',
    ],
    rows,
  };
}

function generateSyntheticClinicalDataset(): DatasetRecord {
  const treatments = ['Control', 'Dosage_A', 'Dosage_B'];
  const rows: DataRow[] = [];
  let a = 90812;
  const rand = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const randn = () => Math.sqrt(-2 * Math.log(Math.max(1e-8, rand()))) * Math.cos(2 * Math.PI * rand());

  for (let i = 1; i <= 90; i++) {
    const grp = treatments[i % 3];
    const age = Math.round(35 + rand() * 34);
    const baselineBp = Number((138 + 0.25 * (age - 45) + randn() * 7).toFixed(1));
    const drop = grp === 'Control' ? 2.5 : grp === 'Dosage_A' ? 9.8 : 15.4;
    const postBp = Number((baselineBp - drop + randn() * 5.2).toFixed(1));
    const responder = baselineBp - postBp >= 10 ? 'Yes' : 'No';

    rows.push({
      patient_id: `PAT-${String(i).padStart(3, '0')}`,
      treatment_group: grp,
      age,
      baseline_bp: baselineBp,
      post_treatment_bp: i === 29 ? null : postBp,
      cholesterol_mg_dl: Math.round(185 + randn() * 24),
      clinical_response: responder,
    });
  }

  return {
    id: 'synthetic-clinical-trial',
    name: 'Synthetic Clinical Trial Blood Pressure (Demo)',
    description:
      'Synthetic 3-arm clinical trial dataset (n=90) suited for Paired t-test (baseline vs post-treatment BP), One-Way ANOVA across treatment arms, and Chi-Square independence.',
    isSynthetic: true,
    uploadedAt: '2026-12-01T09:05:00.000Z',
    columns: [
      'patient_id',
      'treatment_group',
      'age',
      'baseline_bp',
      'post_treatment_bp',
      'cholesterol_mg_dl',
      'clinical_response',
    ],
    rows,
  };
}

function generateSyntheticSurveyDataset(): DatasetRecord {
  const programs = ['B.Sc. Data Science', 'B.Sc. Computer Science', 'B.Sc. Statistics'];
  const studyModes = ['Full-Time', 'Lab-Focused', 'Hybrid'];
  const rows: DataRow[] = [];
  let a = 44519;
  const rand = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const randn = () =>
    Math.sqrt(-2 * Math.log(Math.max(1e-8, rand()))) * Math.cos(2 * Math.PI * rand());

  for (let i = 1; i <= 100; i++) {
    const program = programs[i % programs.length];
    const studyMode = studyModes[(i + Math.floor(rand() * 3)) % studyModes.length];
    const teachingClarity = Math.max(1, Math.min(5, Math.round(3.6 + randn() * 0.95)));
    const labAdequacy = Math.max(1, Math.min(5, Math.round(3.5 + randn() * 1.0)));
    const weeklyPractice = Math.max(2, Math.min(28, Number((11 + randn() * 4.5).toFixed(1))));
    const composite = 0.45 * teachingClarity + 0.4 * labAdequacy + 0.06 * weeklyPractice;
    const satisfactionTier =
      composite >= 4.2 ? 'High' : composite >= 3.0 ? 'Moderate' : 'Needs_Improvement';
    const logit = -4.2 + 0.72 * teachingClarity + 0.65 * labAdequacy + 0.08 * weeklyPractice;
    const recommend = rand() < 1 / (1 + Math.exp(-logit)) ? 'Yes' : 'No';

    rows.push({
      respondent_id: `SUR-${String(i).padStart(3, '0')}`,
      program,
      study_mode: studyMode,
      teaching_clarity_1_5: teachingClarity,
      lab_adequacy_1_5: labAdequacy,
      weekly_practice_hours: weeklyPractice,
      satisfaction_tier: satisfactionTier,
      recommend_program: recommend,
    });
  }

  return {
    id: 'synthetic-survey-responses',
    name: 'Synthetic Academic Course Survey Responses (Demo)',
    description:
      'Synthetic anonymous Likert & categorical survey responses (n=100) for Chi-Square Goodness-of-Fit, Chi-Square Independence, and recommendation Logistic Regression.',
    isSynthetic: true,
    uploadedAt: '2026-12-01T09:10:00.000Z',
    columns: [
      'respondent_id',
      'program',
      'study_mode',
      'teaching_clarity_1_5',
      'lab_adequacy_1_5',
      'weekly_practice_hours',
      'satisfaction_tier',
      'recommend_program',
    ],
    rows,
  };
}

function generateSyntheticProbabilityDataset(): DatasetRecord {
  const experiments: { label: string; p: number; nList: number[] }[] = [
    { label: 'Fair_Coin_Heads', p: 0.5, nList: [20, 50, 100, 250] },
    { label: 'Fair_Die_Roll_Six', p: 1 / 6, nList: [30, 60, 120, 300] },
    { label: 'Quality_Pass_Bernoulli', p: 0.75, nList: [20, 50, 100, 200] },
  ];
  const rows: DataRow[] = [];
  let a = 77321;
  const rand = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 1; i <= 120; i++) {
    const exp = experiments[i % experiments.length];
    const sampleSizeN = exp.nList[Math.floor(i / experiments.length) % exp.nList.length];
    let successes = 0;
    for (let k = 0; k < sampleSizeN; k++) {
      if (rand() < exp.p) successes++;
    }
    const empiricalProb = Number((successes / sampleSizeN).toFixed(4));
    const theoreticalProb = Number(exp.p.toFixed(4));
    const absDeviation = Number(Math.abs(empiricalProb - theoreticalProb).toFixed(4));

    rows.push({
      trial_id: `EXP-${String(i).padStart(3, '0')}`,
      experiment_type: exp.label,
      sample_size_n: sampleSizeN,
      observed_successes: successes,
      empirical_prob: empiricalProb,
      theoretical_prob: theoreticalProb,
      abs_deviation: absDeviation,
      above_theoretical: empiricalProb >= theoreticalProb ? 'Yes' : 'No',
    });
  }

  return {
    id: 'synthetic-probability-experiments',
    name: 'Synthetic Coin, Dice & Bernoulli Probability Trials (Demo)',
    description:
      'Synthetic repeated Bernoulli experiment log (n=120 batches) comparing empirical relative frequency against classical theoretical probability.',
    isSynthetic: true,
    uploadedAt: '2026-12-01T09:15:00.000Z',
    columns: [
      'trial_id',
      'experiment_type',
      'sample_size_n',
      'observed_successes',
      'empirical_prob',
      'theoretical_prob',
      'abs_deviation',
      'above_theoretical',
    ],
    rows,
  };
}

export const SYNTHETIC_DATASETS: DatasetRecord[] = [
  generateSyntheticStudentDataset(),
  generateSyntheticClinicalDataset(),
  generateSyntheticSurveyDataset(),
  generateSyntheticProbabilityDataset(),
];
