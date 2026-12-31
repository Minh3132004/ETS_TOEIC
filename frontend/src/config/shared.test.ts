import { describe, expect, it } from 'vitest';
import { getPartMeta, getScoreBand, resolveMediaUrl, SHARED_SCORING } from '@/config/shared';

describe('shared contracts config', () => {
  it('loads official ETS score bands and Part 1-7 metadata from shared/contracts', () => {
    expect(SHARED_SCORING.parts).toHaveLength(7);
    expect(getPartMeta(7)?.questionCount).toBe(54);
    expect(getScoreBand(950).level).toBe('C1');
    expect(getScoreBand(785).level).toBe('B2');
    expect(getScoreBand(550).level).toBe('B1');
  });

  it('preserves absolute R2 URLs and resolves relative /media/ paths', () => {
    expect(resolveMediaUrl('https://cdn.example.com/audio/2027/test_01.mp3')).toBe(
      'https://cdn.example.com/audio/2027/test_01.mp3'
    );
    expect(resolveMediaUrl('/media/images/q1.webp')).toBe('/media/images/q1.webp');
    expect(resolveMediaUrl(null)).toBeNull();
  });
});
