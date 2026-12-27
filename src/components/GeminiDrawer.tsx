import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Globe,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AiWebLink, ProjectItem } from '../types/models';
import { bridge } from '../lib/bridge';
import { DEFAULT_AI_LINKS, PRESET_AI_CATALOG } from '../data/quotes';
import { AiBrandIcon } from './AiBrandIcon';

interface AiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  aiLinks: AiWebLink[];
  defaultAiLinkId: string;
  onUpdateAiLinks: (links: AiWebLink[]) => void;
  onSetDefaultAiLink: (id: string) => void;
  activeProject: ProjectItem | null;
  projectContextText: string;
  pendingPrompt: { text: string; contextLabel?: string; nonce: number } | null;
  onClearPendingPrompt: () => void;
}

const QUICK_PROMPTS = [
  {
    label: '润色英文学术表达',
    prompt: '请把下面这段科研英文润色得更地道、凝练、符合顶级期刊风格，并说明主要修改点：\n\n',
  },
  {
    label: '设计实验对照组',
    prompt: '结合我当前课题，请帮我设计一套严谨且有说服力的实验对照组与关键表征验证方案。',
  },
  {
    label: '梳理文献综述提纲',
    prompt: '请结合当前课题方向，帮我搭建一份逻辑递进的 Literature Review（文献综述）写作框架。',
  },
  {
    label: '排查实验数据异常',
    prompt: '我的实验数据出现了预期之外的波动，请给我一套系统化的排查清单和常见误差来源分析。',
  },
];

