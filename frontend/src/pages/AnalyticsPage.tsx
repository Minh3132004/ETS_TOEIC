import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowRight, Award, BarChart3, CheckCircle2, Clock, Target } from 'lucide-react';
import { api } from '@/api/client';
import { getPartMeta } from '@/config/shared';
import { DigitRoll, PhationButton, SpotlightCard, StaggerItem } from '@/motion/PhationPrimitives';
import { useAuthStore } from '@/store/useAuthStore';

export function AnalyticsPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const { data: overview, isLoading } = useQuery({
    queryKey: ['analytics'],
    queryFn: api.getAnalytics,
  });

  if (isLoading) {
    return <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-600">Đang phân tích dữ liệu học tập...</div>;
  }

  const trendData = (overview?.scoreTrend || []).map((p, i) => ({
    name: `#${i + 1}`,
    title: p.testTitle,
    total: p.totalScore,
    listening: p.listeningScore,
    reading: p.readingScore,
    accuracy: p.accuracyPercent,
  }));

  const partData = (overview?.partStats || []).map((ps) => ({
    name: `Part ${ps.partNumber}`,
    partNumber: ps.partNumber,
    accuracy: ps.accuracyPercent,
    correct: ps.totalCorrect,
    total: ps.totalQuestions,
  }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">Phân tích kết quả & Điểm yếu theo Part</h1>
          <p className="text-sm text-[#525866] mt-1">
            {user
              ? `Hồ sơ học tập của ${user.fullName} · Mục tiêu: ${overview?.targetScore ?? user.targetScore}/990`
              : 'Thống kê phiên Khách hiện tại — đăng nhập để đồng bộ dài hạn trên mọi thiết bị.'}
          </p>
        </div>
        <PhationButton className="w-full sm:w-auto" onClick={() => navigate('/tests')}>
          <span>Làm đề thi mới</span>
          <ArrowRight className="w-4 h-4" />
        </PhationButton>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Điểm Full Test cao nhất',
            value: overview?.highestScore ?? 0,
            suffix: '/990',
            icon: Award,
            color: 'text-blue-700 bg-blue-50',
          },
          {
            label: 'Độ chính xác trung bình',
            value: `${overview?.overallAccuracyPercent ?? 0}%`,
            suffix: `${overview?.totalQuestionsAnswered ?? 0} câu`,
            icon: CheckCircle2,
            color: 'text-emerald-700 bg-emerald-50',
          },
          {
            label: 'Mục tiêu TOEIC',
            value: overview?.targetScore ?? 750,
            suffix: '/990',
            icon: Target,
            color: 'text-indigo-700 bg-indigo-50',
          },
          {
            label: 'Tổng bài đã nộp',
            value: overview?.totalAttempts ?? 0,
            suffix: `${overview?.completedFullTests ?? 0} Full Test`,
            icon: BarChart3,
            color: 'text-amber-700 bg-amber-50',
          },
        ].map((k, idx) => {
          const Icon = k.icon;
          return (
            <StaggerItem key={k.label} index={idx}>
              <SpotlightCard className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-[#525866] leading-snug">{k.label}</span>
                  <div className={`w-8 h-8 rounded-lg ${k.color} flex items-center justify-center shrink-0`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#14161a] mt-2.5 flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-1.5">
                  <DigitRoll value={k.value} />
                  <span className="text-[11.5px] sm:text-xs font-mono text-[#6e7687] font-normal">{k.suffix}</span>
                </div>
              </SpotlightCard>
            </StaggerItem>
          );
        })}
      </div>

      {/* Weakest Parts Recommendation */}
      {overview && overview.weakestParts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-amber-950 text-sm">Gợi ý cải thiện điểm yếu trọng tâm</div>
              <p className="text-xs text-amber-900 mt-1">
                Dựa trên lịch sử làm bài, bạn nên ưu tiên luyện thêm:{' '}
                <strong>
                  {overview.weakestParts.map((p) => getPartMeta(p)?.titleVi || `Part ${p}`).join(' và ')}
                </strong>
                .
              </p>
            </div>
          </div>
          <PhationButton size="sm" onClick={() => navigate('/tests')}>
            Chọn đề luyện Part này
          </PhationButton>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Part 1-7 Accuracy */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs">
          <h2 className="text-lg font-bold text-slate-900">Độ chính xác theo từng Part (1–7)</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Tỷ lệ trả lời đúng (%) tổng hợp từ tất cả các bài đã nộp</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={partData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip
                  formatter={(v: any, _n: any, item: any) => [
                    `${v}% (${item.payload.correct}/${item.payload.total} câu)`,
                    'Độ chính xác',
                  ]}
                />
                <Bar dataKey="accuracy" radius={[8, 8, 0, 0]}>
                  {partData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.accuracy >= 80 ? '#147a4c' : entry.accuracy >= 55 ? '#1849a9' : '#b45309'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Score Trend */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs">
          <h2 className="text-lg font-bold text-slate-900">Xu hướng điểm số qua các bài thi</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Thang điểm quy đổi ETS 990 theo thời gian</p>
          {trendData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              Hoàn thành ít nhất 1 bài thi để hiển thị biểu đồ xu hướng.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <defs>
                    <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 990]} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="total" name="Tổng điểm" stroke="#1d4ed8" strokeWidth={2.5} fill="url(#scoreFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Attempt History — Mobile Cards + Desktop Table */}
      <div className="bg-white border border-[#e6e7eb] rounded-2xl overflow-hidden shadow-2xs">
        <div className="px-4 sm:px-6 py-4 border-b border-[#f0f1f4] flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-bold text-[#14161a]">Lịch sử làm bài gần đây</h2>
          <span className="text-xs text-[#6e7687] font-medium tabular-nums">
            {overview?.recentAttempts.length || 0} phiên
          </span>
        </div>

        {!overview || overview.recentAttempts.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#525866]">
            Bạn chưa thực hiện bài thi nào. Hãy bắt đầu ngay tại{' '}
            <Link to="/tests" className="text-[#1849a9] font-semibold hover:underline">
              Kho đề ETS 2019–2027
            </Link>
            !
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#f0f1f4]">
              {overview.recentAttempts.map((a) => (
                <div key={a.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[#14161a] text-sm leading-snug">{a.testTitle}</div>
                      <div className="text-xs text-[#6e7687] flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{new Date(a.startedAt).toLocaleString('vi-VN')}</span>
                      </div>
                    </div>
                    {a.status === 'SUBMITTED' ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#e9f7ee] text-[#147a4c] shrink-0">
                        {a.totalScore}/990
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#fef7e6] text-[#b45309] shrink-0">
                        Đang làm
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <div className="flex items-center gap-2 text-[#525866]">
                      <span className="px-2 py-0.5 rounded bg-[#f2f3f5] font-medium">
                        {a.mode === 'FULL_TEST' ? 'Full Test' : `Part ${a.selectedParts.join(',')}`}
                      </span>
                      <span className="tabular-nums">
                        {a.status === 'SUBMITTED' ? `${a.totalCorrect}/${a.totalQuestions} đúng` : `${a.totalAnswered} câu`}
                      </span>
                    </div>
                    {a.status === 'SUBMITTED' ? (
                      <Link to={`/review/${a.id}`} className="font-bold text-[#1849a9]">
                        Lời giải →
                      </Link>
                    ) : (
                      <Link to={`/exam/${a.id}`} className="font-bold text-[#b45309]">
                        Làm tiếp →
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Bộ đề</th>
                  <th className="px-5 py-3">Chế độ</th>
                  <th className="px-5 py-3">Trạng thái</th>
                  <th className="px-5 py-3">Kết quả</th>
                  <th className="px-5 py-3">Điểm 990</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.recentAttempts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900">{a.testTitle}</div>
                      <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3" />
                        {new Date(a.startedAt).toLocaleString('vi-VN')}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {a.mode === 'FULL_TEST' ? 'Full Test' : `Part ${a.selectedParts.join(',')}`}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      {a.status === 'SUBMITTED' ? (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
                          Đã nộp
                        </span>
                      ) : (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700">
                          Đang làm dở
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 tabular-nums font-semibold text-slate-700">
                      {a.status === 'SUBMITTED' ? `${a.totalCorrect}/${a.totalQuestions} đúng` : `${a.totalAnswered} đã chọn`}
                    </td>
                    <td className="px-5 py-3.5 tabular-nums font-extrabold text-blue-700">
                      {a.status === 'SUBMITTED' ? a.totalScore : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {a.status === 'SUBMITTED' ? (
                        <Link
                          to={`/review/${a.id}`}
                          className="text-xs font-bold text-blue-700 hover:text-blue-900 hover:underline"
                        >
                          Xem lời giải →
                        </Link>
                      ) : (
                        <Link
                          to={`/exam/${a.id}`}
                          className="text-xs font-bold text-amber-700 hover:text-amber-900 hover:underline"
                        >
                          Làm tiếp →
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
