import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Columns,
  CopyPlus,
  FlaskConical,
  LayoutGrid,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ExperimentItem, ExperimentStatus, PriorityLevel } from '../../types/models';

interface ExperimentsTabProps {
  projectId: string;
  items: ExperimentItem[];
  onAdd: (item: Omit<ExperimentItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdate: (id: string, patch: Partial<ExperimentItem>) => void;
  onDelete: (id: string) => void;
  onToggleStep: (experimentId: string, stepId: string) => void;
  onAskGeminiAboutExp: (exp: ExperimentItem) => void;
}

const EXP_STATUS_META: Record<ExperimentStatus, { label: string; style: string; dot: string }> = {
  planned: { label: '待开始', style: 'bg-subtle text-muted', dot: 'bg-slate-400' },
  running: { label: '进行中', style: 'bg-brand-soft text-brand', dot: 'bg-brand' },
  review: { label: '需复盘', style: 'bg-warm-soft text-warm', dot: 'bg-warm' },
  completed: { label: '已完成', style: 'bg-brand text-white', dot: 'bg-emerald-500' },
};

const PRIO_META: Record<PriorityLevel, { label: string; style: string }> = {
  high: { label: '高优先', style: 'bg-rose-50 text-rose-600 border-rose-200' },
  medium: { label: '常规', style: 'bg-warm-soft text-warm border-warm/30' },
  low: { label: '低优先', style: 'bg-subtle text-muted border-line' },
};

function todayIso(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

function getDueBadge(dueDate: string, status: ExperimentStatus): { text: string; urgent: boolean } | null {
  if (!dueDate || status === 'completed') return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate}T00:00:00`);
  const diff = Math.round((due.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return { text: `已逾期 ${Math.abs(diff)} 天`, urgent: true };
  if (diff === 0) return { text: '今日截止', urgent: true };
  if (diff <= 3) return { text: `剩 ${diff} 天`, urgent: true };
  return { text: `剩 ${diff} 天`, urgent: false };
}

export const ExperimentsTab: React.FC<ExperimentsTabProps> = ({
  projectId,
  items,
  onAdd,
  onUpdate,
  onDelete,
  onToggleStep,
  onAskGeminiAboutExp,
}) => {
  const [viewMode, setViewMode] = useState<'cards' | 'kanban'>('cards');
  const [filter, setFilter] = useState<ExperimentStatus | 'all'>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [newStepDrafts, setNewStepDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [showModal, setShowModal] = useState(false);

  // Modal state
  const [title, setTitle] = useState('');
  const [hypothesis, setHypothesis] = useState('');
  const [status, setStatus] = useState<ExperimentStatus>('planned');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [startDate, setStartDate] = useState(todayIso(0));
  const [dueDate, setDueDate] = useState(todayIso(5));
  const [stepsRaw, setStepsRaw] = useState('');
  const [parameters, setParameters] = useState('');

  const filtered = useMemo(
    () => (filter === 'all' ? items : items.filter((e) => e.status === filter)),
    [items, filter]
  );

  const summary = useMemo(() => {
    const total = items.length;
    const done = items.filter((e) => e.status === 'completed').length;
    const totalSteps = items.reduce((a, b) => a + b.steps.length, 0);
    const doneSteps = items.reduce((a, b) => a + b.steps.filter((s) => s.done).length, 0);
    const pct =
      totalSteps > 0
        ? Math.round((doneSteps / totalSteps) * 100)
        : total > 0
        ? Math.round((done / total) * 100)
        : 0;
    return { total, done, totalSteps, doneSteps, pct };
  }, [items]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const steps = stepsRaw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((text, idx) => ({
        id: `step-${Date.now()}-${idx}`,
        text,
        done: false,
      }));

    onAdd({
      projectId,
      title: title.trim(),
      hypothesis: hypothesis.trim(),
      status,
      priority,
      startDate,
      dueDate,
      steps,
      parameters: parameters.trim(),
      observations: '',
    });
    setTitle('');
    setHypothesis('');
    setStepsRaw('');
    setParameters('');
    setShowModal(false);
  };

  const handleCloneExperiment = (exp: ExperimentItem) => {
    onAdd({
      projectId,
      title: `${exp.title}（新批次）`,
      hypothesis: exp.hypothesis,
      status: 'planned',
      priority: exp.priority,
      startDate: todayIso(0),
      dueDate: todayIso(5),
      steps: exp.steps.map((s, idx) => ({
        id: `step-${Date.now()}-${idx}`,
        text: s.text,
        done: false,
      })),
      parameters: exp.parameters,
      observations: '',
    });
    setToastMsg(`已克隆实验方案「${exp.title}」，可直接修改新批次参数！`);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const handleAddStepInline = (exp: ExperimentItem) => {
    const text = (newStepDrafts[exp.id] || '').trim();
    if (!text) return;
    onUpdate(exp.id, {
      steps: [...exp.steps, { id: `step-${Date.now()}`, text, done: false }],
    });
    setNewStepDrafts((prev) => ({ ...prev, [exp.id]: '' }));
  };

  return (
    <div className="space-y-4">
      {/* Progress Overview + Controls */}
      <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex-1 min-w-[240px]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-ink">
                课题实验总进度（已完成 {summary.done}/{summary.total} 项实验 · {summary.doneSteps}/
                {summary.totalSteps} 个步骤）
              </span>
              <span className="font-bold text-brand">{summary.pct}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className="h-full rounded-full bg-brand transition-all duration-300"
                style={{ width: `${summary.pct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle: Detail Cards vs 4-Column Kanban */}
            <div className="flex items-center gap-1 rounded-xl bg-subtle p-1">
              <button
                onClick={() => setViewMode('cards')}
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === 'cards' ? 'bg-surface text-brand shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> 详情卡片
              </button>
              <button
                onClick={() => setViewMode('kanban')}
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === 'kanban' ? 'bg-surface text-brand shadow-sm' : 'text-muted hover:text-ink'
                }`}
              >
                <Columns className="h-3.5 w-3.5" /> 四栏看板
              </button>
            </div>

            {viewMode === 'cards' && (
              <div className="flex items-center gap-1 rounded-xl bg-subtle p-1">
                {(['all', 'planned', 'running', 'review', 'completed'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      filter === st ? 'bg-surface text-brand shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {st === 'all' ? '全部' : EXP_STATUS_META[st].label}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => setShowModal(true)}
              className="flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" />
              新建实验计划
            </button>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="rounded-xl border border-brand-border bg-brand-soft px-4 py-2 text-xs font-medium text-brand">
          {toastMsg}
        </div>
      )}

      {/* VIEW 1: 4-Column Kanban Pipeline */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-4">
          {(['planned', 'running', 'review', 'completed'] as const).map((colStatus) => {
            const colItems = items.filter((e) => e.status === colStatus);
            return (
              <div
                key={colStatus}
                className="flex flex-col rounded-3xl border border-line bg-surface/80 p-3.5 shadow-card"
              >
                <div className="flex items-center justify-between border-b border-line/70 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${EXP_STATUS_META[colStatus].dot}`} />
                    <span className="text-xs font-bold text-ink">
                      {EXP_STATUS_META[colStatus].label}
                    </span>
                  </div>
                  <span className="rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold text-muted">
                    {colItems.length}
                  </span>
                </div>

                <div className="mt-3 flex-1 space-y-2.5">
                  {colItems.length === 0 ? (
                    <p className="py-8 text-center text-[11px] text-muted">暂无实验</p>
                  ) : (
                    colItems.map((exp) => {
                      const doneCount = exp.steps.filter((s) => s.done).length;
                      const dueBadge = getDueBadge(exp.dueDate, exp.status);
                      return (
                        <div
                          key={exp.id}
                          className="rounded-2xl border border-line bg-elevated p-3 space-y-2 transition hover:border-brand-border"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                PRIO_META[exp.priority].style
                              }`}
                            >
                              {PRIO_META[exp.priority].label}
                            </span>
                            {dueBadge && (
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                  dueBadge.urgent
                                    ? 'bg-warm-soft text-warm'
                                    : 'bg-subtle text-muted'
                                }`}
                              >
                                {dueBadge.text}
                              </span>
                            )}
                          </div>

                          <h5 className="text-xs font-bold leading-snug text-ink">{exp.title}</h5>
                          {exp.steps.length > 0 && (
                            <p className="text-[11px] text-muted">
                              步骤进度：{doneCount} / {exp.steps.length}
                            </p>
                          )}

                          <div className="flex items-center justify-between border-t border-line/60 pt-2">
                            <select
                              value={exp.status}
                              onChange={(e) =>
                                onUpdate(exp.id, { status: e.target.value as ExperimentStatus })
                              }
                              className="rounded-lg border border-line bg-surface px-2 py-0.5 text-[11px] text-ink outline-none"
                            >
                              {Object.entries(EXP_STATUS_META).map(([k, v]) => (
                                <option key={k} value={k}>
                                  移至：{v.label}
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => handleCloneExperiment(exp)}
                                className="rounded-lg p-1 text-muted hover:bg-subtle hover:text-brand"
                                title="克隆为新批次"
                              >
                                <CopyPlus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  setViewMode('cards');
                                  setFilter('all');
                                  setExpandedIds((p) => ({ ...p, [exp.id]: true }));
                                }}
                                className="text-[11px] font-medium text-brand hover:underline"
                              >
                                详情
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-surface/60 py-14 text-center">
          <FlaskConical className="h-10 w-10 text-brand/50" />
          <p className="mt-3 text-sm font-medium text-ink">当前筛选下还没有实验计划</p>
          <p className="mt-1 text-xs text-muted">把大实验拆成清晰的步骤清单，每打一个勾都很有成就感</p>
        </div>
      ) : (
        /* VIEW 2: Detailed Experiment Cards */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((exp) => {
            const doneCount = exp.steps.filter((s) => s.done).length;
            const stepPct = exp.steps.length > 0 ? Math.round((doneCount / exp.steps.length) * 100) : 0;
            const isExpanded = expandedIds[exp.id] ?? true;
            const dueBadge = getDueBadge(exp.dueDate, exp.status);

            return (
              <div
                key={exp.id}
                className="flex flex-col rounded-3xl border border-line bg-surface p-5 shadow-card transition hover:border-brand-border"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      value={exp.status}
                      onChange={(e) =>
                        onUpdate(exp.id, { status: e.target.value as ExperimentStatus })
                      }
                      className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-medium outline-none ${
                        EXP_STATUS_META[exp.status].style
                      }`}
                    >
                      {Object.entries(EXP_STATUS_META).map(([k, v]) => (
                        <option key={k} value={k} className="bg-surface text-ink">
                          {v.label}
                        </option>
                      ))}
                    </select>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                        PRIO_META[exp.priority].style
                      }`}
                    >
                      {PRIO_META[exp.priority].label}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-muted">
                      <Calendar className="h-3 w-3" />
                      {exp.startDate || '—'} → {exp.dueDate || '—'}
                    </span>
                    {dueBadge && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          dueBadge.urgent ? 'bg-warm-soft text-warm' : 'bg-subtle text-muted'
                        }`}
                      >
                        {dueBadge.text}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleCloneExperiment(exp)}
                      className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-brand"
                      title="克隆实验方案（快速建平行组/下一批梯度实验）"
                    >
                      <CopyPlus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onAskGeminiAboutExp(exp)}
                      className="rounded-lg p-1.5 text-brand hover:bg-brand-soft"
                      title="去 AI 评估实验设计或排查现象"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setExpandedIds((p) => ({ ...p, [exp.id]: !isExpanded }))}
                      className="rounded-lg p-1.5 text-muted hover:bg-subtle"
                      title={isExpanded ? '收起细节' : '展开细节'}
                    >
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>

                    {confirmDeleteId === exp.id ? (
                      <div className="flex items-center gap-1 rounded-lg bg-rose-50 px-1.5 py-0.5">
                        <button
                          onClick={() => {
                            onDelete(exp.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-medium text-white"
                        >
                          删除
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[10px] text-muted"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(exp.id)}
                        className="rounded-lg p-1.5 text-muted hover:bg-rose-50 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <h4 className="mt-2.5 text-base font-bold text-ink">{exp.title}</h4>
                {exp.hypothesis && (
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    <span className="font-medium text-ink">目标/假设：</span>
                    {exp.hypothesis}
                  </p>
                )}

                <div className="mt-3 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full rounded-full bg-brand transition-all duration-300"
                      style={{ width: `${stepPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-muted">
                    {doneCount}/{exp.steps.length} 步骤
                  </span>
                </div>

                {isExpanded && (
                  <div className="mt-4 space-y-3 border-t border-line/70 pt-3">
                    <div className="space-y-1.5">
                      <span className="flex items-center gap-1 text-xs font-semibold text-ink">
                        <CheckSquare className="h-3.5 w-3.5 text-brand" /> 实验步骤清单
                      </span>
                      {exp.steps.map((step) => (
                        <div
                          key={step.id}
                          className="group flex items-start justify-between gap-2 rounded-xl bg-elevated px-3 py-2"
                        >
                          <label className="flex flex-1 cursor-pointer items-start gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={step.done}
                              onChange={() => onToggleStep(exp.id, step.id)}
                              className="mt-0.5 accent-[var(--accent-primary)]"
                            />
                            <span className={step.done ? 'line-through text-muted' : 'text-ink'}>
                              {step.text}
                            </span>
                          </label>
                          <button
                            onClick={() =>
                              onUpdate(exp.id, {
                                steps: exp.steps.filter((s) => s.id !== step.id),
                              })
                            }
                            className="text-xs text-muted opacity-0 hover:text-rose-500 group-hover:opacity-100"
                          >
                            ×
                          </button>
                        </div>
                      ))}

                      <div className="flex gap-1.5 pt-1">
                        <input
                          value={newStepDrafts[exp.id] || ''}
                          onChange={(e) =>
                            setNewStepDrafts((p) => ({ ...p, [exp.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddStepInline(exp);
                            }
                          }}
                          placeholder="追加新步骤后按回车..."
                          className="flex-1 rounded-xl border border-dashed border-line bg-transparent px-3 py-1.5 text-xs text-ink outline-none focus:border-brand"
                        />
                        <button
                          onClick={() => handleAddStepInline(exp)}
                          className="rounded-xl bg-subtle px-3 py-1.5 text-xs font-medium text-ink hover:bg-brand-soft hover:text-brand"
                        >
                          添加
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-muted">
                          关键条件 / 参数记录
                        </label>
                        <textarea
                          rows={3}
                          value={exp.parameters}
                          onChange={(e) => onUpdate(exp.id, { parameters: e.target.value })}
                          placeholder="温度、浓度、对照组设定、设备型号..."
                          className="w-full rounded-xl border border-line bg-elevated p-2.5 text-xs text-ink outline-none focus:border-brand"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-muted">
                          实验现象 / 数据复盘
                        </label>
                        <textarea
                          rows={3}
                          value={exp.observations}
                          onChange={(e) => onUpdate(exp.id, { observations: e.target.value })}
                          placeholder="记录实测现象、异常原因或下一步优化方向..."
                          className="w-full rounded-xl border border-line bg-elevated p-2.5 text-xs text-ink outline-none focus:border-brand"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Experiment Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-line bg-surface p-6 shadow-2xl animate-fade-in">
            <h3 className="text-lg font-bold text-ink">新建实验计划</h3>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">实验名称 *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：高温退火温度梯度对比实验"
                  className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink">实验目标 / 科学假设</label>
                <textarea
                  rows={2}
                  value={hypothesis}
                  onChange={(e) => setHypothesis(e.target.value)}
                  placeholder="本次实验想验证什么规律或解决什么问题？"
                  className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">状态</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ExperimentStatus)}
                    className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  >
                    {Object.entries(EXP_STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">优先级</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                    className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  >
                    <option value="high">高优先</option>
                    <option value="medium">常规</option>
                    <option value="low">低优先</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">计划开始日期</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">目标截止日期</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  实验步骤清单（每行一条步骤）
                </label>
                <textarea
                  rows={4}
                  value={stepsRaw}
                  onChange={(e) => setStepsRaw(e.target.value)}
                  placeholder={'准备样品与对照组\n开展测试并记录原始数据\n绘制曲线并进行统计分析'}
                  className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink">关键参数 / 药品设备（可选）</label>
                <input
                  value={parameters}
                  onChange={(e) => setParameters(e.target.value)}
                  placeholder="如：平行样 n=3，测试温度 25°C"
                  className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-line px-4 py-2 text-xs text-muted hover:bg-subtle"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-brand px-5 py-2 text-xs font-medium text-white hover:bg-brand-hover"
                >
                  创建计划
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
