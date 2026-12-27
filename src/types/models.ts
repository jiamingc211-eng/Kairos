export type ThemeId =
  | 'kairos-blue'
  | 'morning-grove'
  | 'sunrise-peach'
  | 'sea-salt'
  | 'deep-forest';

export type PaperStatus = 'unread' | 'reading' | 'read' | 'key';

export interface LiteratureItem {
  id: string;
  projectId: string;
  title: string;
  authors: string;
  journal: string;
  year: string;
  doi?: string;
  url?: string;
  pdfPath?: string;
  abstract?: string;
  summary?: string;
  summaryProblem?: string;
  summaryMethod?: string;
  summaryConclusion?: string;
  tags: string[];
  status: PaperStatus;
  rating: number;
  readingSeconds: number;
  citations?: number;
  notes: string;
  aiSummary?: string;
  addedAt: string;
  updatedAt: string;
}

export type ExperimentStatus = 'planned' | 'running' | 'completed' | 'review';
export type PriorityLevel = 'high' | 'medium' | 'low';

export interface ExperimentStep {
  id: string;
  text: string;
  done: boolean;
}

export interface ExperimentItem {
  id: string;
  projectId: string;
  title: string;
  hypothesis: string;
  status: ExperimentStatus;
  priority: PriorityLevel;
  startDate: string;
  dueDate: string;
  steps: ExperimentStep[];
  parameters: string;
  observations: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeedPaperItem {
  id: string;
  title: string;
  authors: string;
  journal: string;
  publishedDate: string;
  doi?: string;
  url?: string;
  abstract?: string;
  source: 'OpenAlex' | 'Crossref' | 'arXiv';
  citations?: number;
  aiSummary?: string;
  savedToLibrary?: boolean;
}

export interface FeedConfig {
  keywords: string[];
  sources: Array<'OpenAlex' | 'Crossref' | 'arXiv'>;
  daysWindow: 7 | 30 | 90;
  autoRefreshDaily: boolean;
  lastFetchedAt?: string;
  items: FeedPaperItem[];
}

export interface ResearchNote {
  id: string;
  projectId: string;
  title: string;
  content: string;
  pinned: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  subtitle: string;
  field: string;
  stage: '立项调研' | '实验攻关' | '数据分析' | '论文撰写' | '已结题';
  color: string;
  icon: string;
  goals: string;
  createdAt: string;
  updatedAt: string;
  feed: FeedConfig;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  contextLabel?: string;
}

export interface GeminiConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  protocol: 'gemini' | 'openai-compatible';
  temperature: number;
  systemPrompt: string;
}

export interface WeatherConfig {
  city: string;
  latitude?: number;
  longitude?: number;
}

export interface FocusRecord {
  date: string;
  minutes: number;
  sessions: number;
}

export interface QuoteItem {
  id: string;
  text: string;
  author: string;
  favorite?: boolean;
  custom?: boolean;
}

export interface UpdateConfig {
  githubOwner: string;
  githubRepo: string;
  manifestUrl: string;
  autoCheckOnLaunch: boolean;
  lastCheckedAt?: string;
}

export interface UserProfile {
  uid: string;
  username: string;
  displayId: string;
  avatarPath?: string;
  avatarDataUrl?: string;
  createdAt: string;
}

export interface WallpaperConfig {
  filePath: string;
  mode: 'full' | 'hero';
  overlayOpacity: number;
}

export interface AiWebLink {
  id: string;
  name: string;
  url: string;
  tagline: string;
  badgeColor: string;
  custom?: boolean;
}

export interface QuickTodoItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
}

export interface CountdownMilestone {
  id: string;
  title: string;
  targetDate: string;
}

export interface AppSettings {
  theme: ThemeId;
  researcherName: string;
  weather: WeatherConfig;
  gemini: GeminiConfig;
  update: UpdateConfig;
  pomodoroMinutes: number;
  customFocusPresets?: number[];
  dashboardWallpaper?: WallpaperConfig;
  aiLinks?: AiWebLink[];
  defaultAiLinkId?: string;
}

export interface AppData {
  schemaVersion: number;
  projects: ProjectItem[];
  literature: LiteratureItem[];
  experiments: ExperimentItem[];
  notes: ResearchNote[];
  quickTodos?: QuickTodoItem[];
  milestones?: CountdownMilestone[];
  chatsByScope: Record<string, ChatMessage[]>;
  focusHistory: FocusRecord[];
  customQuotes: QuoteItem[];
  favoriteQuoteIds: string[];
  settings: AppSettings;
}

export interface WeatherSnapshot {
  city: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  windSpeed: number;
  weatherCode: number;
  conditionText: string;
  tempMax: number;
  tempMin: number;
  updatedAt: string;
  forecast: Array<{
    date: string;
    weatherCode: number;
    conditionText: string;
    tempMax: number;
    tempMin: number;
  }>;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion?: string;
  hasUpdate: boolean;
  releaseNotes?: string;
  downloadUrl?: string;
  publishedAt?: string;
  message: string;
}

export interface AutoUpdateEvent {
  stage:
    | 'idle'
    | 'checking'
    | 'available'
    | 'not-available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  version?: string;
  releaseNotes?: string;
  percent?: number;
  bytesPerSecond?: number;
  transferred?: number;
  total?: number;
  downloadUrl?: string;
  canAutoInstall?: boolean;
  message?: string;
}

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
  saveTextExport: (params: { defaultName: string; content: string; ext: 'csv' | 'md' | 'bib' }) => Promise<{ canceled: boolean; filePath?: string }>;
  pickWallpaper: () => Promise<{ canceled: boolean; filePath?: string; dataUrl?: string }>;
  readWallpaper: (filePath: string) => Promise<{ ok: boolean; dataUrl?: string }>;
  openLocalFile: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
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

declare global {
  interface Window {
    luminaAPI?: LuminaAPI;
  }
}
