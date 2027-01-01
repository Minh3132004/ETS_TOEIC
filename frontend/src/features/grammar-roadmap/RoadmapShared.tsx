import { ArrowRight } from 'lucide-react';

export function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.trim());
    u.lang = 'en-US';
    u.rate = 0.94;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

export function bandClass(band: string): string {
  if (band.startsWith('450')) return 'bg-[#e9f7ee] text-[#147a4c] border-[#bfe8cd]';
  if (band.startsWith('650')) return 'bg-[#eef4ff] text-[#1849a9] border-[#c7d7fe]';
  if (band.startsWith('850')) return 'bg-[#fef7e6] text-[#9a3412] border-[#fde68a]';
  return 'bg-[#f5f3ff] text-[#6d28d9] border-[#ddd6fe]';
}

function renderHighlightedSlots(text: string) {
  const parts = text.split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-[#eef4ff] border border-[#c7d7fe] text-[#1849a9] font-bold text-[12px]"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function FormulaBreakdown({ formula, variant = 'rule' }: { formula: string; variant?: 'hero' | 'rule' }) {
  const items = formula
    .split(/\s*\|\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (items.length === 0) return null;

  const isCompactGrid =
    items.length >= 2 && items.every((item) => item.length <= 68);

  return (
    <div
      className={
        variant === 'hero'
          ? 'rounded-2xl bg-[#f7f9fc] border border-[#e3e8f2] p-3.5 sm:p-4 space-y-2.5'
          : 'rounded-xl bg-[#fafafa] border border-[#eceef2] p-3 space-y-2'
      }
    >
      {variant === 'hero' && (
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1849a9]">
          Công thức cốt lõi
        </div>
      )}

      <div className={isCompactGrid ? 'grid grid-cols-1 sm:grid-cols-2 gap-2' : 'space-y-2'}>
        {items.map((raw, idx) => {
          const isWarning = /^KHÔNG\b/i.test(raw);
          const arrowIdx = raw.indexOf('→');
          const hasArrow = arrowIdx > 0 && raw.indexOf('→', arrowIdx + 1) === -1;

          // Detect leading Vietnamese label like "Loại 1:", "dấu hiệu:", "số ít:", "bị động:"
          const colonMatch = !hasArrow ? raw.match(/^([^:]{2,34}):\s+(.+)$/) : null;

          if (isWarning) {
            return (
              <div
                key={idx}
                className="flex items-start gap-2 px-3 py-2 rounded-xl bg-[#fdecec] border border-[#f5b4b0] text-xs sm:text-[13px] text-[#991b1b] font-semibold leading-snug"
              >
                <span className="shrink-0 font-bold">✗</span>
                <span>{renderHighlightedSlots(raw)}</span>
              </div>
            );
          }

          if (hasArrow) {
            const left = raw.slice(0, arrowIdx).trim();
            const right = raw.slice(arrowIdx + 1).trim();
            return (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 px-3 py-2 rounded-xl bg-white border border-[#e6e7eb] text-xs sm:text-[13px] leading-snug"
              >
                <span className="text-[#272b33] font-medium break-words min-w-0">{renderHighlightedSlots(left)}</span>
                <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                  <ArrowRight className="w-3.5 h-3.5 text-[#9aa2b1] shrink-0" />
                  <span className="px-2 py-0.5 rounded-lg bg-[#eef4ff] text-[#1849a9] font-bold break-words">
                    {renderHighlightedSlots(right)}
                  </span>
                </span>
              </div>
            );
          }

          if (colonMatch) {
            return (
              <div
                key={idx}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-1 px-3 py-2 rounded-xl bg-white border border-[#e6e7eb] text-xs sm:text-[13px] leading-snug"
              >
                <span className="px-2 py-0.5 rounded-md bg-[#f2f3f5] text-[#14161a] font-bold text-[11.5px] shrink-0">
                  {colonMatch[1]}
                </span>
                <span className="text-[#1849a9] font-semibold">{renderHighlightedSlots(colonMatch[2])}</span>
              </div>
            );
          }

          return (
            <div
              key={idx}
              className="flex items-start gap-2 px-3 py-2 rounded-xl bg-white border border-[#e6e7eb] text-xs sm:text-[13px] font-semibold text-[#14161a] leading-snug"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#1849a9] mt-1.5 shrink-0" />
              <span>{renderHighlightedSlots(raw)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}


/* ============================================================================
   2. Visual Diagram Renderer (slots | matrix | timeline | contrast | decision)
   ============================================================================ */
export function PedagogyVisualCard({ visual }: { visual: Record<string, any> }) {
  if (!visual || !visual.kind) return null;

  const toneBadge = (tone?: string) => {
    switch (tone) {
      case 'subject':
        return 'bg-[#eef4ff] border-[#c7d7fe] text-[#1849a9]';
      case 'verb':
        return 'bg-[#fdecec] border-[#f5b4b0] text-[#c4332b]';
      case 'object':
      case 'complement':
        return 'bg-[#e9f7ee] border-[#bfe8cd] text-[#147a4c]';
      default:
        return 'bg-[#f2f3f5] border-[#e6e7eb] text-[#14161a]';
    }
  };

  return (
    <div className="bg-white border border-[#e6e7eb] rounded-2xl p-4 sm:p-5 space-y-3.5">
      <div>
        <h3 className="text-sm sm:text-base font-extrabold text-[#14161a]">{visual.title}</h3>
        {visual.caption && <p className="text-xs text-[#525866] mt-0.5">{visual.caption}</p>}
      </div>

      {visual.kind === 'slots' && Array.isArray(visual.rows) && (
        <div className="space-y-3">
          {visual.rows.map((row: any, rIdx: number) => (
            <div key={rIdx} className="p-3 rounded-xl bg-[#fafafa] border border-[#f0f1f4] space-y-2">
              {row.label && <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e7687]">{row.label}</div>}
              <div className="flex flex-wrap gap-2">
                {(row.tokens || []).map((tk: any, tIdx: number) => (
                  <div
                    key={tIdx}
                    className={`px-3 py-1.5 rounded-xl border text-xs ${toneBadge(tk.tone)}`}
                  >
                    <div className="font-bold text-[13px]">{tk.text}</div>
                    {tk.role && <div className="text-[10.5px] opacity-85">{tk.role}</div>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {visual.kind === 'matrix' && Array.isArray(visual.headers) && (
        <div className="overflow-x-auto rounded-xl border border-[#e6e7eb]">
          <table className="w-full text-xs sm:text-sm text-left border-collapse">
            <thead>
              <tr className="bg-[#f5f7fb] border-b border-[#e6e7eb]">
                {visual.headers.map((h: string, i: number) => (
                  <th key={i} className="px-3.5 py-2.5 font-bold text-[#14161a] whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f4]">
              {(visual.rows || []).map((r: string[], rIdx: number) => (
                <tr key={rIdx} className="hover:bg-[#fafafa]">
                  {r.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-3.5 py-2.5 align-top ${
                        cIdx === 0 ? 'font-bold text-[#14161a]' : 'text-[#525866]'
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {visual.kind === 'timeline' && Array.isArray(visual.points) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visual.points.map((pt: any, i: number) => (
            <div key={i} className="p-3.5 rounded-xl bg-[#fafafa] border border-[#e6e7eb] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase text-[#1849a9]">{pt.label}</span>
                <span className="text-xs font-bold text-[#14161a]">{pt.tense}</span>
              </div>
              {pt.cues && <div className="text-xs font-mono text-[#b45309] bg-[#fef7e6] px-2 py-1 rounded-lg">{pt.cues}</div>}
              {pt.example && (
                <button
                  type="button"
                  onClick={() => speakEnglish(pt.example)}
                  className="text-xs text-[#272b33] hover:text-[#1849a9] text-left cursor-pointer"
                >
                  ▸ {pt.example}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {visual.kind === 'contrast' && Array.isArray(visual.pairs) && (
        <div className="overflow-x-auto rounded-xl border border-[#e6e7eb]">
          <table className="w-full text-xs sm:text-sm text-left border-collapse">
            <thead>
              <tr className="bg-[#f5f7fb] border-b border-[#e6e7eb]">
                <th className="px-3.5 py-2.5 font-bold text-[#147a4c]">{visual.leftTitle || 'Đúng / Chuẩn TOEIC'}</th>
                <th className="px-3.5 py-2.5 font-bold text-[#c4332b]">{visual.rightTitle || 'Dễ nhầm'}</th>
                <th className="px-3.5 py-2.5 font-bold text-[#14161a]">Nghĩa / Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f4]">
              {visual.pairs.map((p: any, i: number) => (
                <tr key={i}>
                  <td className="px-3.5 py-2.5 font-semibold text-[#147a4c]">{p.left}</td>
                  <td className="px-3.5 py-2.5 text-[#c4332b]">{p.right}</td>
                  <td className="px-3.5 py-2.5 text-[#525866]">{p.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {visual.kind === 'decision' && Array.isArray(visual.steps) && (
        <div className="space-y-2.5">
          {visual.steps.map((st: any, i: number) => (
            <div key={i} className="p-3.5 rounded-xl bg-[#fafafa] border border-[#e6e7eb] space-y-1.5">
              <div className="font-bold text-sm text-[#14161a]">{st.ask}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {st.yes && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#e9f7ee] text-[#14532d]">{st.yes}</div>
                )}
                {st.no && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#eef4ff] text-[#1e3a8a]">{st.no}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

