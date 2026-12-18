import React, { useCallback, useEffect, useState } from 'react';
import { AiAssistantView } from './components/AiAssistantView';
import { DashboardView } from './components/DashboardView';
import { DataCleaningEdaView } from './components/DataCleaningEdaView';
import { DatasetManagerView } from './components/DatasetManagerView';
import { HypothesisTestingView } from './components/HypothesisTestingView';
import { LogisticRegressionView } from './components/LogisticRegressionView';
import { ProbabilityLabView } from './components/ProbabilityLabView';
import { ProjectDocumentationView } from './components/ProjectDocumentationView';
import { PythonPracticalLabView } from './components/PythonPracticalLabView';
import { SamplingStudioView } from './components/SamplingStudioView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { VisualizationStudioView } from './components/VisualizationStudioView';
import { DatasetRecord, SYNTHETIC_DATASETS } from './data/sampleDatasets';
import { apiUrl } from './lib/api';
import { HealthInfo, HistoryEntry, ModuleId, NotificationItem } from './types';

const VALID_MODULES: ModuleId[] = [
  'dashboard',
  'datasets',
  'probability',
  'logistic',
  'hypothesis',
  'sampling',
  'eda',
  'visualizations',
  'practicals',
  'assistant',
  'documentation',
  'settings',
];

const LS_DATASETS_KEY = 'statsense_user_datasets_v1';
const LS_HISTORY_KEY = 'statsense_history_v1';

function readModuleFromPath(): ModuleId {
  const seg = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase() as ModuleId;
  return VALID_MODULES.includes(seg) ? seg : 'dashboard';
}

