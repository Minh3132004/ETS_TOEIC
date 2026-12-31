import { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { AlertCircle, Loader2, Pause, Play, RefreshCw, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { resolveMediaUrl } from '@/config/shared';
import { MOTION } from '@/motion/tokens';
import { SegmentedPill } from '@/motion/PhationPrimitives';
import { broadcastAudioPlay, GLOBAL_AUDIO_EVENT } from '@/components/InlineAudioPlayer';

interface AudioPlayerProps {
  audioFullUrl?: string | null;
  audioPartUrls?: Record<string, string>;
  hasQuestionAudio?: boolean;
  activePart?: number;
  allowSeek?: boolean;
}

const SPEEDS = [0.75, 0.9, 1, 1.15, 1.25, 1.5];

function fmtTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AudioPlayer({
  audioFullUrl,
  audioPartUrls = {},
  hasQuestionAudio = false,
  activePart,
  allowSeek = true,
}: AudioPlayerProps) {
  const playerId = useId();
  const audioRef = useRef<HTMLAudioElement>(null);
  const reduce = useReducedMotion();
  const [selectedSource, setSelectedSource] = useState<'full' | string>('full');
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [muted, setMuted] = useState(false);

  const partKeys = Object.keys(audioPartUrls || {}).sort();

  useEffect(() => {
    const onOtherPlay = (e: Event) => {
      const detail = (e as CustomEvent<{ playerId: string }>).detail;
      if (detail?.playerId !== playerId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
    window.addEventListener(GLOBAL_AUDIO_EVENT, onOtherPlay);
    return () => window.removeEventListener(GLOBAL_AUDIO_EVENT, onOtherPlay);
  }, [playerId]);

  useEffect(() => {
    if (!audioFullUrl && partKeys.length > 0) {
      if (activePart && audioPartUrls[String(activePart)]) {
        setSelectedSource(String(activePart));
      } else {
        setSelectedSource(partKeys[0]);
      }
    }
  }, [audioFullUrl, activePart, partKeys.length]);

  const rawUrl = selectedSource === 'full' ? audioFullUrl : audioPartUrls[selectedSource];
  const srcUrl = resolveMediaUrl(rawUrl);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = rate;
  }, [rate, srcUrl]);

  useEffect(() => {
    setBuffering(false);
    setAudioError(false);
  }, [srcUrl]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !srcUrl) return;
    if (el.paused) {
      setAudioError(false);
      broadcastAudioPlay(playerId);
      el.play().catch(() => {
        setBuffering(false);
        setPlaying(false);
      });
    } else {
      el.pause();
    }
  };

  const retryAudio = () => {
    const el = audioRef.current;
    if (!el || !srcUrl) return;
    setAudioError(false);
    setBuffering(true);
    el.load();
    broadcastAudioPlay(playerId);
    el.play().catch(() => {
      setBuffering(false);
      setAudioError(true);
    });
  };

  const skip = (delta: number) => {
    const el = audioRef.current;
    if (!el || !allowSeek) return;
    el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + delta));
  };

  const cycleRate = () => {
    const idx = SPEEDS.indexOf(rate);
    setRate(SPEEDS[(idx + 1) % SPEEDS.length]);
  };

  if (!srcUrl) {
    return (
      <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#fef7e6] border border-[#f5d896] text-[#7c3f04] text-sm">
        <AlertCircle className="w-4 h-4 text-[#b45309] shrink-0" />
        <div>
          <span className="font-semibold">Đề thi này chưa có file Audio Listening.</span>{' '}
          <span className="text-[#92400e]">
            Bạn vẫn có thể luyện toàn bộ Reading (Part 5–7), đọc transcript trong chế độ Review, hoặc tải bù MP3 ở trang Quản trị.
          </span>
        </div>
      </div>
    );
  }

  const progressRatio = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  return (
    <div className="bg-white border border-[#e6e7eb] rounded-2xl px-4 py-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_28px_-22px_rgba(16,24,40,0.18)] flex flex-col gap-3">
      <audio
        ref={audioRef}
        src={srcUrl}
        preload="metadata"
        muted={muted}
        onPlay={() => {
          setPlaying(true);
          setAudioError(false);
        }}
        onPlaying={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPause={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onEnded={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onError={() => {
          setPlaying(false);
          setBuffering(false);
          setAudioError(true);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
      />

      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
        {/* Tactile Play/Pause button */}
        <motion.button
          type="button"
          onClick={togglePlay}
          whileTap={reduce ? undefined : { scale: 0.92, transition: { duration: MOTION.microPressMs / 1000, ease: MOTION.fade } }}
          aria-label={playing ? 'Tạm dừng' : 'Phát audio'}
          className="w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-[#14161a] hover:bg-[#272b33] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1849a9] focus-visible:ring-offset-2"
        >
          {buffering ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : playing ? (
            <Pause className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 ml-0.5" />
          )}
        </motion.button>

        {/* Live calm equalizer bars (Phation mini-player indicator, stops on reduced motion) */}
        <div className="hidden sm:flex items-end gap-[2.5px] h-4 w-5 shrink-0" aria-hidden="true">
          {[0, 1, 2, 3].map((bar) => (
            <motion.span
              key={bar}
              className="w-[3px] rounded-full bg-[#1849a9]"
              style={{ originY: 1 }}
              animate={
                playing && !reduce
                  ? {
                      scaleY: [0.3, 0.95, 0.45, 0.85, 0.3],
                      transition: {
                        duration: 0.9 + bar * 0.14,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      },
                    }
                  : { scaleY: playing ? 0.65 : 0.25, transition: { duration: 0.2 } }
              }
              initial={{ height: '100%', scaleY: 0.25 }}
            />
          ))}
        </div>

        {/* Scrubber with custom hairline track */}
        <div className="flex-1 min-w-[140px] flex items-center gap-2 sm:gap-3">
          <span className="text-[11.5px] sm:text-xs font-mono font-medium text-[#14161a] tabular-nums w-10 sm:w-11 text-right">
            {fmtTime(currentTime)}
          </span>
          <div className="relative flex-1 h-7 sm:h-5 flex items-center">
            <div className="w-full h-1.5 rounded-full bg-[#e9ebef] overflow-hidden">
              <div
                className="h-full bg-[#1849a9] origin-left"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.5}
              value={currentTime}
              disabled={!allowSeek}
              onChange={(e) => {
                const val = Number(e.target.value);
                setCurrentTime(val);
                if (audioRef.current) audioRef.current.currentTime = val;
              }}
              aria-label="Tiến độ âm thanh"
              className="absolute inset-0 w-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
            />
          </div>
          <span className="text-[11.5px] sm:text-xs font-mono font-medium text-[#6e7687] tabular-nums w-10 sm:w-11">
            {fmtTime(duration)}
          </span>
        </div>

        {/* Seek + Speed + Mute controls — neat row on mobile */}
        <div className="flex items-center justify-between sm:justify-end gap-1.5 w-full sm:w-auto pt-1 sm:pt-0 border-t sm:border-t-0 border-[#f0f1f4]">
          {allowSeek ? (
            <div className="flex items-center gap-1">
              <motion.button
                type="button"
                onClick={() => skip(-5)}
                whileTap={reduce ? undefined : { scale: 0.94, transition: { duration: MOTION.microPressMs / 1000 } }}
                title="Lùi 5 giây"
                className="px-2.5 py-2 sm:py-1.5 rounded-lg text-xs font-mono font-medium text-[#525866] hover:text-[#14161a] hover:bg-[#f2f3f5] inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" /> -5s
              </motion.button>
              <motion.button
                type="button"
                onClick={() => skip(10)}
                whileTap={reduce ? undefined : { scale: 0.94, transition: { duration: MOTION.microPressMs / 1000 } }}
                title="Tua 10 giây"
                className="px-2.5 py-2 sm:py-1.5 rounded-lg text-xs font-mono font-medium text-[#525866] hover:text-[#14161a] hover:bg-[#f2f3f5] inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                +10s <RotateCw className="w-3.5 h-3.5" />
              </motion.button>
            </div>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              onClick={cycleRate}
              whileTap={reduce ? undefined : { scale: 0.94, transition: { duration: MOTION.microPressMs / 1000 } }}
              aria-label={`Tốc độ phát ${rate}x, nhấn để đổi`}
              title="Đổi tốc độ phát"
              className="px-2.5 py-2 sm:py-1.5 rounded-lg text-xs font-mono font-semibold bg-[#f2f3f5] hover:bg-[#e6e7eb] text-[#14161a] cursor-pointer transition-colors tabular-nums min-w-[48px]"
            >
              {rate}x
            </motion.button>
            <button
              type="button"
              onClick={() => setMuted((v) => !v)}
              aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'}
              className="p-2 rounded-lg text-[#525866] hover:text-[#14161a] hover:bg-[#f2f3f5] cursor-pointer transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#c4332b]" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {audioError && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#fdecec] border border-[#f5b4b0] text-xs text-[#991b1b]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            Không thể tải âm thanh do mạng gián đoạn.
          </span>
          <button
            type="button"
            onClick={retryAudio}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#f5b4b0] text-[#991b1b] font-semibold hover:bg-[#fff5f5] cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* Track selector with Phation SegmentedPill if per-part audio exists */}
      {(partKeys.length > 0 || hasQuestionAudio) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#f0f1f4]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
            {partKeys.length > 0 && (
              <>
                <span className="text-xs text-[#6e7687] font-medium shrink-0">Nguồn nghe:</span>
                <SegmentedPill
                  layoutId="audio-track-source"
                  scrollable
                  value={selectedSource}
                  onChange={(val) => {
                    setSelectedSource(val);
                    setPlaying(false);
                  }}
                  options={[
                    ...(audioFullUrl ? [{ value: 'full', label: 'Full Listening' }] : []),
                    ...partKeys.map((pk) => ({ value: pk, label: `Part ${pk}` })),
                  ]}
                />
              </>
            )}
          </div>
          {hasQuestionAudio && (
            <span className="text-[11.5px] text-[#1849a9] font-medium shrink-0">
              Hoặc bấm nút phát ngay trên từng câu / nhóm câu bên dưới
            </span>
          )}
        </div>
      )}
    </div>
  );
}
