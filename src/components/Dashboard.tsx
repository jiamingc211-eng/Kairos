import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Droplets,
  Edit3,
  Flag,
  FlaskConical,
  Heart,
  Image as ImageIcon,
  ListTodo,
  MapPin,
  Minus,
  Pause,
  Play,
  Plus,
  Quote,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
  Target,
  Timer,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import type {
  AppData,
  CountdownMilestone,
  ProjectItem,
  QuickTodoItem,
  QuoteItem,
  WallpaperConfig,
  WeatherSnapshot,
} from '../types/models';
import { BUILTIN_QUOTES, PROJECT_COLORS, PROJECT_STAGES } from '../data/quotes';

interface DashboardProps {
  data: AppData;
  userAvatarUrl?: string;
  weather: WeatherSnapshot | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onRefreshWeather: (city?: string) => void;
  onOpenProject: (projectId: string) => void;
  onCreateProject: (
    project: Omit<ProjectItem, 'id' | 'createdAt' | 'updatedAt' | 'feed'> & { keywords: string[] }
  ) => void;
  onUpdateProject: (projectId: string, patch: Partial<ProjectItem>) => void;
  onDeleteProject: (projectId: string) => void;
  onToggleFavoriteQuote: (quoteId: string) => void;
  onAddCustomQuote: (text: string, author: string) => void;
  onCompleteFocusSession: (minutes: number) => void;
  onSaveCustomFocusPresets: (presets: number[], defaultMins: number) => void;
  onOpenGeminiWithPrompt: (prompt: string) => void;
  onToggleExperimentStep: (experimentId: string, stepId: string) => void;
  onUpdateQuickTodos: (todos: QuickTodoItem[]) => void;
  onUpdateMilestones: (milestones: CountdownMilestone[]) => void;
  wallpaperUrl: string | null;
  wallpaperConfig?: WallpaperConfig;
  onPickWallpaper: () => void;
  onUpdateWallpaperConfig: (patch: Partial<WallpaperConfig>) => void;
  onClearWallpaper: () => void;
}

function getGreeting(hour: number): string {
  if (hour < 6) return '夜深微凉，注意劳逸结合';
  if (hour < 9) return '早安，愿今日灵感如晨光般清澈';
  if (hour < 12) return '上午好，正适合攻克核心难题';
  if (hour < 14) return '午安，适当小憩让思路更锋利';
  if (hour < 18) return '下午好，稳步推进你的实验与思考';
  if (hour < 22) return '傍晚好，复盘今日收获，轻装前行';
  return '晚安，感谢今天努力探索的自己';
}

function getWeekOfYear(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 1);
  const diff = d.getTime() - start.getTime();
  return Math.ceil((diff / 86400000 + start.getDay() + 1) / 7);
}

function playGentleFocusChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6 major arpeggio
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.9);
    });
  } catch {
    // ignore audio errors
  }
}

function renderWeatherIcon(code?: number, className = 'w-9 h-9') {
  if (code === undefined) return <CloudSun className={className} />;
  if (code === 0) return <Sun className={`${className} text-warm`} />;
  if (code <= 2) return <CloudSun className={`${className} text-warm`} />;
  if (code === 3) return <Cloud className={`${className} text-muted`} />;
  if (code === 45 || code === 48) return <CloudFog className={`${className} text-muted`} />;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82))
    return <CloudRain className={`${className} text-brand`} />;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86)
    return <CloudSnow className={`${className} text-sky-400`} />;
  if (code >= 95) return <CloudLightning className={`${className} text-warm`} />;
  return <CloudSun className={`${className} text-brand`} />;
}

const WEEKDAY_LABELS: Array<{ value: number; short: string; full: string }> = [
  { value: 1, short: '一', full: '每周一' },
  { value: 2, short: '二', full: '每周二' },
  { value: 3, short: '三', full: '每周三' },
  { value: 4, short: '四', full: '每周四' },
  { value: 5, short: '五', full: '每周五' },
  { value: 6, short: '六', full: '每周六' },
  { value: 0, short: '日', full: '每周日' },
];

function getWeekdayFullLabel(weekday?: number): string {
  return WEEKDAY_LABELS.find((w) => w.value === weekday)?.full || '每周四';
}

