import React, { useMemo, useState } from 'react';
import { Download, Eye, FileEdit, Pin, Plus, StickyNote, Trash2 } from 'lucide-react';
import type { ResearchNote } from '../../types/models';
import { MarkdownLite } from '../MarkdownLite';
import { bridge } from '../../lib/bridge';

interface NotesTabProps {
  projectId: string;
  notes: ResearchNote[];
  onAdd: (note: Omit<ResearchNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdate: (id: string, patch: Partial<ResearchNote>) => void;
  onDelete: (id: string) => void;
}

const NOTE_TEMPLATES = [
  {
    label: '自由灵感',
    titlePrefix: '科研灵感随记',
    body: '### 核心想法\n- \n\n### 下一步验证计划\n- ',
  },
  {
    label: '组会纪要',
    titlePrefix: '组会汇报纪要',
    body: '### 本周汇报进展\n- \n\n### 导师 / 同门反馈建议\n- \n\n### 下周待办行动项\n- ',
  },
  {
    label: '文献横向对比',
    titlePrefix: '多篇文献横向对比',
    body: '### 研究路线对比\n- 路线 A：\n- 路线 B：\n\n### 共同空白与本课题切入点\n- ',
  },
  {
    label: '论文修改清单',
    titlePrefix: '论文打磨与审稿回复要点',
    body: '### 核心论点与图表检查\n- \n\n### 需要补充的实验 / 文献引用\n- ',
  },
];

export const NotesTab: React.FC<NotesTabProps> = ({
  projectId,
  notes,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const sorted = useMemo(
    () =>
      [...notes].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      }),
    [notes]
  );

  const [selectedId, setSelectedId] = useState<string | null>(sorted[0]?.id ?? null);
  const [previewMode, setPreviewMode] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeNote = sorted.find((n) => n.id === selectedId) || sorted[0] || null;

  const handleNewNote = (tpl = NOTE_TEMPLATES[0]) => {
    const today = new Date().toLocaleDateString('zh-CN');
    onAdd({
      projectId,
      title: `${tpl.titlePrefix} · ${today}`,
      content: tpl.body,
      pinned: false,
    });
    setPreviewMode(false);
  };

  const handleExportMd = async () => {
    if (!activeNote) return;
    await bridge.saveTextExport({
      defaultName: `${activeNote.title.replace(/[<>:"/\\|?*]/g, '_')}.md`,
      content: `# ${activeNote.title}\n\n${activeNote.content}`,
      ext: 'md',
    });
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left List & Quick Templates */}
      <div className="lg:col-span-4 space-y-3">
        <div className="rounded-2xl border border-line bg-surface p-3 shadow-card space-y-2">
          <button
            onClick={() => handleNewNote(NOTE_TEMPLATES[0])}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand py-2 text-xs font-medium text-white shadow-sm hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" />
            新建课题随记
          </button>
          <div className="flex flex-wrap gap-1.5">
            {NOTE_TEMPLATES.slice(1).map((tpl) => (
              <button
                key={tpl.label}
                onClick={() => handleNewNote(tpl)}
                className="flex-1 rounded-lg bg-subtle px-2 py-1 text-[11px] font-medium text-muted transition hover:bg-brand-soft hover:text-brand"
              >
                + {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 max-h-[calc(100vh-340px)] overflow-y-auto pr-1">
          {sorted.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface/60 py-10 text-center text-xs text-muted">
              随时记录灵光一闪的想法、组会建议或审稿回复要点
            </div>
          ) : (
            sorted.map((note) => {
              const isSelected = activeNote?.id === note.id;
              return (
                <div
                  key={note.id}
                  onClick={() => setSelectedId(note.id)}
                  className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                    isSelected
                      ? 'border-brand bg-surface shadow-soft'
                      : 'border-line bg-surface/80 hover:border-brand-border'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="truncate text-sm font-semibold text-ink">
                      {note.title || '无标题笔记'}
                    </h4>
                    {note.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-warm fill-current" />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted">
                    {note.content.replace(/[#*>`-]/g, '').trim() || '空白笔记...'}
                  </p>
                  <p className="mt-2 text-[10px] text-faint">
                    更新于 {new Date(note.updatedAt).toLocaleString('zh-CN')}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right Editor */}
      <div className="lg:col-span-8">
        {activeNote ? (
          <div className="flex h-[calc(100vh-270px)] flex-col rounded-3xl border border-line bg-surface p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-3">
              <input
                value={activeNote.title}
                onChange={(e) => onUpdate(activeNote.id, { title: e.target.value })}
                placeholder="输入笔记标题..."
                className="min-w-[200px] flex-1 bg-transparent text-lg font-bold text-ink outline-none"
              />
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => onUpdate(activeNote.id, { pinned: !activeNote.pinned })}
                  className={`rounded-xl p-2 transition ${
                    activeNote.pinned
                      ? 'bg-warm-soft text-warm'
                      : 'text-muted hover:bg-subtle hover:text-ink'
                  }`}
                  title={activeNote.pinned ? '取消置顶' : '置顶笔记'}
                >
                  <Pin className="h-4 w-4" />
                </button>
                <button
                  onClick={handleExportMd}
                  className="flex items-center gap-1 rounded-xl border border-line px-2.5 py-1.5 text-xs font-medium text-muted hover:border-brand-border hover:text-brand"
                  title="导出为 Markdown 文件"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出 .md
                </button>
                <button
                  onClick={() => setPreviewMode((p) => !p)}
                  className="flex items-center gap-1 rounded-xl border border-line px-3 py-1.5 text-xs font-medium text-ink hover:border-brand-border hover:text-brand"
                >
                  {previewMode ? <FileEdit className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {previewMode ? '编辑' : '预览'}
                </button>

                {confirmDeleteId === activeNote.id ? (
                  <div className="flex items-center gap-1 rounded-xl bg-rose-50 px-2 py-1">
                    <button
                      onClick={() => {
                        onDelete(activeNote.id);
                        setSelectedId(null);
                        setConfirmDeleteId(null);
                      }}
                      className="rounded bg-rose-500 px-2 py-0.5 text-xs text-white"
                    >
                      确认删除
                    </button>
                    <button
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-xs text-muted"
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmDeleteId(activeNote.id)}
                    className="rounded-xl p-2 text-muted hover:bg-rose-50 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 flex-1 overflow-y-auto">
              {previewMode ? (
                <MarkdownLite content={activeNote.content} className="px-1" />
              ) : (
                <textarea
                  value={activeNote.content}
                  onChange={(e) => onUpdate(activeNote.id, { content: e.target.value })}
                  placeholder="支持 Markdown 语法（# 标题、**加粗**、- 列表、`代码`）..."
                  className="h-full w-full resize-none bg-transparent text-sm leading-relaxed text-ink outline-none"
                />
              )}
            </div>
          </div>
        ) : (
          <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-3xl border border-line bg-surface/60 text-center">
            <StickyNote className="h-10 w-10 text-muted/40" />
            <p className="mt-2 text-sm text-muted">点击左侧按钮新建第一篇课题灵感随记</p>
          </div>
        )}
      </div>
    </div>
  );
};
