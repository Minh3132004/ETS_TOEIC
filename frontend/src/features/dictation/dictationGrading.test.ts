import { describe, expect, it } from 'vitest';
import {
  buildBlankParts,
  gradeFullTyping,
  normalizeWord,
  tokenizeSentence,
} from '@/features/dictation/dictationGrading';

describe('dictationGrading', () => {
  it('normalizes punctuation, case, and curly apostrophes', () => {
    expect(normalizeWord('Don’t!')).toBe("don't");
    expect(normalizeWord('  "Meeting," ')).toBe('meeting');
    expect(normalizeWord('---hello---')).toBe('hello');
  });

  it('grades exact and missing-word sentences using LCS without cascading failures', () => {
    const exact = gradeFullTyping('She is holding a clipboard.', 'she is holding a clipboard');
    expect(exact.accuracy).toBe(100);
    expect(exact.words.every((w) => w.matched)).toBe(true);

    const skippedOne = gradeFullTyping(
      'One of the men is sweeping the floor.',
      'one of men is sweeping the floor'
    );
    expect(skippedOne.accuracy).toBe(88); // 7/8 words matched
    expect(skippedOne.words[2].expected).toBe('the');
    expect(skippedOne.words[2].matched).toBe(false);
    expect(skippedOne.words[7].matched).toBe(true);
  });

  it('builds fill-in-the-blank parts in sorted non-overlapping order', () => {
    const parts = buildBlankParts('The report was finalized yesterday.', [
      { start: 15, end: 24, word: 'finalized' },
      { start: 4, end: 10, word: 'report' },
    ]);
    expect(parts).toEqual([
      { type: 'text', content: 'The ' },
      { type: 'blank', content: 'report', blankIndex: 0 },
      { type: 'text', content: ' was ' },
      { type: 'blank', content: 'finalized', blankIndex: 1 },
      { type: 'text', content: ' yesterday.' },
    ]);
  });

  it('tokenizes whitespace cleanly', () => {
    expect(tokenizeSentence('  Hello   TOEIC  2027  ')).toEqual(['Hello', 'TOEIC', '2027']);
  });
});
