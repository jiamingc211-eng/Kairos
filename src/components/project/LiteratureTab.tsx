import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  Pause,
  Play,
  Plus,
  Quote,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  UploadCloud,
  Wand2,
} from 'lucide-react';
import type { LiteratureItem, PaperStatus } from '../../types/models';
import { bridge } from '../../lib/bridge';
import { PdfReaderModal } from './PdfReaderModal';

interface LiteratureTabProps {
  projectId: string;
  items: LiteratureItem[];
  defaultAiId: string;
  defaultAiName: string;
  onAdd: (item: Omit<LiteratureItem, 'id' | 'addedAt' | 'updatedAt'>) => void;
  onAddMany: (items: Array<Omit<LiteratureItem, 'id' | 'addedAt' | 'updatedAt'>>) => void;
  onUpdate: (id: string, patch: Partial<LiteratureItem>) => void;
  onDelete: (id: string) => void;
  onAskAiAboutPaper: (paper: LiteratureItem) => void;
  onAskAiSummarizePaper: (paper: LiteratureItem) => void;
}

const STATUS_META: Record<PaperStatus, { label: string; badgeClass: string }> = {
  unread: { label: '未读', badgeClass: 'bg-subtle text-muted' },
  reading: { label: '精读中', badgeClass: 'bg-warm-soft text-warm' },
  read: { label: '已读', badgeClass: 'bg-brand-soft text-brand' },
  key: { label: '重点核心', badgeClass: 'bg-brand text-white' },
};

const IMPORTANCE_LABEL: Record<number, string> = {
  1: '参考',
  2: '一般',
  3: '较重要',
  4: '重要',
  5: '核心必读',
};

export function formatPaperStandardName(paper: {
  year?: string;
  journal?: string;
  title: string;
}): string {
  const y = (paper.year || '').trim() || '未知年份';
  const j = (paper.journal || '').trim() || '未注明期刊';
  const t = (paper.title || '').trim() || '未命名文献';
  return `${y}-${j}-${t}`;
}

export function formatGbt7714Citation(paper: LiteratureItem): string {
  const authors = (paper.authors || 'Unknown').trim();
  const title = (paper.title || '').trim().replace(/\.$/, '');
  const journal = (paper.journal || '').trim();
  const year = (paper.year || '').trim();
  const doiPart = paper.doi ? ` DOI:${paper.doi}.` : '';
  return `${authors}. ${title}[J]. ${journal}${year ? `, ${year}` : ''}.${doiPart}`;
}

