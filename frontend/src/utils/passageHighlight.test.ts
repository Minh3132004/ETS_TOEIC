import { describe, expect, it } from 'vitest';
import { extractClosestMeaningTerms } from '@/utils/passageHighlight';

describe('passageHighlight', () => {
  it('extracts unique quoted target words from Part 7 closest-in-meaning questions', () => {
    const terms = extractClosestMeaningTerms([
      { questionText: 'In the e-mail, the word "extend" in paragraph 2 is closest in meaning to' },
      { questionText: 'The phrase “carry out” in line 4 is closest in meaning to' },
      { questionText: 'What is the purpose of this notice?' },
      { questionText: 'The word "EXTEND" is closest in meaning to' },
    ]);
    expect(terms).toEqual(['extend', 'carry out']);
  });
});
