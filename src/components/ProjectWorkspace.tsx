import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  FlaskConical,
  Radio,
  Sparkles,
  StickyNote,
  Target,
} from 'lucide-react';
import type {
  ExperimentItem,
  FeedConfig,
  FeedPaperItem,
  LiteratureItem,
  ProjectItem,
  ResearchNote,
} from '../types/models';
import { LiteratureTab } from './project/LiteratureTab';
import { ExperimentsTab } from './project/ExperimentsTab';
import { DailyFeedTab } from './project/DailyFeedTab';
import { NotesTab } from './project/NotesTab';
import { bridge } from '../lib/bridge';

type WorkspaceTab = 'literature' | 'experiments' | 'feed' | 'notes';

interface ProjectWorkspaceProps {
  project: ProjectItem;
  requestedTab?: WorkspaceTab | null;
  onClearRequestedTab?: () => void;
  literature: LiteratureItem[];
  experiments: ExperimentItem[];
  notes: ResearchNote[];
  onBack: () => void;
  onUpdateProject: (patch: Partial<ProjectItem>) => void;
  onAddLiterature: (item: Omit<LiteratureItem, 'id' | 'addedAt' | 'updatedAt'>) => void;
  onUpdateLiterature: (id: string, patch: Partial<LiteratureItem>) => void;
  onDeleteLiterature: (id: string) => void;
  onAddExperiment: (item: Omit<ExperimentItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateExperiment: (id: string, patch: Partial<ExperimentItem>) => void;
  onDeleteExperiment: (id: string) => void;
  onToggleExperimentStep: (experimentId: string, stepId: string) => void;
  onAddNote: (note: Omit<ResearchNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateNote: (id: string, patch: Partial<ResearchNote>) => void;
  onDeleteNote: (id: string) => void;
  onAskGemini: (prompt: string, contextLabel?: string) => void;
}

export const ProjectWorkspace: React.FC<ProjectWorkspaceProps> = ({
  project,
  requestedTab,
  onClearRequestedTab,
  literature,
  experiments,
  notes,
  onBack,
  onUpdateProject,
  onAddLiterature,
  onUpdateLiterature,
  onDeleteLiterature,
  onAddExperiment,
  onUpdateExperiment,
  onDeleteExperiment,
  onToggleExperimentStep,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onAskGemini,
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('literature');
  const autoFetchedRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
      onClearRequestedTab?.();
    }
  }, [requestedTab, onClearRequestedTab]);

  // Auto-refresh daily feed once per day per project if enabled
  useEffect(() => {
    if (!project.feed.autoRefreshDaily || project.feed.keywords.length === 0) return;
    if (autoFetchedRef.current[project.id]) return;

    const today = new Date().toISOString().slice(0, 10);
    const lastDate = project.feed.lastFetchedAt?.slice(0, 10);
    if (lastDate === today && project.feed.items.length > 0) return;

    autoFetchedRef.current[project.id] = true;
    bridge
      .fetchDailyPapers({
        keywords: project.feed.keywords,
        sources: project.feed.sources,
        daysWindow: project.feed.daysWindow,
      })
      .then((res) => {
        if (res.items.length > 0) {
          onUpdateProject({
            feed: {
              ...project.feed,
              items: res.items,
              lastFetchedAt: new Date().toISOString(),
            },
          });
        }
      })
      .catch(() => {
        // Silent fail on background auto-refresh; user can retry manually
      });
  }, [project.id]);

  const existingDois = useMemo(
    () => new Set(literature.map((l) => (l.doi || '').toLowerCase()).filter(Boolean)),
    [literature]
  );
  const existingTitles = useMemo(
    () => new Set(literature.map((l) => l.title.toLowerCase().trim())),
    [literature]
  );

  const handleUpdateFeed = (patch: Partial<FeedConfig>) => {
    onUpdateProject({
      feed: {
        ...project.feed,
        ...patch,
      },
    });
  };

  const handleSaveFeedPaper = (paper: FeedPaperItem) => {
    onAddLiterature({
      projectId: project.id,
      title: paper.title,
      authors: paper.authors,
      journal: paper.journal,
      year: paper.publishedDate?.slice(0, 4) || String(new Date().getFullYear()),
      doi: paper.doi,
      url: paper.url,
      abstract: paper.abstract,
      tags: ['每日推送收录', paper.source],
      status: 'unread',
      rating: 4,
      readingSeconds: 0,
      citations: paper.citations,
      notes: '',
    });
    handleUpdateFeed({
      items: project.feed.items.map((item) =>
        item.id === paper.id ? { ...item, savedToLibrary: true } : item
      ),
    });
  };

