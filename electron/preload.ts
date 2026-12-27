import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type {
  BatchRecognizedPaper,
  GeneratedPaperSummary,
} from './paperIntelligence';
import type {
  AppData,
  AutoUpdateEvent,
  FeedPaperItem,
  GeminiConfig,
  UpdateConfig,
  UserProfile,
  WeatherSnapshot,
} from './types';

export interface LuminaAPI {
  getAppInfo: () => Promise<{
    version: string;
    dataDir: string;
    defaultDataDir: string;
    isCustomDataDir: boolean;
    platform: string;
    isPortable: boolean;
  }>;
  authStatus: () => Promise<{ hasAccounts: boolean; user: UserProfile | null; knownUsernames: string[] }>;
  authRegister: (params: { username: string; password: string; displayId?: string; remember?: boolean }) => Promise<UserProfile>;
  authLogin: (params: { username: string; password: string; remember?: boolean }) => Promise<UserProfile>;
  authLogout: () => Promise<{ ok: boolean }>;
  authUpdateProfile: (params: { displayId?: string; username?: string; avatarPath?: string | null }) => Promise<UserProfile>;
  authChangePassword: (params: { oldPassword: string; newPassword: string }) => Promise<{ ok: boolean }>;
  pickAvatar: () => Promise<{ canceled: boolean; user?: UserProfile }>;
  loadData: () => Promise<AppData>;
  saveData: (data: AppData) => Promise<{ ok: boolean }>;
  exportBackup: () => Promise<{ canceled: boolean; filePath?: string }>;
  importBackup: () => Promise<{ canceled: boolean; data?: AppData }>;
  openDataFolder: () => Promise<void>;
  changeDataDir: () => Promise<{ canceled: boolean; dataDir?: string; isCustomDataDir?: boolean }>;
  resetDataDir: () => Promise<{ dataDir: string; isCustomDataDir: boolean }>;
  pickAndCopyPdf: (copyToLibrary: boolean) => Promise<{ canceled: boolean; filePath?: string }>;
  getDroppedFilePath: (file: File) => string;
  importPdfByPath: (sourcePath: string, copyToLibrary: boolean) => Promise<{ ok: boolean; filePath?: string }>;
  batchPickAndRecognizePapers: (params: {
    copyToLibrary: boolean;
    defaultAiId?: string;
    defaultAiName?: string;
  }) => Promise<{ canceled: boolean; papers: BatchRecognizedPaper[] }>;
  batchRecognizeDroppedPaths: (params: {
    filePaths: string[];
    copyToLibrary: boolean;
    defaultAiId?: string;
    defaultAiName?: string;
  }) => Promise<{ papers: BatchRecognizedPaper[] }>;
  generatePaperSummary: (params: {
    title: string;
    journal?: string;
    year?: string;
    abstract?: string;
    defaultAiId?: string;
    defaultAiName?: string;
  }) => Promise<GeneratedPaperSummary>;
  smartFetchDailyPapers: (params: {
    projectName: string;
    projectField: string;
    projectSubtitle?: string;
    projectGoals?: string;
    userCustomIntent?: string;
    manualKeywords?: string[];
    sources: Array<'OpenAlex' | 'Crossref' | 'arXiv'>;
    daysWindow: 7 | 30 | 90;
  }) => Promise<{
    items: FeedPaperItem[];
    generatedKeywords: string[];
    synthesizedIntent: string;
    errors: string[];
  }>;
  onImportProgress: (
    callback: (payload: { current: number; total: number; label: string }) => void
  ) => () => void;
  saveTextExport: (params: { defaultName: string; content: string; ext: 'csv' | 'md' | 'bib' }) => Promise<{ canceled: boolean; filePath?: string }>;
  pickWallpaper: () => Promise<{ canceled: boolean; filePath?: string; dataUrl?: string }>;
  readWallpaper: (filePath: string) => Promise<{ ok: boolean; dataUrl?: string }>;
  openLocalFile: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  readPdfBytes: (filePath: string) => Promise<{ ok: boolean; data?: Uint8Array; error?: string }>;
  openExternal: (url: string) => Promise<void>;
  fetchWeather: (city: string) => Promise<WeatherSnapshot>;
  fetchDailyPapers: (params: {
    keywords: string[];
    sources: Array<'OpenAlex' | 'Crossref' | 'arXiv'>;
    daysWindow: 7 | 30 | 90;
  }) => Promise<{ items: FeedPaperItem[]; errors: string[] }>;
  lookupPaperMetadata: (query: string) => Promise<{
    title: string;
    authors: string;
    journal: string;
    year: string;
    doi?: string;
    url?: string;
    abstract?: string;
    citations?: number;
  }>;
  callGemini: (params: {
    config: GeminiConfig;
    messages: Array<{ role: 'user' | 'assistant'; content: string }>;
    contextText?: string;
  }) => Promise<{ reply: string; model: string }>;
  checkUpdate: (config?: UpdateConfig) => Promise<AutoUpdateEvent>;
  downloadUpdate: () => Promise<{ ok: boolean; error?: string }>;
  installUpdate: () => Promise<void>;
  onUpdaterStatus: (callback: (event: AutoUpdateEvent) => void) => () => void;
}

