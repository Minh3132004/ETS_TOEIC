import toeicScoring from '@contracts/toeic-scoring.json';
import appConstants from '@contracts/app-constants.json';
import designTokens from '@contracts/design-tokens.json';

export const SHARED_SCORING = toeicScoring;
export const SHARED_CONSTANTS = appConstants;
export const SHARED_TOKENS = designTokens;

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || SHARED_CONSTANTS.apiPrefix || '/api/v1';

export const MEDIA_BASE_URL =
  import.meta.env.VITE_MEDIA_BASE_URL || SHARED_CONSTANTS.mediaPrefix || '/media';

export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/media/')) {
    return `${MEDIA_BASE_URL}${url.slice('/media'.length)}`;
  }
  return url;
}

export function getScoreBand(totalScore: number) {
  return (
    SHARED_SCORING.scoreBands.find((b) => totalScore >= b.min && totalScore <= b.max) ||
    SHARED_SCORING.scoreBands[SHARED_SCORING.scoreBands.length - 1]
  );
}

export function getPartMeta(partNumber: number) {
  return SHARED_SCORING.parts.find((p) => p.partNumber === partNumber);
}
