import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import {
  changeDataDir,
  copyAttachmentToLibrary,
  copyAvatarToLibrary,
  copyWallpaperToLibrary,
  getDataDir,
  getDefaultDataDir,
  getStorageLocationInfo,
  loadStore,
  migrateData,
  readImageAsDataUrl,
  saveStore,
} from './store';
import {
  changePassword,
  getActiveUid,
  getAuthStatus,
  loginAccount,
  logoutAccount,
  registerAccount,
  updateProfile,
} from './auth';
import {
  callGeminiChat,
  fetchDailyPapers,
  fetchWeather,
  lookupPaperMetadata,
} from './services';
import {
  initAutoUpdater,
  triggerCheckForUpdates,
  triggerDownloadUpdate,
  triggerInstallUpdate,
} from './updater';
import type { AppData, GeminiConfig, UpdateConfig } from './types';

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.join(__dirname, '..', 'build', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'Kairos',
    backgroundColor: '#F5F8F4',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else if (!app.isPackaged && process.env.LUMINA_DEV === '1') {
    mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:info', () => {
    const loc = getStorageLocationInfo();
    return {
      version: app.getVersion(),
      dataDir: loc.currentDir,
      defaultDataDir: loc.defaultDir,
      isCustomDataDir: loc.isCustom,
      platform: process.platform,
      isPortable: Boolean(process.env.PORTABLE_EXECUTABLE_DIR),
    };
  });

  ipcMain.handle('auth:status', () => getAuthStatus());

  ipcMain.handle(
    'auth:register',
    (_event, params: { username: string; password: string; displayId?: string; remember?: boolean }) =>
      registerAccount(params)
  );

  ipcMain.handle(
    'auth:login',
    (_event, params: { username: string; password: string; remember?: boolean }) =>
      loginAccount(params)
  );

  ipcMain.handle('auth:logout', () => {
    logoutAccount();
    return { ok: true };
  });

  ipcMain.handle(
    'auth:update-profile',
    (_event, params: { displayId?: string; username?: string; avatarPath?: string | null }) =>
      updateProfile(params)
  );

  ipcMain.handle('auth:pick-avatar', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: '选择个人头像图片',
      properties: ['openFile'],
      filters: [{ name: '图片文件', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }],
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    const savedPath = copyAvatarToLibrary(filePaths[0]);
    const user = updateProfile({ avatarPath: savedPath });
    return { canceled: false, user };
  });

  ipcMain.handle(
    'auth:change-password',
    (_event, params: { oldPassword: string; newPassword: string }) => {
      changePassword(params);
      return { ok: true };
    }
  );

  ipcMain.handle('store:load', () => loadStore(getActiveUid()));

  ipcMain.handle('store:save', (_event, data: AppData) => {
    saveStore(data, getActiveUid());
    return { ok: true };
  });

  ipcMain.handle('store:export-backup', async () => {
    const data = loadStore(getActiveUid());
    const dateStamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: '导出 Kairos 科研数据备份',
      defaultPath: `Kairos-Backup-${dateStamp}.json`,
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return { canceled: false, filePath };
  });

  ipcMain.handle('store:import-backup', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: '导入 Kairos 科研数据备份',
      properties: ['openFile'],
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    const raw = JSON.parse(fs.readFileSync(filePaths[0], 'utf-8')) as Partial<AppData>;
    const migrated = migrateData(raw);
    saveStore(migrated, getActiveUid());
    return { canceled: false, data: migrated };
  });

  ipcMain.handle('app:open-data-folder', async () => {
    await shell.openPath(getDataDir());
  });

  ipcMain.handle('app:change-data-dir', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: '选择新的本地数据存储文件夹',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    const loc = changeDataDir(filePaths[0]);
    return { canceled: false, dataDir: loc.currentDir, isCustomDataDir: loc.isCustom };
  });

  ipcMain.handle('app:reset-data-dir', async () => {
    const loc = changeDataDir(getDefaultDataDir());
    return { dataDir: loc.currentDir, isCustomDataDir: loc.isCustom };
  });

  ipcMain.handle('file:pick-pdf', async (_event, copyToLibrary: boolean) => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: '选择本地文献 PDF 或文档',
      properties: ['openFile'],
      filters: [
        { name: '科研文献与文档', extensions: ['pdf', 'docx', 'doc', 'md', 'txt', 'caj'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    const finalPath = copyToLibrary ? copyAttachmentToLibrary(filePaths[0]) : filePaths[0];
    return { canceled: false, filePath: finalPath };
  });

  ipcMain.handle(
    'file:import-pdf-path',
    async (_event, sourcePath: string, copyToLibrary: boolean) => {
      if (!sourcePath || !fs.existsSync(sourcePath)) {
        return { ok: false };
      }
      const finalPath = copyToLibrary ? copyAttachmentToLibrary(sourcePath) : sourcePath;
      return { ok: true, filePath: finalPath };
    }
  );

  ipcMain.handle(
    'file:save-text-export',
    async (
      _event,
      params: { defaultName: string; content: string; ext: 'csv' | 'md' | 'bib' }
    ) => {
      const filterMap = {
        csv: { name: 'Excel CSV 表格', extensions: ['csv'] },
        md: { name: 'Markdown 文档', extensions: ['md'] },
        bib: { name: 'BibTeX 参考文献', extensions: ['bib'] },
      };
      const { canceled, filePath } = await dialog.showSaveDialog({
        title: '导出科研文件',
        defaultPath: params.defaultName,
        filters: [filterMap[params.ext] || filterMap.md],
      });
      if (canceled || !filePath) return { canceled: true };
      const prefix = params.ext === 'csv' ? '\uFEFF' : '';
      fs.writeFileSync(filePath, prefix + params.content, 'utf-8');
      return { canceled: false, filePath };
    }
  );

  ipcMain.handle('file:pick-wallpaper', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: '选择主页背景照片',
      properties: ['openFile'],
      filters: [
        { name: '图片文件', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] },
      ],
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    const savedPath = copyWallpaperToLibrary(filePaths[0]);
    const dataUrl = readImageAsDataUrl(savedPath) || undefined;
    return { canceled: false, filePath: savedPath, dataUrl };
  });

  ipcMain.handle('file:read-wallpaper', async (_event, filePath: string) => {
    const dataUrl = readImageAsDataUrl(filePath);
    if (!dataUrl) return { ok: false };
    return { ok: true, dataUrl };
  });

  ipcMain.handle('file:open-local', async (_event, filePath: string) => {
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: '找不到该本地文件，可能已被移动或删除' };
    }
    const err = await shell.openPath(filePath);
    if (err) {
      return { ok: false, error: err };
    }
    return { ok: true };
  });

  ipcMain.handle('app:open-external', async (_event, url: string) => {
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle('service:weather', async (_event, city: string) => fetchWeather(city));

  ipcMain.handle(
    'service:daily-papers',
    async (
      _event,
      params: {
        keywords: string[];
        sources: Array<'OpenAlex' | 'Crossref' | 'arXiv'>;
        daysWindow: 7 | 30 | 90;
      }
    ) => fetchDailyPapers(params)
  );

  ipcMain.handle('service:lookup-paper', async (_event, query: string) =>
    lookupPaperMetadata(query)
  );

  ipcMain.handle(
    'service:gemini-chat',
    async (
      _event,
      params: {
        config: GeminiConfig;
        messages: Array<{ role: 'user' | 'assistant'; content: string }>;
        contextText?: string;
      }
    ) => callGeminiChat(params)
  );

  ipcMain.handle('app:check-update', async (_event, config?: UpdateConfig) =>
    triggerCheckForUpdates(config)
  );

  ipcMain.handle('app:download-update', async () => triggerDownloadUpdate());

  ipcMain.handle('app:install-update', () => {
    triggerInstallUpdate();
  });
}

app.whenReady().then(() => {
  initAutoUpdater();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
