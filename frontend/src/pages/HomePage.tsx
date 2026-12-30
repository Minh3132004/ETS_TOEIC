import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookMarked, BookOpen, Headphones, Trophy } from 'lucide-react';
import { api } from '@/api/client';
import {
  DigitRoll,
  PhationButton,
  SpotlightCard,
  StaggerItem,
} from '@/motion/PhationPrimitives';

const CEFR_TOEIC_ROWS = [
  { level: 'C1', total: 945, listening: 490, reading: 455, badge: 'bg-[#f5f3ff] text-[#6d28d9] border-[#ddd6fe]' },
  { level: 'B2', total: 785, listening: 400, reading: 385, badge: 'bg-[#eef2ff] text-[#4338ca] border-[#c7d2fe]' },
  { level: 'B1', total: 550, listening: 275, reading: 275, badge: 'bg-[#eef4ff] text-[#1849a9] border-[#c7d7fe]' },
  { level: 'A2', total: 225, listening: 110, reading: 115, badge: 'bg-[#ecfdf5] text-[#0f766e] border-[#a7f3d0]' },
  { level: 'A1', total: 120, listening: 60, reading: 60, badge: 'bg-[#e9f7ee] text-[#147a4c] border-[#bfe8cd]' },
];

export function HomePage() {
  const navigate = useNavigate();

  const { data: collections = [], isLoading } = useQuery({
    queryKey: ['collections'],
    queryFn: api.getCollections,
  });

  const { data: analytics } = useQuery({
    queryKey: ['analytics'],
    queryFn: api.getAnalytics,
  });

  const totalTests = collections.reduce((s, c) => s + c.testCount, 0);
  const hasHistory = Boolean(analytics && analytics.totalAttempts > 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
      {/* Direct Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">
          Luyện thi TOEIC
        </h1>

        <div className="grid grid-cols-2 sm:flex flex-wrap items-center gap-2.5">
          <PhationButton variant="primary" onClick={() => navigate('/tests')}>
            <span>Kho {totalTests || 85} đề</span>
            <ArrowRight className="w-4 h-4" />
          </PhationButton>
          <PhationButton variant="secondary" onClick={() => navigate('/dictation')}>
            <Headphones className="w-4 h-4 text-[#1849a9]" />
            <span>Nghe chép</span>
          </PhationButton>
          <PhationButton variant="secondary" onClick={() => navigate('/grammar')}>
            <BookMarked className="w-4 h-4 text-[#1849a9]" />
            <span>Ngữ pháp</span>
          </PhationButton>
          <PhationButton variant="secondary" onClick={() => navigate('/vocabulary')}>
            <BookOpen className="w-4 h-4 text-[#525866]" />
            <span>Từ vựng</span>
          </PhationButton>
        </div>
      </div>

      {/* Real User Progress Strip — only shown if user has actually taken a test */}
      {hasHistory && analytics && (
        <Link
          to="/analytics"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white border border-[#e6e7eb] hover:border-[#cfd4de] transition-colors"
        >
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#14161a]">
              <Trophy className="w-4 h-4 text-[#1849a9]" />
              <DigitRoll value={analytics.highestScore ?? 0} />
              <span className="text-xs font-normal text-[#6e7687]">/990</span>
            </span>
            <span className="text-xs text-[#525866] tabular-nums">
              Đã làm <strong className="text-[#14161a]">{analytics.totalAttempts}</strong> bài
            </span>
            <span className="text-xs text-[#525866] tabular-nums">
              Chính xác <strong className="text-[#147a4c]">{analytics.overallAccuracyPercent}%</strong>
            </span>
          </div>
          <span className="text-xs font-semibold text-[#1849a9] inline-flex items-center gap-1">
            Thống kê <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>
      )}

      {/* Direct Year Collections Grid (2019–2027) */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-bold text-[#14161a]">Chọn bộ đề theo năm</h2>
          <Link
            to="/tests"
            className="text-xs sm:text-sm font-semibold text-[#1849a9] hover:text-[#143b8a] inline-flex items-center gap-1"
          >
            <span>Tất cả</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
              <div key={i} className="h-24 rounded-2xl bg-[#eceef2] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {collections.map((col, idx) => (
              <StaggerItem key={col.year} index={idx}>
                <SpotlightCard className="h-full">
                  <Link
                    to={`/tests?year=${col.year}`}
                    className="flex items-center justify-between gap-3 p-4 sm:p-5 h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1849a9]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#f2f3f5] border border-[#e6e7eb] text-[#14161a] font-mono font-semibold text-sm flex items-center justify-center shrink-0 group-hover:bg-[#14161a] group-hover:text-white group-hover:border-[#14161a] transition-colors duration-200">
                        {col.year}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-[#14161a] text-[15px] leading-snug truncate">
                          {col.title.replace(/^ETS\s+/i, '')}
                        </h3>
                        <div className="text-xs text-[#6e7687] mt-1 tabular-nums">
                          {col.testCount} đề
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#9aa2b1] group-hover:text-[#14161a] group-hover:translate-x-0.5 transition-all duration-200 shrink-0" />
                  </Link>
                </SpotlightCard>
              </StaggerItem>
            ))}
          </div>
        )}
      </section>

      {/* TOEIC ↔ CEFR Score Conversion Table (Listening & Reading) */}
      <section className="space-y-3.5">
        <h2 className="text-base sm:text-lg font-bold text-[#14161a]">
          Bảng quy đổi điểm TOEIC sang CEFR
        </h2>

        <div className="bg-white border border-[#e6e7eb] rounded-2xl overflow-hidden shadow-[0_12px_32px_-24px_rgba(16,24,40,0.16)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-[#f5f7fb] border-b border-[#e6e7eb] text-xs font-bold text-[#14161a]">
                  <th className="px-5 py-3.5">CEFR</th>
                  <th className="px-5 py-3.5">Nghe + Đọc</th>
                  <th className="px-5 py-3.5">Nghe</th>
                  <th className="px-5 py-3.5">Đọc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f1f4] tabular-nums">
                {CEFR_TOEIC_ROWS.map((row) => (
                  <tr key={row.level} className="hover:bg-[#fafafa] transition-colors">
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center justify-center min-w-[34px] text-xs font-mono font-bold px-2 py-0.5 rounded-md border ${row.badge}`}
                      >
                        {row.level}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-[#14161a]">{row.total}</td>
                    <td className="px-5 py-3.5 text-[#525866]">{row.listening}</td>
                    <td className="px-5 py-3.5 text-[#525866]">{row.reading}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
