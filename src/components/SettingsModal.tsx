import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FolderCog,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  UserCog,
  X,
} from 'lucide-react';
import type {
  AppData,
  AppSettings,
  AutoUpdateEvent,
  ThemeId,
  UserProfile,
} from '../types/models';
import { THEME_OPTIONS } from '../data/quotes';
import { bridge } from '../lib/bridge';

export type SettingsTabId = 'account' | 'appearance' | 'data' | 'update';

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTabId;
  onClose: () => void;
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onLogout: () => void;
  settings: AppSettings;
  appInfo: {
    version: string;
    dataDir: string;
    defaultDataDir: string;
    isCustomDataDir: boolean;
    platform: string;
    isPortable: boolean;
  };
  onAppInfoChanged: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onImportFullData: (data: AppData) => void;
  onRefreshWeather: (city: string) => void;
  wallpaperUrl: string | null;
  onPickWallpaper: () => void;
  onClearWallpaper: () => void;
  updateState: AutoUpdateEvent;
  onCheckUpdateNow: () => void;
  onDownloadUpdateNow: () => void;
  onInstallUpdateNow: () => void;
}

function formatSpeed(bps?: number): string {
  if (!bps || bps <= 0) return '';
  if (bps >= 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
  return `${Math.round(bps / 1024)} KB/s`;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'account',
  onClose,
  user,
  onUserUpdated,
  onLogout,
  settings,
  appInfo,
  onAppInfoChanged,
  onUpdateSettings,
  onImportFullData,
  onRefreshWeather,
  wallpaperUrl,
  onPickWallpaper,
  onClearWallpaper,
  updateState,
  onCheckUpdateNow,
  onDownloadUpdateNow,
  onInstallUpdateNow,
}) => {
  const [tab, setTab] = useState<SettingsTabId>(initialTab);

  // Account & Profile state
  const [displayIdInput, setDisplayIdInput] = useState(user.displayId);
  const [usernameInput, setUsernameInput] = useState(user.username);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Data storage & backup feedback
  const [dataNotice, setDataNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [movingDir, setMovingDir] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setDisplayIdInput(user.displayId);
      setUsernameInput(user.username);
      setProfileMsg(null);
      setPwdMsg(null);
      setDataNotice(null);
    }
  }, [open, initialTab, user.displayId, user.username]);

  if (!open) return null;

  const handlePickAvatar = async () => {
    const res = await bridge.pickAvatar();
    if (!res.canceled && res.user) {
      onUserUpdated(res.user);
      setProfileMsg({ ok: true, text: '个人头像已更新！' });
    }
  };

  const handleClearAvatar = async () => {
    try {
      const updated = await bridge.authUpdateProfile({ avatarPath: null });
      onUserUpdated(updated);
      setProfileMsg({ ok: true, text: '已恢复默认字母头像' });
    } catch (err) {
      setProfileMsg({ ok: false, text: (err as Error).message || '操作失败' });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    try {
      const updated = await bridge.authUpdateProfile({
        displayId: displayIdInput,
        username: usernameInput,
      });
      onUserUpdated(updated);
      onUpdateSettings({ researcherName: updated.displayId });
      setProfileMsg({ ok: true, text: '个人 ID 与账号资料已更新！' });
    } catch (err) {
      setProfileMsg({ ok: false, text: (err as Error).message || '更新失败' });
    }
  };

  const handleChangePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPwd !== confirmPwd) {
      setPwdMsg({ ok: false, text: '两次输入的新密码不一致' });
      return;
    }
    try {
      await bridge.authChangePassword({ oldPassword: oldPwd, newPassword: newPwd });
      setOldPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setPwdMsg({ ok: true, text: '登录密码已修改成功！' });
    } catch (err) {
      setPwdMsg({ ok: false, text: (err as Error).message || '修改密码失败' });
    }
  };

  const handleChangeDataDir = async () => {
    setMovingDir(true);
    setDataNotice(null);
    try {
      const res = await bridge.changeDataDir();
      if (!res.canceled && res.dataDir) {
        onAppInfoChanged();
        setDataNotice({
          ok: true,
          text: `已将所有科研数据（账号、文献、PDF、头像与照片）平滑迁移至：${res.dataDir}`,
        });
      }
    } catch (err) {
      setDataNotice({ ok: false, text: (err as Error).message || '更改目录失败' });
    } finally {
      setMovingDir(false);
    }
  };

  const handleResetDataDir = async () => {
    setMovingDir(true);
    setDataNotice(null);
    try {
      const res = await bridge.resetDataDir();
      onAppInfoChanged();
      setDataNotice({
        ok: true,
        text: `已迁回默认数据目录：${res.dataDir}`,
      });
    } catch (err) {
      setDataNotice({ ok: false, text: (err as Error).message || '恢复默认目录失败' });
    } finally {
      setMovingDir(false);
    }
  };

  const handleExport = async () => {
    const res = await bridge.exportBackup();
    if (!res.canceled && res.filePath) {
      setDataNotice({ ok: true, text: `备份已导出至：${res.filePath}` });
    }
  };

  const handleImport = async () => {
    const res = await bridge.importBackup();
    if (!res.canceled && res.data) {
      onImportFullData(res.data);
      setDataNotice({ ok: true, text: '数据备份已成功恢复并同步！' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-ink">Kairos 设置与更新中心</h3>
            <p className="text-xs text-muted">个人账号头像、主题与照片、本地存储路径管理及自动更新</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left nav */}
          <nav className="w-44 shrink-0 border-r border-line bg-elevated p-3 space-y-1">
            {[
              { id: 'account' as const, label: '账号与头像', icon: <UserCog className="h-4 w-4" /> },
              { id: 'appearance' as const, label: '主题与主页照片', icon: <Palette className="h-4 w-4" /> },
              { id: 'data' as const, label: '存储路径与备份', icon: <Database className="h-4 w-4" /> },
              { id: 'update' as const, label: '版本与自动更新', icon: <RefreshCw className="h-4 w-4" /> },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-muted hover:bg-subtle hover:text-ink'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Right content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* TAB 1: Account, Avatar & ID */}
            {tab === 'account' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-border bg-brand-soft/45 p-4">
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={handlePickAvatar}
                      className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-brand text-lg font-bold text-white shadow-sm"
                      title="点击上传自定义头像"
                    >
                      {user.avatarDataUrl ? (
                        <img
                          src={user.avatarDataUrl}
                          alt={user.displayId}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center">
                          {(user.displayId || user.username).slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                        <Camera className="h-4 w-4 text-white" />
                      </div>
                    </button>

                    <div>
                      <p className="text-sm font-bold text-ink">{user.displayId}</p>
                      <p className="text-xs text-muted">
                        登录账号：{user.username} · 创建于{' '}
                        {new Date(user.createdAt).toLocaleDateString('zh-CN')}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handlePickAvatar}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand px-2.5 py-1 text-[11px] font-medium text-white hover:bg-brand-hover"
                        >
                          <Camera className="h-3 w-3" />
                          {user.avatarDataUrl ? '更换头像' : '上传头像'}
                        </button>
                        {user.avatarDataUrl && (
                          <button
                            type="button"
                            onClick={handleClearAvatar}
                            className="rounded-lg border border-line bg-surface px-2 py-1 text-[11px] text-muted hover:text-ink"
                          >
                            恢复默认
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      onClose();
                      onLogout();
                    }}
                    className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-500 hover:text-white"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    退出 / 切换账号
                  </button>
                </div>

                {/* Edit Display ID & Username */}
                <form onSubmit={handleSaveProfile} className="rounded-2xl border border-line bg-elevated p-4 space-y-3.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold text-ink">
                    <UserCog className="h-4 w-4 text-brand" />
                    修改个人 ID 与登录账号
                  </h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink">个人 ID（显示在主页与侧栏）</label>
                      <input
                        required
                        value={displayIdInput}
                        onChange={(e) => setDisplayIdInput(e.target.value)}
                        placeholder="随时可修改的个人 ID"
                        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink">登录账号名</label>
                      <input
                        required
                        value={usernameInput}
                        onChange={(e) => setUsernameInput(e.target.value)}
                        placeholder="用于密码登录的账号"
                        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-muted">
                    修改个人 ID、头像或登录账号均不会影响你原有的课题、文献与实验记录。
                  </p>
                  {profileMsg && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs ${
                        profileMsg.ok ? 'bg-brand-soft text-brand' : 'bg-rose-50 text-rose-600'
                      }`}
                    >
                      {profileMsg.text}
                    </div>
                  )}
                  <button
                    type="submit"
                    className="rounded-xl bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover"
                  >
                    保存 ID 与账号
                  </button>
                </form>

                {/* Change Password */}
                <form onSubmit={handleChangePwd} className="rounded-2xl border border-line bg-elevated p-4 space-y-3.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold text-ink">
                    <ShieldCheck className="h-4 w-4 text-brand" />
                    修改登录密码
                  </h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink">当前密码</label>
                      <input
                        required
                        type="password"
                        value={oldPwd}
                        onChange={(e) => setOldPwd(e.target.value)}
                        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink">新密码（至少 4 位）</label>
                      <input
                        required
                        type="password"
                        value={newPwd}
                        onChange={(e) => setNewPwd(e.target.value)}
                        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink">确认新密码</label>
                      <input
                        required
                        type="password"
                        value={confirmPwd}
                        onChange={(e) => setConfirmPwd(e.target.value)}
                        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                  {pwdMsg && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs ${
                        pwdMsg.ok ? 'bg-brand-soft text-brand' : 'bg-rose-50 text-rose-600'
                      }`}
                    >
                      {pwdMsg.text}
                    </div>
                  )}
                  <button
                    type="submit"
                    className="rounded-xl border border-brand-border bg-brand-soft px-4 py-2 text-xs font-semibold text-brand hover:bg-brand hover:text-white transition"
                  >
                    更新登录密码
                  </button>
                </form>
              </div>
            )}

            {/* TAB 2: Appearance & Dashboard Photo */}
            {tab === 'appearance' && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">默认天气城市</label>
                    <div className="flex gap-2">
                      <input
                        value={settings.weather.city}
                        onChange={(e) =>
                          onUpdateSettings({
                            weather: { ...settings.weather, city: e.target.value },
                          })
                        }
                        placeholder="如：北京 / 上海 / 南京"
                        className="flex-1 rounded-xl border border-line bg-elevated px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                      />
                      <button
                        onClick={() => onRefreshWeather(settings.weather.city)}
                        className="rounded-xl bg-brand-soft px-3 text-xs font-medium text-brand hover:bg-brand hover:text-white"
                      >
                        更新
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">默认专注番茄钟时长（分钟）</label>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={settings.pomodoroMinutes}
                      onChange={(e) =>
                        onUpdateSettings({
                          pomodoroMinutes: Math.max(5, Math.min(120, Number(e.target.value) || 25)),
                        })
                      }
                      className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2.5 block text-xs font-semibold text-ink">
                    工作台主题色调（点击立即生效）
                  </label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {THEME_OPTIONS.map((t) => {
                      const active = settings.theme === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={() => onUpdateSettings({ theme: t.id as ThemeId })}
                          className={`rounded-2xl border p-4 text-left transition ${
                            active
                              ? 'border-brand bg-brand-soft/45 ring-1 ring-brand/40'
                              : 'border-line bg-elevated hover:border-brand-border'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-ink">{t.name}</span>
                            <div className="flex gap-1">
                              {t.swatches.map((hex) => (
                                <span
                                  key={hex}
                                  className="h-4 w-4 rounded-full border border-black/10"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-muted">{t.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Dashboard Photo Section */}
                <div className="rounded-2xl border border-line bg-elevated p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                        <ImageIcon className="h-4 w-4 text-brand" />
                        主页自定义背景照片
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        可用你喜欢的风景照或激励图装点主页，自动保存到本地数据目录
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={onPickWallpaper}
                        className="rounded-xl bg-brand px-3.5 py-1.5 text-xs font-medium text-white hover:bg-brand-hover"
                      >
                        {wallpaperUrl ? '更换照片' : '选择照片'}
                      </button>
                      {wallpaperUrl && (
                        <button
                          onClick={onClearWallpaper}
                          className="rounded-xl border border-line px-3 py-1.5 text-xs text-muted hover:bg-rose-50 hover:text-rose-500"
                        >
                          恢复默认
                        </button>
                      )}
                    </div>
                  </div>
                  {wallpaperUrl && (
                    <div className="h-24 w-full overflow-hidden rounded-xl border border-line">
                      <img
                        src={wallpaperUrl}
                        alt="当前主页照片预览"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                </div>
              </>
            )}

            {/* TAB 3: Custom Local Storage Path & Backup */}
            {tab === 'data' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-brand-border bg-brand-soft/40 p-4 text-xs leading-relaxed text-ink">
                  <p className="font-semibold text-brand">默认存放在软件同级文件夹 (KairosData) · 自动更新受保护</p>
                  <p className="mt-1 text-muted">
                    你的账号、课题、文献库、PDF 附件、头像与主页照片默认保存在当前软件所在文件夹下的 <code className="rounded bg-surface px-1 py-0.5 font-mono">KairosData</code> 目录中（软件自动更新时该文件夹受保护不会被清除）。你也可以随时更改到其他磁盘或同步盘目录，切换时会自动完整迁移现有数据。
                  </p>
                </div>

                <div className="rounded-2xl border border-line bg-elevated p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <FolderCog className="h-4 w-4 text-brand" />
                      当前本地数据存储路径
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        appInfo.isCustomDataDir
                          ? 'bg-brand-soft text-brand'
                          : 'bg-subtle text-muted'
                      }`}
                    >
                      {appInfo.isCustomDataDir ? '已使用自定义目录' : '默认系统目录'}
                    </span>
                  </div>

                  <div className="rounded-xl bg-surface px-3 py-2.5 font-mono text-xs text-ink break-all border border-line/70">
                    {appInfo.dataDir}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleChangeDataDir}
                      disabled={movingDir}
                      className="flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-60"
                    >
                      {movingDir ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FolderCog className="h-3.5 w-3.5" />
                      )}
                      更改存储路径（自动迁移数据）
                    </button>

                    <button
                      onClick={() => bridge.openDataFolder()}
                      className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:border-brand-border hover:text-brand"
                    >
                      <FolderOpen className="h-3.5 w-3.5 text-brand" />
                      打开当前目录
                    </button>

                    {appInfo.isCustomDataDir && (
                      <button
                        onClick={handleResetDataDir}
                        disabled={movingDir}
                        className="flex items-center gap-1 rounded-xl border border-line px-3 py-2 text-xs text-muted hover:text-ink"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        恢复默认路径
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    onClick={handleExport}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-brand-border bg-brand-soft/50 p-4 text-xs font-semibold text-brand transition hover:bg-brand hover:text-white"
                  >
                    <Download className="h-4 w-4" />
                    导出科研数据备份 (.json)
                  </button>
                  <button
                    onClick={handleImport}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-elevated p-4 text-xs font-semibold text-ink transition hover:border-brand-border hover:text-brand"
                  >
                    <Upload className="h-4 w-4" />
                    从备份文件恢复数据
                  </button>
                </div>

                {dataNotice && (
                  <div
                    className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
                      dataNotice.ok
                        ? 'bg-brand-soft text-brand'
                        : 'border border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{dataNotice.text}</span>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: Auto-Updater & Version */}
            {tab === 'update' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-elevated p-4">
                  <div>
                    <p className="text-sm font-bold text-ink">Kairos · 科研工作平台</p>
                    <p className="mt-0.5 text-xs text-muted">
                      当前版本：v{appInfo.version} ·{' '}
                      {appInfo.isPortable
                        ? '绿色便携版（检测到新版后跳转下载替换）'
                        : '标准安装版（支持软件内一键下载并自动安装）'}
                    </p>
                  </div>
                  <button
                    onClick={onCheckUpdateNow}
                    disabled={updateState.stage === 'checking' || updateState.stage === 'downloading'}
                    className="flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-60"
                  >
                    {updateState.stage === 'checking' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    立即检查更新
                  </button>
                </div>

                {/* Live Updater Status Box */}
                {updateState.stage !== 'idle' && (
                  <div
                    className={`rounded-2xl border p-4 space-y-2.5 ${
                      updateState.stage === 'error'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-brand-border bg-brand-soft/45 text-ink'
                    }`}
                  >
                    <p className="text-xs font-semibold">{updateState.message}</p>

                    {updateState.releaseNotes && (
                      <p className="whitespace-pre-wrap rounded-xl bg-surface/80 p-2.5 text-xs text-muted">
                        {updateState.releaseNotes}
                      </p>
                    )}

                    {updateState.stage === 'downloading' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-muted">
                          <span>正在下载安装包...</span>
                          <span className="font-mono font-semibold text-brand">
                            {updateState.percent ?? 0}% {formatSpeed(updateState.bytesPerSecond)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                          <div
                            className="h-full rounded-full bg-brand transition-all duration-300"
                            style={{ width: `${updateState.percent ?? 0}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {updateState.stage === 'available' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {updateState.canAutoInstall ? (
                          <button
                            onClick={onDownloadUpdateNow}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover"
                          >
                            <Download className="h-3.5 w-3.5" />
                            立即在软件内下载更新 (v{updateState.version})
                          </button>
                        ) : updateState.downloadUrl ? (
                          <button
                            onClick={() => bridge.openExternal(updateState.downloadUrl!)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            前往下载 v{updateState.version} 安装包
                          </button>
                        ) : null}
                      </div>
                    )}

                    {updateState.stage === 'downloaded' && (
                      <button
                        onClick={onInstallUpdateNow}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-hover"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        立即重启并自动安装 v{updateState.version}
                      </button>
                    )}
                  </div>
                )}

                {/* GitHub Releases Repository Config */}
                <div className="rounded-2xl border border-line bg-elevated p-4 space-y-3">
                  <h4 className="text-xs font-bold text-ink">GitHub Releases 自动更新源配置</h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink">GitHub 用户名 (Owner)</label>
                      <input
                        value={settings.update.githubOwner || ''}
                        onChange={(e) =>
                          onUpdateSettings({
                            update: { ...settings.update, githubOwner: e.target.value.trim() },
                          })
                        }
                        placeholder="例如：jiamingc211-eng"
                        className="w-full rounded-xl border border-line bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-ink">仓库名称 (Repo)</label>
                      <input
                        value={settings.update.githubRepo || ''}
                        onChange={(e) =>
                          onUpdateSettings({
                            update: { ...settings.update, githubRepo: e.target.value.trim() },
                          })
                        }
                        placeholder="例如：Kairos"
                        className="w-full rounded-xl border border-line bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-brand"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink">
                      或自定义更新源地址（可选，适用于国内静态服务器 / 自建更新源）
                    </label>
                    <input
                      value={settings.update.manifestUrl || ''}
                      onChange={(e) =>
                        onUpdateSettings({
                          update: { ...settings.update, manifestUrl: e.target.value.trim() },
                        })
                      }
                      placeholder="留空则默认使用上方 GitHub Releases"
                      className="w-full rounded-xl border border-line bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-brand"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={settings.update.autoCheckOnLaunch}
                      onChange={(e) =>
                        onUpdateSettings({
                          update: { ...settings.update, autoCheckOnLaunch: e.target.checked },
                        })
                      }
                      className="accent-[var(--accent-primary)]"
                    />
                    <span>每次启动 Kairos 时自动在后台检查新版本</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
