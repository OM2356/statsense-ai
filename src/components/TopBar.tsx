import { Bell, CheckCheck, Menu, Search, Upload } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { DatasetRecord } from '../data/sampleDatasets';
import { ModuleId, NotificationItem } from '../types';

interface TopBarProps {
  activeModule: ModuleId;
  activeDataset: DatasetRecord | null;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onSelectModule: (id: ModuleId) => void;
  onOpenMobileMenu: () => void;
}

const SEARCH_INDEX: { title: string; subtitle: string; module: ModuleId }[] = [
  { title: 'Dashboard Overview', subtitle: 'KPIs, distributions & correlation heatmap', module: 'dashboard' },
  { title: 'Upload CSV Dataset', subtitle: 'Dataset Manager & SQLite storage', module: 'datasets' },
  { title: 'Bayes Theorem & Probability', subtitle: 'Unit I · Classical, Empirical, Conditional, Monte Carlo', module: 'probability' },
  { title: 'Logistic Regression Pipeline', subtitle: 'Unit I · Sigmoid, ROC/AUC, Confusion Matrix', module: 'logistic' },
  { title: 'Central Limit Theorem Simulator', subtitle: 'Unit II · Sampling distributions & Standard Error', module: 'hypothesis' },
  { title: 'Confidence Intervals (1 & 2 Means)', subtitle: 'Unit II · Interval estimation', module: 'hypothesis' },
  { title: 'Z-Tests (Means & Proportions)', subtitle: 'Unit II · Large sample hypothesis tests', module: 'hypothesis' },
  { title: 't-Tests & F-Test for Variances', subtitle: 'Unit II · One-sample, Independent, Paired t-test', module: 'hypothesis' },
  { title: 'Chi-Square Tests', subtitle: 'Unit II · Variance, Goodness-of-Fit, Independence', module: 'hypothesis' },
  { title: 'One-Way ANOVA & Post-Hoc', subtitle: 'Unit II · F-statistic, SS_between, Bonferroni', module: 'hypothesis' },
  { title: 'Sampling Studio', subtitle: 'SRS, Stratified, Systematic, Cluster, Multistage', module: 'sampling' },
  { title: 'Data Cleaning & EDA', subtitle: 'Missing values, duplicates, outliers, Group-By', module: 'eda' },
  { title: 'Visualization Studio', subtitle: 'Histogram, Box Plot, Scatter, Pie, Heatmap', module: 'visualizations' },
  { title: 'Python Practicals 1–4', subtitle: 'Data Science II source code & live execution', module: 'practicals' },
  { title: 'AI Statistics Tutor', subtitle: 'Gemini-powered interpretation & code help', module: 'assistant' },
  { title: 'Final-Year Report & Viva Q&A', subtitle: 'PDF & DOCX academic documentation export', module: 'documentation' },
];