  const tabs: Array<{ id: WorkspaceTab; label: string; count: number; icon: React.ReactNode }> = [
    {
      id: 'literature',
      label: '文献管理',
      count: literature.length,
      icon: <BookOpen className="h-4 w-4" />,
    },
    {
      id: 'experiments',
      label: '实验计划',
      count: experiments.length,
      icon: <FlaskConical className="h-4 w-4" />,
    },
    {
      id: 'feed',
      label: '每日文献推送',
      count: project.feed.items.length,
      icon: <Radio className="h-4 w-4" />,
    },
    {
      id: 'notes',
      label: '灵感随记',
      count: notes.length,
      icon: <StickyNote className="h-4 w-4" />,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-6 py-5 animate-fade-in">
      {/* Project Header Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-line bg-surface p-5 shadow-card">
        <div
          className="absolute inset-x-0 top-0 h-1.5"
          style={{ backgroundColor: project.color || '#2B7A5F' }}
        />

        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <button
              onClick={onBack}
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-elevated text-muted transition hover:border-brand-border hover:text-brand"
              title="返回主仪表盘"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-medium text-white"
                  style={{ backgroundColor: project.color || '#2B7A5F' }}
                >
                  {project.stage}
                </span>
                <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[11px] text-muted">
                  {project.field}
                </span>
              </div>
              <h2 className="mt-1.5 text-xl font-bold text-ink">{project.name}</h2>
              {project.goals && (
                <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-muted">
                  <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                  <span>{project.goals}</span>
                </p>
              )}
            </div>
          </div>

          <button
            onClick={() =>
              onAskGemini(
                `请结合我当前课题「${project.name}」（方向：${project.field}，阶段：${project.stage}，目标：${project.goals || '暂无'}），帮我梳理下一步最值得优先推进的科研动作。`,
                `课题：${project.name}`
              )
            }
            className="flex shrink-0 items-center gap-1.5 self-start rounded-2xl bg-brand-soft px-4 py-2.5 text-xs font-semibold text-brand transition hover:bg-brand hover:text-white lg:self-center"
          >
            <Sparkles className="h-4 w-4" />
            去 AI 咨询本课题
          </button>
        </div>

        {/* Sub-module Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-line/70 pt-4">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-brand text-white shadow-sm'
                    : 'bg-subtle/80 text-muted hover:bg-subtle hover:text-ink'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-surface text-muted'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-module View */}
      {activeTab === 'literature' && (
        <LiteratureTab
          projectId={project.id}
          items={literature}
          onAdd={onAddLiterature}
          onUpdate={onUpdateLiterature}
          onDelete={onDeleteLiterature}
          onAskAiAboutPaper={(paper) =>
            onAskGemini(
              `请帮我深度精读以下论文，分点总结：1) 核心研究问题与创新点；2) 关键实验/研究方法；3) 对我课题「${project.name}」的潜在启发或可借鉴之处。\n\n标准名称：${paper.year}-${paper.journal}-${paper.title}\n作者：${paper.authors}\n概要/摘要：${paper.summaryProblem || paper.summary || paper.abstract || '（暂无摘要，请基于标题与领域知识给出分析与阅读建议）'}\n我的已有笔记：${paper.notes || '无'}`,
              `文献精读：${paper.year}-${paper.journal}`
            )
          }
          onAskAiSummarizePaper={(paper) =>
            onAskGemini(
              `请用极其清晰、通俗、精炼的中文，帮我把这篇论文概括为以下三个简短条目（每条不超过 60 字，方便我直接填进文献管理卡片）：\n① 研究问题 / 做了什么：\n② 核心方法 / 怎么做的：\n③ 主要结论与启发：\n\n论文：${paper.year}-${paper.journal}-${paper.title}\n作者：${paper.authors}\n原文摘要：${paper.abstract || '（暂无摘要，请结合论文题目与期刊给出清晰说明）'}`,
              `提炼文献概要：${paper.year}-${paper.journal}`
            )
          }
        />
      )}

      {activeTab === 'experiments' && (
        <ExperimentsTab
          projectId={project.id}
          items={experiments}
          onAdd={onAddExperiment}
          onUpdate={onUpdateExperiment}
          onDelete={onDeleteExperiment}
          onToggleStep={onToggleExperimentStep}
          onAskGeminiAboutExp={(exp) =>
            onAskGemini(
              `请作为科研顾问帮我审视以下实验计划，指出可能遗漏的对照组/变量控制风险，并给出优化建议：\n\n实验名称：${exp.title}\n科学假设：${exp.hypothesis || '未填写'}\n步骤：\n${exp.steps
                .map((s, i) => `${i + 1}. [${s.done ? '已完成' : '待做'}] ${s.text}`)
                .join('\n')}\n关键参数：${exp.parameters || '无'}\n目前现象与复盘：${exp.observations || '无'}`,
              `实验：${exp.title}`
            )
          }
        />
      )}

      {activeTab === 'feed' && (
        <DailyFeedTab
          projectName={project.name}
          feed={project.feed}
          existingDois={existingDois}
          existingTitles={existingTitles}
          onUpdateFeed={handleUpdateFeed}
          onSavePaperToLibrary={handleSaveFeedPaper}
          onAskGeminiAboutFeedPaper={(paper) =>
            onAskGemini(
              `请用简明中文帮我快速提炼这篇最新推送论文的核心内容（1. 解决了什么问题；2. 核心方法与主要发现；3. 是否值得精读以及与课题「${project.name}」的关联）：\n\n标题：${paper.title}\n期刊/来源：${paper.journal} (${paper.publishedDate})\n摘要：${paper.abstract || '无摘要，请依据标题分析其可能研究切入点'}`,
              `推送速览：${paper.title.slice(0, 26)}...`
            )
          }
        />
      )}

      {activeTab === 'notes' && (
        <NotesTab
          projectId={project.id}
          notes={notes}
          onAdd={onAddNote}
          onUpdate={onUpdateNote}
          onDelete={onDeleteNote}
        />
      )}
    </div>
  );
};
