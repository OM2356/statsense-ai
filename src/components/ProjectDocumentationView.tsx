import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { saveAs } from 'file-saver';
import { jsPDF } from 'jspdf';
import { BookOpen, FileDown, FileText } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { DatasetRecord } from '../data/sampleDatasets';
import { profileDataset } from '../engine/stats';
import { HistoryEntry } from '../types';

interface ProjectDocumentationViewProps {
  activeDataset: DatasetRecord | null;
  history: HistoryEntry[];
}

interface ReportSection {
  title: string;
  body: string;
}

const VIVA_QA: { q: string; a: string }[] = [
  {
    q: '1. Why do we use Logistic Regression instead of Linear Regression for binary classification?',
    a: 'Linear regression outputs unbounded real values (-∞, +∞) and violates homoscedasticity for binary targets. Logistic regression maps the linear predictor z = β₀ + β^T X through the sigmoid σ(z) = 1/(1 + e^(-z)), bounding predictions strictly to (0, 1) and optimizing Binary Cross-Entropy via Maximum Likelihood.',
  },
  {
    q: '2. What is the Central Limit Theorem (CLT) and why is it vital for Z-tests?',
    a: 'The CLT states that for independent, identically distributed observations with finite mean μ and variance σ², the sampling distribution of the sample mean x̄ approaches Normal(μ, σ²/n) as n grows (typically n ≥ 30), regardless of the population distribution shape.',
  },
  {
    q: '3. Distinguish between Type I Error (α), Type II Error (β), and p-value.',
    a: 'Type I error (α) is rejecting a true null hypothesis (false positive). Type II error (β) is failing to reject a false null hypothesis (false negative), with statistical power = 1 - β. The p-value is the probability of obtaining a test statistic at least as extreme as observed assuming H₀ is true.',
  },
  {
    q: '4. When should you prefer Welch’s t-test over Student’s pooled t-test?',
    a: 'When comparing two independent groups with unequal population variances (indicated by an F-test or Levene test p < 0.05) or unbalanced sample sizes, Welch’s t-test adjusts the standard error and Welch-Satterthwaite degrees of freedom without assuming equal variances.',
  },
  {
    q: '5. Why do we run One-Way ANOVA instead of multiple pairwise t-tests?',
    a: 'Running k(k-1)/2 separate t-tests inflates the family-wise Type I error rate (1 - (1 - α)^m). One-Way ANOVA tests the global null H₀: μ₁ = μ₂ = ... = μ_k simultaneously using F = MS_between / MS_within, followed by Bonferroni or Tukey post-hoc correction if significant.',
  },
  {
    q: '6. Explain the difference between Stratified Random Sampling and Cluster Sampling.',
    a: 'Stratified sampling divides the population into homogeneous strata and samples proportionally from every stratum to reduce variance. Cluster sampling divides the population into heterogeneous natural clusters, randomly selects a subset of clusters, and surveys all units inside the chosen clusters.',
  },
  {
    q: '7. What does an Odds Ratio of e^β = 1.45 mean in Logistic Regression?',
    a: 'Holding all other predictors constant, a one-unit increase in that feature multiplies the odds P(Y=1)/P(Y=0) by 1.45 (a 45% increase in odds of the positive class).',
  },
  {
    q: '8. How does StatSense AI prevent the AI assistant from hallucinating statistical outputs?',
    a: 'All statistical tests, correlations, and regression metrics are computed deterministically by the verified math engine first. Only computed results are injected as grounded context into the server-side Gemini Interactions API prompt with strict instructions never to fabricate numbers.',
  },
];