const MODULE_TITLES: Record<ModuleId, string> = {
  dashboard: 'Workspace / Overview Dashboard',
  datasets: 'Workspace / Dataset Manager',
  probability: 'Unit I / Probability Lab',
  logistic: 'Unit I / Logistic Regression Lab',
  hypothesis: 'Unit II / Hypothesis Testing Lab',
  sampling: 'Unit II / Sampling Studio',
  eda: 'Data & Visuals / Sanitisation & EDA',
  visualizations: 'Data & Visuals / Visualization Studio',
  practicals: 'Academics / Python Practical Lab',
  assistant: 'Academics / AI Statistics Tutor',
  documentation: 'Academics / Project Report & Viva',
  settings: 'System / Settings & Privacy',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeModule,
  activeDataset,
  notifications,
  onMarkAllRead,
  onSelectModule,
  onOpenMobileMenu,
}) => {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return SEARCH_INDEX.filter(
      (item) =>
        item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [query]);

  return (
    <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#070B14]/90 px-4 sm:px-6 backdrop-blur-md">
      {/* Left: Mobile toggle + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
          className="lg:hidden rounded-lg p-2 text-slate-300 hover:bg-slate-800"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <div className="text-sm font-display font-semibold text-slate-100 truncate">
            {MODULE_TITLES[activeModule]}
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 truncate">
            <span>
              Active:{' '}
              <span className="text-slate-200 font-medium">
                {activeDataset ? activeDataset.name : 'No dataset selected'}
              </span>
            </span>
            {activeDataset && (
              <>
                <span aria-hidden="true">·</span>
                <span className={activeDataset.isSynthetic ? 'text-amber-300' : 'text-cyan-300'}>
                  {activeDataset.isSynthetic ? 'Synthetic Demo Data' : 'User CSV Data'}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right: Search, Notifications, Upload CTA, Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <div className="relative hidden md:block w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            placeholder="Search tests, labs, practicals..."
            aria-label="Search modules and tests"
            className="w-full rounded-lg border border-slate-800 bg-[#0D1424] py-1.5 pl-8.5 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500/60 focus:outline-none"
          />
          {searchFocused && filteredResults.length > 0 && (
            <div className="absolute right-0 mt-1.5 w-80 rounded-xl border border-slate-800 bg-[#0D1424] p-1.5 shadow-xl z-40">
              {filteredResults.map((res) => (
                <button
                  key={res.title}
                  onMouseDown={() => {
                    onSelectModule(res.module);
                    setQuery('');
                  }}
                  className="w-full rounded-lg px-3 py-2 text-left hover:bg-slate-800/80 transition-colors"
                >
                  <div className="text-xs font-medium text-slate-100">{res.title}</div>
                  <div className="text-[11px] text-slate-400">{res.subtitle}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Activity notifications"
            className="relative rounded-lg border border-slate-800 bg-[#0D1424] p-2 text-slate-300 hover:bg-slate-800/80 hover:text-white transition-colors"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-500 px-1 text-[10px] font-mono font-semibold text-slate-950">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-800 bg-[#0D1424] shadow-2xl z-40">
              <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-slate-100">Session Activity</span>
                {unreadCount > 0 && (
                  <button
                    onClick={onMarkAllRead}
                    className="flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark read
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70">
                {notifications.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-slate-400">
                    No activity recorded yet. Upload a CSV or run an analysis.
                  </div>
                ) : (
                  notifications.slice(0, 8).map((n) => (
                    <div key={n.id} className="px-3.5 py-2.5 text-xs">
                      <div className="font-medium text-slate-200">{n.title}</div>
                      <div className="text-slate-400 mt-0.5">{n.detail}</div>
                      <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                        {new Date(n.timestamp).toLocaleTimeString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Upload CSV Primary Action */}
        <button
          onClick={() => onSelectModule('datasets')}
          className="hidden sm:flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Upload className="h-3.5 w-3.5" />
          Upload CSV
        </button>

        {/* Profile */}
        <div className="relative">
          <button
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-label="Researcher profile"
            className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0D1424] p-1 pr-2.5 hover:bg-slate-800/70 transition-colors"
          >
            <img
              src="/src/assets/images/analyst_avatar_1797604604434.jpg"
              alt="Data Science Researcher"
              referrerPolicy="no-referrer"
              className="h-7 w-7 rounded-md object-cover bg-slate-800"
            />
            <span className="hidden xl:inline text-xs font-medium text-slate-200 whitespace-nowrap">
              B.Sc. DS Lab
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-800 bg-[#0D1424] p-3.5 shadow-2xl z-40 text-xs">
              <div className="font-semibold text-slate-100">Final-Year Research Workspace</div>
              <div className="text-slate-400 mt-0.5">B.Sc. Computer Science · Data Science II</div>
              <div className="mt-3 pt-3 border-t border-slate-800 space-y-2">
                <button
                  onClick={() => {
                    onSelectModule('documentation');
                    setProfileOpen(false);
                  }}
                  className="w-full text-left text-slate-300 hover:text-cyan-300 py-1"
                >
                  Open Project Report & Viva Docs
                </button>
                <button
                  onClick={() => {
                    onSelectModule('settings');
                    setProfileOpen(false);
                  }}
                  className="w-full text-left text-slate-300 hover:text-cyan-300 py-1"
                >
                  Data Storage & AI Consent Settings
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
