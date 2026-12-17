import type { LearningStatus, ReviewGrade, VocabularyEntry } from './types';

const MS_PER_DAY = 86_400_000;

export interface FSRSOutput {
  stability: number;
  difficultyScore: number;
  repetitionInterval: number;
  learningStatus: LearningStatus;
  nextReviewDate: string;
  lapses: number;
  retrievability: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes current memory retrievability (forgetting probability inverse)
 * using the FSRS power-law forgetting curve: R(t, S) = (1 + t / (9 * S))^-1
 */
export function calculateRetrievability(
  elapsedDays: number,
  stability: number
): number {
  if (stability <= 0) return 0;
  const t = Math.max(0, elapsedDays);
  return Math.pow(1 + t / (9 * stability), -1);
}

/**
 * Grade mapping:
 * - again (1): I Don't Know This Word -> reset interval, increase difficulty, increment lapses
 * - hard (2): I Am Not Sure -> short step, slight difficulty increase
 * - good (3): Standard recall -> standard FSRS growth
 * - easy (4): I Know This Word -> accelerated stability growth, promotes toward MASTERED
 */
export function scheduleNextReview(
  word: VocabularyEntry,
  grade: ReviewGrade,
  now: Date = new Date()
): FSRSOutput {
  const gradeVal =
    grade === 'again' ? 1 : grade === 'hard' ? 2 : grade === 'good' ? 3 : 4;

  const prevDiff = word.difficultyScore > 0 ? word.difficultyScore : 5.0;
  const prevStab = word.stability > 0 ? word.stability : 0.5;

  const elapsedDays = word.lastReviewedDate
    ? Math.max(
        0,
        (now.getTime() - new Date(word.lastReviewedDate).getTime()) / MS_PER_DAY
      )
    : 0;

  const retrievability = calculateRetrievability(elapsedDays, prevStab);

  // Update FSRS item difficulty D in [1, 10]
  const meanReversion = 0.25 * (5.0 - prevDiff);
  const deltaD = -0.85 * (gradeVal - 3);
  const nextDifficulty = clamp(
    Number((prevDiff + deltaD + meanReversion).toFixed(2)),
    1.0,
    10.0
  );

  let nextStability: number;
  let nextLapses = word.lapses;
  let nextIntervalDays: number;
  let nextStatus: LearningStatus = word.learningStatus;

  if (word.learningStatus === 'SUSPENDED') {
    return {
      stability: prevStab,
      difficultyScore: prevDiff,
      repetitionInterval: word.repetitionInterval,
      learningStatus: 'SUSPENDED',
      nextReviewDate: word.nextReviewDate ?? now.toISOString(),
      lapses: word.lapses,
      retrievability,
    };
  }

  if (grade === 'again') {
    nextLapses += 1;
    // Stability drops after lapse, bounded below at 0.4 days (~10h)
    nextStability = clamp(
      Number(
        (
          0.45 *
          Math.pow(nextDifficulty, -0.25) *
          Math.pow(prevStab + 1, 0.2)
        ).toFixed(2)
      ),
      0.4,
      3.0
    );
    nextIntervalDays = 0.01; // ~15 minutes in same-day queue, due immediately
    nextStatus = 'LEARNING';
  } else if (word.learningStatus === 'NEW' || word.totalReviewCount === 0) {
    // Initial learning stability based on first response
    const initialMap: Record<Exclude<ReviewGrade, 'again'>, number> = {
      hard: 0.8,
      good: 2.0,
      easy: 5.0,
    };
    nextStability = initialMap[grade];
    nextIntervalDays = grade === 'hard' ? 1 : grade === 'good' ? 2 : 5;
    nextStatus = grade === 'easy' && nextIntervalDays >= 5 ? 'REVIEW' : 'LEARNING';
  } else {
    // Recall success stability update: S' = S * (1 + exp(w8) * (11 - D) * S^-w9 * (exp((1-R)*w10) - 1) * bonus)
    const hardPenalty = grade === 'hard' ? 0.65 : 1.0;
    const easyBonus = grade === 'easy' ? 1.55 : 1.0;
    const growthFactor =
      1 +
      0.95 *
        ((11 - nextDifficulty) / 6) *
        Math.pow(Math.max(prevStab, 0.5), -0.15) *
        (Math.exp((1 - retrievability) * 1.1) - 0.65) *
        hardPenalty *
        easyBonus;

    nextStability = clamp(
      Number((prevStab * Math.max(1.15, growthFactor)).toFixed(2)),
      0.5,
      3650
    );

    if (grade === 'hard') {
      nextIntervalDays = Math.max(1, Math.round(Math.max(1, word.repetitionInterval) * 1.25));
    } else if (grade === 'good') {
      nextIntervalDays = Math.max(1, Math.round(nextStability));
    } else {
      nextIntervalDays = Math.max(3, Math.round(nextStability * 1.35));
    }

    // Status promotion rules
    if (
      nextIntervalDays >= 21 &&
      word.successfulReviewCount + 1 >= 3 &&
      (grade === 'good' || grade === 'easy')
    ) {
      nextStatus = 'MASTERED';
    } else if (nextIntervalDays >= 2) {
      nextStatus = 'REVIEW';
    } else {
      nextStatus = 'LEARNING';
    }
  }

  const nextDate = new Date(
    now.getTime() + Math.max(0.01, nextIntervalDays) * MS_PER_DAY
  );

  return {
    stability: nextStability,
    difficultyScore: nextDifficulty,
    repetitionInterval: Math.round(nextIntervalDays * 100) / 100,
    learningStatus: nextStatus,
    nextReviewDate: nextDate.toISOString(),
    lapses: nextLapses,
    retrievability: Number(retrievability.toFixed(3)),
  };
}

export function isWordDue(word: VocabularyEntry, now: Date = new Date()): boolean {
  if (word.learningStatus === 'SUSPENDED') return false;
  if (word.learningStatus === 'NEW') return false;
  if (!word.nextReviewDate) return true;
  return new Date(word.nextReviewDate).getTime() <= now.getTime();
}

export function buildStudyQueue(
  words: VocabularyEntry[],
  dailyNewLimit: number,
  dailyReviewLimit: number,
  todayNewDone: number,
  todayReviewsDone: number,
  collectionId?: string,
  now: Date = new Date()
): { dueWords: VocabularyEntry[]; newWords: VocabularyEntry[]; combined: VocabularyEntry[] } {
  const pool = collectionId && collectionId !== 'ALL'
    ? words.filter((w) => w.collectionIds.includes(collectionId))
    : words;

  const duePool = pool
    .filter((w) => isWordDue(w, now))
    .sort((a, b) => {
      const ta = a.nextReviewDate ? new Date(a.nextReviewDate).getTime() : 0;
      const tb = b.nextReviewDate ? new Date(b.nextReviewDate).getTime() : 0;
      return ta - tb;
    });

  const remainingReviews = Math.max(0, dailyReviewLimit - todayReviewsDone);
  const dueWords = duePool.slice(0, remainingReviews);

  const remainingNew = Math.max(0, dailyNewLimit - todayNewDone);
  const newWords = pool
    .filter((w) => w.learningStatus === 'NEW')
    .slice(0, remainingNew);

  return {
    dueWords,
    newWords,
    combined: [...dueWords, ...newWords],
  };
}

export function getUpcomingWorkload(
  words: VocabularyEntry[],
  days = 7,
  now: Date = new Date()
): Array<{ dayOffset: number; label: string; count: number }> {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  return Array.from({ length: days }, (_, dayOffset) => {
    const dayStart = new Date(startOfToday.getTime() + dayOffset * MS_PER_DAY);
    const dayEnd = new Date(dayStart.getTime() + MS_PER_DAY);

    const count = words.filter((w) => {
      if (w.learningStatus === 'SUSPENDED' || w.learningStatus === 'NEW') return false;
      if (!w.nextReviewDate) return dayOffset === 0;
      const t = new Date(w.nextReviewDate).getTime();
      if (dayOffset === 0) return t < dayEnd.getTime();
      return t >= dayStart.getTime() && t < dayEnd.getTime();
    }).length;

    const label = dayStart.toLocaleDateString('en-US', { weekday: 'short' });
    return { dayOffset, label, count };
  });
}

export function formatIntervalLabel(days: number, lang: 'fa' | 'en'): string {
  if (days < 1) {
    return lang === 'fa' ? 'امروز' : 'Today';
  }
  if (days === 1) {
    return lang === 'fa' ? '۱ روز دیگر' : 'In 1 day';
  }
  if (days < 30) {
    return lang === 'fa' ? `${Math.round(days)} روز دیگر` : `In ${Math.round(days)}d`;
  }
  const months = Math.round(days / 30);
  return lang === 'fa' ? `${months} ماه دیگر` : `In ${months}mo`;
}
