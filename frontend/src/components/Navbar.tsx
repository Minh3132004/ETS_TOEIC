import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import {
  BookMarked,
  BookOpen,
  GraduationCap,
  Headphones,
  Layers,
  LogIn,
  Search,
  ShieldCheck,
  StickyNote,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/useAuthStore';
import { useNotesStore } from '@/store/useNotesStore';
import { resolveMediaUrl, SHARED_CONSTANTS } from '@/config/shared';
import { MOTION } from '@/motion/tokens';
import { CommandItem, CommandPalette, PhationButton } from '@/motion/PhationPrimitives';

const NAV_ITEMS = [
  { to: '/', label: 'Tổng quan', icon: GraduationCap },
  { to: '/tests', label: 'Kho đề', icon: Layers },
  { to: '/dictation', label: 'Nghe chép', icon: Headphones },
  { to: '/grammar', label: 'Ngữ pháp', icon: BookMarked },
  { to: '/vocabulary', label: 'Từ vựng', icon: BookOpen },
];

export function Navbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { open: notesOpen, toggle: toggleNotes } = useNotesStore();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const reduce = useReducedMotion();

  const isAuthPage = pathname.startsWith('/auth');
  const { data: userNotes = [] } = useQuery({
    queryKey: ['user-notes', user?.id || 'guest'],
    queryFn: () => api.getNotes(),
    enabled: !isAuthPage,
    staleTime: 20_000,
  });

  const items =
    user?.role === 'ADMIN'
      ? [...NAV_ITEMS, { to: '/admin', label: 'Quản trị', icon: ShieldCheck }]
      : NAV_ITEMS;

  // Phation `shrink-header` scroll state
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 14);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Global ⌘K / Ctrl+K shortcut for Phation CommandPalette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commandItems = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: 'nav-home',
        label: 'Trang chủ TOEIC',
        group: 'Điều hướng',
        hint: 'Tổng quan & bộ đề theo năm',
        action: () => navigate('/'),
      },
      {
        id: 'nav-tests',
        label: 'Kho 85 bộ đề TOEIC',
        group: 'Kho đề thi',
        hint: 'Full Test 120 phút & Practice theo Part',
        keywords: 'test de thi full practice listening reading',
        action: () => navigate('/tests'),
      },
      {
        id: 'nav-dictation',
        label: 'Nghe chép chính tả (Part 1–4)',
        group: 'Luyện nghe chuyên sâu',
        hint: 'Bản thường (điền từ) · Bản khó (chép cả câu)',
        keywords: 'nghe chep chinh ta dictation dien tu audio',
        action: () => navigate('/dictation'),
      },
      {
        id: 'nav-grammar',
        label: '131 Chuyên đề Ngữ pháp TOEIC (A1–C1)',
        group: 'Ngữ pháp',
        hint: 'Cơ bản · Các thì · Nâng cao · Từ hay nhầm lẫn · Kiểm tra nhanh',
        keywords: 'ngu phap grammar thi cau dieu kien bi dong mao tu quiz',
        action: () => navigate('/grammar'),
      },
      {
        id: 'nav-vocab',
        label: '1.000 Từ vựng thông dụng & Thẻ ghi nhớ',
        group: 'Từ vựng',
        hint: '20 bài · Thẻ lật thông minh · Mini Quiz',
        keywords: 'tu vung flashcard the ghi nho 1000 dictionary',
        action: () => navigate('/vocabulary'),
      },
      {
        id: 'nav-profile',
        label: 'Hồ sơ & Thống kê học tập',
        group: 'Tài khoản',
        hint: 'Biểu đồ điểm 990 · Đổi avatar · Đổi mật khẩu',
        keywords: 'ho so profile thong ke bieu do diem yeu analytics avatar mat khau',
        action: () => navigate('/profile'),
      },
    ];

    const years: CommandItem[] = [...SHARED_CONSTANTS.years].reverse().map((y) => ({
      id: `year-${y}`,
      label: `Bộ đề TOEIC ${y}`,
      group: 'Lọc nhanh theo năm',
      hint: 'Mở kho đề năm ' + y,
      keywords: `toeic ${y}`,
      action: () => navigate(`/tests?year=${y}`),
    }));

    return [...base, ...years];
  }, [navigate]);

  return (
    <>
      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          scrolled
            ? 'bg-white/92 backdrop-blur-md border-b border-[#e6e7eb] shadow-[0_6px_24px_-18px_rgba(16,24,40,0.18)]'
            : 'bg-[#fafafa]/85 backdrop-blur-md border-b border-transparent'
        }`}
      >
        <div
          className={`max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-3 transition-[height] duration-300 ${
            scrolled ? 'h-14' : 'h-14 md:h-16'
          }`}
        >
          {/* Minimal architectural brand mark */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1849a9] rounded-lg">
            <img
              src="/icon-192.png"
              alt="TOEIC"
              className="w-8 h-8 rounded-lg object-cover shadow-xs transition-transform duration-200 group-hover:scale-[0.96]"
            />
            <span className="font-extrabold text-[#14161a] text-[16px] tracking-tight">
              TOEIC
            </span>
          </Link>

          {/* Desktop Nav with Phation layoutId active indicator */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Điều hướng chính">
            {items.map((item) => {
              const Icon = item.icon;
              const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`relative px-3.5 py-1.5 rounded-lg text-[14.5px] font-medium inline-flex items-center gap-2 transition-colors ${
                    active ? 'text-[#14161a] font-semibold' : 'text-[#525866] hover:text-[#14161a]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={reduce ? undefined : 'navbar-active-pill'}
                      transition={reduce ? { duration: MOTION.reducedFadeMs / 1000 } : MOTION.snap}
                      className="absolute inset-0 bg-white rounded-lg ph-pill-shadow"
                    />
                  )}
                  <Icon className="w-4 h-4 relative z-10 opacity-80" />
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Command Trigger + User Actions */}
          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Tìm nhanh đề thi và chức năng"
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-[#e6e7eb] hover:border-[#cfd4de] text-xs font-medium text-[#525866] hover:text-[#14161a] cursor-pointer transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Tìm nhanh</span>
              <kbd className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-[#f2f3f5] text-[#525866]">
                ⌘K
              </kbd>
            </button>

            {user ? (
              <Link
                to="/profile"
                title="Hồ sơ & Thống kê học tập"
                className={`flex items-center gap-2 pl-2 pr-3 py-1 rounded-lg border text-sm transition-colors ${
                  pathname === '/profile' || pathname === '/analytics'
                    ? 'bg-[#eef4ff] border-[#c7d7fe] text-[#1849a9]'
                    : 'bg-white border-[#e6e7eb] hover:border-[#cfd4de] text-[#14161a]'
                }`}
              >
                {resolveMediaUrl(user.avatarUrl) ? (
                  <img
                    src={resolveMediaUrl(user.avatarUrl)!}
                    alt={user.fullName}
                    className="w-6 h-6 rounded-full object-cover shrink-0 border border-[#e6e7eb]"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#eef4ff] text-[#1849a9] flex items-center justify-center shrink-0">
                    <UserIcon className="w-3.5 h-3.5" />
                  </span>
                )}
                <span className="font-semibold max-w-[130px] truncate text-xs">
                  {user.fullName}
                </span>
                {user.role === 'ADMIN' && (
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#14161a] text-white">
                    ADMIN
                  </span>
                )}
              </Link>
            ) : (
              <PhationButton variant="primary" size="sm" onClick={() => navigate('/auth')}>
                <LogIn className="w-3.5 h-3.5" />
                <span>Đăng nhập</span>
              </PhationButton>
            )}
          </div>

          {/* Mobile actions — quick search + notes sheet trigger + direct link to profile/login */}
          <div className="flex md:hidden items-center gap-1">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Tìm nhanh"
              className="w-10 h-10 rounded-xl text-[#525866] hover:bg-[#f2f3f5] flex items-center justify-center cursor-pointer"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>
            {!isAuthPage && (
              <button
                type="button"
                onClick={toggleNotes}
                aria-label={notesOpen ? 'Đóng sổ ghi chú' : 'Mở sổ ghi chú'}
                aria-expanded={notesOpen}
                className={`relative w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                  notesOpen
                    ? 'bg-[#eef4ff] text-[#1849a9]'
                    : 'text-[#525866] hover:bg-[#f2f3f5]'
                }`}
              >
                <StickyNote className="w-[18px] h-[18px]" />
                {!notesOpen && userNotes.length > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#1849a9] text-white font-mono text-[9px] font-bold flex items-center justify-center tabular-nums leading-none">
                    {userNotes.length > 99 ? '99+' : userNotes.length}
                  </span>
                )}
              </button>
            )}
            {user ? (
              <Link
                to="/profile"
                aria-label="Hồ sơ & Thống kê học tập"
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                  pathname === '/profile' || pathname === '/analytics'
                    ? 'bg-[#eef4ff] text-[#1849a9]'
                    : 'text-[#14161a] hover:bg-[#f2f3f5]'
                }`}
              >
                {resolveMediaUrl(user.avatarUrl) ? (
                  <img
                    src={resolveMediaUrl(user.avatarUrl)!}
                    alt={user.fullName}
                    className="w-7 h-7 rounded-full object-cover border border-[#e6e7eb]"
                  />
                ) : (
                  <UserIcon className="w-[18px] h-[18px] text-[#1849a9]" />
                )}
              </Link>
            ) : (
              <Link
                to="/auth"
                className="px-3 py-1.5 min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#14161a] text-white text-xs font-semibold shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} items={commandItems} />

      {/* Native-feel Fixed Mobile Bottom Tab Bar — always 5 clean spacious tabs (hidden on Exam screen) */}
      {!pathname.startsWith('/exam/') && (
        <nav
          aria-label="Điều hướng di động"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-lg border-t border-[#e6e7eb] pb-safe shadow-[0_-8px_24px_-16px_rgba(16,24,40,0.16)]"
        >
          <div className="grid grid-cols-5 items-center px-1 py-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[48px] rounded-xl text-[10.5px] font-medium transition-colors ${
                    active ? 'text-[#1849a9] font-semibold' : 'text-[#6e7687]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={reduce ? undefined : 'mobile-bottom-active'}
                      transition={reduce ? { duration: MOTION.reducedFadeMs / 1000 } : MOTION.snap}
                      className="absolute inset-x-1 inset-y-0.5 rounded-xl bg-[#eef4ff]"
                    />
                  )}
                  <Icon className="w-[19px] h-[19px] relative z-10" />
                  <span className="relative z-10 truncate max-w-full px-0.5">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
