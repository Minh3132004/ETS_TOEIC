import type { DictationBlank } from '@/types';

export interface DiffWord {
  expected: string;
  matched: boolean;
  typed?: string;
}

export interface TextPart {
  type: 'text' | 'blank';
  content: string;
  blankIndex?: number;
}

export function normalizeWord(w: string): string {
  return w
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9'-]/g, '')
    .replace(/^[-']+|[-']+$/g, '');
}

export function tokenizeSentence(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/**
 * Classic LCS alignment on normalized words so skipping one word in full-sentence dictation
 * does not cascade-fail the rest of the sentence.
 */
export function gradeFullTyping(
  expectedText: string,
  typedText: string
): { words: DiffWord[]; accuracy: number } {
  const expTokens = tokenizeSentence(expectedText);
  const expNorm = expTokens.map(normalizeWord);
  const gotTokens = tokenizeSentence(typedText);
  const gotNorm = gotTokens.map(normalizeWord);

  const n = expNorm.length;
  const m = gotNorm.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (expNorm[i] && expNorm[i] === gotNorm[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const matchedIdx = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (expNorm[i] && expNorm[i] === gotNorm[j]) {
      matchedIdx.add(i);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }

  const words: DiffWord[] = expTokens.map((w, idx) => ({
    expected: w,
    matched: !expNorm[idx] || matchedIdx.has(idx),
  }));
  const meaningful = expNorm.filter(Boolean).length;
  const correct = words.filter((w, idx) => expNorm[idx] && w.matched).length;
  const accuracy = meaningful > 0 ? Math.round((correct / meaningful) * 100) : 100;
  return { words, accuracy };
}

export function buildBlankParts(textEn: string, blanks: DictationBlank[]): TextPart[] {
  if (!blanks || blanks.length === 0) {
    return [{ type: 'text', content: textEn }];
  }
  const sorted = [...blanks]
    .filter(
      (b) =>
        typeof b.start === 'number' &&
        typeof b.end === 'number' &&
        b.end > b.start &&
        b.end <= textEn.length
    )
    .sort((a, b) => a.start - b.start);

  const parts: TextPart[] = [];
  let cursor = 0;
  let bIdx = 0;
  for (const b of sorted) {
    if (b.start < cursor) continue;
    if (b.start > cursor) {
      parts.push({ type: 'text', content: textEn.slice(cursor, b.start) });
    }
    parts.push({ type: 'blank', content: b.word || textEn.slice(b.start, b.end), blankIndex: bIdx++ });
    cursor = b.end;
  }
  if (cursor < textEn.length) {
    parts.push({ type: 'text', content: textEn.slice(cursor) });
  }
  return parts;
}
