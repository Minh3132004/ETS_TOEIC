import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Loader2,
  Pin,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '@/api/client';
import { NoteColor, UserNoteDto } from '@/types';
import { MOTION } from '@/motion/tokens';
import { useAuthStore } from '@/store/useAuthStore';
import { useNotesStore } from '@/store/useNotesStore';
import { useToastStore } from '@/store/useToastStore';

const NOTE_COLORS: { id: NoteColor; label: string; dot: string; card: string; editorBg: string }[] = [
  { id: 'default', label: 'Trắng', dot: 'bg-white border-[#cfd4de]', card: 'bg-white border-[#e6e7eb]', editorBg: 'bg-white' },
  { id: 'yellow', label: 'Vàng', dot: 'bg-[#fef08a] border-[#eab308]', card: 'bg-[#fefce8] border-[#fde047]', editorBg: 'bg-[#fefce8]/60' },
  { id: 'blue', label: 'Xanh dương', dot: 'bg-[#dbeafe] border-[#3b82f6]', card: 'bg-[#eff6ff] border-[#bfdbfe]', editorBg: 'bg-[#eff6ff]/60' },
  { id: 'green', label: 'Xanh lá', dot: 'bg-[#dcfce7] border-[#22c55e]', card: 'bg-[#f0fdf4] border-[#bbf7d0]', editorBg: 'bg-[#f0fdf4]/60' },
  { id: 'pink', label: 'Hồng', dot: 'bg-[#fce7f3] border-[#ec4899]', card: 'bg-[#fdf2f8] border-[#fbcfe8]', editorBg: 'bg-[#fdf2f8]/60' },
];

function getColorMeta(color?: string) {
  return NOTE_COLORS.find((c) => c.id === color) || NOTE_COLORS[0];
}