export const GeminiDrawer: React.FC<AiAssistantDrawerProps> = ({
  open,
  onClose,
  aiLinks,
  defaultAiLinkId,
  onUpdateAiLinks,
  onSetDefaultAiLink,
  activeProject,
  projectContextText,
  pendingPrompt,
  onClearPendingPrompt,
}) => {
  const effectiveLinks = aiLinks && aiLinks.length > 0 ? aiLinks : DEFAULT_AI_LINKS;

  const [draftPrompt, setDraftPrompt] = useState('');
  const [draftLabel, setDraftLabel] = useState('');
  const [attachContext, setAttachContext] = useState(true);
  const [launchToast, setLaunchToast] = useState('');

  // Add AI panel: Preset 1-click gallery + optional custom URL input
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [showCustomUrlForm, setShowCustomUrlForm] = useState(false);
  const [newLinkName, setNewLinkName] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkTagline, setNewLinkTagline] = useState('');

  const lastHandledNonce = useRef<number>(0);

  useEffect(() => {
    if (!open || !pendingPrompt) return;
    if (pendingPrompt.nonce === lastHandledNonce.current) return;
    lastHandledNonce.current = pendingPrompt.nonce;
    const { text, contextLabel } = pendingPrompt;
    onClearPendingPrompt();
    setDraftPrompt(text);
    setDraftLabel(contextLabel || '科研提问词');
  }, [open, pendingPrompt, onClearPendingPrompt]);

  // Preset AI options not currently in user's active list
  const availablePresets = useMemo(() => {
    const existingIds = new Set(effectiveLinks.map((l) => l.id.toLowerCase()));
    const existingUrls = new Set(effectiveLinks.map((l) => l.url.replace(/\/+$/, '').toLowerCase()));
    return PRESET_AI_CATALOG.filter(
      (p) =>
        !existingIds.has(p.id.toLowerCase()) &&
        !existingUrls.has(p.url.replace(/\/+$/, '').toLowerCase())
    );
  }, [effectiveLinks]);

  if (!open) return null;

  const buildFullPrompt = () => {
    const base = draftPrompt.trim();
    if (!base) return '';
    if (attachContext && activeProject && projectContextText) {
      return `【我的课题背景】\n${projectContextText}\n\n【提问内容】\n${base}`;
    }
    return base;
  };

  const handleLaunchAiSite = async (link: AiWebLink) => {
    const fullPrompt = buildFullPrompt();
    if (fullPrompt && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(fullPrompt);
        setLaunchToast(`已复制提问词并打开 ${link.name}，粘贴 (Ctrl+V) 即可直接提问`);
      } catch {
        setLaunchToast(`已为你打开 ${link.name}`);
      }
    } else {
      setLaunchToast(`已为你打开 ${link.name}`);
    }
    setTimeout(() => setLaunchToast(''), 4000);
    await bridge.openExternal(link.url);
  };

  const handleAddFromPreset = (preset: AiWebLink) => {
    onUpdateAiLinks([...effectiveLinks, preset]);
    setLaunchToast(`已将 ${preset.name} 添加到你的常用 AI 列表`);
    setTimeout(() => setLaunchToast(''), 2500);
  };

  const handleDeleteAiLink = (link: AiWebLink, e: React.MouseEvent) => {
    e.stopPropagation();
    if (effectiveLinks.length <= 1) {
      setLaunchToast('请至少保留 1 个常用 AI 平台');
      setTimeout(() => setLaunchToast(''), 2500);
      return;
    }
    const next = effectiveLinks.filter((x) => x.id !== link.id);
    onUpdateAiLinks(next);
    if (link.id === defaultAiLinkId && next[0]) {
      onSetDefaultAiLink(next[0].id);
    }
  };

  const handleAddCustomLink = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newLinkName.trim();
    let url = newLinkUrl.trim();
    if (!name || !url) return;
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    const created: AiWebLink = {
      id: `ai-custom-${Date.now()}`,
      name,
      url,
      tagline: newLinkTagline.trim() || '自定义 AI 助手',
      badgeColor: '#2563EB',
      custom: true,
    };
    onUpdateAiLinks([...effectiveLinks, created]);
    setNewLinkName('');
    setNewLinkUrl('');
    setNewLinkTagline('');
    setShowCustomUrlForm(false);
    setShowAddPanel(false);
  };

  const defaultLink =
    effectiveLinks.find((l) => l.id === defaultAiLinkId) || effectiveLinks[0];

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[480px] flex-col border-l border-line bg-surface shadow-2xl animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-brand text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">AI 科研助手</h3>
            <p className="text-[11px] text-muted">
              当前默认：{defaultLink?.name || 'DeepSeek'}（导入文献自动按默认 AI 生成概要）
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="rounded-xl p-2 text-muted hover:bg-subtle hover:text-ink"
          title="关闭面板"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {launchToast && (
          <div className="flex items-center gap-2 rounded-2xl border border-brand-border bg-brand-soft px-3.5 py-2.5 text-xs font-medium text-brand animate-fade-in">
            <Check className="h-4 w-4 shrink-0" />
            <span>{launchToast}</span>
          </div>
        )}

        {/* Ready-to-copy Prompt Box */}
        <div className="rounded-2xl border border-line bg-elevated p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-ink">
              {draftLabel ? `提问词已就绪 · ${draftLabel}` : '科研提问草稿（可选）'}
            </span>
            {draftPrompt && (
              <button
                onClick={() => {
                  setDraftPrompt('');
                  setDraftLabel('');
                }}
                className="text-[11px] text-muted hover:text-rose-500"
              >
                清空
              </button>
            )}
          </div>

          <textarea
            rows={3}
            value={draftPrompt}
            onChange={(e) => setDraftPrompt(e.target.value)}
            placeholder="写下你的科研问题（或留空直接点击下方 AI）；填写后点击任意 AI 会自动复制提问词并打开。"
            className="w-full rounded-xl border border-line bg-surface p-2.5 text-xs leading-relaxed text-ink outline-none focus:border-brand"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            {activeProject ? (
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-muted">
                <input
                  type="checkbox"
                  checked={attachContext}
                  onChange={(e) => setAttachContext(e.target.checked)}
                  className="accent-[var(--accent-primary)]"
                />
                <span>附带当前课题背景</span>
              </label>
            ) : (
              <span className="text-[11px] text-muted">点击下方任意平台即可前往提问</span>
            )}

            {draftPrompt.trim() && defaultLink && (
              <button
                onClick={() => handleLaunchAiSite(defaultLink)}
                className="flex items-center gap-1 rounded-xl bg-brand px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-brand-hover"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                用 {defaultLink.name} 提问
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp.label}
                onClick={() => {
                  setDraftPrompt(qp.prompt);
                  setDraftLabel(qp.label);
                }}
                className="rounded-lg border border-line bg-surface px-2 py-1 text-[11px] text-muted transition hover:border-brand-border hover:text-brand"
              >
                + {qp.label}
              </button>
            ))}
          </div>
        </div>

        {/* AI Platforms List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-ink">
              我的常用 AI（悬停可设为默认或删除精简）
            </h4>
            <button
              onClick={() => setShowAddPanel((v) => !v)}
              className="flex items-center gap-1 rounded-lg bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand transition hover:bg-brand hover:text-white"
            >
              <Plus className="h-3 w-3" /> {showAddPanel ? '收起添加库' : '添加 AI'}
            </button>
          </div>

          {/* 1-Click Common AI Catalog Picker (No URL typing required!) */}
          {showAddPanel && (
            <div className="rounded-2xl border border-brand-border bg-brand-soft/30 p-3.5 space-y-3 animate-fade-in">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ink">选择常用科研 AI（点击直接加入，免填网址）</span>
                <button
                  type="button"
                  onClick={() => setShowCustomUrlForm((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:underline"
                >
                  <Globe className="h-3 w-3" />
                  {showCustomUrlForm ? '收起手动输入' : '手动输入其他网址'}
                </button>
              </div>

              {availablePresets.length === 0 ? (
                <p className="py-2 text-center text-xs text-muted">
                  内置的 12 款常用科研 AI 均已在你的列表中
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {availablePresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleAddFromPreset(preset)}
                      className="flex items-center gap-2.5 rounded-xl border border-line bg-surface p-2 text-left transition hover:border-brand hover:shadow-sm"
                    >
                      <AiBrandIcon
                        id={preset.id}
                        name={preset.name}
                        url={preset.url}
                        className="h-8 w-8"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-ink">{preset.name}</p>
                        <p className="truncate text-[10px] text-brand">+ 一键加入</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {showCustomUrlForm && (
                <form
                  onSubmit={handleAddCustomLink}
                  className="border-t border-line/70 pt-3 space-y-2"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      value={newLinkName}
                      onChange={(e) => setNewLinkName(e.target.value)}
                      placeholder="名称（如 校园 AI）"
                      className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
                    />
                    <input
                      required
                      value={newLinkUrl}
                      onChange={(e) => setNewLinkUrl(e.target.value)}
                      placeholder="网址（https://...）"
                      className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={newLinkTagline}
                      onChange={(e) => setNewLinkTagline(e.target.value)}
                      placeholder="一句话简介（可选）"
                      className="flex-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-brand px-4 py-1.5 text-xs font-medium text-white hover:bg-brand-hover"
                    >
                      添加
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* User's Active AI List */}
          <div className="grid grid-cols-1 gap-2.5">
            {effectiveLinks.map((link) => {
              const isDefault = link.id === defaultAiLinkId;
              return (
                <div
                  key={link.id}
                  onClick={() => handleLaunchAiSite(link)}
                  className={`group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                    isDefault
                      ? 'border-brand-border bg-brand-soft/35 shadow-sm hover:border-brand'
                      : 'border-line bg-elevated hover:border-brand-border hover:bg-surface'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AiBrandIcon id={link.id} name={link.name} url={link.url} className="h-10 w-10" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-ink group-hover:text-brand">
                          {link.name}
                        </span>
                        {isDefault && (
                          <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-medium text-white">
                            默认
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-muted">{link.tagline}</p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {!isDefault && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetDefaultAiLink(link.id);
                        }}
                        className="rounded-xl border border-brand-border bg-surface px-2.5 py-1 text-[11px] font-medium text-brand opacity-0 transition group-hover:opacity-100 hover:bg-brand hover:text-white"
                      >
                        设为默认
                      </button>
                    )}

                    {effectiveLinks.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => handleDeleteAiLink(link, e)}
                        className="rounded-lg p-1.5 text-muted opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-500"
                        title="从常用列表中移除（随时可在上方添加库一键找回）"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface text-brand shadow-sm transition group-hover:bg-brand group-hover:text-white">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
