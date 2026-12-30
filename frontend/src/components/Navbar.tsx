import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  GraduationCap,
  Layers,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { MOTION } from '@/motion/tokens';
import { PhationButton } from '@/motion/PhationPrimitives';

const NAV_ITEMS = [
  { to: '/', label: 'Tổng quan', icon: GraduationCap },
  { to: '/tests', label: 'Kho đề 2019–2027', icon: Layers },
  { to: '/vocabulary', label: 'Từ vựng & Flashcard', icon: BookOpen },
  { to: '/analytics', label: 'Thống kê', icon: BarChart3 },
];

export function Navbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const reduce = useReducedMotion();

  const items = user?.role === 'ADMIN'
    ? [...NAV_ITEMS, { to: '/admin', label: 'Quản trị', icon: ShieldCheck }]
    : NAV_ITEMS;

  return (
    <header className="sticky top-0 z-40 bg-white/88 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-700 to-sky-500 text-white flex items-center justify-center font-extrabold text-sm shadow-sm shadow-blue-700/20">
            ETS
          </div>
          <div className="leading-tight">
            <div className="font-extrabold text-slate-900 text-base tracking-tight">ETS TOEIC Studio</div>
            <div className="text-[11px] font-medium text-slate-500">2019–2027 · Chuẩn 990</div>
          </div>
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
                className={`relative px-3.5 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                  active ? 'text-blue-700' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={reduce ? undefined : 'navbar-active-pill'}
                    transition={reduce ? { duration: MOTION.reducedFadeMs / 1000 } : MOTION.snap}
                    className="absolute inset-0 bg-blue-50 border border-blue-200/60 rounded-xl"
                  />
                )}
                <Icon className="w-4 h-4 relative z-10" />
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* User Actions */}
        <div className="hidden md:flex items-center gap-2.5">
          {user ? (
            <>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/90 border border-slate-200/80 text-sm">
                <UserIcon className="w-4 h-4 text-blue-700" />
                <span className="font-semibold text-slate-800 max-w-[140px] truncate">{user.fullName}</span>
                {user.role === 'ADMIN' && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-700 text-white">ADMIN</span>
                )}
              </div>
              <PhationButton
                variant="ghost"
                size="sm"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                aria-label="Đăng xuất"
              >
                <LogOut className="w-4 h-4" />
                <span>Đăng xuất</span>
              </PhationButton>
            </>
          ) : (
            <PhationButton variant="primary" size="sm" onClick={() => navigate('/auth')}>
              <LogIn className="w-4 h-4" />
              <span>Đăng nhập / Đăng ký</span>
            </PhationButton>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          className="md:hidden p-2 rounded-xl text-slate-700 hover:bg-slate-100"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Mở menu"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 shadow-lg">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                  active ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <div className="pt-2 border-t border-slate-100">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  logout();
                  setMobileOpen(false);
                  navigate('/');
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <LogOut className="w-4 h-4" />
                <span>Đăng xuất ({user.fullName})</span>
              </button>
            ) : (
              <Link
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-700 text-white"
              >
                <LogIn className="w-4 h-4" />
                <span>Đăng nhập / Đăng ký</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
