import { useState, type TouchEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  RotateCw,
  SkipForward,
  Sparkles,
  Star,
  Volume2,
  X,
  Zap,
  RefreshCw,
} from 'lucide-react';
import { formatIntervalLabel, scheduleNextReview } from '../core/fsrs';
import { formatPos, t } from '../core/i18n';
import type { AppSettings, ReviewGrade, VocabularyEntry } from '../core/types';
import { playFeedbackTone, speakEnglishWord } from '../services/audioService';

interface Flashcard3DProps {
  words: VocabularyEntry[];
  deckTitle: string;
  streakDays: number;
  reverseMode?: boolean;
  settings: AppSettings;
  onGradeWord: (word: VocabularyEntry, grade: ReviewGrade, responseTimeMs: number) => void;
  onToggleFavorite: (wordId: string) => void;
  onOpenDetail: (word: VocabularyEntry) => void;
  onClose: () => void;
}

export function Flashcard3D({
  words,
  deckTitle,
  streakDays,
  reverseMode = false,
  settings,
  onGradeWord,
  onToggleFavorite,
  onOpenDetail,
  onClose,
}: Flashcard3DProps) {
  const lang = settings.interfaceLanguage;
  const [index, setIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showExampleInline, setShowExampleInline] = useState(true);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [cardStartMs, setCardStartMs] = useState(() => Date.now());
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [sessionDone, setSessionDone] = useState(false);
  const [gradedCount, setGradedCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const currentWord = words[index];

  if (!currentWord || sessionDone) {
    const accuracy = gradedCount > 0 ? Math.round((correctCount / gradedCount) * 100) : 100;
    return (
      <div className="glass-surface rounded-3xl p-8 text-center max-w-lg mx-auto space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
          <Sparkles className="w-8 h-8 text-emerald-400" />
        </div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {words.length === 0
            ? lang === 'fa'
              ? 'کارت فعالی در این دسته نیست'
              : 'No cards available in this deck'
            : t(lang, 'sessionComplete')}
        </h2>
        {gradedCount > 0 && (
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-white/[0.05]">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'fa' ? 'کارت‌های ثبت‌شده' : 'Cards Graded'}
              </div>
              <div className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {gradedCount}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-white/[0.05]">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t(lang, 'accuracy')}</div>
              <div className="font-display text-xl font-bold text-emerald-500 tabular-nums mt-1">
                {accuracy}%
              </div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#5A6AF8] to-[#805AF9] text-white font-semibold"
        >
          {lang === 'fa' ? 'بازگشت' : 'Done'}
        </button>
      </div>
    );
  }

  const progressPct = Math.round(((index + 1) / words.length) * 100);
  const showEnglishOnFront = reverseMode
    ? false
    : settings.learningDirection === 'en_to_fa';

  const handleFlip = () => {
    playFeedbackTone('flip', settings.soundEffectsEnabled);
    setIsFlipped((prev) => !prev);
  };

  const handleSpeak = (customRate?: number) => {
    const res = speakEnglishWord(
      currentWord.englishWord,
      'us',
      customRate ?? settings.speechRate,
      lang
    );
    if (!res.supported && res.message) {
      setAudioNotice(res.message);
    } else {
      setAudioNotice(null);
    }
  };

  const advanceCard = (delta: number) => {
    const nextIdx = index + delta;
    if (nextIdx >= words.length) {
      setSessionDone(true);
      return;
    }
    if (nextIdx < 0) return;
    setIsFlipped(false);
    setIndex(nextIdx);
    setCardStartMs(Date.now());
  };

  const handleGrade = (grade: ReviewGrade) => {
    const elapsed = Math.max(500, Date.now() - cardStartMs);
    const isCorrect = grade !== 'again';
    playFeedbackTone(isCorrect ? 'success' : 'error', settings.soundEffectsEnabled);
    onGradeWord(currentWord, grade, elapsed);
    setGradedCount((c) => c + 1);
    if (isCorrect) setCorrectCount((c) => c + 1);
    advanceCard(1);
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    setTouchStartX(e.changedTouches[0]?.clientX ?? null);
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartX === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
    setTouchStartX(null);
    if (Math.abs(dx) > 65) {
      if (dx < 0) advanceCard(1);
      else advanceCard(-1);
    }
  };

  const previewAgain = scheduleNextReview(currentWord, 'again').repetitionInterval;
  const previewHard = scheduleNextReview(currentWord, 'hard').repetitionInterval;
  const previewEasy = scheduleNextReview(currentWord, 'easy').repetitionInterval;

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {/* Top Session Header (matches Reference Images 2 & 3) */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === 'fa' ? 'بستن جلسه' : 'Close session'}
          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/[0.12]"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex-1 max-w-xs text-center space-y-1.5">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            {t(lang, 'cardProgress')} <bdi dir="ltr">{index + 1} / {words.length}</bdi>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/25 text-amber-600 dark:text-amber-300 text-xs font-bold tabular-nums">
          <Flame className="w-4 h-4 text-amber-400" />
          <span>{streakDays}</span>
        </div>
      </div>

      <div className="text-center text-xs text-slate-500 dark:text-slate-400">
        {deckTitle}
      </div>

      {audioNotice && (
        <div className="text-xs text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2 text-center">
          {audioNotice}
        </div>
      )}

      {/* Stacked 3D Perspective Card Container */}
      <div
        className="relative py-2 px-2 sm:px-4"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Subtle tilted cards behind for depth (matches Reference Images 2 & 3) */}
        <div
          aria-hidden="true"
          className="absolute inset-x-6 top-3 bottom-3 rounded-3xl bg-slate-200/50 dark:bg-[#192340]/60 border border-slate-300/40 dark:border-white/[0.06] -rotate-3 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-5 top-2.5 bottom-2.5 rounded-3xl bg-slate-200/70 dark:bg-[#1E2B4D]/65 border border-slate-300/50 dark:border-white/[0.08] rotate-2 pointer-events-none"
        />

        <div className="perspective-1400 relative">
          <div
            className={`relative w-full min-h-[430px] sm:min-h-[455px] ${
              settings.flashcard3DEnabled ? 'preserve-3d transition-flip' : ''
            } ${settings.flashcard3DEnabled && isFlipped ? 'rotate-y-180' : ''}`}
          >
            {/* FRONT FACE */}
            {(!isFlipped || settings.flashcard3DEnabled) && (
              <div
                aria-hidden={isFlipped}
                className={`glass-card-elevated rounded-3xl p-6 flex flex-col justify-between min-h-[430px] sm:min-h-[455px] ${
                  settings.flashcard3DEnabled
                    ? `backface-hidden absolute inset-0 ${isFlipped ? 'pointer-events-none' : 'pointer-events-auto'}`
                    : isFlipped
                    ? 'hidden'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{formatPos(currentWord.partOfSpeech, lang)}</span>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(currentWord)}
                    className="text-sky-600 dark:text-sky-400 hover:underline font-medium min-h-[32px]"
                  >
                    {lang === 'fa' ? 'جزئیات و هوش مصنوعی' : 'Details & AI'}
                  </button>
                </div>

                {/* Main Front Prompt */}
                <button
                  type="button"
                  onClick={handleFlip}
                  aria-label={t(lang, 'tapToReveal')}
                  className="flex-1 flex flex-col items-center justify-center text-center py-3 focus:outline-none group"
                >
                  {showEnglishOnFront ? (
                    <>
                      <div
                        dir="ltr"
                        className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white"
                      >
                        {currentWord.englishWord}
                      </div>
                      <div
                        dir="ltr"
                        className="font-mono-tabular text-sm text-slate-500 dark:text-slate-300 mt-1.5"
                      >
                        {currentWord.ipaPronunciation}
                      </div>
                    </>
                  ) : (
                    <div
                      dir="rtl"
                      className="font-persian text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-relaxed"
                    >
                      {currentWord.persianMeaning}
                    </div>
                  )}

                  {currentWord.imageUrl && (
                    <div className="mt-4 w-full max-w-[290px] h-32 rounded-2xl overflow-hidden border border-white/10 shadow-inner">
                      <img
                        src={
                          currentWord.imageUrl.startsWith('/')
                            ? `${import.meta.env.BASE_URL}${currentWord.imageUrl.slice(1)}`
                            : currentWord.imageUrl
                        }
                        alt={currentWord.englishWord}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </button>

                {/* American English Pronunciation Controls + Tap Cue */}
                <div className="space-y-3">
                  <div className="flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSpeak();
                      }}
                      className="touch-manipulation min-h-[40px] px-4 py-1.5 rounded-full bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-xs font-semibold text-slate-800 dark:text-white flex items-center gap-2 transition-colors"
                    >
                      <span>🇺🇸 {lang === 'fa' ? 'تلفظ آمریکایی' : 'US Pronunciation'}</span>
                      <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSpeak(0.75);
                      }}
                      aria-label={lang === 'fa' ? 'تلفظ آهسته آمریکایی' : 'Slow US Pronunciation'}
                      className="touch-manipulation min-h-[40px] px-3 py-1.5 rounded-full bg-slate-100 dark:bg-white/[0.08] hover:bg-slate-200 dark:hover:bg-white/[0.14] border border-slate-200 dark:border-white/[0.12] text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors"
                    >
                      <span>0.75x</span>
                      <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleFlip}
                    className="w-full flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 hover:text-sky-400 pt-1"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>{t(lang, 'tapToReveal')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* BACK FACE (Rotated 180deg so text is never mirrored) */}
            {(isFlipped || settings.flashcard3DEnabled) && (
              <div
                aria-hidden={!isFlipped}
                className={`glass-card-elevated rounded-3xl p-6 flex flex-col justify-between min-h-[430px] sm:min-h-[455px] ${
                  settings.flashcard3DEnabled
                    ? `backface-hidden rotate-y-180 absolute inset-0 ${isFlipped ? 'pointer-events-auto' : 'pointer-events-none'}`
                    : !isFlipped
                    ? 'hidden'
                    : ''
                }`}
              >
                <div className="space-y-4 overflow-y-auto">
                  <div className="flex items-start justify-between gap-3">
                    <div dir="ltr" className="text-start">
                      <h3 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                        {currentWord.englishWord}
                      </h3>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSpeak();
                        }}
                        className="touch-manipulation mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.08] text-xs font-mono-tabular text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/[0.14]"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                        <span>{currentWord.ipaPronunciation || '/—/'}</span>
                      </button>
                    </div>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {formatPos(currentWord.partOfSpeech, lang)}
                    </span>
                  </div>

                  {/* Primary & Alternative Persian Meanings */}
                  <div dir="rtl" className="text-start py-1">
                    <div className="font-persian text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                      {currentWord.persianMeaning}
                    </div>
                    {currentWord.alternativePersianMeanings.length > 0 && (
                      <div className="font-persian text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {currentWord.alternativePersianMeanings.join(' · ')}
                      </div>
                    )}
                  </div>

                  {/* Example Sentence Toggle */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {t(lang, 'exampleSentence')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowExampleInline((s) => !s)}
                        className="text-xs text-sky-500 hover:underline flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{showExampleInline ? t(lang, 'hideExample') : t(lang, 'showExample')}</span>
                      </button>
                    </div>
                    {showExampleInline && currentWord.examples[0] && (
                      <div className="space-y-1.5">
                        <p dir="ltr" className="text-sm text-slate-800 dark:text-slate-100 text-start">
                          “{currentWord.examples[0].en}”
                        </p>
                        <p dir="rtl" className="font-persian text-xs sm:text-sm text-slate-600 dark:text-slate-300 text-start">
                          «{currentWord.examples[0].fa}»
                        </p>
                      </div>
                    )}
                  </div>

                  {currentWord.synonyms.length > 0 && (
                    <div className="pt-1">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-0.5">
                        {t(lang, 'synonyms')}
                      </span>
                      <p dir="ltr" className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 text-start">
                        {currentWord.synonyms.join(', ')}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-200/70 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={handleFlip}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-sky-400 flex items-center gap-1.5 min-h-[36px]"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>{lang === 'fa' ? 'برگرداندن کارت' : 'Flip back'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(currentWord)}
                    className="text-xs font-semibold text-sky-500 hover:underline min-h-[36px]"
                  >
                    {lang === 'fa' ? 'نکات کامل و یادداشت' : 'Full Word Details'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Controls: Unflipped = Skip / Prev / Flip / Favorite; Flipped = 3 FSRS Grading Buttons */}
      {!isFlipped ? (
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => advanceCard(-1)}
              disabled={index === 0}
              aria-label={lang === 'fa' ? 'کارت قبلی' : 'Previous card'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 disabled:opacity-40"
            >
              {lang === 'fa' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => advanceCard(1)}
              className="min-h-[44px] px-4 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-sm font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
            >
              <SkipForward className="w-4 h-4" />
              <span>{t(lang, 'skip')}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFlip}
              aria-label={lang === 'fa' ? 'چرخاندن کارت' : 'Flip card'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(currentWord.id)}
              aria-label={lang === 'fa' ? 'علاقه‌مندی' : 'Toggle favorite'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200"
            >
              <Star className={`w-4 h-4 ${currentWord.isFavorite ? 'text-amber-400 fill-amber-400' : ''}`} />
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => handleGrade('again')}
            className="flex flex-col items-center gap-1 group"
          >
            <span className="w-full min-h-[48px] px-2 rounded-2xl bg-gradient-to-r from-rose-500 to-red-500 text-white font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-[0_8px_22px_-6px_rgba(239,68,68,0.65)] group-hover:brightness-110 transition-all">
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>{lang === 'fa' ? t(lang, 'dontKnow') : t(lang, 'again')}</span>
            </span>
            <span className="text-[11px] text-rose-500 dark:text-rose-400 font-medium">
              {formatIntervalLabel(previewAgain, lang)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleGrade('hard')}
            className="flex flex-col items-center gap-1 group"
          >
            <span className="w-full min-h-[48px] px-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-[0_8px_22px_-6px_rgba(245,158,11,0.65)] group-hover:brightness-110 transition-all">
              <Zap className="w-4 h-4 shrink-0" />
              <span>{lang === 'fa' ? t(lang, 'notSure') : t(lang, 'hard')}</span>
            </span>
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
              {formatIntervalLabel(previewHard, lang)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleGrade('easy')}
            className="flex flex-col items-center gap-1 group"
          >
            <span className="w-full min-h-[48px] px-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-500 text-slate-950 font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-[0_8px_22px_-6px_rgba(16,185,129,0.65)] group-hover:brightness-110 transition-all">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{lang === 'fa' ? t(lang, 'iKnow') : t(lang, 'easy')}</span>
            </span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              {formatIntervalLabel(previewEasy, lang)}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
