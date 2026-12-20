import { BookOpen, Flame, History, Search, Settings, Sparkles, Star } from 'lucide-react';
import { t } from '../core/i18n';
import type { ComputedStats } from '../core/statsEngine';
import type { AppSettings, UserProfile, VocabularyCollection, VocabularyEntry } from '../core/types';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeDashboardProps {
  profile: UserProfile;
  settings: AppSettings;
  stats: ComputedStats;
  collections: VocabularyCollection[];
  words: VocabularyEntry[];
  onStartLearning: (collectionId?: string) => void;
  onStartReview: () => void;
  onOpenSearch: () => void;
  onOpenCollections: () => void;
  onOpenWordDetail: (word: VocabularyEntry) => void;
  onGoSettings: () => void;
}

export function HomeDashboard({
  profile,
  settings,
  stats,
  collections,
  words,
  onStartLearning,
  onStartReview,
  onOpenSearch,
  onOpenCollections,
  onOpenWordDetail,
  onGoSettings,
}: HomeDashboardProps) {
  const lang = settings.interfaceLanguage;
  const dailyGoal = Math.max(1, settings.dailyNewWordGoal);
  const todayProgressCount = Math.min(dailyGoal, stats.todayLearnedOrReviewed);
  const goalPercent = Math.min(100, Math.round((todayProgressCount / dailyGoal) * 100));

  const ringRadius = 38;
  const circumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = circumference - (goalPercent / 100) * circumference;

  const totalLearned = words.filter((w) => w.learningStatus !== 'NEW').length;
  const recentWords = [...words]
    .filter((w) => w.lastReviewedDate !== null)
    .sort((a, b) => new Date(b.lastReviewedDate!).getTime() - new Date(a.lastReviewedDate!).getTime())
    .slice(0, 4);
  const favoriteWords = words.filter((w) => w.isFavorite).slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Top Personalized Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-sky-400/25 to-indigo-500/30 border border-sky-400/35 flex items-center justify-center font-display font-bold text-base text-sky-600 dark:text-sky-200 shrink-0">
            {profile.name.trim().slice(0, 2).toUpperCase() || 'AH'}
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-300">{t(lang, 'goodMorning')}</p>
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight">
              <bdi>{profile.name}</bdi>
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {settings.gamificationEnabled && (
            <>
              <div className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full bg-amber-500/12 border border-amber-500/25 text-amber-600 dark:text-amber-300 text-xs font-semibold tabular-nums whitespace-nowrap">
                <Flame className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  {stats.currentStreakDays} {t(lang, 'days')}
                </span>
              </div>
              <div className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full bg-indigo-500/12 border border-indigo-400/25 text-indigo-600 dark:text-indigo-200 text-xs font-semibold tabular-nums whitespace-nowrap">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  {profile.xp} {t(lang, 'xp')}
                </span>
              </div>
            </>
          )}

          <div className="lg:hidden">
            <PWAInstallButton lang={lang} variant="compact" />
          </div>

          <button
            type="button"
            onClick={onOpenSearch}
            aria-label={lang === 'fa' ? 'جستجوی لغات' : 'Search vocabulary'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 transition-colors shrink-0"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onGoSettings}
            aria-label={t(lang, 'navSettings')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 transition-colors lg:hidden shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main 2-column Responsive Split: Hero Progress + Spaced Review / Recent */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 space-y-5">
          {/* Daily Goal Hero Glass Card */}
          <section className="glass-surface rounded-3xl p-5 sm:p-6 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -end-16 w-48 h-48 rounded-full bg-amber-500/10 blur-3xl"
            />
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t(lang, 'dailyGoalTitle')}: {dailyGoal} {t(lang, 'wordsUnit')}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {stats.totalWords.toLocaleString()} {lang === 'fa' ? 'لغت آفلاین' : 'offline words'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 py-2">
              <div className="flex items-center gap-5">
                <div className="relative w-24 h-24 shrink-0">
                  <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
                    <defs>
                      <linearGradient id="dailyRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#38BDF8" />
                        <stop offset="55%" stopColor="#818CF8" />
                        <stop offset="100%" stopColor="#F59E0B" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      className="text-slate-200 dark:text-white/[0.08]"
                      strokeWidth="8"
                    />
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      fill="none"
                      stroke="url(#dailyRingGrad)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      className="transition-all duration-500"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                      {goalPercent}%
                    </span>
                  </div>
                </div>

                <div>
                  <div dir="ltr" className="font-display text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {todayProgressCount} / {dailyGoal}
                  </div>
                  <p className="text-sm text-slate-500 dark:text-slate-300 mt-0.5">
                    {goalPercent}% {t(lang, 'complete')}
                  </p>
                </div>
              </div>

              <div className="hidden sm:flex w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500/20 to-orange-600/20 border border-amber-400/25 items-center justify-center shadow-[0_0_28px_rgba(245,158,11,0.2)]">
                <Flame className="w-9 h-9 text-amber-400" />
              </div>
            </div>

            {/* 3-Column Metrics Strip */}
            <div className="grid grid-cols-3 gap-3 pt-4 mt-4 border-t border-slate-200/80 dark:border-white/[0.08]">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(lang, 'wordsLearnedLabel')}
                </p>
                <p className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {totalLearned.toLocaleString()}
                </p>
              </div>
              <div className="border-s border-slate-200/80 dark:border-white/[0.08] ps-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(lang, 'dailyGoalLabel')}
                </p>
                <p className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {dailyGoal} {t(lang, 'wordsUnit')}
                </p>
              </div>
              <div className="border-s border-slate-200/80 dark:border-white/[0.08] ps-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(lang, 'masteredWordsLabel')}
                </p>
                <p className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {stats.masteredWords.toLocaleString()}
                </p>
              </div>
            </div>
          </section>

          {/* Primary Gradient CTA Button */}
          <button
            type="button"
            onClick={() => onStartLearning()}
            className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#5A6AF8] via-[#6B63FA] to-[#805AF9] hover:brightness-110 active:scale-[0.99] text-white font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-[0_14px_32px_-8px_rgba(99,102,241,0.65)] transition-all"
          >
            <BookOpen className="w-5 h-5" />
            <span>
              {totalLearned > 0 ? t(lang, 'continueLearning') : t(lang, 'startLearning')} ·{' '}
              {dailyGoal} {t(lang, 'wordsToday')}
            </span>
          </button>

          {/* Unified Complete Offline Lexicon Overview (No Category Decks) */}
          <section className="glass-surface rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t(lang, 'learningDecks')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'fa'
                    ? `${stats.totalWords.toLocaleString()} لغت انگلیسی آمریکایی (۱۰۰٪ آفلاین و یکپارچه بدون دسته‌بندی)`
                    : `${stats.totalWords.toLocaleString()} American English words — unified offline lexicon`}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCollections}
                className="min-h-[38px] px-3.5 rounded-xl bg-sky-500/15 border border-sky-400/30 text-xs font-semibold text-sky-600 dark:text-sky-300 hover:bg-sky-500/25 transition-colors shrink-0"
              >
                {t(lang, 'seeAll')}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'fa' ? 'جدید' : 'New'}
                </div>
                <div className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {stats.newWords.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-amber-500/10">
                <div className="text-[11px] text-amber-600 dark:text-amber-300">
                  {lang === 'fa' ? 'در حال یادگیری' : 'Learning'}
                </div>
                <div className="font-display text-lg font-bold text-amber-600 dark:text-amber-300 tabular-nums mt-0.5">
                  {stats.learningWords.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-sky-500/10">
                <div className="text-[11px] text-sky-600 dark:text-sky-300">
                  {lang === 'fa' ? 'در حال مرور' : 'Review'}
                </div>
                <div className="font-display text-lg font-bold text-sky-600 dark:text-sky-300 tabular-nums mt-0.5">
                  {stats.reviewWords.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-500/10">
                <div className="text-[11px] text-emerald-600 dark:text-emerald-300">
                  {lang === 'fa' ? 'تثبیت‌شده' : 'Mastered'}
                </div>
                <div className="font-display text-lg font-bold text-emerald-600 dark:text-emerald-300 tabular-nums mt-0.5">
                  {stats.masteredWords.toLocaleString()}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Today's Spaced Review, Weekly Activity & Recent/Favorites */}
        <div className="xl:col-span-5 space-y-5">
          {/* Today's Spaced Review Card (matches Reference Image 4 bottom card) */}
          <section className="glass-surface rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                {t(lang, 'todaysReview')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {stats.dueTodayCount} {t(lang, 'readyForReview')}
              </p>
            </div>
            <button
              type="button"
              onClick={onStartReview}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.07] hover:bg-slate-200 dark:hover:bg-white/[0.12] border border-slate-200 dark:border-white/[0.12] text-sm font-semibold text-slate-800 dark:text-white flex items-center gap-2 shrink-0 transition-colors"
            >
              <History className="w-4 h-4 text-sky-400" />
              <span>{t(lang, 'reviewNow')}</span>
            </button>
          </section>

          {/* 7-Day Activity Mini Chart */}
          <section className="glass-surface rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                {lang === 'fa' ? 'فعالیت ۷ روز اخیر' : 'Weekly Study Activity'}
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {stats.averageAccuracyPercent}% {t(lang, 'accuracy')}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
              {stats.activitySeries.slice(-7).map((pt) => {
                const maxVal = Math.max(5, ...stats.activitySeries.map((p) => p.reviewedCount));
                const h = pt.reviewedCount === 0 ? 8 : Math.max(16, Math.round((pt.reviewedCount / maxVal) * 76));
                return (
                  <div key={pt.dateKey} className="flex flex-col items-center gap-1.5">
                    <div
                      title={`${pt.label}: ${pt.reviewedCount}`}
                      className={`w-full max-w-[26px] rounded-lg transition-all ${
                        pt.reviewedCount > 0
                          ? 'bg-gradient-to-t from-sky-500 to-indigo-400 shadow-[0_0_12px_rgba(56,189,248,0.3)]'
                          : 'bg-slate-200 dark:bg-white/[0.07]'
                      }`}
                      style={{ height: `${h}px` }}
                    />
                    <span className="text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400">
                      {pt.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recently Studied & Favorites */}
          <section className="glass-surface rounded-2xl p-4 sm:p-5 space-y-4">
            <div>
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white mb-2.5">
                {recentWords.length > 0 ? t(lang, 'recentlyLearned') : t(lang, 'favoriteWords')}
              </h3>
              {recentWords.length === 0 && favoriteWords.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 py-3">
                  {lang === 'fa'
                    ? 'هنوز لغتی مرور نشده است. با دکمه «شروع یادگیری» اولین کارت را مطالعه کنید!'
                    : 'No cards studied yet. Tap Start Learning to study your first flashcard!'}
                </div>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {(recentWords.length > 0 ? recentWords : favoriteWords).map((word) => (
                    <button
                      key={word.id}
                      type="button"
                      onClick={() => onOpenWordDetail(word)}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-start hover:bg-slate-100/60 dark:hover:bg-white/[0.03] px-2 -mx-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {word.englishWord}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {word.persianMeaning}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs text-slate-400">
                        <span>{word.cefrLevel}</span>
                        {word.isFavorite && <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
