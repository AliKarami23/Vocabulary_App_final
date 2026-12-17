import { isWordDue } from './fsrs';
import type {
  AchievementBadge,
  CEFRLevel,
  LearningSessionSummary,
  ReviewLog,
  VocabularyCollection,
  VocabularyEntry,
} from './types';

export interface DailyActivityPoint {
  dateKey: string;
  label: string;
  reviewedCount: number;
  correctCount: number;
  newWordsCount: number;
}

export interface ComputedStats {
  totalWords: number;
  masteredWords: number;
  learningWords: number;
  reviewWords: number;
  newWords: number;
  suspendedWords: number;
  dueTodayCount: number;
  todayLearnedOrReviewed: number;
  todayNewWordsCount: number;
  todayReviewsCount: number;
  currentStreakDays: number;
  averageAccuracyPercent: number;
  reviewSuccessRatePercent: number;
  totalMinutesSpent: number;
  cefrProgress: Array<{ level: CEFRLevel; total: number; mastered: number; learned: number }>;
  collectionProgress: Array<{
    collectionId: string;
    total: number;
    mastered: number;
    studied: number;
    percentDone: number;
  }>;
  activitySeries: DailyActivityPoint[];
  achievements: AchievementBadge[];
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeStatistics(
  words: VocabularyEntry[],
  collections: VocabularyCollection[],
  logs: ReviewLog[],
  sessions: LearningSessionSummary[],
  rangeDays: 7 | 30 | 90 = 7,
  now: Date = new Date()
): ComputedStats {
  const totalWords = words.length;
  const masteredWords = words.filter((w) => w.learningStatus === 'MASTERED').length;
  const learningWords = words.filter((w) => w.learningStatus === 'LEARNING').length;
  const reviewWords = words.filter((w) => w.learningStatus === 'REVIEW').length;
  const newWords = words.filter((w) => w.learningStatus === 'NEW').length;
  const suspendedWords = words.filter((w) => w.learningStatus === 'SUSPENDED').length;
  const dueTodayCount = words.filter((w) => isWordDue(w, now)).length;

  const todayKey = toLocalDateKey(now);
  const cutoff = new Date(now.getTime() - rangeDays * 86_400_000);

  const logsInRange = logs.filter((l) => new Date(l.reviewedAt).getTime() >= cutoff.getTime());
  const logsToday = logs.filter((l) => toLocalDateKey(new Date(l.reviewedAt)) === todayKey);

  const uniqueWordsToday = new Set(logsToday.map((l) => l.wordId));
  const todayNewWordsCount = new Set(
    logsToday.filter((l) => l.previousStatus === 'NEW').map((l) => l.wordId)
  ).size;
  const todayReviewsCount = logsToday.filter((l) => l.previousStatus !== 'NEW').length;

  // Streak calculation from consecutive active days ending today or yesterday
  const activeDayKeys = new Set(logs.map((l) => toLocalDateKey(new Date(l.reviewedAt))));
  let currentStreakDays = 0;
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);

