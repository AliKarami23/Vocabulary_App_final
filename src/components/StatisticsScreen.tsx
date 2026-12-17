import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Clock, Flame, Target, TrendingUp } from 'lucide-react';
import { t } from '../core/i18n';
import { computeStatistics } from '../core/statsEngine';
import type {
  AppSettings,
  LearningSessionSummary,
  ReviewLog,
  VocabularyCollection,
  VocabularyEntry,
} from '../core/types';

interface StatisticsScreenProps {
  words: VocabularyEntry[];
  collections: VocabularyCollection[];
  reviewLogs: ReviewLog[];
  sessions: LearningSessionSummary[];
  settings: AppSettings;
}

export function StatisticsScreen({
  words,
  collections,
  reviewLogs,
  sessions,
  settings,
}: StatisticsScreenProps) {
  const lang = settings.interfaceLanguage;
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(7);

  const stats = useMemo(
    () => computeStatistics(words, collections, reviewLogs, sessions, rangeDays),
    [words, collections, reviewLogs, sessions, rangeDays]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {t(lang, 'navStats')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'fa'
              ? 'گزارش واقعی پیشرفت بر اساس مطالعه و مرورهای ثبت‌شده شما'
              : 'Real analytics calculated strictly from your study sessions and FSRS logs'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.05]">
          {([7, 30, 90] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRangeDays(r)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                rangeDays === r
                  ? 'bg-white dark:bg-sky-500/20 text-sky-600 dark:text-sky-200 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {r}D
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="glass-surface rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>{t(lang, 'masteredWordsLabel')}</span>
          </div>
          <div className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {stats.masteredWords} <span className="text-xs font-normal text-slate-400">/ {stats.totalWords}</span>
          </div>
        </div>

        <div className="glass-surface rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'fa' ? 'زنجیره پیوسته' : 'Current Streak'}</span>
          </div>
          <div className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {stats.currentStreakDays} {t(lang, 'days')}
          </div>
        </div>

        <div className="glass-surface rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Target className="w-3.5 h-3.5 text-sky-400" />
            <span>{t(lang, 'accuracy')}</span>
          </div>
          <div className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {stats.averageAccuracyPercent}%
          </div>
        </div>

        <div className="glass-surface rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Clock className="w-3.5 h-3.5 text-indigo-400" />
            <span>{lang === 'fa' ? 'زمان مطالعه' : 'Time Spent'}</span>
          </div>
          <div className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {stats.totalMinutesSpent}m
          </div>
        </div>
      </div>

      {/* Activity Chart & CEFR Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 glass-surface rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-400" />
              <span>{lang === 'fa' ? 'نمودار فعالیت روزانه' : 'Daily Activity Chart'}</span>
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {lang === 'fa' ? `نرخ موفقیت مرور: ${stats.reviewSuccessRatePercent}%` : `Review Success: ${stats.reviewSuccessRatePercent}%`}
            </span>
          </div>

          <div className="flex items-end justify-between gap-2 h-36 pt-3">
            {stats.activitySeries.map((pt) => {
              const maxVal = Math.max(5, ...stats.activitySeries.map((p) => p.reviewedCount));
              const h = pt.reviewedCount === 0 ? 8 : Math.max(18, Math.round((pt.reviewedCount / maxVal) * 110));
              return (
                <div key={pt.dateKey} className="flex-1 flex flex-col items-center gap-1.5">
                  <span className="text-[10px] font-mono-tabular text-slate-400">
                    {pt.reviewedCount > 0 ? pt.reviewedCount : ''}
                  </span>
                  <div
                    className={`w-full max-w-[28px] rounded-t-xl transition-all ${
                      pt.reviewedCount > 0
                        ? 'bg-gradient-to-t from-sky-500 to-indigo-400'
                        : 'bg-slate-200 dark:bg-white/[0.06]'
                    }`}
                    style={{ height: `${h}px` }}
                  />
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {pt.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 glass-surface rounded-3xl p-5 space-y-3.5">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
            {lang === 'fa' ? 'پیشرفت بر اساس سطح CEFR' : 'Progress by CEFR Level'}
          </h2>
          <div className="space-y-3">
            {stats.cefrProgress.map((row) => {
              const pct = row.total > 0 ? Math.round((row.learned / row.total) * 100) : 0;
              return (
                <div key={row.level} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-bold text-slate-800 dark:text-white">{row.level}</span>
                    <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                      {row.learned} / {row.total} ({row.mastered} {lang === 'fa' ? 'تثبیت' : 'mastered'})
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-white/[0.07] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400"
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Achievements / Gamification (Respectful, Toggleable) */}
      {settings.gamificationEnabled && (
        <section className="glass-surface rounded-3xl p-5 space-y-4">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            <span>{lang === 'fa' ? 'دستاوردها و نشان‌های یادگیری' : 'Milestones & Achievements'}</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {stats.achievements.map((badge) => (
              <div
                key={badge.id}
                className={`p-4 rounded-2xl border transition-all ${
                  badge.unlocked
                    ? 'bg-amber-500/10 border-amber-400/35'
                    : 'bg-slate-100/70 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/[0.06] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    {lang === 'fa' ? badge.titleFa : badge.titleEn}
                  </span>
                  <span className="font-mono-tabular text-xs font-semibold text-amber-500">
                    {badge.progress}/{badge.target}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {lang === 'fa' ? badge.descriptionFa : badge.descriptionEn}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
