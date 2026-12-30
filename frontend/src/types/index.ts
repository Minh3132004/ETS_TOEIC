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
  avatarUrl?: string | null;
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
  hasQuestionAudio: boolean;
  hasDictation: boolean;
  dictationSegmentCount: number;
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
  audioUrl?: string | null;
}

export interface QuestionExamDto {
  id: number;
  groupId?: number | null;
  questionNumber: number;
  partNumber: number;
  questionText: string;
  options: Record<string, string>;
  imageUrl?: string | null;
  audioUrl?: string | null;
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
  audioUrl?: string | null;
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

export interface ActivityDayDto {
  date: string;
  totalCount: number;
  loginCount: number;
  studyActions: number;
  level: number;
}

export interface ActivityHeatmapDto {
  year?: number | null;
  availableYears: number[];
  totalActivities: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
  startDate: string;
  endDate: string;
  days: ActivityDayDto[];
}

export interface AdminOverviewDto {
  totalUsers: number;
  totalTests: number;
  testsWithAudio: number;
  testsWithQuestionAudio: number;
  testsWithDictation: number;
  totalDictationSegments: number;
  r2Enabled: boolean;
  r2PublicUrl?: string | null;
  totalQuestions: number;
  totalVocabEntries: number;
  totalSubmittedAttempts: number;
  coverageByYear: { year: number; totalTests: number; testsWithAudio: number }[];
}

export interface DictationBlank {
  word: string;
  start: number;
  end: number;
}

export interface DictationVocabItem {
  word: string;
  pos?: string;
  ipa?: string;
  meaningVi?: string;
}

export interface DictationTestSummaryDto {
  testId: number;
  year: number;
  testNumber: number;
  slug: string;
  title: string;
  totalSegments: number;
  completedFillBlank: number;
  completedFullTyping: number;
}

export interface DictationSegmentDto {
  id: number;
  partNumber: number;
  questionStart: number;
  questionEnd: number;
  segmentIndex: number;
  label?: string | null;
  textEn: string;
  textVi?: string | null;
  blanks: DictationBlank[];
  vocab: DictationVocabItem[];
  audioUrl?: string | null;
  imageUrl?: string | null;
  completedFillBlank: boolean;
  accuracyFillBlank: number;
  completedFullTyping: boolean;
  accuracyFullTyping: number;
}

export interface DictationTestDetailDto {
  testId: number;
  year: number;
  testNumber: number;
  slug: string;
  title: string;
  partSegmentCounts: Record<string, number>;
  segments: DictationSegmentDto[];
}

export interface DictationProgressResultDto {
  segmentId: number;
  mode: string;
  completed: boolean;
  accuracyPercent: number;
  attempts: number;
}

export interface GrammarCategoryDto {
  slug: string;
  title: string;
  order: number;
  totalLessons: number;
  completedLessons: number;
}

export interface GrammarLessonSummaryDto {
  id: number;
  slug: string;
  categorySlug: string;
  categoryTitle: string;
  categoryOrder: number;
  lessonOrder: number;
  globalOrder: number;
  titleVi: string;
  titleEn?: string | null;
  cefrLevel: string;
  summary?: string | null;
  quizCount: number;
  completed: boolean;
  bestQuizScore: number;
}

export interface GrammarOverviewDto {
  totalLessons: number;
  completedCount: number;
  categories: GrammarCategoryDto[];
  cefrCounts: Record<string, number>;
  lessons: GrammarLessonSummaryDto[];
}

export interface GrammarSectionToc {
  id: string;
  num: string;
  title: string;
}

export interface GrammarQuizItem {
  index: number;
  questionHtml: string;
  options: string[];
  correctIndex: number;
  explanationHtml?: string;
}

export interface GrammarNavLinkDto {
  slug: string;
  titleVi: string;
  cefrLevel: string;
  lessonOrder: number;
}

export interface GrammarLessonDetailDto {
  id: number;
  slug: string;
  categorySlug: string;
  categoryTitle: string;
  lessonOrder: number;
  categoryTotal: number;
  globalOrder: number;
  titleVi: string;
  titleEn?: string | null;
  cefrLevel: string;
  summary?: string | null;
  sections: GrammarSectionToc[];
  contentHtml: string;
  quizzes: GrammarQuizItem[];
  completed: boolean;
  bestQuizScore: number;
  quizTotal: number;
  prevLesson?: GrammarNavLinkDto | null;
  nextLesson?: GrammarNavLinkDto | null;
}

export interface GrammarProgressResultDto {
  lessonId: number;
  completed: boolean;
  bestQuizScore: number;
  quizTotal: number;
}

export interface TopicSummaryDto {
  topicId: string;
  topicOrder: number;
  titleVi: string;
  titleEn: string;
  total: number;
  mastered: number;
}

export interface TopicVocabItemDto {
  id: number;
  sourceId: string;
  sortOrder: number;
  word: string;
  ipa: string;
  partOfSpeech: string;
  meaningVi: string;
  topicId: string;
  topicTitleVi: string;
  topicTitleEn: string;
  targetBand: string;
  cefrLevel: string;
  examples: string[];
  mnemonicTip: string;
  paraphrasePair: string;
  mastered: boolean;
  savedToFlashcards: boolean;
}

export interface TopicVocabOverviewDto {
  totalCount: number;
  masteredCount: number;
  topics: TopicSummaryDto[];
  items: TopicVocabItemDto[];
}

export interface RoadmapLessonSummaryDto {
  id: number;
  slug: string;
  stageKey: string;
  stageOrder: number;
  stageTitle: string;
  targetBand: string;
  lessonOrder: number;
  globalOrder: number;
  title: string;
  tagline: string;
  minutes: number;
  perTestP5: number;
  perTestP6: number;
  rulesCount: number;
  practiceCount: number;
  completed: boolean;
  bestScore: number;
}

export interface RoadmapCheckpointSummaryDto {
  id: number;
  stageKey: string;
  stageOrder: number;
  targetBand: string;
  title: string;
  passScore: number;
  totalQuestions: number;
  passed: boolean;
  bestScore: number;
}

export interface RoadmapStageDto {
  stageKey: string;
  stageOrder: number;
  stageTitle: string;
  targetBand: string;
  completedLessons: number;
  totalLessons: number;
  lessons: RoadmapLessonSummaryDto[];
  checkpoint?: RoadmapCheckpointSummaryDto | null;
}

export interface RoadmapOverviewDto {
  totalLessons: number;
  completedLessons: number;
  passedCheckpoints: number;
  totalCheckpoints: number;
  stages: RoadmapStageDto[];
}

export interface RoadmapNavLinkDto {
  slug: string;
  title: string;
  targetBand: string;
}

export interface RoadmapLessonDetailDto {
  id: number;
  slug: string;
  stageKey: string;
  stageOrder: number;
  stageTitle: string;
  targetBand: string;
  lessonOrder: number;
  globalOrder: number;
  title: string;
  tagline: string;
  minutes: number;
  perTestP5: number;
  perTestP6: number;
  ruleFormula: string;
  sheet: Record<string, any>;
  pedagogy: Record<string, any>;
  practice: Array<{
    id: string;
    text: string;
    options: Record<string, string>;
    correctAnswer: string;
    explanation: string;
  }>;
  tips: Array<Record<string, any>>;
  completed: boolean;
  bestScore: number;
  prevLesson?: RoadmapNavLinkDto | null;
  nextLesson?: RoadmapNavLinkDto | null;
}

export interface RoadmapCheckpointDetailDto {
  id: number;
  stageKey: string;
  stageOrder: number;
  targetBand: string;
  title: string;
  passScore: number;
  totalQuestions: number;
  questions: Array<{
    id: string;
    number?: number;
    text: string;
    options: Record<string, string>;
    correctAnswer: string;
    subCategory?: string;
    grammarTag?: string;
    clueHint?: string;
    explanation?: string;
  }>;
  passed: boolean;
  bestScore: number;
}

export interface RoadmapProgressResultDto {
  itemType: string;
  itemKey: string;
  completed: boolean;
  bestScore: number;
  totalQuestions: number;
}

export type NoteColor = 'default' | 'yellow' | 'blue' | 'green' | 'pink';

export interface UserNoteDto {
  id: number;
  title: string;
  content: string;
  color: NoteColor;
  pinned: boolean;
  pagePath?: string | null;
  pageLabel?: string | null;
  createdAt: string;
  updatedAt: string;
}
