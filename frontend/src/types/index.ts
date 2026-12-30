export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  timestamp: string;
}

export interface UserDto {
  id: number;
  email: string;
  fullName: string;
  role: 'USER' | 'ADMIN';
  targetScore: number;
  enabled: boolean;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: UserDto;
}

export interface CollectionDto {
  id: number;
  year: number;
  title: string;
  description: string;
  testCount: number;
  audioReadyCount: number;
}

export interface TestSummaryDto {
  id: number;
  year: number;
  testNumber: number;
  slug: string;
  title: string;
  audioFullUrl?: string | null;
  audioPartUrls: Record<string, string>;
  hasAudio: boolean;
  totalQuestions: number;
  durationMinutes: number;
  published: boolean;
  bestScore?: number | null;
  attemptCount: number;
}

export interface GroupExamDto {
  id: number;
  partNumber: number;
  questionStart: number;
  questionEnd: number;
  instruction: string;
  passageEn?: string | null;
  imageUrl?: string | null;
}

export interface QuestionExamDto {
  id: number;
  groupId?: number | null;
  questionNumber: number;
  partNumber: number;
  questionText: string;
  options: Record<string, string>;
  imageUrl?: string | null;
}

export interface TestPaperDto {
  test: TestSummaryDto;
  groups: GroupExamDto[];
  questions: QuestionExamDto[];
}

export interface AttemptSessionDto {
  attemptId: number;
  guestToken?: string | null;
  mode: 'FULL_TEST' | 'PRACTICE';
  selectedParts: number[];
  timeLimitSeconds: number;
  elapsedSeconds: number;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'ABANDONED';
  paper: TestPaperDto;
  savedAnswers: Record<number, string>;
  flaggedQuestions: number[];
  notes: Record<number, string>;
  highlights: Record<string, HighlightRange[]>;
  startedAt: string;
}

export interface HighlightRange {
  id: string;
  text: string;
  color: string;
}

export interface AttemptSummaryDto {
  id: number;
  testId: number;
  testSlug: string;
  testTitle: string;
  testYear: number;
  mode: 'FULL_TEST' | 'PRACTICE';
  selectedParts: number[];
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'ABANDONED';
  elapsedSeconds: number;
  listeningCorrect: number;
  readingCorrect: number;
  totalCorrect: number;
  totalAnswered: number;
  totalQuestions: number;
  listeningScore: number;
  readingScore: number;
  totalScore: number;
  partBreakdown: Record<string, { correct: number; total: number; answered: number }>;
  startedAt: string;
  submittedAt?: string | null;
}

export interface VocabEntryDto {
  id: number;
  testId: number;
  partNumber: number;
  questionNumber?: number | null;
  word: string;
  partOfSpeech: string;
  cefrLevel: string;
  ipaUs: string;
  ipaUk: string;
  meaningVi: string;
  exampleEn: string;
  exampleVi: string;
  collocations: string;
  synonyms: string;
  antonyms: string;
  wordFamily: string;
  toeicTip: string;
  savedByUser: boolean;
}

export interface UserVocabDto {
  id: number;
  vocabEntryId?: number | null;
  word: string;
  partOfSpeech: string;
  cefrLevel: string;
  ipaUs: string;
  ipaUk: string;
  meaningVi: string;
  exampleEn: string;
  exampleVi: string;
  collocations: string;
  synonyms: string;
  antonyms: string;
  wordFamily: string;
  toeicTip: string;
  personalNote?: string | null;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: string;
  lastReviewedAt?: string | null;
  createdAt: string;
}

export interface VocabStatsDto {
  totalSaved: number;
  dueNow: number;
  mastered: number;
  dictionaryTotal: number;
}

export interface CommonVocabItemDto {
  id: number;
  rank: number;
  unit: number;
  word: string;
  partOfSpeech: string;
  ipa: string;
  meaningVi: string;
  mastered: boolean;
  savedToFlashcards: boolean;
}

export interface CommonVocabUnitDto {
  unit: number;
  startRank: number;
  endRank: number;
  letterRange: string;
  total: number;
  mastered: number;
}

export interface CommonVocabOverviewDto {
  totalCount: number;
  masteredCount: number;
  units: CommonVocabUnitDto[];
  items: CommonVocabItemDto[];
}

export interface GroupReviewDto extends GroupExamDto {
  passageVi?: string | null;
}

export interface QuestionReviewDto {
  id: number;
  groupId?: number | null;
  questionNumber: number;
  partNumber: number;
  questionText: string;
  questionTextVi: string;
  transcriptQuestionEn: string;
  options: Record<string, string>;
  transcriptOptionsEn: Record<string, string>;
  optionsVi: Record<string, string>;
  correctAnswer: string;
  selectedAnswer?: string | null;
  isCorrect: boolean;
  flagged: boolean;
  note?: string | null;
  explanationVi: string;
  imageUrl?: string | null;
  vocab: VocabEntryDto[];
}

export interface AttemptReviewDto {
  attempt: AttemptSummaryDto;
  test: TestSummaryDto;
  groups: GroupReviewDto[];
  questions: QuestionReviewDto[];
}

export interface PartStatDto {
  partNumber: number;
  title: string;
  totalCorrect: number;
  totalQuestions: number;
  accuracyPercent: number;
}

export interface ScoreTrendPointDto {
  attemptId: number;
  testTitle: string;
  mode: string;
  listeningScore: number;
  readingScore: number;
  totalScore: number;
  accuracyPercent: number;
  submittedAt: string;
}

export interface AnalyticsOverviewDto {
  totalAttempts: number;
  completedFullTests: number;
  highestScore?: number | null;
  averageScore?: number | null;
  targetScore: number;
  totalQuestionsAnswered: number;
  overallAccuracyPercent: number;
  savedVocabCount: number;
  dueVocabCount: number;
  partStats: PartStatDto[];
  weakestParts: number[];
  scoreTrend: ScoreTrendPointDto[];
  recentAttempts: AttemptSummaryDto[];
}

export interface AdminOverviewDto {
  totalUsers: number;
  totalTests: number;
  testsWithAudio: number;
  totalQuestions: number;
  totalVocabEntries: number;
  totalSubmittedAttempts: number;
  coverageByYear: { year: number; totalTests: number; testsWithAudio: number }[];
}
