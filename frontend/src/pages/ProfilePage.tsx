import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  Target,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { api } from '@/api/client';
import { resolveMediaUrl } from '@/config/shared';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';
import { AnalyticsContent } from '@/pages/AnalyticsPage';
import { DigitRoll, PhationButton, SegmentedPill } from '@/motion/PhationPrimitives';

type ProfileTab = 'stats' | 'info';

function getInitials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function ProfilePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, setUser, logout } = useAuthStore();
  const pushToast = useToastStore((s) => s.push);

  const rawTab = searchParams.get('tab');
  const [tab, setTab] = useState<ProfileTab>(
    rawTab === 'info' || rawTab === 'password' ? 'info' : 'stats'
  );

  // Profile Info state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [targetScore, setTargetScore] = useState<number>(user?.targetScore || 750);
  const [savingProfile, setSavingProfile] = useState(false);

  // Avatar upload state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);

  // Sync latest user profile from server when logged in
  useEffect(() => {
    if (!user) return;
    let active = true;
    api
      .me()
      .then((fresh) => {
        if (!active) return;
        setUser(fresh);
        setFullName(fresh.fullName);
        setTargetScore(fresh.targetScore);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setTargetScore(user.targetScore);
    }
  }, [user?.fullName, user?.targetScore]);

  const handleTabChange = (next: ProfileTab) => {
    setTab(next);
    const sp = new URLSearchParams(searchParams);
    if (next === 'stats') sp.delete('tab');
    else sp.set('tab', next);
    setSearchParams(sp, { replace: true });
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      pushToast('Ảnh đại diện tối đa 5 MB', 'error');
      return;
    }
    setUploadingAvatar(true);
    try {
      const updated = await api.uploadAvatar(file);
      setUser(updated);
      pushToast('Đã cập nhật ảnh đại diện', 'success');
    } catch (err: any) {
      pushToast(err.message || 'Không thể tải ảnh đại diện', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user?.avatarUrl || uploadingAvatar) return;
    setUploadingAvatar(true);
    try {
      const updated = await api.deleteAvatar();
      setUser(updated);
      pushToast('Đã xóa ảnh đại diện', 'info');
    } catch (err: any) {
      pushToast(err.message || 'Không thể xóa ảnh đại diện', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      pushToast('Vui lòng nhập họ và tên', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await api.updateProfile({ fullName: fullName.trim(), targetScore });
      setUser(updated);
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      pushToast('Đã lưu thông tin hồ sơ', 'success');
    } catch (err: any) {
      pushToast(err.message || 'Không thể cập nhật hồ sơ', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      pushToast('Mật khẩu mới phải từ 6 ký tự trở lên', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      pushToast('Mật khẩu xác nhận không khớp', 'error');
      return;
    }
    setSavingPwd(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      pushToast('Đổi mật khẩu thành công!', 'success');
    } catch (err: any) {
      pushToast(err.message || 'Không thể đổi mật khẩu', 'error');
    } finally {
      setSavingPwd(false);
    }
  };

  const avatarSrc = resolveMediaUrl(user?.avatarUrl);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5 sm:space-y-6">
      {/* Hidden shared file input for avatar upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleAvatarFile}
        className="hidden"
      />

      {/* Profile Header Card */}
      <div className="bg-white border border-[#e6e7eb] rounded-2xl p-5 sm:p-6 shadow-[0_12px_32px_-24px_rgba(16,24,40,0.16)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {user ? (
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              title="Đổi ảnh đại diện"
              className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-[#e6e7eb] bg-[#eef4ff] text-[#1849a9] font-extrabold text-xl flex items-center justify-center shrink-0 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1849a9]"
            >
              {avatarSrc ? (
                <img src={avatarSrc} alt={user.fullName} className="w-full h-full object-cover" />
              ) : (
                <span>{getInitials(user.fullName)}</span>
              )}
              <span className="absolute inset-0 bg-[#14161a]/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                {uploadingAvatar ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Camera className="w-5 h-5" />
                )}
              </span>
            </button>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#14161a] truncate">{user.fullName}</h1>
                {user.role === 'ADMIN' && (
                  <span className="text-[10.5px] font-mono font-semibold px-2 py-0.5 rounded bg-[#14161a] text-white">
                    ADMIN
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-[#6e7687] truncate">{user.email}</p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-[#525866]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#eef4ff] text-[#1849a9] font-semibold tabular-nums">
                  <Target className="w-3 h-3" />
                  Mục tiêu {user.targetScore}/990
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#14161a]">Hồ sơ &amp; Thống kê</h1>
            <p className="text-xs sm:text-sm text-[#525866]">
              Đăng nhập để đồng bộ lịch sử thi, đổi ảnh đại diện và quản lý tài khoản.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
          {!user ? (
            <PhationButton variant="secondary" size="sm" className="flex-1 sm:flex-none" onClick={() => navigate('/auth')}>
              <LogIn className="w-4 h-4" />
              <span>Đăng nhập</span>
            </PhationButton>
          ) : (
            <>
              {user.role === 'ADMIN' && (
                <PhationButton variant="secondary" size="sm" className="flex-1 sm:flex-none" onClick={() => navigate('/admin')}>
                  <ShieldCheck className="w-4 h-4 text-[#1849a9]" />
                  <span>Quản trị</span>
                </PhationButton>
              )}
              <PhationButton
                variant="secondary"
                size="sm"
                className="flex-1 sm:flex-none text-[#c4332b] hover:bg-[#fdecec] hover:border-[#f5b4b0]"
                onClick={() => {
                  logout();
                  queryClient.clear();
                  pushToast('Đã đăng xuất', 'info');
                  navigate('/');
                }}
              >
                <LogOut className="w-4 h-4" />
                <span>Đăng xuất</span>
              </PhationButton>
            </>
          )}
          <PhationButton size="sm" className="flex-1 sm:flex-none" onClick={() => navigate('/tests')}>
            <span>Làm đề mới</span>
            <ArrowRight className="w-4 h-4" />
          </PhationButton>
        </div>
      </div>

      {/* Mode Tabs */}
      <SegmentedPill
        layoutId="profile-page-tabs"
        scrollable
        value={tab}
        onChange={handleTabChange}
        options={[
          { value: 'stats', label: 'Thống kê học tập' },
          { value: 'info', label: 'Thông tin cá nhân' },
        ]}
      />

      {/* TAB 1: Analytics & History */}
      {tab === 'stats' && <AnalyticsContent />}

      {/* TAB 2: Profile Info (Left) + Change Password (Right) */}
      {tab === 'info' && (
        !user ? (
          <div className="max-w-lg bg-white border border-[#e6e7eb] rounded-2xl p-8 text-center space-y-4">
            <UserIcon className="w-10 h-10 text-[#1849a9] mx-auto" />
            <h2 className="text-lg font-bold text-[#14161a]">Đăng nhập để quản lý hồ sơ</h2>
            <p className="text-sm text-[#525866]">
              Cập nhật họ tên, ảnh đại diện, mục tiêu điểm và đổi mật khẩu tài khoản.
            </p>
            <PhationButton onClick={() => navigate('/auth')}>Đăng nhập ngay</PhationButton>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Avatar, Email, Full Name, Target Score */}
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-7 bg-white border border-[#e6e7eb] rounded-2xl p-5 sm:p-6 space-y-5 shadow-2xs"
            >
              {/* Avatar Row */}
              <div className="flex flex-wrap items-center gap-4 pb-5 border-b border-[#f0f1f4]">
                <div className="w-16 h-16 rounded-2xl overflow-hidden border border-[#e6e7eb] bg-[#eef4ff] text-[#1849a9] font-extrabold text-lg flex items-center justify-center shrink-0">
                  {avatarSrc ? (
                    <img src={avatarSrc} alt={user.fullName} className="w-full h-full object-cover" />
                  ) : (
                    <span>{getInitials(user.fullName)}</span>
                  )}
                </div>
                <div className="space-y-1.5">
                  <div className="text-sm font-bold text-[#14161a]">Ảnh đại diện</div>
                  <p className="text-xs text-[#6e7687]">JPG, PNG, WebP hoặc GIF (tối đa 5 MB).</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <PhationButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={uploadingAvatar}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Tải ảnh mới</span>
                    </PhationButton>
                    {user.avatarUrl && (
                      <PhationButton
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={uploadingAvatar}
                        onClick={handleRemoveAvatar}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-[#c4332b]" />
                        <span className="text-[#c4332b]">Xóa ảnh</span>
                      </PhationButton>
                    )}
                  </div>
                </div>
              </div>

              {/* Email (read-only) */}
              <div>
                <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Email</label>
                <input
                  type="email"
                  value={user.email}
                  disabled
                  className="w-full px-3.5 py-2.5 text-sm border border-[#e6e7eb] rounded-xl bg-[#fafafa] text-[#6e7687]"
                />
              </div>

              {/* Full Name */}
              <div>
                <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Họ và tên</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                />
              </div>

              {/* Target Score */}
              <div className="p-4 rounded-xl bg-[#fafafa] border border-[#e6e7eb] space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#14161a]">
                  <span className="inline-flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-[#1849a9]" /> Mục tiêu điểm TOEIC
                  </span>
                  <span className="text-base font-extrabold text-[#1849a9] font-mono tabular-nums">
                    <DigitRoll value={targetScore} /> / 990
                  </span>
                </div>
                <input
                  type="range"
                  min={450}
                  max={990}
                  step={5}
                  value={targetScore}
                  onChange={(e) => setTargetScore(Number(e.target.value))}
                  className="w-full accent-[#1849a9] cursor-pointer"
                />
              </div>

              <div className="flex justify-end pt-1">
                <PhationButton type="submit" className="w-full sm:w-auto" loading={savingProfile}>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Lưu thay đổi</span>
                </PhationButton>
              </div>
            </form>

            {/* Right: Change Password */}
            <form
              onSubmit={handleChangePassword}
              className="lg:col-span-5 bg-white border border-[#e6e7eb] rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#f0f1f4]">
                <h2 className="text-sm sm:text-base font-bold text-[#14161a] inline-flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#1849a9]" />
                  <span>Đổi mật khẩu</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#525866] hover:text-[#14161a] cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPwd ? 'Ẩn' : 'Hiện'}</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Mật khẩu hiện tại</label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Nhập mật khẩu hiện tại"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Mật khẩu mới</label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Nhập lại mật khẩu mới</label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                />
              </div>

              <div className="flex justify-end pt-1">
                <PhationButton type="submit" className="w-full sm:w-auto" loading={savingPwd}>
                  <KeyRound className="w-4 h-4" />
                  <span>Cập nhật mật khẩu</span>
                </PhationButton>
              </div>
            </form>
          </div>
        )
      )}
    </div>
  );
}