function calcMilestoneDaysLeft(ms: CountdownMilestone): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (ms.mode === 'weekly' && typeof ms.weekday === 'number') {
    return (ms.weekday - today.getDay() + 7) % 7;
  }
  if (!ms.targetDate) return 0;
  const target = new Date(`${ms.targetDate}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export const Dashboard: React.FC<DashboardProps> = ({
  data,
  userAvatarUrl,
  weather,
  weatherLoading,
  weatherError,
  onRefreshWeather,
  onOpenProject,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onToggleFavoriteQuote,
  onAddCustomQuote,
  onCompleteFocusSession,
  onSaveCustomFocusPresets,
  onOpenGeminiWithPrompt,
  onToggleExperimentStep,
  onUpdateQuickTodos,
  onUpdateMilestones,
  wallpaperUrl,
  wallpaperConfig,
  onPickWallpaper,
  onUpdateWallpaperConfig,
  onClearWallpaper,
}) => {
  // Real-time clock
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Quotes state
  const allQuotes = useMemo<QuoteItem[]>(
    () => [...data.customQuotes, ...BUILTIN_QUOTES],
    [data.customQuotes]
  );
  const [quoteIdx, setQuoteIdx] = useState(() => {
    const daySeed = new Date().getDate() + new Date().getMonth() * 31;
    return daySeed % Math.max(1, BUILTIN_QUOTES.length);
  });
  const currentQuote = allQuotes[quoteIdx % Math.max(1, allQuotes.length)] || BUILTIN_QUOTES[0];
  const isFavQuote = data.favoriteQuoteIds.includes(currentQuote.id);

  const [showAddQuote, setShowAddQuote] = useState(false);
  const [newQuoteText, setNewQuoteText] = useState('');
  const [newQuoteAuthor, setNewQuoteAuthor] = useState('');

  // City editor & Wallpaper popover
  const [editingCity, setEditingCity] = useState(false);
  const [cityInput, setCityInput] = useState(data.settings.weather.city || '北京');
  const [showWallpaperMenu, setShowWallpaperMenu] = useState(false);

  // ============================================
  // Flexible Self-Selected Focus Flow Timer
  // ============================================
  const focusPresets = useMemo(() => {
    const saved = data.settings.customFocusPresets;
    if (Array.isArray(saved) && saved.length > 0) return saved;
    return [15, 25, 45, 60, 90];
  }, [data.settings.customFocusPresets]);

  const [focusPreset, setFocusPreset] = useState(data.settings.pomodoroMinutes || 25);
  const [customMinsInput, setCustomMinsInput] = useState(String(data.settings.pomodoroMinutes || 25));
  const [focusGoal, setFocusGoal] = useState('');
  const [secondsLeft, setSecondsLeft] = useState((data.settings.pomodoroMinutes || 25) * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [focusDoneBanner, setFocusDoneBanner] = useState('');
  const [confirmDeleteProjId, setConfirmDeleteProjId] = useState<string | null>(null);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playGentleFocusChime();
          onCompleteFocusSession(focusPreset);
          setFocusDoneBanner(`太棒了！已完成 ${focusPreset} 分钟专注心流`);
          setTimeout(() => setFocusDoneBanner(''), 6000);
          return focusPreset * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, focusPreset, onCompleteFocusSession]);

  const applyFocusMinutes = (mins: number) => {
    const clamped = Math.max(1, Math.min(300, Math.round(mins)));
    setTimerRunning(false);
    setFocusPreset(clamped);
    setCustomMinsInput(String(clamped));
    setSecondsLeft(clamped * 60);
    onSaveCustomFocusPresets(focusPresets, clamped);
  };

  const handleSaveAsPreset = () => {
    const val = Math.max(1, Math.min(300, parseInt(customMinsInput, 10) || focusPreset));
    if (!focusPresets.includes(val)) {
      const next = [...focusPresets, val].sort((a, b) => a - b).slice(0, 7);
      onSaveCustomFocusPresets(next, val);
    }
    applyFocusMinutes(val);
  };

  const handleRemovePreset = (val: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (focusPresets.length <= 2) return;
    const next = focusPresets.filter((p) => p !== val);
    onSaveCustomFocusPresets(next, focusPreset);
  };

  const todayKey = new Date().toISOString().slice(0, 10);
  const todayFocus = data.focusHistory.find((f) => f.date === todayKey);

  // Last 7 days focus chart
  const last7DaysFocus = useMemo(() => {
    const days: Array<{ label: string; date: string; minutes: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const rec = data.focusHistory.find((f) => f.date === iso);
      const label = i === 0 ? '今' : ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
      days.push({ label, date: iso, minutes: rec?.minutes || 0 });
    }
    return days;
  }, [data.focusHistory]);
  const max7DayMins = Math.max(30, ...last7DaysFocus.map((d) => d.minutes));

  // Quick Todos state
  const quickTodos = data.quickTodos || [];
  const [todoInput, setTodoInput] = useState('');

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const text = todoInput.trim();
    if (!text) return;
    onUpdateQuickTodos([
      { id: `todo-${Date.now()}`, text, done: false, createdAt: new Date().toISOString() },
      ...quickTodos,
    ]);
    setTodoInput('');
  };

  // Milestones countdown state (supports both fixed date & weekly recurring weekday!)
  const milestones = useMemo(
    () =>
      [...(data.milestones || [])].sort(
        (a, b) => calcMilestoneDaysLeft(a) - calcMilestoneDaysLeft(b)
      ),
    [data.milestones]
  );
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [msMode, setMsMode] = useState<'date' | 'weekly'>('weekly');
  const [msTitle, setMsTitle] = useState('');
  const [msWeekday, setMsWeekday] = useState<number>(4); // Default 每周四
  const [msDate, setMsDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    if (msMode === 'date' && !msDate) return;
    const item: CountdownMilestone =
      msMode === 'weekly'
        ? { id: `ms-${Date.now()}`, title: msTitle.trim(), mode: 'weekly', weekday: msWeekday }
        : { id: `ms-${Date.now()}`, title: msTitle.trim(), mode: 'date', targetDate: msDate };
    onUpdateMilestones([...(data.milestones || []), item]);
    setMsTitle('');
    setShowAddMilestone(false);
  };

  // Project creation / editing modal
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [projName, setProjName] = useState('');
  const [projSubtitle, setProjSubtitle] = useState('');
  const [projField, setProjField] = useState('');
  const [projStage, setProjStage] = useState<ProjectItem['stage']>('立项调研');
  const [projColor, setProjColor] = useState(PROJECT_COLORS[0]);
  const [projGoals, setProjGoals] = useState('');
  const [projKeywords, setProjKeywords] = useState('');

  const openNewProjectModal = () => {
    setEditingProject(null);
    setProjName('');
    setProjSubtitle('');
    setProjField('');
    setProjStage('立项调研');
    setProjColor(PROJECT_COLORS[data.projects.length % PROJECT_COLORS.length]);
    setProjGoals('');
    setProjKeywords('');
    setShowProjectModal(true);
  };

  const openEditProjectModal = (p: ProjectItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingProject(p);
    setProjName(p.name);
    setProjSubtitle(p.subtitle);
    setProjField(p.field);
    setProjStage(p.stage);
    setProjColor(p.color);
    setProjGoals(p.goals);
    setProjKeywords(p.feed.keywords.join(', '));
    setShowProjectModal(true);
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    const kwList = projKeywords
      .split(/[,，;；\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingProject) {
      onUpdateProject(editingProject.id, {
        name: projName.trim(),
        subtitle: projSubtitle.trim(),
        field: projField.trim() || '交叉学科',
        stage: projStage,
        color: projColor,
        goals: projGoals.trim(),
        feed: {
          ...editingProject.feed,
          keywords: kwList,
        },
      });
    } else {
      onCreateProject({
        name: projName.trim(),
        subtitle: projSubtitle.trim(),
        field: projField.trim() || '交叉学科',
        stage: projStage,
        color: projColor,
        icon: 'flask',
        goals: projGoals.trim(),
        keywords: kwList,
      });
    }
    setShowProjectModal(false);
  };

  // Active experiments across all projects
  const activeExperiments = useMemo(() => {
    return data.experiments
      .filter((e) => e.status === 'running' || e.status === 'planned')
      .sort((a, b) => {
        const prioRank = { high: 0, medium: 1, low: 2 };
        if (prioRank[a.priority] !== prioRank[b.priority]) {
          return prioRank[a.priority] - prioRank[b.priority];
        }
        return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      })
      .slice(0, 4);
  }, [data.experiments]);

  const timeString = now.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const dateString = now.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  });
  const weekNum = getWeekOfYear(now);

  const totalHours = Math.floor(secondsLeft / 3600);
  const minsDisplay = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const secsDisplay = String(secondsLeft % 60).padStart(2, '0');
  const clockFormatted =
    totalHours > 0 ? `${totalHours}:${minsDisplay}:${secsDisplay}` : `${minsDisplay}:${secsDisplay}`;
  const timerProgress = 1 - secondsLeft / Math.max(1, focusPreset * 60);

  const hasFullWallpaper = Boolean(wallpaperUrl && wallpaperConfig?.mode === 'full');
  const hasHeroWallpaper = Boolean(wallpaperUrl && wallpaperConfig?.mode === 'hero');
  const overlayAlpha = wallpaperConfig?.overlayOpacity ?? 0.58;
  const isDarkTheme = data.settings.theme === 'deep-forest';
  const overlayColor = isDarkTheme
    ? `rgba(17, 26, 22, ${overlayAlpha})`
    : `rgba(246, 250, 246, ${overlayAlpha})`;

  return (
    <div className="relative min-h-full">
      {/* Full-page custom photo background */}
      {hasFullWallpaper && wallpaperUrl && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <div
            className="h-full w-full bg-cover bg-center bg-no-repeat transition-all duration-500"
            style={{ backgroundImage: `url("${wallpaperUrl}")` }}
          />
          <div
            className="absolute inset-0 transition-all duration-300"
            style={{ backgroundColor: overlayColor }}
          />
        </div>
      )}

      <div className="relative z-10 mx-auto max-w-7xl space-y-6 px-6 py-6 animate-fade-in">
        {/* Top Hero Banner: Time, Date, Greeting & Real-time Weather */}
        <section
          className={`relative overflow-visible rounded-3xl border border-brand-border/60 p-6 shadow-soft ${
            hasHeroWallpaper
              ? 'bg-surface'
              : hasFullWallpaper
              ? 'bg-surface/80 backdrop-blur-md'
              : 'hero-surface'
          }`}
        >
          {/* Hero-mode photo backdrop */}
          {hasHeroWallpaper && wallpaperUrl ? (
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
              <div
                className="h-full w-full bg-cover bg-center bg-no-repeat"
                style={{ backgroundImage: `url("${wallpaperUrl}")` }}
              />
              <div
                className="absolute inset-0 transition-all duration-300"
                style={{ backgroundColor: overlayColor }}
              />
            </div>
          ) : (
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
              <div className="absolute -right-12 -top-12 h-52 w-52 rounded-full bg-warm/15 blur-3xl" />
              <div className="absolute -bottom-16 left-1/3 h-48 w-48 rounded-full bg-brand/15 blur-3xl" />
            </div>
          )}

          {/* Wallpaper Customize Button & Popover */}
          <div className="relative z-20 mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-border bg-surface/85 py-1 pl-1.5 pr-3 text-xs font-medium text-brand backdrop-blur-sm">
              {userAvatarUrl ? (
                <img
                  src={userAvatarUrl}
                  alt="avatar"
                  className="h-5 w-5 rounded-full object-cover ring-1 ring-brand-border"
                />
              ) : (
                <Sparkles className="ml-1 h-3.5 w-3.5 text-warm" />
              )}
              <span>
                你好，{data.settings.researcherName || '科研探索者'} · {getGreeting(now.getHours())}
              </span>
            </div>

            <div className="relative">
              <button
                onClick={() => setShowWallpaperMenu((v) => !v)}
                className="flex items-center gap-1.5 rounded-full border border-line/90 bg-surface/85 px-3 py-1 text-xs font-medium text-ink shadow-sm backdrop-blur-sm transition hover:border-brand-border hover:text-brand"
                title="用你喜欢的照片自定义主页背景"
              >
                <ImageIcon className="h-3.5 w-3.5 text-brand" />
                <span>{wallpaperUrl ? '调整主页照片' : '换主页照片'}</span>
              </button>

              {showWallpaperMenu && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-line bg-surface p-4 shadow-2xl animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-ink">自定义主页照片</span>
                    <button
                      onClick={() => setShowWallpaperMenu(false)}
                      className="text-xs text-muted hover:text-ink"
                    >
                      收起
                    </button>
                  </div>

                  <button
                    onClick={onPickWallpaper}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand py-2 text-xs font-medium text-white transition hover:bg-brand-hover"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    {wallpaperUrl ? '更换另一张本地照片' : '从电脑选择照片'}
                  </button>

                  {wallpaperUrl && wallpaperConfig && (
                    <div className="mt-3.5 space-y-3 border-t border-line pt-3">
                      <div>
                        <span className="text-[11px] font-medium text-muted">照片展示范围</span>
                        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                          <button
                            onClick={() => onUpdateWallpaperConfig({ mode: 'full' })}
                            className={`rounded-xl py-1.5 text-xs font-medium transition ${
                              wallpaperConfig.mode === 'full'
                                ? 'bg-brand-soft text-brand ring-1 ring-brand-border'
                                : 'bg-subtle text-muted hover:text-ink'
                            }`}
                          >
                            主页全屏背景
                          </button>
                          <button
                            onClick={() => onUpdateWallpaperConfig({ mode: 'hero' })}
                            className={`rounded-xl py-1.5 text-xs font-medium transition ${
                              wallpaperConfig.mode === 'hero'
                                ? 'bg-brand-soft text-brand ring-1 ring-brand-border'
                                : 'bg-subtle text-muted hover:text-ink'
                            }`}
                          >
                            仅顶部横幅
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-muted">柔光遮罩浓度</span>
                          <span className="font-mono text-brand">
                            {Math.round(overlayAlpha * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={15}
                          max={85}
                          value={Math.round(overlayAlpha * 100)}
                          onChange={(e) =>
                            onUpdateWallpaperConfig({
                              overlayOpacity: Number(e.target.value) / 100,
                            })
                          }
                          className="mt-1.5 w-full accent-[var(--accent-primary)]"
                        />
                      </div>

                      <button
                        onClick={() => {
                          onClearWallpaper();
                          setShowWallpaperMenu(false);
                        }}
                        className="w-full rounded-xl border border-line py-1.5 text-xs text-muted hover:bg-rose-50 hover:text-rose-500"
                      >
                        恢复默认主题背景
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
            {/* Left: Clock + Date + Milestone Pills */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 pt-1">
                <h1 className="font-mono text-5xl font-bold tracking-tight text-ink sm:text-6xl">
                  {timeString}
                </h1>
                <div className="flex flex-col text-sm text-muted">
                  <span className="flex items-center gap-1.5 font-medium text-ink">
                    <CalendarDays className="h-4 w-4 text-brand" />
                    {dateString}
                  </span>
                  <span className="mt-0.5 text-xs text-muted">
                    第 {weekNum} 周 · {data.projects.length} 个课题 · {data.literature.length} 篇文献 ·{' '}
                    {data.experiments.filter((e) => e.status === 'running').length} 项进行中实验
                  </span>
                </div>
              </div>

              {/* Research Milestone Countdowns (Fixed Date + Weekly Recurring) */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {milestones.map((ms) => {
                  const daysLeft = calcMilestoneDaysLeft(ms);
                  const isWeekly = ms.mode === 'weekly';
                  const urgent = daysLeft <= 2;
                  return (
                    <div
                      key={ms.id}
                      className={`group inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs backdrop-blur-sm ${
                        urgent
                          ? 'border-warm/40 bg-warm-soft/90 text-warm'
                          : 'border-line/90 bg-surface/80 text-ink'
                      }`}
                    >
                      <Flag className={`h-3 w-3 ${urgent ? 'text-warm' : 'text-brand'}`} />
                      <span className="font-medium">{ms.title}</span>
                      {isWeekly && (
                        <span className="rounded bg-subtle px-1 py-0.5 text-[10px] font-medium text-muted">
                          {getWeekdayFullLabel(ms.weekday)}
                        </span>
                      )}
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                          urgent ? 'bg-warm text-white' : 'bg-brand-soft text-brand'
                        }`}
                      >
                        {daysLeft < 0
                          ? `已超 ${Math.abs(daysLeft)}天`
                          : daysLeft === 0
                          ? '就是今天'
                          : daysLeft === 1
                          ? '明天'
                          : `${daysLeft}天后`}
                      </span>
                      <button
                        onClick={() =>
                          onUpdateMilestones(milestones.filter((m) => m.id !== ms.id))
                        }
                        className="ml-0.5 text-muted opacity-0 transition group-hover:opacity-100 hover:text-rose-500"
                        title="移除该倒计时"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}

                <button
                  onClick={() => setShowAddMilestone((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-dashed border-brand-border bg-surface/65 px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand-soft"
                >
                  <Plus className="h-3 w-3" /> 节点倒计时
                </button>
              </div>

              {showAddMilestone && (
                <form
                  onSubmit={handleAddMilestone}
                  className="space-y-2.5 rounded-2xl border border-line bg-surface/95 p-3 shadow-md backdrop-blur-sm animate-fade-in"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-xl bg-subtle p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setMsMode('weekly')}
                        className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                          msMode === 'weekly'
                            ? 'bg-surface text-brand shadow-sm'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        每周循环
                      </button>
                      <button
                        type="button"
                        onClick={() => setMsMode('date')}
                        className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                          msMode === 'date'
                            ? 'bg-surface text-brand shadow-sm'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        指定日期
                      </button>
                    </div>

                    <input
                      required
                      value={msTitle}
                      onChange={(e) => setMsTitle(e.target.value)}
                      placeholder={
                        msMode === 'weekly'
                          ? '例如：课题组例会 / 周报提交'
                          : '例如：论文投稿截稿 / 开题答辩'
                      }
                      className="min-w-[160px] flex-1 rounded-xl border border-line bg-elevated px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
                    />

                    {msMode === 'date' && (
                      <input
                        required
                        type="date"
                        value={msDate}
                        onChange={(e) => setMsDate(e.target.value)}
                        className="rounded-xl border border-line bg-elevated px-2.5 py-1.5 text-xs text-ink outline-none focus:border-brand"
                      />
                    )}

                    <button
                      type="submit"
                      className="rounded-xl bg-brand px-3.5 py-1.5 text-xs font-medium text-white hover:bg-brand-hover"
                    >
                      添加
                    </button>
                  </div>

                  {msMode === 'weekly' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-muted">选择循环日：</span>
                      {WEEKDAY_LABELS.map((w) => (
                        <button
                          key={w.value}
                          type="button"
                          onClick={() => setMsWeekday(w.value)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                            msWeekday === w.value
                              ? 'bg-brand text-white shadow-sm'
                              : 'bg-subtle text-muted hover:text-ink'
                          }`}
                        >
                          {w.full}
                        </button>
                      ))}
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* Right: Weather Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-line/80 bg-surface/85 p-4 shadow-card backdrop-blur-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-subtle/90">
                      {renderWeatherIcon(weather?.weatherCode, 'h-8 w-8')}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        {editingCity ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              setEditingCity(false);
                              onRefreshWeather(cityInput.trim() || '北京');
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              value={cityInput}
                              onChange={(e) => setCityInput(e.target.value)}
                              placeholder="输入城市名"
                              autoFocus
                              className="w-28 rounded-lg border border-brand-border bg-surface px-2 py-0.5 text-xs text-ink outline-none focus:border-brand"
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-brand px-2 py-0.5 text-xs text-white hover:bg-brand-hover"
                            >
                              确定
                            </button>
                          </form>
                        ) : (
                          <button
                            onClick={() => {
                              setCityInput(weather?.city || data.settings.weather.city || '北京');
                              setEditingCity(true);
                            }}
                            className="group flex items-center gap-1 text-sm font-semibold text-ink hover:text-brand"
                            title="点击切换城市"
                          >
                            <MapPin className="h-3.5 w-3.5 text-brand" />
                            <span>{weather?.city || data.settings.weather.city || '北京'}</span>
                            <Edit3 className="h-3 w-3 opacity-0 transition group-hover:opacity-70" />
                          </button>
                        )}
                        <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-medium text-brand">
                          {weather ? weather.conditionText : weatherLoading ? '获取中...' : '离线'}
                        </span>
                      </div>

                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-3xl font-bold text-ink">
                          {weather ? `${weather.temperature}°C` : '--°C'}
                        </span>
                        {weather && (
                          <span className="text-xs text-muted">
                            {weather.tempMin}° ~ {weather.tempMax}° · 体感 {weather.apparentTemperature}°
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => onRefreshWeather()}
                    disabled={weatherLoading}
                    className="rounded-xl p-2 text-muted transition hover:bg-subtle hover:text-brand"
                    title="刷新天气"
                  >
                    <RefreshCw className={`h-4 w-4 ${weatherLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {weatherError ? (
                  <p className="mt-2 text-xs text-warm">{weatherError}</p>
                ) : weather ? (
                  <div className="mt-3 flex items-center justify-between border-t border-line/70 pt-2.5 text-xs text-muted">
                    <span className="flex items-center gap-1">
                      <Droplets className="h-3.5 w-3.5 text-brand" /> 湿度 {weather.humidity}%
                    </span>
                    <span className="flex items-center gap-1">
                      <Wind className="h-3.5 w-3.5 text-brand" /> 风速 {weather.windSpeed} km/h
                    </span>
                    {weather.forecast[0] && (
                      <span>
                        明日 {weather.forecast[0].conditionText} {weather.forecast[0].tempMin}°/
                        {weather.forecast[0].tempMax}°
                      </span>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Daily Motivational Quote Bar */}
          <div className="relative z-10 mt-5 rounded-2xl border border-line/80 bg-surface/85 px-5 py-3.5 backdrop-blur-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-warm-soft text-warm">
                  <Quote className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium leading-relaxed text-ink">
                    “{currentQuote.text}”
                  </p>
                  <p className="mt-0.5 text-xs text-muted">—— {currentQuote.author}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                <button
                  onClick={() => onToggleFavoriteQuote(currentQuote.id)}
                  className={`rounded-xl p-2 transition ${
                    isFavQuote
                      ? 'bg-rose-50 text-rose-500'
                      : 'text-muted hover:bg-subtle hover:text-ink'
                  }`}
                  title="收藏这句名言"
                >
                  <Heart className={`h-4 w-4 ${isFavQuote ? 'fill-current' : ''}`} />
                </button>
                <button
                  onClick={() => setQuoteIdx((i) => (i + 1) % allQuotes.length)}
                  className="flex items-center gap-1 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-brand-border hover:text-brand"
                  title="换一句励志名言"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  换一句
                </button>
                <button
                  onClick={() => setShowAddQuote((v) => !v)}
                  className="flex items-center gap-1 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-brand-border hover:text-brand"
                  title="添加自己的座右铭"
                >
                  <Plus className="h-3.5 w-3.5" />
                  自添
                </button>
                <button
                  onClick={() =>
                    onOpenGeminiWithPrompt(
                      '请结合今天的科研节奏，给我写一句简短温暖、有力量感且不落俗套的科研鼓励话语，再顺手给一条今天保持专注的小建议。'
                    )
                  }
                  className="flex items-center gap-1 rounded-xl bg-brand-soft px-2.5 py-1.5 text-xs font-medium text-brand transition hover:bg-brand hover:text-white"
                  title="去 AI 生成今日专属寄语"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  AI 寄语
                </button>
              </div>
            </div>

            {showAddQuote && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newQuoteText.trim()) return;
                  onAddCustomQuote(newQuoteText.trim(), newQuoteAuthor.trim() || '我的科研座右铭');
                  setNewQuoteText('');
                  setNewQuoteAuthor('');
                  setShowAddQuote(false);
                  setQuoteIdx(0);
                }}
                className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3"
              >
                <input
                  value={newQuoteText}
                  onChange={(e) => setNewQuoteText(e.target.value)}
                  placeholder="写下激励你的名言或个人座右铭..."
                  className="min-w-[240px] flex-1 rounded-xl border border-line bg-elevated px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
                />
                <input
                  value={newQuoteAuthor}
                  onChange={(e) => setNewQuoteAuthor(e.target.value)}
                  placeholder="出处/作者（可选）"
                  className="w-40 rounded-xl border border-line bg-elevated px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-brand px-3.5 py-1.5 text-xs font-medium text-white hover:bg-brand-hover"
                >
                  保存
                </button>
              </form>
            )}
          </div>
        </section>

        {/* Main Content Grid: Projects (Left 8 cols) + Focus, Quick Todos & Tasks (Right 4 cols) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Projects Section */}
          <section className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                  <Compass className="h-5 w-5 text-brand" />
                  我的科研课题空间
                </h2>
                <p className="text-xs text-muted">
                  每个课题拥有独立的文献管理、实验计划、每日最新文献推送与灵感随记
                </p>
              </div>
              <button
                onClick={openNewProjectModal}
                className="flex items-center gap-1.5 rounded-2xl bg-brand px-4 py-2 text-sm font-medium text-white shadow-glow transition hover:bg-brand-hover active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                新建课题
              </button>
            </div>

            {data.projects.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-line bg-surface/60 py-14 text-center">
                <FlaskConical className="h-10 w-10 text-brand/60" />
                <p className="mt-3 text-sm font-medium text-ink">还没有创建科研课题</p>
                <p className="mt-1 text-xs text-muted">点击上方「新建课题」，开启清爽高效的科研管理</p>
                <button
                  onClick={openNewProjectModal}
                  className="mt-4 rounded-xl bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover"
                >
                  立即新建第一个课题
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {data.projects.map((proj) => {
                  const projLit = data.literature.filter((l) => l.projectId === proj.id);
                  const projExp = data.experiments.filter((e) => e.projectId === proj.id);
                  const totalSteps = projExp.reduce((acc, e) => acc + e.steps.length, 0);
                  const doneSteps = projExp.reduce(
                    (acc, e) => acc + e.steps.filter((s) => s.done).length,
                    0
                  );
                  const expProgress =
                    totalSteps > 0
                      ? Math.round((doneSteps / totalSteps) * 100)
                      : projExp.length > 0
                      ? Math.round(
                          (projExp.filter((e) => e.status === 'completed').length / projExp.length) *
                            100
                        )
                      : 0;
                  const isConfirmingDelete = confirmDeleteProjId === proj.id;

                  return (
                    <div
                      key={proj.id}
                      onClick={() => !isConfirmingDelete && onOpenProject(proj.id)}
                      className={`group relative cursor-pointer overflow-hidden rounded-3xl border border-line p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-border hover:shadow-soft ${
                        hasFullWallpaper ? 'bg-surface/90 backdrop-blur-md' : 'bg-surface'
                      }`}
                    >
                      <div
                        className="absolute inset-x-0 top-0 h-1.5"
                        style={{ backgroundColor: proj.color || '#1E5EFF' }}
                      />

                      <div className="flex items-start justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
                            style={{ backgroundColor: proj.color || '#1E5EFF' }}
                          >
                            <FlaskConical className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <span className="inline-block rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-muted">
                              {proj.field} · {proj.stage}
                            </span>
                          </div>
                        </div>

                        {isConfirmingDelete ? (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1 rounded-xl bg-rose-50 px-2 py-1"
                          >
                            <button
                              onClick={() => {
                                onDeleteProject(proj.id);
                                setConfirmDeleteProjId(null);
                              }}
                              className="rounded-lg bg-rose-500 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-600"
                            >
                              确认删除
                            </button>
                            <button
                              onClick={() => setConfirmDeleteProjId(null)}
                              className="px-1.5 text-[11px] text-muted hover:text-ink"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                            <button
                              onClick={(e) => openEditProjectModal(proj, e)}
                              className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-brand"
                              title="编辑课题"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteProjId(proj.id);
                              }}
                              className="rounded-lg p-1.5 text-muted hover:bg-rose-50 hover:text-rose-500"
                              title="删除课题"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <h3 className="mt-3 line-clamp-2 text-base font-bold text-ink group-hover:text-brand">
                        {proj.name}
                      </h3>
                      {proj.subtitle && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">
                          {proj.subtitle}
                        </p>
                      )}

                      {proj.feed.keywords.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {proj.feed.keywords.slice(0, 3).map((kw) => (
                            <span
                              key={kw}
                              className="rounded-lg bg-brand-soft/70 px-2 py-0.5 text-[11px] text-brand"
                            >
                              #{kw}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-4 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted">实验进度</span>
                          <span className="font-semibold text-brand">{expProgress}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${expProgress}%`,
                              backgroundColor: proj.color || '#1E5EFF',
                            }}
                          />
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3 text-xs text-muted">
                        <div className="flex items-center gap-3">
                          <span className="flex items-center gap-1">
                            <BookOpen className="h-3.5 w-3.5 text-brand" />
                            {projLit.length} 文献
                          </span>
                          <span className="flex items-center gap-1">
                            <Target className="h-3.5 w-3.5 text-warm" />
                            {projExp.length} 实验
                          </span>
                          {proj.feed.items.length > 0 && (
                            <span className="rounded-full bg-warm-soft px-2 py-0.5 text-[11px] font-medium text-warm">
                              {proj.feed.items.length} 篇推送
                            </span>
                          )}
                        </div>
                        <span className="flex items-center gap-1 font-medium text-brand transition group-hover:translate-x-0.5">
                          进入 <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Sidebar: Flexible Focus Flow + Daily Quick Todos + Active Experiments */}
          <aside className="lg:col-span-4 space-y-5">
            {/* 1. Flexible Self-Selected Focus Timer Card */}
            <div
              className={`rounded-3xl border border-line p-5 shadow-card ${
                hasFullWallpaper ? 'bg-surface/90 backdrop-blur-md' : 'bg-surface'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Timer className="h-4 w-4 text-brand" />
                  科研专注心流
                </h3>
                <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-medium text-brand">
                  今日 {todayFocus?.minutes || 0} 分钟
                </span>
              </div>

              {focusDoneBanner && (
                <div className="mt-3 rounded-xl bg-brand-soft px-3 py-2 text-xs font-semibold text-brand animate-fade-in">
                  {focusDoneBanner}
                </div>
              )}

              {/* Focus task intention input */}
              <input
                value={focusGoal}
                onChange={(e) => setFocusGoal(e.target.value)}
                placeholder="写下当前专注小目标（如：精读第 2 篇文献）..."
                className="mt-3 w-full rounded-xl border border-line/80 bg-elevated px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
              />

              {/* Circular Progress + Controls */}
              <div className="mt-4 flex items-center justify-between gap-4">
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                    <circle
                      cx="48"
                      cy="48"
                      r="40"
                      fill="none"
                      stroke="var(--bg-subtle)"
                      strokeWidth="7"
                    />
                    <circle
                      cx="48"
                      cy="48"
                      r="40"
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 40}
                      strokeDashoffset={2 * Math.PI * 40 * (1 - timerProgress)}
                      className="transition-all duration-500"
                    />
                  </svg>
                  <span className="absolute font-mono text-lg font-bold text-ink">
                    {clockFormatted}
                  </span>
                </div>

                <div className="flex-1 space-y-2.5">
                  {/* Custom duration picker: -5 / input / +5 / save */}
                  <div className="flex items-center gap-1 rounded-xl border border-line bg-elevated p-1">
                    <button
                      type="button"
                      onClick={() => applyFocusMinutes(focusPreset - 5)}
                      className="flex h-6 w-6 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink"
                      title="减少 5 分钟"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={customMinsInput}
                      onChange={(e) => setCustomMinsInput(e.target.value)}
                      onBlur={() => {
                        const parsed = parseInt(customMinsInput, 10);
                        if (!Number.isNaN(parsed) && parsed > 0) applyFocusMinutes(parsed);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const parsed = parseInt(customMinsInput, 10);
                          if (!Number.isNaN(parsed) && parsed > 0) applyFocusMinutes(parsed);
                        }
                      }}
                      className="w-12 bg-transparent text-center font-mono text-xs font-bold text-ink outline-none"
                      title="直接输入任意专注分钟数（1~300 分钟）"
                    />
                    <span className="text-[11px] text-muted">分钟</span>
                    <button
                      type="button"
                      onClick={() => applyFocusMinutes(focusPreset + 5)}
                      className="flex h-6 w-6 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink"
                      title="增加 5 分钟"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAsPreset}
                      className="ml-auto rounded-lg bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand hover:bg-brand hover:text-white"
                      title="将当前分钟数保存为下方常用按钮"
                    >
                      存常用
                    </button>
                  </div>

                  {/* Action buttons */}
                  <div className="flex gap-2">
                    <button
                      onClick={() => setTimerRunning((r) => !r)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand py-2 text-xs font-medium text-white transition hover:bg-brand-hover"
                    >
                      {timerRunning ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      {timerRunning ? '暂停' : '开始专注'}
                    </button>
                    <button
                      onClick={() => {
                        setTimerRunning(false);
                        setSecondsLeft(focusPreset * 60);
                      }}
                      className="rounded-xl border border-line p-2 text-muted hover:bg-subtle hover:text-ink"
                      title="重置计时"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Preset Chips (customizable) */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {focusPresets.map((m) => (
                  <button
                    key={m}
                    onClick={() => applyFocusMinutes(m)}
                    className={`group inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-medium transition ${
                      focusPreset === m
                        ? 'bg-brand-soft text-brand ring-1 ring-brand-border'
                        : 'bg-subtle text-muted hover:text-ink'
                    }`}
                  >
                    <span>{m}分</span>
                    {focusPresets.length > 2 && (
                      <span
                        onClick={(e) => handleRemovePreset(m, e)}
                        className="hidden text-[10px] text-muted hover:text-rose-500 group-hover:inline"
                        title="移除该预设"
                      >
                        ×
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {/* Mini 7-Day Focus Trend */}
              <div className="mt-4 border-t border-line/70 pt-3">
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>近 7 日专注趋势</span>
                  <span>
                    累计 {last7DaysFocus.reduce((a, b) => a + b.minutes, 0)} 分钟
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-7 items-end gap-1.5 h-12">
                  {last7DaysFocus.map((d) => {
                    const hPct = d.minutes > 0 ? Math.max(16, Math.round((d.minutes / max7DayMins) * 100)) : 8;
                    return (
                      <div
                        key={d.date}
                        className="flex h-full flex-col items-center justify-end gap-1"
                        title={`${d.date}：专注 ${d.minutes} 分钟`}
                      >
                        <div className="flex w-full flex-1 items-end justify-center">
                          <div
                            className={`w-full max-w-[18px] rounded-t-md transition-all ${
                              d.minutes > 0 ? 'bg-brand' : 'bg-subtle'
                            }`}
                            style={{ height: `${hPct}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-muted">{d.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 2. Quick Daily To-Do Widget */}
            <div
              className={`rounded-3xl border border-line p-5 shadow-card ${
                hasFullWallpaper ? 'bg-surface/90 backdrop-blur-md' : 'bg-surface'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <ListTodo className="h-4 w-4 text-brand" />
                  今日科研速办
                </h3>
                {quickTodos.some((t) => t.done) && (
                  <button
                    onClick={() => onUpdateQuickTodos(quickTodos.filter((t) => !t.done))}
                    className="text-[11px] text-muted hover:text-brand"
                  >
                    清理已完成
                  </button>
                )}
              </div>

              <form onSubmit={handleAddTodo} className="mt-3 flex gap-1.5">
                <input
                  value={todoInput}
                  onChange={(e) => setTodoInput(e.target.value)}
                  placeholder="随手记一条今日待办（回车添加）..."
                  className="flex-1 rounded-xl border border-line bg-elevated px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white transition"
                >
                  添加
                </button>
              </form>

              <div className="mt-3 space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                {quickTodos.length === 0 ? (
                  <p className="py-3 text-center text-xs text-muted">
                    把琐碎小事记在这里，清空大脑专注核心科研
                  </p>
                ) : (
                  quickTodos.map((todo) => (
                    <div
                      key={todo.id}
                      className="group flex items-center justify-between gap-2 rounded-xl bg-elevated px-3 py-2 text-xs"
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={todo.done}
                          onChange={() =>
                            onUpdateQuickTodos(
                              quickTodos.map((t) =>
                                t.id === todo.id ? { ...t, done: !t.done } : t
                              )
                            )
                          }
                          className="accent-[var(--accent-primary)]"
                        />
                        <span
                          className={`truncate ${
                            todo.done ? 'line-through text-muted' : 'text-ink'
                          }`}
                        >
                          {todo.text}
                        </span>
                      </label>
                      <button
                        onClick={() =>
                          onUpdateQuickTodos(quickTodos.filter((t) => t.id !== todo.id))
                        }
                        className="text-muted opacity-0 transition group-hover:opacity-100 hover:text-rose-500"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* 3. Active Experiments Across Projects */}
            <div
              className={`rounded-3xl border border-line p-5 shadow-card ${
                hasFullWallpaper ? 'bg-surface/90 backdrop-blur-md' : 'bg-surface'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <CheckCircle2 className="h-4 w-4 text-warm" />
                  近期实验任务速览
                </h3>
                <span className="text-xs text-muted">{activeExperiments.length} 项待推进</span>
              </div>

              <div className="mt-3 space-y-3">
                {activeExperiments.length === 0 ? (
                  <p className="rounded-2xl bg-subtle/60 py-5 text-center text-xs text-muted">
                    当前没有进行中的实验计划
                  </p>
                ) : (
                  activeExperiments.map((exp) => {
                    const proj = data.projects.find((p) => p.id === exp.projectId);
                    const nextStep = exp.steps.find((s) => !s.done);
                    return (
                      <div
                        key={exp.id}
                        className="rounded-2xl border border-line/80 bg-elevated p-3.5 transition hover:border-brand-border"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            onClick={() => proj && onOpenProject(proj.id)}
                            className="truncate text-left text-xs font-semibold text-ink hover:text-brand"
                          >
                            {exp.title}
                          </button>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              exp.priority === 'high'
                                ? 'bg-warm-soft text-warm'
                                : 'bg-brand-soft text-brand'
                            }`}
                          >
                            {exp.dueDate || '未设截止'}
                          </span>
                        </div>
                        {proj && (
                          <p className="mt-0.5 truncate text-[11px] text-muted">{proj.name}</p>
                        )}
                        {nextStep && (
                          <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-xl bg-surface px-2.5 py-1.5 text-xs text-ink">
                            <input
                              type="checkbox"
                              checked={nextStep.done}
                              onChange={() => onToggleExperimentStep(exp.id, nextStep.id)}
                              className="mt-0.5 accent-[var(--accent-primary)]"
                            />
                            <span className="line-clamp-2 text-[11px] leading-snug">
                              下一步：{nextStep.text}
                            </span>
                          </label>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </aside>
        </div>

        {/* Create / Edit Project Modal */}
        {showProjectModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-3xl border border-line bg-surface p-6 shadow-2xl animate-fade-in">
              <h3 className="text-lg font-bold text-ink">
                {editingProject ? '编辑科研课题' : '新建科研课题'}
              </h3>
              <p className="mt-1 text-xs text-muted">
                为课题设置名称、阶段与追踪关键词，系统将自动为其开启独立的文献、实验与每日推送空间。
              </p>

              <form onSubmit={handleSaveProject} className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">课题名称 *</label>
                  <input
                    required
                    value={projName}
                    onChange={(e) => setProjName(e.target.value)}
                    placeholder="例如：固态电池界面调控机制研究"
                    className="w-full rounded-xl border border-line bg-elevated px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink">所属学科方向</label>
                    <input
                      value={projField}
                      onChange={(e) => setProjField(e.target.value)}
                      placeholder="如：材料 / 人工智能 / 生物医学"
                      className="w-full rounded-xl border border-line bg-elevated px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink">当前阶段</label>
                    <select
                      value={projStage}
                      onChange={(e) => setProjStage(e.target.value as ProjectItem['stage'])}
                      className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                    >
                      {PROJECT_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">一句话简介（可选）</label>
                  <input
                    value={projSubtitle}
                    onChange={(e) => setProjSubtitle(e.target.value)}
                    placeholder="简述核心切入点或本阶段目标"
                    className="w-full rounded-xl border border-line bg-elevated px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">
                    每日文献推送关键词（逗号分隔，推荐英文关键词以命中更多国际顶刊）
                  </label>
                  <input
                    value={projKeywords}
                    onChange={(e) => setProjKeywords(e.target.value)}
                    placeholder="如：solid state battery, interface engineering, lithium dendrite"
                    className="w-full rounded-xl border border-line bg-elevated px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">核心研究目标</label>
                  <textarea
                    rows={2}
                    value={projGoals}
                    onChange={(e) => setProjGoals(e.target.value)}
                    placeholder="写下你的研究假设、里程碑或投稿目标..."
                    className="w-full rounded-xl border border-line bg-elevated px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink">课题主题色</label>
                  <div className="flex flex-wrap gap-2">
                    {PROJECT_COLORS.map((c) => (
                      <button
                        type="button"
                        key={c}
                        onClick={() => setProjColor(c)}
                        className={`h-7 w-7 rounded-full transition ${
                          projColor === c
                            ? 'scale-110 ring-2 ring-ink ring-offset-2'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowProjectModal(false)}
                    className="rounded-xl border border-line px-4 py-2 text-sm text-muted hover:bg-subtle"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-brand px-5 py-2 text-sm font-medium text-white hover:bg-brand-hover"
                  >
                    {editingProject ? '保存修改' : '创建课题'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
