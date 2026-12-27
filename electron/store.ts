import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AppData } from './types';

export const CURRENT_SCHEMA_VERSION = 3;

export const DEFAULT_AI_LINKS = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    url: 'https://chat.deepseek.com',
    tagline: '深度推理、公式推导与中文科研分析利器',
    badgeColor: '#3B6EF6',
  },
  {
    id: 'doubao',
    name: '豆包',
    url: 'https://www.doubao.com/chat/',
    tagline: '中文流畅自然，适合文献速读、润色与日常问答',
    badgeColor: '#2596FF',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    url: 'https://gemini.google.com/app',
    tagline: '长上下文多模态强项，适合整篇英文论文精读',
    badgeColor: '#1E5EFF',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    url: 'https://chatgpt.com',
    tagline: '综合科研写作、代码调试与英文润色全能助手',
    badgeColor: '#10A37F',
  },
  {
    id: 'kimi',
    name: 'Kimi',
    url: 'https://kimi.moonshot.cn',
    tagline: '支持直接拖入长篇 PDF 文献解析与总结',
    badgeColor: '#161925',
  },
];

function getPointerFilePath(): string {
  return path.join(app.getPath('userData'), 'storage-location.json');
}

function getAppBaseDirectory(): string {
  // 1. Portable .exe: PORTABLE_EXECUTABLE_DIR is the exact folder where user downloaded/placed the .exe
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    return process.env.PORTABLE_EXECUTABLE_DIR;
  }
  // 2. Installed .exe: folder where Kairos.exe is installed
  if (app.isPackaged) {
    return path.dirname(app.getPath('exe'));
  }
  // 3. Development mode: workspace root
  return process.cwd();
}

