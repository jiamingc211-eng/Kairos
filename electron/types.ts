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
  summary?: string; // concise overview shown when toggling "文献概要"
  summaryProblem?: string; // 核心问题/做了什么
  summaryMethod?: string; // 关键方法/怎么做的
  summaryConclusion?: string; // 主要结论与启发
  tags: string[];
  status: PaperStatus;
  rating: number; // 1-5 importance stars
  readingSeconds: number; // cumulative reading duration in seconds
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
  startDate: string; // YYYY-MM-DD
  dueDate: string;   // YYYY-MM-DD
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
  date: string; // YYYY-MM-DD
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
  manifestUrl: string; // Optional custom JSON or GitHub Releases URL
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
  overlayOpacity: number; // 0.15 ~ 0.85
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
  targetDate: string; // YYYY-MM-DD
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
  chatsByScope: Record<string, ChatMessage[]>; // 'global' or projectId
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
  canAutoInstall?: boolean;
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
