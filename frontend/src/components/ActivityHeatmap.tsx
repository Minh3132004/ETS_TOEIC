import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CalendarDays, Flame, LogIn, Trophy } from 'lucide-react';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/useAuthStore';
import { MOTION as BASE_MOTION } from '@/motion/tokens';
import type { ActivityDayDto } from '@/types';

export const MOTION = {
  tooltipInMs: 160,
  tooltipOutMs: 110,
  gridFadeMs: 220,
  reducedFadeMs: BASE_MOTION.reducedFadeMs,
  enter: BASE_MOTION.enter,
  fade: BASE_MOTION.fade,
  exit: BASE_MOTION.exit,
  snap: BASE_MOTION.snap,
} as const;

type ActivityHeatmapValues = Partial<typeof MOTION>;

interface ActivityHeatmapProps {
  values?: ActivityHeatmapValues;
}

const LEVEL_STYLES: Record<number, { bg: string; ring: string }> = {
  0: { bg: '#ebedf0', ring: 'rgba(27, 31, 35, 0.06)' },
  1: { bg: '#9be9a8', ring: 'rgba(27, 31, 35, 0.06)' },
  2: { bg: '#40c463', ring: 'rgba(27, 31, 35, 0.06)' },
  3: { bg: '#30a14e', ring: 'rgba(27, 31, 35, 0.06)' },
  4: { bg: '#216e39', ring: 'rgba(27, 31, 35, 0.08)' },
};

const MONTH_LABELS = ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'];
const WEEKDAY_VN = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

