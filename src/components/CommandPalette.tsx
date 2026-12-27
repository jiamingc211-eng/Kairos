import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Compass, FlaskConical, Search, StickyNote, X } from 'lucide-react';
import type { AppData } from '../types/models';
import { formatPaperStandardName } from './project/LiteratureTab';

export type WorkspaceJumpTab = 'literature' | 'experiments' | 'feed' | 'notes';

interface SearchEntry {
  id: string;
  kind: 'project' | 'literature' | 'experiment' | 'note';
  title: string;
  subtitle: string;
  projectId: string;
  tab?: WorkspaceJumpTab;
}

interface CommandPaletteProps {
  open: boolean;
  data: AppData;
  onClose: () => void;
  onJump: (projectId: string, tab?: WorkspaceJumpTab) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  data,
  onClose,
  onJump,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
    }
  }, [open]);

  const projectMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of data.projects) m.set(p.id, p.name);
    return m;
  }, [data.projects]);

  const results = useMemo<SearchEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const entries: SearchEntry[] = [];

    for (const p of data.projects) {
      const hay = `${p.name} ${p.field} ${p.stage} ${p.subtitle} ${p.feed.keywords.join(' ')}`.toLowerCase();
      if (!q || hay.includes(q)) {
        entries.push({
          id: `p-${p.id}`,
          kind: 'project',
          title: p.name,
          subtitle: `课题 · ${p.field} · ${p.stage}`,
          projectId: p.id,
          tab: 'literature',
        });
      }
    }

    for (const l of data.literature) {
      const std = formatPaperStandardName(l);
      const hay = `${std} ${l.authors} ${l.tags.join(' ')} ${l.summaryProblem || ''} ${l.summary || ''} ${l.notes}`.toLowerCase();
      if (!q || hay.includes(q)) {
        entries.push({
          id: `l-${l.id}`,
          kind: 'literature',
          title: std,
          subtitle: `文献 · ${projectMap.get(l.projectId) || '所属课题'} · ${l.authors}`,
          projectId: l.projectId,
          tab: 'literature',
        });
      }
    }

    for (const e of data.experiments) {
      const hay = `${e.title} ${e.hypothesis} ${e.parameters} ${e.observations}`.toLowerCase();
      if (!q || hay.includes(q)) {
        entries.push({
          id: `e-${e.id}`,
          kind: 'experiment',
          title: e.title,
          subtitle: `实验 · ${projectMap.get(e.projectId) || '所属课题'}`,
          projectId: e.projectId,
          tab: 'experiments',
        });
      }
    }

    for (const n of data.notes) {
      const hay = `${n.title} ${n.content}`.toLowerCase();
      if (!q || hay.includes(q)) {
        entries.push({
          id: `n-${n.id}`,
          kind: 'note',
          title: n.title,
          subtitle: `笔记 · ${projectMap.get(n.projectId) || '所属课题'}`,
          projectId: n.projectId,
          tab: 'notes',
        });
      }
    }

    return entries.slice(0, 18);
  }, [data, query, projectMap]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const renderIcon = (kind: SearchEntry['kind']) => {
    if (kind === 'project') return <Compass className="h-4 w-4 text-brand" />;
    if (kind === 'literature') return <BookOpen className="h-4 w-4 text-brand" />;
    if (kind === 'experiment') return <FlaskConical className="h-4 w-4 text-warm" />;
    return <StickyNote className="h-4 w-4 text-sky-500" />;
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[12vh] backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl animate-fade-in"
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <Search className="h-4 w-4 text-brand" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && results[activeIdx]) {
                e.preventDefault();
                const hit = results[activeIdx];
                onJump(hit.projectId, hit.tab);
                onClose();
              }
            }}
            placeholder="跨所有课题搜索文献、实验计划、灵感笔记..."
            className="flex-1 bg-transparent text-sm text-ink outline-none"
          />
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted">未找到匹配的科研记录</p>
          ) : (
            results.map((item, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    onJump(item.projectId, item.tab);
                    onClose();
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition ${
                    active ? 'bg-brand-soft/70 text-brand' : 'text-ink hover:bg-subtle/70'
                  }`}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-elevated border border-line/70">
                    {renderIcon(item.kind)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-ink">{item.title}</p>
                    <p className="truncate text-[11px] text-muted">{item.subtitle}</p>
                  </div>
                  <span className="shrink-0 text-[10px] text-muted">回车直达</span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line/70 bg-elevated px-4 py-2 text-[11px] text-muted">
          <span>↑↓ 选择 · Enter 跳转 · Esc 关闭</span>
          <span>全局快捷键 Ctrl + K</span>
        </div>
      </div>
    </div>
  );
};
