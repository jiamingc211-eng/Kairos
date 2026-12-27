import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FlaskConical,
  Home,
  LogOut,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type {
  AppData,
  AppSettings,
  AutoUpdateEvent,
  CountdownMilestone,
  ExperimentItem,
  LiteratureItem,
  ProjectItem,
  QuickTodoItem,
  ResearchNote,
  ThemeId,
  UserProfile,
  WallpaperConfig,
  WeatherSnapshot,
} from './types/models';
import { DEFAULT_AI_LINKS, THEME_OPTIONS } from './data/quotes';
import { bridge } from './lib/bridge';
import kairosLogo from './assets/kairos-logo.png';
import { AuthScreen } from './components/AuthScreen';
import { CommandPalette, type WorkspaceJumpTab } from './components/CommandPalette';
import { Dashboard } from './components/Dashboard';
import { ProjectWorkspace } from './components/ProjectWorkspace';
import { GeminiDrawer } from './components/GeminiDrawer';
import { SettingsModal, type SettingsTabId } from './components/SettingsModal';

export const App: React.FC = () => {
  const [authChecked, setAuthChecked] = useState(false);
  const [hasAccounts, setHasAccounts] = useState(false);
  const [knownUsernames, setKnownUsernames] = useState<string[]>([]);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  const [data, setData] = useState<AppData | null>(null);
  const [appInfo, setAppInfo] = useState({
    version: '1.2.0',
    dataDir: '',
    defaultDataDir: '',
    isCustomDataDir: false,
    platform: 'win32',
    isPortable: false,
  });
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [requestedTab, setRequestedTab] = useState<WorkspaceJumpTab | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Auto-updater state
  const [updateState, setUpdateState] = useState<AutoUpdateEvent>({ stage: 'idle' });
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);

  // Weather & Wallpaper
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [wallpaperUrl, setWallpaperUrl] = useState<string | null>(null);

  // Modals / Drawers
  const [geminiOpen, setGeminiOpen] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<{
    text: string;
    contextLabel?: string;
    nonce: number;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>('account');

  const isFirstLoadRef = useRef(true);
  const weatherInitializedRef = useRef(false);

  const loadUserWorkspace = useCallback(async (user: UserProfile) => {
    isFirstLoadRef.current = true;
    weatherInitializedRef.current = false;
    setActiveProjectId(null);
    const loaded = await bridge.loadData();
    // Sync displayId with dashboard greeting name
    const synced: AppData = {
      ...loaded,
      settings: {
        ...loaded.settings,
        researcherName: user.displayId,
      },
    };
    setData(synced);
    const wpPath = synced.settings.dashboardWallpaper?.filePath;
    if (wpPath) {
      const res = await bridge.readWallpaper(wpPath);
      setWallpaperUrl(res.ok && res.dataUrl ? res.dataUrl : null);
    } else {
      setWallpaperUrl(null);
    }
  }, []);

  // Initial auth & app info check
  useEffect(() => {
    Promise.all([bridge.authStatus(), bridge.getAppInfo()]).then(async ([auth, info]) => {
      setAppInfo(info);
      setHasAccounts(auth.hasAccounts);
      setKnownUsernames(auth.knownUsernames);
      if (auth.user) {
        setCurrentUser(auth.user);
        await loadUserWorkspace(auth.user);
      }
      setAuthChecked(true);
    });
  }, [loadUserWorkspace]);

  const handleAuthenticated = async (user: UserProfile) => {
    setCurrentUser(user);
    setHasAccounts(true);
    setKnownUsernames((prev) => (prev.includes(user.username) ? prev : [...prev, user.username]));
    await loadUserWorkspace(user);
  };

  const handleLogout = async () => {
    if (data) {
      await bridge.saveData(data).catch(() => {});
    }
    await bridge.authLogout();
    setCurrentUser(null);
    setData(null);
    setWallpaperUrl(null);
    setGeminiOpen(false);
    setSettingsOpen(false);
    const auth = await bridge.authStatus();
    setHasAccounts(auth.hasAccounts);
    setKnownUsernames(auth.knownUsernames);
  };

  // Subscribe to native electron-updater status events
  useEffect(() => {
    const unsubscribe = bridge.onUpdaterStatus((evt) => {
      setUpdateState(evt);
      if (evt.stage === 'available' || evt.stage === 'downloaded') {
        setUpdateBannerDismissed(false);
      }
    });
    return unsubscribe;
  }, []);

  // Auto check for updates once on launch if enabled & repo configured
  const autoUpdateCheckedRef = useRef(false);
  useEffect(() => {
    if (!data || autoUpdateCheckedRef.current) return;
    const upd = data.settings.update;
    if (upd?.autoCheckOnLaunch && ((upd.githubOwner && upd.githubRepo) || upd.manifestUrl)) {
      autoUpdateCheckedRef.current = true;
      const timer = setTimeout(() => {
        bridge.checkUpdate(upd).catch(() => {});
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [data]);

  const refreshAppInfo = useCallback(async () => {
    const info = await bridge.getAppInfo();
    setAppInfo(info);
  }, []);

  // Global Ctrl+K / Cmd+K Quick Search Shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (currentUser) setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentUser]);

  // Apply active theme
  useEffect(() => {
    const theme = data?.settings.theme || 'morning-grove';
    document.documentElement.setAttribute('data-theme', theme);
  }, [data?.settings.theme]);

  // Debounced auto-save
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!data || !currentUser) return;
    if (isFirstLoadRef.current) {
      isFirstLoadRef.current = false;
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      bridge.saveData(data).catch((err) => console.error('Auto-save failed:', err));
    }, 300);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [data, currentUser]);

  const refreshWeather = useCallback(
    async (cityOverride?: string) => {
      const targetCity = cityOverride ?? data?.settings.weather.city ?? '北京';
      if (cityOverride && data) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                settings: {
                  ...prev.settings,
                  weather: { ...prev.settings.weather, city: cityOverride },
                },
              }
            : prev
        );
      }
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const snap = await bridge.fetchWeather(targetCity);
        setWeather(snap);
      } catch (err) {
        setWeatherError((err as Error).message || '暂无法获取实时天气，请检查网络');
      } finally {
        setWeatherLoading(false);
      }
    },
    [data?.settings.weather.city]
  );

  // Load weather once initial data arrives
  useEffect(() => {
    if (data && !weatherInitializedRef.current) {
      weatherInitializedRef.current = true;
      refreshWeather(data.settings.weather.city || '北京');
    }
  }, [data, refreshWeather]);

  const activeProject = useMemo(
    () => data?.projects.find((p) => p.id === activeProjectId) || null,
    [data?.projects, activeProjectId]
  );

  const activeProjectLiterature = useMemo(
    () => (data && activeProject ? data.literature.filter((l) => l.projectId === activeProject.id) : []),
    [data, activeProject]
  );
  const activeProjectExperiments = useMemo(
    () => (data && activeProject ? data.experiments.filter((e) => e.projectId === activeProject.id) : []),
    [data, activeProject]
  );
  const activeProjectNotes = useMemo(
    () => (data && activeProject ? data.notes.filter((n) => n.projectId === activeProject.id) : []),
    [data, activeProject]
  );

  const projectContextText = useMemo(() => {
    if (!activeProject) return '';
    const litSummary = activeProjectLiterature
      .slice(0, 8)
      .map((l) => `- [${l.year}] ${l.title} (${l.journal})`)
      .join('\n');
    const expSummary = activeProjectExperiments
      .slice(0, 6)
      .map((e) => `- [${e.status}] ${e.title}：${e.hypothesis || ''}`)
      .join('\n');
    return [
      `课题名称：${activeProject.name}`,
      `研究方向：${activeProject.field} | 当前阶段：${activeProject.stage}`,
      activeProject.goals ? `核心目标：${activeProject.goals}` : '',
      activeProject.feed.keywords.length > 0
        ? `追踪关键词：${activeProject.feed.keywords.join(', ')}`
        : '',
      litSummary ? `课题已有部分文献：\n${litSummary}` : '',
      expSummary ? `课题实验计划：\n${expSummary}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [activeProject, activeProjectLiterature, activeProjectExperiments]);

  // CRUD handlers
  const handleCreateProject = (
    input: Omit<ProjectItem, 'id' | 'createdAt' | 'updatedAt' | 'feed'> & { keywords: string[] }
  ) => {
    const now = new Date().toISOString();
    const newProj: ProjectItem = {
      id: `proj-${Date.now()}`,
      name: input.name,
      subtitle: input.subtitle,
      field: input.field,
      stage: input.stage,
      color: input.color,
      icon: input.icon,
      goals: input.goals,
      createdAt: now,
      updatedAt: now,
      feed: {
        keywords: input.keywords,
        sources: ['OpenAlex', 'Crossref', 'arXiv'],
        daysWindow: 30,
        autoRefreshDaily: true,
        items: [],
      },
    };
    setData((prev) => (prev ? { ...prev, projects: [newProj, ...prev.projects] } : prev));
  };

  const handleUpdateProject = (projectId: string, patch: Partial<ProjectItem>) => {
    const now = new Date().toISOString();
    setData((prev) =>
      prev
        ? {
            ...prev,
            projects: prev.projects.map((p) =>
              p.id === projectId ? { ...p, ...patch, updatedAt: now } : p
            ),
          }
        : prev
    );
  };

  const handleDeleteProject = (projectId: string) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            projects: prev.projects.filter((p) => p.id !== projectId),
            literature: prev.literature.filter((l) => l.projectId !== projectId),
            experiments: prev.experiments.filter((e) => e.projectId !== projectId),
            notes: prev.notes.filter((n) => n.projectId !== projectId),
          }
        : prev
    );
    if (activeProjectId === projectId) setActiveProjectId(null);
  };

  const handleAddLiterature = (item: Omit<LiteratureItem, 'id' | 'addedAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const created: LiteratureItem = {
      ...item,
      id: `lit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      addedAt: now,
      updatedAt: now,
    };
    setData((prev) => (prev ? { ...prev, literature: [created, ...prev.literature] } : prev));
  };

  const handleAddManyLiterature = (
    items: Array<Omit<LiteratureItem, 'id' | 'addedAt' | 'updatedAt'>>
  ) => {
    const now = new Date().toISOString();
    const createdList: LiteratureItem[] = items.map((item, idx) => ({
      ...item,
      id: `lit-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      addedAt: now,
      updatedAt: now,
    }));
    setData((prev) =>
      prev ? { ...prev, literature: [...createdList, ...prev.literature] } : prev
    );
  };

  const handleUpdateLiterature = (id: string, patch: Partial<LiteratureItem>) => {
    const now = new Date().toISOString();
    setData((prev) =>
      prev
        ? {
            ...prev,
            literature: prev.literature.map((l) =>
              l.id === id ? { ...l, ...patch, updatedAt: now } : l
            ),
          }
        : prev
    );
  };

  const handleDeleteLiterature = (id: string) => {
    setData((prev) =>
      prev ? { ...prev, literature: prev.literature.filter((l) => l.id !== id) } : prev
    );
  };

  const handleAddExperiment = (item: Omit<ExperimentItem, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const created: ExperimentItem = {
      ...item,
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    };
    setData((prev) => (prev ? { ...prev, experiments: [created, ...prev.experiments] } : prev));
  };

  const handleUpdateExperiment = (id: string, patch: Partial<ExperimentItem>) => {
    const now = new Date().toISOString();
    setData((prev) =>
      prev
        ? {
            ...prev,
            experiments: prev.experiments.map((e) =>
              e.id === id ? { ...e, ...patch, updatedAt: now } : e
            ),
          }
        : prev
    );
  };

  const handleDeleteExperiment = (id: string) => {
    setData((prev) =>
      prev ? { ...prev, experiments: prev.experiments.filter((e) => e.id !== id) } : prev
    );
  };

  const handleToggleExperimentStep = (experimentId: string, stepId: string) => {
    const now = new Date().toISOString();
    setData((prev) =>
      prev
        ? {
            ...prev,
            experiments: prev.experiments.map((exp) => {
              if (exp.id !== experimentId) return exp;
              const nextSteps = exp.steps.map((s) =>
                s.id === stepId ? { ...s, done: !s.done } : s
              );
              const allDone = nextSteps.length > 0 && nextSteps.every((s) => s.done);
              return {
                ...exp,
                steps: nextSteps,
                status: allDone ? 'completed' : exp.status === 'completed' ? 'running' : exp.status,
                updatedAt: now,
              };
            }),
          }
        : prev
    );
  };

  const handleAddNote = (note: Omit<ResearchNote, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const created: ResearchNote = {
      ...note,
      id: `note-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
    };
    setData((prev) => (prev ? { ...prev, notes: [created, ...prev.notes] } : prev));
  };

  const handleUpdateNote = (id: string, patch: Partial<ResearchNote>) => {
    const now = new Date().toISOString();
    setData((prev) =>
      prev
        ? {
            ...prev,
            notes: prev.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: now } : n)),
          }
        : prev
    );
  };

  const handleDeleteNote = (id: string) => {
    setData((prev) => (prev ? { ...prev, notes: prev.notes.filter((n) => n.id !== id) } : prev));
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            settings: {
              ...prev.settings,
              ...patch,
            },
          }
        : prev
    );
  };

  const handlePickWallpaper = async () => {
    const res = await bridge.pickWallpaper();
    if (res.canceled || !res.filePath) return;
    if (res.dataUrl) {
      setWallpaperUrl(res.dataUrl);
    }
    setData((prev) => {
      if (!prev) return prev;
      const currentWp = prev.settings.dashboardWallpaper;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          dashboardWallpaper: {
            filePath: res.filePath!,
            mode: currentWp?.mode || 'full',
            overlayOpacity: currentWp?.overlayOpacity ?? 0.56,
          },
        },
      };
    });
  };

  const handleUpdateWallpaperConfig = (patch: Partial<WallpaperConfig>) => {
    setData((prev) => {
      if (!prev || !prev.settings.dashboardWallpaper) return prev;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          dashboardWallpaper: {
            ...prev.settings.dashboardWallpaper,
            ...patch,
          },
        },
      };
    });
  };

  const handleClearWallpaper = () => {
    setWallpaperUrl(null);
    setData((prev) => {
      if (!prev) return prev;
      const nextSettings = { ...prev.settings };
      delete nextSettings.dashboardWallpaper;
      return {
        ...prev,
        settings: nextSettings,
      };
    });
  };

  const handleToggleFavoriteQuote = (quoteId: string) => {
    setData((prev) => {
      if (!prev) return prev;
      const exists = prev.favoriteQuoteIds.includes(quoteId);
      return {
        ...prev,
        favoriteQuoteIds: exists
          ? prev.favoriteQuoteIds.filter((id) => id !== quoteId)
          : [...prev.favoriteQuoteIds, quoteId],
      };
    });
  };

  const handleAddCustomQuote = (text: string, author: string) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            customQuotes: [
              { id: `cq-${Date.now()}`, text, author, custom: true },
              ...prev.customQuotes,
            ],
          }
        : prev
    );
  };

  const handleCompleteFocusSession = (minutes: number) => {
    const today = new Date().toISOString().slice(0, 10);
    setData((prev) => {
      if (!prev) return prev;
      const existing = prev.focusHistory.find((f) => f.date === today);
      if (existing) {
        return {
          ...prev,
          focusHistory: prev.focusHistory.map((f) =>
            f.date === today
              ? { ...f, minutes: f.minutes + minutes, sessions: f.sessions + 1 }
              : f
          ),
        };
      }
      return {
        ...prev,
        focusHistory: [...prev.focusHistory, { date: today, minutes, sessions: 1 }],
      };
    });
  };

  const handleSaveCustomFocusPresets = (presets: number[], defaultMins: number) => {
    handleUpdateSettings({
      customFocusPresets: presets,
      pomodoroMinutes: defaultMins,
    });
  };

  const handleUpdateQuickTodos = (todos: QuickTodoItem[]) => {
    setData((prev) => (prev ? { ...prev, quickTodos: todos } : prev));
  };

  const handleUpdateMilestones = (milestones: CountdownMilestone[]) => {
    setData((prev) => (prev ? { ...prev, milestones } : prev));
  };

  const openGeminiWithPrompt = (prompt: string, contextLabel?: string) => {
    setGeminiOpen(true);
    setPendingPrompt({ text: prompt, contextLabel, nonce: Date.now() });
  };

  const handleCheckUpdateNow = async () => {
    if (!data) return;
    setUpdateBannerDismissed(false);
    const res = await bridge.checkUpdate(data.settings.update);
    setUpdateState(res);
  };

  const handleDownloadUpdateNow = async () => {
    await bridge.downloadUpdate();
  };

  const handleInstallUpdateNow = async () => {
    if (data) {
      await bridge.saveData(data).catch(() => {});
    }
    await bridge.installUpdate();
  };

  if (!authChecked) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas text-ink">
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-6 py-4 shadow-soft">
          <FlaskConical className="h-5 w-5 animate-pulse text-brand" />
          <span className="text-sm font-medium">正在唤醒 Kairos...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthScreen
        hasAccounts={hasAccounts}
        knownUsernames={knownUsernames}
        version={appInfo.version}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (!data) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas text-ink">
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-6 py-4 shadow-soft">
          <FlaskConical className="h-5 w-5 animate-pulse text-brand" />
          <span className="text-sm font-medium">正在加载 {currentUser.displayId} 的科研空间...</span>
        </div>
      </div>
    );
  }

  const isDark = data.settings.theme === 'deep-forest';
  const effectiveAiLinks = data.settings.aiLinks || DEFAULT_AI_LINKS;
  const defaultAiId = data.settings.defaultAiLinkId || 'deepseek';
  const defaultAiObj =
    effectiveAiLinks.find((l) => l.id === defaultAiId) || effectiveAiLinks[0];
  const defaultAiName = defaultAiObj?.name || 'DeepSeek';
  const showUpdateBanner =
    !updateBannerDismissed &&
    (updateState.stage === 'available' ||
      updateState.stage === 'downloading' ||
      updateState.stage === 'downloaded');

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas text-ink">
      {/* Left Navigation Sidebar */}
      <aside
        className={`flex shrink-0 flex-col border-r border-line bg-surface transition-all duration-200 ${
          sidebarCollapsed ? 'w-[70px]' : 'w-60'
        }`}
      >
        {/* Brand Logo */}
        <div className="flex h-16 items-center justify-between border-b border-line/70 px-4">
          <button
            onClick={() => setActiveProjectId(null)}
            className="flex items-center gap-2.5 overflow-hidden text-left"
          >
            <img
              src={kairosLogo}
              alt="Kairos"
              className="h-9 w-9 shrink-0 rounded-xl shadow-sm"
            />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-ink">Kairos</p>
                <p className="truncate text-[10px] font-medium text-brand">科研工作台 v{appInfo.version}</p>
              </div>
            )}
          </button>

          <button
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
            title={sidebarCollapsed ? '展开侧栏' : '收起侧栏'}
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div className="space-y-1">
            <button
              onClick={() => setActiveProjectId(null)}
              className={`flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-xs font-semibold transition ${
                activeProjectId === null
                  ? 'bg-brand text-white shadow-sm'
                  : 'text-muted hover:bg-subtle hover:text-ink'
              }`}
              title="科研主页"
            >
              <Home className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span>科研仪表盘</span>}
            </button>
          </div>

          {/* Projects quick list */}
          <div className="space-y-1.5">
            {!sidebarCollapsed && (
              <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-faint">
                我的课题 ({data.projects.length})
              </div>
            )}
            {data.projects.map((proj) => {
              const active = activeProjectId === proj.id;
              return (
                <button
                  key={proj.id}
                  onClick={() => setActiveProjectId(proj.id)}
                  className={`flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-xs font-medium transition ${
                    active
                      ? 'bg-brand-soft text-brand ring-1 ring-brand-border'
                      : 'text-muted hover:bg-subtle hover:text-ink'
                  }`}
                  title={proj.name}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: proj.color || '#2B7A5F' }}
                  />
                  {!sidebarCollapsed && <span className="truncate">{proj.name}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Actions & User Profile Card */}
        <div className="border-t border-line/70 p-3 space-y-2">
          {/* Logged-in User Profile Badge */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-line/80 bg-elevated p-2">
            <button
              onClick={() => {
                setSettingsTab('account');
                setSettingsOpen(true);
              }}
              className="flex min-w-0 flex-1 items-center gap-2 text-left transition hover:opacity-85"
              title="点击修改个人 ID 或密码"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand text-xs font-bold text-white">
                {currentUser.avatarDataUrl ? (
                  <img
                    src={currentUser.avatarDataUrl}
                    alt={currentUser.displayId}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (currentUser.displayId || currentUser.username).slice(0, 1).toUpperCase()
                )}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-ink">{currentUser.displayId}</p>
                  <p className="truncate text-[10px] text-muted">@{currentUser.username} · 改资料</p>
                </div>
              )}
            </button>
            {!sidebarCollapsed && (
              <button
                onClick={handleLogout}
                className="rounded-lg p-1.5 text-muted hover:bg-rose-50 hover:text-rose-500"
                title="退出登录 / 切换账号"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            onClick={() => setGeminiOpen((o) => !o)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-soft py-2.5 text-xs font-semibold text-brand transition hover:bg-brand hover:text-white"
            title="打开 AI 科研助手（DeepSeek / 豆包 / Gemini / GPT）"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>AI 科研助手</span>}
          </button>

          <button
            onClick={() => {
              setSettingsTab('appearance');
              setSettingsOpen(true);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-line bg-elevated py-2 text-xs font-medium text-muted transition hover:border-brand-border hover:text-ink"
            title="设置、接口配置与软件更新"
          >
            <Settings className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>设置与更新</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Utility Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-line/70 bg-surface/80 px-6 backdrop-blur-md">
          <div className="flex items-center gap-2 text-xs text-muted">
            <button
              onClick={() => setActiveProjectId(null)}
              className="font-medium hover:text-brand"
            >
              Kairos
            </button>
            {activeProject && (
              <>
                <span>/</span>
                <span className="max-w-xs truncate font-semibold text-ink">
                  {activeProject.name}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {/* Global Search Trigger Pill (Ctrl+K) */}
            <button
              onClick={() => setPaletteOpen(true)}
              className="hidden items-center gap-2 rounded-xl border border-line bg-elevated px-3 py-1.5 text-xs text-muted transition hover:border-brand-border hover:text-ink sm:flex"
              title="全局搜索课题、文献、实验与笔记 (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5 text-brand" />
              <span>全局速搜...</span>
              <kbd className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-muted">
                Ctrl+K
              </kbd>
            </button>

            {/* Quick 1-click Theme Swatch Dots */}
            <div className="hidden items-center gap-1 rounded-xl border border-line bg-elevated px-2 py-1.5 md:flex">
              {THEME_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => handleUpdateSettings({ theme: t.id as ThemeId })}
                  className={`h-4 w-4 rounded-full transition ${
                    data.settings.theme === t.id
                      ? 'scale-110 ring-2 ring-brand ring-offset-1'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: t.swatches[1] }}
                  title={`切换主题：${t.name}`}
                />
              ))}
            </div>

            <button
              onClick={() =>
                handleUpdateSettings({
                  theme: isDark ? 'kairos-blue' : 'deep-forest',
                })
              }
              className="rounded-xl border border-line bg-elevated p-2 text-muted transition hover:border-brand-border hover:text-brand"
              title={isDark ? '切换到明亮主题' : '切换到深邃护眼暗色主题'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              onClick={() => setGeminiOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-brand-hover"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI 助手</span>
            </button>

            <button
              onClick={() => {
                setSettingsTab('account');
                setSettingsOpen(true);
              }}
              className="rounded-xl border border-line bg-elevated px-3 py-2 text-xs font-medium text-muted transition hover:border-brand-border hover:text-ink"
            >
              设置与更新
            </button>
          </div>
        </header>

        {/* Live Auto-Update Notification Banner */}
        {showUpdateBanner && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border bg-brand-soft/85 px-6 py-2.5 text-xs text-ink">
            <div className="flex items-center gap-2.5">
              <RefreshCw
                className={`h-4 w-4 text-brand ${
                  updateState.stage === 'downloading' ? 'animate-spin' : ''
                }`}
              />
              <span className="font-semibold text-brand">{updateState.message}</span>
              {updateState.stage === 'downloading' && (
                <div className="h-2 w-32 overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full rounded-full bg-brand transition-all duration-300"
                    style={{ width: `${updateState.percent ?? 0}%` }}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {updateState.stage === 'available' && updateState.canAutoInstall && (
                <button
                  onClick={handleDownloadUpdateNow}
                  className="inline-flex items-center gap-1 rounded-xl bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover"
                >
                  <Download className="h-3.5 w-3.5" />
                  立即自动下载更新
                </button>
              )}
              {updateState.stage === 'available' && !updateState.canAutoInstall && updateState.downloadUrl && (
                <button
                  onClick={() => bridge.openExternal(updateState.downloadUrl!)}
                  className="inline-flex items-center gap-1 rounded-xl bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  前往下载新版
                </button>
              )}
              {updateState.stage === 'downloaded' && (
                <button
                  onClick={handleInstallUpdateNow}
                  className="inline-flex items-center gap-1 rounded-xl bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  立即重启并安装
                </button>
              )}
              {updateState.stage !== 'downloading' && (
                <button
                  onClick={() => setUpdateBannerDismissed(true)}
                  className="rounded-lg p-1 text-muted hover:bg-surface hover:text-ink"
                  title="稍后提醒"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Workspace View */}
        <main className="flex-1 overflow-y-auto">
          {activeProject ? (
            <ProjectWorkspace
              project={activeProject}
              requestedTab={requestedTab}
              onClearRequestedTab={() => setRequestedTab(null)}
              defaultAiId={defaultAiId}
              defaultAiName={defaultAiName}
              literature={activeProjectLiterature}
              experiments={activeProjectExperiments}
              notes={activeProjectNotes}
              onBack={() => setActiveProjectId(null)}
              onUpdateProject={(patch) => handleUpdateProject(activeProject.id, patch)}
              onAddLiterature={handleAddLiterature}
              onAddManyLiterature={handleAddManyLiterature}
              onUpdateLiterature={handleUpdateLiterature}
              onDeleteLiterature={handleDeleteLiterature}
              onAddExperiment={handleAddExperiment}
              onUpdateExperiment={handleUpdateExperiment}
              onDeleteExperiment={handleDeleteExperiment}
              onToggleExperimentStep={handleToggleExperimentStep}
              onAddNote={handleAddNote}
              onUpdateNote={handleUpdateNote}
              onDeleteNote={handleDeleteNote}
              onAskGemini={openGeminiWithPrompt}
            />
          ) : (
            <Dashboard
              data={data}
              userAvatarUrl={currentUser.avatarDataUrl}
              weather={weather}
              weatherLoading={weatherLoading}
              weatherError={weatherError}
              onRefreshWeather={refreshWeather}
              onOpenProject={(id) => setActiveProjectId(id)}
              onCreateProject={handleCreateProject}
              onUpdateProject={handleUpdateProject}
              onDeleteProject={handleDeleteProject}
              onToggleFavoriteQuote={handleToggleFavoriteQuote}
              onAddCustomQuote={handleAddCustomQuote}
              onCompleteFocusSession={handleCompleteFocusSession}
              onSaveCustomFocusPresets={handleSaveCustomFocusPresets}
              onOpenGeminiWithPrompt={(prompt) => openGeminiWithPrompt(prompt, '每日科研寄语')}
              onToggleExperimentStep={handleToggleExperimentStep}
              onUpdateQuickTodos={handleUpdateQuickTodos}
              onUpdateMilestones={handleUpdateMilestones}
              wallpaperUrl={wallpaperUrl}
              wallpaperConfig={data.settings.dashboardWallpaper}
              onPickWallpaper={handlePickWallpaper}
              onUpdateWallpaperConfig={handleUpdateWallpaperConfig}
              onClearWallpaper={handleClearWallpaper}
            />
          )}
        </main>
      </div>

      {/* Global Ctrl+K Search Palette */}
      <CommandPalette
        open={paletteOpen}
        data={data}
        onClose={() => setPaletteOpen(false)}
        onJump={(projId, tab) => {
          setActiveProjectId(projId);
          if (tab) setRequestedTab(tab);
        }}
      />

      {/* Global AI Assistant Drawer */}
      <GeminiDrawer
        open={geminiOpen}
        onClose={() => setGeminiOpen(false)}
        aiLinks={data.settings.aiLinks || DEFAULT_AI_LINKS}
        defaultAiLinkId={data.settings.defaultAiLinkId || 'deepseek'}
        onUpdateAiLinks={(links) => handleUpdateSettings({ aiLinks: links })}
        onSetDefaultAiLink={(id) => handleUpdateSettings({ defaultAiLinkId: id })}
        activeProject={activeProject}
        projectContextText={projectContextText}
        pendingPrompt={pendingPrompt}
        onClearPendingPrompt={() => setPendingPrompt(null)}
      />

      {/* Settings, Storage, Avatar & Auto-Updater Center */}
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        onClose={() => setSettingsOpen(false)}
        user={currentUser}
        onUserUpdated={(updated) => setCurrentUser(updated)}
        onLogout={handleLogout}
        settings={data.settings}
        appInfo={appInfo}
        onAppInfoChanged={refreshAppInfo}
        onUpdateSettings={handleUpdateSettings}
        onImportFullData={(restored) => {
          setData(restored);
          setActiveProjectId(null);
          const wpPath = restored.settings.dashboardWallpaper?.filePath;
          if (wpPath) {
            bridge.readWallpaper(wpPath).then((res) => {
              setWallpaperUrl(res.ok && res.dataUrl ? res.dataUrl : null);
            });
          } else {
            setWallpaperUrl(null);
          }
        }}
        onRefreshWeather={(city) => refreshWeather(city)}
        wallpaperUrl={wallpaperUrl}
        onPickWallpaper={handlePickWallpaper}
        onClearWallpaper={handleClearWallpaper}
        updateState={updateState}
        onCheckUpdateNow={handleCheckUpdateNow}
        onDownloadUpdateNow={handleDownloadUpdateNow}
        onInstallUpdateNow={handleInstallUpdateNow}
      />
    </div>
  );
};

export default App;
