export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'phrasal_verb'
  | 'idiom'
  | 'preposition'
  | 'conjunction'
  | 'pronoun'
  | 'determiner'
  | 'modal_verb'
  | 'interjection'
  | 'phrase'
  | 'expression';

export type LearningStatus = 'NEW' | 'LEARNING' | 'REVIEW' | 'MASTERED' | 'SUSPENDED';

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';

export type InterfaceLanguage = 'fa' | 'en';
export type LearningDirection = 'en_to_fa' | 'fa_to_en';
export type AccentPreference = 'us' | 'uk';
export type ThemePreference = 'dark' | 'light' | 'system';

export type LearningModeId =
  | 'classic_flashcard'
  | 'reverse_flashcard'
  | 'multiple_choice'
  | 'definition_quiz'
  | 'fill_blank'
  | 'listening_quiz'
  | 'pronunciation_practice'
  | 'spelling_practice'
  | 'matching_game'
  | 'mixed_review';

export interface ExamplePair {
  en: string;
  fa: string;
}

export interface VocabularyEntry {
  id: string;
  englishWord: string;
  persianMeaning: string;
  alternativePersianMeanings: string[];
  englishDefinition: string;
  ipaPronunciation: string;
  britishAudioUrl?: string;
  americanAudioUrl?: string;
  partOfSpeech: PartOfSpeech;
  cefrLevel: CEFRLevel;
  difficulty: 1 | 2 | 3 | 4 | 5;
  examples: ExamplePair[];
  synonyms: string[];
  antonyms: string[];
  collocations: string[];
  phrasalExpressions: string[];
  wordFamily: string[];
  commonMistakes: string;
  usageNotes: string;
  tags: string[];
  topic: string;
  collectionIds: string[];
  frequencyLevel: 'high' | 'medium' | 'academic' | 'rare';
  frequencyRank?: number;
  frequencyCount?: number;
  cefrHint?: string;
  isFavorite: boolean;
  personalNotes: string;
  learningStatus: LearningStatus;
  // FSRS / SM-2 Spaced Repetition state
  stability: number;
  difficultyScore: number;
  elapsedDays: number;
  repetitionInterval: number; // in days
  lapses: number;
  nextReviewDate: string | null; // ISO timestamp
  lastReviewedDate: string | null; // ISO timestamp
  totalReviewCount: number;
  successfulReviewCount: number;
  createdAt: string;
  updatedAt: string;
  imageUrl?: string;
  syncState?: 'local' | 'synced' | 'pending';
}

export interface VocabularyCollection {
  id: string;
  titleEn: string;
  titleFa: string;
  descriptionEn: string;
  descriptionFa: string;
  categoryType: 'predefined' | 'custom';
  parentCategory?: string;
  tags: string[];
  iconKey: string;
  imageUrl?: string;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewLog {
  id: string;
  wordId: string;
  mode: LearningModeId;
  grade: ReviewGrade;
  wasCorrect: boolean;
  responseTimeMs: number;
  previousStatus: LearningStatus;
  newStatus: LearningStatus;
  scheduledDays: number;
  reviewedAt: string;
}

export interface LearningSessionSummary {
  id: string;
  mode: LearningModeId;
  collectionId?: string;
  totalItems: number;
  correctCount: number;
  xpEarned: number;
  durationSec: number;
  completedAt: string;
}

export interface UserProfile {
  name: string;
  level: number;
  xp: number;
  proficiencyLevel: CEFRLevel;
  learningGoal: 'daily' | 'business' | 'ielts_toefl' | 'travel' | 'tech';
  onboardingCompleted: boolean;
  isGuest: boolean;
  cloudEmail?: string | null;
  lastSyncedAt?: string | null;
}

export interface AppSettings {
  interfaceLanguage: InterfaceLanguage;
  learningDirection: LearningDirection;
  theme: ThemePreference;
  preferredAccent: AccentPreference;
  speechRate: number; // 0.7 to 1.3
  dailyNewWordGoal: number;
  dailyReviewGoal: number;
  preferredLearningMode: LearningModeId;
  flashcard3DEnabled: boolean;
  soundEffectsEnabled: boolean;
  hapticFeedbackEnabled: boolean;
  gamificationEnabled: boolean;
  notificationsEnabled: boolean;
  reminderTime: string; // HH:mm
  reminderCategories: {
    dailyGoal: boolean;
    dueReviews: boolean;
    streakReminder: boolean;
  };
  fontSizeScale: 'compact' | 'standard' | 'large';
  highContrastMode: boolean;
  cloudSyncEnabled: boolean;
}

export interface SearchFilters {
  query: string;
  cefrLevel: CEFRLevel | 'ALL';
  partOfSpeech: PartOfSpeech | 'ALL';
  collectionId: string | 'ALL';
  learningStatus: LearningStatus | 'ALL';
  favoritesOnly: boolean;
  difficulty: number | 'ALL';
}

export interface AchievementBadge {
  id: string;
  titleEn: string;
  titleFa: string;
  descriptionEn: string;
  descriptionFa: string;
  unlocked: boolean;
  progress: number;
  target: number;
}
