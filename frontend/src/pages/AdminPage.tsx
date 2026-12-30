import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  ShieldAlert,
  Upload,
  Users,
  VolumeX,
} from 'lucide-react';
import { api } from '@/api/client';
import { TestSummaryDto, UserDto } from '@/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';
import {
  DigitRoll,
  PhationButton,
  SegmentedPill,
  SheetModal,
  StaggerItem,
} from '@/motion/PhationPrimitives';
import { PhationSelect } from '@/components/PhationSelect';
import { PaginationBar } from '@/components/PaginationBar';

export function AdminPage() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [tab, setTab] = useState<'tests' | 'users'>('tests');
  const [missingAudioOnly, setMissingAudioOnly] = useState(false);
  const [yearFilter, setYearFilter] = useState<number>(0);
  const [testPage, setTestPage] = useState(1);
  const [testPageSize, setTestPageSize] = useState(15);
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

  const { data: tests = [] } = useQuery({
    queryKey: ['admin-tests'],
    queryFn: api.adminTests,
    enabled: isAdmin,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['admin-users'],
    queryFn: api.adminUsers,
    enabled: isAdmin && tab === 'users',
  });

  const filteredTests = useMemo(() => {
    return tests.filter((t) => {
      if (yearFilter !== 0 && t.year !== yearFilter) return false;
      if (missingAudioOnly && t.hasAudio) return false;
      return true;
    });
  }, [tests, yearFilter, missingAudioOnly]);

  useEffect(() => {
    setTestPage(1);
  }, [yearFilter, missingAudioOnly, testPageSize]);

  const pagedTests = useMemo(
    () => filteredTests.slice((testPage - 1) * testPageSize, testPage * testPageSize),
    [filteredTests, testPage, testPageSize]
  );

  const pagedUsers = useMemo(
    () => users.slice((userPage - 1) * userPageSize, userPage * userPageSize),
    [users, userPage, userPageSize]
  );

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
        <ShieldAlert className="w-12 h-12 text-red-500 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-900">Khu vực chỉ dành cho Quản trị viên</h1>
        <p className="text-sm text-slate-600">Vui lòng đăng nhập bằng tài khoản ADMIN để quản lý bộ đề và tải lên Audio.</p>
        <PhationButton onClick={() => navigate('/auth')}>Đi tới trang Đăng nhập</PhationButton>
      </div>
    );
  }

  const handleTogglePublish = async (t: TestSummaryDto) => {
    try {
      await api.adminUpdateTest(t.id, { published: !t.published });
      pushToast(`Đã ${!t.published ? 'công khai' : 'ẩn'} ${t.title}`, 'success');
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
      pushToast(`Đã tải lên Audio cho ${uploadTarget.title}!`, 'success');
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900">Bảng điều khiển Quản trị (Admin)</h1>
        <p className="text-sm text-slate-600 mt-1">
          Quản lý kho 85 bộ đề TOEIC, kho Audio Cloudflare R2, Nghe chép chính tả và người dùng.
        </p>
      </div>

      {/* KPI Strip */}
      {overview && (
        <div className="space-y-3">
          {overview.r2Enabled && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[#e9f7ee] border border-[#9fd7b5] text-xs text-[#147a4c]">
              <span className="font-bold">
                Cloudflare R2 Audio CDN đang hoạt động · {overview.testsWithQuestionAudio}/{overview.totalTests} đề có Audio từng câu ·{' '}
                {overview.testsWithDictation}/{overview.totalTests} đề Nghe chép ({overview.totalDictationSegments.toLocaleString()} câu thoại)
              </span>
              {overview.r2PublicUrl && <span className="font-mono text-[11px]">{overview.r2PublicUrl}</span>}
            </div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {[
              { label: 'Tổng bộ đề', val: overview.totalTests },
              { label: 'Đã có Audio', val: overview.testsWithAudio },
              { label: 'Nghe chép (đề)', val: overview.testsWithDictation },
              { label: 'Tổng câu hỏi', val: overview.totalQuestions },
              { label: 'Mục từ vựng', val: overview.totalVocabEntries },
              { label: 'Người dùng', val: overview.totalUsers },
            ].map((k, idx) => (
              <StaggerItem key={k.label} index={idx}>
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase text-slate-500">{k.label}</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">
                    <DigitRoll value={k.val} />
                  </div>
                </div>
              </StaggerItem>
            ))}
          </div>
        </div>
      )}

      {/* Year Audio Coverage Overview */}
      {overview && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="text-sm font-bold text-slate-800 mb-3">Độ phủ Audio MP3 theo từng năm</h2>
          <div className="flex overflow-x-auto no-scrollbar gap-2.5 pb-1 sm:grid sm:grid-cols-5 lg:grid-cols-9 sm:overflow-visible">
            {overview.coverageByYear.map((c) => {
              const pct = c.totalTests > 0 ? Math.round((c.testsWithAudio / c.totalTests) * 100) : 0;
              return (
                <button
                  key={c.year}
                  type="button"
                  onClick={() => setYearFilter(yearFilter === c.year ? 0 : c.year)}
                  className={`shrink-0 w-[96px] sm:w-auto p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    yearFilter === c.year ? 'border-[#1849a9] bg-[#eef4ff]' : 'border-[#e6e7eb] bg-[#fafafa] hover:bg-[#f2f3f5]'
                  }`}
                >
                  <div className="font-extrabold text-sm text-slate-900">{c.year}</div>
                  <div className="text-xs font-semibold text-slate-600 tabular-nums mt-0.5">
                    {c.testsWithAudio}/{c.totalTests} đề
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 mt-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${pct === 100 ? 'bg-emerald-500' : pct > 0 ? 'bg-amber-500' : 'bg-rose-400'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <SegmentedPill
        layoutId="admin-tabs"
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { value: 'tests', label: 'Quản lý Bộ đề & Upload Audio', badge: tests.length },
          { value: 'users', label: 'Quản lý Người dùng', badge: overview?.totalUsers },
        ]}
      />

      {tab === 'tests' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMissingAudioOnly((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  missingAudioOnly
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                {missingAudioOnly ? 'Đang lọc: Chỉ đề thiếu Audio' : 'Lọc đề thiếu Audio'}
              </button>
              {yearFilter !== 0 && (
                <button
                  type="button"
                  onClick={() => setYearFilter(0)}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Xóa lọc năm ({yearFilter})
                </button>
              )}
            </div>
            <span className="text-xs text-slate-500 font-semibold">{filteredTests.length} bộ đề</span>
          </div>

          {/* Mobile Card List for Admin Tests */}
          <div className="md:hidden divide-y divide-[#f0f1f4]">
            {pagedTests.map((t) => (
              <div key={t.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#14161a] text-sm">{t.title}</div>
                    <div className="text-xs text-[#6e7687] mt-0.5">{t.totalQuestions} câu</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(t)}
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg cursor-pointer shrink-0 ${
                      t.published ? 'bg-[#eef4ff] text-[#1849a9]' : 'bg-[#f2f3f5] text-[#6e7687]'
                    }`}
                  >
                    {t.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{t.published ? 'Công khai' : 'Ẩn'}</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  {t.hasAudio ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#147a4c] bg-[#e9f7ee] px-2.5 py-1 rounded-full">
                      <Headphones className="w-3.5 h-3.5" />
                      {t.audioFullUrl ? 'Full MP3' : 'Part MP3'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#b45309] bg-[#fef7e6] px-2.5 py-1 rounded-full">
                      <VolumeX className="w-3.5 h-3.5" /> Thiếu Audio
                    </span>
                  )}
                  <PhationButton
                    size="sm"
                    variant={t.hasAudio ? 'secondary' : 'primary'}
                    onClick={() => {
                      setUploadTarget(t);
                      setUploadPart('full');
                      setUploadFile(null);
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t.hasAudio ? 'Đổi Audio' : 'Upload MP3'}</span>
                  </PhationButton>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Bộ đề</th>
                  <th className="px-5 py-3">Trạng thái Audio</th>
                  <th className="px-5 py-3">Hiển thị</th>
                  <th className="px-5 py-3 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedTests.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3 font-bold text-slate-900">
                      {t.title}
                      <span className="ml-2 text-xs font-normal text-slate-400">({t.totalQuestions} câu)</span>
                    </td>
                    <td className="px-5 py-3">
                      {t.hasAudio ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                          <Headphones className="w-3.5 h-3.5" />
                          {t.audioFullUrl ? 'Full MP3' : 'Part MP3'}
                          {Object.keys(t.audioPartUrls || {}).length > 0 && ` (+${Object.keys(t.audioPartUrls).length} Part)`}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-full">
                          <VolumeX className="w-3.5 h-3.5" /> Chưa có Audio
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => handleTogglePublish(t)}
                        className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg cursor-pointer ${
                          t.published ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {t.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{t.published ? 'Công khai' : 'Đang ẩn'}</span>
                      </button>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <PhationButton
                        size="sm"
                        variant={t.hasAudio ? 'secondary' : 'primary'}
                        onClick={() => {
                          setUploadTarget(t);
                          setUploadPart('full');
                          setUploadFile(null);
                        }}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{t.hasAudio ? 'Cập nhật Audio' : 'Upload bù MP3'}</span>
                      </PhationButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-100">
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
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-white border border-[#e6e7eb] rounded-2xl overflow-hidden shadow-2xs">
          {/* Mobile Card List for Admin Users */}
          <div className="md:hidden divide-y divide-[#f0f1f4]">
            {pagedUsers.map((u) => (
              <div key={u.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#14161a] text-sm truncate">{u.fullName}</div>
                    <div className="text-xs text-[#6e7687] truncate">{u.email}</div>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      u.enabled ? 'bg-[#e9f7ee] text-[#147a4c]' : 'bg-[#fdecec] text-[#c4332b]'
                    }`}
                  >
                    {u.enabled ? 'Hoạt động' : 'Đã khóa'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold px-2 py-0.5 rounded bg-[#f2f3f5] text-[#14161a]">
                      {u.role}
                    </span>
                    <span className="text-[#525866] tabular-nums">Mục tiêu {u.targetScore}</span>
                  </div>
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
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Người dùng</th>
                  <th className="px-5 py-3">Mục tiêu</th>
                  <th className="px-5 py-3">Vai trò</th>
                  <th className="px-5 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3">
                      <div className="font-bold text-slate-900">{u.fullName}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-5 py-3 font-semibold tabular-nums">{u.targetScore}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          u.role === 'ADMIN' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          u.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {u.enabled ? 'Hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => handleToggleUser(u, u.role === 'ADMIN' ? 'USER' : 'ADMIN', u.enabled)}
                        className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        Đổi quyền
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleUser(u, u.role, !u.enabled)}
                        className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        {u.enabled ? 'Khóa' : 'Mở khóa'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-100">
            <PaginationBar
              page={userPage}
              totalPages={Math.max(1, Math.ceil(users.length / userPageSize))}
              totalItems={users.length}
              pageSize={userPageSize}
              onPageChange={setUserPage}
              pageSizeOptions={[15, 30, 50]}
              onPageSizeChange={(n) => {
                setUserPageSize(n);
                setUserPage(1);
              }}
              itemLabel="người dùng"
            />
          </div>
        </div>
      )}

      {/* Upload Audio Modal */}
      <SheetModal
        open={!!uploadTarget}
        onClose={() => setUploadTarget(null)}
        title={`Upload Audio MP3 · ${uploadTarget?.title || ''}`}
        subtitle="File âm thanh sẽ được lưu trực tiếp lên Cloudflare R2 CDN (hoặc đĩa cục bộ nếu chưa cấu hình R2)"
      >
        <form onSubmit={handleAudioUpload} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Loại Audio</label>
            <PhationSelect
              value={uploadPart}
              onChange={(v) => setUploadPart(String(v))}
              ariaLabel="Loại Audio"
              className="w-full"
              options={[
                { value: 'full', label: 'Full Listening Audio (Part 1–4)' },
                { value: '1', label: 'Riêng Part 1' },
                { value: '2', label: 'Riêng Part 2' },
                { value: '3', label: 'Riêng Part 3' },
                { value: '4', label: 'Riêng Part 4' },
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Chọn tệp MP3 / M4A / OGG (tối đa 100 MB)</label>
            <input
              type="file"
              accept="audio/*,.mp3,.m4a,.ogg,.wav"
              required
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="w-full text-sm file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 border border-slate-200 rounded-xl p-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <PhationButton variant="secondary" type="button" onClick={() => setUploadTarget(null)}>
              Hủy
            </PhationButton>
            <PhationButton type="submit" loading={uploading} disabled={!uploadFile}>
              <Upload className="w-4 h-4" />
              <span>Tải lên ngay</span>
            </PhationButton>
          </div>
        </form>
      </SheetModal>
    </div>
  );
}