export function formatBibtexCitation(paper: LiteratureItem): string {
  const firstAuthor =
    (paper.authors || 'author')
      .split(/[,，\s]+/)[0]
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase() || 'paper';
  const key = `${firstAuthor}${paper.year || '2026'}`;
  return [
    `@article{${key},`,
    `  title = {${paper.title}},`,
    `  author = {${paper.authors}},`,
    `  journal = {${paper.journal}},`,
    paper.year ? `  year = {${paper.year}},` : '',
    paper.doi ? `  doi = {${paper.doi}},` : '',
    `}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function formatDuration(totalSeconds: number, live = false): string {
  const secs = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (live) {
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  if (secs === 0) return '0 分钟';
  if (h > 0) return `${h}小时 ${m}分`;
  if (m > 0) return `${m} 分钟`;
  return `${s} 秒`;
}

export const LiteratureTab: React.FC<LiteratureTabProps> = ({
  projectId,
  items,
  defaultAiId,
  defaultAiName,
  onAdd,
  onAddMany,
  onUpdate,
  onDelete,
  onAskAiAboutPaper,
  onAskAiSummarizePaper,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PaperStatus | 'all'>('all');
  const [minStars, setMinStars] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'recent' | 'rating' | 'year' | 'reading'>('recent');

  // Global toggle: show "文献概要" on every row
  const [showAllSummaries, setShowAllSummaries] = useState(true);
  const [rowSummaryOpen, setRowSummaryOpen] = useState<Record<string, boolean>>({});
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);
  const [batchImporting, setBatchImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [savingSingle, setSavingSingle] = useState(false);
  const [readerPaperId, setReaderPaperId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    const unsub = bridge.onImportProgress((p) => setImportProgress(p));
    return unsub;
  }, []);

  // Live reading timer state (one active paper at a time)
  const [readingPaperId, setReadingPaperId] = useState<string | null>(null);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    if (!readingPaperId) return;
    const timer = setInterval(() => {
      setSessionSeconds((s) => {
        const next = s + 1;
        // Persist reading time every 10 seconds to stay safe against crashes
        if (next % 10 === 0) {
          const target = itemsRef.current.find((p) => p.id === readingPaperId);
          if (target) {
            onUpdate(readingPaperId, {
              readingSeconds: (target.readingSeconds || 0) + 10,
            });
          }
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [readingPaperId, onUpdate]);

  const stopReadingTimer = (commit = true) => {
    if (commit && readingPaperId && sessionSeconds > 0) {
      const target = itemsRef.current.find((p) => p.id === readingPaperId);
      if (target) {
        onUpdate(readingPaperId, {
          readingSeconds: (target.readingSeconds || 0) + sessionSeconds,
        });
      }
    }
    setReadingPaperId(null);
    setSessionSeconds(0);
  };

  const toggleReadingTimer = (paper: LiteratureItem) => {
    if (readingPaperId === paper.id) {
      stopReadingTimer(true);
      return;
    }
    if (readingPaperId) {
      stopReadingTimer(true);
    }
    setReadingPaperId(paper.id);
    setSessionSeconds(0);
    if (paper.status === 'unread') {
      onUpdate(paper.id, { status: 'reading' });
    }
  };

  // Add modal state
  const [showModal, setShowModal] = useState(false);
  const [lookupInput, setLookupInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');

  const [title, setTitle] = useState('');
  const [authors, setAuthors] = useState('');
  const [journal, setJournal] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [doi, setDoi] = useState('');
  const [url, setUrl] = useState('');
  const [pdfPath, setPdfPath] = useState('');
  const [abstract, setAbstract] = useState('');
  const [summary, setSummary] = useState('');
  const [summaryProblem, setSummaryProblem] = useState('');
  const [summaryMethod, setSummaryMethod] = useState('');
  const [summaryConclusion, setSummaryConclusion] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [status, setStatus] = useState<PaperStatus>('unread');
  const [rating, setRating] = useState<number>(3);
  const [citations, setCitations] = useState<number | undefined>(undefined);
  const [copyPdfToLib, setCopyPdfToLib] = useState(true);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (minStars > 0 && (item.rating || 0) < minStars) return false;
      if (!q) return true;
      const stdName = formatPaperStandardName(item).toLowerCase();
      return (
        stdName.includes(q) ||
        item.authors.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        (item.summary || '').toLowerCase().includes(q) ||
        (item.abstract || '').toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
      if (sortBy === 'year') return (b.year || '').localeCompare(a.year || '');
      if (sortBy === 'reading') return (b.readingSeconds || 0) - (a.readingSeconds || 0);
      return b.addedAt.localeCompare(a.addedAt);
    });
  }, [items, search, statusFilter, minStars, sortBy]);

  const totalReadingSecondsAll = useMemo(
    () =>
      items.reduce((sum, item) => sum + (item.readingSeconds || 0), 0) +
      (readingPaperId ? sessionSeconds : 0),
    [items, readingPaperId, sessionSeconds]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const resetForm = () => {
    setLookupInput('');
    setLookupError('');
    setTitle('');
    setAuthors('');
    setJournal('');
    setYear(String(new Date().getFullYear()));
    setDoi('');
    setUrl('');
    setPdfPath('');
    setAbstract('');
    setSummary('');
    setSummaryProblem('');
    setSummaryMethod('');
    setSummaryConclusion('');
    setTagsInput('');
    setStatus('unread');
    setRating(3);
    setCitations(undefined);
  };

  const handleLookupMetadata = async () => {
    if (!lookupInput.trim()) return;
    setLookupLoading(true);
    setLookupError('');
    try {
      const meta = await bridge.lookupPaperMetadata(lookupInput.trim());
      setTitle(meta.title || '');
      setAuthors(meta.authors || '');
      setJournal(meta.journal || '');
      setYear(meta.year || '');
      setDoi(meta.doi || '');
      setUrl(meta.url || '');
      setAbstract(meta.abstract || '');
      setCitations(meta.citations);

      // Automatically generate 3-part Chinese summary according to Default AI!
      if (meta.title) {
        const gen = await bridge.generatePaperSummary({
          title: meta.title,
          journal: meta.journal,
          year: meta.year,
          abstract: meta.abstract,
          defaultAiId,
          defaultAiName,
        });
        setSummary(gen.summary);
        setSummaryProblem(gen.summaryProblem);
        setSummaryMethod(gen.summaryMethod);
        setSummaryConclusion(gen.summaryConclusion);
      }
    } catch (err) {
      setLookupError((err as Error).message || '未能获取到元数据');
    } finally {
      setLookupLoading(false);
    }
  };

  const handlePickPdf = async (forExistingId?: string) => {
    const res = await bridge.pickAndCopyPdf(copyPdfToLib);
    if (!res.canceled && res.filePath) {
      if (forExistingId) {
        onUpdate(forExistingId, { pdfPath: res.filePath });
        showToast('已绑定本地 PDF 文件');
      } else {
        setPdfPath(res.filePath);
      }
    }
  };

  const handleOpenInReader = (paper: LiteratureItem) => {
    if (readingPaperId) stopReadingTimer(true);
    setReaderPaperId(paper.id);
  };

  const handleOpenPdf = async (paper: LiteratureItem) => {
    handleOpenInReader(paper);
  };

  const handleSaveNewPaper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || savingSingle) return;
    setSavingSingle(true);
    try {
      const tags = tagsInput
        .split(/[,，;；]/)
        .map((s) => s.trim())
        .filter(Boolean);

      let finalProblem = summaryProblem.trim();
      let finalMethod = summaryMethod.trim();
      let finalConclusion = summaryConclusion.trim();
      let finalSummary = summary.trim();

      // Auto-generate summary via Default AI if user didn't manually type one
      if (!finalProblem && !finalMethod && !finalConclusion && !finalSummary) {
        const gen = await bridge.generatePaperSummary({
          title: title.trim(),
          journal: journal.trim(),
          year: year.trim(),
          abstract: abstract.trim(),
          defaultAiId,
          defaultAiName,
        });
        finalProblem = gen.summaryProblem;
        finalMethod = gen.summaryMethod;
        finalConclusion = gen.summaryConclusion;
        finalSummary = gen.summary;
        if (!tags.includes(gen.generatedByLabel)) tags.push(gen.generatedByLabel);
      }

      onAdd({
        projectId,
        title: title.trim(),
        authors: authors.trim() || '未知作者',
        journal: journal.trim() || '未注明期刊',
        year: year.trim() || String(new Date().getFullYear()),
        doi: doi.trim() || undefined,
        url: url.trim() || (doi.trim() ? `https://doi.org/${doi.trim()}` : undefined),
        pdfPath: pdfPath || undefined,
        abstract: abstract.trim() || undefined,
        summary: finalSummary || undefined,
        summaryProblem: finalProblem || undefined,
        summaryMethod: finalMethod || undefined,
        summaryConclusion: finalConclusion || undefined,
        tags,
        status,
        rating,
        readingSeconds: 0,
        citations,
        notes: '',
      });
      setShowModal(false);
      resetForm();
    } finally {
      setSavingSingle(false);
    }
  };

  const handleBatchFileImport = async () => {
    if (batchImporting) return;
    setBatchImporting(true);
    setImportProgress(null);
    try {
      const res = await bridge.batchPickAndRecognizePapers({
        copyToLibrary: true,
        defaultAiId,
        defaultAiName,
      });
      if (!res.canceled && res.papers.length > 0) {
        onAddMany(
          res.papers.map((p) => ({
            projectId,
            title: p.title,
            authors: p.authors,
            journal: p.journal,
            year: p.year,
            doi: p.doi,
            url: p.url,
            pdfPath: p.pdfPath,
            abstract: p.abstract,
            summary: p.summary,
            summaryProblem: p.summaryProblem,
            summaryMethod: p.summaryMethod,
            summaryConclusion: p.summaryConclusion,
            tags: p.tags,
            status: 'unread' as PaperStatus,
            rating: 4,
            readingSeconds: 0,
            citations: p.citations,
            notes: '',
          }))
        );
        showToast(
          `成功批量导入 ${res.papers.length} 篇文献（已自动识别期刊名、年份并按 ${defaultAiName} 生成清晰概要）！`
        );
      }
    } catch (err) {
      showToast((err as Error).message || '批量导入失败');
    } finally {
      setBatchImporting(false);
      setImportProgress(null);
    }
  };

  const handleRegenerateSummary = async (paper: LiteratureItem) => {
    setRegeneratingId(paper.id);
    try {
      const gen = await bridge.generatePaperSummary({
        title: paper.title,
        journal: paper.journal,
        year: paper.year,
        abstract: paper.abstract,
        defaultAiId,
        defaultAiName,
      });
      onUpdate(paper.id, {
        summary: gen.summary,
        summaryProblem: gen.summaryProblem,
        summaryMethod: gen.summaryMethod,
        summaryConclusion: gen.summaryConclusion,
      });
      showToast(`已按默认 AI（${defaultAiName}）重新生成清晰三段式概要`);
    } finally {
      setRegeneratingId(null);
    }
  };

  const previewStandardName = formatPaperStandardName({ year, journal, title });

  const handleExportCsv = async () => {
    if (items.length === 0) {
      showToast('当前课题暂无文献可导出');
      return;
    }
    const esc = (v?: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      '规范命名(年份-期刊-文献名)',
      '年份',
      '期刊名',
      '文献名',
      '作者',
      '重要程度(星)',
      '阅读状态',
      '阅读时长(分钟)',
      '研究问题/做了什么',
      '核心方法',
      '主要结论与启发',
      '一句话概要',
      '精读笔记',
      'DOI',
    ];
    const rows = items.map((p) =>
      [
        formatPaperStandardName(p),
        p.year,
        p.journal,
        p.title,
        p.authors,
        p.rating,
        STATUS_META[p.status]?.label || p.status,
        Math.round((p.readingSeconds || 0) / 60),
        p.summaryProblem || '',
        p.summaryMethod || '',
        p.summaryConclusion || '',
        p.summary || '',
        p.notes || '',
        p.doi || '',
      ]
        .map(esc)
        .join(',')
    );
    const csv = [headers.map(esc).join(','), ...rows].join('\r\n');
    const res = await bridge.saveTextExport({
      defaultName: `文献综述总表-${new Date().toISOString().slice(0, 10)}.csv`,
      content: csv,
      ext: 'csv',
    });
    if (!res.canceled && res.filePath) {
      showToast(`文献总表已导出至：${res.filePath}`);
    }
  };

  const handleDropPdfFiles = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingPdf(false);
    const files = Array.from(e.dataTransfer.files || []).filter((f) =>
      /\.(pdf|bib|ris|caj|docx)$/i.test(f.name)
    );
    if (files.length === 0) return;

    const paths = files.map((f) => bridge.getDroppedFilePath(f)).filter(Boolean);
    if (paths.length === 0) return;

    setBatchImporting(true);
    setImportProgress({ current: 1, total: paths.length, label: files[0].name });
    try {
      const res = await bridge.batchRecognizeDroppedPaths({
        filePaths: paths,
        copyToLibrary: true,
        defaultAiId,
        defaultAiName,
      });
      if (res.papers.length > 0) {
        onAddMany(
          res.papers.map((p) => ({
            projectId,
            title: p.title,
            authors: p.authors,
            journal: p.journal,
            year: p.year,
            doi: p.doi,
            url: p.url,
            pdfPath: p.pdfPath,
            abstract: p.abstract,
            summary: p.summary,
            summaryProblem: p.summaryProblem,
            summaryMethod: p.summaryMethod,
            summaryConclusion: p.summaryConclusion,
            tags: p.tags,
            status: 'unread' as PaperStatus,
            rating: 4,
            readingSeconds: 0,
            citations: p.citations,
            notes: '',
          }))
        );
        showToast(
          `已自动识别并导入 ${res.papers.length} 篇文献（期刊名与 ${defaultAiName} 概要已自动生成）！`
        );
      }
    } finally {
      setBatchImporting(false);
      setImportProgress(null);
    }
  };

  return (
    <div
      className="relative space-y-4"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingPdf) setIsDraggingPdf(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingPdf(false);
      }}
      onDrop={handleDropPdfFiles}
    >
      {isDraggingPdf && (
        <div className="pointer-events-none fixed inset-6 z-50 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-brand bg-brand-soft/90 backdrop-blur-sm animate-fade-in">
          <UploadCloud className="h-12 w-12 text-brand" />
          <p className="mt-2 text-base font-bold text-brand">松开鼠标，直接将 PDF 导入当前课题文献库</p>
          <p className="mt-1 text-xs text-muted">若文件名为「年份-期刊-文献名.pdf」将自动智能拆分识别</p>
        </div>
      )}
      {/* Top Toolbar */}
      <div className="rounded-2xl border border-line bg-surface p-4 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[230px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索 年份-期刊-文献名、作者、概要、标签..."
                className="w-full rounded-xl border border-line bg-elevated py-2 pl-9 pr-3 text-xs text-ink outline-none focus:border-brand"
              />
            </div>

            {/* Global "文献概要" toggle */}
            <button
              onClick={() => setShowAllSummaries((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                showAllSummaries
                  ? 'border-brand-border bg-brand-soft text-brand'
                  : 'border-line bg-elevated text-muted hover:text-ink'
              }`}
              title="切换是否在每一行直接显示文献概要"
            >
              <AlignLeft className="h-3.5 w-3.5" />
              <span>文献概要：{showAllSummaries ? '已开启' : '已收起'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden items-center gap-1 rounded-xl bg-subtle px-3 py-2 text-xs text-muted xl:inline-flex">
              <Clock className="h-3.5 w-3.5 text-brand" />
              累计阅读：{formatDuration(totalReadingSecondsAll)}
            </span>
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-1 rounded-xl border border-line bg-elevated px-3 py-2 text-xs font-medium text-ink transition hover:border-brand-border hover:text-brand"
              title="导出当前课题文献总表 (Excel CSV)"
            >
              <Download className="h-3.5 w-3.5 text-brand" />
              导出表格
            </button>
            <button
              onClick={() => {
                resetForm();
                setShowModal(true);
              }}
              className="flex items-center gap-1 rounded-xl border border-brand-border bg-brand-soft px-3 py-2 text-xs font-semibold text-brand transition hover:bg-brand hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              DOI / 手动录入
            </button>
            <button
              onClick={handleBatchFileImport}
              disabled={batchImporting}
              className="flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-hover disabled:opacity-60"
              title="可同时框选多篇 PDF 或 .bib / .ris 文件，自动识别期刊名并生成文献概要"
            >
              {batchImporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UploadCloud className="h-4 w-4" />
              )}
              批量导入文件（多选 PDF）
            </button>
          </div>
        </div>

        {/* Second Filter & Sort Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-xl bg-subtle p-1">
              {(['all', 'unread', 'reading', 'read', 'key'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    statusFilter === st
                      ? 'bg-surface text-brand shadow-sm'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {st === 'all' ? `全部 (${items.length})` : STATUS_META[st].label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-subtle p-1 text-xs">
              <span className="px-1.5 text-[11px] text-muted">重要度：</span>
              {[
                { val: 0, label: '不限' },
                { val: 4, label: '4星+' },
                { val: 5, label: '5星核心' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  onClick={() => setMinStars(opt.val)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                    minStars === opt.val
                      ? 'bg-surface text-warm shadow-sm'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">排序：</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-xl border border-line bg-elevated px-2.5 py-1 text-xs text-ink outline-none focus:border-brand"
            >
              <option value="recent">最新导入</option>
              <option value="rating">重要程度（星级高优先）</option>
              <option value="reading">阅读时长（长到短）</option>
              <option value="year">发表年份（新到旧）</option>
            </select>
          </div>
        </div>
      </div>

      {/* Live Batch Import & Auto-Recognition Progress Bar */}
      {batchImporting && (
        <div className="rounded-2xl border border-brand-border bg-brand-soft/80 p-3.5 text-xs text-ink space-y-2 animate-fade-in">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-semibold text-brand">
              <Loader2 className="h-4 w-4 animate-spin" />
              正在批量识别期刊名、年份，并按默认 AI（{defaultAiName}）自动生成中文概要...
            </span>
            {importProgress && (
              <span className="font-mono font-bold text-brand">
                {importProgress.current} / {importProgress.total}
              </span>
            )}
          </div>
          {importProgress && (
            <>
              <p className="truncate text-[11px] text-muted">当前文件：{importProgress.label}</p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full rounded-full bg-brand transition-all duration-300"
                  style={{
                    width: `${Math.round((importProgress.current / Math.max(1, importProgress.total)) * 100)}%`,
                  }}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* Live Reading Status Banner */}
      {readingPaperId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-brand-border bg-brand-soft/75 px-4 py-2.5 text-xs text-ink">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-brand" />
            <span className="font-semibold text-brand">正在记录阅读时长：</span>
            <span className="max-w-lg truncate">
              {formatPaperStandardName(
                items.find((i) => i.id === readingPaperId) || { title: '' }
              )}
            </span>
          </div>
          <button
            onClick={() => stopReadingTimer(true)}
            className="flex items-center gap-1 rounded-xl bg-brand px-3 py-1 text-xs font-medium text-white hover:bg-brand-hover"
          >
            <Pause className="h-3 w-3" /> 结束并保存时长
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="rounded-xl border border-warm/40 bg-warm-soft px-4 py-2 text-xs text-warm">
          {toastMsg}
        </div>
      )}

      {/* Row-by-Row Literature List */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-surface/60 py-14 text-center">
          <BookOpen className="h-10 w-10 text-brand/50" />
          <p className="mt-3 text-sm font-medium text-ink">暂无匹配的文献记录</p>
          <p className="mt-1 text-xs text-muted">
            点击右上角「导入文献」按 年份-期刊名-文献名 规范入库，或从「每日文献推送」一键收录
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((paper, index) => {
            const stdName = formatPaperStandardName(paper);
            const isTimingThis = readingPaperId === paper.id;
            const liveTotalSecs = (paper.readingSeconds || 0) + (isTimingThis ? sessionSeconds : 0);
            const summaryVisible =
              rowSummaryOpen[paper.id] !== undefined ? rowSummaryOpen[paper.id] : showAllSummaries;
            const isNoteExpanded = expandedNoteId === paper.id;
            const summaryDisplay = paper.summary?.trim() || paper.abstract?.trim() || '';

            return (
              <div
                key={paper.id}
                className={`rounded-2xl border bg-surface transition ${
                  isTimingThis
                    ? 'border-brand shadow-soft ring-1 ring-brand/30'
                    : 'border-line shadow-card hover:border-brand-border'
                }`}
              >
                {/* Main Single Row */}
                <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Index + Status + Standardized Name + Authors */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex h-5 min-w-[20px] items-center justify-center rounded-md bg-subtle px-1.5 font-mono text-[11px] font-semibold text-muted">
                        {index + 1}
                      </span>

                      <select
                        value={paper.status}
                        onChange={(e) =>
                          onUpdate(paper.id, { status: e.target.value as PaperStatus })
                        }
                        className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-medium outline-none ${
                          STATUS_META[paper.status].badgeClass
                        }`}
                      >
                        {Object.entries(STATUS_META).map(([k, v]) => (
                          <option key={k} value={k} className="bg-surface text-ink">
                            {v.label}
                          </option>
                        ))}
                      </select>

                      {paper.pdfPath && (
                        <button
                          onClick={() => handleOpenInReader(paper)}
                          className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-medium text-brand transition hover:bg-brand hover:text-white"
                          title="在 Kairos 内置标注阅读器中打开并自动计算阅读时长"
                        >
                          <FileText className="h-3 w-3" /> 内置阅读器
                        </button>
                      )}

                      {paper.annotations && paper.annotations.length > 0 && (
                        <span className="rounded-full bg-warm-soft px-2 py-0.5 text-[10px] font-medium text-warm">
                          {paper.annotations.length} 处标注
                        </span>
                      )}

                      {paper.citations !== undefined && paper.citations > 0 && (
                        <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] text-muted">
                          被引 {paper.citations}
                        </span>
                      )}

                      {paper.tags.slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="rounded-md bg-subtle/80 px-1.5 py-0.5 text-[10px] text-muted"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>

                    {/* Standardized Title: 年份-期刊名-文献名 (Click opens Built-in Reader!) */}
                    <div className="flex items-start gap-2">
                      <button
                        onClick={() => handleOpenInReader(paper)}
                        className="text-left text-sm font-bold leading-snug text-ink hover:text-brand"
                        title="点击进入内置标注阅读器（打开自动计时、关闭自动结算）"
                      >
                        {stdName}
                      </button>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(stdName);
                          setCopiedId(paper.id);
                          setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="mt-0.5 shrink-0 rounded-md p-1 text-muted hover:bg-subtle hover:text-brand"
                        title="复制标准命名（年份-期刊名-文献名）"
                      >
                        {copiedId === paper.id ? (
                          <Check className="h-3.5 w-3.5 text-brand" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    <p className="truncate text-xs text-muted">
                      {paper.authors}
                      {paper.doi ? ` · DOI: ${paper.doi}` : ''}
                    </p>
                  </div>

                  {/* Right: Importance Stars + Reading Duration Timer + Action Buttons */}
                  <div className="flex flex-wrap items-center gap-3 lg:shrink-0">
                    {/* Importance Rating Stars */}
                    <div
                      className="flex flex-col items-start rounded-xl border border-line/80 bg-elevated px-2.5 py-1.5"
                      title="点击星星评定文献重要程度"
                    >
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            onClick={() => onUpdate(paper.id, { rating: star })}
                            className="p-0.5 transition hover:scale-110"
                            title={`重要程度：${star}星（${IMPORTANCE_LABEL[star]}）`}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                star <= (paper.rating || 0)
                                  ? 'fill-warm text-warm'
                                  : 'text-muted/35 hover:text-warm/70'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <span className="mt-0.5 text-[10px] font-medium text-muted">
                        重要度：{IMPORTANCE_LABEL[paper.rating] || '未评级'}
                      </span>
                    </div>

                    {/* Reading Duration + Built-in Annotator Reader Launch Button */}
                    <div className="flex items-center gap-2 rounded-xl border border-line/80 bg-elevated px-2.5 py-1.5">
                      <div className="flex flex-col">
                        <span className="flex items-center gap-1 font-mono text-xs font-bold text-ink">
                          <Clock className="h-3.5 w-3.5 text-brand" />
                          {formatDuration(liveTotalSecs, isTimingThis)}
                        </span>
                        <span className="text-[10px] text-muted">阅读时长（自动统计）</span>
                      </div>
                      <button
                        onClick={() => handleOpenInReader(paper)}
                        className="flex items-center gap-1 rounded-lg bg-brand px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:bg-brand-hover"
                        title="打开内置阅读器进行荧光标注、画下划线与批注，并按开合时间自动计算阅读时长"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        阅读标注
                      </button>
                    </div>

                    {/* Row Quick Actions */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() =>
                          setRowSummaryOpen((prev) => ({
                            ...prev,
                            [paper.id]: !summaryVisible,
                          }))
                        }
                        className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                          summaryVisible
                            ? 'border-brand-border bg-brand-soft/70 text-brand'
                            : 'border-line bg-elevated text-muted hover:text-ink'
                        }`}
                        title="展开/收起文献概要"
                      >
                        <AlignLeft className="h-3.5 w-3.5" />
                        概要
                      </button>

                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(formatGbt7714Citation(paper));
                          showToast('已复制 GB/T 7714 标准参考文献引用格式！');
                        }}
                        className="flex items-center gap-1 rounded-xl border border-line bg-elevated px-2.5 py-1.5 text-xs font-medium text-muted hover:border-brand-border hover:text-brand"
                        title="一键复制 GB/T 7714 参考文献格式"
                      >
                        <Quote className="h-3.5 w-3.5" />
                        引用
                      </button>

                      <button
                        onClick={() => onAskAiAboutPaper(paper)}
                        className="flex items-center gap-1 rounded-xl bg-brand-soft px-2.5 py-1.5 text-xs font-medium text-brand transition hover:bg-brand hover:text-white"
                        title="复制文献提示词并跳转到 AI 解读"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        AI 精读
                      </button>

                      <button
                        onClick={() => setExpandedNoteId(isNoteExpanded ? null : paper.id)}
                        className="flex items-center gap-1 rounded-xl border border-line bg-elevated px-2.5 py-1.5 text-xs font-medium text-ink hover:border-brand-border hover:text-brand"
                        title="展开精读笔记、PDF 绑定与信息编辑"
                      >
                        笔记
                        {isNoteExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {confirmDeleteId === paper.id ? (
                        <div className="flex items-center gap-1 rounded-xl bg-rose-50 px-2 py-1">
                          <button
                            onClick={() => {
                              if (readingPaperId === paper.id) stopReadingTimer(false);
                              onDelete(paper.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-lg bg-rose-500 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-600"
                          >
                            确认
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1 text-[11px] text-muted hover:text-ink"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(paper.id)}
                          className="rounded-xl p-1.5 text-muted hover:bg-rose-50 hover:text-rose-500"
                          title="删除文献"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Structured Clear Literature Summary Card */}
                {summaryVisible && (
                  <div className="border-t border-line/70 bg-subtle/45 px-4 py-3.5 text-ink">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
                        <AlignLeft className="h-3 w-3" />
                        文献核心概要
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleRegenerateSummary(paper)}
                          disabled={regeneratingId === paper.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-brand-border bg-surface px-2.5 py-1 text-[11px] font-medium text-brand transition hover:bg-brand hover:text-white disabled:opacity-50"
                          title={`按当前默认 AI（${defaultAiName}）自动识别并生成三段式中文概要`}
                        >
                          {regeneratingId === paper.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Wand2 className="h-3 w-3" />
                          )}
                          自动生成概要 ({defaultAiName})
                        </button>
                        <button
                          onClick={() => onAskAiSummarizePaper(paper)}
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-muted transition hover:border-brand-border hover:text-brand"
                          title={`打开 ${defaultAiName} 深度追问这篇文献`}
                        >
                          <Sparkles className="h-3 w-3" />
                          去 {defaultAiName} 追问
                        </button>
                        {!isNoteExpanded && (
                          <button
                            onClick={() => setExpandedNoteId(paper.id)}
                            className="rounded-lg px-2 py-1 text-[11px] font-medium text-muted hover:bg-surface hover:text-brand"
                          >
                            编辑概要
                          </button>
                        )}
                      </div>
                    </div>

                    {paper.summaryProblem || paper.summaryMethod || paper.summaryConclusion ? (
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                        {paper.summaryProblem && (
                          <div className="rounded-xl border border-line/70 bg-surface/90 p-2.5">
                            <p className="text-[11px] font-bold text-brand">① 研究问题 / 做了什么</p>
                            <p className="mt-1 text-[13px] leading-relaxed text-ink">
                              {paper.summaryProblem}
                            </p>
                          </div>
                        )}
                        {paper.summaryMethod && (
                          <div className="rounded-xl border border-line/70 bg-surface/90 p-2.5">
                            <p className="text-[11px] font-bold text-sky-600">② 核心方法 / 怎么做的</p>
                            <p className="mt-1 text-[13px] leading-relaxed text-ink">
                              {paper.summaryMethod}
                            </p>
                          </div>
                        )}
                        {paper.summaryConclusion && (
                          <div className="rounded-xl border border-line/70 bg-surface/90 p-2.5">
                            <p className="text-[11px] font-bold text-warm">③ 主要结论与启发</p>
                            <p className="mt-1 text-[13px] leading-relaxed text-ink">
                              {paper.summaryConclusion}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : paper.summary?.trim() ? (
                      <div className="rounded-xl border border-line/70 bg-surface/90 px-3.5 py-2.5 text-[13px] leading-relaxed text-ink">
                        {paper.summary}
                      </div>
                    ) : summaryDisplay ? (
                      <div className="rounded-xl border border-line/70 bg-surface/90 px-3.5 py-2.5 space-y-1">
                        <p className="text-[11px] font-medium text-muted">
                          原文摘要（点击右上角「用 AI 提炼清晰概要」或「编辑概要」可转为三段式中文概要）：
                        </p>
                        <p className="text-[13px] leading-relaxed text-ink/90 line-clamp-4">
                          {summaryDisplay}
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-line bg-surface/70 px-3.5 py-2.5 text-xs text-muted">
                        暂未填写文献概要，点击右上角「编辑概要」填上“研究问题 / 核心方法 / 主要结论”，以后扫一眼就能记住这篇文献讲了什么。
                      </div>
                    )}
                  </div>
                )}

                {/* Expanded Notes & Metadata Editor Drawer */}
                {isNoteExpanded && (
                  <div className="border-t border-line bg-elevated/70 p-5 space-y-4 rounded-b-2xl animate-fade-in">
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                      {/* Left: Editable Metadata, Summary, PDF & Reading Minutes */}
                      <div className="lg:col-span-5 space-y-3">
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-muted">年份</label>
                            <input
                              value={paper.year}
                              onChange={(e) => onUpdate(paper.id, { year: e.target.value })}
                              className="w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-brand"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="mb-1 block text-[11px] font-medium text-muted">期刊名</label>
                            <input
                              value={paper.journal}
                              onChange={(e) => onUpdate(paper.id, { journal: e.target.value })}
                              className="w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-brand"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-muted">文献名</label>
                          <input
                            value={paper.title}
                            onChange={(e) => onUpdate(paper.id, { title: e.target.value })}
                            className="w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-brand"
                          />
                        </div>

                        <div className="space-y-2 rounded-2xl border border-line bg-surface p-3">
                          <p className="text-xs font-bold text-brand">
                            清晰文献概要（填完后行内卡片三栏清晰呈现）
                          </p>
                          <div>
                            <label className="mb-0.5 block text-[11px] font-medium text-muted">
                              ① 研究问题 / 做了什么
                            </label>
                            <textarea
                              rows={2}
                              value={paper.summaryProblem || ''}
                              onChange={(e) => onUpdate(paper.id, { summaryProblem: e.target.value })}
                              placeholder="这篇文献针对什么痛点或科学问题展开研究？"
                              className="w-full rounded-xl border border-line bg-elevated p-2 text-xs leading-relaxed text-ink outline-none focus:border-brand"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[11px] font-medium text-muted">
                              ② 核心方法 / 怎么做的
                            </label>
                            <textarea
                              rows={2}
                              value={paper.summaryMethod || ''}
                              onChange={(e) => onUpdate(paper.id, { summaryMethod: e.target.value })}
                              placeholder="采用了什么关键实验手段、模型、材料或表征方法？"
                              className="w-full rounded-xl border border-line bg-elevated p-2 text-xs leading-relaxed text-ink outline-none focus:border-brand"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[11px] font-medium text-muted">
                              ③ 主要结论与可借鉴启发
                            </label>
                            <textarea
                              rows={2}
                              value={paper.summaryConclusion || ''}
                              onChange={(e) => onUpdate(paper.id, { summaryConclusion: e.target.value })}
                              placeholder="得出了什么核心结论？对你的课题有什么启发？"
                              className="w-full rounded-xl border border-line bg-elevated p-2 text-xs leading-relaxed text-ink outline-none focus:border-brand"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[11px] font-medium text-muted">
                              或：一句话简明总概（备选）
                            </label>
                            <input
                              value={paper.summary || ''}
                              onChange={(e) => onUpdate(paper.id, { summary: e.target.value })}
                              placeholder="如果只需一句话总结，填在这里即可"
                              className="w-full rounded-xl border border-line bg-elevated px-2.5 py-1.5 text-xs text-ink outline-none focus:border-brand"
                            />
                          </div>
                        </div>

                        {/* Manual reading duration correction & PDF actions */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs">
                            <Clock className="h-3.5 w-3.5 text-brand" />
                            <span className="text-muted">手动修正(分钟):</span>
                            <input
                              type="number"
                              min={0}
                              value={Math.floor((paper.readingSeconds || 0) / 60)}
                              onChange={(e) => {
                                const mins = Math.max(0, parseInt(e.target.value || '0', 10) || 0);
                                onUpdate(paper.id, { readingSeconds: mins * 60 });
                              }}
                              className="w-14 bg-transparent font-mono font-semibold text-ink outline-none"
                            />
                          </div>

                          <button
                            onClick={() => handlePickPdf(paper.id)}
                            className="flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-brand-border hover:text-brand"
                          >
                            <FolderOpen className="h-3.5 w-3.5 text-brand" />
                            {paper.pdfPath ? '更换本地 PDF' : '绑定本地 PDF'}
                          </button>

                          {paper.url && (
                            <button
                              onClick={() => bridge.openExternal(paper.url!)}
                              className="flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:border-brand-border hover:text-brand"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              打开原文
                            </button>
                          )}

                          <button
                            onClick={() => {
                              navigator.clipboard?.writeText(formatBibtexCitation(paper));
                              showToast('已复制 BibTeX 引用代码！');
                            }}
                            className="flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:border-brand-border hover:text-brand"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            复制 BibTeX
                          </button>
                        </div>

                        {/* Tags editor */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Tag className="h-3.5 w-3.5 text-muted" />
                          {paper.tags.map((t) => (
                            <span
                              key={t}
                              className="flex items-center gap-1 rounded-lg bg-surface border border-line px-2 py-0.5 text-xs text-ink"
                            >
                              {t}
                              <button
                                onClick={() =>
                                  onUpdate(paper.id, {
                                    tags: paper.tags.filter((x) => x !== t),
                                  })
                                }
                                className="text-muted hover:text-rose-500"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                          <input
                            placeholder="+ 回车加标签"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const val = e.currentTarget.value.trim();
                                if (val && !paper.tags.includes(val)) {
                                  onUpdate(paper.id, { tags: [...paper.tags, val] });
                                }
                                e.currentTarget.value = '';
                              }
                            }}
                            className="w-28 rounded-lg border border-dashed border-line bg-transparent px-2 py-0.5 text-xs text-ink outline-none focus:border-brand"
                          />
                        </div>
                      </div>

                      {/* Right: Reading Notes & Abstract */}
                      <div className="lg:col-span-7 space-y-3">
                        {paper.abstract && (
                          <div className="rounded-xl border border-line/70 bg-surface p-3">
                            <p className="text-[11px] font-semibold text-muted">原文摘要 Abstract</p>
                            <p className="mt-1 max-h-24 overflow-y-auto text-xs leading-relaxed text-ink/85">
                              {paper.abstract}
                            </p>
                          </div>
                        )}
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-ink">
                            精读笔记与实验启发（实时自动保存）
                          </label>
                          <textarea
                            rows={6}
                            value={paper.notes}
                            onChange={(e) => onUpdate(paper.id, { notes: e.target.value })}
                            placeholder="记录创新点、关键图表结论、可借鉴方法或不足之处..."
                            className="w-full rounded-xl border border-line bg-surface p-3 text-xs leading-relaxed text-ink outline-none focus:border-brand"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Import Literature Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-line bg-surface p-6 shadow-2xl animate-fade-in">
            <h3 className="text-lg font-bold text-ink">导入课题文献</h3>
            <p className="mt-0.5 text-xs text-muted">
              入库后将自动统一命名为：<span className="font-semibold text-brand">{previewStandardName}</span>
            </p>

            {/* Auto-lookup bar */}
            <div className="mt-4 rounded-2xl border border-brand-border bg-brand-soft/45 p-3.5">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-brand">
                <Wand2 className="h-3.5 w-3.5" />
                DOI / 论文标题智能抓取（自动填年份、期刊、标题与摘要）
              </label>
              <div className="flex gap-2">
                <input
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleLookupMetadata();
                    }
                  }}
                  placeholder="粘贴 DOI（如 10.1038/...）或完整英文标题..."
                  className="flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                />
                <button
                  type="button"
                  onClick={handleLookupMetadata}
                  disabled={lookupLoading}
                  className="flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  {lookupLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                  自动填充
                </button>
              </div>
              {lookupError && <p className="mt-1.5 text-xs text-rose-500">{lookupError}</p>}
            </div>

            <form onSubmit={handleSaveNewPaper} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">年份 *</label>
                  <input
                    required
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder="2026"
                    className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-ink">期刊名 *</label>
                  <input
                    required
                    value={journal}
                    onChange={(e) => setJournal(e.target.value)}
                    placeholder="如：Nature Energy / Advanced Materials"
                    className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink">文献名 *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="输入论文标题"
                  className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">作者</label>
                  <input
                    value={authors}
                    onChange={(e) => setAuthors(e.target.value)}
                    placeholder="如：Zhang Wei, Li Ming..."
                    className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">重要程度评星</label>
                  <div className="flex items-center gap-2 rounded-xl border border-line bg-elevated px-3 py-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        onClick={() => setRating(star)}
                        className="p-0.5"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            star <= rating ? 'fill-warm text-warm' : 'text-muted/35'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs text-muted">{IMPORTANCE_LABEL[rating]}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-line bg-elevated/60 p-3.5">
                <p className="text-xs font-bold text-ink">清晰文献概要（可选，方便日后一眼看懂这篇文献讲了什么）</p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-brand">① 研究问题 / 做了什么</label>
                    <textarea
                      rows={2}
                      value={summaryProblem}
                      onChange={(e) => setSummaryProblem(e.target.value)}
                      placeholder="解决什么核心问题？"
                      className="w-full rounded-xl border border-line bg-surface p-2 text-xs text-ink outline-none focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-sky-600">② 核心方法</label>
                    <textarea
                      rows={2}
                      value={summaryMethod}
                      onChange={(e) => setSummaryMethod(e.target.value)}
                      placeholder="怎么设计实验/算法的？"
                      className="w-full rounded-xl border border-line bg-surface p-2 text-xs text-ink outline-none focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-warm">③ 主要结论与启发</label>
                    <textarea
                      rows={2}
                      value={summaryConclusion}
                      onChange={(e) => setSummaryConclusion(e.target.value)}
                      placeholder="核心结论与可借鉴点..."
                      className="w-full rounded-xl border border-line bg-surface p-2 text-xs text-ink outline-none focus:border-brand"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">阅读状态</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PaperStatus)}
                    className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  >
                    {Object.entries(STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">DOI（可选）</label>
                  <input
                    value={doi}
                    onChange={(e) => setDoi(e.target.value)}
                    placeholder="10.xxxx/..."
                    className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">标签（逗号分隔）</label>
                  <input
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="综述, 核心方法"
                    className="w-full rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink">绑定本地 PDF 文件（可选）</label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePickPdf()}
                    className="flex items-center gap-1.5 rounded-xl border border-line bg-elevated px-3 py-2 text-xs font-medium text-ink hover:border-brand-border"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-brand" />
                    选择本地 PDF
                  </button>
                  <label className="flex items-center gap-1.5 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={copyPdfToLib}
                      onChange={(e) => setCopyPdfToLib(e.target.checked)}
                      className="accent-[var(--accent-primary)]"
                    />
                    复制到工作台本地库（防原文件移动失效）
                  </label>
                </div>
                {pdfPath && (
                  <p className="mt-1 truncate text-[11px] text-brand">已选择：{pdfPath}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink">原文摘要（可选，DOI 抓取会自动填入）</label>
                <textarea
                  rows={2}
                  value={abstract}
                  onChange={(e) => setAbstract(e.target.value)}
                  placeholder="英文或中文原文摘要..."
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
                  disabled={savingSingle}
                  className="flex items-center gap-1.5 rounded-xl bg-brand px-5 py-2 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-60"
                >
                  {savingSingle && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {savingSingle ? `正在生成 ${defaultAiName} 概要...` : '按规范命名导入（自动生成概要）'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dedicated Built-in PDF Reader & Annotator (Tracks Open-to-Close Reading Duration Automatically) */}
      {readerPaperId &&
        (() => {
          const activePaper = items.find((p) => p.id === readerPaperId);
          if (!activePaper) return null;
          return (
            <PdfReaderModal
              paper={activePaper}
              defaultAiName={defaultAiName}
              onClose={() => setReaderPaperId(null)}
              onUpdatePaper={(patch) => onUpdate(activePaper.id, patch)}
              onFlushReadingSeconds={(addedSeconds) => {
                const latest = itemsRef.current.find((p) => p.id === activePaper.id);
                if (latest && addedSeconds > 0) {
                  onUpdate(activePaper.id, {
                    readingSeconds: (latest.readingSeconds || 0) + addedSeconds,
                  });
                }
              }}
              onPickPdfForPaper={async () => {
                await handlePickPdf(activePaper.id);
              }}
              onAskAiAboutPaper={() => onAskAiAboutPaper(activePaper)}
            />
          );
        })()}
    </div>
  );
};