function isDirWritable(targetDir: string): boolean {
  try {
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    const probe = path.join(targetDir, `.write-test-${process.pid}`);
    fs.writeFileSync(probe, 'ok', 'utf-8');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

let cachedDefaultDir: string | null = null;

export function getDefaultDataDir(): string {
  if (cachedDefaultDir) return cachedDefaultDir;
  const alongsideAppDir = path.join(getAppBaseDirectory(), 'KairosData');
  if (isDirWritable(alongsideAppDir)) {
    cachedDefaultDir = alongsideAppDir;
    return alongsideAppDir;
  }
  // Fallback only if user installed into an admin-locked folder like C:\Program Files
  const fallback = path.join(app.getPath('userData'), 'KairosData');
  if (!fs.existsSync(fallback)) {
    fs.mkdirSync(fallback, { recursive: true });
  }
  cachedDefaultDir = fallback;
  return fallback;
}

function isSameOrInside(child: string, parent: string): boolean {
  const c = path.resolve(child).toLowerCase();
  const p = path.resolve(parent).toLowerCase();
  return c === p || c.startsWith(p + path.sep);
}

/**
 * Safety guard: user data must NEVER live directly inside the program install folder,
 * because uninstall / upgrade routines of the installer clean that folder.
 * If a chosen/custom directory is the install folder, redirect to its "KairosData" subfolder
 * and migrate any loose data files that older versions placed there.
 */
function resolveSafeDataDir(requested: string): string {
  const resolved = path.resolve(requested);
  const base = path.resolve(getAppBaseDirectory());
  if (!app.isPackaged || !isSameOrInside(resolved, base)) {
    return resolved;
  }
  if (resolved.toLowerCase().startsWith(path.join(base, 'KairosData').toLowerCase())) {
    return resolved;
  }
  const safe = path.join(base, 'KairosData');
  if (!fs.existsSync(safe)) fs.mkdirSync(safe, { recursive: true });
  try {
    const looseNames = fs.readdirSync(resolved).filter(
      (n) =>
        n === 'accounts.json' ||
        n === 'attachments' ||
        n === 'wallpapers' ||
        n === 'avatars' ||
        /^store-.*\.json$/.test(n) ||
        /^backup-.*\.json$/.test(n) ||
        n === 'luminalab-store.json'
    );
    for (const n of looseNames) {
      const dest = path.join(safe, n);
      if (!fs.existsSync(dest)) {
        fs.cpSync(path.join(resolved, n), dest, { recursive: true });
      }
    }
  } catch {
    // ignore migration issues
  }
  return safe;
}

export function getStorageLocationInfo(): {
  currentDir: string;
  defaultDir: string;
  isCustom: boolean;
} {
  const defaultDir = getDefaultDataDir();
  const pointerPath = getPointerFilePath();
  if (fs.existsSync(pointerPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(pointerPath, 'utf-8')) as {
        customDataDir?: string;
      };
      if (parsed.customDataDir && typeof parsed.customDataDir === 'string') {
        const safeDir = resolveSafeDataDir(parsed.customDataDir);
        return {
          currentDir: safeDir,
          defaultDir,
          isCustom: path.resolve(safeDir) !== path.resolve(defaultDir),
        };
      }
    } catch {
      // ignore invalid pointer
    }
  }
  return { currentDir: defaultDir, defaultDir, isCustom: false };
}

export function getDataDir(): string {
  const { currentDir, isCustom } = getStorageLocationInfo();
  if (!fs.existsSync(currentDir)) {
    fs.mkdirSync(currentDir, { recursive: true });
  }

  // Smoothly migrate previous %APPDATA% user data into the new app-folder KairosData if KairosData has no accounts yet
  if (!isCustom && !fs.existsSync(path.join(currentDir, 'accounts.json'))) {
    try {
      const appDataRoot = app.getPath('appData');
      const candidates = [
        path.join(app.getPath('userData'), 'data'),
        path.join(appDataRoot, 'kairos-research-workbench', 'data'),
        path.join(appDataRoot, 'luminalab-research-workbench', 'data'),
      ];
      for (const oldDir of candidates) {
        if (
          fs.existsSync(oldDir) &&
          path.resolve(oldDir) !== path.resolve(currentDir) &&
          (fs.existsSync(path.join(oldDir, 'accounts.json')) ||
            fs.existsSync(path.join(oldDir, 'luminalab-store.json')))
        ) {
          fs.cpSync(oldDir, currentDir, { recursive: true, force: false });
          break;
        }
      }
    } catch {
      // ignore migration errors
    }
  }
  return currentDir;
}

export function changeDataDir(targetDir: string): {
  currentDir: string;
  defaultDir: string;
  isCustom: boolean;
} {
  const defaultDir = path.resolve(getDefaultDataDir());
  let pickedTarget = path.resolve(targetDir);
  // Always keep data in a dedicated "KairosData" subfolder so it never mixes with program files,
  // unless the picked folder is already a Kairos data folder / the default folder.
  const alreadyDataFolder =
    pickedTarget === defaultDir ||
    path.basename(pickedTarget).toLowerCase() === 'kairosdata' ||
    fs.existsSync(path.join(pickedTarget, 'accounts.json'));
  if (!alreadyDataFolder) {
    pickedTarget = path.join(pickedTarget, 'KairosData');
  }
  const resolvedTarget = resolveSafeDataDir(pickedTarget);
  const currentDir = path.resolve(getDataDir());
  if (resolvedTarget === currentDir) {
    return getStorageLocationInfo();
  }
  if (!fs.existsSync(resolvedTarget)) {
    fs.mkdirSync(resolvedTarget, { recursive: true });
  }
  // Copy all existing accounts, stores, PDFs, wallpapers, avatars into the new directory
  if (fs.existsSync(currentDir)) {
    fs.cpSync(currentDir, resolvedTarget, { recursive: true, force: true });
  }
  const pointerPath = getPointerFilePath();
  if (resolvedTarget === defaultDir) {
    if (fs.existsSync(pointerPath)) {
      fs.unlinkSync(pointerPath);
    }
  } else {
    fs.writeFileSync(
      pointerPath,
      JSON.stringify({ customDataDir: resolvedTarget, updatedAt: new Date().toISOString() }, null, 2),
      'utf-8'
    );
  }
  return getStorageLocationInfo();
}

export function getAvatarsDir(): string {
  const dir = path.join(getDataDir(), 'avatars');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function copyAvatarToLibrary(sourceFilePath: string): string {
  const avatarsDir = getAvatarsDir();
  const ext = path.extname(sourceFilePath).toLowerCase() || '.png';
  const safeName = `avatar-${Date.now()}${ext}`;
  const destPath = path.join(avatarsDir, safeName);
  fs.copyFileSync(sourceFilePath, destPath);
  return destPath;
}

export function getAttachmentsDir(): string {
  const dir = path.join(getDataDir(), 'attachments');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getStoreFilePath(uid?: string | null): string {
  if (uid) {
    return path.join(getDataDir(), `store-${uid}.json`);
  }
  return path.join(getDataDir(), 'luminalab-store.json');
}

function todayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultData(): AppData {
  const now = new Date().toISOString();
  const sampleProjectId = 'proj-welcome-demo';

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    projects: [
      {
        id: sampleProjectId,
        name: '示例课题 · 面向高效储能的新型功能材料设计',
        subtitle: '点击可修改课题名称、研究方向与关键词，或在主页新建你的真实课题',
        field: '材料科学与工程',
        stage: '实验攻关',
        color: '#2E7D63',
        icon: 'flask',
        goals: '系统调研近三年高影响因子文献，完成关键组分筛选与电化学性能验证，并在本季度整理初稿数据。',
        createdAt: now,
        updatedAt: now,
        feed: {
          keywords: ['energy storage materials', 'solid state electrolyte', 'electrochemistry'],
          sources: ['OpenAlex', 'Crossref', 'arXiv'],
          daysWindow: 30,
          autoRefreshDaily: true,
          items: [],
        },
      },
    ],
    literature: [
      {
        id: 'lit-demo-1',
        projectId: sampleProjectId,
        title: 'Designing high-stability interfacial layers for next-generation energy storage devices',
        authors: 'A. Lin, S. Chen, M. Zhang et al.',
        journal: 'Nature Energy (示例文献)',
        year: '2025',
        doi: '10.1038/s41560-024-01500-x',
        url: 'https://www.nature.com/nenergy/',
        abstract:
          '这是一条示例文献记录。你可以点击右上角「新增文献」并粘贴真实 DOI 或论文标题，软件会自动从 Crossref / OpenAlex 抓取作者、期刊、摘要与引用数，还可以绑定本地 PDF 文件点击直开。',
        summary:
          '提出原位界面钝化策略以抑制储能器件循环过程中的界面阻抗增长，并给出了清晰的对照表征实验框架。',
        summaryProblem: '下一代储能器件在长循环中面临电极/电解质界面副反应与阻抗急剧上升的难题。',
        summaryMethod: '引入微量界面改性添加剂构建原位钝化保护层，结合原位 EIS、XRD 与 SEM 对比表征。',
        summaryConclusion: '界面阻抗显著降低且循环寿命大幅提升，其 4 组梯度对照组实验设计可直接借鉴。',
        tags: ['界面调控', '综述/核心', '可借鉴表征'],
        status: 'key',
        rating: 5,
        readingSeconds: 1620,
        citations: 128,
        notes: '核心思路：通过原位界面钝化显著降低阻抗增长。\n可借鉴点：表征实验中的对照设计非常清晰，适合参考到我们下一组对比测试中。',
        addedAt: now,
        updatedAt: now,
      },
    ],
    experiments: [
      {
        id: 'exp-demo-1',
        projectId: sampleProjectId,
        title: '第一批梯度配比样品制备与基础表征',
        hypothesis: '当添加剂比例控制在 1.5%–2.5% 区间时，界面稳定性与循环保持率达到最佳平衡。',
        status: 'running',
        priority: 'high',
        startDate: todayStr(-2),
        dueDate: todayStr(2),
        steps: [
          { id: 's1', text: '称量原料并完成真空干燥预处理（80°C, 12 h）', done: true },
          { id: 's2', text: '制备 4 组不同配比样品（0%, 1%, 2%, 3%）', done: true },
          { id: 's3', text: '完成 XRD / SEM 微观形貌与相结构测试', done: false },
          { id: 's4', text: '整理曲线数据并撰写阶段复盘', done: false },
        ],
        parameters: '温度：25°C ± 1°C；湿度 < 30%；对照组：未添加界面改性剂。',
        observations: '2% 组样品成膜均匀度明显优于 3% 组，待进一步做电化学阻抗测试验证。',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'exp-demo-2',
        projectId: sampleProjectId,
        title: '对照组重复性验证与误差棒统计',
        hypothesis: '三组平行样品的相对标准偏差可控制在 3% 以内。',
        status: 'planned',
        priority: 'medium',
        startDate: todayStr(1),
        dueDate: todayStr(6),
        steps: [
          { id: 's5', text: '准备 3 组平行对照组样品', done: false },
          { id: 's6', text: '在相同测试条件下采集原始数据', done: false },
          { id: 's7', text: '绘制带误差棒的对比图并归档', done: false },
        ],
        parameters: '平行样数量 n = 3。',
        observations: '',
        createdAt: now,
        updatedAt: now,
      },
    ],
    notes: [
      {
        id: 'note-demo-1',
        projectId: sampleProjectId,
        title: '组会灵感与下一步思考',
        content:
          '### 本周核心推进点\n- 先把「每日文献推送」里的关键词改成你当前课题的英文核心词，点一次立即更新，就能持续追踪最新论文。\n- 遇到难懂的方法或实验设计，点击右上角 **AI 助手** 一键复制课题背景跳转到 DeepSeek / 豆包 / Gemini / ChatGPT。\n- 所有数据默认保存在软件同级目录的 `KairosData` 文件夹中，升级自动保留。',
        pinned: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    quickTodos: [
      { id: 'todo-demo-1', text: '整理本周精读的核心文献三段式概要', done: false, createdAt: now },
      { id: 'todo-demo-2', text: '核对下一批实验样品表征预约时间', done: false, createdAt: now },
    ],
    milestones: [
      { id: 'ms-demo-1', title: '阶段组会汇报 PPT', targetDate: todayStr(7) },
      { id: 'ms-demo-2', title: '论文初稿数据收口', targetDate: todayStr(30) },
    ],
    chatsByScope: {},
    focusHistory: [],
    customQuotes: [],
    favoriteQuoteIds: [],
    settings: {
      theme: 'morning-grove',
      researcherName: '科研探索者',
      weather: {
        city: '北京',
      },
      gemini: {
        apiKey: '',
        baseUrl: 'https://generativelanguage.googleapis.com',
        model: 'gemini-2.5-flash',
        protocol: 'gemini',
        temperature: 0.6,
        systemPrompt:
          '你是一位严谨、温暖、富有洞察力的科研助手，擅长文献精读、实验方案设计、数据分析思路启发与中英文学术表达润色。请用清晰结构化的中文回答，必要时保留专业英文术语。',
      },
      update: {
        githubOwner: 'jiamingc211-eng',
        githubRepo: 'Kairos',
        manifestUrl: '',
        autoCheckOnLaunch: true,
      },
      pomodoroMinutes: 25,
      aiLinks: DEFAULT_AI_LINKS,
      defaultAiLinkId: 'deepseek',
    },
  };
}

/**
 * Future-proof schema migration pipeline.
 * Whenever a newer version adds fields or restructures collections,
 * upgrade stored user data safely without losing anything.
 */
export function migrateData(raw: Partial<AppData> | null | undefined): AppData {
  const defaults = createDefaultData();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const mergedSettings = {
    ...defaults.settings,
    ...(raw.settings || {}),
    weather: {
      ...defaults.settings.weather,
      ...(raw.settings?.weather || {}),
    },
    gemini: {
      ...defaults.settings.gemini,
      ...(raw.settings?.gemini || {}),
    },
    update: {
      ...defaults.settings.update,
      ...(raw.settings?.update || {}),
      githubOwner: raw.settings?.update?.githubOwner || defaults.settings.update.githubOwner,
      githubRepo: raw.settings?.update?.githubRepo || defaults.settings.update.githubRepo,
    },
    aiLinks:
      Array.isArray(raw.settings?.aiLinks) && raw.settings.aiLinks.length > 0
        ? raw.settings.aiLinks
        : DEFAULT_AI_LINKS,
    defaultAiLinkId: raw.settings?.defaultAiLinkId || 'deepseek',
  };

  const projects = Array.isArray(raw.projects)
    ? raw.projects.map((p) => ({
        ...p,
        feed: {
          keywords: Array.isArray(p.feed?.keywords) ? p.feed.keywords : [],
          sources: Array.isArray(p.feed?.sources) && p.feed.sources.length > 0
            ? p.feed.sources
            : (['OpenAlex', 'Crossref', 'arXiv'] as Array<'OpenAlex' | 'Crossref' | 'arXiv'>),
          daysWindow: (p.feed?.daysWindow === 7 || p.feed?.daysWindow === 30 || p.feed?.daysWindow === 90
            ? p.feed.daysWindow
            : 30) as 7 | 30 | 90,
          autoRefreshDaily: p.feed?.autoRefreshDaily ?? true,
          lastFetchedAt: p.feed?.lastFetchedAt,
          items: Array.isArray(p.feed?.items) ? p.feed.items : [],
        },
      }))
    : defaults.projects;

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    projects,
    literature: Array.isArray(raw.literature)
      ? raw.literature.map((l) => ({
          ...l,
          readingSeconds: typeof l.readingSeconds === 'number' ? l.readingSeconds : 0,
        }))
      : [],
    experiments: Array.isArray(raw.experiments) ? raw.experiments : [],
    notes: Array.isArray(raw.notes) ? raw.notes : [],
    quickTodos: Array.isArray(raw.quickTodos) ? raw.quickTodos : [],
    milestones: Array.isArray(raw.milestones) ? raw.milestones : [],
    chatsByScope: raw.chatsByScope && typeof raw.chatsByScope === 'object' ? raw.chatsByScope : {},
    focusHistory: Array.isArray(raw.focusHistory) ? raw.focusHistory : [],
    customQuotes: Array.isArray(raw.customQuotes) ? raw.customQuotes : [],
    favoriteQuoteIds: Array.isArray(raw.favoriteQuoteIds) ? raw.favoriteQuoteIds : [],
    settings: mergedSettings,
  };
}

export function loadStore(uid?: string | null): AppData {
  const filePath = getStoreFilePath(uid);
  if (!fs.existsSync(filePath)) {
    const initial = createDefaultData();
    saveStore(initial, uid);
    return initial;
  }

  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(content) as Partial<AppData>;
    const migrated = migrateData(parsed);
    if ((parsed.schemaVersion ?? 0) < CURRENT_SCHEMA_VERSION) {
      // Keep a safety backup before upgrading schema
      const backupPath = path.join(
        getDataDir(),
        `backup-v${parsed.schemaVersion ?? 0}-${Date.now()}.json`
      );
      fs.writeFileSync(backupPath, content, 'utf-8');
      saveStore(migrated, uid);
    }
    return migrated;
  } catch (err) {
    console.error('[Store] Failed to load store, creating recovery backup:', err);
    try {
      fs.copyFileSync(filePath, `${filePath}.corrupted-${Date.now()}.bak`);
    } catch {
      // ignore
    }
    const fallback = createDefaultData();
    saveStore(fallback, uid);
    return fallback;
  }
}

export function saveStore(data: AppData, uid?: string | null): void {
  const filePath = getStoreFilePath(uid);
  const tempPath = `${filePath}.tmp`;
  const payload: AppData = {
    ...data,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
  fs.writeFileSync(tempPath, JSON.stringify(payload, null, 2), 'utf-8');
  fs.renameSync(tempPath, filePath);
}

export function copyAttachmentToLibrary(sourceFilePath: string): string {
  const attachmentsDir = getAttachmentsDir();
  const baseName = path.basename(sourceFilePath);
  const safeName = `${Date.now()}-${baseName.replace(/[<>:"/\\|?*]/g, '_')}`;
  const destPath = path.join(attachmentsDir, safeName);
  fs.copyFileSync(sourceFilePath, destPath);
  return destPath;
}

export function getWallpapersDir(): string {
  const dir = path.join(getDataDir(), 'wallpapers');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function copyWallpaperToLibrary(sourceFilePath: string): string {
  const wallpapersDir = getWallpapersDir();
  const ext = path.extname(sourceFilePath).toLowerCase() || '.png';
  const safeName = `dashboard-bg-${Date.now()}${ext}`;
  const destPath = path.join(wallpapersDir, safeName);
  fs.copyFileSync(sourceFilePath, destPath);
  return destPath;
}

export function readImageAsDataUrl(filePath: string): string | null {
  if (!filePath) return null;
  let resolved = filePath;
  if (!fs.existsSync(resolved)) {
    const base = path.basename(filePath);
    const inWallpapers = path.join(getDataDir(), 'wallpapers', base);
    const inAvatars = path.join(getDataDir(), 'avatars', base);
    if (fs.existsSync(inWallpapers)) resolved = inWallpapers;
    else if (fs.existsSync(inAvatars)) resolved = inAvatars;
    else return null;
  }
  const ext = path.extname(resolved).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
  };
  const mime = mimeMap[ext] || 'image/png';
  const buf = fs.readFileSync(resolved);
  return `data:${mime};base64,${buf.toString('base64')}`;
}
