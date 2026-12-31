import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  LogOut,
  Search,
  ShieldAlert,
  Upload,
  Users,
} from 'lucide-react';
import { api } from '@/api/client';
import { resolveMediaUrl, SHARED_CONSTANTS } from '@/config/shared';
import { TestSummaryDto, UserDto } from '@/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';
import {
  DigitRoll,
  PhationButton,
  SegmentedPill,
  SheetModal,
  SpotlightCard,
  StaggerItem,
} from '@/motion/PhationPrimitives';
import { PhationSelect } from '@/components/PhationSelect';
import { PaginationBar } from '@/components/PaginationBar';

function getInitials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AdminPage() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [tab, setTab] = useState<'tests' | 'users'>('tests');

  // Tests filters & pagination
  const [testQuery, setTestQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<number>(0);
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [testPage, setTestPage] = useState(1);
  const [testPageSize, setTestPageSize] = useState(15);

  // Users filters & pagination
  const [userQuery, setUserQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'' | 'ADMIN' | 'USER'>('');
  const [userPage, setUserPage] = useState(1);
  const [userPageSize, setUserPageSize] = useState(15);

  // Audio upload modal state
  const [uploadTarget, setUploadTarget] = useState<TestSummaryDto | null>(null);
  const [uploadPart, setUploadPart] = useState<string>('full');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const isAdmin = user?.role === 'ADMIN';

  const { data: overview } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: api.adminOverview,
    enabled: isAdmin,
  });

  const { data: tests = [], isLoading: loadingTests } = useQuery({
    queryKey: ['admin-tests'],
    queryFn: api.adminTests,
    enabled: isAdmin,
  });

  const { data: users = [], isLoading: loadingUsers } = useQuery({
    queryKey: ['admin-users'],
    queryFn: api.adminUsers,
    enabled: isAdmin && tab === 'users',
  });

  const filteredTests = useMemo(() => {
    const q = testQuery.trim().toLowerCase();
    return tests.filter((t) => {
      if (yearFilter !== 0 && t.year !== yearFilter) return false;
      if (visibilityFilter === 'published' && !t.published) return false;
      if (visibilityFilter === 'hidden' && t.published) return false;
      if (q) {
        const cleanTitle = t.title.replace(/^ETS\s+/i, '').toLowerCase();
        if (!cleanTitle.includes(q) && !String(t.year).includes(q) && !`test ${t.testNumber}`.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [tests, testQuery, yearFilter, visibilityFilter]);

  const filteredUsers = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (q) {
        const matchName = (u.fullName || '').toLowerCase().includes(q);
        const matchEmail = (u.email || '').toLowerCase().includes(q);
        if (!matchName && !matchEmail) return false;
      }
      return true;
    });
  }, [users, userQuery, roleFilter]);

  useEffect(() => {
    setTestPage(1);
  }, [testQuery, yearFilter, visibilityFilter, testPageSize]);

  useEffect(() => {
    setUserPage(1);
  }, [userQuery, roleFilter, userPageSize]);

  const pagedTests = useMemo(
    () => filteredTests.slice((testPage - 1) * testPageSize, testPage * testPageSize),
    [filteredTests, testPage, testPageSize]
  );

  const pagedUsers = useMemo(
    () => filteredUsers.slice((userPage - 1) * userPageSize, userPage * userPageSize),
    [filteredUsers, userPage, userPageSize]
  );

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
        <ShieldAlert className="w-12 h-12 text-[#c4332b] mx-auto" />
        <h1 className="text-2xl font-extrabold text-[#14161a]">Khu vực chỉ dành cho Quản trị viên</h1>
        <p className="text-sm text-[#525866]">Vui lòng đăng nhập bằng tài khoản ADMIN để tiếp tục.</p>
        <PhationButton onClick={() => navigate('/auth')}>Đi tới trang Đăng nhập</PhationButton>
      </div>
    );
  }

  const handleTogglePublish = async (t: TestSummaryDto) => {
    try {
      const displayTitle = t.title.replace(/^ETS\s+/i, '');
      await api.adminUpdateTest(t.id, { published: !t.published });
      pushToast(`Đã ${!t.published ? 'công khai' : 'ẩn'} ${displayTitle}`, 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-tests'] });
      queryClient.invalidateQueries({ queryKey: ['tests'] });
    } catch (e: any) {
      pushToast(e.message || 'Cập nhật thất bại', 'error');
    }
  };

  const handleAudioUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTarget || !uploadFile) return;
    setUploading(true);
    try {
      const partNum = uploadPart === 'full' ? undefined : Number(uploadPart);
      await api.adminUploadAudio(uploadTarget.id, uploadFile, partNum);
      pushToast(`Đã cập nhật Audio cho ${uploadTarget.title.replace(/^ETS\s+/i, '')}`, 'success');
      setUploadTarget(null);
      setUploadFile(null);
      queryClient.invalidateQueries({ queryKey: ['admin-tests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['tests'] });
    } catch (err: any) {
      pushToast(err.message || 'Tải lên thất bại', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleToggleUser = async (u: UserDto, nextRole: string, nextEnabled: boolean) => {
    try {
      await api.adminUpdateUser(u.id, { role: nextRole, enabled: nextEnabled });
      pushToast(`Đã cập nhật tài khoản ${u.email}`, 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (e: any) {
      pushToast(e.message || 'Không thể cập nhật người dùng', 'error');
    }
  };

  const yearOptions = [
    { value: 0, label: 'Tất cả năm' },
    ...[...SHARED_CONSTANTS.years].reverse().map((y) => ({ value: y, label: `Năm ${y}` })),
  ];

  const handleLogout = async () => {
    await api.logout();
    queryClient.clear();
    pushToast('Đã đăng xuất', 'info');
    navigate('/auth', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#fafafa]">
      {/* Dedicated Standalone Admin Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#e6e7eb]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icon-192.png"
              alt="TOEIC"
              className="w-8 h-8 rounded-lg object-cover shadow-xs shrink-0"
            />
            <span className="font-extrabold text-[#14161a] text-[16px] tracking-tight">TOEIC</span>
            <span className="text-[10.5px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#14161a] text-white">
              ADMIN
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline text-xs font-medium text-[#525866] max-w-[200px] truncate">
              {user?.email}
            </span>
            <PhationButton
              variant="secondary"
              size="sm"
              className="text-[#c4332b] hover:bg-[#fdecec] hover:border-[#f5b4b0]"
              onClick={handleLogout}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </PhationButton>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5 sm:space-y-6">
        {/* Workspace Title & Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">Quản trị</h1>

          <SegmentedPill
            layoutId="admin-tabs"
            scrollable
            className="w-full sm:w-auto"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'tests', label: 'Bộ đề' },
              { value: 'users', label: 'Người dùng' },
            ]}
          />
        </div>

      {/* 3 Core KPI Cards */}
      {overview && (
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {[
            {
              label: 'Người dùng',
              val: overview.totalUsers,
              icon: Users,
              color: 'text-[#1849a9] bg-[#eef4ff]',
            },
            {
              label: 'Bộ đề',
              val: overview.totalTests,
              icon: Layers,
              color: 'text-[#14161a] bg-[#f2f3f5]',
            },
            {
              label: 'Lượt nộp bài',
              val: overview.totalSubmittedAttempts,
              icon: CheckCircle2,
              color: 'text-[#147a4c] bg-[#e9f7ee]',
            },
          ].map((k, idx) => {
            const Icon = k.icon;
            return (
              <StaggerItem key={k.label} index={idx}>
                <SpotlightCard className="p-3.5 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[#525866] leading-snug">{k.label}</span>
                    <div className={`w-8 h-8 rounded-lg ${k.color} hidden sm:flex items-center justify-center shrink-0`}>
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#14161a] mt-2 tabular-nums">
                    <DigitRoll value={k.val} />
                  </div>
                </SpotlightCard>
              </StaggerItem>
            );
          })}
        </div>
      )}

      {/* TAB 1: Tests Management */}
      {tab === 'tests' && (
        <div className="bg-white border border-[#e6e7eb] rounded-2xl overflow-hidden shadow-2xs">
          {/* Toolbar: Search + Year + Visibility */}
          <div className="p-3.5 sm:px-5 sm:py-4 border-b border-[#f0f1f4] flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-4 h-4 text-[#6e7687] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                placeholder="Tìm bộ đề..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#e6e7eb] rounded-xl text-[#14161a] placeholder:text-[#6e7687] focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:ml-auto">
              <PhationSelect
                value={yearFilter}
                onChange={(v) => setYearFilter(Number(v))}
                ariaLabel="Lọc theo năm"
                className="w-full sm:w-36"
                options={yearOptions}
              />
              <PhationSelect
                value={visibilityFilter}
                onChange={(v) => setVisibilityFilter(v as 'all' | 'published' | 'hidden')}
                ariaLabel="Lọc trạng thái hiển thị"
                align="right"
                className="w-full sm:w-40"
                options={[
                  { value: 'all', label: 'Mọi trạng thái' },
                  { value: 'published', label: 'Công khai' },
                  { value: 'hidden', label: 'Đang ẩn' },
                ]}
              />
            </div>
          </div>

          {loadingTests ? (
            <div className="p-10 text-center text-sm text-[#6e7687]">Đang tải danh sách bộ đề...</div>
          ) : filteredTests.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6e7687]">Không tìm thấy bộ đề phù hợp.</div>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className="md:hidden divide-y divide-[#f0f1f4]">
                {pagedTests.map((t) => {
                  const displayTitle = t.title.replace(/^ETS\s+/i, '');
                  return (
                    <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-bold text-[#14161a] text-sm truncate">{displayTitle}</div>
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(t)}
                          className={`mt-1.5 inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg cursor-pointer ${
                            t.published ? 'bg-[#eef4ff] text-[#1849a9]' : 'bg-[#f2f3f5] text-[#6e7687]'
                          }`}
                        >
                          {t.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          <span>{t.published ? 'Công khai' : 'Đang ẩn'}</span>
                        </button>
                      </div>

                      <PhationButton
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setUploadTarget(t);
                          setUploadPart('full');
                          setUploadFile(null);
                        }}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Audio</span>
                      </PhationButton>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#fafafa] text-xs font-bold uppercase text-[#6e7687] border-b border-[#e6e7eb]">
                    <tr>
                      <th className="px-5 py-3">Bộ đề</th>
                      <th className="px-5 py-3">Hiển thị</th>
                      <th className="px-5 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f1f4]">
                    {pagedTests.map((t) => {
                      const displayTitle = t.title.replace(/^ETS\s+/i, '');
                      return (
                        <tr key={t.id} className="hover:bg-[#fafafa] transition-colors">
                          <td className="px-5 py-3 font-semibold text-[#14161a]">{displayTitle}</td>
                          <td className="px-5 py-3">
                            <button
                              type="button"
                              onClick={() => handleTogglePublish(t)}
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                                t.published
                                  ? 'bg-[#eef4ff] text-[#1849a9] hover:bg-[#dbe6fe]'
                                  : 'bg-[#f2f3f5] text-[#6e7687] hover:bg-[#e6e7eb]'
                              }`}
                            >
                              {t.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              <span>{t.published ? 'Công khai' : 'Đang ẩn'}</span>
                            </button>
                          </td>
                          <td className="px-5 py-3 text-right">
                            <PhationButton
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setUploadTarget(t);
                                setUploadPart('full');
                                setUploadFile(null);
                              }}
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>Đổi Audio</span>
                            </PhationButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="px-4 sm:px-5 py-3.5 border-t border-[#f0f1f4]">
                <PaginationBar
                  page={testPage}
                  totalPages={Math.max(1, Math.ceil(filteredTests.length / testPageSize))}
                  totalItems={filteredTests.length}
                  pageSize={testPageSize}
                  onPageChange={setTestPage}
                  pageSizeOptions={[15, 30, 50]}
                  onPageSizeChange={setTestPageSize}
                  itemLabel="bộ đề"
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: Users Management */}
      {tab === 'users' && (
        <div className="bg-white border border-[#e6e7eb] rounded-2xl overflow-hidden shadow-2xs">
          {/* Toolbar: Search + Role Filter */}
          <div className="p-3.5 sm:px-5 sm:py-4 border-b border-[#f0f1f4] flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-4 h-4 text-[#6e7687] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="Tìm tên hoặc email..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#e6e7eb] rounded-xl text-[#14161a] placeholder:text-[#6e7687] focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
              />
            </div>

            <div className="sm:ml-auto">
              <PhationSelect
                value={roleFilter}
                onChange={(v) => setRoleFilter(v as '' | 'ADMIN' | 'USER')}
                ariaLabel="Lọc theo vai trò"
                align="right"
                className="w-full sm:w-40"
                options={[
                  { value: '', label: 'Mọi vai trò' },
                  { value: 'ADMIN', label: 'ADMIN' },
                  { value: 'USER', label: 'USER' },
                ]}
              />
            </div>
          </div>

          {loadingUsers ? (
            <div className="p-10 text-center text-sm text-[#6e7687]">Đang tải danh sách người dùng...</div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6e7687]">Không tìm thấy người dùng phù hợp.</div>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className="md:hidden divide-y divide-[#f0f1f4]">
                {pagedUsers.map((u) => {
                  const isSelf = u.id === user?.id;
                  const avatar = resolveMediaUrl(u.avatarUrl);
                  return (
                    <div key={u.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-[#eef4ff] text-[#1849a9] text-xs font-bold flex items-center justify-center overflow-hidden shrink-0 border border-[#e6e7eb]">
                            {avatar ? (
                              <img src={avatar} alt={u.fullName} className="w-full h-full object-cover" />
                            ) : (
                              <span>{getInitials(u.fullName)}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[#14161a] text-sm truncate flex items-center gap-1.5">
                              <span className="truncate">{u.fullName}</span>
                              {isSelf && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#f2f3f5] text-[#525866] shrink-0">
                                  Bạn
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#6e7687] truncate">{u.email}</div>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            u.enabled ? 'bg-[#e9f7ee] text-[#147a4c]' : 'bg-[#fdecec] text-[#c4332b]'
                          }`}
                        >
                          {u.enabled ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                        <span
                          className={`font-mono font-semibold px-2 py-0.5 rounded ${
                            u.role === 'ADMIN' ? 'bg-[#14161a] text-white' : 'bg-[#f2f3f5] text-[#525866]'
                          }`}
                        >
                          {u.role}
                        </span>
                        {!isSelf && (
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleToggleUser(u, u.role === 'ADMIN' ? 'USER' : 'ADMIN', u.enabled)}
                              className="font-semibold text-[#1849a9] cursor-pointer py-1"
                            >
                              Đổi quyền
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleUser(u, u.role, !u.enabled)}
                              className="font-semibold text-[#c4332b] cursor-pointer py-1"
                            >
                              {u.enabled ? 'Khóa' : 'Mở khóa'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#fafafa] text-xs font-bold uppercase text-[#6e7687] border-b border-[#e6e7eb]">
                    <tr>
                      <th className="px-5 py-3">Người dùng</th>
                      <th className="px-5 py-3">Vai trò</th>
                      <th className="px-5 py-3">Trạng thái</th>
                      <th className="px-5 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f1f4]">
                    {pagedUsers.map((u) => {
                      const isSelf = u.id === user?.id;
                      const avatar = resolveMediaUrl(u.avatarUrl);
                      return (
                        <tr key={u.id} className="hover:bg-[#fafafa] transition-colors">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-[#eef4ff] text-[#1849a9] text-xs font-bold flex items-center justify-center overflow-hidden shrink-0 border border-[#e6e7eb]">
                                {avatar ? (
                                  <img src={avatar} alt={u.fullName} className="w-full h-full object-cover" />
                                ) : (
                                  <span>{getInitials(u.fullName)}</span>
                                )}
                              </div>
                              <div>
                                <div className="font-semibold text-[#14161a] flex items-center gap-1.5">
                                  <span>{u.fullName}</span>
                                  {isSelf && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#f2f3f5] text-[#525866]">
                                      Bạn
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[#6e7687]">{u.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`text-xs font-mono font-semibold px-2 py-0.5 rounded ${
                                u.role === 'ADMIN' ? 'bg-[#14161a] text-white' : 'bg-[#f2f3f5] text-[#525866]'
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                                u.enabled ? 'bg-[#e9f7ee] text-[#147a4c]' : 'bg-[#fdecec] text-[#c4332b]'
                              }`}
                            >
                              {u.enabled ? 'Hoạt động' : 'Đã khóa'}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right">
                            {isSelf ? (
                              <span className="text-xs text-[#9aa2b1]">—</span>
                            ) : (
                              <div className="inline-flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleToggleUser(u, u.role === 'ADMIN' ? 'USER' : 'ADMIN', u.enabled)}
                                  className="text-xs font-semibold text-[#1849a9] hover:underline cursor-pointer"
                                >
                                  Đổi quyền
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleUser(u, u.role, !u.enabled)}
                                  className="text-xs font-semibold text-[#c4332b] hover:underline cursor-pointer"
                                >
                                  {u.enabled ? 'Khóa' : 'Mở khóa'}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="px-4 sm:px-5 py-3.5 border-t border-[#f0f1f4]">
                <PaginationBar
                  page={userPage}
                  totalPages={Math.max(1, Math.ceil(filteredUsers.length / userPageSize))}
                  totalItems={filteredUsers.length}
                  pageSize={userPageSize}
                  onPageChange={setUserPage}
                  pageSizeOptions={[15, 30, 50]}
                  onPageSizeChange={setUserPageSize}
                  itemLabel="người dùng"
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* Upload Audio Modal */}
      <SheetModal
        open={!!uploadTarget}
        onClose={() => setUploadTarget(null)}
        title={`Cập nhật Audio · ${uploadTarget?.title.replace(/^ETS\s+/i, '') || ''}`}
      >
        <form onSubmit={handleAudioUpload} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Phạm vi Audio</label>
            <PhationSelect
              value={uploadPart}
              onChange={(v) => setUploadPart(String(v))}
              ariaLabel="Phạm vi Audio"
              className="w-full"
              options={[
                { value: 'full', label: 'Full Listening (Part 1–4)' },
                { value: '1', label: 'Part 1' },
                { value: '2', label: 'Part 2' },
                { value: '3', label: 'Part 3' },
                { value: '4', label: 'Part 4' },
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Tệp âm thanh (MP3 / M4A / OGG)</label>
            <input
              type="file"
              accept="audio/*,.mp3,.m4a,.ogg,.wav"
              required
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="w-full text-sm file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs font-semibold file:bg-[#eef4ff] file:text-[#1849a9] hover:file:bg-[#dbe6fe] border border-[#e6e7eb] rounded-xl p-2"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <PhationButton variant="secondary" type="button" className="w-full sm:w-auto" onClick={() => setUploadTarget(null)}>
              Hủy
            </PhationButton>
            <PhationButton type="submit" className="w-full sm:w-auto" loading={uploading} disabled={!uploadFile}>
              <Upload className="w-4 h-4" />
              <span>Tải lên</span>
            </PhationButton>
          </div>
        </form>
      </SheetModal>
      </div>
    </div>
  );
}
