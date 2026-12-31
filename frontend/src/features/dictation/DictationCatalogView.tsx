import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Headphones, Keyboard, Search } from 'lucide-react';
import { api } from '@/api/client';
import { SHARED_CONSTANTS } from '@/config/shared';
import { DictationTestSummaryDto } from '@/types';
import { PaginationBar } from '@/components/PaginationBar';
import {
  DigitRoll,
  PhationButton,
  SegmentedPill,
  SpotlightCard,
  StaggerItem,
} from '@/motion/PhationPrimitives';

export function DictationCatalogView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialYear = searchParams.get('year') ? Number(searchParams.get('year')) : 0;
  const [year, setYear] = useState<number>(initialYear);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const { data: tests = [], isLoading } = useQuery({
    queryKey: ['dictation-tests', year || 'all'],
    queryFn: () => api.getDictationTests(year || undefined),
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tests;
    return tests.filter(
      (t) => t.title.toLowerCase().includes(q) || String(t.year).includes(q) || `test ${t.testNumber}`.includes(q)
    );
  }, [tests, query]);

  useEffect(() => {
    setPage(1);
  }, [year, query, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pagedTests = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize]
  );

  const yearOptions = [
    { value: 0, label: 'Tất cả' },
    ...[...SHARED_CONSTANTS.years].reverse().map((y) => ({ value: y, label: String(y) })),
  ];

  const handleSelectYear = (y: number) => {
    setYear(y);
    if (y === 0) searchParams.delete('year');
    else searchParams.set('year', String(y));
    setSearchParams(searchParams, { replace: true });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14161a]">Nghe chép chính tả</h1>
            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[#eef4ff] text-[#1849a9]">
              <DigitRoll value={filtered.length} /> bộ đề
            </span>
          </div>
          <p className="text-sm text-[#525866]">
            Nghe chép từng câu Part 1–4 với 2 chế độ: điền từ hoặc chép cả câu.
          </p>
        </div>

        <div className="relative w-full md:w-44">
          <Search className="w-4 h-4 text-[#6e7687] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm đề..."
            className="pl-9 pr-3 py-2 text-sm bg-white border border-[#e6e7eb] rounded-xl w-full text-[#14161a] placeholder:text-[#6e7687] focus:outline-none focus:ring-2 focus:ring-[#1849a9] focus:border-transparent"
          />
        </div>
      </div>

      <SegmentedPill
        layoutId="dictation-year-filter"
        scrollable
        options={yearOptions}
        value={year}
        onChange={handleSelectYear}
      />

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-[#eceef2] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#e6e7eb] rounded-2xl p-12 text-center text-[#525866]">
          Chưa có bộ đề nghe chép khớp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {pagedTests.map((t: DictationTestSummaryDto, idx: number) => {
            const fillPct = t.totalSegments > 0 ? Math.round((t.completedFillBlank / t.totalSegments) * 100) : 0;
            const fullPct = t.totalSegments > 0 ? Math.round((t.completedFullTyping / t.totalSegments) * 100) : 0;
            return (
              <StaggerItem key={t.testId} index={Math.min(idx, 10)}>
                <SpotlightCard className="h-full">
                  <div className="h-full p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-[#f2f3f5] text-[#14161a]">
                          TOEIC {t.year}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1849a9] tabular-nums">
                          <Headphones className="w-3.5 h-3.5" />
                          {t.totalSegments} câu thoại
                        </span>
                      </div>

                      <h3 className="text-[16px] font-bold text-[#14161a] mt-3 leading-snug">
                        {t.title.replace(/^ETS\s+/i, '')}
                      </h3>

                      <div className="mt-3.5 space-y-2 text-[11.5px]">
                        <div>
                          <div className="flex justify-between text-[#525866] mb-1 tabular-nums">
                            <span>Bản thường (Điền từ)</span>
                            <span className="font-mono font-semibold text-[#14161a]">
                              {t.completedFillBlank}/{t.totalSegments} ({fillPct}%)
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#eef0f4] overflow-hidden">
                            <div
                              className="h-full bg-[#1849a9] origin-left rounded-full"
                              style={{ transform: `scaleX(${Math.max(fillPct / 100, 0.02)})` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-[#525866] mb-1 tabular-nums">
                            <span>Bản khó (Chép cả câu)</span>
                            <span className="font-mono font-semibold text-[#147a4c]">
                              {t.completedFullTyping}/{t.totalSegments} ({fullPct}%)
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#eef0f4] overflow-hidden">
                            <div
                              className="h-full bg-[#147a4c] origin-left rounded-full"
                              style={{ transform: `scaleX(${Math.max(fullPct / 100, 0.02)})` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#f0f1f4] flex items-center justify-end">
                      <PhationButton size="sm" variant="primary" onClick={() => navigate(`/dictation/${t.slug}`)}>
                        <Keyboard className="w-3.5 h-3.5" />
                        <span>Luyện nghe chép</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </PhationButton>
                    </div>
                  </div>
                </SpotlightCard>
              </StaggerItem>
            );
          })}
        </div>
        <PaginationBar
          page={page}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={pageSize}
          onPageChange={setPage}
          pageSizeOptions={[12, 24, 48]}
          onPageSizeChange={setPageSize}
          itemLabel="đề nghe chép"
        />
        </div>
      )}
    </div>
  );
}

