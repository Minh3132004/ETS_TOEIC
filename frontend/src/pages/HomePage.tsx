import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Headphones,
  Layers,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { api } from '@/api/client';
import { SHARED_SCORING } from '@/config/shared';
import { DigitRoll, PhationButton, StaggerItem } from '@/motion/PhationPrimitives';
import { useAuthStore } from '@/store/useAuthStore';

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const { data: collections = [], isLoading } = useQuery({
    queryKey: ['collections'],
    queryFn: api.getCollections,
  });

  const { data: analytics } = useQuery({
    queryKey: ['analytics'],
    queryFn: api.getAnalytics,
  });

  const totalTests = collections.reduce((s, c) => s + c.testCount, 0);
  const totalAudio = collections.reduce((s, c) => s + c.audioReadyCount, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
      {/* Hero Banner */}
      <StaggerItem index={0}>
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-blue-950 to-blue-900 text-white p-7 sm:p-12 shadow-xl shadow-blue-950/15">
          <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-sky-500/15 blur-3xl pointer-events-none" />
          <div className="absolute -left-16 -bottom-24 w-80 h-80 rounded-full bg-blue-500/15 blur-3xl pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-sky-200">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Trọn bộ ETS TOEIC 2019 – 2027 · Dịch song ngữ & Giải thích 3 bước</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
                Luyện thi TOEIC chuẩn ETS,{' '}
                <span className="text-sky-300">bứt phá mục tiêu 990</span>
              </h1>

              <p className="text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed">
                Mô phỏng phòng thi thật 120 phút, luyện tập linh hoạt từng Part 1–7, chấm điểm theo bảng quy đổi ETS chính xác, kèm giải thích chi tiết, dẫn chứng paraphrase và Flashcard SM-2.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <PhationButton
                  size="lg"
                  className="!bg-white !text-blue-950 hover:!bg-sky-50"
                  onClick={() => navigate('/tests')}
                >
                  <span>Vào kho {totalTests || 85} đề thi</span>
                  <ArrowRight className="w-4 h-4" />
                </PhationButton>
                <PhationButton
                  size="lg"
                  variant="ghost"
                  className="!text-white !border !border-white/20 hover:!bg-white/10"
                  onClick={() => navigate('/vocabulary')}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Học từ vựng & Flashcard</span>
                </PhationButton>
              </div>
            </div>

            {/* Live KPI Card */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-5">
                <div className="text-xs font-semibold text-sky-200 uppercase tracking-wider">Kho bộ đề</div>
                <div className="text-3xl sm:text-4xl font-extrabold mt-2">
                  <DigitRoll value={totalTests || 85} />
                </div>
                <div className="text-xs text-slate-300 mt-1">Đề ETS 2019–2027 (200 câu/đề)</div>
              </div>
              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-5">
                <div className="text-xs font-semibold text-emerald-300 uppercase tracking-wider">Audio Listening</div>
                <div className="text-3xl sm:text-4xl font-extrabold mt-2">
                  <DigitRoll value={totalAudio} />
                </div>
                <div className="text-xs text-slate-300 mt-1">Đề đã sẵn sàng Audio MP3</div>
              </div>
              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-5">
                <div className="text-xs font-semibold text-amber-300 uppercase tracking-wider">
                  {user ? 'Mục tiêu của bạn' : 'Chế độ Khách'}
                </div>
                <div className="text-3xl sm:text-4xl font-extrabold mt-2">
                  <DigitRoll value={analytics?.highestScore ?? user?.targetScore ?? 750} />
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  {analytics?.highestScore ? 'Điểm cao nhất đạt được' : 'Thang điểm chuẩn ETS 990'}
                </div>
              </div>
              <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-5">
                <div className="text-xs font-semibold text-purple-200 uppercase tracking-wider">Bài đã nộp</div>
                <div className="text-3xl sm:text-4xl font-extrabold mt-2">
                  <DigitRoll value={analytics?.totalAttempts ?? 0} />
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  Độ chính xác: {analytics?.overallAccuracyPercent ?? 0}%
                </div>
              </div>
            </div>
          </div>
        </section>
      </StaggerItem>

      {/* Feature Highlights */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          {
            icon: Target,
            color: 'bg-blue-50 text-blue-700',
            title: 'Thi chuẩn ETS & Practice theo Part',
            desc: 'Chọn Full Test 120 phút hoặc tách riêng bất kỳ Part 1–7 nào. Tự động lưu nháp, highlight đoạn văn Reading và gắn cờ câu phân vân.',
          },
          {
            icon: CheckCircle2,
            color: 'bg-emerald-50 text-emerald-700',
            title: 'Review song ngữ & Giải thích 3 bước',
            desc: 'Hiển thị transcript Listening, dịch song ngữ câu hỏi/đoạn văn, dẫn chứng paraphrase, phân tích loại trừ và bảng từ vựng IPA/CEFR.',
          },
          {
            icon: TrendingUp,
            color: 'bg-amber-50 text-amber-700',
            title: 'Flashcard SM-2 & Phân tích điểm yếu',
            desc: 'Lưu từ vựng khó ngay khi xem giải thích, ôn tập lặp lại ngắt quãng SM-2 và theo dõi biểu đồ độ chính xác từng Part.',
          },
        ].map((f, idx) => {
          const Icon = f.icon;
          return (
            <StaggerItem key={f.title} index={idx + 1}>
              <div className="h-full bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs hover:border-blue-200 transition-colors">
                <div className={`w-11 h-11 rounded-xl ${f.color} flex items-center justify-center mb-4`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-bold text-slate-900">{f.title}</h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{f.desc}</p>
              </div>
            </StaggerItem>
          );
        })}
      </section>

      {/* Year Collections Explorer */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">Bộ đề theo năm (2019 – 2027)</h2>
            <p className="text-sm text-slate-600 mt-1">
              Chọn bộ đề ETS theo năm để bắt đầu luyện thi ngay.
            </p>
          </div>
          <Link
            to="/tests"
            className="text-sm font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1"
          >
            <span>Xem tất cả đề</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-36 rounded-2xl bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {collections.map((col, idx) => (
              <StaggerItem key={col.year} index={idx}>
                <Link
                  to={`/tests?year=${col.year}`}
                  className="group block bg-white border border-slate-200 rounded-2xl p-5 hover:border-blue-400 hover:shadow-md hover:shadow-blue-900/5 transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 font-extrabold text-sm flex items-center justify-center group-hover:bg-blue-700 group-hover:text-white transition-colors">
                        {col.year}
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 text-base group-hover:text-blue-700 transition-colors">
                          {col.title}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">{col.testCount} đề thi · 200 câu/đề</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 group-hover:translate-x-0.5 transition-all" />
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold px-2.5 py-1 rounded-full ${
                        col.audioReadyCount === col.testCount && col.testCount > 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : col.audioReadyCount > 0
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Headphones className="w-3.5 h-3.5" />
                      <span>
                        Audio: {col.audioReadyCount}/{col.testCount} đề
                      </span>
                    </span>
                    <span className="text-slate-500 font-medium inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5" /> Full 7 Parts
                    </span>
                  </div>
                </Link>
              </StaggerItem>
            ))}
          </div>
        )}
      </section>

      {/* Structure of TOEIC 7 Parts (from shared/config/toeic-scoring.json) */}
      <section className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8">
        <div className="flex items-center gap-2.5 mb-5">
          <Award className="w-5 h-5 text-blue-700" />
          <h2 className="text-xl font-extrabold text-slate-900">Cấu trúc bài thi chuẩn ETS (200 câu · 120 phút)</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {SHARED_SCORING.parts.map((p) => (
            <div key={p.partNumber} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                    p.section === 'LISTENING' ? 'bg-sky-100 text-sky-800' : 'bg-indigo-100 text-indigo-800'
                  }`}
                >
                  {p.section}
                </span>
                <span className="text-xs font-bold text-slate-500 tabular-nums">
                  Câu {p.questionStart}–{p.questionEnd}
                </span>
              </div>
              <div className="font-bold text-slate-900 text-sm mt-2">{p.titleVi}</div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{p.descriptionVi}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
