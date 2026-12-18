import {
  BarChart3,
  BookOpen,
  Bot,
  Calculator,
  Database,
  FileCode2,
  FlaskConical,
  LayoutDashboard,
  Settings,
  Shuffle,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import React from 'react';
import { ModuleId } from '../types';

interface SidebarProps {
  activeModule: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavGroup {
  label: string;
  items: { id: ModuleId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'datasets', label: 'Dataset Manager', icon: Database },
    ],
  },
  {
    label: 'Unit I · Probability & ML',
    items: [
      { id: 'probability', label: 'Probability Lab', icon: Calculator },
      { id: 'logistic', label: 'Logistic Regression', icon: TrendingUp },
    ],
  },
  {
    label: 'Unit II · Inference',
    items: [
      { id: 'hypothesis', label: 'Hypothesis Testing', icon: FlaskConical },
      { id: 'sampling', label: 'Sampling Studio', icon: Shuffle },
    ],
  },
  {
    label: 'Data & Visuals',
    items: [
      { id: 'eda', label: 'Data Cleaning & EDA', icon: SlidersHorizontal },
      { id: 'visualizations', label: 'Visualization Studio', icon: BarChart3 },
    ],
  },
  {
    label: 'Academics & AI',
    items: [
      { id: 'practicals', label: 'Python Practical Lab', icon: FileCode2 },
      { id: 'assistant', label: 'AI Statistics Tutor', icon: Bot },
      { id: 'documentation', label: 'Project & Viva Docs', icon: BookOpen },
      { id: 'settings', label: 'Settings & Privacy', icon: Settings },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelectModule,
  mobileOpen,
  onCloseMobile,
}) => {
  const navContent = (
    <div className="flex h-full flex-col bg-[#0A101E] border-r border-slate-800/80">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
        <button
          onClick={() => {
            onSelectModule('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-md"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 via-purple-500 to-cyan-400 text-white font-display font-bold text-sm">
            S
          </div>
          <div>
            <div className="font-display text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap">
              StatSense AI
            </div>
            <div className="text-[11px] text-slate-400 whitespace-nowrap">
              Data Science II Suite
            </div>
          </div>
        </button>

        <button
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary Navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-500">
              {group.label}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <li key={item.id}>
                    <button
                      onClick={() => {
                        onSelectModule(item.id);
                        onCloseMobile();
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                        active
                          ? 'bg-blue-500/15 text-cyan-300 border border-blue-500/30'
                          : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-cyan-400' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="px-4 py-3 border-t border-slate-800/80 text-[11px] text-slate-500 leading-relaxed">
        B.Sc. Computer Science
        <span className="mx-1.5 text-slate-700">·</span>
        Final Year Project
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{navContent}</aside>

      {/* Mobile slide-over */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-68 max-w-[85vw] h-full">{navContent}</aside>
        </div>
      )}
    </>
  );
};
