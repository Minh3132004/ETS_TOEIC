import type { ReactNode } from 'react';
import type { HighlightRange } from '@/types';

const CLOSEST_MEANING_RE = /(?:word|phrase)\s+["“'‘]([^"”'’]+)["”'’]/i;

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extracts quoted target words/phrases from Part 7 "closest in meaning" questions
 * so learners can immediately spot the word in responsive web passages without
 * needing printed line numbers.
 */
export function extractClosestMeaningTerms(
  questions: Array<{ questionText?: string | null }>
): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const q of questions) {
    const txt = q.questionText || '';
    if (!/closest in meaning/i.test(txt)) continue;
    const m = txt.match(CLOSEST_MEANING_RE);
    if (!m) continue;
    const term = m[1].trim();
    const key = term.toLowerCase();
    if (term.length >= 2 && !seen.has(key)) {
      seen.add(key);
      terms.push(term);
    }
  }
  return terms;
}

function emphasizeTerms(
  text: string,
  termRegex: RegExp | null,
  dark: boolean,
  keyPrefix: string
): ReactNode {
  if (!termRegex || !text) return text;
  const parts = text.split(termRegex);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span
        key={`${keyPrefix}-t-${idx}`}
        className={
          dark
            ? 'underline decoration-2 decoration-amber-300 underline-offset-4 font-bold text-amber-200 bg-amber-400/20 px-1 rounded'
            : 'underline decoration-2 decoration-[#1849a9] underline-offset-4 font-bold text-[#1849a9] bg-[#eef4ff] px-1 rounded'
        }
      >
        {part}
      </span>
    ) : (
      <span key={`${keyPrefix}-p-${idx}`}>{part}</span>
    )
  );
}

/**
 * Renders passage text cleanly with both user-created color highlights and
 * subtle underline emphasis for Part 7 "closest in meaning" target words.
 */
export function renderPassageText(
  text: string,
  highlights: HighlightRange[] = [],
  focusTerms: string[] = [],
  dark = false
): ReactNode {
  if (!text) return null;

  const termRegex =
    focusTerms.length > 0
      ? new RegExp(
          `\\b(${[...focusTerms]
            .sort((a, b) => b.length - a.length)
            .map(escapeRegex)
            .join('|')})\\b`,
          'gi'
        )
      : null;

  let segments: { text: string; color?: string }[] = [{ text }];
  if (highlights && highlights.length > 0) {
    for (const hl of highlights) {
      if (!hl.text || hl.text.length < 2) continue;
      const next: { text: string; color?: string }[] = [];
      for (const seg of segments) {
        if (seg.color) {
          next.push(seg);
          continue;
        }
        const idx = seg.text.indexOf(hl.text);
        if (idx === -1) {
          next.push(seg);
        } else {
          if (idx > 0) next.push({ text: seg.text.slice(0, idx) });
          next.push({ text: seg.text.slice(idx, idx + hl.text.length), color: hl.color });
          if (idx + hl.text.length < seg.text.length) {
            next.push({ text: seg.text.slice(idx + hl.text.length) });
          }
        }
      }
      segments = next;
    }
  }

  return (
    <span className="whitespace-pre-line">
      {segments.map((s, i) =>
        s.color ? (
          <mark key={i} style={{ backgroundColor: s.color }} className="rounded px-0.5 text-slate-900">
            {emphasizeTerms(s.text, termRegex, false, `m${i}`)}
          </mark>
        ) : (
          <span key={i}>{emphasizeTerms(s.text, termRegex, dark, `s${i}`)}</span>
        )
      )}
    </span>
  );
}