function readLocalDatasets(): DatasetRecord[] {
  try {
    const raw = localStorage.getItem(LS_DATASETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalDatasets(userDatasets: DatasetRecord[]) {
  try {
    localStorage.setItem(LS_DATASETS_KEY, JSON.stringify(userDatasets.filter((d) => !d.isSynthetic)));
  } catch {
    // ignore storage quota errors
  }
}

function readLocalHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(LS_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(items: HistoryEntry[]) {
  try {
    localStorage.setItem(LS_HISTORY_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>(() => readModuleFromPath());
  const [mobileOpen, setMobileOpen] = useState(false);
  const [datasets, setDatasets] = useState<DatasetRecord[]>(SYNTHETIC_DATASETS);
  const [activeDatasetId, setActiveDatasetId] = useState<string>(SYNTHETIC_DATASETS[0].id);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [consentGiven, setConsentGiven] = useState(false);
  const [consentUpdatedAt, setConsentUpdatedAt] = useState<string | null>(null);
  const [consentSaving, setConsentSaving] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const handleSelectModule = useCallback((id: ModuleId) => {
    setActiveModule(id);
    const nextPath = id === 'dashboard' ? '/' : `/${id}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ module: id }, '', nextPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => setActiveModule(readModuleFromPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const pushNotification = useCallback((title: string, detail: string) => {
    setNotifications((prev) => [
      {
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        detail,
        timestamp: new Date().toISOString(),
        read: false,
      },
      ...prev.slice(0, 19),
    ]);
  }, []);

  const loadWorkspace = useCallback(async () => {
    try {
      const [dsRes, histRes, healthRes, consentRes] = await Promise.all([
        fetch(apiUrl('/api/datasets')),
        fetch(apiUrl('/api/history')),
        fetch(apiUrl('/api/health')),
        fetch(apiUrl('/api/ai/consent'), { credentials: 'include' }),
      ]);

      let isServerless = false;
      if (healthRes.ok) {
        const hData: HealthInfo = await healthRes.json();
        setHealth(hData);
        isServerless = Boolean(hData.serverless);
      }

      if (consentRes.ok) {
        const cData = await consentRes.json();
        setConsentGiven(cData.consentGiven === true);
        setConsentUpdatedAt(typeof cData.updatedAt === 'string' ? cData.updatedAt : null);
      }

      if (dsRes.ok) {
        const dsData = await dsRes.json();
        isServerless = isServerless || Boolean(dsData.serverless);
        const serverDatasets: DatasetRecord[] = Array.isArray(dsData.datasets)
          ? dsData.datasets
          : SYNTHETIC_DATASETS;
        const merged = isServerless
          ? [...readLocalDatasets(), ...serverDatasets]
          : serverDatasets;
        if (merged.length > 0) {
          setDatasets(merged);
          setActiveDatasetId((prev) =>
            merged.some((d) => d.id === prev) ? prev : merged[0].id
          );
        }
      }

      if (histRes.ok) {
        const histData = await histRes.json();
        const serverHist: HistoryEntry[] = Array.isArray(histData.history) ? histData.history : [];
        setHistory(isServerless || histData.serverless ? readLocalHistory() : serverHist);
      }
    } catch {
      const localDs = readLocalDatasets();
      if (localDs.length > 0) {
        setDatasets([...localDs, ...SYNTHETIC_DATASETS]);
      }
      setHistory(readLocalHistory());
    } finally {
      setLoading(false);
    }
  }, []);

  const handleToggleConsent = useCallback(
    async (next: boolean) => {
      setConsentSaving(true);
      try {
        const resp = await fetch(apiUrl('/api/ai/consent'), {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'StatSense',
          },
          body: JSON.stringify({ consentGiven: next }),
        });
        if (resp.ok) {
          const data = await resp.json();
          const verified = data.consentGiven === true;
          setConsentGiven(verified);
          setConsentUpdatedAt(typeof data.updatedAt === 'string' ? data.updatedAt : null);
          pushNotification(
            verified ? 'External AI Consent Enabled' : 'External AI Consent Disabled',
            verified
              ? 'Aggregated statistical summaries may now be shared when "Include Computed Context" is checked.'
              : 'Computed dataset context sharing is OFF.'
          );
        }
      } finally {
        setConsentSaving(false);
      }
    },
    [pushNotification]
  );

  const handleWithdrawConsent = useCallback(async () => {
    setConsentSaving(true);
    try {
      const resp = await fetch(apiUrl('/api/ai/consent'), {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'StatSense',
        },
      });
      if (resp.ok) {
        const data = await resp.json();
        setConsentGiven(false);
        setConsentUpdatedAt(typeof data.updatedAt === 'string' ? data.updatedAt : null);
        pushNotification(
          'External AI Consent Withdrawn',
          'Consent revoked on server. Future computed-context requests to Gemini are blocked.'
        );
      }
    } finally {
      setConsentSaving(false);
    }
  }, [pushNotification]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const activeDataset =
    datasets.find((d) => d.id === activeDatasetId) ?? datasets[0] ?? null;

  const logHistoryEvent = useCallback(
    async (module: string, title: string, summary: string, result?: unknown) => {
      try {
        const resp = await fetch(apiUrl('/api/history'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            module,
            title,
            datasetName: activeDataset?.name ?? 'Manual Input',
            summary,
            result,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          setHistory((prev) => {
            const next = [data.entry, ...prev];
            if (health?.serverless || data.serverless) writeLocalHistory(next);
            return next;
          });
        }
      } catch {
        const fallbackEntry: HistoryEntry = {
          id: `hist-${Date.now()}`,
          module,
          title,
          datasetName: activeDataset?.name ?? 'Manual Input',
          summary,
          result,
          createdAt: new Date().toISOString(),
        };
        setHistory((prev) => {
          const next = [fallbackEntry, ...prev];
          writeLocalHistory(next);
          return next;
        });
      }
      pushNotification(title, summary);
    },
    [activeDataset?.name, health?.serverless, pushNotification]
  );

  const handleDatasetUploaded = (ds: DatasetRecord) => {
    setDatasets((prev) => {
      const next = [ds, ...prev];
      if (health?.serverless) writeLocalDatasets(next);
      return next;
    });
    setActiveDatasetId(ds.id);
    pushNotification('CSV Dataset Uploaded', `${ds.name} (${ds.rows.length} rows)`);
    if (!health?.serverless) {
      loadWorkspace();
    }
  };

  const handleDeleteDataset = async (id: string) => {
    const resp = await fetch(apiUrl(`/api/datasets/${id}`), { method: 'DELETE' });
    if (resp.ok) {
      setDatasets((prev) => {
        const remaining = prev.filter((d) => d.id !== id);
        if (health?.serverless) writeLocalDatasets(remaining);
        if (activeDatasetId === id && remaining.length > 0) {
          setActiveDatasetId(remaining[0].id);
        }
        return remaining;
      });
      pushNotification('Dataset Deleted', 'Uploaded dataset removed.');
    }
  };

  const handleSaveCleanedDataset = async (updated: DatasetRecord) => {
    const resp = await fetch(apiUrl(`/api/datasets/${updated.id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: updated.name,
        description: updated.description,
        columns: updated.columns,
        rows: updated.rows,
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      const saved: DatasetRecord = data.dataset;
      setDatasets((prev) => {
        const exists = prev.some((d) => d.id === saved.id);
        const next = exists ? prev.map((d) => (d.id === saved.id ? saved : d)) : [saved, ...prev];
        if (health?.serverless || data.serverless) writeLocalDatasets(next);
        return next;
      });
      setActiveDatasetId(saved.id);
      await logHistoryEvent(
        'Data Cleaning & EDA',
        'Sanitised Dataset Saved',
        `${saved.name}: ${saved.rows.length} rows × ${saved.columns.length} columns`
      );
    }
  };

  const handleClearUploadedDatasets = async () => {
    await fetch(apiUrl('/api/datasets'), { method: 'DELETE' });
    writeLocalDatasets([]);
    await loadWorkspace();
    pushNotification('Workspace Cleared', 'All uploaded CSV datasets deleted.');
  };

  const handleClearHistory = async () => {
    await fetch(apiUrl('/api/history'), { method: 'DELETE' });
    writeLocalHistory([]);
    setHistory([]);
    pushNotification('History Cleared', 'Analysis history table emptied.');
  };

  return (
    <div className="flex min-h-screen bg-[#070B14] text-slate-100">
      <Sidebar
        activeModule={activeModule}
        onSelectModule={handleSelectModule}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex flex-1 flex-col min-w-0">
        <TopBar
          activeModule={activeModule}
          activeDataset={activeDataset}
          notifications={notifications}
          onMarkAllRead={() =>
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
          }
          onSelectModule={handleSelectModule}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-24 rounded-xl border border-slate-800 bg-[#0D1424] animate-pulse"
                />
              ))}
            </div>
          ) : (
            <>
              {activeModule === 'dashboard' && (
                <DashboardView
                  activeDataset={activeDataset}
                  datasets={datasets}
                  history={history}
                  onSelectDataset={setActiveDatasetId}
                  onSelectModule={handleSelectModule}
                />
              )}
              {activeModule === 'datasets' && (
                <DatasetManagerView
                  datasets={datasets}
                  activeDatasetId={activeDatasetId}
                  onSelectDataset={setActiveDatasetId}
                  onDatasetUploaded={handleDatasetUploaded}
                  onDeleteDataset={handleDeleteDataset}
                />
              )}
              {activeModule === 'probability' && <ProbabilityLabView />}
              {activeModule === 'logistic' && (
                <LogisticRegressionView
                  activeDataset={activeDataset}
                  onLogRun={(title, summary, res) =>
                    logHistoryEvent('Logistic Regression', title, summary, res)
                  }
                />
              )}
              {activeModule === 'hypothesis' && (
                <HypothesisTestingView
                  activeDataset={activeDataset}
                  onLogTest={(title, summary, res) =>
                    logHistoryEvent('Hypothesis Testing', title, summary, res)
                  }
                />
              )}
              {activeModule === 'sampling' && (
                <SamplingStudioView
                  activeDataset={activeDataset}
                  onLogSampling={(title, summary) =>
                    logHistoryEvent('Sampling Studio', title, summary)
                  }
                />
              )}
              {activeModule === 'eda' && (
                <DataCleaningEdaView
                  activeDataset={activeDataset}
                  onSaveCleanedDataset={handleSaveCleanedDataset}
                />
              )}
              {activeModule === 'visualizations' && (
                <VisualizationStudioView activeDataset={activeDataset} />
              )}
              {activeModule === 'practicals' && (
                <PythonPracticalLabView
                  activeDataset={activeDataset}
                  pandasAvailable={Boolean(health?.pandasAvailable)}
                />
              )}
              {activeModule === 'assistant' && (
                <AiAssistantView
                  activeDataset={activeDataset}
                  history={history}
                  consentGiven={consentGiven}
                  consentUpdatedAt={consentUpdatedAt}
                  consentSaving={consentSaving}
                  onToggleConsent={handleToggleConsent}
                  onWithdrawConsent={handleWithdrawConsent}
                  geminiConfigured={Boolean(health?.geminiConfigured)}
                />
              )}
              {activeModule === 'documentation' && (
                <ProjectDocumentationView activeDataset={activeDataset} history={history} />
              )}
              {activeModule === 'settings' && (
                <SettingsView
                  health={health}
                  consentGiven={consentGiven}
                  consentUpdatedAt={consentUpdatedAt}
                  consentSaving={consentSaving}
                  onToggleConsent={handleToggleConsent}
                  onWithdrawConsent={handleWithdrawConsent}
                  onClearUploadedDatasets={handleClearUploadedDatasets}
                  onClearHistory={handleClearHistory}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