  if (!activeDayKeys.has(toLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDayKeys.has(toLocalDateKey(cursor))) {
    currentStreakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const totalReviews = logsInRange.length;
  const correctReviews = logsInRange.filter((l) => l.wasCorrect).length;
  const averageAccuracyPercent =
    totalReviews > 0 ? Math.round((correctReviews / totalReviews) * 100) : 0;

  const spacedLogs = logsInRange.filter((l) => l.previousStatus !== 'NEW');
  const spacedCorrect = spacedLogs.filter((l) => l.wasCorrect).length;
  const reviewSuccessRatePercent =
    spacedLogs.length > 0 ? Math.round((spacedCorrect / spacedLogs.length) * 100) : 0;

  const totalSeconds = sessions
    .filter((s) => new Date(s.completedAt).getTime() >= cutoff.getTime())
    .reduce((acc, s) => acc + s.durationSec, 0);
  const logDerivedSeconds = Math.round(
    logsInRange.reduce((acc, l) => acc + Math.min(30_000, Math.max(1500, l.responseTimeMs)), 0) / 1000
  );
  const totalMinutesSpent = Math.round(Math.max(totalSeconds, logDerivedSeconds) / 60);

  const levels: CEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const cefrProgress = levels.map((level) => {
    const bucket = words.filter((w) => w.cefrLevel === level);
    return {
      level,
      total: bucket.length,
      mastered: bucket.filter((w) => w.learningStatus === 'MASTERED').length,
      learned: bucket.filter((w) => w.learningStatus !== 'NEW').length,
    };
  });

  const collectionProgress = collections.map((col) => {
    const bucket = words.filter((w) => w.collectionIds.includes(col.id));
    const studied = bucket.filter((w) => w.learningStatus !== 'NEW').length;
    const mastered = bucket.filter((w) => w.learningStatus === 'MASTERED').length;
    const percentDone =
      bucket.length > 0 ? Math.round(((studied * 0.6 + mastered * 0.4) / bucket.length) * 100) : 0;
    return {
      collectionId: col.id,
      total: bucket.length,
      mastered,
      studied,
      percentDone: Math.min(100, percentDone),
    };
  });

  const seriesDays = rangeDays === 7 ? 7 : rangeDays === 30 ? 14 : 14;
  const activitySeries: DailyActivityPoint[] = [];
  for (let i = seriesDays - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = toLocalDateKey(d);
    const dayLogs = logs.filter((l) => toLocalDateKey(new Date(l.reviewedAt)) === key);
    activitySeries.push({
      dateKey: key,
      label: d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' }),
      reviewedCount: dayLogs.length,
      correctCount: dayLogs.filter((l) => l.wasCorrect).length,
      newWordsCount: new Set(dayLogs.filter((l) => l.previousStatus === 'NEW').map((l) => l.wordId)).size,
    });
  }

  const studiedTotal = words.filter((w) => w.learningStatus !== 'NEW').length;
  const achievements: AchievementBadge[] = [
    {
      id: 'first_steps',
      titleEn: 'First Spark',
      titleFa: 'اولین جرقه',
      descriptionEn: 'Study your first 5 vocabulary words',
      descriptionFa: 'یادگیری ۵ لغت اول',
      unlocked: studiedTotal >= 5,
      progress: Math.min(5, studiedTotal),
      target: 5,
    },
    {
      id: 'streak_3',
      titleEn: 'Three-Day Rhythm',
      titleFa: 'ریتم سه‌روزه',
      descriptionEn: 'Maintain a 3-day study streak',
      descriptionFa: 'حفظ زنجیره مطالعه ۳ روز متوالی',
      unlocked: currentStreakDays >= 3,
      progress: Math.min(3, currentStreakDays),
      target: 3,
    },
    {
      id: 'master_10',
      titleEn: 'Memory Anchor',
      titleFa: 'لنگر حافظه',
      descriptionEn: 'Master 10 words via spaced repetition',
      descriptionFa: 'تثبیت ۱۰ لغت با تکرار با فاصله',
      unlocked: masteredWords >= 10,
      progress: Math.min(10, masteredWords),
      target: 10,
    },
    {
      id: 'polyglot_50',
      titleEn: 'Lexicon Builder',
      titleFa: 'معمار واژگان',
      descriptionEn: 'Complete 50 total card reviews',
      descriptionFa: 'انجام ۵۰ مرور موفق یا تمرینی',
      unlocked: logs.length >= 50,
      progress: Math.min(50, logs.length),
      target: 50,
    },
  ];

  return {
    totalWords,
    masteredWords,
    learningWords,
    reviewWords,
    newWords,
    suspendedWords,
    dueTodayCount,
    todayLearnedOrReviewed: uniqueWordsToday.size,
    todayNewWordsCount,
    todayReviewsCount,
    currentStreakDays,
    averageAccuracyPercent,
    reviewSuccessRatePercent,
    totalMinutesSpent,
    cefrProgress,
    collectionProgress,
    activitySeries,
    achievements,
  };
}
