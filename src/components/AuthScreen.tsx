import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import type { UserProfile } from '../types/models';
import { bridge } from '../lib/bridge';
import { BUILTIN_QUOTES } from '../data/quotes';
import kairosLogo from '../assets/kairos-logo.png';

interface AuthScreenProps {
  hasAccounts: boolean;
  knownUsernames: string[];
  version: string;
  onAuthenticated: (user: UserProfile) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  hasAccounts,
  knownUsernames,
  version,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(hasAccounts ? 'login' : 'register');
  const [username, setUsername] = useState(knownUsernames[0] || '');
  const [displayId, setDisplayId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const welcomeQuote = useMemo(() => {
    const idx = (new Date().getDate() + new Date().getHours()) % BUILTIN_QUOTES.length;
    return BUILTIN_QUOTES[idx];
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('两次输入的密码不一致，请重新确认');
        return;
      }
    }

    setSubmitting(true);
    try {
      const user =
        mode === 'register'
          ? await bridge.authRegister({
              username,
              password,
              displayId: displayId.trim() || username.trim(),
              remember,
            })
          : await bridge.authLogin({
              username,
              password,
              remember,
            });
      onAuthenticated(user);
    } catch (err) {
      setError((err as Error).message || '登录验证失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="hero-surface relative flex h-screen w-screen items-center justify-center overflow-hidden p-6 text-ink">
      {/* Ambient glows */}
      <div className="pointer-events-none absolute -left-20 -top-20 h-96 w-96 rounded-full bg-brand/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-warm/20 blur-3xl" />

      <div className="relative z-10 grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-[2rem] border border-brand-border/70 bg-surface/90 shadow-2xl backdrop-blur-md md:grid-cols-12 animate-fade-in">
        {/* Left Inspiration Panel */}
        <div className="flex flex-col justify-between bg-brand p-8 text-white md:col-span-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" />
              <span>Kairos · 科研工作平台 v{version}</span>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <img
                src={kairosLogo}
                alt="Kairos"
                className="h-12 w-12 shrink-0 rounded-2xl shadow-md"
              />
              <div>
                <h1 className="text-2xl font-bold tracking-tight">科研从此清透有序</h1>
                <p className="text-xs text-white/80">独立课题 · 文献 · 实验 · 推送 · AI 助手</p>
              </div>
            </div>

            <div className="mt-8 space-y-3 text-xs leading-relaxed text-white/85">
              <p className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
                <span>本地加密账号隔离：每个账号独立存放课题、文献、实验记录与主页照片，隐私仅留在你的电脑上。</span>
              </p>
              <p className="flex items-start gap-2">
                <User className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
                <span>进入后随时可自由修改自己的个人 ID、登录账号与密码，改名不丢任何数据。</span>
              </p>
            </div>
          </div>

          <div className="mt-8 rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
            <p className="text-xs leading-relaxed text-white/95">“{welcomeQuote.text}”</p>
            <p className="mt-1.5 text-[11px] text-amber-200/90">—— {welcomeQuote.author}</p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-8 md:col-span-7">
          {/* Mode Tabs */}
          <div className="flex rounded-2xl bg-subtle p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
                mode === 'login'
                  ? 'bg-surface text-brand shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              登录已有账号
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
                mode === 'register'
                  ? 'bg-surface text-brand shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              注册新账号
            </button>
          </div>

          <div className="mt-6">
            <h2 className="text-xl font-bold text-ink">
              {mode === 'login' ? '欢迎回到你的科研空间' : '创建你的专属科研账号'}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {mode === 'login'
                ? '输入账号与密码进入你的个人课题工作台'
                : '设置登录账号、个人 ID 与密码，开始专注且愉悦的科研日常'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">登录账号 *</label>
              <input
                required
                list={mode === 'login' ? 'known-usernames' : undefined}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入登录账号（如姓名拼音、邮箱或学号）"
                className="w-full rounded-xl border border-line bg-elevated px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              />
              {mode === 'login' && knownUsernames.length > 0 && (
                <datalist id="known-usernames">
                  {knownUsernames.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              )}
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  自定义个人 ID（显示在主页，登录后随时可改）
                </label>
                <input
                  value={displayId}
                  onChange={(e) => setDisplayId(e.target.value)}
                  placeholder="例如：林博士 / LabExplorer / 小宇（留空则同账号名）"
                  className="w-full rounded-xl border border-line bg-elevated px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">登录密码 *</label>
              <div className="relative">
                <input
                  required
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? '请设置至少 4 位密码' : '请输入密码'}
                  className="w-full rounded-xl border border-line bg-elevated py-2.5 pl-3.5 pr-10 text-sm text-ink outline-none focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">确认密码 *</label>
                <input
                  required
                  type={showPwd ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="请再次输入密码"
                  className="w-full rounded-xl border border-line bg-elevated px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-0.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="accent-[var(--accent-primary)]"
                />
                <span>记住本机登录状态（下次打开自动进入）</span>
              </label>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand py-3 text-sm font-semibold text-white shadow-glow transition hover:bg-brand-hover active:scale-[0.99] disabled:opacity-60"
            >
              <span>{mode === 'login' ? '立即登录进入工作台' : '创建账号并开启科研'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
