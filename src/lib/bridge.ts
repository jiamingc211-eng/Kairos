import type {
  AppData,
  AutoUpdateEvent,
  BatchRecognizedPaper,
  FeedPaperItem,
  GeminiConfig,
  GeneratedPaperSummary,
  UpdateConfig,
  UserProfile,
  WeatherSnapshot,
} from '../types/models';

const WEB_STORAGE_KEY = 'luminalab-web-preview-store-v1';
const WEB_AUTH_KEY = 'luminalab-web-preview-auth-v1';

export function cleanIpcError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '操作失败');
  return raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '').trim();
}

function todayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createBrowserFallbackData(): AppData {
  const now = new Date().toISOString();
  const sampleProjectId = 'proj-welcome-demo';
  return {
    schemaVersion: 1,
    projects: [
      {
        id: sampleProjectId,
        name: '示例课题 · 面向高效储能的新型功能材料设计',
        subtitle: '点击可修改课题名称、研究方向与关键词，或在主页新建你的真实课题',
        field: '材料科学与工程',
        stage: '实验攻关',
        color: '#2E7D63',
        icon: 'flask',
        goals: '系统调研近三年高影响因子文献，完成关键组分筛选与性能验证，并在本季度整理初稿数据。',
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
          '这是一条示例文献记录。点击右上角「新增文献」粘贴真实 DOI 或论文标题即可一键自动抓取元数据并绑定本地 PDF。',
        summary:
          '提出原位界面钝化策略以抑制储能器件循环过程中的界面阻抗增长，并给出了清晰的对照表征实验框架。',
        tags: ['界面调控', '核心参考'],
        status: 'key',
        rating: 5,
        readingSeconds: 1620,
        citations: 128,
        notes: '核心思路：原位界面钝化降低阻抗增长；对照组设计值得参考。',
        addedAt: now,
        updatedAt: now,
      },
    ],
    experiments: [
      {
        id: 'exp-demo-1',
        projectId: sampleProjectId,
        title: '第一批梯度配比样品制备与基础表征',
        hypothesis: '当添加剂比例控制在 1.5%–2.5% 区间时，界面稳定性与保持率达到最佳平衡。',
        status: 'running',
        priority: 'high',
        startDate: todayStr(-2),
        dueDate: todayStr(2),
        steps: [
          { id: 's1', text: '称量原料并完成真空干燥预处理（80°C, 12 h）', done: true },
          { id: 's2', text: '制备 4 组梯度配比样品（0%, 1%, 2%, 3%）', done: true },
          { id: 's3', text: '完成 XRD / SEM 微观形貌与相结构测试', done: false },
          { id: 's4', text: '整理曲线数据并撰写阶段复盘', done: false },
        ],
        parameters: '温度：25°C ± 1°C；湿度 < 30%',
        observations: '2% 组样品成膜均匀度明显优于 3% 组。',
        createdAt: now,
        updatedAt: now,
      },
    ],
    notes: [
      {
        id: 'note-demo-1',
        projectId: sampleProjectId,
        title: '组会灵感与下一步思考',
        content: '### 本周推进重点\n- 修改课题关键词后拉取最新文献\n- 使用右上角 **Gemini 科研助手** 结合当前课题进行探讨',
        pinned: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    chatsByScope: {},
    focusHistory: [],
    customQuotes: [],
    favoriteQuoteIds: [],
    settings: {
      theme: 'morning-grove',
      researcherName: '科研探索者',
      weather: { city: '北京' },
      gemini: {
        apiKey: '',
        baseUrl: 'https://generativelanguage.googleapis.com',
        model: 'gemini-2.5-flash',
        protocol: 'gemini',
        temperature: 0.6,
        systemPrompt:
          '你是一位严谨、温暖、富有洞察力的科研助手，擅长文献精读、实验方案设计、数据分析思路启发与中英文学术表达润色。请用清晰结构化的中文回答，必要时保留专业英文术语。',
      },
      update: { githubOwner: 'jiamingc211-eng', githubRepo: 'Kairos', manifestUrl: '', autoCheckOnLaunch: true },
      pomodoroMinutes: 25,
    },
  };
}

export const isElectronEnv = () => Boolean(window.luminaAPI);

export const bridge = {
  async getAppInfo() {
    if (window.luminaAPI) return window.luminaAPI.getAppInfo();
    return {
      version: '1.2.0',
      dataDir: '浏览器预览模式 (localStorage)',
      defaultDataDir: '浏览器预览模式 (localStorage)',
      isCustomDataDir: false,
      platform: 'web',
      isPortable: false,
    };
  },

  async authStatus(): Promise<{ hasAccounts: boolean; user: UserProfile | null; knownUsernames: string[] }> {
    if (window.luminaAPI) return window.luminaAPI.authStatus();
    try {
      const raw = localStorage.getItem(WEB_AUTH_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { user: UserProfile | null };
        return {
          hasAccounts: Boolean(parsed.user),
          user: parsed.user,
          knownUsernames: parsed.user ? [parsed.user.username] : [],
        };
      }
    } catch {
      // ignore
    }
    return { hasAccounts: false, user: null, knownUsernames: [] };
  },

  async authRegister(params: { username: string; password: string; displayId?: string; remember?: boolean }): Promise<UserProfile> {
    if (window.luminaAPI) {
      try {
        return await window.luminaAPI.authRegister(params);
      } catch (e) {
        throw new Error(cleanIpcError(e));
      }
    }
    const profile: UserProfile = {
      uid: `web-${Date.now()}`,
      username: params.username.trim(),
      displayId: (params.displayId || params.username).trim(),
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem(WEB_AUTH_KEY, JSON.stringify({ user: profile }));
    return profile;
  },

  async authLogin(params: { username: string; password: string; remember?: boolean }): Promise<UserProfile> {
    if (window.luminaAPI) {
      try {
        return await window.luminaAPI.authLogin(params);
      } catch (e) {
        throw new Error(cleanIpcError(e));
      }
    }
    return this.authRegister(params);
  },

  async authLogout(): Promise<void> {
    if (window.luminaAPI) {
      await window.luminaAPI.authLogout();
      return;
    }
    localStorage.removeItem(WEB_AUTH_KEY);
  },

  async authUpdateProfile(params: { displayId?: string; username?: string; avatarPath?: string | null }): Promise<UserProfile> {
    if (window.luminaAPI) {
      try {
        return await window.luminaAPI.authUpdateProfile(params);
      } catch (e) {
        throw new Error(cleanIpcError(e));
      }
    }
    const st = await this.authStatus();
    const updated: UserProfile = {
      uid: st.user?.uid || 'web',
      username: params.username?.trim() || st.user?.username || 'user',
      displayId: params.displayId?.trim() || st.user?.displayId || '科研探索者',
      avatarDataUrl: params.avatarPath === null ? undefined : st.user?.avatarDataUrl,
      createdAt: st.user?.createdAt || new Date().toISOString(),
    };
    localStorage.setItem(WEB_AUTH_KEY, JSON.stringify({ user: updated }));
    return updated;
  },

  async pickAvatar(): Promise<{ canceled: boolean; user?: UserProfile }> {
    if (window.luminaAPI) return window.luminaAPI.pickAvatar();
    return { canceled: true };
  },

  async changeDataDir(): Promise<{ canceled: boolean; dataDir?: string; isCustomDataDir?: boolean }> {
    if (window.luminaAPI) return window.luminaAPI.changeDataDir();
    return { canceled: true };
  },

  async resetDataDir(): Promise<{ dataDir: string; isCustomDataDir: boolean }> {
    if (window.luminaAPI) return window.luminaAPI.resetDataDir();
    return { dataDir: '浏览器预览模式', isCustomDataDir: false };
  },

  async authChangePassword(params: { oldPassword: string; newPassword: string }): Promise<void> {
    if (window.luminaAPI) {
      try {
        await window.luminaAPI.authChangePassword(params);
      } catch (e) {
        throw new Error(cleanIpcError(e));
      }
    }
  },

  async loadData(): Promise<AppData> {
    if (window.luminaAPI) return window.luminaAPI.loadData();
    try {
      const raw = localStorage.getItem(WEB_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as AppData;
    } catch {
      // ignore
    }
    const init = createBrowserFallbackData();
    localStorage.setItem(WEB_STORAGE_KEY, JSON.stringify(init));
    return init;
  },

  async saveData(data: AppData): Promise<void> {
    if (window.luminaAPI) {
      await window.luminaAPI.saveData(data);
      return;
    }
    localStorage.setItem(WEB_STORAGE_KEY, JSON.stringify(data));
  },

  async exportBackup(): Promise<{ canceled: boolean; filePath?: string }> {
    if (window.luminaAPI) return window.luminaAPI.exportBackup();
    const raw = localStorage.getItem(WEB_STORAGE_KEY) || '{}';
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Kairos-Backup-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    return { canceled: false, filePath: a.download };
  },

  async importBackup(): Promise<{ canceled: boolean; data?: AppData }> {
    if (window.luminaAPI) return window.luminaAPI.importBackup();
    return { canceled: true };
  },

  async openDataFolder(): Promise<void> {
    if (window.luminaAPI) return window.luminaAPI.openDataFolder();
  },

  async pickAndCopyPdf(copyToLibrary: boolean): Promise<{ canceled: boolean; filePath?: string }> {
    if (window.luminaAPI) return window.luminaAPI.pickAndCopyPdf(copyToLibrary);
    return { canceled: true };
  },

  getDroppedFilePath(file: File): string {
    if (window.luminaAPI) return window.luminaAPI.getDroppedFilePath(file);
    return (file as unknown as { path?: string }).path || '';
  },

  async importPdfByPath(sourcePath: string, copyToLibrary: boolean): Promise<{ ok: boolean; filePath?: string }> {
    if (window.luminaAPI) return window.luminaAPI.importPdfByPath(sourcePath, copyToLibrary);
    return { ok: false };
  },

  async batchPickAndRecognizePapers(params: {
    copyToLibrary: boolean;
    defaultAiId?: string;
    defaultAiName?: string;
  }): Promise<{ canceled: boolean; papers: BatchRecognizedPaper[] }> {
    if (window.luminaAPI) return window.luminaAPI.batchPickAndRecognizePapers(params);
    return { canceled: true, papers: [] };
  },

  async batchRecognizeDroppedPaths(params: {
    filePaths: string[];
    copyToLibrary: boolean;
    defaultAiId?: string;
    defaultAiName?: string;
  }): Promise<{ papers: BatchRecognizedPaper[] }> {
    if (window.luminaAPI) return window.luminaAPI.batchRecognizeDroppedPaths(params);
    return { papers: [] };
  },

  async generatePaperSummary(params: {
    title: string;
    journal?: string;
    year?: string;
    abstract?: string;
    defaultAiId?: string;
    defaultAiName?: string;
  }): Promise<GeneratedPaperSummary> {
    if (window.luminaAPI) return window.luminaAPI.generatePaperSummary(params);
    return {
      summaryProblem: `围绕「${params.title}」展开研究。`,
      summaryMethod: '请在桌面端使用自动识别生成。',
      summaryConclusion: params.abstract?.slice(0, 120) || '',
      summary: params.abstract?.slice(0, 140) || params.title,
      generatedByLabel: `智能解析（${params.defaultAiName || '默认 AI'}）`,
    };
  },

  async smartFetchDailyPapers(params: {
    projectName: string;
    projectField: string;
    projectSubtitle?: string;
    projectGoals?: string;
    userCustomIntent?: string;
    manualKeywords?: string[];
    sources: Array<'OpenAlex' | 'Crossref' | 'arXiv'>;
    daysWindow: 7 | 30 | 90;
  }) {
    if (window.luminaAPI) return window.luminaAPI.smartFetchDailyPapers(params);
    return { items: [], generatedKeywords: [], synthesizedIntent: '', errors: ['请在桌面客户端中检索'] };
  },

  onImportProgress(
    callback: (payload: { current: number; total: number; label: string }) => void
  ): () => void {
    if (window.luminaAPI) return window.luminaAPI.onImportProgress(callback);
    return () => {};
  },

  async saveTextExport(params: { defaultName: string; content: string; ext: 'csv' | 'md' | 'bib' }): Promise<{ canceled: boolean; filePath?: string }> {
    if (window.luminaAPI) return window.luminaAPI.saveTextExport(params);
    const blob = new Blob([params.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = params.defaultName;
    a.click();
    URL.revokeObjectURL(url);
    return { canceled: false, filePath: params.defaultName };
  },

  async pickWallpaper(): Promise<{ canceled: boolean; filePath?: string; dataUrl?: string }> {
    if (window.luminaAPI) return window.luminaAPI.pickWallpaper();
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          resolve({ canceled: true });
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          resolve({
            canceled: false,
            filePath: file.name,
            dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
          });
        };
        reader.readAsDataURL(file);
      };
      input.click();
    });
  },

  async readWallpaper(filePath: string): Promise<{ ok: boolean; dataUrl?: string }> {
    if (window.luminaAPI) return window.luminaAPI.readWallpaper(filePath);
    return { ok: false };
  },

  async openLocalFile(filePath: string): Promise<{ ok: boolean; error?: string }> {
    if (window.luminaAPI) return window.luminaAPI.openLocalFile(filePath);
    return { ok: false, error: '请使用桌面客户端打开本地 PDF 文件' };
  },

  async readPdfBytes(filePath: string): Promise<{ ok: boolean; data?: Uint8Array; error?: string }> {
    if (window.luminaAPI) return window.luminaAPI.readPdfBytes(filePath);
    return { ok: false, error: '请在桌面端阅读本地 PDF' };
  },

  async openExternal(url: string): Promise<void> {
    if (window.luminaAPI) return window.luminaAPI.openExternal(url);
    window.open(url, '_blank', 'noopener,noreferrer');
  },

  async fetchWeather(city: string): Promise<WeatherSnapshot> {
    if (window.luminaAPI) return window.luminaAPI.fetchWeather(city);
    return {
      city: city || '北京',
      temperature: 18,
      apparentTemperature: 17,
      humidity: 48,
      windSpeed: 10,
      weatherCode: 1,
      conditionText: '大部晴朗',
      tempMax: 22,
      tempMin: 11,
      updatedAt: new Date().toISOString(),
      forecast: [
        { date: todayStr(1), weatherCode: 0, conditionText: '晴朗', tempMax: 23, tempMin: 12 },
        { date: todayStr(2), weatherCode: 2, conditionText: '局部多云', tempMax: 20, tempMin: 10 },
      ],
    };
  },

  async fetchDailyPapers(params: {
    keywords: string[];
    sources: Array<'OpenAlex' | 'Crossref' | 'arXiv'>;
    daysWindow: 7 | 30 | 90;
  }): Promise<{ items: FeedPaperItem[]; errors: string[] }> {
    if (window.luminaAPI) return window.luminaAPI.fetchDailyPapers(params);
    return { items: [], errors: ['请在桌面客户端中拉取多源实时文献'] };
  },

  async lookupPaperMetadata(query: string) {
    if (window.luminaAPI) return window.luminaAPI.lookupPaperMetadata(query);
    throw new Error('请在桌面客户端中使用 DOI/标题在线元数据抓取');
  },

  async callGemini(params: {
    config: GeminiConfig;
    messages: Array<{ role: 'user' | 'assistant'; content: string }>;
    contextText?: string;
  }) {
    if (window.luminaAPI) return window.luminaAPI.callGemini(params);
    throw new Error('请在桌面客户端中调用 Gemini 接口');
  },

  async checkUpdate(config?: UpdateConfig): Promise<AutoUpdateEvent> {
    if (window.luminaAPI) return window.luminaAPI.checkUpdate(config);
    return {
      stage: 'not-available',
      version: '1.2.0',
      message: '当前为浏览器预览模式。',
    };
  },

  async downloadUpdate(): Promise<{ ok: boolean; error?: string }> {
    if (window.luminaAPI) return window.luminaAPI.downloadUpdate();
    return { ok: false, error: '请在桌面端使用自动更新' };
  },

  async installUpdate(): Promise<void> {
    if (window.luminaAPI) return window.luminaAPI.installUpdate();
  },

  onUpdaterStatus(callback: (event: AutoUpdateEvent) => void): () => void {
    if (window.luminaAPI) return window.luminaAPI.onUpdaterStatus(callback);
    return () => {};
  },
};
