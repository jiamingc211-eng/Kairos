import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  ExternalLink,
  FolderOpen,
  Highlighter,
  Loader2,
  MessageSquarePlus,
  Minus,
  MousePointer,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Underline,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { LiteratureItem, PdfAnnotation } from '../../types/models';
import { bridge } from '../../lib/bridge';
import { formatPaperStandardName } from './LiteratureTab';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type AnnotTool = 'pan' | 'highlight' | 'underline' | 'pen' | 'note' | 'eraser';

const ANNOT_COLORS = [
  { hex: '#F59E0B', label: '琥珀黄' },
  { hex: '#10B981', label: '翡翠绿' },
  { hex: '#3B82F6', label: '科技蓝' },
  { hex: '#F43F5E', label: '珊瑚红' },
];

function formatLiveClock(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatTotalMinutes(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  if (s < 60) return `${s} 秒`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}小时 ${m}分` : `${m} 分钟`;
}

interface PdfPageViewProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  tool: AnnotTool;
  activeColor: string;
  annotations: PdfAnnotation[];
  onAddAnnotation: (annot: PdfAnnotation) => void;
  onUpdateAnnotation: (id: string, patch: Partial<PdfAnnotation>) => void;
  onDeleteAnnotation: (id: string) => void;
  onPageVisible: (page: number) => void;
}

const PdfPageView: React.FC<PdfPageViewProps> = ({
  pdfDoc,
  pageNumber,
  scale,
  tool,
  activeColor,
  annotations,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onPageVisible,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isVisible, setIsVisible] = useState(pageNumber <= 3);
  const [pageSize, setPageSize] = useState<{ w: number; h: number }>({
    w: Math.round(612 * scale),
    h: Math.round(792 * scale),
  });

  // Draft drawing state
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const [penPoints, setPenPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);

  // Lazy visibility observer for smooth multi-page scrolling
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            if (entry.intersectionRatio >= 0.35) {
              onPageVisible(pageNumber);
            }
          }
        }
      },
      { rootMargin: '700px 0px', threshold: [0.05, 0.4] }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [pageNumber, onPageVisible]);

  // Render PDF page onto high-DPI canvas
  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    pdfDoc.getPage(pageNumber).then((page) => {
      if (cancelled) return;
      const viewport = page.getViewport({ scale });
      setPageSize({ w: Math.round(viewport.width), h: Math.round(viewport.height) });

      if (!isVisible || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1.5, 2.2);
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.round(viewport.width)}px`;
      canvas.style.height = `${Math.round(viewport.height)}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      renderTask = page.render({
        canvasContext: ctx,
        canvas,
        viewport,
      });
      renderTask.promise.catch(() => {});
    });

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, scale, isVisible]);

  const toNormalized = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === 'pan' || tool === 'eraser') return;
    if (e.button !== 0) return;
    const pt = toNormalized(e);

    if (tool === 'note') {
      const id = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      onAddAnnotation({
        id,
        page: pageNumber,
        kind: 'note',
        color: activeColor,
        rect: { x: pt.x, y: pt.y, w: 0, h: 0 },
        text: '',
        createdAt: new Date().toISOString(),
      });
      setActiveNoteId(id);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setDragStart(pt);
    setDragCurrent(pt);
    if (tool === 'pen') {
      setPenPoints([pt]);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragStart) return;
    const pt = toNormalized(e);
    setDragCurrent(pt);
    if (tool === 'pen') {
      setPenPoints((prev) => [...prev, pt]);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragStart || !dragCurrent) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const now = new Date().toISOString();
    const id = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (tool === 'highlight') {
      const x = Math.min(dragStart.x, dragCurrent.x);
      const y = Math.min(dragStart.y, dragCurrent.y);
      const w = Math.abs(dragCurrent.x - dragStart.x);
      const h = Math.max(0.014, Math.abs(dragCurrent.y - dragStart.y));
      if (w > 0.008) {
        onAddAnnotation({
          id,
          page: pageNumber,
          kind: 'highlight',
          color: activeColor,
          rect: { x, y, w, h },
          createdAt: now,
        });
      }
    } else if (tool === 'underline') {
      const dx = Math.abs(dragCurrent.x - dragStart.x);
      const dy = Math.abs(dragCurrent.y - dragStart.y);
      // Auto-snap horizontally when dragging under a line of text!
      const snappedY2 = dy < 0.025 ? dragStart.y : dragCurrent.y;
      if (dx > 0.01 || dy > 0.01) {
        onAddAnnotation({
          id,
          page: pageNumber,
          kind: 'underline',
          color: activeColor,
          line: { x1: dragStart.x, y1: dragStart.y, x2: dragCurrent.x, y2: snappedY2 },
          createdAt: now,
        });
      }
    } else if (tool === 'pen' && penPoints.length >= 2) {
      onAddAnnotation({
        id,
        page: pageNumber,
        kind: 'pen',
        color: activeColor,
        points: penPoints,
        createdAt: now,
      });
    }

    setDragStart(null);
    setDragCurrent(null);
    setPenPoints([]);
  };

  const cursorClass =
    tool === 'pan'
      ? 'cursor-default'
      : tool === 'eraser'
      ? 'cursor-pointer'
      : 'cursor-crosshair';

  const activeNote = annotations.find((a) => a.id === activeNoteId && a.kind === 'note');

  return (
    <div
      ref={containerRef}
      id={`pdf-page-${pageNumber}`}
      style={{ width: pageSize.w, height: pageSize.h }}
      className="relative mx-auto select-none overflow-visible rounded-lg bg-white shadow-lg ring-1 ring-black/10"
    >
      <canvas ref={canvasRef} className="block rounded-lg" />

      {/* Interactive SVG Vector Annotation Overlay */}
      <svg
        viewBox={`0 0 ${pageSize.w} ${pageSize.h}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`absolute inset-0 h-full w-full ${cursorClass} ${
          tool === 'pan' ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        {/* Persisted Annotations */}
        {annotations.map((ann) => {
          const erasableProps =
            tool === 'eraser'
              ? {
                  onClick: (ev: React.MouseEvent) => {
                    ev.stopPropagation();
                    onDeleteAnnotation(ann.id);
                  },
                  className: 'cursor-pointer hover:opacity-50 transition-opacity',
                }
              : {};

          if (ann.kind === 'highlight' && ann.rect) {
            return (
              <rect
                key={ann.id}
                x={ann.rect.x * pageSize.w}
                y={ann.rect.y * pageSize.h}
                width={ann.rect.w * pageSize.w}
                height={ann.rect.h * pageSize.h}
                rx={3}
                fill={ann.color}
                fillOpacity={0.34}
                style={{ mixBlendMode: 'multiply' }}
                {...erasableProps}
              />
            );
          }

          if (ann.kind === 'underline' && ann.line) {
            return (
              <line
                key={ann.id}
                x1={ann.line.x1 * pageSize.w}
                y1={ann.line.y1 * pageSize.h}
                x2={ann.line.x2 * pageSize.w}
                y2={ann.line.y2 * pageSize.h}
                stroke={ann.color}
                strokeWidth={Math.max(2.4, 2.5 * scale)}
                strokeLinecap="round"
                {...erasableProps}
              />
            );
          }

          if (ann.kind === 'pen' && ann.points && ann.points.length >= 2) {
            const pathD = ann.points
              .map(
                (pt, idx) =>
                  `${idx === 0 ? 'M' : 'L'} ${(pt.x * pageSize.w).toFixed(1)} ${(
                    pt.y * pageSize.h
                  ).toFixed(1)}`
              )
              .join(' ');
            return (
              <path
                key={ann.id}
                d={pathD}
                fill="none"
                stroke={ann.color}
                strokeWidth={Math.max(2.2, 2.2 * scale)}
                strokeLinecap="round"
                strokeLinejoin="round"
                {...erasableProps}
              />
            );
          }
          return null;
        })}

        {/* Live Drawing Preview */}
        {dragStart && dragCurrent && tool === 'highlight' && (
          <rect
            x={Math.min(dragStart.x, dragCurrent.x) * pageSize.w}
            y={Math.min(dragStart.y, dragCurrent.y) * pageSize.h}
            width={Math.abs(dragCurrent.x - dragStart.x) * pageSize.w}
            height={Math.max(0.014, Math.abs(dragCurrent.y - dragStart.y)) * pageSize.h}
            rx={3}
            fill={activeColor}
            fillOpacity={0.34}
          />
        )}

        {dragStart && dragCurrent && tool === 'underline' && (
          <line
            x1={dragStart.x * pageSize.w}
            y1={dragStart.y * pageSize.h}
            x2={dragCurrent.x * pageSize.w}
            y2={
              (Math.abs(dragCurrent.y - dragStart.y) < 0.025 ? dragStart.y : dragCurrent.y) *
              pageSize.h
            }
            stroke={activeColor}
            strokeWidth={Math.max(2.4, 2.5 * scale)}
            strokeLinecap="round"
          />
        )}

        {tool === 'pen' && penPoints.length >= 2 && (
          <path
            d={penPoints
              .map(
                (pt, idx) =>
                  `${idx === 0 ? 'M' : 'L'} ${(pt.x * pageSize.w).toFixed(1)} ${(
                    pt.y * pageSize.h
                  ).toFixed(1)}`
              )
              .join(' ')}
            fill="none"
            stroke={activeColor}
            strokeWidth={Math.max(2.2, 2.2 * scale)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>

      {/* Sticky Note Pins Layer (Always clickable even in Pan mode!) */}
      {annotations
        .filter((a) => a.kind === 'note' && a.rect)
        .map((note, idx) => (
          <button
            key={note.id}
            type="button"
            onClick={(ev) => {
              ev.stopPropagation();
              if (tool === 'eraser') {
                onDeleteAnnotation(note.id);
              } else {
                setActiveNoteId(activeNoteId === note.id ? null : note.id);
              }
            }}
            style={{
              left: `${(note.rect!.x * 100).toFixed(2)}%`,
              top: `${(note.rect!.y * 100).toFixed(2)}%`,
              backgroundColor: note.color,
            }}
            className="absolute z-20 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-md ring-2 ring-white transition hover:scale-110"
            title={note.text || '点击编辑批注'}
          >
            {idx + 1}
          </button>
        ))}

      {/* Active Sticky Note Popover Editor */}
      {activeNote && activeNote.rect && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${Math.min(72, Math.max(4, activeNote.rect.x * 100))}%`,
            top: `${Math.min(82, activeNote.rect.y * 100 + 2)}%`,
          }}
          className="absolute z-30 w-64 rounded-2xl border border-line bg-surface p-3 shadow-2xl animate-fade-in"
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-ink">定点文字批注</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  onDeleteAnnotation(activeNote.id);
                  setActiveNoteId(null);
                }}
                className="rounded p-1 text-muted hover:text-rose-500"
                title="删除该批注"
              >
                <Trash2 className="h-3 w-3" />
              </button>
              <button
                onClick={() => setActiveNoteId(null)}
                className="rounded px-1.5 py-0.5 text-[11px] font-medium text-brand hover:bg-brand-soft"
              >
                完成
              </button>
            </div>
          </div>
          <textarea
            autoFocus
            rows={3}
            value={activeNote.text || ''}
            onChange={(e) => onUpdateAnnotation(activeNote.id, { text: e.target.value })}
            placeholder="写下对这处公式、图表或段落的批注..."
            className="w-full rounded-xl border border-line bg-elevated p-2 text-xs leading-relaxed text-ink outline-none focus:border-brand"
          />
        </div>
      )}

      {/* Page Number Footer Watermark */}
      <div className="pointer-events-none absolute bottom-2 right-3 rounded-md bg-black/45 px-2 py-0.5 font-mono text-[10px] text-white backdrop-blur-sm">
        P.{pageNumber}
      </div>
    </div>
  );
};