const SLIDE_OUTLINE = [
  'Slide 1: Title — StatSense AI: From Statistical Theory to Intelligent Predictions',
  'Slide 2: Problem Statement & Motivation (Bridging B.Sc. Data Science II Theory and Interactive Practice)',
  'Slide 3: System Architecture (React + TypeScript + Recharts Frontend, Express + SQLite + Gemini Server, Python FastAPI Blueprint)',
  'Slide 4: Unit I — Probability Theory, Bayes Theorem & Monte Carlo Convergence',
  'Slide 5: Unit I — Binary Logistic Regression Pipeline (Sigmoid, ROC/AUC, Confusion Matrix)',
  'Slide 6: Unit II — Central Limit Theorem, Confidence Intervals & Error Power Analysis',
  'Slide 7: Unit II — Parametric & Non-Parametric Tests (Z, t, F, Chi-Square, One-Way ANOVA)',
  'Slide 8: Sampling Studio, Data Sanitisation & Exploratory Data Analysis',
  'Slide 9: Python Practicals (1–4) & Automated Academic Reporting',
  'Slide 10: Verification Results, Limitations & Future Scope (PostgreSQL & Live FastAPI)',
];

export const ProjectDocumentationView: React.FC<ProjectDocumentationViewProps> = ({
  activeDataset,
  history,
}) => {
  const [studentName, setStudentName] = useState('B.Sc. Computer Science Candidate');
  const [collegeName, setCollegeName] = useState('Department of Computer Science');
  const [guideName, setGuideName] = useState('Project Supervisor');

  const overview = useMemo(
    () => (activeDataset ? profileDataset(activeDataset.rows, activeDataset.columns) : null),
    [activeDataset]
  );

  const sections: ReportSection[] = useMemo(() => {
    const dsSummary = activeDataset && overview
      ? `Active Workspace Dataset: "${activeDataset.name}" (${activeDataset.isSynthetic ? 'Synthetic Demonstration Cohort' : 'User-Uploaded Real CSV'}), containing ${overview.rowCount} records across ${overview.columnCount} attributes (${overview.dataQualityPct.toFixed(1)}% non-null completeness, ${overview.duplicateRowCount} duplicate rows).`
      : 'No active dataset currently loaded in workspace.';

    const histSummary =
      history.length > 0
        ? history
            .slice(0, 6)
            .map((h) => `• [${h.module}] ${h.title}: ${h.summary}`)
            .join('\n')
        : '• Workspace ready for live hypothesis testing, sampling, and logistic regression runs.';

    return [
      {
        title: '1. Abstract',
        body: `StatSense AI is an end-to-end statistical computing, hypothesis testing, and predictive modeling platform built for the B.Sc. Computer Science (Data Science II) curriculum. It unifies probability theory, binary logistic regression, parametric and non-parametric inference (Z, t, F, Chi-Square, One-Way ANOVA), reproducible sampling techniques, exploratory data analysis, Python practical execution, and grounded Gemini AI interpretation in a single full-stack application.`,
      },
      {
        title: '2. Introduction',
        body: `Statistical literacy requires connecting abstract mathematical formulas—such as cumulative distribution integrals, likelihood ratios, and variance decomposition—to real tabular datasets. StatSense AI bridges theory and execution by pairing exact numerical computation with interactive visualizations and step-by-step derivations.`,
      },
      {
        title: '3. Problem Statement',
        body: `Students and entry-level analysts frequently rely on fragmented calculators or black-box libraries that output p-values without checking assumptions, explaining degrees of freedom, or distinguishing synthetic demo data from real empirical CSV datasets. StatSense AI solves this by delivering transparent, assumption-checked statistical workflows.`,
      },
      {
        title: '4. Objectives',
        body: `(1) Implement exact probability, Bayes theorem, and Monte Carlo simulations. (2) Train and evaluate L2-regularized Logistic Regression with ROC-AUC and threshold tuning. (3) Build a complete Hypothesis Testing Lab covering CLT, CIs, Z-tests, t-tests, F-tests, Chi-Square, and ANOVA with post-hoc tests. (4) Provide reproducible Sampling, EDA/Sanitisation, Python Practicals 1–4, and grounded Gemini explanations.`,
      },
      {
        title: '5. Scope',
        body: `Covers Units I and II of the Data Science II syllabus alongside practical Python data manipulation, SQLite dataset persistence, PostgreSQL-compatible schema design, and automated PDF/DOCX academic report generation.`,
      },
      {
        title: '6. Literature Review Outline',
        body: `Reviews classical frequentist inference (Neyman-Pearson lemma, Fisher's exact and ANOVA variance decomposition), Bayesian belief updating (Laplace/Bayes), Generalized Linear Models (Cox 1958 logistic regression), and modern interactive scientific notebooks.`,
      },
      {
        title: '7. System Requirements',
        body: `Frontend: React 19, TypeScript, Tailwind CSS, Recharts, Lucide Icons, PapaParse, jsPDF, docx. Backend: Node.js 22 + Express + node:sqlite (SQLite), Python 3.11 subprocess runner, and server-side @google/genai SDK. Companion Python FastAPI + Pandas + NumPy + SciPy + Scikit-learn architecture included in python_backend/ with PostgreSQL support.`,
      },
      {
        title: '8. System Architecture',
        body: `Three-tier modular architecture: (1) Presentation Layer (React SPA with 12 domain laboratories), (2) Deterministic Computation & Persistence Layer (exact TypeScript mathematical distributions + Express REST API + SQLite database + Python 3.11 practical executor), and (3) Grounded AI Layer (server-side Gemini Interactions API proxy enforcing explicit user consent).`,
      },
      {
        title: '9. Methodology',
        body: `Continuous probability distributions are evaluated via Lanczos gamma approximation, Acklam inverse normal CDF, and Lentz continued fractions for incomplete beta and gamma functions. Logistic Regression standardizes predictors on the training split (zero leakage) and optimizes L2-regularized binary cross-entropy via Adam.`,
      },
      {
        title: '10. Statistical Analysis',
        body: `${dsSummary}\n\nLogged Analytical Operations:\n${histSummary}`,
      },
      {
        title: '11. Implementation Details',
        body: `All datasets are validated for MIME/extension (.csv), size (≤ 5 MB), and schema integrity before storage in parameterized SQLite tables. Sampling uses deterministic Mulberry32 PRNG seeds for 100% reproducibility. Uploaded CSV files are treated strictly as inert data and never executed.`,
      },
      {
        title: '12. Testing',
        body: `Automated unit tests verify Normal/t/Chi-Square/F critical values and p-values against SciPy reference values, Bayes posterior calculations, Logistic Regression convergence and AUC bounds, EDA duplicate/missing treatments, and seeded sampling reproducibility.`,
      },
      {
        title: '13. Results',
        body: `Every mathematical module produces verified numerical outputs, assumption diagnostics, rejection-region curves, and interactive visualizations ready for academic evaluation.`,
      },
      {
        title: '14. Limitations',
        body: `Browser-uploaded datasets are capped at 20,000 rows for responsive interactive rendering; the container runtime uses Python 3.11 stdlib while full Pandas/SciPy/Scikit-learn microservices run via the included python_backend/ FastAPI deployment target.`,
      },
      {
        title: '15. Future Scope',
        body: `Multi-class Multinomial Logistic Regression, non-parametric Mann-Whitney U and Kruskal-Wallis tests, direct PostgreSQL cloud connection pooling, and collaborative multi-student classroom workspaces.`,
      },
      {
        title: '16. Conclusion',
        body: `StatSense AI successfully unifies undergraduate Data Science statistical theory, reproducible empirical workflows, and responsible AI tutoring into a cohesive, portfolio-grade web platform.`,
      },
      {
        title: '17. References',
        body: `1. Montgomery, D.C. & Runger, G.C. — Applied Statistics and Probability for Engineers.\n2. James, G., Witten, D., Hastie, T., Tibshirani, R. — An Introduction to Statistical Learning.\n3. SciPy & Scikit-learn Official Statistical Documentation.\n4. Abramowitz & Stegun — Handbook of Mathematical Functions.`,
      },
    ];
  }, [activeDataset, overview, history]);

  const exportPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 48;
    const maxWidth = 500;
    let y = 60;

    doc.setFontSize(18);
    doc.text('StatSense AI — Final-Year Data Science II Project Report', margin, y);
    y += 24;
    doc.setFontSize(10);
    doc.text(`Prepared by: ${studentName} | ${collegeName} | Guide: ${guideName}`, margin, y);
    y += 24;

    const addBlock = (heading: string, text: string) => {
      if (y > 740) {
        doc.addPage();
        y = 54;
      }
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text(heading, margin, y);
      y += 16;

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      const lines = doc.splitTextToSize(text, maxWidth);
      for (const line of lines) {
        if (y > 770) {
          doc.addPage();
          y = 54;
        }
        doc.text(line, margin, y);
        y += 14;
      }
      y += 10;
    };

    sections.forEach((s) => addBlock(s.title, s.body));
    addBlock('18. Presentation Slide Outline', SLIDE_OUTLINE.join('\n'));
    addBlock(
      '19. Viva Questions & Answers',
      VIVA_QA.map((v) => `${v.q}\nAnswer: ${v.a}`).join('\n\n')
    );

    doc.save('StatSense_AI_Project_Report.pdf');
  };

  const exportDocx = async () => {
    const children: Paragraph[] = [
      new Paragraph({
        text: 'StatSense AI — B.Sc. Computer Science Final-Year Project Report',
        heading: HeadingLevel.TITLE,
      }),
      new Paragraph({
        children: [
          new TextRun(`Prepared by: ${studentName}  |  ${collegeName}  |  Guide: ${guideName}`),
        ],
      }),
      new Paragraph({ text: '' }),
    ];

    for (const s of sections) {
      children.push(
        new Paragraph({ text: s.title, heading: HeadingLevel.HEADING_1 }),
        new Paragraph({ text: s.body }),
        new Paragraph({ text: '' })
      );
    }

    children.push(new Paragraph({ text: 'Presentation Outline', heading: HeadingLevel.HEADING_1 }));
    SLIDE_OUTLINE.forEach((sl) => children.push(new Paragraph({ text: sl })));

    children.push(new Paragraph({ text: 'Viva Voce Questions & Answers', heading: HeadingLevel.HEADING_1 }));
    VIVA_QA.forEach((v) => {
      children.push(
        new Paragraph({ children: [new TextRun({ text: v.q, bold: true })] }),
        new Paragraph({ text: v.a }),
        new Paragraph({ text: '' })
      );
    });

    const doc = new Document({ sections: [{ children }] });
    const blob = await Packer.toBlob(doc);
    saveAs(blob, 'StatSense_AI_Project_Report.docx');
  };

  return (
    <div className="space-y-6">
      {/* Export Header */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1424] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="text-lg font-display font-semibold text-slate-100">
                Final-Year Project Report & Viva Documentation
              </h2>
              <p className="text-xs text-slate-400">
                Dynamically incorporates your active dataset statistics and logged workspace results.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={exportPdf}
              className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-medium text-white transition-colors"
            >
              <FileDown className="h-3.5 w-3.5" />
              Export PDF
            </button>
            <button
              onClick={exportDocx}
              className="flex items-center gap-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 px-3.5 py-2 text-xs font-medium text-white transition-colors"
            >
              <FileText className="h-3.5 w-3.5" />
              Export DOCX
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">Student Name</span>
            <input type="text" value={studentName} onChange={(e) => setStudentName(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Institution / Department</span>
            <input type="text" value={collegeName} onChange={(e) => setCollegeName(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Project Guide</span>
            <input type="text" value={guideName} onChange={(e) => setGuideName(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3 py-2 text-slate-100" />
          </label>
        </div>
      </div>

      {/* 17 Report Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sections.map((s) => (
          <div key={s.title} className="rounded-xl border border-slate-800 bg-[#0D1424] p-5">
            <h3 className="text-sm font-display font-semibold text-cyan-300">{s.title}</h3>
            <p className="mt-2 text-xs text-slate-300 leading-relaxed whitespace-pre-line">
              {s.body}
            </p>
          </div>
        ))}
      </div>

      {/* Presentation Outline & Viva Q&A */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0D1424] p-5">
          <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
            10-Slide Project Presentation Outline
          </h3>
          <ul className="space-y-2 text-xs text-slate-300">
            {SLIDE_OUTLINE.map((slide) => (
              <li key={slide} className="rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2">
                {slide}
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0D1424] p-5">
          <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
            Viva Voce Questions & Model Answers
          </h3>
          <div className="space-y-3">
            {VIVA_QA.map((item) => (
              <div key={item.q} className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5 text-xs">
                <div className="font-semibold text-slate-100">{item.q}</div>
                <p className="mt-1.5 text-slate-300 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