const api: LuminaAPI = {
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  authStatus: () => ipcRenderer.invoke('auth:status'),
  authRegister: (params) => ipcRenderer.invoke('auth:register', params),
  authLogin: (params) => ipcRenderer.invoke('auth:login', params),
  authLogout: () => ipcRenderer.invoke('auth:logout'),
  authUpdateProfile: (params) => ipcRenderer.invoke('auth:update-profile', params),
  authChangePassword: (params) => ipcRenderer.invoke('auth:change-password', params),
  pickAvatar: () => ipcRenderer.invoke('auth:pick-avatar'),
  loadData: () => ipcRenderer.invoke('store:load'),
  saveData: (data) => ipcRenderer.invoke('store:save', data),
  exportBackup: () => ipcRenderer.invoke('store:export-backup'),
  importBackup: () => ipcRenderer.invoke('store:import-backup'),
  openDataFolder: () => ipcRenderer.invoke('app:open-data-folder'),
  changeDataDir: () => ipcRenderer.invoke('app:change-data-dir'),
  resetDataDir: () => ipcRenderer.invoke('app:reset-data-dir'),
  pickAndCopyPdf: (copyToLibrary) => ipcRenderer.invoke('file:pick-pdf', copyToLibrary),
  getDroppedFilePath: (file: File) => {
    try {
      return webUtils?.getPathForFile ? webUtils.getPathForFile(file) : '';
    } catch {
      return '';
    }
  },
  importPdfByPath: (sourcePath, copyToLibrary) =>
    ipcRenderer.invoke('file:import-pdf-path', sourcePath, copyToLibrary),
  batchPickAndRecognizePapers: (params) =>
    ipcRenderer.invoke('file:batch-pick-recognize', params),
  batchRecognizeDroppedPaths: (params) =>
    ipcRenderer.invoke('file:batch-drop-recognize', params),
  generatePaperSummary: (params) =>
    ipcRenderer.invoke('service:generate-paper-summary', params),
  smartFetchDailyPapers: (params) =>
    ipcRenderer.invoke('service:smart-daily-papers', params),
  onImportProgress: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { current: number; total: number; label: string }
    ) => callback(payload);
    ipcRenderer.on('import:progress', listener);
    return () => ipcRenderer.removeListener('import:progress', listener);
  },
  saveTextExport: (params) => ipcRenderer.invoke('file:save-text-export', params),
  pickWallpaper: () => ipcRenderer.invoke('file:pick-wallpaper'),
  readWallpaper: (filePath) => ipcRenderer.invoke('file:read-wallpaper', filePath),
  openLocalFile: (filePath) => ipcRenderer.invoke('file:open-local', filePath),
  readPdfBytes: (filePath) => ipcRenderer.invoke('file:read-pdf-bytes', filePath),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  fetchWeather: (city) => ipcRenderer.invoke('service:weather', city),
  fetchDailyPapers: (params) => ipcRenderer.invoke('service:daily-papers', params),
  lookupPaperMetadata: (query) => ipcRenderer.invoke('service:lookup-paper', query),
  callGemini: (params) => ipcRenderer.invoke('service:gemini-chat', params),
  checkUpdate: (config) => ipcRenderer.invoke('app:check-update', config),
  downloadUpdate: () => ipcRenderer.invoke('app:download-update'),
  installUpdate: () => ipcRenderer.invoke('app:install-update'),
  onUpdaterStatus: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: AutoUpdateEvent) => callback(payload);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },
};

contextBridge.exposeInMainWorld('luminaAPI', api);