interface PdfReaderModalProps {
  paper: LiteratureItem;
  defaultAiName: string;
  onClose: () => void;
  onUpdatePaper: (patch: Partial<LiteratureItem>) => void;
  onFlushReadingSeconds: (addedSeconds: number) => void;
  onPickPdfForPaper: () => Promise<void>;
  onAskAiAboutPaper: () => void;
}

export const PdfReaderModal: React.FC<PdfReaderModalProps> = ({
  paper,
  defaultAiName,
  onClose,
  onUpdatePaper,
  onFlushReadingSeconds,
  onPickPdfForPaper,
  onAskAiAboutPaper,
}) => {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');

  // Annotation toolbar state
  const [tool, setTool] = useState<AnnotTool>('pan');
  const [activeColor, setActiveColor] = useState(ANNOT_COLORS[0].hex);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'notes' | 'annotations'>('notes');

  // ==========================================================
  // Automatic Open-to-Close Reading Time Tracker
  // ==========================================================
  const [sessionElapsed, setSessionElapsed] = useState(0);
  const unflushedSecsRef = useRef(0);
  const flushCallbackRef = useRef(onFlushReadingSeconds);
  flushCallbackRef.current = onFlushReadingSeconds;

  useEffect(() => {
    // Mark paper status as 'reading' automatically if it was 'unread'
    if (paper.status === 'unread') {
      onUpdatePaper({ status: 'reading' });
    }

    const timer = setInterval(() => {
      setSessionElapsed((s) => s + 1);
      unflushedSecsRef.current += 1;
      // Checkpoint every 10 seconds to persistent store
      if (unflushedSecsRef.current >= 10) {
        const delta = unflushedSecsRef.current;
        unflushedSecsRef.current = 0;
        flushCallbackRef.current(delta);
      }
    }, 1000);

    return () => {
      clearInterval(timer);
      // On reader close, immediately flush remaining seconds!
      if (unflushedSecsRef.current > 0) {
        flushCallbackRef.current(unflushedSecsRef.current);
        unflushedSecsRef.current = 0;
      }
    };
  }, []);

  // Load PDF bytes from disk
  useEffect(() => {
    let activeDoc: pdfjsLib.PDFDocumentProxy | null = null;
    let cancelled = false;

    if (!paper.pdfPath) {
      setPdfDoc(null);
      setNumPages(0);
      setPdfError('');
      return;
    }

    setLoadingPdf(true);
    setPdfError('');
    bridge
      .readPdfBytes(paper.pdfPath)
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok || !res.data) {
          setPdfError(res.error || '无法读取本地 PDF 文件');
          setLoadingPdf(false);
          return;
        }
        const loadingTask = pdfjsLib.getDocument({ data: res.data });
        const doc = await loadingTask.promise;
        if (cancelled) {
          doc.destroy();
          return;
        }
        activeDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setCurrentPage(1);
        setLoadingPdf(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setPdfError((err as Error).message || '解析 PDF 文件失败');
          setLoadingPdf(false);
        }
      });

    return () => {
      cancelled = true;
      if (activeDoc) {
        activeDoc.destroy().catch(() => {});
      }
    };
  }, [paper.pdfPath]);

  const annotations = paper.annotations || [];
  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;

  const handleAddAnnotation = useCallback(
    (annot: PdfAnnotation) => {
      onUpdatePaper({ annotations: [...annotationsRef.current, annot] });
    },
    [onUpdatePaper]
  );

  const handleUpdateAnnotation = useCallback(
    (id: string, patch: Partial<PdfAnnotation>) => {
      onUpdatePaper({
        annotations: annotationsRef.current.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      });
    },
    [onUpdatePaper]
  );

  const handleDeleteAnnotation = useCallback(
    (id: string) => {
      onUpdatePaper({
        annotations: annotationsRef.current.filter((a) => a.id !== id),
      });
    },
    [onUpdatePaper]
  );

  const handleUndo = useCallback(() => {
    if (annotationsRef.current.length === 0) return;
    onUpdatePaper({
      annotations: annotationsRef.current.slice(0, -1),
    });
  }, [onUpdatePaper]);

  // Keyboard shortcuts: Esc to close (saving reading time), Ctrl+Z to undo annotation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, handleUndo]);

  const jumpToPage = (p: number) => {
    const clamped = Math.max(1, Math.min(numPages || 1, p));
    setCurrentPage(clamped);
    const el = document.getElementById(`pdf-page-${clamped}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const liveTotalReadingSecs = (paper.readingSeconds || 0) + unflushedSecsRef.current;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-canvas text-ink animate-fade-in">
      {/* Top Reader Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5 shadow-sm">
        {/* Left: Close & Title & Automatic Reading Clock */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-xl border border-line bg-elevated px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-brand hover:text-brand"
            title="关闭阅读器并自动保存本次阅读时长 (Esc)"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回并保存时长
          </button>

          <div className="min-w-0 max-w-md">
            <h3 className="truncate text-xs font-bold text-ink">
              {formatPaperStandardName(paper)}
            </h3>
            <p className="truncate text-[11px] text-muted">{paper.authors}</p>
          </div>

          {/* Live Session Timer Badge */}
          <div className="hidden items-center gap-1.5 rounded-full border border-brand-border bg-brand-soft px-3 py-1 text-xs font-semibold text-brand sm:inline-flex">
            <span className="h-2 w-2 animate-pulse rounded-full bg-brand" />
            <Clock className="h-3.5 w-3.5" />
            <span className="font-mono">本次 {formatLiveClock(sessionElapsed)}</span>
            <span className="text-[11px] font-normal opacity-85">
              · 累计 {formatTotalMinutes(liveTotalReadingSecs)}
            </span>
          </div>
        </div>

        {/* Center: Built-in Annotation Tools */}
        {pdfDoc && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-line bg-elevated px-2 py-1">
            {(
              [
                { id: 'pan', label: '浏览', icon: <MousePointer className="h-3.5 w-3.5" /> },
                { id: 'highlight', label: '荧光标注', icon: <Highlighter className="h-3.5 w-3.5" /> },
                { id: 'underline', label: '画下划线', icon: <Underline className="h-3.5 w-3.5" /> },
                { id: 'pen', label: '画笔', icon: <Pencil className="h-3.5 w-3.5" /> },
                { id: 'note', label: '批注', icon: <MessageSquarePlus className="h-3.5 w-3.5" /> },
                { id: 'eraser', label: '擦除', icon: <Eraser className="h-3.5 w-3.5" /> },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setTool(t.id)}
                className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-medium transition ${
                  tool === t.id
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-muted hover:bg-surface hover:text-ink'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}

            <div className="mx-1 h-4 w-px bg-line" />

            {/* Color Swatches */}
            <div className="flex items-center gap-1 px-1">
              {ANNOT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  onClick={() => {
                    setActiveColor(c.hex);
                    if (tool === 'pan' || tool === 'eraser') setTool('highlight');
                  }}
                  style={{ backgroundColor: c.hex }}
                  className={`h-4 w-4 rounded-full transition ${
                    activeColor === c.hex ? 'scale-110 ring-2 ring-ink ring-offset-1' : 'opacity-75 hover:opacity-100'
                  }`}
                  title={c.label}
                />
              ))}
            </div>

            <button
              onClick={handleUndo}
              disabled={annotations.length === 0}
              className="rounded-xl p-1.5 text-muted hover:bg-surface hover:text-ink disabled:opacity-35"
              title="撤销上一处标注 (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Right: Zoom, Page Stepper & Companion Sidebar Toggle */}
        <div className="flex items-center gap-1.5">
          {pdfDoc && (
            <>
              <div className="flex items-center gap-1 rounded-xl border border-line bg-elevated px-2 py-1 text-xs">
                <button
                  onClick={() => jumpToPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                  className="rounded p-0.5 text-muted hover:text-ink disabled:opacity-35"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1 font-mono text-xs">
                  {currentPage} / {numPages}
                </span>
                <button
                  onClick={() => jumpToPage(currentPage + 1)}
                  disabled={currentPage >= numPages}
                  className="rounded p-0.5 text-muted hover:text-ink disabled:opacity-35"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-line bg-elevated px-2 py-1 text-xs">
                <button
                  onClick={() => setScale((s) => Math.max(0.65, +(s - 0.15).toFixed(2)))}
                  className="rounded p-0.5 text-muted hover:text-ink"
                  title="缩小"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="w-11 text-center font-mono text-[11px]">
                  {Math.round(scale * 100)}%
                </span>
                <button
                  onClick={() => setScale((s) => Math.min(2.4, +(s + 0.15).toFixed(2)))}
                  className="rounded p-0.5 text-muted hover:text-ink"
                  title="放大"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}

          {paper.pdfPath && (
            <button
              onClick={() => bridge.openLocalFile(paper.pdfPath!)}
              className="rounded-xl border border-line bg-elevated p-2 text-muted hover:text-brand"
              title="在系统外部阅读器中打开"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            onClick={onAskAiAboutPaper}
            className="flex items-center gap-1 rounded-xl bg-brand-soft px-2.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white transition"
          >
            <Sparkles className="h-3.5 w-3.5" />
            问 {defaultAiName}
          </button>

          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="rounded-xl border border-line bg-elevated p-2 text-muted hover:text-ink"
            title={sidebarOpen ? '收起右侧精读笔记栏' : '展开右侧精读笔记栏'}
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Split Body: Left PDF Pages + Right Companion Notes & Annotations */}
      <div className="flex flex-1 overflow-hidden">
        {/* PDF Viewport */}
        <div className="flex-1 overflow-auto bg-subtle/80 p-6">
          {loadingPdf ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-muted">
              <Loader2 className="h-8 w-8 animate-spin text-brand" />
              <p className="text-sm font-medium">正在加载高清文献页面...</p>
            </div>
          ) : pdfDoc ? (
            <div className="space-y-6 pb-12">
              {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNo) => (
                <PdfPageView
                  key={pageNo}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNo}
                  scale={scale}
                  tool={tool}
                  activeColor={activeColor}
                  annotations={annotations.filter((a) => a.page === pageNo)}
                  onAddAnnotation={handleAddAnnotation}
                  onUpdateAnnotation={handleUpdateAnnotation}
                  onDeleteAnnotation={handleDeleteAnnotation}
                  onPageVisible={setCurrentPage}
                />
              ))}
            </div>
          ) : (
            /* Paper without a bound local PDF yet: still tracks reading time on abstract/summary and offers 1-click PDF binding! */
            <div className="mx-auto max-w-2xl rounded-3xl border border-line bg-surface p-8 shadow-card space-y-5 my-8">
              <div className="rounded-2xl border border-dashed border-brand-border bg-brand-soft/35 p-6 text-center space-y-3">
                <FolderOpen className="mx-auto h-10 w-10 text-brand" />
                <p className="text-sm font-bold text-ink">
                  {pdfError || '该文献尚未关联本地 PDF 原文'}
                </p>
                <p className="text-xs text-muted">
                  绑定本地 PDF 后即可在此直接使用荧光标注、画下划线、自由画笔与定点批注；当前页面阅读摘要同样正在为你累计阅读时长。
                </p>
                <div className="flex justify-center gap-2 pt-1">
                  <button
                    onClick={onPickPdfForPaper}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                  >
                    <Plus className="h-4 w-4" />
                    立即选择并绑定本地 PDF
                  </button>
                  {paper.url && (
                    <button
                      onClick={() => bridge.openExternal(paper.url!)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-elevated px-4 py-2 text-xs font-medium text-ink hover:border-brand-border"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      去出版社网页下载原文
                    </button>
                  )}
                </div>
              </div>

              {paper.abstract && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
                    原文摘要 Abstract
                  </h4>
                  <p className="text-sm leading-relaxed text-ink">{paper.abstract}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Side Reading Companion: Summary, Notes & Annotation List */}
        {sidebarOpen && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-line bg-surface xl:w-96">
            <div className="grid grid-cols-2 gap-1 border-b border-line p-2.5">
              <button
                onClick={() => setSidebarTab('notes')}
                className={`rounded-xl py-1.5 text-xs font-semibold transition ${
                  sidebarTab === 'notes'
                    ? 'bg-brand-soft text-brand'
                    : 'text-muted hover:text-ink'
                }`}
              >
                核心概要与笔记
              </button>
              <button
                onClick={() => setSidebarTab('annotations')}
                className={`rounded-xl py-1.5 text-xs font-semibold transition ${
                  sidebarTab === 'annotations'
                    ? 'bg-brand-soft text-brand'
                    : 'text-muted hover:text-ink'
                }`}
              >
                标注与下划线 ({annotations.length})
              </button>
            </div>

            {sidebarTab === 'notes' ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold text-ink">三段式核心概要</h4>
                  <div className="rounded-xl border border-line bg-elevated p-2.5 space-y-1">
                    <span className="text-[11px] font-bold text-brand">① 研究问题 / 做了什么</span>
                    <textarea
                      rows={2}
                      value={paper.summaryProblem || ''}
                      onChange={(e) => onUpdatePaper({ summaryProblem: e.target.value })}
                      placeholder="解决的核心科学问题..."
                      className="w-full bg-transparent text-xs leading-relaxed text-ink outline-none"
                    />
                  </div>
                  <div className="rounded-xl border border-line bg-elevated p-2.5 space-y-1">
                    <span className="text-[11px] font-bold text-sky-600">② 核心方法 / 怎么做的</span>
                    <textarea
                      rows={2}
                      value={paper.summaryMethod || ''}
                      onChange={(e) => onUpdatePaper({ summaryMethod: e.target.value })}
                      placeholder="关键实验/模型方案..."
                      className="w-full bg-transparent text-xs leading-relaxed text-ink outline-none"
                    />
                  </div>
                  <div className="rounded-xl border border-line bg-elevated p-2.5 space-y-1">
                    <span className="text-[11px] font-bold text-warm">③ 主要结论与启发</span>
                    <textarea
                      rows={2}
                      value={paper.summaryConclusion || ''}
                      onChange={(e) => onUpdatePaper({ summaryConclusion: e.target.value })}
                      placeholder="核心结论与可借鉴点..."
                      className="w-full bg-transparent text-xs leading-relaxed text-ink outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-ink">边读边记（实时自动保存）</h4>
                  <textarea
                    rows={10}
                    value={paper.notes}
                    onChange={(e) => onUpdatePaper({ notes: e.target.value })}
                    placeholder="在左侧阅读并画下划线时，随时在这里记下关键公式、图表数据与自己的思考..."
                    className="w-full rounded-2xl border border-line bg-elevated p-3 text-xs leading-relaxed text-ink outline-none focus:border-brand"
                  />
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {annotations.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted">
                    使用顶部「荧光标注」「画下划线」「画笔」或「批注」在文献上做标记，所有标注会自动保存在本地
                  </p>
                ) : (
                  annotations.map((ann) => {
                    const kindLabel =
                      ann.kind === 'highlight'
                        ? '荧光高亮'
                        : ann.kind === 'underline'
                        ? '下划线'
                        : ann.kind === 'pen'
                        ? '画笔圈注'
                        : '文字批注';
                    return (
                      <div
                        key={ann.id}
                        onClick={() => jumpToPage(ann.page)}
                        className="group flex cursor-pointer items-start justify-between gap-2 rounded-xl border border-line bg-elevated p-3 transition hover:border-brand-border"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: ann.color }}
                            />
                            <span className="text-xs font-bold text-ink">{kindLabel}</span>
                            <span className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-muted">
                              第 {ann.page} 页
                            </span>
                          </div>
                          {ann.text && (
                            <p className="mt-1.5 text-xs leading-relaxed text-ink/90">
                              {ann.text}
                            </p>
                          )}
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAnnotation(ann.id);
                          }}
                          className="rounded p-1 text-muted opacity-0 transition group-hover:opacity-100 hover:text-rose-500"
                          title="删除该标注"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