function parseIsoUtc(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function formatVietnameseDate(isoDate: string): string {
  const dt = parseIsoUtc(isoDate);
  const weekday = WEEKDAY_VN[dt.getUTCDay()];
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = dt.getUTCFullYear();
  return `${weekday}, ${dd}/${mm}/${yyyy}`;
}

function describeDay(day: ActivityDayDto): string {
  if (day.totalCount <= 0) return 'Chưa có hoạt động';
  if (day.studyActions <= 0) return 'Đã đăng nhập điểm danh';
  return `${day.totalCount} hoạt động (Đăng nhập · ${day.studyActions} lượt học)`;
}

interface TooltipState {
  day: ActivityDayDto;
  x: number;
  y: number;
}

export function ActivityHeatmap({ values }: ActivityHeatmapProps) {
  const reduce = useReducedMotion();
  const m = { ...MOTION, ...values };
  const user = useAuthStore((s) => s.user);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  // Dismiss mobile tap tooltip on scroll, resize, or tapping outside a day cell
  useEffect(() => {
    if (!tooltip) return;
    const dismiss = () => setTooltip(null);
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-heatmap-cell]')) {
        setTooltip(null);
      }
    };
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [tooltip]);

  const { data, isLoading } = useQuery({
    queryKey: ['analytics-activity', user?.id ?? 'guest', selectedYear ?? 'rolling'],
    queryFn: () => api.getActivityHeatmap(selectedYear),
  });

  // Build GitHub-style week columns (Sun=0 .. Sat=6) and aligned month header markers
  const { weeks, monthMarkers } = useMemo(() => {
    const days = data?.days ?? [];
    if (days.length === 0) {
      return { weeks: [] as Array<Array<ActivityDayDto | null>>, monthMarkers: [] as Array<{ col: number; label: string }> };
    }

    const firstDow = parseIsoUtc(days[0].date).getUTCDay(); // 0=Sun..6=Sat
    const padded: Array<ActivityDayDto | null> = [];
    for (let i = 0; i < firstDow; i++) padded.push(null);
    for (const d of days) padded.push(d);
    while (padded.length % 7 !== 0) padded.push(null);

    const weekCols: Array<Array<ActivityDayDto | null>> = [];
    for (let i = 0; i < padded.length; i += 7) {
      weekCols.push(padded.slice(i, i + 7));
    }

    // Place month labels at the column where each month begins (avoiding label collisions)
    const markers: Array<{ col: number; label: string }> = [];
    let lastMonthKey = '';
    let lastCol = -10;
    weekCols.forEach((col, colIdx) => {
      const realDays = col.filter((c): c is ActivityDayDto => c !== null);
      if (realDays.length === 0) return;
      // Prefer a day that is the 1st of a month in this week, otherwise the last day in the column
      const firstOfMonth = realDays.find((d) => d.date.endsWith('-01'));
      const anchor = firstOfMonth ?? realDays[realDays.length - 1];
      const dt = parseIsoUtc(anchor.date);
      const monthIdx = dt.getUTCMonth();
      const monthKey = `${dt.getUTCFullYear()}-${monthIdx}`;
      if (monthKey !== lastMonthKey) {
        if (colIdx - lastCol >= 3) {
          markers.push({ col: colIdx, label: MONTH_LABELS[monthIdx] });
          lastCol = colIdx;
        }
        lastMonthKey = monthKey;
      }
    });

    return { weeks: weekCols, monthMarkers: markers };
  }, [data?.days]);

  const yearOptions: Array<{ value: number | null; label: string }> = useMemo(() => {
    const years = data?.availableYears ?? [new Date().getFullYear()];
    return [
      { value: null, label: '1 năm qua' },
      ...years.map((y) => ({ value: y, label: String(y) })),
    ];
  }, [data?.availableYears]);

  const showTooltip = (day: ActivityDayDto, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    setTooltip({
      day,
      x: rect.left + rect.width / 2,
      y: rect.top,
    });
  };

  const periodTitle = selectedYear
    ? `trong năm ${selectedYear}`
    : 'trong 1 năm qua';

  return (
    <section
      aria-label="Biểu đồ hoạt động học tập hằng ngày"
      className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-6 shadow-2xs space-y-4"
    >
      {/* Header Row: Total count + Streak metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-[17px] font-bold text-[#14161a] tabular-nums">
            {isLoading ? (
              'Đang tải lịch sử điểm danh...'
            ) : (
              <>
                <span className="font-extrabold">{(data?.totalActivities ?? 0).toLocaleString('vi-VN')}</span>{' '}
                hoạt động {periodTitle}
              </>
            )}
          </h2>
          <p className="text-xs text-[#6e7687] mt-0.5">
            Tự động điểm danh mỗi ngày đăng nhập và đậm màu hơn khi hoàn thành bài thi, nghe chép, ngữ pháp hoặc từ vựng.
          </p>
        </div>

        {/* Streak & Active Days Summary */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#ecfdf3] border border-[#abefc6] text-xs font-semibold text-[#067647] tabular-nums">
            <Flame className="w-3.5 h-3.5 text-[#16a34a]" />
            <span>Chuỗi: {data?.currentStreak ?? 0} ngày</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#f6f7f9] border border-[#e6e7eb] text-xs font-semibold text-[#344054] tabular-nums">
            <Trophy className="w-3.5 h-3.5 text-[#d97706]" />
            <span>Kỷ lục: {data?.longestStreak ?? 0} ngày</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#f6f7f9] border border-[#e6e7eb] text-xs font-semibold text-[#344054] tabular-nums">
            <CalendarDays className="w-3.5 h-3.5 text-[#1849a9]" />
            <span>{data?.activeDays ?? 0} ngày học</span>
          </div>
        </div>
      </div>

      {/* Main Content: GitHub Grid Frame + Right Year Sidebar */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-start">
        {/* Heatmap Box */}
        <div className="flex-1 min-w-0 border border-[#e6e7eb] rounded-xl bg-[#fcfcfd] p-3 sm:p-4 space-y-3">
          <div className="overflow-x-auto pb-1" onScroll={() => setTooltip(null)}>
            <motion.div
              key={`${selectedYear ?? 'rolling'}-${isLoading ? 'loading' : 'ready'}`}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={
                reduce
                  ? { opacity: 1, transition: { duration: m.reducedFadeMs / 1000, ease: m.fade } }
                  : { opacity: 1, y: 0, transition: { duration: m.gridFadeMs / 1000, ease: m.enter } }
              }
              className="inline-block min-w-max"
            >
              {/* Month Labels */}
              <div className="flex items-end mb-1.5 pl-8">
                <div className="relative h-4" style={{ width: `${Math.max(weeks.length, 1) * 14 - 3}px` }}>
                  {monthMarkers.map((mk) => (
                    <span
                      key={`${mk.col}-${mk.label}`}
                      style={{ transform: `translateX(${mk.col * 14}px)` }}
                      className="absolute left-0 top-0 text-[11px] font-medium text-[#6e7687] select-none whitespace-nowrap"
                    >
                      {mk.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Weekday Labels + Cells Grid */}
              <div className="flex items-start gap-2">
                {/* Weekday gutter (Mon / Wed / Fri like GitHub) */}
                <div className="grid grid-rows-7 gap-[3px] w-6 shrink-0 text-[10.5px] font-medium text-[#6e7687] select-none">
                  <span className="h-[11px] leading-[11px]" aria-hidden="true" />
                  <span className="h-[11px] leading-[11px]">T2</span>
                  <span className="h-[11px] leading-[11px]" aria-hidden="true" />
                  <span className="h-[11px] leading-[11px]">T4</span>
                  <span className="h-[11px] leading-[11px]" aria-hidden="true" />
                  <span className="h-[11px] leading-[11px]">T6</span>
                  <span className="h-[11px] leading-[11px]" aria-hidden="true" />
                </div>

                {/* Week Columns */}
                {isLoading || weeks.length === 0 ? (
                  <div className="flex gap-[3px]" aria-hidden="true">
                    {Array.from({ length: 53 }).map((_, wIdx) => (
                      <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
                        {Array.from({ length: 7 }).map((__, dIdx) => (
                          <span
                            key={dIdx}
                            className="w-[11px] h-[11px] rounded-[2.5px] bg-[#ebedf0]"
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className="flex gap-[3px]"
                    onMouseLeave={() => setTooltip(null)}
                  >
                    {weeks.map((week, wIdx) => (
                      <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
                        {week.map((day, dIdx) => {
                          if (!day) {
                            return <span key={dIdx} className="w-[11px] h-[11px]" aria-hidden="true" />;
                          }
                          const style = LEVEL_STYLES[day.level] ?? LEVEL_STYLES[0];
                          return (
                            <button
                              key={day.date}
                              type="button"
                              data-heatmap-cell="true"
                              aria-label={`${formatVietnameseDate(day.date)}: ${describeDay(day)}`}
                              onMouseEnter={(e) => showTooltip(day, e.currentTarget)}
                              onFocus={(e) => showTooltip(day, e.currentTarget)}
                              onClick={(e) => showTooltip(day, e.currentTarget)}
                              onBlur={() => setTooltip(null)}
                              style={{
                                backgroundColor: style.bg,
                                boxShadow: `inset 0 0 0 1px ${style.ring}`,
                              }}
                              className={`w-[11px] h-[11px] rounded-[2.5px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1849a9] focus-visible:ring-offset-1 ${
                                reduce ? '' : 'transition-transform duration-150 hover:scale-125'
                              }`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>

          {/* Footer Legend Row (GitHub: Less ▢ ▢ ▢ ▢ ▢ More) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-[#6e7687]">
            {!user ? (
              <Link
                to="/auth"
                className="inline-flex items-center gap-1.5 font-semibold text-[#1849a9] hover:underline"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Đăng nhập để bắt đầu lưu chuỗi điểm danh hằng ngày</span>
              </Link>
            ) : (
              <span>Múi giờ Việt Nam (GMT+7)</span>
            )}

            <div className="flex items-center gap-1.5 ml-auto select-none">
              <span>Ít</span>
              {[0, 1, 2, 3, 4].map((lvl) => (
                <span
                  key={lvl}
                  style={{
                    backgroundColor: LEVEL_STYLES[lvl].bg,
                    boxShadow: `inset 0 0 0 1px ${LEVEL_STYLES[lvl].ring}`,
                  }}
                  className="w-[11px] h-[11px] rounded-[2.5px] inline-block"
                  title={
                    lvl === 0
                      ? '0 hoạt động'
                      : lvl === 1
                        ? '1 hoạt động (đăng nhập)'
                        : lvl === 2
                          ? '2–4 hoạt động'
                          : lvl === 3
                            ? '5–9 hoạt động'
                            : '10+ hoạt động'
                  }
                />
              ))}
              <span>Nhiều</span>
            </div>
          </div>
        </div>

        {/* Right Year Selector (Vertical on Desktop like GitHub, Horizontal on Mobile) */}
        <div
          role="tablist"
          aria-label="Chọn năm hoạt động"
          className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible lg:w-28 shrink-0"
        >
          {yearOptions.map((opt) => {
            const active = selectedYear === opt.value;
            return (
              <button
                key={opt.label}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedYear(opt.value)}
                className={`relative px-3 py-2 rounded-lg text-xs font-semibold text-left whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1849a9] ${
                  active ? 'text-white' : 'text-[#525866] hover:bg-[#f2f3f5] hover:text-[#14161a]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="activity-year-active-pill"
                    transition={
                      reduce
                        ? { duration: m.reducedFadeMs / 1000, ease: m.fade }
                        : m.snap
                    }
                    className="absolute inset-0 rounded-lg bg-[#1849a9] shadow-[0_1px_2px_rgba(24,73,169,0.24)]"
                  />
                )}
                <span className="relative z-10 tabular-nums">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Portal Hover / Focus Tooltip so it never clips inside horizontal scroll */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {tooltip && (
              <motion.div
                key={tooltip.day.date}
                initial={{ opacity: 0 }}
                animate={{
                  opacity: 1,
                  transition: {
                    duration: (reduce ? m.reducedFadeMs : m.tooltipInMs) / 1000,
                    ease: m.fade,
                  },
                }}
                exit={{
                  opacity: 0,
                  transition: {
                    duration: (reduce ? m.reducedFadeMs : m.tooltipOutMs) / 1000,
                    ease: m.exit,
                  },
                }}
                style={{
                  position: 'fixed',
                  left: Math.min(Math.max(tooltip.x, 128), window.innerWidth - 128),
                  top: Math.max(tooltip.y - 10, 12),
                  zIndex: 100,
                }}
                className="pointer-events-none"
              >
                <div style={{ transform: 'translate(-50%, -100%)' }}>
                  <motion.div
                    initial={reduce ? false : { y: 4, scale: 0.96 }}
                    animate={
                      reduce
                        ? undefined
                        : {
                            y: 0,
                            scale: 1,
                            transition: { duration: m.tooltipInMs / 1000, ease: m.enter },
                          }
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#14161a] text-white text-[11.5px] leading-snug shadow-lg max-w-[calc(100vw-24px)] sm:whitespace-nowrap text-center"
                  >
                    <div className="font-semibold">{describeDay(tooltip.day)}</div>
                    <div className="text-[#c5c9d3] text-[10.5px]">{formatVietnameseDate(tooltip.day.date)}</div>
                  </motion.div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
}