function getPageLabel(pathname: string): string {
  const h1 = typeof document !== 'undefined' ? document.querySelector('main h1')?.textContent?.trim() : '';
  if (h1 && h1.length <= 70) return h1;
  if (pathname === '/') return 'Tổng quan';
  if (pathname.startsWith('/tests')) return 'Kho đề';
  if (pathname.startsWith('/exam/')) return 'Làm bài thi';
  if (pathname.startsWith('/review/')) return 'Xem lời giải';
  if (pathname.startsWith('/dictation')) return 'Nghe chép';
  if (pathname.startsWith('/grammar')) return 'Ngữ pháp';
  if (pathname.startsWith('/vocabulary')) return 'Từ vựng';
  if (pathname.startsWith('/profile')) return 'Hồ sơ & Thống kê';
  return 'TOEIC';
}

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    const diffMs = Date.now() - d.getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Vừa xong';
    if (mins < 60) return `${mins} phút trước`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} giờ trước`;
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  } catch {
    return '';
  }
}

export function FloatingNotesWidget() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reduce = useReducedMotion();
  const { user } = useAuthStore();
  const { open, setOpen } = useNotesStore();
  const pushToast = useToastStore((s) => s.push);

  const [filter, setFilter] = useState<'all' | 'pinned' | 'page'>('all');
  const [search, setSearch] = useState('');

  // Editor state
  const [activeNoteId, setActiveNoteId] = useState<number | 'new' | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [color, setColor] = useState<NoteColor>('default');
  const [pinned, setPinned] = useState(false);
  const [pagePath, setPagePath] = useState<string>('');
  const [pageLabel, setPageLabel] = useState<string>('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const contentInputRef = useRef<HTMLTextAreaElement>(null);

  const isAuthPage = pathname.startsWith('/auth');
  const isExamPage = pathname.startsWith('/exam/');

  const { data: notes = [], isLoading } = useQuery({
    queryKey: ['user-notes', user?.id || 'guest'],
    queryFn: () => api.getNotes(),
    enabled: !isAuthPage && open,
    staleTime: 5 * 60_000,
  });

  // Lock background page scroll while mobile bottom-sheet is open
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    if (window.innerWidth >= 768) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Close sheet automatically if user navigates to /auth
  useEffect(() => {
    if (isAuthPage && open) {
      setOpen(false);
    }
  }, [isAuthPage, open, setOpen]);

  const persistEditor = useCallback(async () => {
    if (activeNoteId === null || savingRef.current) return;
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();

    if (activeNoteId === 'new') {
      if (!trimmedTitle && !trimmedContent) return;
      savingRef.current = true;
      setSaveState('saving');
      try {
        const created = await api.createNote({
          title: trimmedTitle,
          content,
          color,
          pinned,
          pagePath: pagePath || undefined,
          pageLabel: pageLabel || undefined,
        });
        dirtyRef.current = false;
        setActiveNoteId(created.id);
        setSaveState('saved');
        queryClient.invalidateQueries({ queryKey: ['user-notes'] });
      } catch (e: any) {
        setSaveState('idle');
        pushToast(e.message || 'Không thể lưu ghi chú', 'error');
      } finally {
        savingRef.current = false;
      }
      return;
    }

    if (!dirtyRef.current) return;
    savingRef.current = true;
    setSaveState('saving');
    try {
      await api.updateNote(activeNoteId, {
        title: trimmedTitle,
        content,
        color,
        pinned,
      });
      dirtyRef.current = false;
      setSaveState('saved');
      queryClient.invalidateQueries({ queryKey: ['user-notes'] });
    } catch (e: any) {
      setSaveState('idle');
      pushToast(e.message || 'Không thể lưu ghi chú', 'error');
    } finally {
      savingRef.current = false;
    }
  }, [activeNoteId, title, content, color, pinned, pagePath, pageLabel, queryClient, pushToast]);

  // Debounced auto-save when typing
  useEffect(() => {
    if (!open || activeNoteId === null || !dirtyRef.current) return;
    const t = setTimeout(() => {
      persistEditor();
    }, 650);
    return () => clearTimeout(t);
  }, [open, activeNoteId, title, content, color, pinned, persistEditor]);

  const openNewNote = () => {
    // Capture currently highlighted text on page if any (super handy while reading/doing tests!)
    const selectedText =
      typeof window !== 'undefined' ? window.getSelection()?.toString().trim() || '' : '';
    setActiveNoteId('new');
    setTitle('');
    setContent(selectedText ? `"${selectedText}"\n` : '');
    setColor('default');
    setPinned(false);
    setPagePath(pathname);
    setPageLabel(getPageLabel(pathname));
    dirtyRef.current = Boolean(selectedText);
    setSaveState('idle');
    setTimeout(() => contentInputRef.current?.focus(), 60);
  };

  const openExistingNote = (note: UserNoteDto) => {
    setActiveNoteId(note.id);
    setTitle(note.title || '');
    setContent(note.content || '');
    setColor((note.color as NoteColor) || 'default');
    setPinned(Boolean(note.pinned));
    setPagePath(note.pagePath || '');
    setPageLabel(note.pageLabel || '');
    dirtyRef.current = false;
    setSaveState('idle');
  };

  const handleBackToList = async () => {
    if (dirtyRef.current) {
      await persistEditor();
    }
    setActiveNoteId(null);
    setSaveState('idle');
  };

  const handleClosePanel = useCallback(async () => {
    if (dirtyRef.current) {
      await persistEditor();
    }
    setOpen(false);
  }, [persistEditor, setOpen]);

  // Escape key flushes pending edits before closing
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void handleClosePanel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleClosePanel]);

  // Flush pending edits if panel is closed externally (e.g. via mobile Navbar toggle or route switch)
  const prevOpenRef = useRef(open);
  const persistRef = useRef(persistEditor);
  useEffect(() => {
    persistRef.current = persistEditor;
  }, [persistEditor]);
  useEffect(() => {
    if (prevOpenRef.current && !open && dirtyRef.current) {
      void persistRef.current();
    }
    prevOpenRef.current = open;
  }, [open]);

  const handleDeleteNote = async (id: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await api.deleteNote(id);
      if (activeNoteId === id) {
        setActiveNoteId(null);
        dirtyRef.current = false;
      }
      queryClient.invalidateQueries({ queryKey: ['user-notes'] });
      pushToast('Đã xóa ghi chú', 'info');
    } catch (err: any) {
      pushToast(err.message || 'Không thể xóa ghi chú', 'error');
    }
  };

  const handleTogglePinInList = async (note: UserNoteDto, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.updateNote(note.id, { pinned: !note.pinned });
      queryClient.invalidateQueries({ queryKey: ['user-notes'] });
    } catch (err: any) {
      pushToast(err.message || 'Không thể cập nhật ghi chú', 'error');
    }
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (filter === 'pinned' && !n.pinned) return false;
      if (filter === 'page' && n.pagePath !== pathname) return false;
      if (!q) return true;
      return (
        (n.title || '').toLowerCase().includes(q) ||
        (n.content || '').toLowerCase().includes(q) ||
        (n.pageLabel || '').toLowerCase().includes(q)
      );
    });
  }, [notes, filter, search, pathname]);

  if (isAuthPage) return null;

  const activeColorMeta = getColorMeta(color);
  // Desktop-only floating bubble (mobile uses the dedicated Notes button in the top Navbar so it NEVER overlaps cards or exam bars).
  // On tablets (md..lg) inside ExamPage, stay well above the mobile/tablet exam bottom bar.
  const desktopBubblePosClass = isExamPage
    ? 'bottom-20 lg:bottom-5 right-5'
    : 'bottom-5 right-5';
  const desktopPanelPosClass = isExamPage
    ? 'md:bottom-36 lg:bottom-20 md:right-5'
    : 'md:bottom-20 md:right-5';

  return (
    <>
      {/* Mobile Backdrop (dim + tap outside to save & close) */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: MOTION.reducedFadeMs / 1000, ease: MOTION.fade } }}
            exit={{ opacity: 0, transition: { duration: MOTION.reducedFadeMs / 1000, ease: MOTION.fade } }}
            onClick={handleClosePanel}
            aria-hidden="true"
            className="md:hidden fixed inset-0 z-50 bg-[#14161a]/35 backdrop-blur-[2px]"
          />
        )}
      </AnimatePresence>

      {/* Responsive Notes Surface: Native Bottom Sheet on Mobile (< md), Floating Chat Popover on Desktop (md+) */}
      <AnimatePresence>
        {open && (
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Sổ ghi chú nhanh"
            initial={
              reduce
                ? { opacity: 0 }
                : { opacity: 0, y: 20, scale: 0.97 }
            }
            animate={
              reduce
                ? { opacity: 1, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                : { opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: MOTION.enter } }
            }
            exit={
              reduce
                ? { opacity: 0, transition: { duration: MOTION.reducedFadeMs / 1000 } }
                : { opacity: 0, y: 14, scale: 0.97, transition: { duration: 0.16, ease: MOTION.exit } }
            }
            style={{ transformOrigin: 'bottom right' }}
            className={`fixed z-50 inset-x-0 bottom-0 h-[82dvh] max-h-[85dvh] rounded-t-2xl pb-safe md:pb-0 md:inset-x-auto ${desktopPanelPosClass} md:w-[390px] md:h-[min(520px,calc(100vh-7rem))] md:rounded-2xl bg-white border-t md:border border-[#e6e7eb] shadow-[0_24px_56px_-18px_rgba(16,24,40,0.28),0_0_0_1px_rgba(16,24,40,0.06)] flex flex-col overflow-hidden`}
          >
            {/* Mobile Sheet Grab Handle */}
            <div className="md:hidden flex justify-center pt-2.5 pb-1 bg-[#fafafa] shrink-0" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-[#d5d8df]" />
            </div>

            {/* Header */}
            <div className="px-4 py-3 border-b border-[#f0f1f4] bg-[#fafafa] flex items-center justify-between gap-2 shrink-0">
              {activeNoteId !== null ? (
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={handleBackToList}
                    className="w-8 h-8 rounded-lg hover:bg-[#eceef2] text-[#525866] hover:text-[#14161a] flex items-center justify-center cursor-pointer"
                    aria-label="Quay lại danh sách ghi chú"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-semibold text-[#6e7687] inline-flex items-center gap-1">
                    {saveState === 'saving' ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" /> Đang lưu...
                      </>
                    ) : saveState === 'saved' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#147a4c]" /> Đã lưu
                      </>
                    ) : activeNoteId === 'new' ? (
                      'Ghi chú mới'
                    ) : (
                      'Chi tiết ghi chú'
                    )}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[#1849a9] text-white flex items-center justify-center shrink-0">
                    <StickyNote className="w-3.5 h-3.5" />
                  </span>
                  <span className="font-extrabold text-sm text-[#14161a]">Sổ ghi chú</span>
                  <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#eceef2] text-[#525866] tabular-nums">
                    {notes.length}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-1 shrink-0">
                {activeNoteId !== null ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setPinned((p) => !p);
                        dirtyRef.current = true;
                      }}
                      title={pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                        pinned
                          ? 'bg-[#eef4ff] text-[#1849a9]'
                          : 'text-[#6e7687] hover:bg-[#eceef2] hover:text-[#14161a]'
                      }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                    {typeof activeNoteId === 'number' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(activeNoteId)}
                        title="Xóa ghi chú"
                        className="w-8 h-8 rounded-lg text-[#6e7687] hover:bg-[#fdecec] hover:text-[#c4332b] flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={openNewNote}
                    className="px-2.5 py-1.5 rounded-lg bg-[#14161a] hover:bg-[#272b33] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ghi mới</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClosePanel}
                  aria-label="Đóng sổ ghi chú"
                  className="w-8 h-8 rounded-lg hover:bg-[#eceef2] text-[#6e7687] hover:text-[#14161a] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body: Editor View vs List View */}
            {activeNoteId !== null ? (
              <div className={`flex-1 flex flex-col overflow-hidden ${activeColorMeta.editorBg}`}>
                {/* Context Tag + Color Picker */}
                <div className="px-4 py-2 border-b border-[#f0f1f4] flex items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    {pageLabel ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (pagePath && pagePath !== pathname) {
                            navigate(pagePath);
                            if (typeof window !== 'undefined' && window.innerWidth < 768) {
                              handleClosePanel();
                            }
                          }
                        }}
                        title={pagePath ? `Đi tới ${pageLabel}` : undefined}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1849a9] bg-[#eef4ff] px-2 py-0.5 rounded-md max-w-[180px] truncate cursor-pointer hover:bg-[#dbe6fe]"
                      >
                        <span className="truncate">{pageLabel}</span>
                        {pagePath && pagePath !== pathname && <ExternalLink className="w-2.5 h-2.5 shrink-0" />}
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#9aa2b1]">Ghi chú tự do</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 sm:gap-1.5" role="group" aria-label="Chọn màu ghi chú">
                    {NOTE_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        onClick={() => {
                          setColor(c.id);
                          dirtyRef.current = true;
                        }}
                        className={`w-5 h-5 sm:w-4 sm:h-4 rounded-full border cursor-pointer transition-transform ${c.dot} ${
                          color === c.id ? 'ring-2 ring-[#1849a9] ring-offset-1 scale-110' : 'hover:scale-110'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Title & Content Inputs */}
                <div className="flex-1 flex flex-col p-4 gap-2 overflow-y-auto">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      dirtyRef.current = true;
                      setSaveState('idle');
                    }}
                    placeholder="Tiêu đề (tùy chọn)..."
                    className="w-full bg-transparent text-sm font-bold text-[#14161a] placeholder:text-[#9aa2b1] outline-none"
                  />
                  <textarea
                    ref={contentInputRef}
                    value={content}
                    onChange={(e) => {
                      setContent(e.target.value);
                      dirtyRef.current = true;
                      setSaveState('idle');
                    }}
                    placeholder="Viết từ vựng, công thức ngữ pháp, mẹo làm bài hoặc bất kỳ ghi chú nào..."
                    className="flex-1 w-full bg-transparent text-[13.5px] leading-relaxed text-[#272b33] placeholder:text-[#9aa2b1] outline-none resize-none"
                  />
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col overflow-hidden">
                {/* Search + Filter Strip */}
                <div className="px-3.5 py-2.5 border-b border-[#f0f1f4] space-y-2 shrink-0">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#6e7687] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Tìm ghi chú..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#fafafa] border border-[#e6e7eb] rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1849a9]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 text-[11.5px]">
                    {[
                      { id: 'all' as const, label: 'Tất cả' },
                      { id: 'pinned' as const, label: 'Đã ghim' },
                      { id: 'page' as const, label: 'Trang này' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFilter(f.id)}
                        className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                          filter === f.id
                            ? 'bg-[#14161a] text-white'
                            : 'bg-[#f2f3f5] text-[#525866] hover:text-[#14161a]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Notes List */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {isLoading ? (
                    <div className="space-y-2">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-20 rounded-xl bg-[#f2f3f5] animate-pulse" />
                      ))}
                    </div>
                  ) : filteredNotes.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 space-y-2.5">
                      <div className="w-11 h-11 rounded-2xl bg-[#eef4ff] text-[#1849a9] flex items-center justify-center">
                        <StickyNote className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-semibold text-[#14161a]">
                        {notes.length === 0 ? 'Chưa có ghi chú nào' : 'Không tìm thấy ghi chú khớp bộ lọc'}
                      </p>
                      <p className="text-[11.5px] text-[#6e7687] max-w-[240px]">
                        Ghi nhanh từ mới, công thức hay bẫy đề thi ngay lúc học — tự động lưu và đồng bộ.
                      </p>
                      <button
                        type="button"
                        onClick={openNewNote}
                        className="mt-1 px-3.5 py-1.5 rounded-xl bg-[#1849a9] hover:bg-[#143b8a] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tạo ghi chú đầu tiên</span>
                      </button>
                    </div>
                  ) : (
                    filteredNotes.map((note) => {
                      const cm = getColorMeta(note.color);
                      const heading = note.title || note.content.split('\n')[0] || 'Ghi chú trống';
                      const snippet = note.title
                        ? note.content
                        : note.content.split('\n').slice(1).join(' ');
                      return (
                        <div
                          key={note.id}
                          onClick={() => openExistingNote(note)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openExistingNote(note);
                            }
                          }}
                          className={`group rounded-xl border p-3 cursor-pointer transition-colors hover:border-[#1849a9] ${cm.card}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-bold text-xs text-[#14161a] line-clamp-1 flex items-center gap-1.5">
                              {note.pinned && <Pin className="w-3 h-3 text-[#1849a9] shrink-0" />}
                              <span className="truncate">{heading}</span>
                            </div>
                            <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                onClick={(e) => handleTogglePinInList(note, e)}
                                title={note.pinned ? 'Bỏ ghim' : 'Ghim'}
                                className={`p-1 rounded hover:bg-black/5 cursor-pointer ${
                                  note.pinned ? 'text-[#1849a9]' : 'text-[#6e7687]'
                                }`}
                              >
                                <Pin className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDeleteNote(note.id, e)}
                                title="Xóa"
                                className="p-1 rounded text-[#6e7687] hover:text-[#c4332b] hover:bg-[#fdecec] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {snippet && (
                            <p className="text-[11.5px] text-[#525866] line-clamp-2 mt-1 leading-relaxed whitespace-pre-line">
                              {snippet}
                            </p>
                          )}

                          <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] text-[#6e7687]">
                            {note.pageLabel ? (
                              <span className="truncate max-w-[180px] px-1.5 py-0.5 rounded bg-black/5 text-[#525866]">
                                {note.pageLabel}
                              </span>
                            ) : (
                              <span />
                            )}
                            <span className="shrink-0 tabular-nums">{formatShortTime(note.updatedAt)}</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Floating Chat-Style Bubble Trigger (Desktop / Tablet md+ only — mobile uses the top Navbar button) */}
      <motion.button
        type="button"
        onClick={() => {
          if (open) void handleClosePanel();
          else setOpen(true);
        }}
        whileHover={reduce ? undefined : { scale: 1.05, transition: { duration: MOTION.cardHoverMs / 1000, ease: MOTION.enter } }}
        whileTap={reduce ? undefined : { scale: 0.93, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }}
        aria-label={open ? 'Đóng sổ ghi chú' : 'Mở sổ ghi chú'}
        aria-expanded={open}
        title="Sổ ghi chú"
        className={`hidden md:flex fixed z-50 ${desktopBubblePosClass} w-13 h-13 rounded-full shadow-[0_14px_30px_-10px_rgba(24,73,169,0.55),0_2px_6px_rgba(16,24,40,0.16)] items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1849a9] ${
          open ? 'bg-[#14161a] text-white' : 'bg-[#1849a9] hover:bg-[#143b8a] text-white'
        }`}
      >
        {open ? <X className="w-5 h-5" /> : <StickyNote className="w-5 h-5" />}
        {!open && notes.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#14161a] text-white border-2 border-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
            {notes.length > 99 ? '99+' : notes.length}
          </span>
        )}
      </motion.button>
    </>
  );
}
