import React, { useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  ExternalLink,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type { FeedConfig, FeedPaperItem } from '../../types/models';
import { bridge } from '../../lib/bridge';

interface DailyFeedTabProps {
  projectName: string;
  feed: FeedConfig;
  existingDois: Set<string>;
  existingTitles: Set<string>;
  onUpdateFeed: (patch: Partial<FeedConfig>) => void;
  onSavePaperToLibrary: (paper: FeedPaperItem) => void;
  onAskGeminiAboutFeedPaper: (paper: FeedPaperItem) => void;
}

const ALL_SOURCES: Array<'OpenAlex' | 'Crossref' | 'arXiv'> = ['OpenAlex', 'Crossref', 'arXiv'];

export const DailyFeedTab: React.FC<DailyFeedTabProps> = ({
  feed,
  existingDois,
  existingTitles,
  onUpdateFeed,
  onSavePaperToLibrary,
  onAskGeminiAboutFeedPaper,
}) => {
  const [kwInput, setKwInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [expandedAbs, setExpandedAbs] = useState<Record<string, boolean>>({});

  const addKeyword = () => {
    const clean = kwInput.trim();
    if (!clean) return;
    if (!feed.keywords.includes(clean)) {
      onUpdateFeed({ keywords: [...feed.keywords, clean] });
    }
    setKwInput('');
  };

  const toggleSource = (src: 'OpenAlex' | 'Crossref' | 'arXiv') => {
    const has = feed.sources.includes(src);
    if (has && feed.sources.length === 1) return; // keep at least one
    onUpdateFeed({
      sources: has ? feed.sources.filter((s) => s !== src) : [...feed.sources, src],
    });
  };

  const handleFetchNow = async () => {
    if (feed.keywords.length === 0) {
      setErrorBanner('请先添加至少 1 个检索关键词（推荐英文专业词，覆盖国际最新期刊与预印本）');
      return;
    }
    setLoading(true);
    setErrorBanner('');
    try {
      const res = await bridge.fetchDailyPapers({
        keywords: feed.keywords,
        sources: feed.sources,
        daysWindow: feed.daysWindow,
      });
      onUpdateFeed({
        items: res.items,
        lastFetchedAt: new Date().toISOString(),
      });
      if (res.errors.length > 0) {
        setErrorBanner(`部分数据源提示：${res.errors.join('；')}`);
      } else if (res.items.length === 0) {
        setErrorBanner('该时间窗口内暂未检索到新文献，建议放宽时间范围至 30 天或精简关键词。');
      }
    } catch (err) {
      setErrorBanner((err as Error).message || '拉取最新文献失败，请检查网络连接');
    } finally {
      setLoading(false);
    }
  };

  const isSaved = (item: FeedPaperItem) => {
    if (item.savedToLibrary) return true;
    if (item.doi && existingDois.has(item.doi.toLowerCase())) return true;
    return existingTitles.has(item.title.toLowerCase().trim());
  };

  return (
    <div className="space-y-4">
      {/* Radar Configuration Panel */}
      <div className="rounded-3xl border border-line bg-surface p-5 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-ink">
              <Radio className="h-4 w-4 text-brand" />
              每日最新文献雷达（全学科多源追踪）
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              自动聚合 OpenAlex、Crossref 与 arXiv 最新发表论文并去重
              {feed.lastFetchedAt
                ? ` · 上次更新：${new Date(feed.lastFetchedAt).toLocaleString('zh-CN')}`
                : ' · 尚未拉取'}
            </p>
          </div>

          <button
            onClick={handleFetchNow}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-2xl bg-brand px-4 py-2.5 text-xs font-medium text-white shadow-glow transition hover:bg-brand-hover disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {loading ? '正在检索最新论文...' : '立即拉取最新文献'}
          </button>
        </div>

        {/* Keywords tags */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-ink">追踪关键词（点击 × 可删除，推荐 1~3 个精准英文短语）</label>
          <div className="flex flex-wrap items-center gap-2">
            {feed.keywords.map((kw) => (
              <span
                key={kw}
                className="flex items-center gap-1.5 rounded-xl border border-brand-border bg-brand-soft px-3 py-1 text-xs font-medium text-brand"
              >
                {kw}
                <button
                  onClick={() =>
                    onUpdateFeed({ keywords: feed.keywords.filter((k) => k !== kw) })
                  }
                  className="hover:text-rose-500"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}

            <div className="flex items-center gap-1.5">
              <input
                value={kwInput}
                onChange={(e) => setKwInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addKeyword();
                  }
                }}
                placeholder="输入关键词按回车添加..."
                className="w-52 rounded-xl border border-line bg-elevated px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
              />
              <button
                onClick={addKeyword}
                className="flex items-center gap-1 rounded-xl border border-line bg-elevated px-2.5 py-1.5 text-xs text-ink hover:border-brand-border hover:text-brand"
              >
                <Plus className="h-3.5 w-3.5" /> 添加
              </button>
            </div>
          </div>
        </div>

        {/* Sources & Time window */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">数据源：</span>
            {ALL_SOURCES.map((src) => {
              const active = feed.sources.includes(src);
              return (
                <button
                  key={src}
                  onClick={() => toggleSource(src)}
                  className={`rounded-xl px-3 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-brand text-white'
                      : 'border border-line bg-elevated text-muted hover:text-ink'
                  }`}
                >
                  {src}
                </button>
              );
            })}

            <span className="ml-2 text-xs text-muted">时间范围：</span>
            {([7, 30, 90] as const).map((days) => (
              <button
                key={days}
                onClick={() => onUpdateFeed({ daysWindow: days })}
                className={`rounded-xl px-2.5 py-1 text-xs font-medium transition ${
                  feed.daysWindow === days
                    ? 'bg-warm-soft text-warm ring-1 ring-warm/30'
                    : 'bg-subtle text-muted hover:text-ink'
                }`}
              >
                近 {days} 天
              </button>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={feed.autoRefreshDaily}
              onChange={(e) => onUpdateFeed({ autoRefreshDaily: e.target.checked })}
              className="accent-[var(--accent-primary)]"
            />
            每日首次进入自动推送最新文献
          </label>
        </div>

        {errorBanner && (
          <div className="rounded-xl border border-warm/40 bg-warm-soft px-3.5 py-2 text-xs text-warm">
            {errorBanner}
          </div>
        )}
      </div>

      {/* Results List */}
      {feed.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-surface/60 py-14 text-center">
          <Radio className="h-10 w-10 text-brand/50" />
          <p className="mt-3 text-sm font-medium text-ink">还没有推送记录</p>
          <p className="mt-1 text-xs text-muted">
            配置好本课题的研究关键词后，点击「立即拉取最新文献」，即可获取前沿论文动态
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {feed.items.map((paper) => {
            const saved = isSaved(paper);
            const showFullAbs = expandedAbs[paper.id];
            return (
              <div
                key={paper.id}
                className="rounded-2xl border border-line bg-surface p-5 shadow-card transition hover:border-brand-border"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                      {paper.source}
                    </span>
                    <span className="text-xs font-medium text-ink/80">{paper.journal}</span>
                    {paper.publishedDate && (
                      <span className="text-xs text-muted">· {paper.publishedDate}</span>
                    )}
                    {paper.citations !== undefined && paper.citations > 0 && (
                      <span className="rounded-full bg-warm-soft px-2 py-0.5 text-[10px] font-medium text-warm">
                        被引 {paper.citations}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => onAskGeminiAboutFeedPaper(paper)}
                      className="flex items-center gap-1 rounded-xl bg-brand-soft px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand hover:text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Gemini 中文速览
                    </button>

                    <button
                      onClick={() => !saved && onSavePaperToLibrary(paper)}
                      disabled={saved}
                      className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                        saved
                          ? 'bg-subtle text-muted cursor-default'
                          : 'bg-brand text-white hover:bg-brand-hover'
                      }`}
                    >
                      {saved ? (
                        <>
                          <BookmarkCheck className="h-3.5 w-3.5 text-brand" />
                          已在文献库
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          收入文献库
                        </>
                      )}
                    </button>

                    {paper.url && (
                      <button
                        onClick={() => bridge.openExternal(paper.url!)}
                        className="rounded-xl border border-line p-1.5 text-muted hover:border-brand-border hover:text-brand"
                        title="在浏览器中打开原文"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <h4 className="mt-2.5 text-base font-bold leading-snug text-ink">{paper.title}</h4>
                <p className="mt-1 text-xs text-muted">{paper.authors}</p>

                {paper.abstract && (
                  <div className="mt-2.5">
                    <p
                      className={`text-xs leading-relaxed text-ink/85 ${
                        showFullAbs ? '' : 'line-clamp-3'
                      }`}
                    >
                      {paper.abstract}
                    </p>
                    {paper.abstract.length > 220 && (
                      <button
                        onClick={() =>
                          setExpandedAbs((p) => ({ ...p, [paper.id]: !showFullAbs }))
                        }
                        className="mt-1 text-[11px] font-medium text-brand hover:underline"
                      >
                        {showFullAbs ? '收起摘要' : '展开完整摘要'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
