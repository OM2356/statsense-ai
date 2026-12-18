export type ModuleId =
  | 'dashboard'
  | 'datasets'
  | 'probability'
  | 'logistic'
  | 'hypothesis'
  | 'sampling'
  | 'eda'
  | 'visualizations'
  | 'practicals'
  | 'assistant'
  | 'documentation'
  | 'settings';

export interface HistoryEntry {
  id: string;
  module: string;
  title: string;
  datasetName: string;
  summary: string;
  result?: unknown;
  createdAt: string;
}

export interface HealthInfo {
  status: string;
  runtime: string;
  database: string;
  pythonVersion: string | null;
  pandasAvailable: boolean;
  geminiConfigured: boolean;
  serverless?: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  read: boolean;
}
