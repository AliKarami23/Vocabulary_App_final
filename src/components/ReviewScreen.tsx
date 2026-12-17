import { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, History, Layers, PauseCircle, Shuffle } from 'lucide-react';
import { formatIntervalLabel, getUpcomingWorkload, isWordDue } from '../core/fsrs';
import { formatStatus, t } from '../core/i18n';
import type { AppSettings, LearningModeId, LearningStatus, ReviewGrade, VocabularyEntry } from '../core/types';
import { Flashcard3D } from './Flashcard3D';

interface ReviewScreenProps {
  words: VocabularyEntry[];
  settings: AppSettings;
  streakDays: number;
  onGradeWord: (word: VocabularyEntry, grade: ReviewGrade, responseTimeMs: number, mode: LearningModeId) => void;
  onToggleFavorite: (wordId: string) => void;
  onOpenDetail: (word: VocabularyEntry) => void;
  onStartMixedReview: () => void;
}

export function ReviewScreen({
  words,
  settings,
  streakDays,
  onGradeWord,
  onToggleFavorite,
  onOpenDetail,
  onStartMixedReview,
}: ReviewScreenProps) {
  const lang = settings.interfaceLanguage;
  const [statusFilter, setStatusFilter] = useState<LearningStatus | 'DUE'>('DUE');
  const [studyingQueue, setStudyingQueue] = useState(false);

  const dueWords = useMemo(() => words.filter((w) => isWordDue(w)), [words]);
  const workload = useMemo(() => getUpcomingWorkload(words, 7), [words]);

  const filteredList = useMemo(() => {
    if (statusFilter === 'DUE') return dueWords;
    return words.filter((w) => w.learningStatus === statusFilter);
  }, [words, dueWords, statusFilter]);

  if (studyingQueue) {
    const queue = dueWords.length > 0 ? dueWords : words.filter((w) => w.learningStatus !== 'NEW').slice(0, 15);
    return (
      <Flashcard3D
        words={queue}
        deckTitle={t(lang, 'todaysReview')}
        streakDays={streakDays}
        settings={settings}
        onGradeWord={(w, grade, ms) => onGradeWord(w, grade, ms, 'classic_flashcard')}
        onToggleFavorite={onToggleFavorite}
        onOpenDetail={onOpenDetail}
        onClose={() => setStudyingQueue(false)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {t(lang, 'navReview')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'fa'
              ? 'زمان‌بندی هوشمند FSRS بر اساس منحنی فراموشی و سابقه مرورهای شما'
              : 'FSRS spaced repetition queue based on memory stability and forgetting probability'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setStudyingQueue(true)}
            disabled={dueWords.length === 0 && words.every((w) => w.learningStatus === 'NEW')}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#5A6AF8] to-[#805AF9] text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-45 shadow-lg shadow-indigo-500/25"
          >
            <History className="w-4 h-4" />
            <span>
              {t(lang, 'reviewNow')} ({dueWords.length})
            </span>
          </button>

          <button
            type="button"
            onClick={onStartMixedReview}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-200/70 dark:bg-white/[0.07] border border-slate-200 dark:border-white/[0.12] text-sm font-semibold text-slate-800 dark:text-white flex items-center gap-2"
          >
            <Shuffle className="w-4 h-4 text-sky-400" />
            <span>{lang === 'fa' ? 'مرور ترکیبی' : 'Mixed Review'}</span>
          </button>
        </div>
      </div>

      {/* Upcoming 7-day workload forecast */}
      <section className="glass-surface rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-sky-400" />
            <span>{lang === 'fa' ? 'پیش‌بینی حجم مرور ۷ روز آینده' : '7-Day Review Workload Forecast'}</span>
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {lang === 'fa' ? `سقف روزانه: ${settings.dailyReviewGoal}` : `Daily Limit: ${settings.dailyReviewGoal}`}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
          {workload.map((day) => {
            const maxC = Math.max(4, ...workload.map((d) => d.count));
            const h = day.count === 0 ? 10 : Math.max(20, Math.round((day.count / maxC) * 84));
            return (
              <div key={day.dayOffset} className="flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-300">
                  {day.count}
                </span>
                <div
                  className={`w-full max-w-[32px] rounded-xl transition-all ${
                    day.dayOffset === 0 && day.count > 0
                      ? 'bg-gradient-to-t from-amber-500 to-orange-400'
                      : day.count > 0
                      ? 'bg-gradient-to-t from-sky-500 to-indigo-400'
                      : 'bg-slate-200 dark:bg-white/[0.07]'
                  }`}
                  style={{ height: `${h}px` }}
                />
                <span className="text-[11px] text-slate-500 dark:text-slate-400">{day.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* State Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.06]">
        {(
          [
            ['DUE', lang === 'fa' ? `سررسید (${dueWords.length})` : `Due (${dueWords.length})`],
            ['LEARNING', `${formatStatus('LEARNING', lang)} (${words.filter((w) => w.learningStatus === 'LEARNING').length})`],
            ['REVIEW', `${formatStatus('REVIEW', lang)} (${words.filter((w) => w.learningStatus === 'REVIEW').length})`],
            ['MASTERED', `${formatStatus('MASTERED', lang)} (${words.filter((w) => w.learningStatus === 'MASTERED').length})`],
            ['NEW', `${formatStatus('NEW', lang)} (${words.filter((w) => w.learningStatus === 'NEW').length})`],
            ['SUSPENDED', `${formatStatus('SUSPENDED', lang)} (${words.filter((w) => w.learningStatus === 'SUSPENDED').length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setStatusFilter(id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
              statusFilter === id
                ? 'bg-white dark:bg-sky-500/20 text-sky-600 dark:text-sky-200 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Filtered Words List */}
      {filteredList.length === 0 ? (
        <div className="glass-surface rounded-3xl p-8 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
            {statusFilter === 'DUE' ? t(lang, 'noDueTitle') : lang === 'fa' ? 'موردی در این وضعیت نیست' : 'No words in this state'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {statusFilter === 'DUE' ? t(lang, 'noDueDesc') : ''}
          </p>
        </div>
      ) : (
        <div className="glass-surface rounded-2xl divide-y divide-slate-200/70 dark:divide-white/[0.06]">
          {filteredList.slice(0, 40).map((word) => (
            <button
              key={word.id}
              type="button"
              onClick={() => onOpenDetail(word)}
              className="w-full p-4 flex items-center justify-between gap-4 text-start hover:bg-slate-100/60 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span dir="ltr" className="font-display font-bold text-base text-slate-900 dark:text-white">
                    {word.englishWord}
                  </span>
                  <span className="text-xs text-slate-400 font-mono-tabular">{word.ipaPronunciation}</span>
                </div>
                <div dir="rtl" className="font-persian text-sm text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                  {word.persianMeaning}
                </div>
              </div>

              <div className="text-end shrink-0 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center justify-end gap-1.5 font-medium">
                  {word.learningStatus === 'SUSPENDED' ? (
                    <PauseCircle className="w-3.5 h-3.5 text-slate-400" />
                  ) : word.learningStatus === 'MASTERED' ? (
                    <Layers className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-sky-400" />
                  )}
                  <span>{formatStatus(word.learningStatus, lang)}</span>
                </div>
                <div className="tabular-nums">
                  {word.repetitionInterval > 0
                    ? formatIntervalLabel(word.repetitionInterval, lang)
                    : word.cefrLevel}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
