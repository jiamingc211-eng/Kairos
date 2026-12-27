import { app, BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import { checkAppUpdate } from './services';
import type { AutoUpdateEvent, UpdateConfig } from './types';

let initialized = false;
let latestFallbackDownloadUrl: string | undefined;

function emitStatus(payload: AutoUpdateEvent): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('updater:status', payload);
    }
  }
}

function normalizeReleaseNotes(notes: unknown): string {
  if (!notes) return '';
  if (typeof notes === 'string') {
    return notes.replace(/<[^>]+>/g, '').trim();
  }
  if (Array.isArray(notes)) {
    return notes
      .map((entry) => {
        if (typeof entry === 'string') return entry;
        if (entry && typeof entry === 'object' && 'note' in entry) {
          return String((entry as { note?: unknown }).note || '');
        }
        return '';
      })
      .filter(Boolean)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();
  }
  return '';
}

export function initAutoUpdater(): void {
  if (initialized) return;
  initialized = true;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    emitStatus({ stage: 'checking', message: '正在连接更新服务器检查新版本...' });
  });

  autoUpdater.on('update-available', (info) => {
    emitStatus({
      stage: 'available',
      version: info.version,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
      canAutoInstall: true,
      message: `发现 Kairos 新版本 v${info.version}，点击即可在软件内自动下载并安装！`,
    });
  });

  autoUpdater.on('update-not-available', () => {
    emitStatus({
      stage: 'not-available',
      version: app.getVersion(),
      message: `当前已是最新版本 (v${app.getVersion()})`,
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    emitStatus({
      stage: 'downloading',
      percent: Math.round(progress.percent || 0),
      bytesPerSecond: progress.bytesPerSecond || 0,
      transferred: progress.transferred || 0,
      total: progress.total || 0,
      canAutoInstall: true,
      message: `正在下载新版本 (${Math.round(progress.percent || 0)}%)...`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    emitStatus({
      stage: 'downloaded',
      version: info.version,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
      percent: 100,
      canAutoInstall: true,
      message: `Kairos v${info.version} 已下载就绪，点击「立即重启安装」即可自动完成升级！`,
    });
  });

  autoUpdater.on('error', (err) => {
    emitStatus({
      stage: 'error',
      downloadUrl: latestFallbackDownloadUrl,
      message: err?.message || '自动更新检查遇到网络问题',
    });
  });
}

function isPortableBuild(): boolean {
  return Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
}

export async function triggerCheckForUpdates(config?: UpdateConfig): Promise<AutoUpdateEvent> {
  initAutoUpdater();
  const currentVersion = app.getVersion();
  const owner = (config?.githubOwner || '').trim();
  const repo = (config?.githubRepo || '').trim();
  const customUrl = (config?.manifestUrl || '').trim();

  // Build GitHub API URL for fallback checks (also useful in dev/portable builds)
  const fallbackApiUrl =
    customUrl ||
    (owner && repo ? `https://api.github.com/repos/${owner}/${repo}/releases/latest` : '');

  // If packaged as NSIS installer and GitHub owner/repo (or package.json publish) is available, use native electron-updater
  const canUseNativeUpdater = app.isPackaged && !isPortableBuild() && (Boolean(owner && repo) || Boolean(customUrl && customUrl.endsWith('/')));

  if (canUseNativeUpdater) {
    try {
      if (owner && repo) {
        autoUpdater.setFeedURL({
          provider: 'github',
          owner,
          repo,
        });
      } else if (customUrl) {
        autoUpdater.setFeedURL({
          provider: 'generic',
          url: customUrl,
        });
      }

      emitStatus({ stage: 'checking', message: '正在检查新版本...' });
      const res = await autoUpdater.checkForUpdates();
      if (res && res.updateInfo && res.updateInfo.version !== currentVersion) {
        const evt: AutoUpdateEvent = {
          stage: 'available',
          version: res.updateInfo.version,
          releaseNotes: normalizeReleaseNotes(res.updateInfo.releaseNotes),
          canAutoInstall: true,
          message: `发现 Kairos 新版本 v${res.updateInfo.version}，点击立即在应用内自动更新！`,
        };
        return evt;
      }
      const noUpdate: AutoUpdateEvent = {
        stage: 'not-available',
        version: currentVersion,
        message: `当前已是最新版本 (v${currentVersion})`,
      };
      emitStatus(noUpdate);
      return noUpdate;
    } catch (nativeErr) {
      // Fall back gracefully to GitHub Releases API check if latest.yml is missing or network differs
      if (fallbackApiUrl) {
        try {
          const fallback = await checkAppUpdate(currentVersion, fallbackApiUrl);
          latestFallbackDownloadUrl = fallback.downloadUrl;
          const evt: AutoUpdateEvent = fallback.hasUpdate
            ? {
                stage: 'available',
                version: fallback.latestVersion,
                releaseNotes: fallback.releaseNotes,
                downloadUrl: fallback.downloadUrl,
                canAutoInstall: false,
                message: fallback.message,
              }
            : {
                stage: 'not-available',
                version: currentVersion,
                message: fallback.message,
              };
          emitStatus(evt);
          return evt;
        } catch {
          // continue to error report
        }
      }
      const errEvt: AutoUpdateEvent = {
        stage: 'error',
        message: `检查更新失败：${(nativeErr as Error).message}`,
      };
      emitStatus(errEvt);
      return errEvt;
    }
  }

  // Fallback path for portable .exe, dev mode, or custom JSON manifest URL
  if (!fallbackApiUrl) {
    const idleEvt: AutoUpdateEvent = {
      stage: 'not-available',
      version: currentVersion,
      message:
        '尚未填写发布仓库信息。请在下方填入你的 GitHub 用户名与仓库名（或参考「发布与自动更新指南.md」发布首个 Release），即可实现推送新版自动更新。',
    };
    emitStatus(idleEvt);
    return idleEvt;
  }

  try {
    emitStatus({ stage: 'checking', message: '正在查询最新 Release 版本...' });
    const res = await checkAppUpdate(currentVersion, fallbackApiUrl);
    latestFallbackDownloadUrl = res.downloadUrl;
    const evt: AutoUpdateEvent = res.hasUpdate
      ? {
          stage: 'available',
          version: res.latestVersion,
          releaseNotes: res.releaseNotes,
          downloadUrl: res.downloadUrl,
          canAutoInstall: false,
          message: isPortableBuild()
            ? `发现新版本 v${res.latestVersion}（绿色便携版请点击下载新版覆盖替换，安装版支持软件内一键自动安装）`
            : res.message,
        }
      : {
          stage: 'not-available',
          version: currentVersion,
          message: res.message,
        };
    emitStatus(evt);
    return evt;
  } catch (err) {
    const errEvt: AutoUpdateEvent = {
      stage: 'error',
      message: (err as Error).message || '无法连接更新源',
    };
    emitStatus(errEvt);
    return errEvt;
  }
}

export async function triggerDownloadUpdate(): Promise<{ ok: boolean; error?: string }> {
  try {
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (err) {
    const msg = (err as Error).message || '下载更新包失败';
    emitStatus({ stage: 'error', downloadUrl: latestFallbackDownloadUrl, message: msg });
    return { ok: false, error: msg };
  }
}

export function triggerInstallUpdate(): void {
  autoUpdater.quitAndInstall(false, true);
}
